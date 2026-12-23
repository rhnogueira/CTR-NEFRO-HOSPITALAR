// Funcionamento sem internet: registra o service worker e mostra uma faixa quando a conexão cai.
(function () {
  'use strict';
  var teste = /[?&]teste\b/.test(location.search);
  if ('serviceWorker' in navigator && !teste && (location.protocol === 'https:' || location.hostname === 'localhost')) {
    window.addEventListener('load', function () { navigator.serviceWorker.register('/sw.js').catch(function () {}); });
  }
  function faixa() {
    var el = document.getElementById('faixa-rede');
    if (navigator.onLine) { if (el) { el.className = 'faixa-rede volta'; el.textContent = 'Conexão de volta - enviando o que ficou salvo no aparelho...'; setTimeout(function () { el.remove(); }, 3500); } return; }
    if (!el) { el = document.createElement('div'); el.id = 'faixa-rede'; el.setAttribute('role', 'status'); document.body.appendChild(el); }
    el.className = 'faixa-rede'; el.textContent = 'Sem internet - pode continuar usando: tudo fica salvo no aparelho e é enviado quando a conexão voltar.';
  }
  window.addEventListener('offline', faixa); window.addEventListener('online', faixa);
  if (!navigator.onLine) document.addEventListener('DOMContentLoaded', faixa);
})();
