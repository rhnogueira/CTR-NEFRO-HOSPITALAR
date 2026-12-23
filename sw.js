// Service worker: o app abre mesmo sem internet (os dados já ficam no aparelho pelo Firebase).
// - Telas, código e estilos: rede primeiro (sempre a versão mais nova); sem rede, a última versão guardada.
// - Bibliotecas grandes e versionadas (vendor/, Firebase): guardadas na primeira vez e reaproveitadas.
// - Nunca guarda dados de pacientes: as chamadas ao banco (googleapis) e às funções passam direto.
const VERSAO = '202612222103';
const APP = 'app-' + VERSAO, LIBS = 'libs-v1';
const BASICO = ["/", "/css/style.css", "/icons/apple-touch-icon.png", "/icons/favicon.svg", "/icons/icon-192.png", "/index.html", "/js/app.js", "/js/catalog.js", "/js/config.js", "/js/demo.js", "/js/ditado.js", "/js/equipe.js", "/js/fundo.js", "/js/pdf.js", "/js/pdferro.js", "/js/rede.js", "/js/store.js", "/js/transcricao.js", "/js/util.js", "/manifest.webmanifest", "/vendor/fontes/manrope-latin-wght-normal.woff2", "/vendor/pdfjs/pdf.min.mjs", "/vendor/pdfjs/pdf.worker.min.mjs"];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(APP).then(c => Promise.all(BASICO.map(u => c.add(new Request(u, { cache: 'reload' })).catch(() => {})))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== APP && k !== LIBS).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
const ehLib = u => (u.origin === self.location.origin && u.pathname.startsWith('/vendor/')) || (u.hostname === 'www.gstatic.com' && u.pathname.startsWith('/firebasejs/'));
const ehApp = (u, req) => u.origin === self.location.origin && !u.pathname.startsWith('/.netlify/') && !u.pathname.startsWith('/teste') && (req.mode === 'navigate' || /\.(js|mjs|css|html|webmanifest|png|svg|ico|woff2)$/.test(u.pathname) || u.pathname === '/');
self.addEventListener('fetch', e => {
  const req = e.request; if (req.method !== 'GET') return;
  const u = new URL(req.url);
  if (ehLib(u)) {
    e.respondWith(caches.open(LIBS).then(async c => { const hit = await c.match(req); if (hit) return hit; const r = await fetch(req); if (r.ok) c.put(req, r.clone()); return r; }));
    return;
  }
  if (!ehApp(u, req)) return;
  e.respondWith((async () => {
    const c = await caches.open(APP);
    try {
      const r = await fetch(req);
      if (r.ok && r.type === 'basic') c.put(req, r.clone());
      return r;
    } catch (err) {
      const hit = await c.match(req, { ignoreSearch: true }) || (req.mode === 'navigate' ? (await c.match('/index.html') || await c.match('/')) : null);
      if (hit) return hit;
      throw err;
    }
  })());
});
