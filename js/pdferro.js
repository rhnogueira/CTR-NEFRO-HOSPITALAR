// Erros de arquivo (vazio, não é PDF, com senha, danificado): mensagem clara para o usuário
// e sem tentar o leitor alternativo (que só serve para incompatibilidade de navegador).
export async function conferePdf(file) {
  if (!file || !file.size) throw amigavel('O arquivo está vazio (0 bytes). Baixe o laudo de novo e envie outra vez.', 'vazio');
  try {
    const cab = new Uint8Array(await file.slice(0, 1024).arrayBuffer());
    const txt = String.fromCharCode(...cab);
    if (!txt.includes('%PDF')) throw amigavel('Este arquivo não é um PDF. Envie o laudo em PDF (ou, para laudos de imagem, uma foto).', 'nao-pdf');
  } catch (e) { if (e.amigavel) throw e; }
}
export function amigavel(msg, tipo) { const e = new Error(msg); e.amigavel = true; e.tipo = tipo; return e; }
// Converte o erro do leitor de PDF; devolve null se não for problema do arquivo.
export function erroDoArquivo(e) {
  const n = String(e && (e.name || '')), m = String(e && (e.message || e) || '');
  if (/Password/i.test(n) || /password/i.test(m)) return amigavel('O PDF está protegido por senha. Baixe o laudo sem senha no site do laboratório ou lance os valores manualmente.', 'senha');
  if (/InvalidPDF|MissingPDF/i.test(n) || /Invalid PDF|is empty|zero bytes|Bad (XRef|FCHECK)|No PDF header|Missing PDF/i.test(m)) return amigavel('O PDF está danificado ou incompleto. Baixe o laudo de novo e envie outra vez.', 'danificado');
  return null;
}
