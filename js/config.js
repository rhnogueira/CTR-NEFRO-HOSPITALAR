// ==========================================================================
// CONFIGURAÇÃO
// --------------------------------------------------------------------------
// Enquanto firebaseConfig estiver como null, o app roda em MODO DEMONSTRAÇÃO:
// pacientes fictícios, dados salvos só no aparelho.
//
// Para ativar o tempo real entre todos os aparelhos (mesmo esquema do ctr-nefro):
// 1. Crie um projeto em https://console.firebase.google.com
// 2. Ative Authentication > E-mail/senha e crie os usuários
// 3. Crie o Firestore (região southamerica-east1) e cole as regras de firestore.rules
// 4. Adicione um app Web (</>) e cole o objeto firebaseConfig abaixo no lugar do null
// ==========================================================================

export const firebaseConfig = {
  apiKey: "AIzaSyCxSdGlX44ysi4F3qbjsCjoOUzl4BRRD9g",
  authDomain: "ctr-nefro-hospitalar.firebaseapp.com",
  projectId: "ctr-nefro-hospitalar",
  storageBucket: "ctr-nefro-hospitalar.firebasestorage.app",
  messagingSenderId: "1074954288812",
  appId: "1:1074954288812:web:e13b71a501e0459215a909"
};

export const NOME_APP = 'Nefrologia Hospitalar';
export const SUBTITULO = 'CTR - Cuiabá';

// Cadastro médico já preenchido para cada login (e-mail em minúsculas).
// Quem não estiver aqui preenche no primeiro acesso (fica salvo no banco).
export const PERFIS_PADRAO = {
  'nefro.josemuniz@gmail.com': { nome: 'JOSE CARLOS DE LIMA MUNIZ', crm: '10509/MT', rqe: '5124' },
};
export const DONOS = ['rapha.nogueira98@gmail.com'];
