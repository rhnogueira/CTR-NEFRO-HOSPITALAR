// Camada de dados com a mesma interface em dois modos:
//  - Firebase (Firestore + Auth): tempo real, cache no aparelho, funciona sem internet e sincroniza depois.
//  - Local (demonstração): salva no próprio aparelho (localStorage), com pacientes fictícios.
// Cada internação é um documento só (cadastro, exames, avaliações, diálises, acessos, evoluções),
// então abrir um paciente é instantâneo: tudo já está na memória.
import { firebaseConfig } from './config.js';
import { demoData } from './demo.js';

const FB_VER = '10.12.2';
// Modo teste (página /teste): pacientes fictícios guardados à parte, nunca usa o Firebase nem os dados reais.
export const TESTE = /[?&]teste\b/.test(location.search);
const LS = TESTE ? 'nefrohosp_teste' : 'nefrohosp_v3';
let mode = 'local', fb = null;
let cache = { pacientes: {}, config: {} };
let cfgOk = false;
export const configCarregada = () => mode !== 'firebase' || cfgOk;
const ouvintes = new Set();

export const getMode = () => mode;
export const getFb = () => fb;
const avisa = (pend = false) => ouvintes.forEach(f => f(Object.values(cache.pacientes), cache.config, pend));
function falha(e) { console.error(e); window.dispatchEvent(new CustomEvent('store-error', { detail: e })); }

export async function init() {
  if (!TESTE && firebaseConfig && firebaseConfig.projectId) {
    const appMod = await import(`https://www.gstatic.com/firebasejs/${FB_VER}/firebase-app.js`);
    const authMod = await import(`https://www.gstatic.com/firebasejs/${FB_VER}/firebase-auth.js`);
    const fsMod = await import(`https://www.gstatic.com/firebasejs/${FB_VER}/firebase-firestore.js`);
    const app = appMod.initializeApp(firebaseConfig);
    let db;
    try { db = fsMod.initializeFirestore(app, { localCache: fsMod.persistentLocalCache({ tabManager: fsMod.persistentMultipleTabManager() }) }); }
    catch (e) { db = fsMod.getFirestore(app); }
    const auth = authMod.getAuth(app);
    await authMod.setPersistence(auth, authMod.browserLocalPersistence);
    fb = { auth, db, a: authMod, f: fsMod };
    mode = 'firebase';
  } else {
    mode = 'local';
    try { const s = JSON.parse(localStorage.getItem(LS) || 'null'); if (s && s.pacientes) cache = s; else cache = demoData(); }
    catch (e) { cache = demoData(); }
    salvaLocal();
  }
  return mode;
}
function salvaLocal() { try { localStorage.setItem(LS, JSON.stringify(cache)); } catch (e) { falha(e); } }

// ---------------- Autenticação ----------------
export function onAuth(cb) {
  if (mode === 'firebase') return fb.a.onAuthStateChanged(fb.auth, u => cb(u ? { email: u.email, uid: u.uid } : null));
  setTimeout(() => cb({ email: 'demonstracao@local', uid: 'local' }), 0);
  return () => {};
}
export async function login(email, senha) { if (mode === 'firebase') await fb.a.signInWithEmailAndPassword(fb.auth, email.trim(), senha); }
export async function resetSenha(email) { if (mode === 'firebase') await fb.a.sendPasswordResetEmail(fb.auth, email.trim()); }
export async function logout() { if (mode === 'firebase') await fb.a.signOut(fb.auth); }

// ---------------- Leitura em tempo real ----------------
let unsubFb = [];
export function watch(cb) {
  ouvintes.add(cb);
  if (mode === 'firebase' && !unsubFb.length) {
    const { f, db } = fb;
    unsubFb.push(f.onSnapshot(f.collection(db, 'internacoes'), { includeMetadataChanges: true }, snap => {
      cache.pacientes = {};
      snap.forEach(d => { cache.pacientes[d.id] = { ...d.data(), id: d.id }; });
      avisa(snap.metadata.hasPendingWrites);
    }, falha));
    unsubFb.push(f.onSnapshot(f.doc(db, 'config', 'geral'), snap => { cache.config = snap.exists() ? snap.data() : {}; cfgOk = true; avisa(); }, falha));
  } else setTimeout(() => cb(Object.values(cache.pacientes), cache.config, false), 0);
  return () => { ouvintes.delete(cb); if (!ouvintes.size) { unsubFb.forEach(u => u()); unsubFb = []; } };
}
export const getPaciente = id => cache.pacientes[id];
export const getConfig = () => cache.config;

// ---------------- Gravação (otimista: vale na hora no aparelho) ----------------
export const novoId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const limpa = o => JSON.parse(JSON.stringify(o, (k, v) => v === undefined ? null : v));

export function savePaciente(p, autor) {
  if (!p.id) p.id = novoId();
  p.atualizadoEm = new Date().toISOString();
  if (autor) p.atualizadoPor = autor;
  cache.pacientes[p.id] = limpa(p);
  if (mode === 'firebase') fb.f.setDoc(fb.f.doc(fb.db, 'internacoes', p.id), cache.pacientes[p.id]).catch(falha);
  else salvaLocal();
  avisa(mode === 'firebase');
  return p.id;
}
export function deletePaciente(id) {
  delete cache.pacientes[id];
  if (mode === 'firebase') fb.f.deleteDoc(fb.f.doc(fb.db, 'internacoes', id)).catch(falha);
  else salvaLocal();
  avisa();
}
export function saveConfig(patch) {
  cache.config = limpa({ ...cache.config, ...patch });
  if (mode === 'firebase') fb.f.setDoc(fb.f.doc(fb.db, 'config', 'geral'), cache.config).catch(falha);
  else salvaLocal();
  avisa();
}
export function resetDemo() { if (mode !== 'local') return; cache = demoData(); salvaLocal(); avisa(); }
