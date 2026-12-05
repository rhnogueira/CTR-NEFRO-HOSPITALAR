// Extrai o texto de um laudo em PDF (texto digital) com o pdf.js incluído em vendor/.
// Se o navegador não suportar a versão incluída, usa a versão 3 "legacy" (mais compatível com iPhone antigo).
const PDFJS = new URL('../vendor/pdfjs/pdf.min.mjs', import.meta.url).href;
const PDFJS_WORKER = new URL('../vendor/pdfjs/pdf.worker.min.mjs', import.meta.url).href;
const PDFJS3 = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/legacy/build/pdf.min.js';
const PDFJS3_WORKER = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/legacy/build/pdf.worker.min.js';

async function lib6() { const l = await import(PDFJS); l.GlobalWorkerOptions.workerSrc = PDFJS_WORKER; return l; }
function lib3() {
  if (window.pdfjsLib?.getDocument) return Promise.resolve(window.pdfjsLib);
  return new Promise((ok, falha) => {
    const sc = document.createElement('script'); sc.src = PDFJS3; sc.async = true;
    sc.onload = () => { const l = window.pdfjsLib; if (!l) return falha(new Error('pdf.js não carregou')); l.GlobalWorkerOptions.workerSrc = PDFJS3_WORKER; ok(l); };
    sc.onerror = () => falha(new Error('sem acesso ao leitor de PDF'));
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
  try { return await extrair(await lib6(), file); }
  catch (e) { return await extrair(await lib3(), file); }
}
