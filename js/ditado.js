// Ditado por voz nos campos de texto longos (evolução, impressão, laudos) e rótulos para leitores de tela.
// Usa o reconhecimento de fala do próprio navegador (Safari/iPhone e Chrome). Se não houver, o botão não aparece.
// Obs.: como o ditado do teclado, o áudio é processado pelo serviço de fala da Apple ou do Google.
(function () {
  'use strict';
  var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  var ativo = null;
  function rotula(el) {
    if (el.getAttribute('aria-label') || (el.labels && el.labels.length) || el.title) return;
    var t = el.placeholder || '';
    if (!t) { var f = el.closest('.f, .fld, label, .row, .card'); var l = f && f.querySelector('label, .lab, .l, h3'); t = l ? l.textContent.trim() : ''; }
    if (!t && el.name) t = el.name.replace(/([A-Z])/g, ' $1').replace(/[_-]/g, ' ');
    if (t) el.setAttribute('aria-label', t.slice(0, 80));
  }
  function para() { if (ativo) { try { ativo.rec.stop(); } catch (e) {} ativo.btn.classList.remove('gravando'); ativo.btn.setAttribute('aria-pressed', 'false'); ativo = null; } }
  function dita(ta, btn) {
    if (ativo && ativo.ta === ta) return para();
    para();
    var rec = new SR(); rec.lang = 'pt-BR'; rec.continuous = true; rec.interimResults = false;
    rec.onresult = function (ev) {
      var txt = ''; for (var i = ev.resultIndex; i < ev.results.length; i++) if (ev.results[i].isFinal) txt += ev.results[i][0].transcript;
      if (!txt) return;
      txt = txt.trim().replace(/\s+(vírgula)\b/gi, ',').replace(/\s+(ponto final|ponto)\b/gi, '.').replace(/\s*(nova linha|próxima linha)\s*/gi, '\n');
      var ini = ta.selectionStart != null ? ta.selectionStart : ta.value.length, fim = ta.selectionEnd != null ? ta.selectionEnd : ini;
      var antes = ta.value.slice(0, ini), depois = ta.value.slice(fim);
      var sep = antes && !/[\s\n]$/.test(antes) ? ' ' : '';
      if (!antes || /[.\n]\s*$/.test(antes)) txt = txt.charAt(0).toUpperCase() + txt.slice(1);
      ta.value = antes + sep + txt + depois; var pos = (antes + sep + txt).length; try { ta.setSelectionRange(pos, pos); } catch (e) {}
      ta.dispatchEvent(new Event('input', { bubbles: true }));
    };
    rec.onerror = function (e) { if (e.error === 'not-allowed' || e.error === 'service-not-allowed') alertaSuave('Permita o uso do microfone para ditar (Ajustes do navegador).'); para(); };
    rec.onend = function () { if (ativo && ativo.rec === rec) para(); };
    try { rec.start(); } catch (e) { return; }
    ativo = { rec: rec, ta: ta, btn: btn }; btn.classList.add('gravando'); btn.setAttribute('aria-pressed', 'true'); ta.focus();
  }
  function alertaSuave(m) { var t = document.createElement('div'); t.className = 'ditado-aviso'; t.textContent = m; document.body.appendChild(t); setTimeout(function () { t.remove(); }, 4000); }
  function prepara(raiz) {
    (raiz.querySelectorAll ? raiz : document).querySelectorAll('input:not([type=hidden]):not([type=file]), select, textarea').forEach(rotula);
    if (!SR) return;
    (raiz.querySelectorAll ? raiz : document).querySelectorAll('textarea').forEach(function (ta) {
      if (ta.dataset.ditado || ta.readOnly || ta.disabled || (+ta.rows || 2) < 2 || /mono|txtout/.test(ta.className) || ta.closest('.no-ditado')) return;
      ta.dataset.ditado = '1';
      var b = document.createElement('button'); b.type = 'button'; b.className = 'mic'; b.setAttribute('aria-label', 'Ditar por voz'); b.title = 'Ditar por voz (toque de novo para parar)'; b.setAttribute('aria-pressed', 'false');
      b.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0014 0M12 18v3"/></svg>';
      b.addEventListener('click', function (e) { e.preventDefault(); dita(ta, b); });
      // não move o campo (moveria o foco de quem está digitando): o botão entra logo depois, no mesmo bloco
      ta.classList.add('com-mic'); ta.parentNode.classList.add('mic-host'); ta.insertAdjacentElement('afterend', b);
      if (ta.nextElementSibling !== b || b.nextElementSibling) b.classList.add('mic-solto');
    });
  }
  var pend = false;
  new MutationObserver(function () { if (pend) return; pend = true; requestAnimationFrame(function () { pend = false; prepara(document); }); }).observe(document.documentElement, { childList: true, subtree: true });
  document.addEventListener('DOMContentLoaded', function () { prepara(document); });
  window.addEventListener('hashchange', para);
})();
