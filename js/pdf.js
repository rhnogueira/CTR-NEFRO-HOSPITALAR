import { conferePdf, erroDoArquivo } from './pdferro.js';
// Extrai o texto de um laudo em PDF (texto digital).
// Compatível com o Safari do iPhone: o pdf.js novo usa "for await" em ReadableStream e
// Promise.withResolvers, que o Safari não tem em todas as versões. Por isso:
//  1) acrescentamos esses recursos no navegador (polyfill), também dentro do worker;
//  2) se ainda assim falhar, usamos o pdf.js 3 "legacy" (feito para navegadores antigos).
const PDFJS = new URL('../vendor/pdfjs/pdf.min.mjs', import.meta.url).href;
const PDFJS_WORKER = new URL('../vendor/pdfjs/pdf.worker.min.mjs', import.meta.url).href;
const PDFJS3 = new URL('../vendor/pdfjs3/pdf.min.js', import.meta.url).href; // leitor alternativo (iPhones antigos), no próprio site
const PDFJS3_WORKER = new URL('../vendor/pdfjs3/pdf.worker.min.js', import.meta.url).href;

const POLY = `
if (typeof ReadableStream !== 'undefined' && !ReadableStream.prototype[Symbol.asyncIterator]) {
  ReadableStream.prototype[Symbol.asyncIterator] = async function* () {
    const r = this.getReader();
    try { for (;;) { const { done, value } = await r.read(); if (done) return; yield value; } }
    finally { r.releaseLock(); }
  };
}
if (typeof Promise.withResolvers !== 'function') {
  Promise.withResolvers = function () { let resolve, reject; const promise = new Promise((a, b) => { resolve = a; reject = b; }); return { promise, resolve, reject }; };
}
if (typeof Array.prototype.at !== 'function') { Array.prototype.at = function (i) { i = Math.trunc(i) || 0; if (i < 0) i += this.length; return this[i]; }; }
`;
// eslint-disable-next-line no-new-func
new Function(POLY)();

let v6 = null;
async function lib6() {
  if (v6) return v6;
  const l = await import(PDFJS);
  try {
    // worker de módulo com os mesmos polyfills, depois o worker do pdf.js
    const src = POLY + `\nimport ${JSON.stringify(PDFJS_WORKER)};`;
    const url = URL.createObjectURL(new Blob([src], { type: 'text/javascript' }));
    l.GlobalWorkerOptions.workerPort = new Worker(url, { type: 'module' });
  } catch (e) { l.GlobalWorkerOptions.workerSrc = PDFJS_WORKER; }
  v6 = l; return l;
}
let v3 = null;
function lib3() {
  if (v3) return Promise.resolve(v3);
  // Atenção: o pdf.js novo também ocupa window.pdfjsLib; só serve se for mesmo a versão 3.
  return new Promise((ok, falha) => {
    const antigo = window.pdfjsLib;
    const sc = document.createElement('script'); sc.src = PDFJS3; sc.async = true;
    sc.onload = () => {
      const l = window.pdfjsLib;
      if (!l || l === antigo || !String(l.version || '').startsWith('3.')) return falha(new Error('leitor de PDF alternativo não carregou'));
      l.GlobalWorkerOptions.workerSrc = PDFJS3_WORKER; v3 = l; ok(l);
    };
    sc.onerror = () => falha(new Error('sem acesso ao leitor de PDF alternativo'));
    document.head.appendChild(sc);
  });
}
async function extrair(lib, file) {
  const buf = await file.arrayBuffer();
  const pdf = await lib.getDocument({ data: new Uint8Array(buf), isEvalSupported: false }).promise;
  const out = [];
  for (let n = 1; n <= pdf.numPages; n++) {
    const tc = await (await pdf.getPage(n)).getTextContent();
    const rows = [];
    for (const it of tc.items) {
      if (!it.str || !it.str.trim()) continue;
      const y = it.transform[5], x = it.transform[4], h = Math.abs(it.height || 8);
      let r = rows.find(r => Math.abs(r.y - y) <= Math.max(2, h * 0.45));
      if (!r) { r = { y, it: [] }; rows.push(r); }
      r.it.push({ x, s: it.str });
    }
    rows.sort((a, b) => b.y - a.y).forEach(r => out.push(r.it.sort((a, b) => a.x - b.x).map(i => i.s).join('  ')));
  }
  return out.join('\n');
}
export async function lerPdf(file) {
  await conferePdf(file);
  try { return await extrair(await lib6(), file); }
  catch (e) {
    const ea = erroDoArquivo(e); if (ea) throw ea;
    console.warn('pdf.js principal falhou, tentando o legacy:', e);
    try { return await extrair(await lib3(), file); }
    catch (e2) { throw new Error(`${e2.message || e2}; detalhe: ${e.message || e}`); }
  }
}
