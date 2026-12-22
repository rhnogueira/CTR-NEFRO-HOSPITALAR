// Catálogo: exames, opções de avaliação e textos padrão.
// Para reconhecer um nome diferente num laudo colado, acrescente em "sin".

export const EXAMES = [
  { k: 'ur', s: 'UR', n: 'Ureia', u: 'mg/dL', max: 50, sin: ['ureia', 'ur'] },
  { k: 'cr', s: 'CR', n: 'Creatinina', u: 'mg/dL', max: 1.2, sin: ['creatinina', 'creat', 'cr'] },
  { k: 'na', s: 'NA', n: 'Sódio', u: 'mEq/L', min: 135, max: 145, sin: ['sodio', 'na'] },
  { k: 'k', s: 'K', n: 'Potássio', u: 'mEq/L', min: 3.5, max: 5.1, sin: ['potassio', 'k'] },
  { k: 'cai', s: 'CAI', n: 'Cálcio iônico', u: 'mmol/L', min: 1.12, max: 1.32, sin: ['calcio ionico', 'calcio ionizado', 'cai', 'ca ionico'] },
  { k: 'ca', s: 'CA', n: 'Cálcio total', u: 'mg/dL', min: 8.5, max: 10.5, sin: ['calcio total', 'calcio'] },
  { k: 'p', s: 'P', n: 'Fósforo', u: 'mg/dL', min: 2.5, max: 4.5, sin: ['fosforo', 'p'] },
  { k: 'cl', s: 'CL', n: 'Cloreto', u: 'mEq/L', min: 98, max: 107, sin: ['cloreto', 'cl'] },
  { k: 'mg', s: 'MG', n: 'Magnésio', u: 'mg/dL', min: 1.6, max: 2.6, sin: ['magnesio', 'mg'] },
  { k: 'ph', s: 'PH', n: 'pH', u: '', min: 7.35, max: 7.45, sin: ['ph'] },
  { k: 'pco2', s: 'PCO2', n: 'pCO2', u: 'mmHg', min: 35, max: 45, sin: ['pco2'] },
  { k: 'bic', s: 'BIC', n: 'Bicarbonato', u: 'mEq/L', min: 22, max: 26, sin: ['bicarbonato', 'hco3', 'bic'] },
  { k: 'lac', s: 'LAC', n: 'Lactato', u: 'mmol/L', max: 2, sin: ['lactato'] },
  { k: 'hb', s: 'HB', n: 'Hemoglobina', u: 'g/dL', min: 12, sin: ['hemoglobina', 'hb', 'hgb'] },
  { k: 'ht', s: 'HT', n: 'Hematócrito', u: '%', min: 36, sin: ['hematocrito', 'ht', 'hct'] },
  { k: 'leuc', s: 'LEUC', n: 'Leucócitos', u: '/mm³', min: 4000, max: 11000, sin: ['leucocitos', 'leuc', 'leucograma'] },
  { k: 'plaq', s: 'PLAQ', n: 'Plaquetas', u: 'mil/mm³', min: 150, max: 450, sin: ['plaquetas', 'plaq'] },
  { k: 'pcr', s: 'PCR', n: 'Proteína C reativa', u: 'mg/L', max: 5, sin: ['proteina c reativa', 'pcr'] },
  { k: 'tgo', s: 'TGO', n: 'TGO (AST)', u: 'U/L', max: 40, sin: ['tgo', 'ast'] },
  { k: 'tgp', s: 'TGP', n: 'TGP (ALT)', u: 'U/L', max: 41, sin: ['tgp', 'alt'] },
  { k: 'alb', s: 'ALB', n: 'Albumina', u: 'g/dL', min: 3.5, sin: ['albumina', 'alb'] },
  { k: 'inr', s: 'INR', n: 'INR', u: '', max: 1.3, sin: ['inr', 'rni'] },
  { k: 'tropo', s: 'TROPO', n: 'Troponina', u: 'ng/mL', max: 0.04, sin: ['troponina', 'tropo'] },
  { k: 'pct', s: 'PCT', n: 'Procalcitonina', u: 'ng/mL', max: 0.5, sin: ['procalcitonina', 'pct'] },
  { k: 'cpk', s: 'CPK', n: 'CPK', u: 'U/L', max: 190, sin: ['cpk', 'creatinoquinase', 'ck'] },
];
export const exameByKey = Object.fromEntries(EXAMES.map(e => [e.k, e]));
// Exames mostrados no cartão do paciente e na evolução (ordem)
export const LINHA_EVOL = ['ur', 'cr', 'na', 'k', 'cai', 'p', 'mg', 'bic', 'hb'];

export const SOROLOGIAS = ['HBsAg', 'Anti-HBs', 'Anti-HBc total', 'Anti-HBc IgM', 'Anti-HCV', 'HIV 1/2', 'VDRL'];

export const SETORES = ['UTI 1', 'UTI 2', 'UTI 3', 'UCO', 'Sala vermelha', 'Enfermaria', 'Clínica cirúrgica', 'Pronto-socorro'];

export const CATEGORIAS = [
  ['dialise', 'Em diálise'],
  ['candidato', 'Candidato à diálise'],
  ['sem', 'Sem diálise'],
];
export const STATUS = [
  ['acomp', 'Em acompanhamento'], ['obs', 'Em observação'], ['alta_nefro', 'Alta da nefrologia'],
  ['alta_hosp', 'Alta hospitalar'], ['transf', 'Transferência'], ['obito', 'Óbito'],
];
export const ATIVOS = ['acomp', 'obs'];

// ---------------- Avaliação do dia ----------------
export const EDEMA = ['Sem edema', '1+', '2+', '3+', '4+', 'Não avaliado'];
export const RESP = ['AA', 'CN', 'Máscara O2', 'MNR', 'CNAF', 'VNI', 'VM'];
export const DVA = ['Sem DVA', 'Em uso de DVA', 'Não informado'];
export const QUEIXAS = ['Sem queixas', 'Sedado', 'Náuseas', 'Vômitos', 'Inapetência', 'Dispneia', 'Prurido', 'Astenia', 'Dor', 'Sonolência', 'Confusão mental', 'Soluços'];
export const UREMICOS = ['Presentes', 'Ausentes', 'Não avaliáveis'];
export const DIURESE = ['Diurese espontânea', 'SVD', 'Não quantificada', 'Oligúria', 'Anúria'];
export const EVOLUCAO = [
  'Melhora da função renal', 'Piora da função renal', 'Mantém escórias nitrogenadas elevadas', 'Diurese preservada',
  'Mantém oligúria', 'Mantém anúria', 'Sem urgência dialítica no momento', 'Em melhora da hipervolemia',
  'Hipervolêmico', 'Aguarda novos exames', 'Clinicamente estável', 'Instabilidade hemodinâmica',
];
export const CONDUTAS = [
  'Oriento evitar drogas nefrotóxicas e contraste iodado.', 'Ajustar medicações conforme função renal.',
  'Ajustar antibióticos conforme função renal.', 'Quantificar diurese e balanço hídrico.',
  'Solicitar exames laboratoriais diariamente.', 'Manter euvolemia.', 'Otimizar diuréticos visando euvolemia.',
  'Hidratação venosa com cautela.', 'Oriento medidas para hipercalemia.', 'Dieta com restrição de potássio.',
  'Corrigir hipocalcemia.', 'Sem indicação de TRS no momento.', 'Programo HD conforme prescrição abaixo.',
  'Aguardo avaliação da urologia.', 'Avaliação da vascular para permcath.', 'Seguiremos.',
];

// ---------------- Diálise ----------------
export const MODELOS_PRESC = {
  hd: { mod: 'HD', dur: '04:00', hep: 'Sem heparina', uf: 2000, na: 138, k: 2, ca: 3, bic: '-4', qb: 300, qd: 500, temp: '36,5' },
  sledd: { mod: 'SLEDD', dur: '08:00', hep: 'Sem heparina', uf: 1500, na: 138, k: 3, ca: 3, bic: '-4', qb: 200, qd: 300, temp: '36,5' },
  uf: { mod: 'UF isolada', dur: '02:00', hep: 'Sem heparina', uf: 2000, qb: 250, temp: '36,5' },
  cvvhd: { mod: 'CVVHD', dur: '24:00', hep: 'Citrato-cálcio', uf: 0, qb: 100, qd: 2000, temp: '36,5', obs: 'Anticoagulação regional com citrato (protocolo da unidade).' },
};
export const MODALIDADES = ['HD', 'SLEDD', 'UF isolada', 'CVVHD', 'CVVHDF'];
export const HEPARINA = ['Sem heparina', 'Heparina dose baixa', 'Heparina dose plena', 'Citrato-cálcio'];
export const INTERCORR = ['Sem intercorrências', 'Hipotensão', 'Câimbras', 'Coagulação do sistema', 'Problema no acesso', 'Arritmia', 'Febre', 'Náuseas/vômitos'];

// ---------------- Acessos ----------------
export const TIPOS_ACESSO = ['Cateter duplo lúmen (temporário)', 'Cateter de longa permanência (permcath)', 'FAV', 'PTFE'];
export const SITIOS = ['Jugular interna D', 'Jugular interna E', 'Femoral D', 'Femoral E', 'Subclávia D', 'Subclávia E', 'MSD', 'MSE'];

// Diagnósticos frequentes na nefrologia hospitalar (um toque acrescenta a linha)
export const DX_ATUAIS = ['LRA KDIGO 1', 'LRA KDIGO 2', 'LRA KDIGO 3', 'LRA dialítica', 'LRA pré-renal', 'NTA', 'LRA sobre DRC', 'Sepse', 'Choque séptico', 'Hipercalemia', 'Hiponatremia', 'Hipernatremia', 'Acidose metabólica', 'Hipervolemia', 'Síndrome cardiorrenal', 'Síndrome hepatorrenal', 'Rabdomiólise', 'Nefrotoxicidade por contraste', 'Nefrotoxicidade medicamentosa', 'Uropatia obstrutiva', 'Glomerulopatia em investigação', 'Pós-operatório'];
export const DX_PREVIOS = ['HAS', 'DM2', 'DM1', 'DRC estágio 3a', 'DRC estágio 3b', 'DRC estágio 4', 'DRC não dialítica', 'DRC dialítica', 'IC FER', 'IC FEP', 'DAC', 'AVC prévio', 'DPOC', 'Cirrose', 'Neoplasia', 'Transplante renal', 'Obesidade', 'Tabagismo'];
export const TIPOS_IMAGEM = ['USG de rins e vias urinárias', 'USG de abdome total', 'Doppler de artérias renais', 'Doppler venoso', 'TC de abdome', 'TC de tórax', 'TC de crânio', 'RM', 'Radiografia de tórax', 'Ecocardiograma', 'Biópsia renal', 'Outro'];
