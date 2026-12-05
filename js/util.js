// Utilidades, regras clínicas e geradores de texto (evolução, prescrição, passagem, documento).
// Todos os textos para colar no prontuário usam só hífen simples (-): travessão vira "?" em alguns sistemas.
import { EXAMES, exameByKey, LINHA_EVOL } from './catalog.js';

export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const hojeISO = (n = 0) => { const d = new Date(); d.setDate(d.getDate() + n); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 10); };
export const somaDias = (iso, n) => { const d = new Date(iso + 'T12:00:00'); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };
export const fmtD = iso => { if (!iso) return '-'; const [y, m, d] = String(iso).slice(0, 10).split('-'); return d ? `${d}/${m}/${y}` : iso; };
export const fmtDm = iso => { if (!iso) return '-'; const [, m, d] = String(iso).slice(0, 10).split('-'); return `${d}/${m}`; };
export const diasEntre = (a, b) => Math.round((new Date(b + 'T12:00:00') - new Date(a + 'T12:00:00')) / 864e5);
export const agoraTxt = () => new Date().toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
export const num = v => {
  if (v === '' || v == null) return null;
  if (typeof v === 'number') return v;
  let s = String(v).trim();
  if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(s)) s = s.replace(/\./g, '');
  const n = parseFloat(s.replace(',', '.'));
  return isNaN(n) ? null : n;
};
export const fmtN = (v, dec = 2) => v == null || v === '' || isNaN(v) ? '' : Number(v).toLocaleString('pt-BR', { maximumFractionDigits: dec });
export const up = s => String(s ?? '').toUpperCase();
export const semAcento = s => (s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const PART = ['de', 'da', 'do', 'das', 'dos', 'e'];
export const iniciais = n => (n || '').split(/\s+/).filter(w => w && !PART.includes(w.toLowerCase())).map(w => w[0]).join('').toUpperCase();
export const primeiroNome = n => (n || '').split(/\s+/)[0] || '';
export const nomeBonito = n => (n || '').toLowerCase().split(/\s+/).map(w => PART.includes(w) ? w : w.charAt(0).toUpperCase() + w.slice(1)).join(' ');

// ---------------- Exames ----------------
export const datasExames = p => Object.keys(p.exames || {}).sort();
export function ultimo(p, k, ate) {
  const ds = datasExames(p).filter(d => !ate || d <= ate);
  for (let i = ds.length - 1; i >= 0; i--) { const v = p.exames[ds[i]][k]; if (v != null && v !== '') return { v: Number(v), d: ds[i] }; }
  return null;
}
export function primeiro(p, k) {
  for (const d of datasExames(p)) { const v = p.exames[d][k]; if (v != null && v !== '') return { v: Number(v), d }; }
  return null;
}
export function statusEx(k, v) {
  const e = exameByKey[k]; if (!e || v == null || isNaN(v)) return '';
  if (k === 'k' && (v >= 6 || v < 3)) return 'bad';
  if (e.min != null && v < e.min) return v < e.min * 0.85 ? 'bad' : 'warn';
  if (e.max != null && v > e.max) return v > e.max * 1.5 ? 'bad' : 'warn';
  return 'ok';
}
export function serie(p, k) { return datasExames(p).filter(d => p.exames[d][k] != null && p.exames[d][k] !== '').map(d => ({ d, v: Number(p.exames[d][k]) })); }
export function tendencia(p, k) {
  const s = serie(p, k); if (s.length < 2) return '';
  const a = s[s.length - 2].v, b = s[s.length - 1].v; if (a === b) return '=';
  return b > a ? '↑' : '↓';
}

// ---------------- Diálise e categoria ----------------
export const sessoesFeitas = p => (p.sessoes || []).filter(s => s.status === 'realizada').sort((a, b) => a.data.localeCompare(b.data));
export const prescAtivas = p => (p.prescricoes || []).filter(x => x.status !== 'cancelada').sort((a, b) => b.data.localeCompare(a.data));
export const acessoAtivo = p => (p.acessos || []).filter(a => a.ativo).sort((a, b) => (b.data || '').localeCompare(a.data || ''))[0];
export function categoriaAuto(p) {
  if (p.catManual) return p.categoria || 'sem';
  const hoje = hojeISO();
  const datas = [...(p.prescricoes || []).filter(x => x.status !== 'cancelada').map(x => x.data), ...sessoesFeitas(p).map(s => s.data)].sort();
  const ult = datas[datas.length - 1];
  if (ult && diasEntre(ult, hoje) <= 7) return 'dialise';
  const cr = ultimo(p, 'cr');
  if (cr && cr.v > 4) return 'candidato';
  return 'sem';
}
export const CAT_TXT = { dialise: 'Em diálise', candidato: 'Candidato à diálise', sem: 'Sem diálise' };

// ---------------- Prescrição ----------------
export function textoPrescricao(x) {
  const L = [`PROGRAMO ${up(x.mod)} CONFORME ABAIXO`];
  L.push(`- MODALIDADE: ${up(x.mod)} | DURAÇÃO: ${x.dur || '-'} HORAS | HEPARINIZAÇÃO: ${up(x.hep || '-')} | ULTRAFILTRAÇÃO EFETIVA: ${x.uf ?? 0} ML`);
  if (x.mod !== 'UF isolada') L.push(`- SÓDIO (NA): ${x.na ?? '-'} MEQ/L | POTÁSSIO (K): ${x.k ?? '-'} MEQ/L | CÁLCIO: ${x.ca ?? '-'} MEQ/L | BICARBONATO: ${x.bic ?? '-'}`);
  L.push(`- FLUXO DE SANGUE: ${x.qb ?? '-'} ML/MIN${x.qd ? ` | FLUXO DE DIALISATO: ${x.qd} ML/${/CVV/.test(x.mod) ? 'H' : 'MIN'}` : ''} | TEMPERATURA: ${x.temp || '36,5'}ºC`);
  if (x.obs) L.push(`- ${up(x.obs)}`);
  L.push('- ZERAR PERDAS SE HIPOTENSÃO.');
  return L.join('\n');
}
export const resumoPresc = x => `${x.mod} | ${x.dur} | UF ${x.uf ?? 0} mL`;

// ---------------- Linha diária (exames + clínica) ----------------
function txtDiurese(a) {
  if (!a) return '';
  const t = a.diurese || [];
  if (t.includes('Anúria')) return 'ANÚRIA';
  if (a.vol != null && a.vol !== '') return `D ${a.vol}${t.includes('SVD') ? ' (SVD)' : ''}`;
  return t.length ? up(t.join(' / ')) : '';
}
export function linhaDia(p, d, comClinica = true) {
  const e = p.exames?.[d] || {}, a = p.aval?.[d];
  const out = [];
  for (const k of LINHA_EVOL) if (e[k] != null && e[k] !== '') out.push(`${exameByKey[k].s} ${fmtN(e[k])}`);
  for (const ex of EXAMES) if (!LINHA_EVOL.includes(ex.k) && e[ex.k] != null && e[ex.k] !== '') out.push(`${ex.s} ${fmtN(e[ex.k])}`);
  if (comClinica && a) {
    if (a.pas && a.pad) out.push(`PA ${a.pas}x${a.pad} mmHg`);
    if (a.resp) out.push(up(a.resp));
    if (a.dva) out.push(a.dva === 'Em uso de DVA' ? `DVA${a.dvaDose ? ' ' + up(a.dvaDose) : ''}` : a.dva === 'Sem DVA' ? 'SEM DVA' : '');
    const di = txtDiurese(a); if (di) out.push(di);
    if (a.uf != null && a.uf !== '') out.push(`UF ${a.uf}`);
    if (a.bh != null && a.bh !== '') out.push(`BH ${a.bh > 0 ? '+' : ''}${a.bh}`);
    if (a.edema) out.push(a.edema === 'Sem edema' ? 'SEM EDEMA' : a.edema === 'Não avaliado' ? '' : `EDEMA ${a.edema}`);
  }
  return out.filter(Boolean).join(' / ');
}

// ---------------- Evolução ----------------
export function gerarEvolucao(p, data, assinatura) {
  const L = ['##### NEFROLOGIA #####', ''];
  L.push('# IDENTIFICAÇÃO:', `${up(p.nome)}${p.idade ? `, ${p.idade} ANOS` : ''}.`, `${up(p.setor || '')}${p.leito ? ` - LEITO ${p.leito}` : ''}.`, '');
  L.push('# DADOS NEFROLÓGICOS:');
  if (p.crBasal) L.push(`- CR BASAL: ${fmtN(p.crBasal)}${p.crBasalData ? ` (${fmtD(p.crBasalData)})` : ''}.`);
  if (p.inicioDC) L.push(`- DRC DIALÍTICA DESDE ${fmtD(p.inicioDC)}.`);
  const ss = sessoesFeitas(p).filter(s => s.data <= data);
  if (ss.length) {
    L.push(`- PRIMEIRA DIÁLISE DA INTERNAÇÃO: ${fmtD(ss[0].data)}.`);
    const u = ss[ss.length - 1]; L.push(`- ÚLTIMA DIÁLISE REALIZADA: ${fmtD(u.data)} (${up(u.mod)}${u.uf != null ? `, UF ${u.uf} ML` : ''}).`);
  } else L.push('- SEM DIÁLISE NESTA INTERNAÇÃO.');
  const ac = acessoAtivo(p); if (ac) L.push(`- ACESSO: ${up(ac.tipo)}${ac.sitio ? ` EM ${up(ac.sitio)}` : ''} (${fmtD(ac.data)}).`);
  L.push('');
  L.push('# EXAMES E DADOS CLÍNICOS:');
  const cr0 = primeiro(p, 'cr'); if (cr0) L.push(`CR DA ADMISSÃO: ${fmtN(cr0.v)} (${fmtD(cr0.d)}).`);
  const ds = [...new Set([...datasExames(p), ...Object.keys(p.aval || {})])].filter(d => d <= data).sort().slice(-7);
  for (const d of ds) { const t = linhaDia(p, d); if (t) L.push(`${fmtDm(d)}: ${t}.`); }
  L.push('');
  L.push('# EVOLUÇÃO:');
  if (p.resumo) L.push(up(p.resumo));
  for (const d of Object.keys(p.aval || {}).filter(d => d <= data).sort().slice(-4)) {
    const a = p.aval[d], fr = [];
    const q = (a.queixas || []).filter(x => x !== 'Sem queixas');
    if ((a.queixas || []).includes('Sem queixas')) fr.push('SEM QUEIXAS');
    if (q.length) fr.push(`REFERE ${up(q.join(', '))}`);
    if (a.uremicos) fr.push(`SINTOMAS URÊMICOS ${up(a.uremicos)}`);
    if (a.evol?.length) fr.push(up(a.evol.join('. ')));
    if (a.frases?.length) fr.push(up(a.frases.join('. ')));
    if (a.impressao) fr.push(up(a.impressao));
    if (a.interc) fr.push(up(a.interc));
    if (fr.length) L.push(`${fmtDm(d)}: ${fr.join('. ').replace(/\.\./g, '.')}.`);
  }
  L.push('');
  L.push('# CONDUTA:');
  const a = p.aval?.[data];
  const cond = [...(a?.cond || []), ...String(a?.condExtra || '').split('\n').map(s => s.trim()).filter(Boolean)];
  if (cond.length) for (const c of cond) L.push(`- ${up(c).replace(/\.$/, '')}.`);
  else L.push('- SEM ALTERAÇÕES.');
  const pr = (p.prescricoes || []).find(x => x.data === data && x.status !== 'cancelada');
  if (pr && cond.some(c => /PROGRAMO|PRESCRI/i.test(c))) L.push('', textoPrescricao(pr));
  L.push('', `NEFROLOGIA - ${up(assinatura || '')}`.trim());
  return L.join('\n').replace(/[–—]/g, '-');
}

// ---------------- Passagem de plantão ----------------
export function nomeModo(n, modo) { return modo === 'iniciais' ? iniciais(n) : modo === 'primeiro' ? up(primeiroNome(n)) : up(n); }
export function gerarPassagem(pacs, { data, tipo, nome, hospital }) {
  const L = [`*NEFROLOGIA - ${up(hospital)}${tipo === 'dialitica' ? ' - DIÁLISE' : ''}*`, `*${fmtD(data)}*`, ''];
  const lista = tipo === 'dialitica' ? pacs.filter(p => categoriaAuto(p) === 'dialise') : pacs;
  let setor = null;
  for (const p of lista) {
    if (p.setor !== setor) { setor = p.setor; L.push(`*${up(setor || 'SEM SETOR')}*`, ''); }
    L.push(`*LEITO ${p.leito || '-'} - ${nomeModo(p.nome, nome)}*`);
    if (tipo === 'completa') { L.push(gerarEvolucao(p, data, '').split('\n').slice(2, -2).join('\n')); L.push(''); continue; }
    if (tipo === 'dialitica') {
      const ac = acessoAtivo(p), ss = sessoesFeitas(p), pr = (p.prescricoes || []).find(x => x.data === data && x.status !== 'cancelada');
      L.push(`- ACESSO: ${ac ? up(ac.tipo + (ac.sitio ? ' ' + ac.sitio : '')) : 'NÃO REGISTRADO'}.`);
      L.push(`- ÚLTIMA DIÁLISE: ${ss.length ? fmtDm(ss[ss.length - 1].data) : 'NENHUMA'}.`);
      if (pr) L.push(`- HOJE: ${up(resumoPresc(pr))}.`);
      L.push(''); continue;
    }
    const d = datasExames(p).filter(x => x <= data).pop();
    if (p.diagAtuais) L.push(up(p.diagAtuais.split('\n')[0]));
    if (d) L.push(linhaDia(p, d));
    const ss = sessoesFeitas(p); if (ss.length) L.push(`ÚLTIMA HD: ${fmtD(ss[ss.length - 1].data)}`);
    L.push('');
  }
  if (!lista.length) L.push('SEM PACIENTES.');
  return L.join('\n').replace(/[–—]/g, '-');
}

// ---------------- Documento de transferência / alta ----------------
export function gerarDocumento(p, { situacao, pendencias, medico, crm, rqe, cidade = 'CUIABÁ-MT' }) {
  const NR = 'NÃO REGISTRADO - CONFERIR NO PRONTUÁRIO';
  const ss = sessoesFeitas(p), ac = acessoAtivo(p), d = datasExames(p).pop();
  const L = ['RELATÓRIO NEFROLÓGICO DE TRANSFERÊNCIA / ALTA', ''];
  L.push('## 1. IDENTIFICAÇÃO', `NOME: ${up(p.nome)}`, `SEXO: ${p.sexo === 'F' ? 'FEMININO' : 'MASCULINO'}`, `IDADE: ${p.idade ? p.idade + ' ANOS' : NR}`,
    `DATA DA INTERNAÇÃO: ${p.admissao ? fmtD(p.admissao) : NR}`, 'DIAGNÓSTICOS ATUAIS:', ...(p.diagAtuais ? p.diagAtuais.split('\n').map(x => '- ' + up(x)) : ['- ' + NR]), '');
  L.push('## 2. RESUMO CLÍNICO DA INTERNAÇÃO', up(p.resumo || NR), '');
  L.push('## 3. TERAPIA RENAL SUBSTITUTIVA', ss.length ? `${ss.length} SESSÃO(ÕES). PRIMEIRA EM ${fmtD(ss[0].data)}, ÚLTIMA EM ${fmtD(ss[ss.length - 1].data)} (${up(ss[ss.length - 1].mod)}).` : 'SEM DIÁLISE NESTA INTERNAÇÃO.', '');
  L.push('## 4. ACESSO VASCULAR', ac ? `${up(ac.tipo)}${ac.sitio ? ' EM ' + up(ac.sitio) : ''}, DESDE ${fmtD(ac.data)}.` : NR, '');
  L.push('## 5. SOROLOGIAS', ...(Object.keys(p.sorologias || {}).length ? Object.entries(p.sorologias).map(([k, v]) => `${k}: ${up(v.res)} (${fmtD(v.data)})`) : [NR]), '');
  L.push('## 6. FUNÇÃO RENAL', `CR BASAL: ${p.crBasal ? fmtN(p.crBasal) : NR}`, `CR DA ADMISSÃO: ${primeiro(p, 'cr') ? fmtN(primeiro(p, 'cr').v) : NR}`, `CR ATUAL: ${ultimo(p, 'cr') ? fmtN(ultimo(p, 'cr').v) : NR}`, '');
  L.push('## 7. EXAMES ATUAIS', d ? `${fmtD(d)}: ${linhaDia(p, d, false)}` : NR, '');
  L.push('## 8. MEDICAÇÕES EM USO', up(p.meds || NR), '');
  L.push('## 9. SITUAÇÃO CLÍNICA ATUAL', up(situacao || NR), '');
  L.push('## 10. PENDÊNCIAS', ...(pendencias ? pendencias.split('\n').filter(Boolean).map(x => '- ' + up(x)) : ['- NENHUMA REGISTRADA']), '');
  L.push(`${cidade}, ${fmtD(hojeISO())}.`, '', `MÉDICO RESPONSÁVEL: ${up(medico || '')}`, `CRM: ${crm ? up(crm) : '____________________'}`, ...(rqe ? [`RQE: ${up(rqe)}`] : []));
  return L.join('\n').replace(/[–—]/g, '-');
}

// ---------------- Leitura de laudo colado ----------------
// Procura "Nome do exame ... valor" linha a linha. Devolve { k: valor }.
export function lerTextoLaudo(texto) {
  const out = {}, linhas = String(texto || '').split(/\n|;/);
  const sins = EXAMES.flatMap(e => e.sin.map(s => ({ k: e.k, s: semAcento(s) }))).sort((a, b) => b.s.length - a.s.length);
  for (const bruta of linhas) {
    let l = semAcento(bruta).replace(/\s+/g, ' ').trim(); if (!l) continue;
    // formato compacto: "UR 98 / CR 2,4 / K 5,1"
    for (const parte of l.split(/\s\/\s|\|/)) {
      const t = parte.trim();
      for (const { k, s } of sins) {
        const re = new RegExp(`(^|[^a-z])${s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}[^0-9a-z]{0,25}?(\\d{1,3}(?:\\.\\d{3})+(?:,\\d+)?|\\d+(?:[.,]\\d+)?)`);
        const m = t.match(re);
        if (m && out[k] == null) { const v = num(m[2]); if (v != null) { out[k] = v; break; } }
      }
    }
  }
  if (out.plaq > 2000) out.plaq = Math.round(out.plaq / 1000);
  return out;
}
export function acharNomeNoTexto(texto, pacientes) {
  const t = semAcento(texto);
  let melhor = null, nota = 0;
  for (const p of pacientes) {
    const partes = semAcento(p.nome).split(/\s+/).filter(w => w.length > 2);
    const n = partes.filter(w => t.includes(w)).length / (partes.length || 1);
    if (n > nota) { nota = n; melhor = p; }
  }
  return nota >= 0.6 ? melhor : null;
}
