(() => {
  const dia = n => { const d = new Date(); d.setDate(d.getDate() + n); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 10); };
  const R = (a, b, dec = 1) => +(a + Math.random() * (b - a)).toFixed(dec);
  const NOMES = ['ANA','BENEDITO','CARLOS','DIRCE','EDUARDO','FRANCISCO','GERALDA','HELIO','IRACEMA','JOAO','JOSE','LUZIA','MANOEL','MARIA','NELSON'];
  const SOB = ['SILVA','SOUZA','LIMA','COSTA','ROCHA','ALVES','PEREIRA','GOMES'];
  const SET = ['UTI 1','UTI 2','UTI 3','UCO','Sala vermelha','Enfermaria','Pronto-socorro'];
  const H = ['hmsb','chjc','hmc'];
  const base = { status: 'acomp', categoria: 'sem', catManual: false, sexo: 'M', exames: {}, aval: {}, prescricoes: [], sessoes: [], acessos: [], evolucoes: [], sorologias: {}, hist: [], criadoEm: new Date().toISOString() };
  const P = {};
  for (let i = 0; i < 150; i++) {
    const id = 'p' + i; const ex = {}; const av = {};
    for (let k = 0; k < 10; k++) ex[dia(-k * 2)] = { ur: R(40, 220, 0), cr: R(0.8, 9), na: R(125, 150, 0), k: R(3, 7.2), cai: R(0.9, 1.3, 2), p: R(2.5, 8), mg: R(1.5, 3), bic: R(12, 28, 0), hb: R(7, 13), leuc: R(3000, 25000, 0), pcr: R(1, 300, 0) };
    for (let k = 0; k < 6; k++) av[dia(-k)] = { pas: R(90, 170, 0), pad: R(50, 100, 0), fc: R(60, 120, 0), edema: ['Sem edema','1+','2+','3+'][k % 4], resp: ['AA','CN','VM'][k % 3], dva: ['Sem DVA','Em uso de DVA'][k % 2], diurese: [['Diurese espontânea'], ['SVD'], ['Oligúria'], ['Anúria']][k % 4], vol: R(0, 2500, 0), per: 24, bh: R(-1500, 2500, 0), queixas: ['Sem queixas'], evol: ['Mantém oligúria'], impressao: 'Estável', cond: ['Ajustar medicações conforme função renal.'], salvo: true, autor: 'Dr. Teste' };
    const cat = ['dialise','candidato','sem'][i % 3];
    const pres = cat === 'dialise' ? Array.from({ length: 6 }, (_, k) => ({ id: 'pr' + k, data: dia(-k * 2), mod: 'HD', dur: '04:00', hep: 'Sem heparina', uf: 2000, na: 138, k: 2, ca: 3, bic: '-4', qb: 300, qd: 500, temp: '36,5', status: 'confirmada', por: 'Dr. Teste', em: dia(-k * 2) + 'T07:00' })) : [];
    const ses = cat === 'dialise' ? Array.from({ length: 5 }, (_, k) => ({ id: 's' + k, data: dia(-k * 2 - 1), pres: 'pr' + k, mod: 'HD', status: 'realizada', uf: 1800, min: 240, interc: ['Sem intercorrências'] })) : [];
    P[id] = { ...base, id, nome: `${NOMES[i % 15]} ${SOB[i % 8]} ${SOB[(i * 3) % 8]} ${i}`, idade: 20 + (i % 70), sexo: i % 2 ? 'F' : 'M', hosp: H[i % 3], setor: SET[i % 7], leito: String(1 + (i % 30)), prontuario: String(500000 + i), admissao: dia(-15 - (i % 10)), aval1: dia(-12), crBasal: R(0.7, 2), categoria: cat, pesoSeco: R(50, 90), diagAtuais: 'LRA KDIGO 3\nSepse', diagPrevios: 'HAS\nDM2', exames: ex, aval: av, prescricoes: pres, sessoes: ses, acessos: cat === 'dialise' ? [{ id: 'a1', data: dia(-10), tipo: 'Cateter duplo lúmen (temporário)', sitio: 'Jugular interna D', ativo: true }] : [], evolucoes: Array.from({ length: 8 }, (_, k) => ({ id: 'ev' + k, data: dia(-k), texto: '##### NEFROLOGIA #####\n' + 'TEXTO DE EVOLUÇÃO '.repeat(40), autor: 'Dr. Teste', em: dia(-k) + 'T10:00' })), imagens: i % 5 ? [] : [{ id: 'im1', data: dia(-3), tipo: 'USG de rins e vias urinárias', laudo: 'Rins tópicos.', conclusao: 'Sem obstrução.' }] };
  }
  // adversos
  P.z1 = { ...base, id: 'z1', nome: '<img src=x onerror="window.__xss=1">"\'<b>X</b>', setor: '<svg onload=window.__xss=2>', leito: '"><script>window.__xss=3</script>', hosp: 'hmsb', diagAtuais: '</textarea><img src=x onerror=window.__xss=4>', diagPrevios: '<script>window.__xss=5</script>', historiaAdm: '<b onmouseover=window.__xss=6>x</b>', exames: { [dia(0)]: { k: '<b>', na: 'abc', cr: null } }, aval: { [dia(0)]: { impressao: '<img src=x onerror=window.__xss=7>', lab: '<script>window.__xss=8</script>', cond: ['<img src=x onerror=window.__xss=9>'] } }, imagens: [{ id: 'x', tipo: '<img src=x onerror=window.__xss=10>', laudo: '<script>x</script>', conclusao: '<b>' }] };
  P.z2 = { id: 'z2', nome: 'SÓ NOME HOSPITALAR', hosp: 'hmsb' };
  P.z3 = { ...base, id: 'z3', nome: 'B'.repeat(220), hosp: 'hmsb', setor: 'S'.repeat(120), idade: -3, exames: { 'lixo': { k: 5 }, '': { na: 140 }, [dia(400)]: { cr: 2 } }, aval: { 'x': {} }, prescricoes: [{}], sessoes: [{}], acessos: [{}], evolucoes: [{}], imagens: [{}] };
  P.z4 = { ...base, id: 'z4', nome: 'VALORES EXTREMOS', hosp: 'hmsb', exames: { [dia(0)]: { k: -1, na: 1e9, cr: 0, hb: Infinity, pcr: 'NaN' } }, aval: { [dia(0)]: { pas: 'abc', pad: -5, vol: 1e7, per: 0, bh: 'x', diurese: 'Oligúria', queixas: 'texto', evol: null, cond: 'texto' } } };
  const cache = { pacientes: P, config: { hospitais: [{ id: 'hmsb', sigla: 'HMSB', nome: 'Hospital Municipal São Benedito' }, { id: 'chjc', sigla: 'CHJC', nome: 'Complexo Hospitalar Jardim Cuiabá' }, { id: 'hmc', sigla: 'HMC', nome: 'Hospital Municipal de Cuiabá' }], escalas: {} } };
  const t = JSON.stringify(cache); localStorage.setItem('nefrohosp_teste', t);
  localStorage.setItem('nefrohosp_termo_demonstracao@local', '2026-12');
  return t.length;
})()
