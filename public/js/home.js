// Home motion: 3D hero stack, count-up figures, 3D gallery ring, order-path steps synced to the 3D kitchen.
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const fine = matchMedia('(hover: hover) and (pointer: fine)').matches;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const faNum = (n) => n.toLocaleString('en-US').replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[d]).replace(/,/g, '٬');

// Hero: the stack leans toward the pointer; scrolling pulls the cards apart in depth.
const scene = document.getElementById('scene');
const stack = document.getElementById('stack');
if (scene && stack && !reduce) { // the photo stack (replaced by the travelling cabinet on the home page)
  let rx = 7, ry = -16, tx = 7, ty = -16, raf = 0;
  const loop = () => {
    rx += (tx - rx) * 0.08; ry += (ty - ry) * 0.08;
    stack.style.setProperty('--rx', rx.toFixed(2) + 'deg');
    stack.style.setProperty('--ry', ry.toFixed(2) + 'deg');
    raf = Math.abs(tx - rx) + Math.abs(ty - ry) > 0.02 ? requestAnimationFrame(loop) : 0;
  };
  stack.style.transition = 'none';
  if (fine) {
    addEventListener('pointermove', (e) => {
      const b = scene.getBoundingClientRect();
      if (b.bottom < 0) return;
      const x = clamp((e.clientX - b.left) / b.width, -0.5, 1.5) - 0.5;
      const y = clamp((e.clientY - b.top) / b.height, -0.5, 1.5) - 0.5;
      ty = -16 + x * 14; tx = 7 - y * 9;
      if (!raf) raf = requestAnimationFrame(loop);
    }, { passive: true });
  }
  const onScroll = () => {
    const p = clamp(scrollY / (innerHeight * 0.9));
    stack.style.setProperty('--spread', (p * 140).toFixed(1) + 'px');
  };
  addEventListener('scroll', onScroll, { passive: true });
  onScroll();
}

// Figures count up once.
const counters = document.querySelectorAll('[data-count]');
if (counters.length && !reduce) {
  const io = new IntersectionObserver((es) => es.forEach((e) => {
    if (!e.isIntersecting) return;
    io.unobserve(e.target);
    const end = +e.target.dataset.count, t0 = performance.now(), dur = 1400;
    const tick = (t) => { const k = clamp((t - t0) / dur); e.target.textContent = faNum(Math.round(end * (1 - Math.pow(1 - k, 3)))); if (k < 1) requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
  }), { threshold: 0.6 });
  counters.forEach((c) => io.observe(c));
}

// Light parallax on the pillar photos.
const par = [...document.querySelectorAll('[data-par]')];
if (par.length && !reduce) {
  const f = () => par.forEach((el) => { const b = el.getBoundingClientRect(); const c = b.top + b.height / 2 - innerHeight / 2; el.style.translate = `0 ${Math.max(-60, Math.min(60, c * +el.dataset.par)).toFixed(1)}px`; });
  addEventListener('scroll', f, { passive: true }); f();
}

// 3D ring: turns with scroll, can be dragged, keeps a little momentum.
const ring = document.getElementById('ring');
const spin = document.getElementById('spin');
if (ring && !reduce) {
  let drag = 0, base = 0, v = 0, down = null, lastX = 0, moved = false, raf = 0;
  const n = spin.children.length, step = 360 / n;
  const render = () => {
    const b = ring.getBoundingClientRect();
    const sp = (innerHeight - b.top) / (innerHeight + b.height); // 0..1 while it crosses the screen
    base = -sp * step * 2.2;
    spin.style.setProperty('--a', (base + drag).toFixed(2) + 'deg');
  };
  const inertia = () => { v *= 0.94; drag += v; render(); raf = Math.abs(v) > 0.02 ? requestAnimationFrame(inertia) : 0; };
  addEventListener('scroll', render, { passive: true });
  // the pointer is captured only once it really drags: a plain click stays on the photo, whose link opens its project
  ring.addEventListener('pointerdown', (e) => { down = e.clientX; lastX = e.clientX; moved = false; v = 0; cancelAnimationFrame(raf); });
  ring.addEventListener('pointermove', (e) => {
    if (down === null) return;
    if (e.pointerType === 'mouse' && !e.buttons) { up(); return; } // let go outside the ring before it dragged
    const dx = e.clientX - lastX; lastX = e.clientX;
    if (!moved && Math.abs(e.clientX - down) > 4) { moved = true; ring.setPointerCapture(e.pointerId); ring.classList.add('is-drag'); }
    v = dx * 0.25; drag += v; render();
  });
  const up = () => { if (down === null) return; down = null; ring.classList.remove('is-drag'); raf = requestAnimationFrame(inertia); };
  ring.addEventListener('pointerup', up);
  ring.addEventListener('pointercancel', up);
  ring.addEventListener('click', (e) => { if (moved) { e.stopPropagation(); e.preventDefault(); } }, true);
  render();
}

// Order path: four steps follow the kitchen as it builds (progress from the tall track).
const track = document.getElementById('process-track');
if (track) {
  const steps = [...document.querySelectorAll('#steps .step')];
  const count = document.getElementById('stepCount');
  const frame = document.querySelector('.process__frame');
  const edges = [0, 0.2, 0.5, 0.76, 1];
  let cur = -1;
  const apply = (p) => {
    const i = p >= edges[3] ? 3 : p >= edges[2] ? 2 : p >= edges[1] ? 1 : 0;
    steps.forEach((s, k) => {
      s.style.setProperty('--p', clamp((p - edges[k]) / (edges[k + 1] - edges[k])).toFixed(3));
      s.classList.toggle('is-done', k < i);
    });
    if (i !== cur) {
      cur = i;
      steps.forEach((s, k) => s.classList.toggle('is-on', k === i));
      if (count) count.textContent = `${faNum(i + 1)} / ${faNum(steps.length)}`;
    }
    // the frame turns to face the visitor in the first part of the scroll
    if (frame && !reduce) frame.style.setProperty('--k', (1 - clamp(p / 0.16)).toFixed(3));
  };
  const fromScroll = () => { const b = track.getBoundingClientRect(); apply(clamp(-b.top / (b.height - innerHeight))); };
  addEventListener('scroll', fromScroll, { passive: true });
  fromScroll();
}

// Feature cards (after reactbits' Magic Bento + Chroma Grid): the cursor lights the card's edge and turns its
// photo to colour under it; a click sends a wave through the card.
document.querySelectorAll('.feat__card').forEach((card) => {
  const media = card.querySelector('.feat__media');
  const fx = card.querySelector('.feat__fx');
  if (!media || !fx) return;
  card.addEventListener('pointermove', (e) => {
    const r = card.getBoundingClientRect(), m = media.getBoundingClientRect();
    card.style.setProperty('--mx', `${(e.clientX - r.left).toFixed(1)}px`);
    card.style.setProperty('--my', `${(e.clientY - r.top).toFixed(1)}px`);
    card.style.setProperty('--pmx', `${(e.clientX - m.left).toFixed(1)}px`);
    card.style.setProperty('--pmy', `${(e.clientY - m.top).toFixed(1)}px`);
  });
  if (reduce) return;
  card.addEventListener('pointerdown', (e) => {
    const r = fx.getBoundingClientRect();
    const wave = document.createElement('span');
    wave.className = 'feat__ripple';
    wave.style.left = `${e.clientX - r.left}px`;
    wave.style.top = `${e.clientY - r.top}px`;
    fx.append(wave);
    wave.addEventListener('animationend', () => wave.remove());
  });
});
