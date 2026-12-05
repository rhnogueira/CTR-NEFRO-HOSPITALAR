// Pacientes FICTÍCIOS para o modo demonstração. Nenhum dado real.
const dia = n => { const d = new Date(); d.setDate(d.getDate() + n); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 10); };
const ex = (n, v) => [dia(n), v];

function pac(o) {
  return {
    hosp: 'hmsb', status: 'acomp', categoria: 'sem', catManual: false, sexo: 'M', exames: {}, aval: {}, prescricoes: [], sessoes: [],
    acessos: [], evolucoes: [], sorologias: {}, hist: [], criadoEm: new Date().toISOString(), ...o,
    exames: Object.fromEntries(o.exames || []),
  };
}

export function demoData() {
  const P = [
    pac({
      id: 'demo1', nome: 'ANTONIO CARLOS PEREIRA', idade: 61, sexo: 'M', setor: 'UTI 3', leito: '4', prontuario: '100231',
      admissao: dia(-9), aval1: dia(-8), crBasal: 1.1, categoria: 'dialise', pesoSeco: 72,
      resumo: '- IRA KDIGO 3 POR NTA SÉPTICA (FOCO PULMONAR)\n- HAS, DM2\n- EM HD DESDE ' + dia(-6).split('-').reverse().join('/'),
      hda: 'PACIENTE ADMITIDO COM PNEUMONIA COMUNITÁRIA GRAVE, EVOLUINDO COM CHOQUE SÉPTICO E OLIGÚRIA EM 24H.',
      meds: 'MEROPENEM 1G 12/12H (AJUSTADO)\nNORADRENALINA EM DESMAME', alergias: 'NEGA',
      diagAtuais: 'Choque séptico foco pulmonar\nIRA KDIGO 3', diagPrevios: 'HAS\nDM2',
      exames: [ex(-9, { ur: 98, cr: 2.4, na: 139, k: 5.2, hb: 11.2, leuc: 18400, pcr: 24 }), ex(-7, { ur: 162, cr: 4.8, na: 136, k: 6.1, bic: 16, hb: 10.4 }),
        ex(-5, { ur: 121, cr: 3.9, na: 137, k: 4.8, cai: 1.08, bic: 20, hb: 9.9 }), ex(-3, { ur: 139, cr: 4.4, na: 138, k: 5.0, cai: 1.12, p: 5.8, hb: 9.6 }),
        ex(-1, { ur: 104, cr: 3.6, na: 137, k: 4.6, cai: 1.15, p: 5.1, mg: 2.0, hb: 9.4, leuc: 11200, pcr: 9.1 }), ex(0, { ur: 131, cr: 4.2, na: 136, k: 5.3, cai: 1.13, hb: 9.2 })],
      aval: {
        [dia(-1)]: { pas: 128, pad: 70, fc: 88, edema: '2+', resp: 'CN', dva: 'Em uso de DVA', diurese: ['Oligúria'], vol: 300, per: 24, bh: 1200, uf: 2000, queixas: ['Sem queixas'], evol: ['Mantém oligúria', 'Mantém escórias nitrogenadas elevadas'], cond: ['Programo HD conforme prescrição abaixo.'], autor: 'Dr. Exemplo (nefrologista)' },
      },
      prescricoes: [
        { id: 'pr1', data: dia(-6), mod: 'HD', dur: '04:00', hep: 'Sem heparina', uf: 1500, na: 138, k: 2, ca: 3, bic: '-4', qb: 250, qd: 500, temp: '36,5', status: 'confirmada', por: 'Dr. Exemplo', em: dia(-6) + 'T07:40' },
        { id: 'pr2', data: dia(-3), mod: 'HD', dur: '04:00', hep: 'Sem heparina', uf: 2000, na: 138, k: 2, ca: 3, bic: '-4', qb: 300, qd: 500, temp: '36,5', status: 'confirmada', por: 'Dr. Exemplo', em: dia(-3) + 'T07:52' },
        { id: 'pr3', data: dia(-1), mod: 'HD', dur: '04:00', hep: 'Sem heparina', uf: 2000, na: 138, k: 2, ca: 3, bic: '-4', qb: 300, qd: 500, temp: '36,5', status: 'confirmada', por: 'Dr. Exemplo', em: dia(-1) + 'T07:31' },
        { id: 'pr4', data: dia(0), mod: 'HD', dur: '04:00', hep: 'Sem heparina', uf: 2500, na: 138, k: 2, ca: 3, bic: '-4', qb: 300, qd: 500, temp: '36,5', status: 'confirmada', por: 'Dr. Exemplo', em: dia(0) + 'T07:20' },
      ],
      sessoes: [
        { id: 's1', data: dia(-6), pres: 'pr1', mod: 'HD', status: 'realizada', uf: 1500, min: 240, interc: ['Sem intercorrências'], por: 'Enf. Exemplo' },
        { id: 's2', data: dia(-3), pres: 'pr2', mod: 'HD', status: 'realizada', uf: 1800, min: 240, interc: ['Hipotensão'], por: 'Enf. Exemplo' },
        { id: 's3', data: dia(-1), pres: 'pr3', mod: 'HD', status: 'realizada', uf: 2000, min: 240, interc: ['Sem intercorrências'], por: 'Enf. Exemplo' },
      ],
      acessos: [{ id: 'a1', data: dia(-6), tipo: 'Cateter duplo lúmen (temporário)', sitio: 'Jugular interna D', guiado: true, obs: 'Passado à beira-leito, sem intercorrências.', ativo: true }],
      sorologias: { 'HBsAg': { res: 'Não reagente', data: dia(-8) }, 'Anti-HCV': { res: 'Não reagente', data: dia(-8) }, 'HIV 1/2': { res: 'Não reagente', data: dia(-8) } },
    }),
    pac({
      id: 'demo2', nome: 'MARIA DE FATIMA SOUZA', idade: 74, sexo: 'F', setor: 'UTI 3', leito: '7', admissao: dia(-4), aval1: dia(-3), crBasal: 1.4, categoria: 'candidato',
      resumo: '- IRA SOBRE DRC (CR BASAL 1,4) POR DESIDRATAÇÃO E USO DE AINE\n- ICC FE REDUZIDA', diagAtuais: 'IRA sobre DRC\nICC',
      exames: [ex(-4, { ur: 188, cr: 4.6, na: 131, k: 5.9, bic: 15, hb: 10.1 }), ex(-2, { ur: 176, cr: 4.3, na: 133, k: 5.4, bic: 18 }), ex(0, { ur: 168, cr: 4.4, na: 134, k: 5.2, bic: 19, hb: 9.8 })],
      aval: { [dia(-1)]: { pas: 104, pad: 60, fc: 96, edema: 'Sem edema', resp: 'AA', dva: 'Sem DVA', diurese: ['SVD'], vol: 900, per: 24, bh: -200, queixas: ['Inapetência'], evol: ['Melhora da função renal', 'Diurese preservada', 'Sem urgência dialítica no momento'], cond: ['Hidratação venosa com cautela.', 'Ajustar medicações conforme função renal.'] } },
    }),
    pac({
      id: 'demo3', nome: 'JOSE ROBERTO LIMA', idade: 58, sexo: 'M', setor: 'UCO', leito: '2', admissao: dia(-12), aval1: dia(-11), categoria: 'dialise', inicioDC: '2019-03-10', pesoSeco: 68,
      resumo: '- DRC DIALÍTICO (HD SEG/QUA/SEX NA CTR)\n- IAM SEM SUPRA, ATC COM STENT\n- DM2', diagAtuais: 'IAMSSST\nDRC dialítica',
      exames: [ex(-5, { ur: 140, cr: 8.9, na: 136, k: 5.6, p: 6.4, hb: 8.9, tropo: 0.9 }), ex(-2, { ur: 92, cr: 6.2, na: 137, k: 4.4, p: 5.0, hb: 9.1 }), ex(0, { ur: 118, cr: 7.5, na: 135, k: 5.2, p: 5.6, hb: 9.0 })],
      prescricoes: [{ id: 'pr5', data: dia(0), mod: 'HD', dur: '04:00', hep: 'Heparina dose baixa', uf: 2500, na: 138, k: 2, ca: 3, bic: '-4', qb: 350, qd: 500, temp: '36,5', status: 'confirmada', por: 'Dr. Exemplo', em: dia(0) + 'T07:10' }],
      sessoes: [{ id: 's4', data: dia(-2), mod: 'HD', status: 'realizada', uf: 2200, min: 240, interc: ['Sem intercorrências'] }],
      acessos: [{ id: 'a2', data: '2019-02-01', tipo: 'FAV', sitio: 'MSE', obs: 'FAV radiocefálica com frêmito presente.', ativo: true }],
    }),
    pac({
      id: 'demo4', nome: 'ANA PAULA RODRIGUES', idade: 39, sexo: 'F', setor: 'Enfermaria', leito: '12', admissao: dia(-2), aval1: dia(0), categoria: 'sem', novoParecer: dia(0),
      resumo: '- RABDOMIÓLISE APÓS ESFORÇO FÍSICO INTENSO\n- CPK 48.000', diagAtuais: 'Rabdomiólise',
      exames: [ex(-2, { ur: 48, cr: 1.6, na: 140, k: 4.9, cpk: 48000 }), ex(0, { ur: 52, cr: 1.9, na: 139, k: 5.0, cpk: 31000, ca: 7.9 })],
    }),
    pac({
      id: 'demo5', nome: 'BENEDITO ALVES DA COSTA', idade: 82, sexo: 'M', setor: 'Sala vermelha', leito: '3', admissao: dia(-1), aval1: dia(-1), categoria: 'candidato',
      resumo: '- HIPERCALEMIA GRAVE (K 7,1) + IRA PRÉ-RENAL\n- USO DE ESPIRONOLACTONA E ENALAPRIL', diagAtuais: 'Hipercalemia\nIRA',
      exames: [ex(-1, { ur: 210, cr: 3.9, na: 129, k: 7.1, bic: 14, hb: 11.8 }), ex(0, { ur: 214, cr: 4.6, na: 131, k: 5.8, bic: 17 })],
    }),
    pac({
      id: 'demo6', nome: 'LUCIA HELENA MARTINS', idade: 66, sexo: 'F', setor: 'UTI 1', leito: '9', admissao: dia(-15), aval1: dia(-14), categoria: 'dialise', hosp: 'chjc', pesoSeco: 61,
      resumo: '- IRA KDIGO 3 PÓS-OPERATÓRIO DE CIRURGIA CARDÍACA\n- EM CVVHD COM CITRATO', diagAtuais: 'IRA pós-operatória',
      exames: [ex(-1, { ur: 74, cr: 2.9, na: 138, k: 4.2, cai: 1.1, bic: 23 }), ex(0, { ur: 70, cr: 2.7, na: 139, k: 4.1, cai: 1.14, bic: 24 })],
      prescricoes: [{ id: 'pr6', data: dia(-1), mod: 'CVVHD', dur: '24:00', hep: 'Citrato-cálcio', uf: 0, qb: 100, qd: 2000, temp: '36,5', status: 'confirmada', por: 'Dr. Exemplo', em: dia(-1) + 'T08:00' }],
    }),
    pac({
      id: 'demo7', nome: 'FRANCISCO DAS CHAGAS NUNES', idade: 70, sexo: 'M', setor: 'Enfermaria', leito: '20', admissao: dia(-20), aval1: dia(-19), categoria: 'sem', status: 'alta_nefro', encerradoEm: dia(-3),
      resumo: '- IRA PRÉ-RENAL POR DIARREIA, RECUPERADA', exames: [ex(-19, { ur: 130, cr: 3.1, k: 3.1 }), ex(-4, { ur: 40, cr: 1.2, k: 4.0 })],
    }),
  ];
  const pacientes = Object.fromEntries(P.map(p => [p.id, p]));
  return {
    pacientes,
    config: {
      hospitais: [{ id: 'hmsb', sigla: 'HMSB', nome: 'Hospital Municipal São Benedito' }, { id: 'chjc', sigla: 'CHJC', nome: 'Complexo Hospitalar Jardim Cuiabá' }],
      escalas: { hmsb: { [dia(-1)]: 'Dr. Exemplo Silva', [dia(0)]: 'Dra. Exemplo Costa', [dia(1)]: 'Dr. Exemplo Silva' } },
    },
  };
}
