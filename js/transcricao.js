import { conferePdf, erroDoArquivo, amigavel } from './pdferro.js';
// Transcrição fiel de laudos (PDF digital, PDF escaneado ou foto do laudo).
// - PDF com texto: copia o texto do próprio arquivo, linha por linha, na ordem da página.
// - PDF escaneado ou foto: reconhecimento de texto (OCR em português, Tesseract.js), página por página.
// Nada é resumido nem reescrito: só saem cabeçalhos e rodapés repetidos em todas as páginas
// (nome do laboratório, endereço, "Página 1 de 2"). O texto final fica editável para conferência.
// Arquivo compartilhado entre o ctr-nefro e o Nefrologia Hospitalar: mantenha os dois iguais.
const PDFJS = new URL('../vendor/pdfjs/pdf.min.mjs', import.meta.url).href;
const PDFJS_WORKER = new URL('../vendor/pdfjs/pdf.worker.min.mjs', import.meta.url).href;
const PDFJS3 = new URL('../vendor/pdfjs3/pdf.min.js', import.meta.url).href; // leitor alternativo (iPhones antigos), no próprio site
const PDFJS3_WORKER = new URL('../vendor/pdfjs3/pdf.worker.min.js', import.meta.url).href;
// Reconhecimento de texto hospedado no próprio site (mais rápido e sem depender de servidor externo);
// se os arquivos locais falharem, usa o servidor público como reserva.
const OCR_DIR = new URL('../vendor/ocr/', import.meta.url).href;
const TESSERACT_LOCAL = OCR_DIR + 'tesseract.min.js';
const TESSERACT = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js';
let ocrLocal = false;

const POLY = `
if (typeof ReadableStream !== 'undefined' && !ReadableStream.prototype[Symbol.asyncIterator]) {
  ReadableStream.prototype[Symbol.asyncIterator] = async function* () { const r = this.getReader(); try { for (;;) { const { done, value } = await r.read(); if (done) return; yield value; } } finally { r.releaseLock(); } };
}
if (typeof Promise.withResolvers !== 'function') { Promise.withResolvers = function () { let resolve, reject; const promise = new Promise((a, b) => { resolve = a; reject = b; }); return { promise, resolve, reject }; }; }
if (typeof Array.prototype.at !== 'function') { Array.prototype.at = function (i) { i = Math.trunc(i) || 0; if (i < 0) i += this.length; return this[i]; }; }
`;
// eslint-disable-next-line no-new-func
new Function(POLY)();

let v6 = null, v3 = null;
async function lib6() {
  if (v6) return v6;
  const l = await import(PDFJS);
  try {
    const url = URL.createObjectURL(new Blob([POLY + `\nimport ${JSON.stringify(PDFJS_WORKER)};`], { type: 'text/javascript' }));
    l.GlobalWorkerOptions.workerPort = new Worker(url, { type: 'module' });
  } catch (e) { l.GlobalWorkerOptions.workerSrc = PDFJS_WORKER; }
  v6 = l; return l;
}
function lib3() {
  if (v3) return Promise.resolve(v3);
  return new Promise((ok, falha) => {
    const antigo = window.pdfjsLib;
    const sc = document.createElement('script'); sc.src = PDFJS3; sc.async = true;
    sc.onload = () => { const l = window.pdfjsLib; if (!l || l === antigo || !String(l.version || '').startsWith('3.')) return falha(new Error('leitor de PDF alternativo não carregou')); l.GlobalWorkerOptions.workerSrc = PDFJS3_WORKER; v3 = l; ok(l); };
    sc.onerror = () => falha(new Error('sem acesso ao leitor de PDF alternativo'));
    document.head.appendChild(sc);
  });
}
async function abrirPdf(file) {
  await conferePdf(file);
  const data = new Uint8Array(await file.arrayBuffer());
  try { const l = await lib6(); return await l.getDocument({ data: data.slice(), isEvalSupported: false }).promise; }
  catch (e) { const ea = erroDoArquivo(e); if (ea) throw ea; const l = await lib3(); return await l.getDocument({ data, isEvalSupported: false }).promise; }
}

// Reconstrói as linhas de uma página: itens na mesma altura viram uma linha, na ordem horizontal;
// espaço grande entre colunas vira dois espaços (preserva o aspecto de tabela do laudo).
function linhasDaPagina(items) {
  const rows = [];
  for (const it of items) {
    if (!it.str || !it.str.trim()) continue;
    const y = it.transform[5], x = it.transform[4], h = Math.abs(it.height || it.transform[3] || 8), w = it.width || it.str.length * h * 0.5;
    let r = rows.find(r => Math.abs(r.y - y) <= Math.max(2, h * 0.45));
    if (!r) { r = { y, h, it: [] }; rows.push(r); }
    r.it.push({ x, w, s: it.str });
  }
  rows.sort((a, b) => b.y - a.y);
  return rows.map(r => {
    const its = r.it.sort((a, b) => a.x - b.x);
    let s = '', fim = null;
    for (const i of its) {
      if (fim != null) { const gap = i.x - fim; s += gap > r.h * 1.6 ? '  ' : (gap > r.h * 0.15 && !/\s$/.test(s) && !/^\s/.test(i.s) ? ' ' : ''); }
      s += i.s; fim = i.x + i.w;
    }
    return s.replace(/\s+$/, '');
  });
}
const ehPagina = l => /^\s*(p[áa]g(ina)?\.?\s*)?\d+\s*(de|\/|of)\s*\d+\s*$/i.test(l);
function tiraRepetidos(paginas) {
  if (paginas.length < 2) return paginas.map(p => p.filter(l => !ehPagina(l)));
  const conta = new Map();
  for (const p of paginas) for (const l of new Set(p.map(x => x.trim()).filter(Boolean))) conta.set(l, (conta.get(l) || 0) + 1);
  const rep = new Set([...conta].filter(([l, n]) => n >= Math.max(2, Math.ceil(paginas.length * 0.6)) && l.length < 160).map(([l]) => l));
  return paginas.map((p, i) => p.filter((l, j) => {
    const t = l.trim();
    if (ehPagina(t)) return false;
    // mantém a primeira ocorrência (ex.: cabeçalho do laboratório na página 1)
    return !(rep.has(t) && i > 0);
  }));
}

// ---------------- OCR ----------------
let tesseractP = null;
function carregaTesseract() {
  if (window.Tesseract) return Promise.resolve(window.Tesseract);
  if (tesseractP) return tesseractP;
  const tenta = src => new Promise((ok, falha) => {
    const sc = document.createElement('script'); sc.src = src; sc.async = true;
    sc.onload = () => window.Tesseract ? ok(window.Tesseract) : falha(new Error('OCR não carregou'));
    sc.onerror = () => { sc.remove(); falha(new Error('falhou ' + src)); };
    document.head.appendChild(sc);
  });
  tesseractP = tenta(TESSERACT_LOCAL).then(T => { ocrLocal = true; return T; })
    .catch(() => tenta(TESSERACT))
    .catch(() => { tesseractP = null; throw amigavel('Sem internet para carregar o reconhecimento de texto (usado em fotos e PDFs escaneados). Conecte-se e tente de novo.', 'sem-internet'); });
  return tesseractP;
}
async function ocrImagens(imagens, onProg) {
  const T = await carregaTesseract();
  onProg && onProg('Preparando o reconhecimento de texto (primeira vez pode levar alguns segundos)...');
  const locais = ocrLocal ? { workerPath: OCR_DIR + 'worker.min.js', corePath: OCR_DIR, langPath: OCR_DIR + 'lang', gzip: true } : {};
  const worker = await T.createWorker('por', 1, { ...locais, logger: m => { if (m.status === 'recognizing text' && onProg) onProg(`Reconhecendo texto... ${Math.round((m.progress || 0) * 100)}%`); } });
  try {
    const out = [];
    for (let i = 0; i < imagens.length; i++) {
      onProg && onProg(`Reconhecendo texto da página ${i + 1} de ${imagens.length}...`);
      const { data } = await worker.recognize(imagens[i]);
      out.push(String(data.text || '').split('\n').map(l => l.replace(/\s+$/, '')));
    }
    return out;
  } finally { worker.terminate().catch(() => {}); }
}
async function paginaParaImagem(page) {
  const vp0 = page.getViewport({ scale: 1 });
  const scale = Math.min(3, 2200 / Math.max(vp0.width, vp0.height));
  const vp = page.getViewport({ scale });
  const cv = document.createElement('canvas'); cv.width = Math.round(vp.width); cv.height = Math.round(vp.height);
  const ctx = cv.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, cv.width, cv.height);
  await page.render({ canvasContext: ctx, viewport: vp }).promise;
  return cv;
}

const limpaFinal = linhas => {
  const out = [];
  for (const l of linhas) { if (!l.trim()) { if (out.length && out[out.length - 1] !== '') out.push(''); } else out.push(l); }
  while (out.length && out[out.length - 1] === '') out.pop();
  return out.join('\n').replace(/[–—]/g, '-');
};

// Transcreve um arquivo (PDF ou imagem). Retorna { texto, metodo, paginas }.
export async function transcrever(file, onProg) {
  const ehPdf = /pdf/i.test(file.type) || /\.pdf$/i.test(file.name || '');
  if (!ehPdf) {
    if (!/^image\//.test(file.type) && !/\.(jpe?g|png|heic|webp)$/i.test(file.name || '')) throw new Error('Envie um PDF ou uma foto do laudo');
    const pags = await ocrImagens([file], onProg);
    return { texto: limpaFinal(pags[0]), metodo: 'ocr', paginas: 1 };
  }
  onProg && onProg('Lendo o PDF...');
  const pdf = await abrirPdf(file);
  const paginas = [];
  let letras = 0;
  for (let n = 1; n <= pdf.numPages; n++) {
    const tc = await (await pdf.getPage(n)).getTextContent();
    const ls = linhasDaPagina(tc.items);
    letras += ls.join('').replace(/\s/g, '').length;
    paginas.push(ls);
  }
  if (letras >= 40 * pdf.numPages || letras >= 120) {
    const L = tiraRepetidos(paginas);
    return { texto: limpaFinal(L.flatMap((p, i) => (i ? ['', ...p] : p))), metodo: 'texto', paginas: pdf.numPages };
  }
  // PDF escaneado: renderiza as páginas e aplica OCR
  const imgs = [];
  for (let n = 1; n <= Math.min(pdf.numPages, 8); n++) { onProg && onProg(`Preparando página ${n} de ${pdf.numPages}...`); imgs.push(await paginaParaImagem(await pdf.getPage(n))); }
  const pags = tiraRepetidos(await ocrImagens(imgs, onProg));
  return { texto: limpaFinal(pags.flatMap((p, i) => (i ? ['', ...p] : p))), metodo: 'ocr', paginas: pdf.numPages };
}

// ---------------- Campos úteis do laudo (sem alterar o texto) ----------------
export function acharConclusao(texto) {
  const m = String(texto).match(/(?:^|\n)\s*(?:conclus[ãa]o|impress[ãa]o(?:\s+diagn[óo]stica)?|opini[ãa]o|diagn[óo]stico)\s*:?[ \t]*\n?([\s\S]{8,1500}?)(?=\n\s*(?:dr\.?|dra\.?|m[ée]dic[oa]|crm|respons[áa]vel|assinad|laudo\s+liberado|exame\s+(?:assinado|liberado))|$)/i);
  if (!m) return '';
  // Parágrafos: o OCR de foto costuma pôr linha em branco entre as linhas; continua enquanto a frase não terminou
  const pars = m[1].split(/\n\s*\n/).map(p => p.split('\n').map(l => l.trim()).filter(Boolean)).filter(p => p.length);
  const out = [];
  for (const p of pars) {
    if (out.length) {
      const ult = out[out.length - 1], ini = p[0];
      const titulo = /^[A-ZÀ-Ú0-9 ,./()-]{6,}:?$/.test(ini) && !/[a-zà-ú]/.test(ini);
      const continua = !/[.!?:]$/.test(ult) || /^[a-zà-ú]/.test(ini) || /^\d+[.)-]\s/.test(ini);
      if (titulo || !continua) break;
    }
    out.push(...p);
  }
  return out.join('\n');
}
export function acharData(texto) {
  const t = String(texto);
  const r = t.match(/(?:realiza[çc][ãa]o|exame|data\s+do\s+exame|atendimento|coleta)[^\n\d]{0,25}(\d{2})\/(\d{2})\/(\d{4})/i) || t.match(/\b(\d{2})\/(\d{2})\/(\d{4})\b/);
  return r ? `${r[3]}-${r[2]}-${r[1]}` : '';
}
const TIPOS_RE = [
  [/doppler[\s\S]{0,40}art[ée]rias?\s+renais/i, 'Doppler de artérias renais'],
  [/doppler/i, 'Doppler'],
  [/(ultrassom|ultrassonografia|usg|ecografia)[\s\S]{0,40}(rins|renal|vias\s+urin|aparelho\s+urin)/i, 'USG de rins e vias urinárias'],
  [/(ultrassom|ultrassonografia|usg|ecografia)[\s\S]{0,30}abd[oô]me/i, 'USG de abdome total'],
  [/ecocardiogra/i, 'Ecocardiograma'],
  [/(tomografia|\btc\b)[\s\S]{0,40}(t[óo]rax)/i, 'TC de tórax'],
  [/(tomografia|\btc\b)[\s\S]{0,40}(abd[oô]me|rins|urotomo)/i, 'TC de abdome'],
  [/urotomografia/i, 'TC de rins (urotomografia)'],
  [/resson[âa]ncia/i, 'RM de abdome'],
  [/(radiografia|raio[\s-]?x|\brx\b)[\s\S]{0,30}t[óo]rax/i, 'Radiografia de tórax'],
  [/cintilografia/i, 'Cintilografia renal (DMSA/DTPA)'],
  [/bi[óo]psia\s+renal|anatomopatol/i, 'Biópsia renal'],
  [/densitometria/i, 'Densitometria óssea'],
  [/(ultrassom|ultrassonografia|usg)/i, 'Ultrassonografia'],
];
export function acharTipo(texto) {
  const t = String(texto).slice(0, 1500);
  for (const [re, nome] of TIPOS_RE) if (re.test(t)) return nome;
  return '';
}
