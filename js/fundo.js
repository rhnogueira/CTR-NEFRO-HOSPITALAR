// Fundo animado de página inteira, inspirado nos "pixels" do logo da CTR.
// Manchas de luz azul que se movem devagar e pequenos quadrados que sobem
// como partículas. Leve: pausa quando a aba não está visível e fica parado
// quando o celular pede "reduzir movimento".

const AZUL = [17, 120, 186];
const CEU = [140, 203, 234];
const MEDIO = [43, 147, 214];

export function iniciarFundo(canvas) {
  if (!canvas || !canvas.getContext) return;
  const ctx = canvas.getContext('2d');
  const reduz = matchMedia('(prefers-reduced-motion: reduce)');
  let W = 0, H = 0, dpr = 1, t0 = performance.now(), raf = null, ultimo = t0;

  const manchas = [
    { cor: CEU, a: .30, r: .75, ox: .15, oy: .10, ax: .18, ay: .10, vx: 1 / 70, vy: 1 / 90 },
    { cor: AZUL, a: .10, r: .85, ox: .95, oy: .45, ax: .15, ay: .20, vx: 1 / 95, vy: 1 / 75 },
    { cor: MEDIO, a: .12, r: .60, ox: .30, oy: .95, ax: .22, ay: .12, vx: 1 / 80, vy: 1 / 110 },
  ];
  let pixels = [];

  function novoPixel(inicio) {
    const s = 2.5 + Math.random() * 7;
    return {
      x: Math.random() * W,
      y: inicio ? Math.random() * H : H + 20 + Math.random() * 80,
      s,
      v: 6 + Math.random() * 14 * (s / 9),          // px/s: os maiores sobem um pouco mais rápido
      fase: Math.random() * Math.PI * 2,
      osc: 6 + Math.random() * 18,
      a: .16 + Math.random() * .34,
      cor: Math.random() < .55 ? AZUL : CEU,
      pisca: Math.random() < .35,
    };
  }

  function medir() {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    W = innerWidth; H = innerHeight;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    canvas.style.width = W + 'px'; canvas.style.height = H + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const n = Math.round(Math.min(46, Math.max(22, (W * H) / 16000)));
    pixels = Array.from({ length: n }, () => novoPixel(true));
  }

  function desenhar(agora) {
    const dt = Math.min(.05, (agora - ultimo) / 1000); ultimo = agora;
    const t = (agora - t0) / 1000;
    ctx.clearRect(0, 0, W, H);

    // luz de fundo
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#f6f9fc'); g.addColorStop(1, '#eaf2f8');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);

    const D = Math.max(W, H);
    for (const m of manchas) {
      const cx = (m.ox + Math.sin(t * Math.PI * 2 * m.vx) * m.ax) * W;
      const cy = (m.oy + Math.cos(t * Math.PI * 2 * m.vy) * m.ay) * H;
      const r = m.r * D;
      const rg = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
      rg.addColorStop(0, `rgba(${m.cor},${m.a})`);
      rg.addColorStop(1, `rgba(${m.cor},0)`);
      ctx.fillStyle = rg; ctx.fillRect(0, 0, W, H);
    }

    // pixels subindo, com leve balanço lateral
    for (const p of pixels) {
      if (!reduz.matches) p.y -= p.v * dt;
      if (p.y < -20) Object.assign(p, novoPixel(false));
      const x = p.x + Math.sin(t * .35 + p.fase) * p.osc;
      // somem suavemente perto do topo e da base
      const borda = Math.min(1, p.y / (H * .18), (H - p.y) / (H * .12) + .2);
      let a = p.a * Math.max(0, borda);
      if (p.pisca) a *= .55 + .45 * Math.sin(t * 1.1 + p.fase);
      ctx.fillStyle = `rgba(${p.cor},${a.toFixed(3)})`;
      const r = Math.min(1.4, p.s * .18);
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(x, p.y, p.s, p.s, r); else ctx.rect(x, p.y, p.s, p.s);
      ctx.fill();
    }

    if (!reduz.matches) raf = requestAnimationFrame(desenhar);
  }

  function iniciar() {
    cancelAnimationFrame(raf);
    ultimo = performance.now();
    raf = requestAnimationFrame(desenhar);
  }

  medir();
  iniciar();
  let rt;
  addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => { medir(); if (reduz.matches) iniciar(); }, 150); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) cancelAnimationFrame(raf); else iniciar(); });
  reduz.addEventListener?.('change', iniciar);
}
