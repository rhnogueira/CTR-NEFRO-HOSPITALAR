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

export const firebaseConfig = null;

export const NOME_APP = 'Nefrologia Hospitalar';
export const SUBTITULO = 'CTR - Cuiabá';
