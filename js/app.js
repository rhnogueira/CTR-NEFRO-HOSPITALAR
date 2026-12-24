import * as S from './store.js';
import * as C from './catalog.js';
import {
  esc, hojeISO, somaDias, fmtD, fmtDm, diasEntre, agoraTxt, num, fmtN, up, semAcento, nomeBonito,
  datasExames, ultimo, statusEx, serie, tendencia, sessoesFeitas, prescAtivas, acessoAtivo, categoriaAuto, CAT_TXT,
  textoPrescricao, resumoPresc, gerarEvolucao, gerarPassagem, gerarDocumento, lerTextoLaudo, acharNomeNoTexto, lerLaudoEstruturado, idadeDe,
} from './util.js';
import { NOME_APP, SUBTITULO, PERFIS_PADRAO, DONOS } from './config.js';
import { iniciarFundo } from './fundo.js';
import { lerPdf } from './pdf.js';
import * as E from './equipe.js';

// =====================================================================
// Estado
// =====================================================================
const LSK = k => 'nefrohosp_' + k;
const lsGet = (k, d) => { try { return localStorage.getItem(LSK(k)) ?? d; } catch (e) { return d; } };
const lsSet = (k, v) => { try { localStorage.setItem(LSK(k), v); } catch (e) {} };
const st = {
  user: null, pacientes: [], config: {}, pend: false,
  hosp: lsGet('hosp', 'hmsb'), filtro: 'todos', busca: '', ordem: lsGet('ordem', 'setor'),
  view: 'lista', pid: null, tab: 'hoje', dataAval: hojeISO(),
  meus: new Set(), escuro: lsGet('escuro', '') === '1', recolhido: lsGet('recolhido', '') === '1',
  passagem: { tipo: 'resumida', nome: 'completo' }, calcSexo: 'M', trend: 'cr',
};
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const app = document.getElementById('app');
// ---------------- Cadastro do médico (por login) ----------------
// Nome, CRM e RQE ficam guardados por e-mail (config.medicos no banco; no modo demonstração, no aparelho)
// e entram sozinhos na assinatura da evolução, nos documentos e nos registros (prescrição, sessão etc.).
const emailAtual = () => (st.user?.email || '').toLowerCase();
function perfil() {
  let loc = {}; try { loc = JSON.parse(lsGet('perfil', '{}')) || {}; } catch (e) {}
  const e = emailAtual();
  const eq = st.equipe && st.equipe[e] ? (({ nome, crm, rqe }) => Object.fromEntries(Object.entries({ nome, crm, rqe }).filter(([, v]) => v)))(st.equipe[e]) : {};
  return { ...(PERFIS_PADRAO[e] || {}), ...((st.config.medicos || {})[e] || {}), ...eq, ...(S.getMode() === 'firebase' ? {} : loc) };
}
function salvarPerfil(d) {
  const e = emailAtual();
  if (S.getMode() === 'firebase') {
    if (st.equipe && st.equipe[e]) E.salvarMembro(e, { nome: d.nome, crm: d.crm, rqe: d.rqe }).catch(() => {});
    S.saveConfig({ medicos: { ...(st.config.medicos || {}), [e]: d } });
  }
  else lsSet('perfil', JSON.stringify(d));
}
// ---------------- Equipe e papéis ----------------
const ehDono = () => DONOS.includes(emailAtual()) || S.getMode() !== 'firebase';
function membro() {
  if (st.equipe === undefined) return { papel: ehDono() ? 'admin' : 'medico', ativo: true, carregando: true };
  if (st.equipe === null) return { papel: ehDono() ? 'admin' : 'medico', ativo: true, legado: true };
  const m = st.equipe[emailAtual()];
  if (m) return ehDono() ? { ...m, papel: 'admin', ativo: true } : m;
  if (ehDono()) return { papel: 'admin', ativo: true };
  // e-mails fixos das regras (entram mesmo antes de a equipe ser montada)
  return PERFIS_PADRAO[emailAtual()] ? { ...PERFIS_PADRAO[emailAtual()], papel: 'medico', ativo: true, fixo: true } : null;
}
const ehAdmin = () => membro()?.papel === 'admin';
const podeEditar = () => { const m = membro(); return !!m && m.ativo !== false && m.papel !== 'leitura'; };
const quem = () => ({ email: emailAtual(), nome: nomeUsuario() });
const reg = (acao, p, o) => E.registrar(quem(), acao, p ? { id: p.id, nome: p.nome } : {}, o);
function aoMudarEquipe() {
  if (!st.user) return;
  const m = membro();
  // e-mail sem liberação (só vale quando as regras novas estão ativas)
  if (st.equipe && (!m || m.ativo === false)) { telaBloqueio(m); return; }
  if (st.bloqueado) { st.bloqueado = false; app.innerHTML = ''; montarShell(); route(); }
  // primeira entrada do dono com as regras novas: cria a equipe a partir dos cadastros que já existem
  if (st.equipe && ehDono() && !st._eqSemeada) {
    st._eqSemeada = true;
    const base = { [emailAtual()]: { papel: 'admin', ativo: true } };
    for (const [e, d] of Object.entries({ ...PERFIS_PADRAO, ...(st.config.medicos || {}) })) base[E.chave(e)] = { ...d, papel: base[E.chave(e)]?.papel || 'medico', ativo: true };
    for (const [e, d] of Object.entries(base)) if (!st.equipe[e]) E.salvarMembro(e, { ...(PERFIS_PADRAO[e] || {}), ...((st.config.medicos || {})[e] || {}), ...d, desde: new Date().toISOString() });
  }
  if (!st._logado) { st._logado = true; reg('entrou no sistema'); }
  pedirTermo();
  if ($('.shell')) { const ft = $('.side-foot .eu small'); if (ft) ft.textContent = registro() || 'Nefrologia'; if (st.view === 'mais') render(); }
}
function telaBloqueio(m) {
  st.bloqueado = true; closeModal();
  app.innerHTML = `<div class="login"><div class="logo-wrap"><img class="logo-ctr" src="assets/logo-ctr.png" alt="CTR"></div>
    <h1>${m ? 'Acesso suspenso' : 'Acesso aguardando liberação'}</h1><p>${esc(st.user.email)}</p>
    <div class="card"><div class="muted">${m ? 'Seu acesso foi suspenso pelo administrador da equipe.' : 'Sua senha foi criada, mas este e-mail ainda não foi liberado pelo administrador da equipe. Peça a liberação e entre de novo.'}</div>
    <button class="btn block" id="sairb" style="margin-top:14px">Sair</button></div></div>`;
  $('#sairb').onclick = () => S.logout();
}
function pedirTermo() {
  const m = membro(); if (!m || m.carregando || $('#termo')) return;
  const aceitoLocal = (() => { try { return localStorage.getItem('nefrohosp_termo_' + emailAtual()) === E.VERSAO_TERMO; } catch (e) { return false; } })();
  if (m.termo === E.VERSAO_TERMO || aceitoLocal) return;
  if (S.getMode() !== 'firebase' && !st._termoDemo) { st._termoDemo = true; } else if (S.getMode() !== 'firebase') return;
  openModal({
    title: 'Termo de confidencialidade',
    body: `<div id="termo" class="termo"><p class="muted small">Antes de continuar, leia e aceite:</p><ol>${E.TERMO.map(t => `<li>${esc(t)}</li>`).join('')}</ol>
      <p class="muted tiny">Versão ${E.VERSAO_TERMO}. O aceite fica registrado com seu nome, data e hora.</p></div>`,
    foot: `<button class="btn ghost" id="trec">Sair</button><button class="btn" id="tok">${I.check}Li e aceito</button>`,
    onMount: md => {
      md.closest('.modal-bg').onclick = null;
      $('[data-close]', md)?.remove();
      $('#trec', md).onclick = () => { closeModal(); S.logout(); };
      $('#tok', md).onclick = async () => {
        try { localStorage.setItem('nefrohosp_termo_' + emailAtual(), E.VERSAO_TERMO); } catch (e) {}
        if (st.equipe && st.equipe[emailAtual()]) await E.salvarMembro(emailAtual(), { termo: E.VERSAO_TERMO, aceiteEm: new Date().toISOString() }).catch(() => {});
        reg('aceitou o termo de confidencialidade'); closeModal();
      };
    },
  });
}
const nomeUsuario = () => perfil().nome || (st.user?.email && st.user.email !== 'demonstracao@local' ? st.user.email.split('@')[0] : 'Nefrologista');
const registro = () => { const p = perfil(); return [p.crm ? `CRM ${p.crm}` : '', p.rqe ? `RQE ${p.rqe}` : ''].filter(Boolean).join(' - '); };
const assinatura = () => [nomeUsuario(), registro()].filter(Boolean).join(' - ');
const autor = () => `${nomeUsuario()}${perfil().crm ? ` (CRM ${perfil().crm})` : ''}`;
function formPerfil(obrigatorio = false) {
  const p = perfil();
  openModal({
    title: 'Seu cadastro médico',
    body: `<div class="muted small">Esses dados entram sozinhos na assinatura das evoluções, nos documentos e nos registros feitos com o seu login${st.user?.email && st.user.email !== 'demonstracao@local' ? ` (${esc(st.user.email)})` : ''}.</div>
      <form class="fg" id="fperf">${inp('nome', 'Nome completo', p.nome, { cls: 'full', attrs: 'required autocapitalize="characters"' })}
      ${inp('crm', 'CRM', p.crm, { ph: '10509/MT', attrs: 'required' })}${inp('rqe', 'RQE', p.rqe, { ph: '5124' })}</form>`,
    foot: `${obrigatorio ? '' : '<button class="btn ghost" data-close>Cancelar</button>'}<button class="btn" id="okperf">Salvar</button>`,
    onMount: m => $('#okperf', m).onclick = () => {
      const f = $('#fperf', m); if (!f.reportValidity()) return;
      const d = lerForm(f); d.nome = up(d.nome); d.crm = up(d.crm);
      salvarPerfil(d); closeModal(); montarShell(); render(); toast('Cadastro salvo');
    },
  });
}
// Nome curto do hospital para o botão de troca
// Escala de plantonistas de cada hospital
const escalaHosp = () => (st.config.escalas || {})[st.hosp] || {};
const CURTO = { hmsb: 'São Benedito', chjc: 'Jardim Cuiabá', hmc: 'HMC' };
const hospCurto = h => h.curto || CURTO[h.id] || (h.nome || h.sigla).replace(/^(Hospital Municipal|Complexo Hospitalar|Hospital)\s+/i, '');
export const HOSPITAIS_PADRAO = [
  { id: 'hmsb', sigla: 'HMSB', nome: 'Hospital Municipal São Benedito', curto: 'São Benedito' },
  { id: 'chjc', sigla: 'CHJC', nome: 'Complexo Hospitalar Jardim Cuiabá', curto: 'Jardim Cuiabá' },
  { id: 'hmc', sigla: 'HMC', nome: 'Hospital Municipal de Cuiabá', curto: 'HMC' },
];
const hospital = () => (st.config.hospitais || []).find(h => h.id === st.hosp) || (st.config.hospitais || [])[0] || HOSPITAIS_PADRAO[0];
// Blindagem contra registros incompletos ou de versões antigas: listas sempre como listas,
// avaliações com os campos de múltipla escolha como listas, nome nunca vazio.
const LISTAS_AVAL = ['diurese', 'queixas', 'evol', 'cond', 'frases'];
function normPac(p) {
  if (!p || typeof p !== 'object') return p;
  const arr = v => (Array.isArray(v) ? v.filter(x => x && typeof x === 'object') : []);
  const aval = {};
  for (const [d, a] of Object.entries(p.aval && typeof p.aval === 'object' ? p.aval : {})) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || !a || typeof a !== 'object') continue;
    const b = { ...a };
    for (const k of LISTAS_AVAL) if (b[k] != null && !Array.isArray(b[k])) b[k] = String(b[k]).trim() ? [String(b[k])] : [];
    aval[d] = b;
  }
  return { ...p, nome: String(p.nome ?? '').trim() || 'PACIENTE SEM NOME', aval, exames: p.exames && typeof p.exames === 'object' ? p.exames : {},
    prescricoes: arr(p.prescricoes), sessoes: arr(p.sessoes), acessos: arr(p.acessos), evolucoes: arr(p.evolucoes), imagens: arr(p.imagens), hist: Array.isArray(p.hist) ? p.hist : [],
    sorologias: p.sorologias && typeof p.sorologias === 'object' ? p.sorologias : {} };
}
const pac = () => st.pacientes.find(p => p.id === st.pid);

function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove('show'), 2200);
}
async function copiar(texto, ok = 'Copiado') {
  try { await navigator.clipboard.writeText(texto); toast(ok); }
  catch (e) { const ta = document.createElement('textarea'); ta.value = texto; document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove(); toast(ok); }
}
// Grava e marca como "meu" para não redesenhar a tela enquanto a pessoa digita
function salvar(p, acao) {
  if (!podeEditar()) { toast('Seu perfil é somente leitura'); return p.id; }
  const novo = !p.id;
  const id = S.savePaciente(p, autor()); st.meus.add(S.getPaciente(id).atualizadoEm);
  reg(acao || (novo ? 'cadastrou paciente' : 'atualizou paciente'), { id, nome: p.nome }, { agrupar: acao ? 0 : 10 * 60 * 1000 });
  return id;
}

// =====================================================================
// Ícones
// =====================================================================
const sv = d => `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const I = {
  pac: sv('<circle cx="9" cy="8" r="3.2"/><path d="M3 19c0-3.3 2.7-5.5 6-5.5s6 2.2 6 5.5"/><path d="M16 4.5a3 3 0 0 1 0 6M21 19c0-2.6-1.5-4.4-3.6-5.1"/>'),
  gota: sv('<path d="M12 3s6 6.4 6 11a6 6 0 0 1-12 0c0-4.6 6-11 6-11z"/><path d="M9.5 14.5a2.5 2.5 0 0 0 2.5 2.5"/>'),
  prancheta: sv('<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V3h6v1M9 10h6M9 14h6M9 18h3"/>'),
  frasco: sv('<path d="M9 3h6M10 3v6l-5 9a2 2 0 0 0 1.8 3h10.4a2 2 0 0 0 1.8-3l-5-9V3"/><path d="M7.5 15h9"/>'),
  importa: sv('<path d="M12 3v12M7 10l5 5 5-5"/><path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"/>'),
  relogio: sv('<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5M12 7v5l3 2"/>'),
  mais: sv('<path d="M4 6h16M4 12h16M4 18h16"/>'),
  calc: sv('<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M8 7h8M8 11h.01M12 11h.01M16 11h.01M8 15h.01M12 15h.01M16 15h.01M8 18h.01M12 18h4"/>'),
  voltar: sv('<path d="M15 18l-6-6 6-6"/>'), prox: sv('<path d="M9 6l6 6-6 6"/>'),
  lapis: sv('<path d="M4 20h4L19 9l-4-4L4 16v4z"/><path d="M14 6l4 4"/>'),
  copiar: sv('<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>'),
  salvar: sv('<path d="M5 3h11l3 3v13a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V3z"/><path d="M8 3v5h7V3M8 21v-7h8v7"/>'),
  doc: sv('<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h6"/>'),
  lua: sv('<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/>'),
  sol: sv('<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>'),
  busca: sv('<circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4-4"/>'),
  alerta: sv('<path d="M12 4l9 16H3z"/><path d="M12 10v4M12 17h.01"/>'),
  mais1: sv('<path d="M12 5v14M5 12h14"/>'), kebab: sv('<circle cx="12" cy="5" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="12" cy="19" r="1.4"/>'), lixo: sv('<path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 002 2h6a2 2 0 002-2l1-12M9 7V4h6v3"/>'), x: sv('<path d="M6 6l12 12M18 6L6 18"/>'),
  check: sv('<path d="M5 12.5l4.5 4.5L19 7"/>'), repetir: sv('<path d="M4 12a8 8 0 0 1 14-5.3L20 9"/><path d="M20 4v5h-5M20 12a8 8 0 0 1-14 5.3L4 15"/><path d="M4 20v-5h5"/>'),
  leito: sv('<path d="M3 18V7M21 18v-5a3 3 0 0 0-3-3h-8v8"/><path d="M3 14h18"/><circle cx="6.5" cy="11" r="1.6"/>'),
  grafico: sv('<path d="M4 19h16"/><path d="M5 15l4-4 3 3 6-7"/>'),
  trocar: sv('<path d="M7 7h12l-3-3M17 17H5l3 3"/>'), sair: sv('<path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 17l-5-5 5-5M5 12h11"/>'),
  recolher: sv('<path d="M11 17l-5-5 5-5M18 17l-5-5 5-5"/>'),
};

// =====================================================================
// Inicialização
// =====================================================================
async function start() {
  document.documentElement.classList.toggle('escuro', st.escuro);
  iniciarFundo($('#fundo'));
  try { await S.init(); }
  catch (e) { app.innerHTML = `<div class="login"><div class="notice bad">Não foi possível carregar (${esc(e.message)}). Verifique a internet e recarregue.</div></div>`; return; }
  E.initEquipe({ mode: S.getMode(), fb: S.getFb(), app: 'hospitalar', ls: 'nefrohosp' });
  S.onAuth(u => {
    st.user = u;
    if (!u) { if (st._we) { st._we(); st._we = null; } st.equipe = undefined; renderLogin(); return; }
    if (!st._we) st._we = E.watchEquipe(m => { st.equipe = m; aoMudarEquipe(); });
    if (!st._w) st._w = S.watch((ps, cfg, pend) => {
      if (st.bloqueado) return;
      const antes = st.pacientes;
      st.pacientes = ps.map(normPac); st.config = cfg || {}; st.pend = pend;
      // Hospitais padrão: acrescenta no banco os que ainda não existem (primeiro acesso ou hospital novo)
      const hs = st.config.hospitais || [];
      const faltam = HOSPITAIS_PADRAO.filter(h => !hs.some(x => x.id === h.id));
      if (S.configCarregada() && !st._semeado && faltam.length) { st._semeado = true; S.saveConfig({ hospitais: [...hs, ...faltam] }); return; }
      if (!(st.config.hospitais || []).some(h => h.id === st.hosp) && st.config.hospitais?.length) st.hosp = st.config.hospitais[0].id;
      // Lista de hospitais mudou (chegou do banco depois de a tela abrir): refaz o topo com os botões certos
      const sig = (st.config.hospitais || []).map(h => h.id + h.nome).join('|');
      if ($('.shell') && st._hsig !== sig) { montarShell(); render(); return; }
      if (!$('.shell')) { montarShell(); route(); if (S.getMode() === 'firebase' && S.configCarregada() && (!perfil().nome || !perfil().crm)) formPerfil(true); return; }
      if (S.getMode() === 'firebase' && S.configCarregada() && !st._perfilPedido && (!perfil().nome || !perfil().crm) && !$('#fperf')) { st._perfilPedido = true; formPerfil(true); }
      // Mudança feita por mim neste aparelho: não redesenha (preserva o que está sendo digitado)
      const p = pac();
      if (st.view === 'ficha' && p) {
        const sigL = ativosHosp().map(x => x.id + (x.leito || '') + (x.status || '')).join('|');
        const mesmaLista = st._sigL === sigL; st._sigL = sigL;
        // mudança feita por mim neste aparelho, ou em outro paciente: não redesenha a ficha aberta
        if (mesmaLista && (st.meus.has(p.atualizadoEm) || st._rv === p.id + p.atualizadoEm)) { syncDot(); return; }
      }
      renderDepois();
    });
  });
  window.addEventListener('hashchange', route);
  window.addEventListener('store-error', e => toast('Erro ao salvar: ' + (e.detail?.code || e.detail?.message || '')));
  window.addEventListener('online', syncDot); window.addEventListener('offline', syncDot);
}

function renderLogin() {
  app.innerHTML = `<div class="login">
    <div class="logo-wrap"><img class="logo-ctr" src="assets/logo-ctr.png" alt="CTR"></div>
    <h1>${esc(NOME_APP)}</h1><p>${esc(SUBTITULO.toUpperCase())}</p>
    <form class="card" id="flogin">
      <div class="f"><label>E-mail</label><input name="email" type="email" autocomplete="username" required></div>
      <div class="f"><label>Senha</label><input name="senha" type="password" autocomplete="current-password" required></div>
      <button class="btn block">Entrar</button>
      <div class="lk2"><button type="button" class="linkbtn" id="esqueci">Esqueci minha senha</button><button type="button" class="linkbtn" id="primeiro">Primeiro acesso? Criar senha</button></div>
      <div class="avisos"><ul>
        <li>Acesso restrito à equipe autorizada. Os dados são confidenciais e protegidos pela LGPD (Lei 13.709/2018).</li>
        <li>Ferramenta de apoio: não substitui o prontuário nem a avaliação médica.</li>
      </ul></div>
    </form></div>`;
  $('#flogin').onsubmit = async e => {
    e.preventDefault(); const f = e.target;
    try { await S.login(f.email.value, f.senha.value); } catch (er) { toast('E-mail ou senha incorretos'); }
  };
  $('#primeiro').onclick = () => primeiroAcesso($('#flogin').email.value);
  $('#esqueci').onclick = async () => { const em = $('#flogin').email.value; if (!em) return toast('Digite o e-mail'); try { await S.resetSenha(em); toast('Enviamos um link para o e-mail'); } catch (e) { toast('Não foi possível enviar'); } };
}

function primeiroAcesso(em0 = '') {
  openModal({
    title: 'Primeiro acesso',
    body: `<p class="muted small">Use o e-mail que o administrador da equipe liberou. A senha é sua: ninguém da clínica nem do suporte tem acesso a ela.</p>
      <form id="fpa" class="fg1"><div class="f"><label>E-mail</label><input name="email" type="email" autocomplete="username" required value="${esc(em0)}"></div>
      <div class="f"><label>Crie uma senha (mínimo 8 caracteres)</label><input name="s1" type="password" autocomplete="new-password" minlength="8" required></div>
      <div class="f"><label>Repita a senha</label><input name="s2" type="password" autocomplete="new-password" minlength="8" required></div></form>`,
    foot: `<button class="btn ghost" data-close>Cancelar</button><button class="btn" id="pacria">Criar senha e entrar</button>`,
    onMount: md => {
      $('#pacria', md).onclick = async () => {
        const f = $('#fpa', md); if (!f.reportValidity()) return;
        if (f.s1.value !== f.s2.value) return toast('As senhas não conferem');
        if (f.s1.value.length < 8) return toast('A senha precisa ter pelo menos 8 caracteres');
        try { await E.criarConta(f.email.value, f.s1.value); closeModal(); toast('Senha criada'); }
        catch (er) {
          const c = er?.code || '';
          toast(c.includes('email-already-in-use') ? 'Este e-mail já tem senha. Use "Entrar" ou "Esqueci minha senha".' : c.includes('weak-password') ? 'Senha fraca: use pelo menos 8 caracteres' : c.includes('invalid-email') ? 'E-mail inválido' : 'Não foi possível criar a senha agora');
        }
      };
    },
  });
}

// =====================================================================
// Estrutura (menu lateral no computador, barra inferior no celular)
// =====================================================================
const NAV = [
  ['lista', 'Pacientes', I.pac, '#/'], ['agenda', 'Diálise', I.gota, '#/agenda'], ['passagem', 'Passagem', I.prancheta, '#/passagem'],
];
const FERR = [
  ['enfermagem', 'Relatório enfermagem', I.doc, '#/enfermagem'], ['importar', 'Importar exames', I.frasco, '#/importar'], ['novos', 'Importar pacientes', I.importa, '#/importar/pacientes'],
  ['antigos', 'Pacientes antigos', I.relogio, '#/antigos'], ['mais', 'Mais', I.mais, '#/mais'],
];
function montarShell() {
  st._hsig = (st.config.hospitais || []).map(h => h.id + h.nome).join('|');
  app.innerHTML = `<div class="shell ${st.recolhido ? 'recolhido' : ''}">
    <aside class="side">
      <a class="marca" href="#/"><img src="assets/logo-ctr.png" alt=""><span><b>${esc(NOME_APP)}</b><small>${esc(SUBTITULO)}</small></span></a>
      <nav>${NAV.map(n => `<a href="${n[3]}" data-v="${n[0]}">${n[2]}<span>${n[1]}</span></a>`).join('')}
        <div class="nav-t">Ferramentas</div>${FERR.map(n => `<a href="${n[3]}" data-v="${n[0]}">${n[2]}<span>${n[1]}</span></a>`).join('')}</nav>
      <div class="side-foot"><div class="eu"><b>${esc(nomeUsuario())}</b><small>${esc(registro() || 'Nefrologia')}</small></div>
        <button class="linkbtn" id="recolher">${I.recolher}<span>Recolher</span></button></div>
    </aside>
    <div class="main">
      <header class="hdr"><div class="hdr-in">
        <img class="toplogo" src="assets/logo-ctr.png" alt="">
        ${(st.config.hospitais || []).length <= 3 ? `<div class="hseg" role="tablist" aria-label="Hospital">${(st.config.hospitais || []).map(h => `<button role="tab" data-h="${h.id}" class="${h.id === st.hosp ? 'on' : ''}" aria-selected="${h.id === st.hosp}" title="${esc(h.nome)}">${esc(hospCurto(h))}</button>`).join('')}</div>`
          : `<label class="hosp">${I.trocar}<select id="selhosp" aria-label="Hospital">${(st.config.hospitais || []).map(h => `<option value="${h.id}" ${h.id === st.hosp ? 'selected' : ''}>${esc(h.sigla)} - ${esc(h.nome)}</option>`).join('')}</select></label>`}
        <span class="grow"></span><span id="sync"></span>
        <button class="iconbtn" id="tema" aria-label="Tema">${st.escuro ? I.sol : I.lua}</button>
      </div></header>
      <main id="view"></main>
    </div>
    <nav class="bnav">${[...NAV, FERR[0], FERR[3]].map(n => `<a href="${n[3]}" data-v="${n[0]}">${n[2]}<span>${n[1].replace('Importar exames', 'Exames')}</span></a>`).join('')}</nav>
  </div>`;
  const trocaHosp = id => { st.hosp = id; lsSet('hosp', st.hosp); st.filtro = 'todos'; $$('.hseg button').forEach(b => { b.classList.toggle('on', b.dataset.h === id); b.setAttribute('aria-selected', b.dataset.h === id); }); if (location.hash.startsWith('#/p/')) location.hash = '#/'; else render(); toast(hospital().nome); };
  const sh = $('#selhosp'); if (sh) sh.onchange = e => trocaHosp(e.target.value);
  $$('.hseg button').forEach(b => b.onclick = () => { if (b.dataset.h !== st.hosp) trocaHosp(b.dataset.h); });
  $('#tema').onclick = () => { st.escuro = !st.escuro; lsSet('escuro', st.escuro ? '1' : ''); document.documentElement.classList.toggle('escuro', st.escuro); $('#tema').innerHTML = st.escuro ? I.sol : I.lua; };
  $('#recolher').onclick = () => { st.recolhido = !st.recolhido; lsSet('recolhido', st.recolhido ? '1' : ''); $('.shell').classList.toggle('recolhido', st.recolhido); };
  syncDot();
}
function syncDot() {
  const el = $('#sync'); if (!el) return;
  const demo = S.getMode() !== 'firebase';
  el.innerHTML = demo ? '<span class="badge demo">Demonstração</span>' : !navigator.onLine ? '<span class="badge off">Sem internet · salvo no aparelho</span>' : st.pend ? '<span class="badge pend">Sincronizando</span>' : '<span class="badge ok">Sincronizado</span>';
}

// =====================================================================
// Rotas
// =====================================================================
function route() {
  if (!st.user || !$('.shell')) return;
  const h = location.hash;
  let m;
  if ((m = h.match(/^#\/p\/([^/]+)(?:\/(\w+))?/))) {
    if (st.pid !== m[1]) { st.dataAval = hojeISO(); }
    st.view = 'ficha'; st.pid = m[1]; st.tab = m[2] || 'hoje';
  } else if ((m = h.match(/^#\/(agenda|passagem|importar|antigos|mais|calc|relatorio|uso|enfermagem)(?:\/(\w+))?/))) { st.view = m[1]; st.sub = m[2]; st.pid = null; }
  else { st.view = 'lista'; st.pid = null; }
  render(true);
}
// Está digitando ou com uma janela aberta? Então não redesenha agora (evita a página "pular" e perder o foco).
function editando() {
  const a = document.activeElement;
  if ($('.modal-bg')) return true;
  return !!(a && a !== document.body && a.closest?.('#view') && (/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) || a.isContentEditable));
}
function renderDepois() { if (editando()) { st._pend = true; return; } st._pend = false; render(); }
document.addEventListener('focusout', () => setTimeout(() => { if (st._pend && !editando()) { st._pend = false; render(); } }, 500));
function render(novaTela) {
  if (!$('.shell')) return;
  const v = $('#view');
  const y = scrollY;
  // guarda o campo em foco para devolver o cursor no mesmo lugar depois de redesenhar
  const ae = document.activeElement; let foco = null;
  if (!novaTela && ae && ae.closest?.('#view') && (ae.id || ae.name)) { foco = { id: ae.id, name: ae.name, ss: ae.selectionStart, se: ae.selectionEnd }; }
  st._pend = false;
  document.body.dataset.view = st.view;
  $$('.side a[data-v], .bnav a[data-v]').forEach(a => {
    const on = a.dataset.v === st.view || (st.view === 'ficha' && a.dataset.v === 'lista') || (st.view === 'importar' && a.dataset.v === (st.sub === 'pacientes' ? 'novos' : 'importar') && a.closest('.side')) || (st.view === 'importar' && a.dataset.v === 'importar' && a.closest('.bnav')) || (st.view === 'calc' && a.dataset.v === 'mais');
    a.classList.toggle('on', on);
  });
  const sel = $('#selhosp'); if (sel && sel.value !== st.hosp) sel.value = st.hosp;
  $$('.hseg button').forEach(b => b.classList.toggle('on', b.dataset.h === st.hosp));
  syncDot();
  const fn = { lista: vLista, ficha: vFicha, agenda: vAgenda, passagem: vPassagem, importar: vImportar, antigos: vAntigos, mais: vMais, calc: vCalc, relatorio: vRelatorio, uso: vUso, enfermagem: vEnfermagem }[st.view] || vLista;
  // mantém a altura durante a troca do conteúdo: sem isso o navegador "sobe" a página
  if (!novaTela) v.style.minHeight = v.offsetHeight + 'px';
  fn(v);
  if (novaTela) window.scrollTo({ top: st.view === 'lista' ? (st.listaY || 0) : 0, behavior: 'instant' });
  else {
    window.scrollTo({ top: y, behavior: 'instant' });
    if (foco) { const el = foco.id ? document.getElementById(foco.id) : $(`#view [name="${CSS.escape(foco.name)}"]`); if (el) { try { el.focus({ preventScroll: true }); if (foco.ss != null && el.setSelectionRange) el.setSelectionRange(foco.ss, foco.se); } catch (e) {} } }
    requestAnimationFrame(() => { v.style.minHeight = ''; if (Math.abs(scrollY - y) > 2) window.scrollTo({ top: y, behavior: 'instant' }); });
  }
}
addEventListener('scroll', () => { if (st.view === 'lista') st.listaY = scrollY; }, { passive: true });

// =====================================================================
// Lista de pacientes
// =====================================================================
const ativosHosp = () => st.pacientes.filter(p => (p.hosp || 'hmsb') === st.hosp && C.ATIVOS.includes(p.status || 'acomp'));
const ordSetor = (a, b) => (a.setor || '').localeCompare(b.setor || '') || (num(a.leito) ?? 999) - (num(b.leito) ?? 999) || a.nome.localeCompare(b.nome);
function ordenados(lista) {
  const L = [...lista];
  if (st.ordem === 'nome') return L.sort((a, b) => a.nome.localeCompare(b.nome));
  if (st.ordem === 'categoria') { const o = { dialise: 0, candidato: 1, sem: 2 }; return L.sort((a, b) => o[categoriaAuto(a)] - o[categoriaAuto(b)] || ordSetor(a, b)); }
  return L.sort(ordSetor);
}
const temPrescHoje = p => (p.prescricoes || []).some(x => x.data === hojeISO() && x.status !== 'cancelada');
const feitaHoje = p => (p.sessoes || []).some(s => s.data === hojeISO() && s.status === 'realizada');
const novoParecer = p => p.aval1 === hojeISO() || p.novoParecer === hojeISO();
const avaliadoHoje = p => !!p.aval?.[hojeISO()]?.salvo;
// Triagem: exames de hoje (ou K crítico) ainda sem avaliação do dia
const naTriagem = p => !avaliadoHoje(p) && (!!p.exames?.[hojeISO()] || (ultimo(p, 'k')?.v ?? 0) >= 6);
const FILTROS = [
  ['todos', 'Todos', 'em acompanhamento', () => true], ['dialise', 'Em diálise', '', p => categoriaAuto(p) === 'dialise'],
  ['candidato', 'Candidatos', 'à diálise', p => categoriaAuto(p) === 'candidato'], ['sem', 'Sem diálise', '', p => categoriaAuto(p) === 'sem'],
  ['hoje', 'Diálise hoje', 'prescrita', temPrescHoje], ['feitas', 'Realizadas hoje', '', feitaHoje], ['novos', 'Novos pareceres', 'hoje', novoParecer],
];
function vLista(v) {
  const base = ativosHosp();
  const esc_ = escalaHosp();
  const tri = base.filter(naTriagem);
  const f = st.filtro === 'triagem' ? naTriagem : (FILTROS.find(x => x[0] === st.filtro) || FILTROS[0])[3];
  const q = semAcento(st.busca);
  const lista = ordenados(base.filter(f).filter(p => !q || semAcento(`${p.nome} ${p.leito} ${p.setor}`).includes(q)));
  v.innerHTML = `<div class="pg">
    <div class="pg-h"><div><h1 class="ttl">${esc(hospital().nome)}</h1><div class="muted small">Pacientes em acompanhamento</div></div>
      <div class="row"><a class="btn ghost sm hide-m" href="#/importar/pacientes">${I.importa}Importar pacientes</a><button class="btn sm" id="novo">${I.mais1}Paciente</button></div></div>
    <div class="escala">${[-1, 0, 1].map(n => `<div class="${n === 0 ? 'on' : ''}"><small>${['Ontem', 'Hoje', 'Amanhã'][n + 1]}</small><b>${esc(esc_[hojeISO(n)] || '-')}</b></div>`).join('')}</div>
    <div class="cont">${FILTROS.map(x => `<button data-f="${x[0]}" class="${st.filtro === x[0] ? 'on' : ''}"><b>${base.filter(x[3]).length}</b><span>${x[1]}</span><small>${x[2]}</small></button>`).join('')}</div>
    ${tri.length ? `<button class="triagem ${st.filtro === 'triagem' ? 'on' : ''}" data-f="triagem">${I.alerta}<span><b>${tri.length} paciente(s)</b> com exames novos aguardando avaliação</span>${I.prox}</button>` : ''}
    <div class="tools"><label class="busca">${I.busca}<input id="q" placeholder="Buscar por nome, leito ou setor" value="${esc(st.busca)}" autocomplete="off"></label></div>
    <div class="ordem"><span>Ordenar:</span>${[['setor', 'Setor/leito'], ['nome', 'Nome'], ['categoria', 'Categoria']].map(o => `<button data-o="${o[0]}" class="${st.ordem === o[0] ? 'on' : ''}">${o[1]}</button>`).join('')}
      ${st.filtro !== 'todos' || st.busca ? `<span class="grow"></span><span class="muted small">${lista.length} de ${base.length}</span><button class="linkbtn" id="limpar">${I.x}Limpar</button>` : ''}</div>
    <div id="lst">${listaHTML(lista)}</div></div>`;
  $$('[data-f]', v).forEach(b => b.onclick = () => { st.filtro = st.filtro === b.dataset.f && b.dataset.f !== 'todos' ? 'todos' : b.dataset.f; render(); });
  $$('[data-o]', v).forEach(b => b.onclick = () => { st.ordem = b.dataset.o; lsSet('ordem', st.ordem); render(); });
  const qi = $('#q'); qi.oninput = () => { st.busca = qi.value; const L = ordenados(base.filter(f).filter(p => { const s = semAcento(st.busca); return !s || semAcento(`${p.nome} ${p.leito} ${p.setor}`).includes(s); })); $('#lst').innerHTML = listaHTML(L); };
  const lp = $('#limpar'); if (lp) lp.onclick = () => { st.filtro = 'todos'; st.busca = ''; render(); };
  $('#novo').onclick = () => novoPaciente();
  avisoBackup(v);
}
// Cópia de segurança semanal: lembra o administrador e gera o arquivo com um toque
function avisoBackup(v) {
  if (S.getMode() !== 'firebase' || !ehAdmin()) return;
  let ult = 0; try { ult = +localStorage.getItem('nefrohosp_backup_em') || 0; } catch (e) {}
  const dias = ult ? Math.floor((Date.now() - ult) / 864e5) : null;
  if (dias != null && dias < 7) return;
  const pg = $('.pg', v) || v; const el = document.createElement('div'); el.className = 'notice aviso-bkp';
  el.innerHTML = `<b>Cópia de segurança</b> ${dias == null ? 'ainda não foi feita neste aparelho' : `feita há ${dias} dias`}. Guarde uma por semana em local seguro (computador ou pendrive da clínica).<div class="btnrow" style="margin-top:8px"><button class="btn sm" id="bkpja">Baixar agora</button><button class="btn sm ghost" id="bkpdepois">Lembrar amanhã</button></div>`;
  pg.insertBefore(el, pg.children[1] || null);
  $('#bkpja', el).onclick = () => { exportar('json'); el.remove(); };
  $('#bkpdepois', el).onclick = () => { try { localStorage.setItem('nefrohosp_backup_em', String(Date.now() - 6 * 864e5)); } catch (e) {} el.remove(); };
}
function listaHTML(lista) {
  if (!lista.length) return `<div class="vazio">Nenhum paciente neste filtro.</div>`;
  let h = '', grupo = null;
  for (const p of lista) {
    const g = st.ordem === 'setor' ? (p.setor || 'Sem setor') : st.ordem === 'categoria' ? CAT_TXT[categoriaAuto(p)] : null;
    if (g !== grupo) { if (grupo !== null || h) h += '</div>'; grupo = g; h += `${g ? `<div class="grp-t">${esc(g)}</div>` : ''}<div class="cards">`; }
    h += cardPac(p);
  }
  return h + '</div>';
}
function cardPac(p) {
  const cr = ultimo(p, 'cr'), k = ultimo(p, 'k'), cat = categoriaAuto(p);
  const diag = (p.diagAtuais || '').split('\n')[0] || 'Sem diagnóstico registrado';
  const v = (x, key) => x ? `<span class="${statusEx(key, x.v)}"><b>${key.toUpperCase()} ${fmtN(x.v)}</b> <small>(${fmtDm(x.d)})</small>${tendencia(p, key) && tendencia(p, key) !== '=' ? `<i>${tendencia(p, key)}</i>` : ''}</span>` : '';
  return `<a class="pcard" href="#/p/${p.id}/hoje">
    <div class="leito"><small>Leito</small><b>${esc(p.leito || '-')}</b></div>
    <div class="pinfo"><div class="pn">${esc(p.nome)}${p.idade ? ` <small>${p.idade}a</small>` : ''}</div>
      <div class="pm">${esc(p.setor || '')} · ${esc(diag)}</div>
      <div class="pv">${v(cr, 'cr')}${v(k, 'k')}</div>
      <div class="pt"><span class="cat ${cat}">${CAT_TXT[cat]}</span>${novoParecer(p) ? '<span class="cat novo">Novo parecer</span>' : ''}${avaliadoHoje(p) ? '<span class="cat ok">Avaliado hoje</span>' : ''}${temPrescHoje(p) && !feitaHoje(p) ? '<span class="cat hd">HD hoje</span>' : ''}</div></div>
    <span class="chev">${I.prox}</span></a>`;
}

// =====================================================================
// Formulários genéricos
// =====================================================================
function openModal({ title, body, foot, onMount, largo }) {
  const root = $('#modal-root');
  root.innerHTML = `<div class="modal-bg"><div class="modal ${largo ? 'largo' : ''}" role="dialog" aria-modal="true">
    <div class="modal-h"><h2>${esc(title)}</h2><button class="iconbtn" data-close aria-label="Fechar">${I.x}</button></div>
    <div class="modal-b">${body}</div>${foot ? `<div class="modal-f">${foot}</div>` : ''}</div></div>`;
  const bg = root.firstElementChild;
  bg.addEventListener('click', e => { if (e.target === bg || e.target.closest('[data-close]')) closeModal(); });
  document.body.classList.add('travado');
  onMount && onMount(bg.querySelector('.modal'));
  return bg.querySelector('.modal');
}
function closeModal() { $('#modal-root').innerHTML = ''; document.body.classList.remove('travado'); if (st._pend) setTimeout(() => { if (st._pend && !editando()) { st._pend = false; render(); } }, 50); }
const inp = (name, label, val = '', { type = 'text', dec, cls = '', ph = '', attrs = '' } = {}) =>
  `<div class="f ${cls}"><label>${esc(label)}</label><input name="${name}" type="${dec ? 'text' : type}" ${dec ? 'inputmode="decimal" data-num' : ''} value="${esc(val ?? '')}" placeholder="${esc(ph)}" ${attrs}></div>`;
const sel = (name, label, opts, val = '', { cls = '' } = {}) =>
  `<div class="f ${cls}"><label>${esc(label)}</label><select name="${name}"><option value=""></option>${opts.map(o => { const [v, t] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(v)}" ${String(v) === String(val ?? '') ? 'selected' : ''}>${esc(t)}</option>`; }).join('')}</select></div>`;
const ta = (name, label, val = '', { cls = 'full', ph = '', rows = 3 } = {}) => `<div class="f ${cls}"><label>${esc(label)}</label><textarea name="${name}" rows="${rows}" placeholder="${esc(ph)}">${esc(val ?? '')}</textarea></div>`;
function lerForm(form) {
  const o = {};
  $$('input, select, textarea', form).forEach(el => {
    if (!el.name) return;
    if (el.type === 'checkbox') { if (el.dataset.multi !== undefined) { o[el.name] ??= []; if (el.checked) o[el.name].push(el.value); } else o[el.name] = el.checked; return; }
    if (el.type === 'radio') { if (el.checked) o[el.name] = el.value; else o[el.name] ??= ''; return; }
    o[el.name] = el.dataset.num !== undefined ? num(el.value) : el.value.trim();
  });
  return o;
}
// Chips (botões de toque). data-campo + data-valor; multi = vários.
function chips(campo, opts, val, { multi = false, cls = '' } = {}) {
  const vs = multi ? (val || []) : [val];
  return `<div class="chips ${cls}" data-campo="${campo}" ${multi ? 'data-multi' : ''}>${opts.map(o => { const [v, t] = Array.isArray(o) ? o : [o, o]; return `<button type="button" class="ch ${vs.includes(v) ? 'on' : ''}" data-valor="${esc(v)}">${esc(t)}</button>`; }).join('')}</div>`;
}
function ligaChips(raiz, aoMudar) {
  raiz.addEventListener('click', e => {
    const b = e.target.closest('.ch'); if (!b) return;
    const g = b.closest('.chips'); const multi = g.dataset.multi !== undefined;
    if (multi) b.classList.toggle('on');
    else { const ja = b.classList.contains('on'); $$('.ch', g).forEach(x => x.classList.remove('on')); if (!ja) b.classList.add('on'); }
    const vals = $$('.ch.on', g).map(x => x.dataset.valor);
    aoMudar(g.dataset.campo, multi ? vals : (vals[0] || ''));
  });
}


// Janelas próprias de confirmação e de texto (no lugar de confirm/prompt do navegador)
function dialogo(msg, { campo = null, ok = 'Confirmar', perigo = false } = {}) {
  return new Promise(res => {
    const r = $('#dlg-root');
    r.innerHTML = `<div class="dlg-bg"><div class="dlg" role="alertdialog" aria-modal="true"><p>${esc(msg)}</p>
      ${campo !== null ? `<input id="dlgi" value="${esc(campo)}" inputmode="${/^[\d.,-]*$/.test(campo) ? 'decimal' : 'text'}">` : ''}
      <div class="row"><button class="btn ghost" data-r="0">Cancelar</button><button class="btn ${perigo ? 'danger' : ''}" data-r="1">${esc(ok)}</button></div></div></div>`;
    const fim = v => { r.innerHTML = ''; res(v); };
    const i = $('#dlgi', r); if (i) { i.focus(); i.select(); i.onkeydown = e => { if (e.key === 'Enter') fim(i.value); }; }
    $$('[data-r]', r).forEach(b => b.onclick = () => fim(b.dataset.r === '1' ? (i ? i.value : true) : (i ? null : false)));
  });
}
const confirmar = (m, o = {}) => dialogo(m, { perigo: true, ...o });
const perguntar = (m, v = '') => dialogo(m, { campo: v, ok: 'OK' });

// ---------------- Novo paciente / edição rápida ----------------
function formPaciente(p = null) {
  const novo = !p; p = p || {};
  openModal({
    title: novo ? 'Novo paciente' : 'Editar identificação',
    body: `<form class="fg" id="fp">
      ${inp('nome', 'Nome completo *', p.nome, { cls: 'full', attrs: 'required autocapitalize="characters"' })}
      ${inp('idade', 'Idade', p.idade, { dec: true })}${sel('sexo', 'Sexo', [['M', 'Masculino'], ['F', 'Feminino']], p.sexo || 'M')}
      <div class="f"><label>Setor *</label><input name="setor" list="setores" value="${esc(p.setor || '')}" required></div>${inp('leito', 'Leito', p.leito)}
      ${inp('prontuario', 'Prontuário', p.prontuario)}${inp('admissao', 'Admissão hospitalar', p.admissao || hojeISO(), { type: 'date' })}
      ${novo ? ta('diagAtuais', 'Diagnósticos atuais / motivo do parecer', '', { rows: 2 }) + ta('diagPrevios', 'Diagnósticos prévios e comorbidades', '', { rows: 2 }) : ''}
      <datalist id="setores">${C.SETORES.map(s => `<option value="${esc(s)}">`).join('')}</datalist></form>`,
    foot: `${novo ? '' : `<button class="btn ghost danger-t" id="delp">${I.lixo}Excluir</button><span style="flex:1"></span>`}<button class="btn ghost" data-close>Cancelar</button><button class="btn" id="okp">${novo ? 'Cadastrar' : 'Salvar'}</button>`,
    onMount: m => {
      const dp = $('#delp', m); if (dp) dp.onclick = () => { closeModal(); setTimeout(() => excluirPaciente(p), 60); };
      $('#okp', m).onclick = () => {
        const f = $('#fp', m); if (!f.reportValidity()) return;
        const d = lerForm(f); d.nome = up(d.nome);
        if (novo) {
          const np = { ...d, hosp: st.hosp, status: 'acomp', categoria: 'sem', exames: {}, aval: {}, prescricoes: [], sessoes: [], acessos: [], evolucoes: [], sorologias: {}, hist: [], aval1: hojeISO(), novoParecer: hojeISO(), criadoEm: new Date().toISOString() };
          const id = salvar(np, 'cadastrou paciente'); closeModal(); location.hash = `#/p/${id}/hoje`; toast('Paciente cadastrado');
        } else {
          if ((d.setor !== p.setor || d.leito !== p.leito) && p.setor) { p.hist = [...(p.hist || []), { data: hojeISO(), de: `${p.setor} ${p.leito || ''}`.trim(), para: `${d.setor} ${d.leito || ''}`.trim() }]; }
          Object.assign(p, d); salvar(p, 'editou identificação'); closeModal(); render(); toast('Salvo');
        }
      };
    },
  });
}

// =====================================================================
// Ficha do paciente
// =====================================================================
const TABS = [['hoje', 'Hoje'], ['cadastro', 'Cadastro'], ['exames', 'Exames'], ['dialise', 'Diálise'], ['acessos', 'Acessos'], ['evolucoes', 'Evoluções'], ['documentos', 'Documentos']];
function vizinhos() {
  const L = ordenados(ativosHosp()); const i = L.findIndex(x => x.id === st.pid);
  return { L, i, ant: L[i - 1], prox: L[i + 1] };
}
function vFicha(v) {
  const p = pac();
  if (!p) { v.innerHTML = `<div class="vazio">Paciente não encontrado. <a href="#/">Voltar</a></div>`; return; }
  const { L, i, ant, prox } = vizinhos(); const cat = categoriaAuto(p);
  v.innerHTML = `<div class="ficha">
    <div class="fh">
      <a class="iconbtn fh-lista" href="#/" aria-label="Voltar à lista">${I.pac}</a>
      <a class="iconbtn" href="${ant ? `#/p/${ant.id}/${st.tab}` : '#'}" aria-label="Paciente anterior" ${ant ? '' : 'aria-disabled="true" style="opacity:.25;pointer-events:none"'}>${I.voltar}</a>
      <div class="fh-c"><div class="fh-n"><span>${esc(p.nome)}</span><button class="iconbtn sm" id="editid" aria-label="Editar">${I.lapis}</button></div>
        <div class="fh-m">${p.idade ? p.idade + ' anos · ' : ''}${esc(p.setor || '')}${p.leito ? ' - Leito ' + esc(p.leito) : ''}${i >= 0 ? ` · ${i + 1}/${L.length}` : ''}</div>
        <span class="cat ${cat}">${CAT_TXT[cat]}</span>${!C.ATIVOS.includes(p.status || 'acomp') ? ` <span class="cat sem">${esc((C.STATUS.find(s => s[0] === p.status) || [])[1] || '')}</span>` : ''}</div>
      <a class="iconbtn" href="${prox ? `#/p/${prox.id}/${st.tab}` : '#'}" aria-label="Próximo paciente" ${prox ? '' : 'aria-disabled="true" style="opacity:.25;pointer-events:none"'}>${I.prox}</a>
      <button class="iconbtn fh-lista" id="fmenu" aria-label="Opções do paciente">${I.kebab}</button>
    </div>
    <div class="tabs" role="tablist">${TABS.map(t => `<a href="#/p/${p.id}/${t[0]}" class="${st.tab === t[0] ? 'on' : ''}">${t[1]}</a>`).join('')}</div>
    <div id="tabc"></div>
    ${st.tab !== 'hoje' && L.length > 1 ? `<div class="pnav">${navPacHtml(ant, prox, i, L.length)}</div>` : ''}</div>`;
  $('#editid').onclick = () => formPaciente(p);
  $('#fmenu').onclick = () => menuPaciente(p);
  st._rv = p.id + p.atualizadoEm; st._sigL = ativosHosp().map(x => x.id + (x.leito || '') + (x.status || '')).join('|');
  reg('abriu a ficha', p, { agrupar: 30 * 60 * 1000 });
  const t = $('.tabs a.on', v); if (t) t.scrollIntoView({ inline: 'center', block: 'nearest' });
  ligaSwipe($('.fh', v), ant, prox);
  ({ hoje: tHoje, cadastro: tCadastro, exames: tExames, dialise: tDialise, acessos: tAcessos, evolucoes: tEvolucoes, documentos: tDocumentos }[st.tab] || tHoje)($('#tabc'), p);
}
// Barra de navegação entre pacientes (anterior / próximo, com nome)
const curtoNome = n => { const w = String(n || '').trim().split(/\s+/); return w.length > 2 ? `${w[0]} ${w[w.length - 1]}` : w.join(' '); };
function navPacHtml(ant, prox, i, n) {
  const b = (x, dir) => x
    ? `<a class="pn ${dir}" href="#/p/${x.id}/${st.tab}">${dir === 'ant' ? I.voltar : ''}<span><small>${dir === 'ant' ? 'Anterior' : 'Próximo'}${x.leito ? ' · leito ' + esc(x.leito) : ''}</small><b>${esc(curtoNome(x.nome))}</b></span>${dir === 'prox' ? I.prox : ''}</a>`
    : `<span class="pn ${dir} off"><span><small>${dir === 'ant' ? 'Anterior' : 'Próximo'}</small><b>${dir === 'ant' ? 'início da lista' : 'fim da lista'}</b></span></span>`;
  return `<div class="pnav-in">${b(ant, 'ant')}<span class="pn-i">${i + 1}/${n}</span>${b(prox, 'prox')}</div>`;
}
function menuPaciente(p) {
  openModal({
    title: p.nome,
    body: `<div class="mlist">
      <button class="mi" id="mi-ed">${I.lapis}<span><b>Editar identificação</b><small>nome, idade, setor, leito, prontuário</small></span></button>
      <button class="mi" id="mi-st">${I.check}<span><b>Alta, transferência ou óbito</b><small>tira o paciente da lista ativa, sem apagar o histórico</small></span></button>
      <button class="mi danger" id="mi-del">${I.lixo}<span><b>Excluir paciente</b><small>apaga o cadastro e todos os registros</small></span></button></div>`,
    onMount: m => {
      $('#mi-ed', m).onclick = () => { closeModal(); setTimeout(() => formPaciente(p), 60); };
      $('#mi-st', m).onclick = () => { closeModal(); setTimeout(() => mudarStatus(p), 60); };
      $('#mi-del', m).onclick = () => { closeModal(); setTimeout(() => excluirPaciente(p), 60); };
    },
  });
}
function mudarStatus(p) {
  openModal({
    title: 'Situação do paciente',
    body: `<div class="mlist">${C.STATUS.map(s => `<button class="mi ${p.status === s[0] || (!p.status && s[0] === 'acomp') ? 'on' : ''}" data-st="${s[0]}"><span><b>${esc(s[1])}</b></span></button>`).join('')}</div>`,
    onMount: m => $$('[data-st]', m).forEach(b => b.onclick = () => {
      const novo = b.dataset.st; const sai = !C.ATIVOS.includes(novo) && C.ATIVOS.includes(p.status || 'acomp');
      const { prox, ant } = vizinhos();
      p.status = novo; if (sai) { p.desfecho = hojeISO(); p.encerradoEm = hojeISO(); }
      salvar(p, `mudou a situação para "${(C.STATUS.find(x => x[0] === novo) || [])[1]}"`); closeModal();
      toast(sai ? 'Paciente saiu da lista ativa (fica em Pacientes antigos)' : 'Situação atualizada');
      if (sai) { const alvo = prox || ant; location.hash = alvo ? `#/p/${alvo.id}/${st.tab}` : '#/'; } else render();
    }),
  });
}
async function excluirPaciente(p) {
  if (!podeEditar()) return toast('Seu perfil é somente leitura');
  if (!await confirmar(`Excluir ${p.nome} e todos os registros (exames, evoluções, diálises)? Não dá para desfazer. Para tirar da lista sem apagar, use "Alta, transferência ou óbito".`, { ok: 'Excluir definitivamente' })) return;
  const { prox, ant } = vizinhos();
  reg('excluiu paciente', p); S.deletePaciente(p.id); toast('Paciente excluído');
  const alvo = prox || ant; location.hash = alvo && alvo.id !== p.id ? `#/p/${alvo.id}/${st.tab}` : '#/';
}
// setas do teclado (computador): anterior / próximo
document.addEventListener('keydown', e => {
  if (st.view !== 'ficha' || e.altKey || e.ctrlKey || e.metaKey || $('.modal-bg')) return;
  if (/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName) || document.activeElement?.isContentEditable) return;
  if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
  const { ant, prox } = vizinhos(); const alvo = e.key === 'ArrowLeft' ? ant : prox;
  if (alvo) { e.preventDefault(); location.hash = `#/p/${alvo.id}/${st.tab}`; }
});
function ligaSwipe(el, ant, prox) {
  let x0 = null, y0 = null;
  el.addEventListener('touchstart', e => { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; }, { passive: true });
  el.addEventListener('touchend', e => {
    if (x0 == null) return; const dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0; x0 = null;
    if (Math.abs(dx) > 60 && Math.abs(dy) < 50) { const alvo = dx < 0 ? prox : ant; if (alvo) location.hash = `#/p/${alvo.id}/${st.tab}`; }
  }, { passive: true });
}

// ---------------- Aba HOJE ----------------
function avalAnterior(p, data) {
  const ds = Object.keys(p.aval || {}).filter(d => d < data).sort();
  return ds.length ? { d: ds[ds.length - 1], a: p.aval[ds[ds.length - 1]] } : null;
}
const antTxt = (ant, campo, fmt) => {
  if (!ant) return '';
  let v = ant.a[campo]; if (v == null || v === '' || (Array.isArray(v) && !v.length)) return '';
  v = fmt ? fmt(v) : Array.isArray(v) ? v.join(', ') : v;
  return `<span class="ant">ant.: ${esc(up(v))}</span>`;
};
function tabelaCompacta(p, n = 5) {
  const ds = datasExames(p).slice(-n);
  if (!ds.length) return '<div class="muted small">Sem exames. Use a aba Exames ou Importar exames.</div>';
  const ks = C.EXAMES.filter(e => ds.some(d => p.exames[d][e.k] != null && p.exames[d][e.k] !== '')).map(e => e.k);
  const trs = ss => ds.map(d => { const s = ss.find(x => x.data === d); return `<td class="trs">${s ? (s.status === 'realizada' ? `${s.mod}` : `<i>${s.mod}?</i>`) : ''}</td>`; }).join('');
  const sessP = [...sessoesFeitas(p), ...(p.prescricoes || []).filter(x => x.status !== 'cancelada' && !sessoesFeitas(p).some(s => s.data === x.data)).map(x => ({ data: x.data, mod: x.mod, status: 'prescrita' }))];
  return `<div class="hscroll"><table class="tex"><thead><tr><th>Exame</th>${ds.map((d, j) => `<th class="${j === ds.length - 1 ? 'ult' : ''}">${fmtDm(d)}</th>`).join('')}</tr></thead><tbody>
    ${ks.map(k => `<tr><th>${C.exameByKey[k].s}</th>${ds.map((d, j) => { const v = p.exames[d][k]; return `<td class="${statusEx(k, v)}${j === ds.length - 1 ? ' ult' : ''}">${v == null || v === '' ? '' : fmtN(v)}</td>`; }).join('')}</tr>`).join('')}
    <tr><th>TRS</th>${trs(sessP)}</tr></tbody></table></div>`;
}
function tHoje(c, p) {
  const data = st.dataAval;
  const a = JSON.parse(JSON.stringify(p.aval?.[data] || {}));
  const ant = avalAnterior(p, data);
  const ss = sessoesFeitas(p), ult = ss[ss.length - 1], ac = acessoAtivo(p);
  const ufOntem = (p.sessoes || []).find(s => s.data === somaDias(data, -1) && s.status === 'realizada');
  if (a.uf == null && ufOntem?.uf != null) a.uf = ufOntem.uf;
  const dAcomp = p.aval1 ? diasEntre(p.aval1, data) + 1 : null;
  const existe = !!p.aval?.[data]?.salvo;
  c.innerHTML = `<div class="hoje">
   <div class="col-a">
    <section class="card dxcard"><h3><span class="secn">01</span>Contexto do acompanhamento <small class="muted" id="dxst"></small></h3>
      <div class="dxg"><div class="f"><label for="dxa">Diagnósticos atuais <small>(um por linha)</small></label><textarea id="dxa" rows="2" placeholder="Ex.: LRA KDIGO 3 por sepse de foco pulmonar">${esc(p.diagAtuais || '')}</textarea>
        <div class="dxadd" data-alvo="dxa">${C.DX_ATUAIS.map(x => `<button type="button" class="dxc">+ ${esc(x)}</button>`).join('')}</div></div>
      <div class="f"><label for="dxp">Diagnósticos prévios e comorbidades</label><textarea id="dxp" rows="2" placeholder="Ex.: HAS, DM2, DRC estágio 3b">${esc(p.diagPrevios || '')}</textarea>
        <div class="dxadd" data-alvo="dxp">${C.DX_PREVIOS.map(x => `<button type="button" class="dxc">+ ${esc(x)}</button>`).join('')}</div></div></div>
      <div class="f"><label for="dxadm">Admissão <small>(motivo da internação e história resumida)</small></label><textarea id="dxadm" rows="2" placeholder="Ex.: Admitido em 10/12 por pneumonia comunitária grave, evoluiu com oligúria">${esc(p.historiaAdm || '')}</textarea></div>
      <div class="muted tiny">Ficam salvos no paciente e passam para as próximas evoluções. Toque em um diagnóstico para acrescentar; edite livremente no texto.</div></section>
    <section class="card"><h3>Exames <span><a class="linkbtn" href="#/p/${p.id}/exames">${I.grafico}Gráficos e tabela completa</a></span></h3>${tabelaCompacta(p)}</section>
    <section class="card"><h3>Situação clínica</h3>
      <div class="sit"><span class="cat ${categoriaAuto(p)}">${CAT_TXT[categoriaAuto(p)]}</span>${dAcomp ? `<span>D${dAcomp} de acompanhamento</span>` : ''}</div>
      <div class="kv"><div><span class="k">Acesso</span><span class="v">${ac ? esc(ac.tipo + (ac.sitio ? ' - ' + ac.sitio : '')) : `sem acesso registrado <a href="#/p/${p.id}/acessos">registrar</a>`}</span></div>
      <div><span class="k">Última diálise</span><span class="v">${ult ? `${fmtD(ult.data)} (${esc(ult.mod)}${ult.uf != null ? ' ' + ult.uf + ' mL' : ''})` : '-'}</span></div></div>
      <div class="f dataav"><label>Data da avaliação</label><input type="date" id="dataav" value="${data}" max="${hojeISO(1)}"></div>
      <div class="muted small" id="regst">${existe ? `Registro existente - editando.${a.autor ? ' Último registro: ' + esc(a.autor) + (a.em ? ' ' + esc(a.em) : '') : ''}` : 'Nova avaliação. Salva automaticamente enquanto você preenche.'}</div>
    </section>
    <form id="fa" autocomplete="off">
    <div class="secttl"><span class="secn">02</span>Avaliação do dia</div>
    <section class="card"><h3>Sinais vitais</h3><div class="g5">
      ${inp('pas', 'PAS', a.pas, { dec: true, ph: 'mmHg' })}${inp('pad', 'PAD', a.pad, { dec: true, ph: 'mmHg' })}
      <div class="f"><label>PAM</label><input id="pam" readonly value="${a.pas && a.pad ? Math.round((+a.pas + 2 * a.pad) / 3) : ''}" placeholder="auto"></div>
      ${inp('fc', 'FC', a.fc, { dec: true, ph: 'bpm' })}${inp('spo2', 'SpO2', a.spo2, { dec: true, ph: '%' })}</div>
      <div class="g2">${inp('peso', 'Peso atual (kg)', a.peso, { dec: true })}<div class="f"><label>Peso seco (kg)</label><input name="_pesoSeco" inputmode="decimal" value="${esc(p.pesoSeco ?? '')}"></div></div>
    </section>
    <section class="card"><h3>Edema ${antTxt(ant, 'edema')}</h3>${chips('edema', C.EDEMA, a.edema)}</section>
    <section class="card"><h3>Suporte respiratório ${antTxt(ant, 'resp')}</h3>${chips('resp', C.RESP, a.resp)}
      <h4>Drogas vasoativas ${antTxt(ant, 'dva')}</h4>${chips('dva', C.DVA, a.dva)}
      <div class="f ${a.dva === 'Em uso de DVA' ? '' : 'hidden'}" id="dvadose"><input name="dvaDose" placeholder="Qual e dose (ex.: noradrenalina 0,2 mcg/kg/min)" value="${esc(a.dvaDose || '')}"></div></section>
    <section class="card"><h3>Queixas e sintomas urêmicos ${antTxt(ant, 'queixas')}</h3>${chips('queixas', C.QUEIXAS, a.queixas, { multi: true })}
      <h4>Sintomas urêmicos</h4>${chips('uremicos', C.UREMICOS, a.uremicos)}</section>
    <section class="card"><h3>Diurese ${antTxt(ant, 'diurese')}</h3>${chips('diurese', C.DIURESE, a.diurese, { multi: true })}
      <div class="g2">${inp('vol', 'Volume (mL)', a.vol, { dec: true, ph: 'mL' })}${inp('per', 'Período (h)', a.per ?? 24, { dec: true })}</div>
      <div class="muted small" id="dkg"></div></section>
    <section class="card"><h3>Balanço hídrico e UF ${antTxt(ant, 'bh', v => 'BH ' + (v > 0 ? '+' : '') + v)}</h3>
      <div class="g2">${inp('bh', 'BH (mL)', a.bh, { dec: true, attrs: 'inputmode="numeric"' })}${inp('uf', 'UF do dia anterior (mL)', a.uf, { dec: true })}</div>
      ${ufOntem ? `<div class="muted small">UF da sessão de ${fmtDm(ufOntem.data)} preenchida automaticamente.</div>` : ''}</section>
    <section class="card"><h3>Evolução clínica</h3>${chips('evol', C.EVOLUCAO, a.evol, { multi: true })}
      ${(a.frases || []).length ? chips('frases', a.frases, a.frases, { multi: true }) : ''}
      <button type="button" class="linkbtn" id="frase">${I.mais1}frase</button>
      ${ta('interc', 'Intercorrências clínicas relevantes', a.interc, { rows: 2 })}</section>
    <div class="secttl"><span class="secn">03</span>Exames e decisão</div>
    <section class="card"><h3>Laboratório <small class="muted">marque os dias que entram na evolução</small></h3>
      ${diasLabHtml(p, data, a)}
      ${ta('lab', 'Complemento do laboratório (opcional)', a.lab, { rows: 2, ph: 'Ex.: gasometria venosa de hoje, resultado parcial de cultura...' })}
      ${ta('exInt', 'Exames de interesse (culturas, sorologias, outros)', a.exInt, { rows: 2 })}</section>
    <section class="card" id="imgcard"><h3>Exames de imagem <button type="button" class="btn sm sec" id="addimg">${I.mais1}Laudo</button></h3><div id="imglist"></div></section>
    <section class="card"><h3>Análise</h3>
      ${ta('impressao', 'Raciocínio do nefrologista (impressão clínica)', a.impressao, { rows: 4 })}</section>
    <section class="card"><h3>Conduta</h3>${chips('cond', C.CONDUTAS, a.cond, { multi: true })}
      ${ta('condExtra', 'Complemento da conduta (uma por linha)', a.condExtra, { rows: 3 })}
      ${(a.cond || []).some(x => /Programo HD/.test(x)) && !(p.prescricoes || []).some(x => x.data === data && x.status !== 'cancelada') ? `<div class="notice">Conduta com HD, mas sem prescrição para ${fmtDm(data)}. <a href="#/p/${p.id}/dialise">Prescrever</a></div>` : ''}</section>
    </form>
   </div>
   <aside class="col-b"><section class="card prev"><h3>Evolução <small>(prévia ao vivo)</small><button class="btn sm sec" id="copprev">${I.copiar}Copiar</button></h3>
     <pre id="prev"></pre><div class="apont" id="apont"></div><div class="muted tiny">Prévia com os dados atuais. Para registrar a versão oficial, use "Evolução".</div>
     ${ant ? `<div class="muted tiny">Anterior (${fmtDm(ant.d)}): ${esc([ant.a.resp, ant.a.dva, (ant.a.diurese || []).join('/'), ant.a.bh != null ? 'BH ' + ant.a.bh : '', ant.a.edema].filter(Boolean).join(' / '))}</div>` : ''}</section></aside>
  </div>
  <div class="dock"><div class="dock-in">
    <button class="btn" id="bsalvar">${I.salvar}Salvar</button>
    <button class="btn verde" id="bevol">${I.doc}Evolução</button>
    <button class="btn ghost" id="bprox">Próximo${I.prox}</button></div></div>`;
  { const { ant: a0 } = vizinhos(); if (a0) $('.dock-in', c).insertAdjacentHTML('afterbegin', `<button class="btn ghost ico" id="bant" aria-label="Paciente anterior" title="Anterior: ${esc(a0.nome)}">${I.voltar}</button>`); }

  $$('.col-a .hscroll', c).forEach(sc => { sc.scrollLeft = sc.scrollWidth; });
  const form = $('#fa', c);
  let timer = null;
  // Diagnósticos: salvam sozinhos enquanto digita, sem redesenhar a tela
  { let tdx = null; const ajusta = el => { el.style.height = 'auto'; el.style.height = Math.min(el.scrollHeight + 2, 320) + 'px'; };
    [['#dxa', 'diagAtuais'], ['#dxp', 'diagPrevios'], ['#dxadm', 'historiaAdm']].forEach(([sel, campo]) => { const el = $(sel, c); ajusta(el);
      el.addEventListener('input', () => { ajusta(el); p[campo] = el.value; $('#dxst', c).textContent = 'salvando...'; clearTimeout(tdx);
        tdx = setTimeout(() => { salvar(p, 'atualizou diagnósticos'); $('#dxst', c).textContent = 'salvo'; prev(); }, 700); }); });
    $$('.dxadd', c).forEach(box => box.addEventListener('click', e => {
      const b = e.target.closest('.dxc'); if (!b) return;
      const el = $('#' + box.dataset.alvo, c); const item = b.textContent.replace(/^\+\s*/, '');
      const ls = el.value.split('\n').map(x => x.trim()).filter(Boolean);
      if (ls.some(x => x.toLowerCase() === item.toLowerCase())) { toast('Já está na lista'); return; }
      el.value = [...ls, item].join('\n'); el.dispatchEvent(new Event('input')); el.focus();
      el.setSelectionRange(el.value.length, el.value.length);
    })); }
  const prev = () => {
    const tmp = { ...p, aval: { ...(p.aval || {}), [data]: a } }; $('#prev', c).textContent = gerarEvolucao(tmp, data, assinatura());
    const ap = [];
    if (!(a.diurese || []).length && a.vol == null) ap.push('Diurese do dia não informada.');
    if (a.bh == null || a.bh === '') ap.push('Balanço hídrico não informado.');
    if (!a.peso && !p.pesoSeco) ap.push('Peso não informado.');
    if (!String(p.diagAtuais || '').trim()) ap.push('Sem diagnósticos atuais.');
    if (!datasExames(p).some(d => d >= somaDias(data, -2) && d <= data)) ap.push('Sem exames nos últimos 2 dias.');
    if (!a.cond?.length && !String(a.condExtra || '').trim()) ap.push('Conduta não preenchida.');
    $('#apont', c).innerHTML = ap.length ? `<b>Apontamentos - não copiar</b>${ap.map(x => `<div>${esc(x)}</div>`).join('')}<div class="muted">Campos vazios não são preenchidos por suposição.</div>` : '';
  };
  const listaImg = () => {
    const L = [...(p.imagens || [])].sort((x, y) => (y.data || '').localeCompare(x.data || ''));
    $('#imglist', c).innerHTML = L.length ? L.map(r => `<div class="imgi"><div><b>${esc(r.tipo || 'Exame de imagem')}</b> <span class="muted small">${fmtD(r.data)}</span><div class="small">${esc(resumoLaudo(r, 220))}</div></div><div class="imgb"><button type="button" class="linkbtn" data-ei="${r.id}">Editar</button><button type="button" class="linkbtn red" data-xi="${r.id}">Excluir</button></div></div>`).join('')
      : '<div class="muted small">Nenhum laudo. Toque em "+ Laudo" para enviar o PDF ou a foto do laudo (transcrição integral) ou digitar. O mais recente de cada tipo entra na evolução.</div>';
  };
  listaImg();
  $('#addimg', c).onclick = () => { gravar(); formImagem(p, null, () => { listaImg(); prev(); }); };
  $('#imglist', c).addEventListener('click', async e => {
    const ed = e.target.closest('[data-ei]'), xx = e.target.closest('[data-xi]');
    if (ed) { gravar(); formImagem(p, (p.imagens || []).find(r => r.id === ed.dataset.ei), () => { listaImg(); prev(); }); }
    if (xx && await confirmar('Excluir este laudo de imagem?')) { gravar(); p.imagens = (p.imagens || []).filter(r => r.id !== xx.dataset.xi); salvar(p, 'excluiu laudo de imagem'); listaImg(); prev(); }
  });
  ligaDiasLab(c, p, data, a, () => { agenda(); prev(); });
  const gravar = (silencioso = true) => {
    clearTimeout(timer);
    a.salvo = true; a.autor = autor(); a.em = agoraTxt();
    p.aval = { ...(p.aval || {}), [data]: a };
    salvar(p);
    $('#regst', c).textContent = `Salvo ${a.em} por ${a.autor}.`;
    if (!silencioso) toast('Avaliação salva');
  };
  const agenda = () => { clearTimeout(timer); timer = setTimeout(gravar, 700); prev(); };
  const atualizaDkg = () => {
    const kg = num(form.peso.value) || p.pesoSeco; const vol = num(form.vol.value), per = num(form.per.value);
    $('#dkg', c).textContent = kg && vol != null && per ? `${fmtN(vol / kg / per, 2)} mL/kg/h` : '';
  };
  form.addEventListener('input', e => {
    const el = e.target; if (!el.name) return;
    if (el.name === '_pesoSeco') { p.pesoSeco = num(el.value); }
    else a[el.name] = el.dataset.num !== undefined ? num(el.value) : el.value;
    if (el.name === 'pas' || el.name === 'pad') $('#pam', c).value = a.pas && a.pad ? Math.round((+a.pas + 2 * a.pad) / 3) : '';
    atualizaDkg(); agenda();
  });
  ligaChips(form, (campo, val) => {
    a[campo] = val;
    if (campo === 'dva') $('#dvadose', c).classList.toggle('hidden', val !== 'Em uso de DVA');
    if (campo === 'diurese' && val.includes('Anúria')) { a.vol = 0; form.vol.value = 0; }
    agenda();
  });
  $('#frase', c).onclick = async () => {
    const t = await perguntar('Nova frase de evolução clínica:'); if (!t) return;
    a.frases = [...(a.frases || []), t.trim()]; gravar(); render();
  };
  $('#dataav', c).onchange = e => { if (timer) gravar(); st.dataAval = e.target.value || hojeISO(); render(); };
  $('#copprev', c).onclick = () => copiar($('#prev', c).textContent, 'Evolução copiada');
  $('#bsalvar', c).onclick = () => gravar(false);
  $('#bevol', c).onclick = () => { gravar(); location.hash = `#/p/${p.id}/evolucoes`; };
  const ba = $('#bant', c); if (ba) ba.onclick = () => { gravar(); const { ant: a1 } = vizinhos(); if (a1) location.hash = `#/p/${a1.id}/hoje`; };
  $('#bprox', c).onclick = () => { gravar(); const { prox } = vizinhos(); if (prox) location.hash = `#/p/${prox.id}/hoje`; else { toast('Último paciente da lista'); location.hash = '#/'; } };
  atualizaDkg(); prev();
}

// ---------------- Seleção de exames por data (vai para o Laboratório da evolução) ----------------
// Dias de exames com visto: o que estiver marcado entra no Laboratório da evolução (do mais antigo para o mais recente)
const diasDeExame = (p, data) => datasExames(p).filter(d => d <= data).reverse().slice(0, 30);
function diasLabMarcados(p, data, a) {
  if (Array.isArray(a.diasLab)) return new Set(a.diasLab);
  return String(a.lab || '').trim() ? new Set() : new Set(diasDeExame(p, data).slice(0, 7)); // padrão: últimos 7 dias, como antes
}
function diasLabHtml(p, data, a) {
  const ds = diasDeExame(p, data);
  if (!ds.length) return '<div class="muted small">Nenhum exame lançado até esta data. Importe o laudo ou lance na aba Exames.</div>';
  const sel = diasLabMarcados(p, data, a);
  const n = d => Object.values(p.exames?.[d] || {}).filter(v => v != null && v !== '').length;
  return `<div class="diaslab" id="diaslab" role="group" aria-label="Dias de exames na evolução">${ds.map(d => `<button type="button" class="dl${sel.has(d) ? ' on' : ''}" data-dl="${d}" aria-pressed="${sel.has(d)}"><span class="dl-v" aria-hidden="true">${I.check}</span><b>${fmtDm(d)}</b><small>${n(d)} exame${n(d) === 1 ? '' : 's'}</small></button>`).join('')}</div>
    <div class="dl-acoes"><button type="button" class="linkbtn" data-dlq="1">Só o mais recente</button><button type="button" class="linkbtn" data-dlq="3">Últimos 3</button><button type="button" class="linkbtn" data-dlq="todos">Todos</button><button type="button" class="linkbtn" data-dlq="0">Nenhum</button><span class="muted tiny" id="dlcont"></span></div>`;
}
function ligaDiasLab(c, p, data, a, mudou) {
  const box = $('#diaslab', c); if (!box) return;
  const ds = diasDeExame(p, data);
  const conta = () => { const n = (a.diasLab || [...diasLabMarcados(p, data, a)]).length; const el = $('#dlcont', c); if (el) el.textContent = n ? `${n} dia${n > 1 ? 's' : ''} na evolução` : 'nenhum dia na evolução'; };
  const aplica = lista => { a.diasLab = [...new Set(lista)].sort(); $$('.dl', box).forEach(b => { const on = a.diasLab.includes(b.dataset.dl); b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); }); conta(); mudou(); };
  box.addEventListener('click', e => { const b = e.target.closest('.dl'); if (!b) return; const atual = new Set(a.diasLab || diasLabMarcados(p, data, a)); atual.has(b.dataset.dl) ? atual.delete(b.dataset.dl) : atual.add(b.dataset.dl); aplica([...atual]); });
  $$('[data-dlq]', c).forEach(b => b.onclick = () => { const q = b.dataset.dlq; aplica(q === 'todos' ? ds : ds.slice(0, +q)); });
  conta();
}
function selecionarExames(p, data, aoCopiar) {
  const ds = datasExames(p).filter(d => d <= data).reverse();
  if (!ds.length) { toast('Sem exames lançados até esta data'); return; }
  const marcadas = new Set(ds.slice(0, 1));
  openModal({
    title: 'Selecionar exames por data',
    body: `<div class="muted small" style="margin-bottom:8px">Marque as datas que entram no Laboratório da evolução.</div>
      <div class="selds">${ds.map(d => `<label class="chk"><input type="checkbox" value="${d}" ${marcadas.has(d) ? 'checked' : ''}><span>${fmtD(d)}</span></label>`).join('')}</div>
      <pre class="selprev" id="selprev"></pre>`,
    foot: `<button class="btn ghost" data-close>Fechar</button><button class="btn" id="selok">Copiar para a evolução</button>`,
    onMount: m => {
      const texto = () => [...m.querySelectorAll('.selds input:checked')].map(i => i.value).sort().reverse().map(d => { const t = linhaExames(p, d); return t ? `${fmtD(d)}: ${t}` : ''; }).filter(Boolean).join('\n');
      const atu = () => { m.querySelector('#selprev').textContent = texto() || 'Nenhuma data marcada.'; };
      m.querySelector('.selds').addEventListener('change', atu); atu();
      m.querySelector('#selok').onclick = () => { aoCopiar(texto()); closeModal(); toast('Exames copiados para a evolução'); };
    },
  });
}
function linhaExames(p, d) {
  const e = p.exames?.[d] || {}; const out = [];
  for (const k of C.LINHA_EVOL) if (e[k] != null && e[k] !== '') out.push(`${C.exameByKey[k].s}: ${fmtN(e[k])}`);
  for (const x of C.EXAMES) if (!C.LINHA_EVOL.includes(x.k) && e[x.k] != null && e[x.k] !== '') out.push(`${x.s}: ${fmtN(e[x.k])}`);
  return out.join(' / ');
}

// ---------------- Laudos de exames de imagem (PDF, foto ou texto) ----------------
const resumoLaudo = (r, max = 320) => { const t = (r.conclusao || r.laudo || '').replace(/\s+/g, ' ').trim(); return t.length > max ? t.slice(0, max - 3).replace(/\s\S*$/, '') + '...' : t; };
function formImagem(p, r, depois) {
  if (!podeEditar()) { toast('Seu perfil é somente leitura'); return; }
  r = r || { data: hojeISO(), tipo: 'USG de rins e vias urinárias' };
  openModal({
    title: r.id ? 'Editar laudo de imagem' : 'Laudo de exame de imagem', largo: true,
    body: `<form id="imf" class="g2">
      <div class="f full"><label>Exame</label><input name="tipo" list="tiposimg" value="${esc(r.tipo || '')}" required><datalist id="tiposimg">${C.TIPOS_IMAGEM.map(t => `<option value="${esc(t)}">`).join('')}</datalist></div>
      ${inp('data', 'Data do exame', r.data, { type: 'date' })}
      <div class="f"><label>&nbsp;</label><button type="button" class="btn sec" id="impdf">${I.doc}Enviar PDF ou foto do laudo</button></div>
      <div class="f full"><label>Laudo (texto integral)</label><textarea name="laudo" rows="9" placeholder="Cole ou digite o laudo">${esc(r.laudo || '')}</textarea></div>
      <div class="f full"><label>Conclusão / impressão diagnóstica</label><textarea name="conclusao" rows="3" placeholder="É o que entra na evolução. Se ficar vazio, entra o começo do laudo.">${esc(r.conclusao || '')}</textarea></div>
    </form><div class="muted small" id="imst"></div>`,
    foot: `<button class="btn ghost" data-close>Cancelar</button><button class="btn" id="imsalva">${I.salvar}Salvar</button>`,
    onMount: m => {
      const f = m.querySelector('#imf'); const msg = t => { m.querySelector('#imst').textContent = t; };
      m.querySelector('#impdf').onclick = () => {
        document.getElementById('imgin')?.remove();
        const fi = document.createElement('input'); fi.type = 'file'; fi.id = 'imgin'; fi.accept = 'application/pdf,.pdf,image/*'; fi.style.cssText = 'position:fixed;left:-9999px;top:0;width:1px;height:1px;opacity:0'; document.body.appendChild(fi);
        fi.onchange = async () => {
          const file = fi.files[0]; fi.remove(); if (!file) return;
          const bt = m.querySelector('#impdf'); bt.disabled = true;
          try {
            const T = await import('./transcricao.js');
            const r0 = await T.transcrever(file, msg);
            if (!r0.texto.trim()) { msg('Não foi encontrado texto no arquivo. Digite ou cole o laudo.'); return; }
            f.laudo.value = r0.texto;
            const conc = T.acharConclusao(r0.texto); if (conc && !f.conclusao.value) f.conclusao.value = conc;
            const dt = T.acharData(r0.texto); if (dt && !r.id) f.data.value = dt;
            const tp = T.acharTipo(r0.texto); if (tp && !r.id) f.tipo.value = tp;
            f.laudo.rows = Math.min(20, Math.max(9, r0.texto.split('\n').length));
            msg(r0.metodo === 'ocr' ? `Laudo transcrito por reconhecimento de texto (${r0.paginas} pág.). Confira com o original: nomes e números podem ter erros de leitura.` : `Laudo transcrito do próprio PDF (${r0.paginas} pág.), texto integral. Confira tipo, data e conclusão antes de salvar.`);
          } catch (e) { msg(`Não foi possível transcrever: ${String(e.message || e).replace(/\.$/, '')}.${e.amigavel ? '' : ' Copie e cole o texto do laudo.'}`); }
          finally { bt.disabled = false; }
        };
        fi.click();
      };
      m.querySelector('#imsalva').onclick = () => {
        const d = lerForm(f);
        if (!d.laudo && !d.conclusao) { toast('Escreva o laudo ou a conclusão'); return; }
        const reg0 = { id: r.id || ('img' + Date.now().toString(36)), tipo: d.tipo || 'Exame de imagem', data: d.data || hojeISO(), laudo: d.laudo.replace(/[–—]/g, '-'), conclusao: d.conclusao.replace(/[–—]/g, '-'), autor: autor(), em: agoraTxt() };
        p.imagens = [...(p.imagens || []).filter(x => x.id !== reg0.id), reg0];
        salvar(p, r.id ? 'editou laudo de imagem' : 'registrou laudo de imagem');
        closeModal(); toast('Laudo salvo'); depois && depois();
      };
    },
  });
}

// ---------------- Aba CADASTRO ----------------
function tCadastro(c, p) {
  const cat = categoriaAuto(p);
  c.innerHTML = `<form id="fc" class="stack" autocomplete="off">
    <section class="card"><h3>Identificação e localização</h3><div class="fg">
      ${inp('nome', 'Nome completo', p.nome, { cls: 'full' })}${inp('nascimento', 'Nascimento', p.nascimento, { type: 'date' })}${inp('idade', 'Idade', p.idade, { dec: true })}
      <div class="f full"><label>Sexo</label>${chips('sexo', [['F', 'Feminino'], ['M', 'Masculino']], p.sexo)}</div>
      <div class="f"><label>Setor</label><input name="setor" list="setores2" value="${esc(p.setor || '')}"></div>${inp('leito', 'Leito', p.leito)}${inp('prontuario', 'Prontuário', p.prontuario, { cls: 'full' })}
      <datalist id="setores2">${C.SETORES.map(s => `<option value="${esc(s)}">`).join('')}</datalist></div>
      <div class="muted tiny">Mudar setor ou leito registra a transferência; o histórico de localização é preservado.${(p.hist || []).length ? '<br>' + p.hist.map(h => `${fmtD(h.data)}: ${esc(h.de)} → ${esc(h.para)}`).join('<br>') : ''}</div></section>
    <section class="card"><h3>Internação e avaliação nefrológica inicial</h3><div class="fg">
      ${inp('admissao', 'Admissão hospitalar', p.admissao, { type: 'date' })}${inp('aval1', '1ª avaliação nefrológica', p.aval1, { type: 'date' })}
      ${inp('crBasal', 'Creatinina basal (mg/dL)', p.crBasal, { dec: true })}${inp('crBasalData', 'Data da Cr basal', p.crBasalData, { type: 'date' })}
      ${inp('pesoSeco', 'Peso (kg)', p.pesoSeco, { dec: true })}${inp('inicioDC', 'Início de diálise crônica', p.inicioDC, { type: 'date' })}</div>
      <div class="muted tiny">Início de diálise crônica é diferente da 1ª diálise da internação.</div></section>
    <section class="card"><h3>Situação do acompanhamento</h3>
      <h4>Categoria dialítica</h4>${chips('categoria', C.CATEGORIAS, cat)}
      <div class="muted tiny">Automática: creatinina > 4 = candidato; diálise prescrita ou realizada = em diálise; 7 dias sem diálise = sai de "em diálise". ${p.catManual ? '<b>Escolha manual ativa.</b> <button type="button" class="linkbtn" id="autocat">Voltar ao automático</button>' : ''}</div>
      <h4>Status assistencial</h4>${chips('status', C.STATUS, p.status || 'acomp')}
      <h4>Recuperação da função renal</h4>${chips('recuperacao', ['Sim', 'Não', 'Parcial'], p.recuperacao)}</section>
    <section class="card"><h3>Informações clínicas <button type="button" class="btn sm sec" id="colar">${I.copiar}Colar do prontuário</button></h3>
      ${ta('resumo', 'Resumo do caso pela nefrologia', p.resumo, { rows: 5 })}${ta('imagem', 'Exames de imagem', p.imagem, { rows: 2 })}
      ${ta('hda', 'História da doença atual', p.hda, { rows: 4 })}${ta('meds', 'Medicações relevantes', p.meds, { rows: 3 })}${ta('alergias', 'Alergias', p.alergias, { rows: 1 })}</section>
    <section class="card"><h3>Sorologias</h3><div class="sor">${C.SOROLOGIAS.map(s => { const r = p.sorologias?.[s]; return `<div class="${r?.res === 'Reagente' ? 'bad' : r ? 'ok' : ''}"><b>${s}</b><small>${r ? `${esc(r.res)} · ${fmtD(r.data)}` : 'não registrada'}</small></div>`; }).join('')}</div>
      <div class="g3 sor-add"><select id="sorx">${C.SOROLOGIAS.map(s => `<option>${s}</option>`).join('')}</select><input type="date" id="sord" value="${hojeISO()}">
      <div class="row"><button type="button" class="btn sm ghost" data-sor="Não reagente">Não reagente</button><button type="button" class="btn sm danger" data-sor="Reagente">Reagente</button></div></div></section>
    <section class="card"><h3>Diagnósticos e antecedentes</h3>${ta('diagAtuais', 'Diagnósticos atuais (um por linha)', p.diagAtuais, { rows: 3 })}${ta('diagPrevios', 'Diagnósticos prévios e comorbidades', p.diagPrevios, { rows: 3 })}${ta('onco', 'Histórico oncológico', p.onco, { rows: 2 })}</section>
    <section class="card"><button type="button" class="btn danger block" id="excluir">Excluir paciente</button></section>
  </form>`;
  const f = $('#fc', c); let t = null;
  const grava = () => { clearTimeout(t); t = setTimeout(() => { salvar(p); }, 600); };
  f.addEventListener('input', e => {
    const el = e.target; if (!el.name) return;
    let v = el.dataset.num !== undefined ? num(el.value) : el.value;
    if (el.name === 'nome') v = up(v);
    if ((el.name === 'setor' || el.name === 'leito') && p[el.name] && v !== p[el.name]) { clearTimeout(f._h); const de = `${p.setor} ${p.leito || ''}`.trim(); f._h = setTimeout(() => { p.hist = [...(p.hist || []), { data: hojeISO(), de, para: `${p.setor} ${p.leito || ''}`.trim() }]; salvar(p); }, 2500); }
    p[el.name] = v; grava();
  });
  ligaChips(f, (campo, val) => {
    if (campo === 'categoria') { p.categoria = val || 'sem'; p.catManual = true; }
    else if (campo === 'status') { p.status = val || 'acomp'; if (!C.ATIVOS.includes(p.status)) p.encerradoEm = hojeISO(); }
    else p[campo] = val;
    salvar(p); if (campo === 'categoria' || campo === 'status') render();
  });
  const ac = $('#autocat', c); if (ac) ac.onclick = () => { p.catManual = false; salvar(p); render(); };
  $('#colar', c).onclick = async () => {
    try { const t = await navigator.clipboard.readText(); if (!t) return toast('Área de transferência vazia'); p.resumo = (p.resumo ? p.resumo + '\n' : '') + up(t.trim()); salvar(p); render(); toast('Colado no resumo'); }
    catch (e) { toast('Permita o acesso à área de transferência ou cole manualmente'); f.resumo.focus(); }
  };
  $$('[data-sor]', c).forEach(b => b.onclick = () => { p.sorologias = { ...(p.sorologias || {}), [$('#sorx').value]: { res: b.dataset.sor, data: $('#sord').value } }; salvar(p); render(); });
  $('#excluir', c).onclick = () => excluirPaciente(p);
}

// ---------------- Aba EXAMES ----------------
function grafico(pts, e) {
  if (pts.length < 1) return '<div class="muted small">Sem dados para este exame.</div>';
  const w = 640, h = 180, pl = 40, pr = 14, pt = 14, pb = 24;
  const vs = pts.map(x => x.v); let lo = Math.min(...vs, e.min ?? Infinity), hi = Math.max(...vs, e.max ?? -Infinity);
  if (lo === hi) { lo -= 1; hi += 1; } const sp = hi - lo; lo -= sp * .1; hi += sp * .1;
  const t0 = new Date(pts[0].d).getTime(), t1 = Math.max(new Date(pts[pts.length - 1].d).getTime(), t0 + 864e5);
  const X = d => pl + (new Date(d).getTime() - t0) / (t1 - t0) * (w - pl - pr), Y = v => pt + (1 - (v - lo) / (hi - lo)) * (h - pt - pb);
  let s = `<svg class="chart" viewBox="0 0 ${w} ${h}">`;
  if (e.min != null || e.max != null) { const a = Y(e.max ?? hi), b = Y(e.min ?? lo); s += `<rect x="${pl}" y="${a}" width="${w - pl - pr}" height="${Math.max(0, b - a)}" class="faixa"/>`; }
  [hi - sp * .1, lo + sp * .1].forEach(v => s += `<text x="${pl - 5}" y="${Y(v) + 3}" text-anchor="end" class="ax">${fmtN(v, 1)}</text>`);
  s += `<polyline class="ln" points="${pts.map(x => `${X(x.d).toFixed(1)},${Y(x.v).toFixed(1)}`).join(' ')}"/>`;
  pts.forEach(x => s += `<circle cx="${X(x.d).toFixed(1)}" cy="${Y(x.v).toFixed(1)}" r="4" class="pt ${statusEx(e.k, x.v)}"><title>${fmtD(x.d)}: ${fmtN(x.v)}</title></circle><text x="${X(x.d).toFixed(1)}" y="${Y(x.v) - 8}" text-anchor="middle" class="lb">${fmtN(x.v)}</text>`);
  s += `<text x="${pl}" y="${h - 6}" class="ax">${fmtDm(pts[0].d)}</text><text x="${w - pr}" y="${h - 6}" text-anchor="end" class="ax">${fmtDm(pts[pts.length - 1].d)}</text>`;
  return s + '</svg>';
}
const GRUPOS_EX = [['Função renal', ['ur', 'cr']], ['Eletrólitos', ['na', 'k', 'cl', 'cai', 'ca', 'p', 'mg']], ['Gasometria', ['ph', 'pco2', 'bic', 'lac']], ['Hemograma', ['hb', 'ht', 'leuc', 'plaq']], ['Inflamação e outros', ['pcr', 'pct', 'alb', 'tgo', 'tgp', 'inr', 'tropo', 'cpk']]];
const refTxt = e => e.min != null && e.max != null ? `${fmtN(e.min)}-${fmtN(e.max)}` : e.max != null ? `< ${fmtN(e.max)}` : e.min != null ? `> ${fmtN(e.min)}` : '';
function ultimosResultados(p) {
  const ds = datasExames(p); if (!ds.length) return '';
  const dUlt = ds[ds.length - 1];
  const tile = k => {
    const e = C.exameByKey[k]; const sr = serie(p, k); if (!sr.length) return '';
    const u = sr[sr.length - 1], a = sr[sr.length - 2];
    const dif = a ? u.v - a.v : null; const casas = Math.abs(u.v) < 10 ? 2 : Math.abs(u.v) < 100 ? 1 : 0;
    const seta = dif == null || Math.abs(dif) < 1e-9 ? '' : `<span class="ut-d">${dif > 0 ? '↑' : '↓'} ${fmtN(Math.abs(dif), casas)}</span>`;
    return `<button class="ut ${statusEx(k, u.v)} ${st.trend === k ? 'sel' : ''}" data-t="${k}" title="${esc(e.n)}${refTxt(e) ? ' - referência ' + refTxt(e) : ''}">
      <span class="ut-k">${esc(e.s)}</span><span class="ut-v">${fmtN(u.v)}</span><span class="ut-u">${esc(e.u || '')}</span>
      <span class="ut-f">${seta}${u.d !== dUlt ? `<span class="ut-dt">${fmtDm(u.d)}</span>` : ''}</span></button>`;
  };
  const dias = diasEntre(dUlt, hojeISO());
  return `<section class="card"><h3>Últimos resultados <small class="muted">${fmtD(dUlt)}${dias > 0 ? ` - há ${dias} dia${dias > 1 ? 's' : ''}` : ' - hoje'}</small></h3>
    ${GRUPOS_EX.map(([g, ks]) => { const t = ks.map(tile).join(''); return t ? `<div class="ug"><div class="ug-h">${g}</div><div class="utiles">${t}</div></div>` : ''; }).join('')}
    <div class="muted tiny">Seta = variação em relação ao exame anterior. Amarelo = pouco fora da faixa de referência; vermelho = muito fora. Toque em um exame para ver o gráfico.</div></section>`;
}
function tExames(c, p) {
  const ds0 = datasExames(p); const recente = st.exOrdem === 'rec'; const ds = recente ? [...ds0].reverse() : ds0;
  const dUlt = ds0[ds0.length - 1];
  const tem = k => ds0.some(d => p.exames[d][k] != null && p.exames[d][k] !== '');
  const sess = sessoesFeitas(p), presc = (p.prescricoes || []).filter(x => x.status !== 'cancelada');
  if (!st.trend || !serie(p, st.trend).length) st.trend = ['cr', 'k', 'ur'].find(k => serie(p, k).length) || 'cr';
  const e = C.exameByKey[st.trend] || C.exameByKey.cr;
  const col = d => `${d === dUlt ? ' ult' : ''}`;
  const linhas = GRUPOS_EX.map(([g, ks]) => { const kk = ks.filter(tem); if (!kk.length) return '';
    return `<tr class="grp"><th colspan="${ds.length + 2}">${g}</th></tr>` + kk.map(k => { const x = C.exameByKey[k];
      return `<tr><th title="${esc(x.n)}">${x.s}<small>${esc(x.u || '')}</small></th><td class="ref">${k === 'cr' && p.crBasal ? `basal ${fmtN(p.crBasal)}` : refTxt(x)}</td>${ds.map(d => { const v = p.exames[d][k]; return `<td class="ed ${statusEx(k, v)}${col(d)}" data-d="${d}" data-k="${k}">${v == null || v === '' ? '' : fmtN(v)}</td>`; }).join('')}</tr>`; }).join(''); }).join('');
  const outros = C.EXAMES.filter(x => tem(x.k) && !GRUPOS_EX.some(g => g[1].includes(x.k)));
  c.innerHTML = `<div class="stack">
    <section class="card"><h3>Exames de imagem <button type="button" class="btn sm sec" id="addimg2">${I.mais1}Laudo</button></h3>${(p.imagens || []).length ? [...p.imagens].sort((x, y) => (y.data || '').localeCompare(x.data || '')).map(r => `<details class="imgd"><summary><b>${esc(r.tipo || 'Exame de imagem')}</b> <span class="muted small">${fmtD(r.data)}</span><div class="small">${esc(resumoLaudo(r, 200))}</div></summary><pre class="laudo">${esc(r.laudo || '')}</pre><button type="button" class="linkbtn" data-ei2="${r.id}">Editar</button></details>`).join('') : '<div class="muted small">Nenhum laudo de imagem. Envie o PDF ou a foto do laudo para transcrever.</div>'}</section>
    ${ds0.length ? ultimosResultados(p) : ''}
    ${ds0.length ? `<section class="card"><h3>Gráfico - ${esc(e.n)}</h3><div class="chips trend">${C.EXAMES.filter(x => serie(p, x.k).length).map(x => `<button class="ch ${x.k === e.k ? 'on' : ''}" data-t="${x.k}">${esc(x.s)}</button>`).join('')}</div>
      <div id="graf">${grafico(serie(p, e.k), e)}</div><div class="muted tiny" id="grafl">${esc(e.n)} ${e.u ? '(' + esc(e.u) + ')' : ''}${refTxt(e) ? ' - referência ' + refTxt(e) : ''}</div></section>` : ''}
    <section class="card"><h3>Tabela da internação ${ds0.length > 1 ? `<span class="seg2"><button class="${recente ? '' : 'on'}" data-ord="cro">Mais antigo primeiro</button><button class="${recente ? 'on' : ''}" data-ord="rec">Mais recente primeiro</button></span>` : ''}</h3>
      ${ds0.length ? `<div class="hscroll" id="texs"><table class="tex full tex2"><thead><tr><th>Exame</th><th class="ref">Ref.</th>${ds.map(d => `<th class="${col(d).trim()}">${fmtDm(d)}<button class="xcol" data-del="${d}" aria-label="Apagar exames deste dia">${I.x}</button></th>`).join('')}</tr></thead><tbody>
        ${linhas}${outros.map(x => `<tr><th>${x.s}</th><td class="ref">${refTxt(x)}</td>${ds.map(d => { const v = p.exames[d][x.k]; return `<td class="ed ${statusEx(x.k, v)}${col(d)}" data-d="${d}" data-k="${x.k}">${v == null || v === '' ? '' : fmtN(v)}</td>`; }).join('')}</tr>`).join('')}
        <tr class="grp"><th colspan="${ds.length + 2}">Terapia renal substitutiva</th></tr>
        <tr><th>TRS</th><td class="ref"></td>${ds.map(d => { const s = sess.find(x => x.data === d), q = presc.find(x => x.data === d); return `<td class="trs${col(d)}">${s ? `${s.mod} ${s.uf ?? ''}` : q ? `<i>${q.mod}?</i>` : ''}</td>`; }).join('')}</tr>
      </tbody></table></div>
      <div class="muted tiny">Coluna destacada = exame mais recente. Toque no valor para corrigir. TRS com "?" = prescrita, ainda sem registro de execução.</div>` : '<div class="muted small">Nenhum exame lançado. Importe o laudo em PDF ou lance abaixo.</div>'}</section>
    <details class="card lanc" ${ds0.length ? '' : 'open'}><summary><h3>${I.mais1}Lançar exames manualmente</h3></summary>
      <div class="row" style="margin:8px 0"><label class="small muted">Data</label><input type="date" id="dex" value="${hojeISO()}"></div>
      ${GRUPOS_EX.map(([g, ks]) => `<div class="ug-h">${g}</div><form class="gex">${ks.map(k => { const x = C.exameByKey[k]; return `<div class="f"><label>${x.s}</label><input name="${x.k}" inputmode="decimal" placeholder="${esc(x.u)}"></div>`; }).join('')}</form>`).join('')}
      <div class="btnrow"><button class="btn" id="salvex">${I.salvar}Salvar exames</button><a class="btn ghost" href="#/importar">${I.frasco}Importar laudo em PDF</a></div></details>
  </div>`;
  { const sc = $('#texs', c); if (sc && !recente) sc.scrollLeft = sc.scrollWidth; }
  $$('[data-ord]', c).forEach(b => b.onclick = () => { st.exOrdem = b.dataset.ord; render(); });
  $('#addimg2', c).onclick = () => formImagem(p, null, () => render());
  $$('[data-ei2]', c).forEach(b => b.onclick = () => formImagem(p, (p.imagens || []).find(r => r.id === b.dataset.ei2), () => render()));
  const carregaDia = d => { const r = p.exames?.[d] || {}; $$('.lanc .gex input', c).forEach(i => i.value = r[i.name] != null ? fmtN(r[i.name], 4) : ''); };
  $('#dex', c).onchange = e2 => carregaDia(e2.target.value); carregaDia(hojeISO());
  $('#salvex', c).onclick = () => {
    const d = $('#dex', c).value; if (!d) return toast('Escolha a data');
    const vals = {}; $$('.lanc .gex input', c).forEach(i => { const v = num(i.value); if (v != null) vals[i.name] = v; });
    if (!Object.keys(vals).length) return toast('Nenhum valor preenchido');
    p.exames = { ...(p.exames || {}), [d]: vals }; salvar(p); render(); toast(`Exames de ${fmtD(d)} salvos`);
  };
  $$('td.ed', c).forEach(td => td.onclick = async () => {
    const ex = C.exameByKey[td.dataset.k]; const atual = p.exames[td.dataset.d][td.dataset.k];
    const v = await perguntar(`${ex.n} em ${fmtD(td.dataset.d)} (vazio apaga):`, atual != null ? fmtN(atual, 4) : ''); if (v === null) return;
    const n = num(v); const r = { ...p.exames[td.dataset.d] };
    p.correcoes = [...(p.correcoes || []), { data: td.dataset.d, k: td.dataset.k, de: atual ?? null, para: n, por: autor(), em: agoraTxt() }];
    if (n == null) delete r[td.dataset.k]; else r[td.dataset.k] = n;
    p.exames = { ...p.exames, [td.dataset.d]: r }; salvar(p); render();
  });
  $$('[data-del]', c).forEach(b => b.onclick = async ev => { ev.stopPropagation(); if (!await confirmar(`Apagar todos os exames de ${fmtD(b.dataset.del)}?`)) return; const r = { ...p.exames }; delete r[b.dataset.del]; p.exames = r; salvar(p); render(); });
  $$('[data-t]', c).forEach(b => b.onclick = () => {
    st.trend = b.dataset.t; const ex = C.exameByKey[st.trend];
    $$('.chips.trend [data-t]', c).forEach(x => x.classList.toggle('on', x.dataset.t === st.trend)); $$('.ut', c).forEach(x => x.classList.toggle('sel', x.dataset.t === st.trend));
    $('#graf', c).innerHTML = grafico(serie(p, ex.k), ex); $('#grafl', c).textContent = `${ex.n} ${ex.u ? '(' + ex.u + ')' : ''}${refTxt(ex) ? ' - referência ' + refTxt(ex) : ''}`;
    $('#graf', c).closest('.card').querySelector('h3').firstChild.textContent = `Gráfico - ${ex.n}`;
    if (b.classList.contains('ut')) $('#graf', c).closest('.card').scrollIntoView({ behavior: 'smooth', block: 'center' });
  });
}

// ---------------- Aba DIÁLISE ----------------
function tDialise(c, p) {
  const ss = sessoesFeitas(p), pr = prescAtivas(p), ult = pr[0];
  const mods = [...new Set(ss.map(s => s.mod))];
  const todas = [...(p.prescricoes || [])].sort((a, b) => b.data.localeCompare(a.data));
  const sesTodas = [...(p.sessoes || [])].sort((a, b) => b.data.localeCompare(a.data));
  c.innerHTML = `<div class="stack">
    <section class="card"><h3>Histórico dialítico da internação</h3><div class="nums">
      <div><span>1ª diálise</span><b>${ss[0] ? fmtD(ss[0].data) : '-'}</b></div><div><span>Última</span><b>${ss.length ? fmtD(ss[ss.length - 1].data) : '-'}</b></div>
      <div><span>Sessões</span><b>${ss.length}</b></div><div><span>Modalidades</span><b>${mods.join(', ') || '-'}</b></div><div><span>UF total</span><b>${ss.reduce((t, s) => t + (+s.uf || 0), 0)} mL</b></div></div></section>
    <section class="card"><h3>Nova prescrição</h3><div class="presc-b">
      ${ult ? `<button class="btn" data-m="repetir">${I.repetir}Repetir última (${fmtDm(ult.data)} - ${esc(resumoPresc(ult))})</button>` : ''}
      <button class="btn ghost" data-m="hd">${I.mais1}HD convencional</button><button class="btn ghost" data-m="sledd">${I.mais1}SLEDD</button>
      <button class="btn ghost" data-m="uf">${I.mais1}UF isolada</button><button class="btn ghost" data-m="cvvhd">${I.mais1}CVVHD - citrato-cálcio</button>
      <button class="linkbtn" data-m="branco">Em branco</button></div></section>
    <section class="card"><h3>Prescrições</h3>${todas.length ? todas.map(x => {
      const s = (p.sessoes || []).find(y => y.pres === x.id);
      return `<div class="rec ${x.status === 'cancelada' ? 'cancel' : ''}"><div class="rec-h"><b>${fmtD(x.data)}</b> <span>${esc(resumoPresc(x))}</span> <span class="cat ${x.status === 'cancelada' ? 'bad' : 'ok'}">${esc(x.status)}</span>${s ? `<span class="cat ${s.status === 'realizada' ? 'ok' : 'bad'}">${esc(s.status)}</span>` : ''}</div>
        <div class="muted tiny">${x.status === 'cancelada' ? 'Cancelada' : 'Confirmada'} por ${esc(x.por || '-')} em ${esc(x.emTxt || fmtD(x.data))}</div>
        <details><summary>Texto da prescrição</summary><pre>${esc(textoPrescricao(x))}</pre><button class="btn sm sec" data-cp="${x.id}">${I.copiar}Copiar</button></details>
        ${x.status !== 'cancelada' ? `<div class="recb">${s ? `<button class="linkbtn" data-ses="${s.id}">Editar registro</button>` : `<button class="btn sm ghost" data-reg="${x.id}">${I.check}Registrar sessão</button>`}<button class="linkbtn red" data-can="${x.id}">Cancelar prescrição</button><button class="linkbtn" data-ras="${x.id}">Usar como rascunho</button></div>` : ''}</div>`;
    }).join('') : '<div class="muted small">Nenhuma prescrição.</div>'}</section>
    <section class="card"><h3>Sessões registradas <button class="linkbtn" id="semp">${I.mais1}Sessão sem prescrição</button></h3>${sesTodas.length ? sesTodas.map(s => `<div class="rec"><div class="rec-h"><b>${fmtD(s.data)}</b> <span>${esc(s.mod)}</span> <span class="cat ${s.status === 'realizada' ? 'ok' : 'bad'}">${esc(s.status)}</span>${s.uf != null ? `<span>UF ${s.uf} mL</span>` : ''}${s.min ? `<span>${s.min} min</span>` : ''}</div>
      <div class="muted tiny">${esc((s.interc || []).join(', '))}${s.obs ? ' · ' + esc(s.obs) : ''}${s.por ? ' · registrado por ' + esc(s.por) : ''}</div><div class="recb"><button class="linkbtn" data-ses="${s.id}">Editar</button></div></div>`).join('') : '<div class="muted small">Nenhuma sessão registrada.</div>'}</section></div>`;
  $$('[data-m]', c).forEach(b => b.onclick = () => {
    const m = b.dataset.m; const base = m === 'repetir' ? { ...ult, id: null, status: null } : m === 'branco' ? { mod: 'HD' } : { ...C.MODELOS_PRESC[m] };
    formPresc(p, { ...base, data: hojeISO() });
  });
  $$('[data-cp]', c).forEach(b => b.onclick = () => copiar(textoPrescricao(p.prescricoes.find(x => x.id === b.dataset.cp)), 'Prescrição copiada'));
  $$('[data-ras]', c).forEach(b => b.onclick = () => { const x = p.prescricoes.find(y => y.id === b.dataset.ras); formPresc(p, { ...x, id: null, status: null, data: hojeISO() }); });
  $$('[data-can]', c).forEach(b => b.onclick = async () => { if (!await confirmar('Cancelar esta prescrição?', { ok: 'Cancelar prescrição' })) return; const x = p.prescricoes.find(y => y.id === b.dataset.can); x.status = 'cancelada'; x.por = autor(); x.emTxt = agoraTxt(); salvar(p); render(); });
  $$('[data-reg]', c).forEach(b => b.onclick = () => { const x = p.prescricoes.find(y => y.id === b.dataset.reg); formSessao(p, { pres: x.id, data: x.data, mod: x.mod, uf: x.uf, min: (parseInt(x.dur) || 4) * 60 }); });
  $$('[data-ses]', c).forEach(b => b.onclick = () => formSessao(p, p.sessoes.find(s => s.id === b.dataset.ses)));
  $('#semp', c).onclick = () => formSessao(p, { data: hojeISO(), mod: 'HD' });
}
function formPresc(p, x) {
  openModal({
    title: 'Prescrição de diálise', largo: true,
    body: `<form class="fg" id="fpr">
      ${inp('data', 'Data', x.data, { type: 'date' })}${sel('mod', 'Modalidade', C.MODALIDADES, x.mod)}
      ${inp('dur', 'Duração (hh:mm)', x.dur, { ph: '04:00' })}${sel('hep', 'Anticoagulação', C.HEPARINA, x.hep)}
      ${inp('uf', 'UF efetiva (mL)', x.uf, { dec: true })}${inp('qb', 'Fluxo de sangue (mL/min)', x.qb, { dec: true })}
      ${inp('qd', 'Fluxo de dialisato', x.qd, { dec: true })}${inp('temp', 'Temperatura (ºC)', x.temp || '36,5')}
      ${inp('na', 'Sódio (mEq/L)', x.na, { dec: true })}${inp('k', 'Potássio (mEq/L)', x.k, { dec: true })}${inp('ca', 'Cálcio (mEq/L)', x.ca, { dec: true })}${inp('bic', 'Bicarbonato', x.bic)}
      ${ta('obs', 'Observações', x.obs, { rows: 2 })}</form><pre class="prev-p" id="pp"></pre>`,
    foot: `<button class="btn ghost" data-close>Cancelar</button><button class="btn" id="okpr">${I.check}Confirmar prescrição</button>`,
    onMount: m => {
      const f = $('#fpr', m); const at = () => $('#pp', m).textContent = textoPrescricao(lerForm(f));
      f.addEventListener('input', at); at();
      $('#okpr', m).onclick = () => {
        const d = lerForm(f); if (!d.data) return toast('Informe a data');
        const np = { ...d, id: S.novoId(), status: 'confirmada', por: autor(), emTxt: agoraTxt() };
        p.prescricoes = [...(p.prescricoes || []), np];
        if (!p.catManual) p.categoria = 'dialise';
        salvar(p, 'prescreveu diálise'); closeModal(); render(); toast('Prescrição confirmada');
      };
    },
  });
}
function formSessao(p, s) {
  const novo = !s.id;
  openModal({
    title: novo ? 'Registrar sessão' : 'Editar sessão',
    body: `<form class="fg" id="fs">${inp('data', 'Data', s.data, { type: 'date' })}${sel('mod', 'Modalidade', C.MODALIDADES, s.mod)}
      <div class="f full"><label>Situação</label>${chips('status', ['realizada', 'não realizada', 'cancelada'], s.status || 'realizada')}</div>
      ${inp('uf', 'UF obtida (mL)', s.uf, { dec: true })}${inp('min', 'Tempo (min)', s.min, { dec: true })}
      <div class="f full"><label>Intercorrências</label>${chips('interc', C.INTERCORR, s.interc || ['Sem intercorrências'], { multi: true })}</div>
      ${ta('obs', 'Observações', s.obs, { rows: 2 })}</form>`,
    foot: `${!novo ? '<button class="btn danger" id="dels">Apagar</button>' : ''}<button class="btn ghost" data-close>Cancelar</button><button class="btn" id="oks">Salvar</button>`,
    onMount: m => {
      const val = { status: s.status || 'realizada', interc: s.interc || ['Sem intercorrências'] };
      ligaChips(m, (k, v) => val[k] = v);
      $('#oks', m).onclick = () => {
        const d = { ...s, ...lerForm($('#fs', m)), ...val, por: autor(), emTxt: agoraTxt() };
        if (novo) d.id = S.novoId();
        p.sessoes = [...(p.sessoes || []).filter(x => x.id !== d.id), d];
        salvar(p, 'registrou sessão de diálise'); closeModal(); render(); toast('Sessão registrada');
      };
      const del = $('#dels', m); if (del) del.onclick = async () => { if (!await confirmar('Apagar este registro?', { ok: 'Apagar' })) return; p.sessoes = p.sessoes.filter(x => x.id !== s.id); salvar(p); closeModal(); render(); };
    },
  });
}

// ---------------- Aba ACESSOS ----------------
function tAcessos(c, p) {
  const L = [...(p.acessos || [])].sort((a, b) => (b.data || '').localeCompare(a.data || ''));
  c.innerHTML = `<div class="stack"><button class="btn" id="nac">${I.mais1}Registrar acesso</button>
    <section class="card"><h3>Acessos</h3>${L.length ? L.map(a => `<div class="rec"><div class="rec-h"><b>${esc(a.tipo)}</b><span>${esc(a.sitio || '')}</span><span class="cat ${a.ativo ? 'ok' : 'sem'}">${a.ativo ? 'em uso' : 'retirado'}</span></div>
      <div class="muted tiny">Inserido em ${fmtD(a.data)}${a.guiado ? ' · guiado por USG' : ''}${a.retirada ? ' · retirado em ' + fmtD(a.retirada) : ''}${a.obs ? ' · ' + esc(a.obs) : ''}</div>
      <div class="recb"><button class="linkbtn" data-ea="${a.id}">Editar</button>${a.ativo ? `<button class="linkbtn red" data-ret="${a.id}">Registrar retirada</button>` : ''}</div></div>`).join('') : '<div class="vazio">Nenhum acesso registrado.</div>'}</section></div>`;
  $('#nac', c).onclick = () => formAcesso(p, { data: hojeISO(), ativo: true });
  $$('[data-ea]', c).forEach(b => b.onclick = () => formAcesso(p, p.acessos.find(a => a.id === b.dataset.ea)));
  $$('[data-ret]', c).forEach(b => b.onclick = () => { const a = p.acessos.find(x => x.id === b.dataset.ret); a.ativo = false; a.retirada = hojeISO(); salvar(p); render(); });
}
function formAcesso(p, a) {
  const novo = !a.id;
  openModal({
    title: novo ? 'Registrar acesso' : 'Editar acesso',
    body: `<form class="fg" id="fac">${sel('tipo', 'Tipo', C.TIPOS_ACESSO, a.tipo, { cls: 'full' })}${sel('sitio', 'Sítio', C.SITIOS, a.sitio)}${inp('data', 'Data de inserção', a.data, { type: 'date' })}
      <div class="f full"><label><input type="checkbox" name="guiado" ${a.guiado ? 'checked' : ''}> Guiado por ultrassom</label></div>${ta('obs', 'Observações', a.obs, { rows: 2 })}</form>`,
    foot: `<button class="btn ghost" data-close>Cancelar</button><button class="btn" id="oka">Salvar</button>`,
    onMount: m => $('#oka', m).onclick = () => {
      const d = { ...a, ...lerForm($('#fac', m)) }; if (!d.tipo) return toast('Escolha o tipo'); if (novo) d.id = S.novoId();
      p.acessos = [...(p.acessos || []).filter(x => x.id !== d.id), d]; salvar(p); closeModal(); render(); toast('Acesso salvo');
    },
  });
}

// ---------------- Aba EVOLUÇÕES ----------------
function tEvolucoes(c, p) {
  const data = st.dataAval;
  const conf = [...(p.evolucoes || [])].sort((a, b) => (b.em || '').localeCompare(a.em || ''));
  const rasc = p.rascunho?.data === data ? p.rascunho.texto : gerarEvolucao(p, data, assinatura());
  c.innerHTML = `<div class="stack"><section class="card"><h3>Evolução médica <input type="date" id="dev" value="${data}"></h3>
    <textarea id="tev" class="mono-ta" rows="18" readonly>${esc(rasc)}</textarea>
    <div class="btnrow wrapf"><button class="btn ghost" id="gerar">${I.repetir}Gerar<span class="lg"> evolução</span></button><button class="btn ghost" id="editar">${I.lapis}Editar<span class="lg"> texto</span></button>
      <button class="btn verde" id="copev">${I.copiar}Copiar<span class="lg"> evolução</span></button><button class="btn" id="confev">${I.check}Confirmar<span class="lg"> registro</span></button></div>
    <div class="muted tiny">A edição do texto não altera os dados estruturados. Para corrigir dados, ajuste a avaliação, os exames ou o cadastro e gere novamente.</div></section>
    <section class="card"><h3>Evoluções confirmadas</h3>${conf.length ? conf.map((e, i) => `<details ${i === 0 ? '' : ''}><summary>${I.doc}<b>${fmtD(e.data)}</b> · versão ${e.versao} · ${esc(e.autor)} · ${esc(e.emTxt || '')}</summary><pre>${esc(e.texto)}</pre><button class="btn sm sec" data-cpe="${i}">${I.copiar}Copiar</button></details>`).join('') : '<div class="muted small">Nenhuma evolução confirmada.</div>'}</section></div>`;
  const t = $('#tev', c);
  $('#dev', c).onchange = e => { st.dataAval = e.target.value; render(); };
  $('#gerar', c).onclick = () => { t.value = gerarEvolucao(p, data, assinatura()); t.readOnly = true; if (p.rascunho) { delete p.rascunho; salvar(p); } toast('Evolução gerada com os dados atuais'); };
  $('#editar', c).onclick = () => { t.readOnly = false; t.focus(); };
  t.oninput = () => { clearTimeout(t._t); t._t = setTimeout(() => { p.rascunho = { data, texto: t.value.replace(/[–—]/g, '-') }; salvar(p); }, 800); };
  $('#copev', c).onclick = () => { copiar(t.value.replace(/[–—]/g, '-'), 'Evolução copiada'); reg('copiou evolução', p, { agrupar: 10 * 60 * 1000 }); };
  $('#confev', c).onclick = () => {
    const v = (p.evolucoes || []).filter(e => e.data === data).length + 1;
    p.evolucoes = [...(p.evolucoes || []), { data, versao: v, texto: t.value.replace(/[–—]/g, '-'), autor: autor(), em: new Date().toISOString(), emTxt: agoraTxt() }];
    delete p.rascunho; salvar(p, 'registrou evolução'); render(); toast(`Evolução registrada (versão ${v})`);
  };
  $$('[data-cpe]', c).forEach(b => b.onclick = () => copiar(conf[+b.dataset.cpe].texto, 'Evolução copiada'));
}

// ---------------- Aba DOCUMENTOS ----------------
function tDocumentos(c, p) {
  const d = p.docInfo || {};
  c.innerHTML = `<div class="stack"><section class="card"><h3>Relatório de transferência / alta</h3>
    <div class="fg">${ta('situacao', 'Situação clínica atual', d.situacao, { cls: '', rows: 3 })}${ta('pendencias', 'Pendências (uma por linha)', d.pendencias, { cls: '', rows: 3 })}</div></section>
    <section class="card"><h3>Documento</h3><textarea id="tdoc" class="mono-ta" rows="20"></textarea>
    <div class="btnrow"><button class="btn verde" id="cpdoc">${I.copiar}Copiar texto</button><button class="btn" id="cfdoc">${I.check}Confirmar registro</button></div>
    ${(p.documentos || []).length ? `<div class="muted tiny">Registrados: ${p.documentos.map(x => `${esc(x.emTxt)} (${esc(x.autor)})`).join('; ')}</div>` : ''}</section></div>`;
  const gera = () => $('#tdoc', c).value = gerarDocumento(p, { ...p.docInfo, medico: nomeUsuario(), crm: perfil().crm, rqe: perfil().rqe });
  $$('textarea[name]', c).forEach(el => el.oninput = () => { p.docInfo = { ...(p.docInfo || {}), [el.name]: el.value }; gera(); clearTimeout(el._t); el._t = setTimeout(() => salvar(p), 700); });
  gera();
  $('#cpdoc', c).onclick = () => copiar($('#tdoc', c).value, 'Documento copiado');
  $('#cfdoc', c).onclick = () => { p.documentos = [...(p.documentos || []), { texto: $('#tdoc', c).value, autor: autor(), emTxt: agoraTxt() }]; salvar(p, 'registrou documento de transferência/alta'); render(); toast('Documento registrado'); };
}

// =====================================================================
// Agenda dialítica
// =====================================================================
function vAgenda(v) {
  const d = st.dataAgenda || hojeISO();
  const itens = [];
  for (const p of st.pacientes.filter(x => (x.hosp || 'hmsb') === st.hosp)) for (const x of (p.prescricoes || []).filter(x => x.data === d)) itens.push({ p, x, s: (p.sessoes || []).find(s => s.pres === x.id) });
  itens.sort((a, b) => ordSetor(a.p, b.p));
  v.innerHTML = `<div class="pg"><div class="pg-h"><h1 class="ttl">${I.gota} Agenda dialítica - ${esc(hospital().sigla)}</h1><a class="btn sm" href="#/enfermagem">${I.doc}Relatório para enfermagem</a></div>
    <div class="datanav"><button class="iconbtn" id="dant">${I.voltar}</button><input type="date" id="dag" value="${d}"><button class="iconbtn" id="dpro">${I.prox}</button>${d !== hojeISO() ? '<button class="linkbtn" id="dhoje">Hoje</button>' : ''}</div>
    <div class="resumo-ag">${['confirmada', 'realizada', 'pendente', 'cancelada'].map(k => { const n = itens.filter(i => k === 'confirmada' ? i.x.status !== 'cancelada' : k === 'realizada' ? i.s?.status === 'realizada' : k === 'pendente' ? i.x.status !== 'cancelada' && !i.s : i.x.status === 'cancelada' || (i.s && i.s.status !== 'realizada')).length; return `<div><b>${n}</b><span>${{ confirmada: 'Prescritas', realizada: 'Realizadas', pendente: 'Pendentes', cancelada: 'Canceladas / não realizadas' }[k]}</span></div>`; }).join('')}</div>
    ${itens.length ? `<div class="cards">${itens.map(({ p, x, s }) => `<div class="agcard"><div class="leito sm"><small>Leito</small><b>${esc(p.leito || '-')}</b></div>
      <div class="pinfo"><div class="pn"><a href="#/p/${p.id}/dialise">${esc(p.nome)}</a> <small>${esc(p.setor || '')}</small></div>
      <div class="pt"><span>${esc(resumoPresc(x))}</span><span class="cat ${x.status === 'cancelada' ? 'bad' : 'ok'}">${x.status}</span>${s ? `<span class="cat ${s.status === 'realizada' ? 'ok' : 'bad'}">${esc(s.status)}${s.uf != null ? ' · UF ' + s.uf + ' mL' : ''}${s.min ? ' · ' + s.min + ' min' : ''}</span>` : x.status !== 'cancelada' ? '<span class="cat warn">pendente de registro</span>' : ''}</div>
      <div class="recb"><button class="btn sm ghost" data-vp="${p.id}|${x.id}">Ver prescrição</button>${x.status !== 'cancelada' ? `<button class="btn sm" data-rs="${p.id}|${x.id}">${s ? 'Editar registro' : 'Registrar sessão'}</button>` : ''}</div></div></div>`).join('')}</div>` : `<div class="vazio">Sem prescrições dialíticas para ${fmtD(d)}.</div>`}</div>`;
  const ir = n => { st.dataAgenda = somaDias(d, n); render(); };
  $('#dant').onclick = () => ir(-1); $('#dpro').onclick = () => ir(1);
  $('#dag').onchange = e => { st.dataAgenda = e.target.value; render(); };
  const dh = $('#dhoje'); if (dh) dh.onclick = () => { st.dataAgenda = hojeISO(); render(); };
  $$('[data-vp]', v).forEach(b => b.onclick = () => { const [pid, xid] = b.dataset.vp.split('|'); const p = S.getPaciente(pid), x = p.prescricoes.find(y => y.id === xid); openModal({ title: `${p.nome} - ${fmtD(x.data)}`, body: `<pre>${esc(textoPrescricao(x))}</pre>`, foot: `<button class="btn" id="cpx">${I.copiar}Copiar</button>`, onMount: m => $('#cpx', m).onclick = () => copiar(textoPrescricao(x), 'Prescrição copiada') }); });
  $$('[data-rs]', v).forEach(b => b.onclick = () => { const [pid, xid] = b.dataset.rs.split('|'); const p = S.getPaciente(pid), x = p.prescricoes.find(y => y.id === xid); const s = (p.sessoes || []).find(y => y.pres === x.id); formSessao(p, s || { pres: x.id, data: x.data, mod: x.mod, uf: x.uf, min: (parseInt(x.dur) || 4) * 60 }); });
}

// =====================================================================
// Relatório para a enfermagem (pacientes com diálise prescrita no dia)
// =====================================================================
function avalRecente(p, d) {
  const ds = Object.keys(p.aval || {}).filter(x => x <= d).sort();
  return ds.length ? { d: ds[ds.length - 1], a: p.aval[ds[ds.length - 1]] || {} } : { d: null, a: {} };
}
const lista = v => Array.isArray(v) ? v : v ? [v] : [];
function alertasEnf(p, x, a) {
  const out = [];
  const sor = p.sorologias || {}; const reag = C.SOROLOGIAS.filter(s => sor[s]?.res === 'Reagente' && !/Anti-HBs/.test(s));
  if (reag.length) out.push({ n: 'bad', t: `Sorologia reagente: ${reag.join(', ')} - máquina/sala de isolamento` });
  const pend = ['HBsAg', 'Anti-HCV', 'HIV 1/2'].filter(s => !sor[s]);
  if (pend.length) out.push({ n: 'warn', t: `Sorologia sem resultado no sistema: ${pend.join(', ')}` });
  if (String(p.alergias || '').trim()) out.push({ n: 'bad', t: `Alergias: ${p.alergias.trim()}` });
  const k = ultimo(p, 'k'); if (k && k.v >= 6) out.push({ n: 'bad', t: `Potássio ${fmtN(k.v)} em ${fmtDm(k.d)}` });
  const hb = ultimo(p, 'hb'); if (hb && hb.v < 7) out.push({ n: 'bad', t: `Hemoglobina ${fmtN(hb.v)} em ${fmtDm(hb.d)}` });
  const dva = lista(a.dva).filter(z => !/sem|não/i.test(z)); if (dva.length) out.push({ n: 'bad', t: `Droga vasoativa: ${dva.join(', ')} - risco de hipotensão` });
  if (/sem hep|sem anticoag|nenhuma/i.test(x.hep || '')) out.push({ n: 'warn', t: 'Sem heparina: atenção à coagulação do sistema' });
  return out;
}
function vEnfermagem(v) {
  const d = st.dataAgenda || hojeISO();
  const itens = [];
  for (const p of st.pacientes.filter(z => (z.hosp || 'hmsb') === st.hosp)) for (const x of (p.prescricoes || []).filter(z => z.data === d && z.status !== 'cancelada')) itens.push({ p, x });
  itens.sort((a, b) => ordSetor(a.p, b.p));
  const folha = st.enfFolha !== false;
  const h = hospital();
  const val = (v2, suf = '') => v2 != null && v2 !== '' ? `${esc(String(v2))}${suf}` : '<span class="vz">-</span>';
  const campo = (rot, v2) => `<div class="ec"><small>${rot}</small><b>${v2}</b></div>`;
  const blocoPaciente = ({ p, x }, i) => {
    const { d: da, a } = avalRecente(p, d); const ac = acessoAtivo(p);
    const ss = sessoesFeitas(p).filter(s => s.data < d); const ult = ss[ss.length - 1];
    const al = alertasEnf(p, x, a);
    const exs = ['k', 'na', 'ur', 'cr', 'bic', 'hb', 'ca', 'p'].map(kk => { const u = ultimo(p, kk); return u ? `<span><b>${C.exameByKey[kk].s}</b> ${fmtN(u.v)} <small>${fmtDm(u.d)}</small></span>` : ''; }).filter(Boolean).join('');
    const diasAc = ac?.data ? diasEntre(ac.data, d) : null;
    return `<article class="enf${folha ? ' folha' : ''}">
      <header class="enf-h"><div class="enf-leito"><small>Leito</small><b>${esc(p.leito || '-')}</b></div>
        <div class="enf-id"><h3>${esc(p.nome)}</h3><div>${p.idade ? esc(p.idade) + ' anos · ' : ''}${esc(p.setor || '')}${p.prontuario ? ' · Pront. ' + esc(p.prontuario) : ''}</div></div>
        <div class="enf-mod"><b>${esc(x.mod || '-')}</b><small>${fmtD(d)}</small></div></header>
      ${al.length ? `<div class="enf-al">${al.map(z => `<div class="${z.n}">${z.n === 'bad' ? '!' : 'i'} ${esc(z.t)}</div>`).join('')}</div>` : ''}
      <section class="enf-b"><h4>1. Prescrição da diálise</h4><div class="eg">
        ${campo('Duração', val(x.dur))}${campo('UF programada', val(x.uf, ' mL'))}${campo('Fluxo de sangue', val(x.qb, ' mL/min'))}${campo('Fluxo de dialisato', val(x.qd, ' mL/min'))}
        ${campo('Banho: Na / K / Ca', `${val(x.na)} / ${val(x.k)} / ${val(x.ca)}`)}${campo('Bicarbonato', val(x.bic))}${campo('Temperatura', val(x.temp, ' ºC'))}${campo('Anticoagulação', val(x.hep))}</div>
        ${x.obs ? `<div class="enf-obs"><small>Observações do médico</small>${esc(x.obs)}</div>` : ''}</section>
      <section class="enf-b"><h4>2. Acesso vascular</h4><div class="eg">
        ${ac ? `${campo('Tipo', val(ac.tipo))}${campo('Local', val(ac.sitio))}${campo('Inserção', ac.data ? `${fmtD(ac.data)}${diasAc != null ? ` <small>(${diasAc} dia${diasAc === 1 ? '' : 's'})</small>` : ''}` : val(''))}${campo('Observação', val(ac.obs))}` : campo('Acesso', '<span class="vz">não registrado no sistema</span>')}</div></section>
      <section class="enf-b"><h4>3. Condição do paciente ${da ? `<small>(avaliação de ${fmtDm(da)})</small>` : ''}</h4><div class="eg">
        ${campo('PA', a.pas && a.pad ? `${esc(a.pas)}x${esc(a.pad)} mmHg` : val(''))}${campo('FC', val(a.fc, ' bpm'))}${campo('SpO2', val(a.spo2, '%'))}${campo('Peso atual / seco', `${val(a.peso)} / ${val(p.pesoSeco)} kg`)}
        ${campo('Diurese', val(lista(a.diurese).join(', ') || a.vol))}${campo('Respiratório', val(lista(a.resp).join(', ')))}</div></section>
      <section class="enf-b"><h4>4. Exames mais recentes</h4>${exs ? `<div class="enf-ex">${exs}</div>` : '<div class="vz">Sem exames lançados.</div>'}</section>
      <section class="enf-b"><h4>5. Sessão anterior</h4>${ult ? `<div class="eg">${campo('Data', fmtD(ult.data))}${campo('Modalidade', val(ult.mod))}${campo('UF realizada', val(ult.uf, ' mL'))}${campo('Intercorrências', val(lista(ult.interc).join(', ') || 'nenhuma'))}</div>` : '<div class="vz">Primeira sessão registrada nesta internação.</div>'}</section>
      <section class="enf-b preencher"><h4>6. Registro da enfermagem <small>(preencher na sessão)</small></h4>
        <div class="eg4">${['Início (hora)', 'Término (hora)', 'Peso pré (kg)', 'Peso pós (kg)', 'PA / FC início', 'PA / FC término', 'UF realizada (mL)', 'Máquina / sala'].map(r => `<div class="lin"><small>${r}</small><span></span></div>`).join('')}</div>
        <div class="lin alta"><small>Intercorrências e condutas</small><span></span></div>
        <div class="eg2"><div class="lin"><small>Enfermeiro(a) / COREN</small><span></span></div><div class="lin"><small>Assinatura</small><span></span></div></div></section>
      <footer class="enf-f">Prescrito por ${esc(x.por || '-')}${x.emTxt ? ' em ' + esc(x.emTxt) : ''} · ${esc(h.sigla || '')} · Paciente ${i + 1} de ${itens.length}</footer>
    </article>`;
  };
  v.innerHTML = `<div class="pg enf-pg"><div class="pg-h no-print"><h1 class="ttl">${I.gota} Relatório para enfermagem - ${esc(h.sigla)}</h1>
      <div class="row rel-acoes"><button class="btn sm sec" id="enfmodo">${folha ? 'Lista contínua' : 'Uma folha por paciente'}</button><button class="btn sm" id="enfimp" ${itens.length ? '' : 'disabled'}>${I.doc}Imprimir / PDF</button></div></div>
    <div class="datanav no-print"><button class="iconbtn" id="dant" aria-label="Dia anterior">${I.voltar}</button><input type="date" id="dag" value="${d}" aria-label="Data"><button class="iconbtn" id="dpro" aria-label="Próximo dia">${I.prox}</button>${d !== hojeISO() ? '<button class="linkbtn" id="dhoje">Hoje</button>' : ''}<a class="linkbtn" href="#/agenda">Agenda dialítica</a></div>
    <div class="enf-capa"><b>${esc(h.nome || h.sigla || '')}</b> · Diálises prescritas para ${fmtD(d)} · ${itens.length} paciente${itens.length === 1 ? '' : 's'}
      ${itens.length ? `<div class="enf-indice">${itens.map(({ p, x }) => `<span>Leito ${esc(p.leito || '-')} - ${esc(p.nome)} <small>(${esc(x.mod)})</small></span>`).join('')}</div>` : ''}</div>
    ${itens.length ? itens.map(blocoPaciente).join('') : '<div class="card empty no-print">Nenhuma diálise prescrita para esta data neste hospital. Mude a data ou o hospital.</div>'}
    <div class="muted tiny enf-rod">Gerado em ${fmtDH(new Date().toISOString())} por ${esc(perfil().nome || emailAtual())}. Documento de comunicação interna da equipe; não substitui a prescrição médica oficial.</div></div>`;
  const ir = n => { st.dataAgenda = somaDias(d, n); render(); };
  $('#dant', v).onclick = () => ir(-1); $('#dpro', v).onclick = () => ir(1);
  $('#dag', v).onchange = e => { st.dataAgenda = e.target.value; render(); };
  const dh = $('#dhoje', v); if (dh) dh.onclick = () => { st.dataAgenda = hojeISO(); render(); };
  $('#enfmodo', v).onclick = () => { st.enfFolha = !folha; render(); };
  $('#enfimp', v).onclick = () => { reg(`imprimiu o relatório de enfermagem (${fmtD(d)}, ${itens.length} pacientes)`); window.print(); };
}

// =====================================================================
// Passagem de plantão
// =====================================================================
function vPassagem(v) {
  const o = st.passagem; o.data = o.data || hojeISO();
  const pacs = ordenados(ativosHosp()).sort(ordSetor);
  v.innerHTML = `<div class="pg narrow"><div class="pg-h"><h1 class="ttl">${I.prancheta} Passagem de plantão</h1></div>
    <section class="card"><div class="f"><label>Data</label><input type="date" id="dp" value="${o.data}"></div>
      <div class="chips" id="tp">${[['resumida', 'Resumida'], ['completa', 'Completa'], ['dialitica', 'Dialítica']].map(x => `<button class="ch ${o.tipo === x[0] ? 'on' : ''}" data-t="${x[0]}">${x[1]}</button>`).join('')}</div>
      <div class="chips" id="nm">${[['completo', 'Nome completo'], ['primeiro', 'Primeiro nome'], ['iniciais', 'Iniciais']].map(x => `<button class="ch ${o.nome === x[0] ? 'on' : ''}" data-n="${x[0]}">${x[1]}</button>`).join('')}</div></section>
    <div class="notice">Compartilhe informações identificáveis somente por canais autorizados pela instituição. O aplicativo não envia mensagens.</div>
    <section class="card"><textarea id="tpass" class="mono-ta" rows="22">${esc(gerarPassagem(pacs, { ...o, hospital: hospital().nome }))}</textarea>
      <button class="btn verde block" id="cpp">${I.copiar}Copiar passagem de plantão</button></section></div>`;
  $('#dp').onchange = e => { o.data = e.target.value; render(); };
  $$('[data-t]', v).forEach(b => b.onclick = () => { o.tipo = b.dataset.t; render(); });
  $$('[data-n]', v).forEach(b => b.onclick = () => { o.nome = b.dataset.n; render(); });
  $('#cpp').onclick = () => { copiar($('#tpass').value, 'Passagem copiada'); reg('copiou passagem de plantão'); };
}

// =====================================================================
// Importar exames / pacientes
// =====================================================================
function vImportar(v) {
  const aba = st.sub === 'pacientes' ? 'pacientes' : 'exames';
  v.innerHTML = `<div class="pg narrow"><div class="pg-h"><h1 class="ttl">Importar - ${esc(hospital().sigla)}</h1></div>
    <div class="chips"><a class="ch ${aba === 'exames' ? 'on' : ''}" href="#/importar">Importar exames</a><a class="ch ${aba === 'pacientes' ? 'on' : ''}" href="#/importar/pacientes">Importar pacientes</a></div>
    ${aba === 'exames' ? `<section class="card"><h3>Enviar exames</h3>
      <label class="drop"><input type="file" id="pdf" accept="application/pdf,.pdf,image/*" multiple hidden>${I.doc}<b>Selecionar PDF ou foto do laudo</b><small>PDF do laboratório (melhor) ou foto/digitalização</small></label>
      <textarea id="txl" rows="7" placeholder="...ou cole aqui o texto do laudo, da página do portal ou do sistema. Também aceita o formato curto: UR 98 / CR 2,4 / K 5,1"></textarea>
      <div class="g2"><div class="f"><label>Data de referência (texto sem data)</label><input type="date" id="dref" value="${hojeISO()}"></div>
      <div class="f"><label>Paciente</label><select id="pimp"><option value="">Detectar pelo nome no laudo</option>${ordenados(ativosHosp()).map(p => `<option value="${p.id}">${esc(p.leito ? p.leito + ' - ' : '')}${esc(p.nome)}</option>`).join('')}</select></div></div>
      <button class="btn block" id="interp">${I.frasco}Interpretar texto</button>
      <details><summary>Formatos e exames reconhecidos</summary><div class="muted small">${C.EXAMES.map(e => e.n).join(', ')}. Linhas como "Creatinina ..... 2,4 mg/dL" ou "CR 2,4". Você confere tudo antes de salvar.</div></details></section>`
      : `<section class="card"><h3>Importar pacientes</h3><div class="muted small">Uma linha por paciente: <b>leito; nome; idade; setor; diagnóstico</b>. Também aceita "LEITO 4 - NOME".</div>
      <textarea id="txp" rows="10" placeholder="4; ANTONIO CARLOS PEREIRA; 61; UTI 3; IRA KDIGO 3"></textarea><button class="btn block" id="imp">${I.importa}Importar</button></section>`}</div>`;
  if (aba === 'pacientes') {
    $('#imp').onclick = () => {
      const linhas = $('#txp').value.split('\n').map(l => l.trim()).filter(Boolean); let n = 0;
      for (const l of linhas) {
        let leito, nome, idade, setor, diag;
        if (l.includes(';')) [leito, nome, idade, setor, diag] = l.split(';').map(s => s.trim());
        else { const m = l.match(/leito\s*(\S+)\s*[-:]\s*(.+)/i); if (!m) continue; leito = m[1]; nome = m[2]; }
        if (!nome) continue;
        salvar({ nome: up(nome), leito, idade: num(idade), setor: setor || 'Sem setor', diagAtuais: diag || '', hosp: st.hosp, status: 'acomp', categoria: 'sem', sexo: 'M', exames: {}, aval: {}, prescricoes: [], sessoes: [], acessos: [], evolucoes: [], sorologias: {}, hist: [], aval1: hojeISO(), novoParecer: hojeISO(), criadoEm: new Date().toISOString() }, 'cadastrou paciente (importação de lista)'); n++;
      }
      toast(`${n} paciente(s) importado(s)`); if (n) location.hash = '#/';
    };
    return;
  }
  const interpretar = (texto, origem) => {
    // 1) laudo em blocos (Laborsan e similares): identificação + exames por data de coleta + histórico
    const L = lerLaudoEstruturado(texto);
    if (!Object.keys(L.porData).length) {
      // 2) texto livre / formato curto
      const vals = lerTextoLaudo(texto);
      if (!Object.keys(vals).length) return toast('Nenhum exame reconhecido. Confira o texto.');
      const dm = texto.match(/(?:coleta|data)[^\d]{0,20}(\d{2})\/(\d{2})\/(\d{4})/i) || texto.match(/(\d{2})\/(\d{2})\/(\d{4})/);
      L.porData = { [dm ? `${dm[3]}-${dm[2]}-${dm[1]}` : $('#dref').value]: vals };
    }
    revisarImport(L, texto, $('#pimp').value, origem);
  };
  $('#interp').onclick = () => interpretar($('#txl').value, 'texto');
  $('#pdf').onchange = e => { const fs = [...e.target.files]; e.target.value = ''; importarPdfs(fs, $('#pimp').value); };
}
// ---------------- Cadastro pelo PDF do laudo ----------------
// Acha o paciente já cadastrado (prontuário ou nome); senão, é paciente novo.
function acharPaciente(P, texto) {
  const todos = st.pacientes.filter(p => C.ATIVOS.includes(p.status || 'acomp'));
  // prontuário só vale com nome compatível: cada hospital tem a sua numeração, e o mesmo número pode ser de outra pessoa
  const pal = n => semAcento(n || '').split(/\s+/).filter(w => w.length > 2 && !['DOS', 'DAS', 'DES'].includes(w.toUpperCase()));
  const parecido = (a, b) => { const A = pal(a), B = pal(b); if (!A.length || !B.length) return true; return A.filter(w => B.includes(w)).length / Math.min(A.length, B.length) >= 0.6; };
  return (P.prontuario && todos.find(p => p.prontuario && String(p.prontuario) === String(P.prontuario) && parecido(p.nome, P.nome)))
    || (P.nome && todos.find(p => semAcento(p.nome) === semAcento(P.nome)))
    || (!P.nome && texto && acharNomeNoTexto(texto, todos)) || null;
}
const hospDoLaudo = P => { const hs = st.config.hospitais || []; return (P.unidade && hs.find(h => semAcento(P.unidade).includes(semAcento(h.nome)))) || hospital(); };
function lerLaudoCompleto(texto) {
  const L = lerLaudoEstruturado(texto);
  const ds = Object.keys(L.porData);
  if (!ds.length) {
    const vals = lerTextoLaudo(texto);
    if (Object.keys(vals).length) L.porData = { [dataDaColeta(texto)]: vals };
  } else if (ds.length === 1) {
    // laudo de uma data só: completa com o que a leitura linha a linha achou e o leitor por blocos não pegou (ex.: gasometria em tabela)
    const vals = lerTextoLaudo(texto);
    const COMPLETA = ['ph', 'pco2', 'bic', 'lac', 'hb', 'ht', 'leuc', 'plaq'];
    for (const [k, v] of Object.entries(vals)) if (COMPLETA.includes(k) && L.porData[ds[0]][k] == null) L.porData[ds[0]][k] = v;
  }
  return L;
}
// Data da coleta em laudos sem "Coletado em": nunca usa a data de nascimento nem a de liberação
function dataDaColeta(texto) {
  const T = String(texto || '');
  const iso = m => `${m[3]}-${m[2]}-${m[1]}`;
  let m = T.match(/colet\w*[^\d\n]{0,25}(\d{2})\/(\d{2})\/(\d{4})/i);
  if (m) return iso(m);
  for (const x of T.matchAll(/([^\n]{0,30}?)(\d{2})\/(\d{2})\/(\d{4})/g)) {
    if (/nasc|libera|emiss|impress|dn\b/i.test(x[1])) continue;
    return `${x[4]}-${x[3]}-${x[2]}`;
  }
  return hojeISO();
}
function novoPacienteDe(d) {
  return { nome: up(d.nome), prontuario: d.prontuario || '', nascimento: d.nascimento || '', idade: d.idade ?? idadeDe(d.nascimento), sexo: d.sexo || 'M',
    hosp: d.hosp, setor: d.setor || 'Sem setor', leito: d.leito || '', admissao: d.admissao || hojeISO(), diagAtuais: d.diagAtuais || '', diagPrevios: d.diagPrevios || '',
    status: 'acomp', categoria: 'sem', exames: {}, aval: {}, prescricoes: [], sessoes: [], acessos: [], evolucoes: [], sorologias: {}, hist: [],
    aval1: hojeISO(), novoParecer: hojeISO(), criadoEm: new Date().toISOString() };
}
function juntarExames(p, porData) {
  const ex = { ...(p.exames || {}) };
  for (const [d, o] of Object.entries(porData)) ex[d] = { ...(ex[d] || {}), ...o };
  p.exames = ex;
}
// Botão "+ Paciente": o PDF do laudo é o caminho principal; manual fica como alternativa
function novoPaciente() {
  openModal({
    title: 'Novo paciente',
    body: `<label class="drop grande"><input type="file" id="pdfnovo" accept="application/pdf,.pdf,image/*" multiple hidden>${I.doc}<b>Enviar PDF do laudo</b>
        <small>Nome, idade, sexo, prontuário, hospital, setor e exames são preenchidos sozinhos. Pode enviar vários laudos de uma vez.</small></label>
      <button class="btn ghost block" id="manual">${I.lapis}Preencher manualmente</button>`,
    onMount: m => {
      $('#pdfnovo', m).onchange = e => { const fs = [...e.target.files]; e.target.value = ''; importarPdfs(fs); };
      $('#manual', m).onclick = () => { closeModal(); formPaciente(); };
    },
  });
}
async function importarPdfs(files, pidEscolhido = '') {
  if (!files.length) return;
  openModal({ title: 'Lendo laudo' + (files.length > 1 ? 's' : ''), body: `<div class="lendo"><span class="spin"></span><span id="lprog">Lendo ${files.length > 1 ? `1 de ${files.length}` : 'o PDF'}...</span></div>` });
  const itens = [];
  for (let i = 0; i < files.length; i++) {
    const pr = $('#lprog'); if (pr) pr.textContent = files.length > 1 ? `Lendo ${i + 1} de ${files.length}...` : 'Lendo o PDF...';
    try {
      const ehFoto = /^image\//.test(files[i].type) || /\.(jpe?g|png|heic|heif|webp)$/i.test(files[i].name || '');
      let texto = ehFoto ? '' : await lerPdf(files[i]);
      if (texto.replace(/\s/g, '').length < 40) {
        // PDF escaneado (só imagem): reconhece o texto (OCR) e lê os exames do texto reconhecido
        const pr2 = $('#lprog'); if (pr2) pr2.textContent = `${ehFoto ? 'Foto do laudo' : 'PDF escaneado'}: reconhecendo o texto (pode levar até 1 minuto)...`;
        const T = await import('./transcricao.js');
        texto = (await T.transcrever(files[i], m => { const p3 = $('#lprog'); if (p3) p3.textContent = m; })).texto;
      }
      const L = lerLaudoCompleto(texto);
      const achado = pidEscolhido ? S.getPaciente(pidEscolhido) : acharPaciente(L.paciente, texto);
      itens.push({ arq: files[i].name, texto, L, achado, ok: Object.keys(L.porData).length > 0 });
    } catch (er) { itens.push({ arq: files[i].name, erro: er.message, amigavel: !!er.amigavel }); if (!er.amigavel) console.warn(er); }
  }
  resumoLaudos(itens);
}
function resumoLaudos(itens) {
  const hs = st.config.hospitais || [];
  const linha = (it, i) => {
    if (it.erro || !it.ok) return `<div class="lcard bad"><b>${esc(it.arq)}</b><small>${it.erro ? (it.amigavel ? esc(it.erro) : 'Não foi possível ler o arquivo (' + esc(it.erro) + '). Confira a internet e tente de novo.') : 'Nenhum exame reconhecido. Se for foto, tire outra mais nítida, de frente e com boa luz; ou lance os valores manualmente.'}</small></div>`;
    const P = it.L.paciente, n = Object.values(it.L.porData).reduce((t, o) => t + Object.keys(o).length, 0), nd = Object.keys(it.L.porData).length;
    const nome = it.achado ? it.achado.nome : P.nome;
    const ult = Object.keys(it.L.porData).sort().pop();
    return `<div class="lcard" data-i="${i}">
      <div class="lc-h"><div><b>${esc(nome || 'Paciente sem nome no laudo')}</b>
        <small>${[P.idade != null ? P.idade + ' anos' : '', P.sexo === 'F' ? 'feminino' : P.sexo === 'M' ? 'masculino' : '', P.prontuario ? 'pront. ' + esc(P.prontuario) : ''].filter(Boolean).join(' · ')}</small></div>
        <span class="cat ${it.achado ? 'ok' : 'novo'}">${it.achado ? 'já cadastrado' : 'novo'}</span></div>
      ${it.achado ? `<div class="muted small">Os exames vão para a ficha dele (${esc((hs.find(h => h.id === (it.achado.hosp || 'hmsb')) || {}).sigla || '')}${it.achado.leito ? ', leito ' + esc(it.achado.leito) : ''}).</div>`
        : `<div class="g3 lc-f">${sel('hosp', 'Hospital', hs.map(h => [h.id, h.sigla + ' - ' + h.nome]), hospDoLaudo(P).id, { cls: 'full' })}
          <div class="f"><label>Setor</label><input name="setor" value="${esc(P.setor || '')}"></div>${inp('leito', 'Leito', '', { ph: 'opcional' })}</div>`}
      <div class="lc-x">${n} resultado(s) em ${nd} data(s) · coleta mais recente ${fmtD(ult)}
        <div class="pv">${['cr', 'k', 'na', 'ur', 'hb'].filter(k => it.L.porData[ult]?.[k] != null).map(k => `<span class="${statusEx(k, it.L.porData[ult][k])}"><b>${k.toUpperCase()} ${fmtN(it.L.porData[ult][k])}</b></span>`).join('')}</div></div>
      <button class="linkbtn" data-conf="${i}">Conferir valores e dados um a um</button></div>`;
  };
  const validos = itens.filter(it => it.ok && !it.erro);
  openModal({
    title: itens.length > 1 ? `${itens.length} laudos` : validos.length ? 'Laudo lido' : 'Não foi possível usar o laudo', largo: true,
    body: itens.map(linha).join('') + (validos.length ? '<div class="muted tiny">Confira o nome e o hospital antes de cadastrar. Os valores podem ser revistos depois na aba Exames.</div>' : ''),
    foot: `<button class="btn ghost" data-close>Cancelar</button>${validos.length ? `<button class="btn" id="okl">${I.check}${validos.some(it => !it.achado) ? 'Cadastrar e salvar' : 'Salvar exames'}</button>` : ''}`,
    onMount: m => {
      $$('[data-conf]', m).forEach(b => b.onclick = () => { const it = itens[+b.dataset.conf]; revisarImport(it.L, it.texto, it.achado?.id || '', 'PDF'); });
      const ok = $('#okl', m); if (!ok) return;
      ok.onclick = () => {
        let ultimo = null, novos = 0; const criados = {};
        for (const [i, it] of itens.entries()) {
          if (!it.ok || it.erro) continue;
          const chave = semAcento(it.L.paciente.prontuario || it.L.paciente.nome || '');
          let p = it.achado || (chave && criados[chave] ? S.getPaciente(criados[chave]) : null);
          if (!p) {
            const c = $(`.lcard[data-i="${i}"]`, m); const f = lerForm(c);
            if (!it.L.paciente.nome) { toast('Um laudo não tem o nome do paciente: use "Conferir"'); return; }
            p = novoPacienteDe({ ...it.L.paciente, ...f }); novos++;
          }
          juntarExames(p, it.L.porData);
          ultimo = { id: salvar(p, it.achado ? 'importou laudo' : 'cadastrou paciente pelo laudo'), hosp: p.hosp };
          if (chave) criados[chave] = ultimo.id;
        }
        closeModal();
        toast(novos ? `${novos} paciente(s) cadastrado(s)` : 'Exames salvos');
        if (ultimo?.hosp && ultimo.hosp !== st.hosp) { st.hosp = ultimo.hosp; lsSet('hosp', st.hosp); montarShell(); }
        location.hash = validos.length === 1 && ultimo ? `#/p/${ultimo.id}/hoje` : '#/';
        if (validos.length > 1) render();
      };
    },
  });
}

function revisarImport(L, texto, pidEscolhido, origem) {
  const P = L.paciente || {};
  const todos = st.pacientes.filter(p => C.ATIVOS.includes(p.status || 'acomp'));
  // paciente já cadastrado? (prontuário, nome igual ou nome no texto)
  const achado = pidEscolhido ? S.getPaciente(pidEscolhido)
    : (P.prontuario && todos.find(p => p.prontuario && String(p.prontuario) === String(P.prontuario)))
      || (P.nome && todos.find(p => semAcento(p.nome) === semAcento(P.nome)))
      || (!P.nome && acharNomeNoTexto(texto, todos)) || null;
  const hs = st.config.hospitais || [];
  const hospLaudo = P.unidade ? hs.find(h => semAcento(P.unidade).includes(semAcento(h.nome))) : null;
  const datas = Object.keys(L.porData).sort().reverse();
  const nEx = datas.reduce((t, d) => t + Object.keys(L.porData[d]).length, 0);
  const opt = p => `<option value="${p.id}" ${achado && p.id === achado.id ? 'selected' : ''}>${esc(p.nome)}${p.leito ? ' - leito ' + esc(p.leito) : ''} (${esc((hs.find(h => h.id === (p.hosp || 'hmsb')) || {}).sigla || '')})</option>`;
  openModal({
    title: `Conferir laudo (${origem})`, largo: true,
    body: `<div class="notice ${achado ? 'ok' : ''}">${achado ? `Paciente já cadastrado: <b>${esc(achado.nome)}</b>. Os exames vão para a ficha dele.` : P.nome ? `Paciente novo: o cadastro será criado com a identificação do laudo.` : 'Não achei o paciente no laudo. Escolha abaixo ou cadastre.'}</div>
      <div class="f"><label>Paciente</label><select id="rp"><option value="__novo" ${achado ? '' : 'selected'}>+ Cadastrar paciente novo com os dados do laudo</option>${ordenados(todos).map(opt).join('')}</select></div>
      <form class="fg ${achado ? 'hidden' : ''}" id="fnovo">
        ${inp('nome', 'Nome completo *', P.nome, { cls: 'full', attrs: 'autocapitalize="characters"' })}
        ${inp('prontuario', 'Prontuário', P.prontuario)}${inp('nascimento', 'Nascimento', P.nascimento, { type: 'date' })}
        ${inp('idade', 'Idade', P.idade ?? idadeDe(P.nascimento), { dec: true })}${sel('sexo', 'Sexo', [['M', 'Masculino'], ['F', 'Feminino']], P.sexo || 'M')}
        ${sel('hosp', 'Hospital *', hs.map(h => [h.id, h.nome]), (hospLaudo || hospital()).id, { cls: 'full' })}
        <div class="f"><label>Setor *</label><input name="setor" list="setores3" value="${esc(P.setor || '')}"></div>${inp('leito', 'Leito', '')}
        ${inp('admissao', 'Admissão hospitalar', P.admissao || hojeISO(), { type: 'date' })}${ta('diagAtuais', 'Diagnósticos atuais / motivo do parecer', '', { rows: 2 })}${ta('diagPrevios', 'Diagnósticos prévios e comorbidades', '', { rows: 2 })}
        <datalist id="setores3">${C.SETORES.map(s => `<option value="${esc(s)}">`).join('')}</datalist></form>
      <h3 style="margin:6px 0 0;font:600 1.15rem var(--serif)">${nEx} resultado(s) em ${datas.length} data(s)</h3>
      ${datas.map((d, i) => `<div class="rev-d" data-d="${d}"><div class="row"><b class="small">Coleta</b><input type="date" class="rdt" value="${d}" style="max-width:180px"><span class="muted tiny">${i === 0 ? 'laudo atual' : 'histórico do laudo'}</span></div>
        <div class="gex rev">${C.EXAMES.filter(e => L.porData[d][e.k] != null).map(e => `<div class="f ${statusEx(e.k, L.porData[d][e.k])}"><label>${esc(e.s)}</label><input data-k="${e.k}" inputmode="decimal" value="${fmtN(L.porData[d][e.k], 4)}"></div>`).join('')}</div></div>`).join('')}
      <div class="muted tiny">Confira os valores com o laudo antes de salvar. Apague um campo para descartar o valor.</div>`,
    foot: `<button class="btn ghost" data-close>Cancelar</button><button class="btn" id="okimp">${I.check}Salvar</button>`,
    onMount: m => {
      $('#rp', m).onchange = e => $('#fnovo', m).classList.toggle('hidden', e.target.value !== '__novo');
      $('#okimp', m).onclick = () => {
        let p;
        if ($('#rp', m).value === '__novo') {
          const d = lerForm($('#fnovo', m));
          if (!d.nome) return toast('Informe o nome do paciente');
          if (!d.setor) return toast('Informe o setor');
          d.nome = up(d.nome);
          p = { ...d, status: 'acomp', categoria: 'sem', exames: {}, aval: {}, prescricoes: [], sessoes: [], acessos: [], evolucoes: [], sorologias: {}, hist: [], aval1: hojeISO(), novoParecer: hojeISO(), criadoEm: new Date().toISOString() };
        } else p = S.getPaciente($('#rp', m).value);
        if (!p) return toast('Escolha o paciente');
        const ex = { ...(p.exames || {}) };
        $$('.rev-d', m).forEach(bl => {
          const d = $('.rdt', bl).value; if (!d) return;
          const r = { ...(ex[d] || {}) };
          $$('[data-k]', bl).forEach(i => { const n = num(i.value); if (n != null) r[i.dataset.k] = n; });
          if (Object.keys(r).length) ex[d] = r;
        });
        p.exames = ex;
        const id = salvar(p, 'importou laudo');
        if (p.hosp && p.hosp !== st.hosp) { st.hosp = p.hosp; lsSet('hosp', st.hosp); montarShell(); }
        closeModal(); toast(`Laudo salvo em ${p.nome}`); location.hash = `#/p/${id}/hoje`;
      };
    },
  });
}

// =====================================================================
// Pacientes antigos
// =====================================================================
function vAntigos(v) {
  const L = st.pacientes.filter(p => (p.hosp || 'hmsb') === st.hosp && !C.ATIVOS.includes(p.status || 'acomp')).sort((a, b) => (b.encerradoEm || '').localeCompare(a.encerradoEm || ''));
  v.innerHTML = `<div class="pg narrow"><div class="pg-h"><h1 class="ttl">${I.relogio} Pacientes antigos</h1></div>
    ${L.length ? `<div class="cards one">${L.map(p => `<a class="pcard" href="#/p/${p.id}/cadastro"><div class="leito sm"><small>Hosp.</small><b>${esc(hospital().sigla)}</b></div>
      <div class="pinfo"><div class="pn">${esc(p.nome)}${p.idade ? ` <small>${p.idade}a</small>` : ''}</div><div class="pm">${fmtD(p.aval1 || p.admissao)} → ${fmtD(p.encerradoEm)}${p.aval1 && p.encerradoEm ? ` (${diasEntre(p.aval1, p.encerradoEm)} dias)` : ''} · ${esc((p.diagAtuais || 'Sem diagnóstico registrado').split('\n')[0])}</div>
      <div class="pt"><span class="cat sem">${esc((C.STATUS.find(s => s[0] === p.status) || [])[1] || '')}</span></div></div><span class="chev">${I.prox}</span></a>`).join('')}</div>` : '<div class="vazio">Nenhum paciente encerrado neste hospital.</div>'}
    <div class="muted tiny">Para reativar, abra o paciente e mude o status para "Em acompanhamento".</div></div>`;
}

// =====================================================================
// Mais (configurações) e calculadoras
// =====================================================================
function vMais(v) {
  const esc_ = escalaHosp();
  v.innerHTML = `<div class="pg narrow"><div class="marca-g"><img src="assets/logo-ctr.png" alt=""><div><b>${esc(NOME_APP)}</b><small>${esc(SUBTITULO)}</small></div></div>
    <section class="card menu"><a href="#/calc">${I.calc}<span>Calculadoras nefrológicas</span>${I.prox}</a><a href="#/relatorio">${I.grafico}<span>Relatório mensal (gestão)</span>${I.prox}</a>${ehAdmin() ? `<a href="#/uso">${I.grafico}<span>Painel de uso da equipe</span>${I.prox}</a>` : ''}<a href="termos.html" target="_blank" rel="noopener">${I.doc}<span>Termos de uso e privacidade</span>${I.prox}</a></section>
    <section class="card"><h3>Seu cadastro médico <button class="btn sm sec" id="editperf">${I.lapis}Editar</button></h3>
      <div class="kv"><div><span class="k">Nome</span><span class="v">${esc(perfil().nome || 'não preenchido')}</span></div><div><span class="k">Registro</span><span class="v">${esc(registro() || 'não preenchido')}</span></div>
      <div><span class="k">Assinatura nas evoluções</span><span class="v">NEFROLOGIA - ${esc(up(assinatura()))}</span></div></div></section>
    <section class="card"><h3>Escala de plantonistas - ${esc(hospital().sigla)}</h3><div class="fg">${[-1, 0, 1, 2, 3].map(n => inp('e' + n, `${fmtD(hojeISO(n))}${n === 0 ? ' (hoje)' : ''}`, esc_[hojeISO(n)] || '')).join('')}</div><button class="btn sm" id="oke">Salvar escala</button></section>
    <section class="card"><h3>Hospitais</h3>${(st.config.hospitais || []).map(h => `<div class="rec"><b>${esc(h.sigla)}</b> - ${esc(h.nome)}</div>`).join('')}
      <div class="g3">${inp('hs', 'Sigla', '')}${inp('hn', 'Nome', '', { cls: 'grow' })}<button class="btn sm" id="okh">Adicionar</button></div></section>
    ${secaoEquipe()}
    <section class="card"><div class="muted small">${S.getMode() === 'firebase' ? `Conectado como ${esc(st.user.email)}.` : 'Modo demonstração: pacientes fictícios, dados só neste aparelho.'}</div>
      <div class="btnrow">${S.getMode() === 'firebase' ? `<button class="btn ghost" id="sair">${I.sair}Sair</button>` : `<button class="btn ghost" id="reset">Restaurar dados de demonstração</button>`}</div></section>
    <div class="rodape"><img src="assets/logo-ctr.png" alt=""><div><div class="small">CTR - Clínica de Tratamento Renal · Cuiabá</div><ul><li>Dados confidenciais protegidos pela LGPD (Lei 13.709/2018). Acesso restrito à equipe autorizada.</li><li>Ferramenta de apoio: não substitui o prontuário nem a avaliação médica.</li></ul></div></div></div>`;
  $('#editperf').onclick = () => formPerfil();
  $('#oke').onclick = () => { const e = { ...escalaHosp() }; [-1, 0, 1, 2, 3].forEach(n => { const val = $(`[name=e${n}]`).value.trim(); if (val) e[hojeISO(n)] = val; else delete e[hojeISO(n)]; }); S.saveConfig({ escalas: { ...(st.config.escalas || {}), [st.hosp]: e } }); toast('Escala salva'); };
  $('#okh').onclick = () => { const s = $('[name=hs]').value.trim(), n = $('[name=hn]').value.trim(); if (!s || !n) return toast('Preencha sigla e nome'); S.saveConfig({ hospitais: [...(st.config.hospitais || []), { id: S.novoId(), sigla: s.toUpperCase(), nome: n }] }); montarShell(); render(); };
  ligaEquipe(v);
  const sa = $('#sair'); if (sa) sa.onclick = () => S.logout();
  const rs = $('#reset'); if (rs) rs.onclick = async () => { if (await confirmar('Apagar as alterações e voltar aos pacientes fictícios?')) { S.resetDemo(); toast('Demonstração restaurada'); } };
}
// ---------------- Administração: equipe, registro de atividades e exportação ----------------
const fmtDH = iso => { if (!iso) return ''; const d = new Date(iso); if (isNaN(d)) return String(iso); const z = n => String(n).padStart(2, '0'); return `${z(d.getDate())}/${z(d.getMonth() + 1)}/${d.getFullYear()} ${z(d.getHours())}:${z(d.getMinutes())}`; };
const papelNome = k => (E.PAPEIS.find(x => x[0] === k) || [k, k])[1];
function secaoEquipe() {
  const m = membro();
  const minha = `<section class="card"><h3>Seu acesso</h3><div class="kv"><div><span class="k">Perfil</span><span class="v">${esc(papelNome(m?.papel || 'medico'))}</span></div>
    <div><span class="k">Termo de confidencialidade</span><span class="v">${m?.termo === E.VERSAO_TERMO || (() => { try { return localStorage.getItem('nefrohosp_termo_' + emailAtual()) === E.VERSAO_TERMO; } catch (e) { return false; } })() ? `aceito${m?.aceiteEm ? ' em ' + esc(fmtDH(m.aceiteEm)) : ''}` : 'pendente'}</span></div></div>
    <button class="linkbtn" id="vertermo">Ler o termo</button></section>`;
  if (!ehAdmin()) return minha;
  if (st.equipe === null) return minha + `<section class="card"><h3>Equipe</h3><div class="notice">O controle de equipe fica disponível quando as novas regras de segurança forem publicadas no Firebase. Até lá, o acesso segue pela lista de e-mails autorizados.</div></section>` + secaoExport();
  const eq = Object.values(st.equipe || {}).sort((a, b) => (a.ativo === false) - (b.ativo === false) || String(a.nome || a.email).localeCompare(String(b.nome || b.email)));
  return minha + `<section class="card"><h3>Equipe <button class="btn sm" id="addm">${I.mais1}Adicionar</button></h3>
    <div class="muted small">Cada pessoa entra com o próprio e-mail. Depois de adicionada aqui, ela abre o sistema, toca em <b>Primeiro acesso? Criar senha</b> e cria a senha dela.</div>
    <div class="eq">${eq.map(x => `<div class="eq-r${x.ativo === false ? ' off' : ''}"><div><b>${esc(x.nome || x.email)}</b><small>${esc(x.email)}${x.crm ? ' · CRM ' + esc(x.crm) : ''}</small></div>
      <span class="tag">${esc(papelNome(x.papel))}</span><span class="tag ${x.termo === E.VERSAO_TERMO ? 'ok' : 'pend'}">${x.termo === E.VERSAO_TERMO ? 'termo aceito' : 'termo pendente'}</span>
      ${x.ativo === false ? '<span class="tag off">suspenso</span>' : ''}<button class="btn sm sec" data-edm="${esc(x.email)}">${I.lapis}Editar</button></div>`).join('') || '<div class="muted small">Nenhum membro ainda.</div>'}</div></section>
    <section class="card"><h3>Registro de atividades <button class="btn sm sec" id="veraud">Ver registro</button></h3><div class="muted small">Quem entrou, abriu fichas, registrou evoluções, importou laudos ou exportou dados, com data e hora. Só administradores veem.</div><div id="audbox"></div></section>` + secaoExport();
}
const secaoExport = () => `<section class="card"><h3>Exportar dados</h3><div class="muted small">Cópia de segurança e portabilidade (LGPD art. 18). O arquivo contém dados de saúde: guarde em local protegido e não envie por aplicativos de mensagem.</div>
  <div class="btnrow"><button class="btn sm sec" data-exp="json">Backup completo (JSON)</button><button class="btn sm sec" data-exp="pac">Pacientes (planilha CSV)</button><button class="btn sm sec" data-exp="exa">Exames (planilha CSV)</button></div></section>`;
function ligaEquipe(v) {
  const vt = $('#vertermo', v); if (vt) vt.onclick = () => openModal({ title: 'Termo de confidencialidade', body: `<div class="termo"><ol>${E.TERMO.map(t => `<li>${esc(t)}</li>`).join('')}</ol><p class="muted tiny">Versão ${E.VERSAO_TERMO}.</p></div>`, foot: '<button class="btn" data-close>Fechar</button>' });
  const am = $('#addm', v); if (am) am.onclick = () => formMembro();
  $$('[data-edm]', v).forEach(b => b.onclick = () => formMembro(st.equipe[b.dataset.edm]));
  const va = $('#veraud', v); if (va) va.onclick = async () => {
    const box = $('#audbox', v); box.innerHTML = '<div class="muted small">Carregando...</div>';
    try {
      const r = await E.lerAuditoria(300); st._aud = r;
      box.innerHTML = r.length ? `<div class="aud-f"><input id="audq" placeholder="Filtrar por pessoa, paciente ou ação"><button class="btn sm sec" id="audcsv">Baixar CSV</button></div><div class="aud" id="audl"></div>` : '<div class="muted small">Nenhuma atividade registrada ainda.</div>';
      const pinta = q => { const l = $('#audl', box); if (!l) return; const t = q.trim().toLowerCase(); l.innerHTML = r.filter(x => !t || `${x.nome} ${x.email} ${x.acao} ${x.alvoNome}`.toLowerCase().includes(t)).slice(0, 300).map(x => `<div class="aud-r"><span class="aud-t">${esc(fmtDH(x.quando))}</span><span><b>${esc(x.nome || x.email)}</b> ${esc(x.acao)}${x.alvoNome ? ` - <i>${esc(x.alvoNome)}</i>` : ''}</span><span class="aud-a">${esc(x.aparelho || '')}</span></div>`).join(''); };
      pinta(''); const q = $('#audq', box); if (q) q.oninput = () => pinta(q.value);
      const ac = $('#audcsv', box); if (ac) ac.onclick = () => { E.baixar(`registro-atividades-${hojeISO()}.csv`, E.csv([['Data/hora', 'Nome', 'E-mail', 'Ação', 'Paciente', 'Aparelho'], ...r.map(x => [fmtDH(x.quando), x.nome, x.email, x.acao, x.alvoNome, x.aparelho])]), 'text/csv'); reg('exportou o registro de atividades'); };
    } catch (e) { box.innerHTML = '<div class="notice">Não foi possível ler o registro. Confira se as novas regras de segurança já foram publicadas.</div>'; }
  };
  $$('[data-exp]', v).forEach(b => b.onclick = () => exportar(b.dataset.exp));
}
function formMembro(x) {
  const novo = !x; x = x || { papel: 'medico', ativo: true };
  const self = x.email === emailAtual();
  openModal({
    title: novo ? 'Adicionar à equipe' : 'Editar membro',
    body: `<form id="fm" class="fg1">${inp('email', 'E-mail de login', x.email || '', { type: 'email', attrs: novo ? 'required' : 'readonly' })}${inp('nome', 'Nome completo', x.nome || '')}
      <div class="g2">${inp('crm', 'CRM (se médico)', x.crm || '')}${inp('rqe', 'RQE', x.rqe || '')}</div>
      <div class="f"><label>Perfil de acesso</label><div class="papeis">${E.PAPEIS.map(p => `<label class="papel"><input type="radio" name="papel" value="${p[0]}" ${x.papel === p[0] ? 'checked' : ''} ${self ? 'disabled' : ''}><span><b>${p[1]}</b><small>${p[2]}</small></span></label>`).join('')}</div></div>
      ${novo || self ? '' : `<label class="chk"><input type="checkbox" name="ativo" ${x.ativo === false ? '' : 'checked'}> Acesso ativo (desmarque para suspender, por exemplo quando a pessoa sai da equipe)</label>`}</form>`,
    foot: `<button class="btn ghost" data-close>Cancelar</button><button class="btn" id="okm">${I.check}Salvar</button>`,
    onMount: md => {
      $('#okm', md).onclick = async () => {
        const f = $('#fm', md); const em = E.chave(f.email.value);
        if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em)) return toast('Informe um e-mail válido');
        if (novo && st.equipe?.[em]) return toast('Este e-mail já está na equipe');
        const d = { nome: up(f.nome.value.trim()), crm: f.crm.value.trim(), rqe: f.rqe.value.trim(), papel: self ? 'admin' : (f.papel.value || 'medico'), ativo: f.ativo ? f.ativo.checked : true };
        if (novo) { d.desde = new Date().toISOString(); d.adicionadoPor = emailAtual(); }
        try {
          await E.salvarMembro(em, d); closeModal();
          reg(novo ? `adicionou ${em} à equipe (${papelNome(d.papel)})` : !d.ativo && x.ativo !== false ? `suspendeu o acesso de ${em}` : `alterou o cadastro de ${em} (${papelNome(d.papel)})`);
          if (S.getMode() !== 'firebase') { st.equipe = { ...(st.equipe || {}), [em]: { ...(st.equipe?.[em] || {}), ...d, email: em } }; render(); }
          toast(novo ? 'Adicionado. Avise a pessoa para criar a senha em "Primeiro acesso".' : 'Salvo');
        } catch (e) { toast('Não foi possível salvar'); }
      };
    },
  });
}
function exportar(tipo) {
  const ps = st.pacientes; const hn = id => (st.config.hospitais || []).find(h => h.id === id)?.sigla || id || '';
  if (tipo === 'json') { try { localStorage.setItem('nefrohosp_backup_em', String(Date.now())); } catch (e) {} }
  if (tipo === 'json') E.baixar(`backup-nefrologia-hospitalar-${hojeISO()}.json`, JSON.stringify({ app: 'nefrologia-hospitalar', geradoEm: new Date().toISOString(), por: emailAtual(), config: st.config, pacientes: ps }, null, 1));
  if (tipo === 'pac') E.baixar(`pacientes-${hojeISO()}.csv`, E.csv([['Nome', 'Hospital', 'Setor', 'Leito', 'Idade', 'Sexo', 'Status', 'Categoria', 'Diagnósticos', 'Primeira avaliação', 'Evoluções', 'Sessões de diálise', 'Atualizado em'],
    ...ps.map(p => [p.nome, hn(p.hosp), p.setor, p.leito, p.idade, p.sexo, p.status, p.categoria, p.diagAtuais, p.aval1, (p.evolucoes || []).length, (p.sessoes || []).length, p.atualizadoEm])]), 'text/csv');
  if (tipo === 'exa') {
    const ks = C.EXAMES.map(e => e.k); const rows = [];
    for (const p of ps) for (const [d, vals] of Object.entries(p.exames || {}).sort()) rows.push([p.nome, hn(p.hosp), d, ...ks.map(k => vals?.[k] ?? '')]);
    E.baixar(`exames-${hojeISO()}.csv`, E.csv([['Paciente', 'Hospital', 'Data', ...C.EXAMES.map(e => `${e.n}${e.u ? ' (' + e.u + ')' : ''}`)], ...rows]), 'text/csv');
  }
  reg(`exportou dados (${tipo === 'json' ? 'backup completo' : tipo === 'pac' ? 'pacientes' : 'exames'})`);
  toast('Arquivo gerado');
}
// ---------------- Relatório mensal de gestão (por hospital) ----------------
const mesISO = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
const nomeMes = m => { const [y, mm] = m.split('-'); return ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'][+mm - 1] + ' de ' + y; };
function dadosMes(mes) {
  const ini = mes + '-01', fim = mes + '-31';
  const no = d => !!d && String(d).slice(0, 10) >= ini && String(d).slice(0, 10) <= fim;
  const enc = p => p.encerradoEm || p.desfecho || '';
  const linha = ps => {
    const acomp = ps.filter(p => (p.aval1 || p.admissao || '') <= fim && (!enc(p) || enc(p) >= ini));
    const sess = ps.flatMap(p => (p.sessoes || []).filter(x => x && x.status === 'realizada' && no(x.data)));
    const mods = {}; sess.forEach(x => { const k = x.mod || 'outra'; mods[k] = (mods[k] || 0) + 1; });
    const fechados = ps.filter(p => no(enc(p)));
    const desf = {}; fechados.forEach(p => { const k = p.status || 'outro'; desf[k] = (desf[k] || 0) + 1; });
    const durs = fechados.map(p => p.aval1 ? diasEntre(p.aval1, enc(p)) + 1 : null).filter(x => x != null && x >= 0);
    return {
      acomp: acomp.length, novos: ps.filter(p => no(p.aval1)).length,
      avals: ps.reduce((t, p) => t + Object.entries(p.aval || {}).filter(([d, a]) => no(d) && a && a.salvo).length, 0),
      evols: ps.reduce((t, p) => t + (p.evolucoes || []).filter(e => e && no(e.data || e.em)).length, 0),
      sess: sess.length, dialisaram: ps.filter(p => (p.sessoes || []).some(x => x && x.status === 'realizada' && no(x.data))).length,
      mods, desf, mediaDias: durs.length ? Math.round(durs.reduce((a, b) => a + b, 0) / durs.length) : null,
    };
  };
  const por = (st.config.hospitais || []).map(h => ({ h, d: linha(st.pacientes.filter(p => (p.hosp || 'hmsb') === h.id)) }));
  return { por, total: linha(st.pacientes) };
}
function vRelatorio(v) {
  const mes = st.relMes || mesISO();
  const R = dadosMes(mes); const cols = [...R.por, { h: { sigla: 'Total' }, d: R.total }];
  const mods = [...new Set(cols.flatMap(c => Object.keys(c.d.mods)))];
  const desfs = [...new Set(cols.flatMap(c => Object.keys(c.d.desf)))];
  const stNome = k => (C.STATUS.find(x => x[0] === k) || [k, k])[1];
  const L = [['Pacientes acompanhados', c => c.acomp], ['Novos pareceres', c => c.novos], ['Avaliações diárias registradas', c => c.avals], ['Evoluções registradas', c => c.evols],
    ['Sessões de diálise realizadas', c => c.sess], ...mods.map(m => [`- ${m}`, c => c.mods[m] || 0, 1]), ['Pacientes que dialisaram', c => c.dialisaram],
    ...desfs.map(k => [`Desfecho: ${stNome(k)}`, c => c.desf[k] || 0]), ['Tempo médio de acompanhamento dos encerrados (dias)', c => c.mediaDias ?? '-']];
  const meses = [...Array(12)].map((_, i) => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - i); return mesISO(d); });
  v.innerHTML = `<div class="pg"><div class="pg-h"><h1 class="ttl">Relatório mensal</h1><div class="row rel-acoes"><select id="relmes" aria-label="Mês">${meses.map(m => `<option value="${m}" ${m === mes ? 'selected' : ''}>${nomeMes(m)}</option>`).join('')}</select>
      <button class="btn sm sec" id="relcsv">${I.doc}Planilha</button><button class="btn sm" id="relimp">${I.doc}Imprimir / PDF</button></div></div>
    <section class="card rel"><h3>Nefrologia Hospitalar - CTR Cuiabá · ${nomeMes(mes)}</h3>
      <div class="hscroll"><table class="tex full reltab"><thead><tr><th>Indicador</th>${cols.map(c => `<th>${esc(c.h.sigla)}</th>`).join('')}</tr></thead>
      <tbody>${L.map(([n, f, sub]) => `<tr${sub ? ' class="sub"' : ''}><th>${esc(n)}</th>${cols.map(c => `<td>${f(c.d)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
      <div class="muted tiny">Contagens feitas a partir dos registros do sistema (cadastros, avaliações, evoluções, sessões e desfechos). Gerado em ${fmtDH(new Date().toISOString())} por ${esc(perfil().nome || emailAtual())}.</div></section></div>`;
  $('#relmes', v).onchange = e => { st.relMes = e.target.value; render(); };
  $('#relimp', v).onclick = () => { reg(`imprimiu o relatório mensal (${nomeMes(mes)})`); window.print(); };
  $('#relcsv', v).onclick = () => { E.baixar(`relatorio-${mes}.csv`, E.csv([['Indicador', ...cols.map(c => c.h.sigla)], ...L.map(([n, f]) => [n, ...cols.map(c => f(c.d))])]), 'text/csv'); reg(`exportou o relatório mensal (${nomeMes(mes)})`); };
}
// ---------------- Painel de uso (registro de atividades) ----------------
async function vUso(v) {
  if (!ehAdmin()) { v.innerHTML = '<div class="pg narrow"><div class="notice">Somente administradores.</div></div>'; return; }
  v.innerHTML = '<div class="pg narrow"><div class="muted">Carregando...</div></div>';
  let r = []; try { r = await E.lerAuditoria(2000); } catch (e) { v.innerHTML = '<div class="pg narrow"><div class="notice">Não foi possível ler o registro de atividades.</div></div>'; return; }
  const desde = new Date(Date.now() - 30 * 864e5).toISOString(); r = r.filter(x => (x.quando || '') >= desde);
  const conta = re => r.filter(x => re.test(x.acao || '')).length;
  const pessoas = {}; r.forEach(x => { const k = x.nome || x.email || '?'; const o = pessoas[k] || (pessoas[k] = { n: 0, dias: new Set(), ult: '' }); o.n++; o.dias.add((x.quando || '').slice(0, 10)); if ((x.quando || '') > o.ult) o.ult = x.quando; });
  const dias = new Set(r.map(x => (x.quando || '').slice(0, 10))).size;
  const K = [['Pessoas que usaram', Object.keys(pessoas).length], ['Dias com uso', dias], ['Fichas abertas', conta(/abriu a ficha/)], ['Evoluções registradas ou copiadas', conta(/evolu/)],
    ['Laudos importados', conta(/laudo|importou/)], ['Sessões e prescrições de diálise', conta(/sess|prescre/)], ['Passagens de plantão', conta(/passagem/)], ['Pacientes cadastrados', conta(/cadastrou/)]];
  v.innerHTML = `<div class="pg narrow"><div class="pg-h"><h1 class="ttl">Painel de uso - últimos 30 dias</h1></div>
    <div class="kpis-uso">${K.map(([n, x]) => `<div class="kpi-u"><b>${x}</b><small>${n}</small></div>`).join('')}</div>
    <section class="card"><h3>Por pessoa</h3>${Object.entries(pessoas).sort((a, b) => b[1].n - a[1].n).map(([n, x]) => `<div class="rec row between"><span><b>${esc(n)}</b><small class="muted"> · ${x.dias.size} dia(s) · último acesso ${esc(fmtDH(x.ult))}</small></span><span class="tag">${x.n} ações</span></div>`).join('') || '<div class="muted small">Sem atividade registrada no período.</div>'}</section>
    <div class="muted tiny">Fonte: registro de atividades do sistema (só administradores veem). Mostra a adesão da equipe, por exemplo durante o piloto.</div></div>`;
}
function vCalc(v) {
  const F = st.calcSexo === 'F';
  const caixas = [
    ['tfg', 'TFG - CKD-EPI 2021 e Cockcroft-Gault', [['cr', 'Creatinina'], ['id', 'Idade'], ['peso', 'Peso (kg)']], x => {
      if (!x.cr || !x.id) return '-'; const k = F ? .7 : .9, a = F ? -.241 : -.302, r = x.cr / k;
      const ckd = 142 * Math.pow(Math.min(r, 1), a) * Math.pow(Math.max(r, 1), -1.2) * Math.pow(.9938, x.id) * (F ? 1.012 : 1);
      const cg = x.peso ? ((140 - x.id) * x.peso) / (72 * x.cr) * (F ? .85 : 1) : null;
      return `CKD-EPI 2021: <b>${fmtN(ckd, 0)}</b> mL/min/1,73m²${cg ? ` · Cockcroft-Gault: <b>${fmtN(cg, 0)}</b> mL/min` : ''}`;
    }, 'Não use com creatinina fora do estado de equilíbrio (ex.: IRA).'],
    ['kdigo', 'Classificação KDIGO (IRA)', [['cra', 'Cr atual'], ['crb', 'Cr basal'], ['crm', 'Menor Cr 48h'], ['dk', 'Diurese mL/kg/h'], ['dh', 'Por (h)'], ['an', 'Anúria (h)']], x => {
      let e = 0; const why = [];
      if (x.cra && x.crb) { const r = x.cra / x.crb; if (r >= 3 || x.cra >= 4) { e = 3; why.push(`Cr ${fmtN(r, 1)}x basal${x.cra >= 4 ? ' ou ≥ 4' : ''}`); } else if (r >= 2) { e = Math.max(e, 2); why.push(`Cr ${fmtN(r, 1)}x basal`); } else if (r >= 1.5) { e = Math.max(e, 1); why.push(`Cr ${fmtN(r, 1)}x basal`); } }
      if (x.cra && x.crm && x.cra - x.crm >= 0.3) { e = Math.max(e, 1); why.push('aumento ≥ 0,3 em 48h'); }
      if (x.dk != null && x.dh) { if (x.dk < .3 && x.dh >= 24) { e = 3; why.push('diurese < 0,3 por ≥ 24h'); } else if (x.dk < .5 && x.dh >= 12) { e = Math.max(e, 2); why.push('diurese < 0,5 por ≥ 12h'); } else if (x.dk < .5 && x.dh >= 6) { e = Math.max(e, 1); why.push('diurese < 0,5 por 6-12h'); } }
      if (x.an >= 12) { e = 3; why.push('anúria ≥ 12h'); }
      return why.length ? `<b>KDIGO ${e || 'sem critério'}</b><br><small>${why.join('; ')}</small>` : 'Dados insuficientes para classificação';
    }],
    ['diu', 'Diurese (mL/kg/h)', [['vol', 'Volume (mL)'], ['h', 'Horas'], ['peso', 'Peso (kg)']], x => x.vol != null && x.h && x.peso ? `<b>${fmtN(x.vol / x.h / x.peso, 2)}</b> mL/kg/h` : '-'],
    ['nac', 'Sódio corrigido pela glicemia', [['na', 'Na'], ['gli', 'Glicemia (mg/dL)']], x => x.na && x.gli ? `Katz (1,6): <b>${fmtN(x.na + 1.6 * (x.gli - 100) / 100, 1)}</b> · Hillier (2,4): <b>${fmtN(x.na + 2.4 * (x.gli - 100) / 100, 1)}</b> mEq/L` : '-'],
    ['dal', 'Déficit de água livre', [['na', 'Na'], ['peso', 'Peso (kg)'], ['act', 'Fração ACT']], x => x.na && x.peso ? `<b>${fmtN((x.act || (F ? .5 : .6)) * x.peso * (x.na / 140 - 1), 1)}</b> L` : '-'],
    ['ag', 'Ânion gap', [['na', 'Na'], ['cl', 'Cl'], ['hco3', 'HCO3'], ['alb', 'Albumina']], x => { if (!x.na || !x.cl || x.hco3 == null) return '-'; const ag = x.na - x.cl - x.hco3; return `AG <b>${fmtN(ag, 1)}</b>${x.alb ? ` · corrigido pela albumina: <b>${fmtN(ag + 2.5 * (4 - x.alb), 1)}</b>` : ''}`; }],
    ['fe', 'FENa e FEUr', [['nau', 'Na urinário'], ['nap', 'Na plasmático'], ['uru', 'Ureia urinária'], ['urp', 'Ureia plasmática'], ['cru', 'Cr urinária'], ['crp', 'Cr plasmática']], x => {
      const o = []; if (x.nau && x.nap && x.cru && x.crp) { const f = x.nau * x.crp / (x.nap * x.cru) * 100; o.push(`FENa <b>${fmtN(f, 2)}%</b> ${f < 1 ? '(sugere pré-renal)' : f > 2 ? '(sugere NTA)' : ''}`); }
      if (x.uru && x.urp && x.cru && x.crp) { const f = x.uru * x.crp / (x.urp * x.cru) * 100; o.push(`FEUr <b>${fmtN(f, 1)}%</b> ${f < 35 ? '(sugere pré-renal)' : f > 50 ? '(sugere NTA)' : ''}`); }
      return o.join(' · ') || '-';
    }],
    ['dva', 'Conversão de DVA', [['mg', 'mg (ou UI) na solução'], ['vol', 'Volume (mL)'], ['mlh', 'mL/h'], ['peso', 'Peso (kg)']], x => x.mg && x.vol && x.mlh && x.peso ? `<b>${fmtN(x.mg * 1000 / x.vol * x.mlh / 60 / x.peso, 3)}</b> mcg/kg/min` : '-'],
  ];
  v.innerHTML = `<div class="pg"><div class="pg-h"><h1 class="ttl">${I.calc} Calculadoras</h1></div><div class="muted small">Ferramentas de apoio. Não geram prescrições nem condutas.</div>
    <div class="chips">${chips('sx', [['M', 'Masculino'], ['F', 'Feminino']], st.calcSexo)}</div>
    <div class="calcs">${caixas.map(cx => `<section class="card calc" data-c="${cx[0]}"><h3>${esc(cx[1])}</h3><div class="gcalc">${cx[2].map(f => `<div class="f"><label>${esc(f[1])}</label><input inputmode="decimal" data-f="${f[0]}" ${f[0] === 'act' ? `placeholder="${F ? '0,5' : '0,6'}"` : ''}></div>`).join('')}</div><div class="res">-</div>${cx[4] ? `<div class="aviso">${esc(cx[4])}</div>` : ''}</section>`).join('')}</div></div>`;
  ligaChips(v, (k, val) => { st.calcSexo = val || 'M'; render(); });
  $$('.calc', v).forEach(el => {
    const cx = caixas.find(x => x[0] === el.dataset.c);
    el.addEventListener('input', () => { const x = {}; $$('input', el).forEach(i => x[i.dataset.f] = num(i.value)); $('.res', el).innerHTML = cx[3](x); });
  });
}

start();
