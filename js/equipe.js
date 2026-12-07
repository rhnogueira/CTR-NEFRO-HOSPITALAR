// Equipe, papéis, termo de confidencialidade e registro de atividades (auditoria).
// Funciona em dois modos: Firebase (coleções "equipe" e "auditoria") ou demonstração (no aparelho).
// Se as regras do banco ainda não liberam a coleção "equipe" (regras antigas), o app segue no
// modo "legado": quem entra com login funciona como hoje, sem painel de equipe.
export const PAPEIS = [
  ['admin', 'Administrador', 'Tudo, inclusive equipe, registro de atividades e exportação'],
  ['medico', 'Médico', 'Ver e registrar pacientes'],
  ['enfermagem', 'Enfermagem', 'Ver e registrar pacientes'],
  ['leitura', 'Somente leitura', 'Ver pacientes, sem alterar'],
];
export const VERSAO_TERMO = '2026-12';
export const TERMO = [
  'Os dados deste sistema são dados pessoais sensíveis de saúde, protegidos pela Lei Geral de Proteção de Dados (Lei 13.709/2018) e pelo sigilo médico.',
  'Vou acessar apenas pacientes sob cuidado da equipe e somente para fins assistenciais.',
  'Não vou compartilhar meu login, prints ou textos com dados identificáveis fora dos canais autorizados pela clínica.',
  'Sei que cada acesso e alteração fica registrado com meu nome, data e hora.',
  'Vou encerrar a sessão em aparelhos compartilhados e avisar o administrador em caso de perda do celular ou suspeita de acesso indevido.',
];

let ctx = { mode: 'local', fb: null, app: 'app', ls: 'eq' };
const k = s => `${ctx.ls}_${s}`;
const lsGet = (n, d) => { try { return JSON.parse(localStorage.getItem(k(n)) || 'null') ?? d; } catch (e) { return d; } };
const lsSet = (n, v) => { try { localStorage.setItem(k(n), JSON.stringify(v)); } catch (e) {} };
export const chave = e => String(e || '').trim().toLowerCase();

export function initEquipe(o) { ctx = { ...ctx, ...o }; }

// Lê a equipe em tempo real. cb(mapa) ou cb(null) quando as regras ainda não permitem (modo legado).
export function watchEquipe(cb) {
  if (ctx.mode !== 'firebase') { setTimeout(() => cb(lsGet('equipe', {})), 0); return () => {}; }
  const { f } = ctx.fb;
  return f.onSnapshot(f.collection(ctx.fb.db, 'equipe'), snap => {
    const m = {}; snap.forEach(d => { m[d.id] = { ...d.data(), email: d.id }; }); cb(m);
  }, () => cb(null));
}
export async function salvarMembro(email, dados) {
  const e = chave(email); const d = JSON.parse(JSON.stringify({ ...dados, email: e }));
  if (ctx.mode !== 'firebase') { const m = lsGet('equipe', {}); m[e] = { ...(m[e] || {}), ...d }; lsSet('equipe', m); return; }
  const { f } = ctx.fb; await f.setDoc(f.doc(ctx.fb.db, 'equipe', e), d, { merge: true });
}
export async function criarConta(email, senha) {
  if (ctx.mode !== 'firebase') return;
  await ctx.fb.a.createUserWithEmailAndPassword(ctx.fb.auth, email.trim(), senha);
}

// ---------------- Registro de atividades ----------------
const ultimo = {};
export function registrar(quem, acao, alvo = {}, { agrupar = 0 } = {}) {
  try {
    const chaveRep = `${quem.email}|${acao}|${alvo.id || ''}`;
    if (agrupar && ultimo[chaveRep] && Date.now() - ultimo[chaveRep] < agrupar) return;
    ultimo[chaveRep] = Date.now();
    const r = { email: chave(quem.email), nome: quem.nome || '', acao, alvoId: alvo.id || '', alvoNome: alvo.nome || '', app: ctx.app,
      quando: new Date().toISOString(), aparelho: (navigator.userAgent.match(/iPhone|iPad|Android|Windows|Macintosh|Linux/) || ['?'])[0] };
    if (ctx.mode !== 'firebase') { const a = lsGet('auditoria', []); a.unshift(r); lsSet('auditoria', a.slice(0, 500)); return; }
    const { f } = ctx.fb;
    f.addDoc(f.collection(ctx.fb.db, 'auditoria'), { ...r, em: f.serverTimestamp() }).catch(() => {});
  } catch (e) { /* o registro nunca pode travar o uso */ }
}
export async function lerAuditoria(n = 300) {
  if (ctx.mode !== 'firebase') return lsGet('auditoria', []).slice(0, n);
  const { f } = ctx.fb;
  const q = f.query(f.collection(ctx.fb.db, 'auditoria'), f.orderBy('quando', 'desc'), f.limit(n));
  const s = await f.getDocs(q); const out = []; s.forEach(d => out.push(d.data())); return out;
}

// ---------------- Exportação ----------------
export function baixar(nome, conteudo, tipo = 'application/json') {
  const b = new Blob([conteudo], { type: tipo + ';charset=utf-8' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = nome;
  document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}
export function csv(linhas) {
  const q = v => { const s = v == null ? '' : String(v); return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  return '﻿' + linhas.map(l => l.map(q).join(';')).join('\r\n');
}
