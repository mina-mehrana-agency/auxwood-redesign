// Wood shavings on the hero (Mina 2026-11-26: the sawdust swarm felt like a beehive, then drawn curls looked like
// light; she wants real 3D shavings). Real photographed shavings (Nano Banana Pro sheets on green, cut out into
// public/home/shavings.webp + .json) lie round the foot of the catalogue film like on a workshop desk. Moving the
// pointer brushes them aside: the ones it touches slide away, lift and tumble (a flip about their own axis) and stay
// where they come to rest. A click sends a strong wave; so does the moment the film's
// kitchen has risen (burst). Any move of the pointer sways them a little too (a soft parallax, each at its own depth).
// One 2D canvas behind the hero's content (it never covers the film or the words), drawn while the hero is on screen.
const TAU = Math.PI * 2;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
function mulberry(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

const WOOD = ['#e8d2ac', '#dcc196', '#cfae7e'];
// the photographed shavings: one atlas + a soft dark silhouette of it for the shadows
function loadAtlas() {
  return Promise.all([
    new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = '/home/shavings.webp'; }),
    fetch('/home/shavings.json').then((r) => r.json()),
  ]).then(([im, map]) => {
    const sh = document.createElement('canvas');
    sh.width = im.width; sh.height = im.height;
    const g = sh.getContext('2d');
    g.filter = 'blur(3px)'; g.drawImage(im, 0, 0); g.filter = 'none';
    g.globalCompositeOperation = 'source-in'; g.fillStyle = 'rgb(58 36 16)'; g.fillRect(0, 0, sh.width, sh.height);
    return { im, sh, map };
  });
}

export function startSwarm({ canvas, area, home, onDesk = null, avoid = '.hero__copy', wait = false }) {
  const ctx = canvas.getContext('2d');
  let atlas = null;
  let vw = 1, vh = 1, dpr = 1;
  // ---------- where they lie: round the film, on the hero's open space, off the text ----------
  let P = [];
  function layout() {
    const ar = area.getBoundingClientRect();
    const h = home();
    const card = { x: h.x - ar.left, y: h.y - scrollY - ar.top, r: h.r };
    const fb = document.querySelector('.hero__film')?.getBoundingClientRect();
    const cw = fb ? fb.width / 2 : card.r, ch = fb ? fb.height / 2 : card.r;
    const box = (sel, pad) => { const r = document.querySelector(sel)?.getBoundingClientRect(); return r ? { l: r.left - ar.left - pad, r: r.right - ar.left + pad, t: r.top - ar.top - pad, b: r.bottom - ar.top + pad } : null; };
    const text = box(avoid, 24), film = box('.hero__film', 6);
    const inside = (b, x, y) => b && x > b.l && x < b.r && y > b.t && y < b.b;
    // a few only (Mina 2026-11-26: "far fewer"): about 25 on a 1440 x 900 hero
    const N = Math.round(clamp((ar.width * ar.height) / 52000, 12, 28));
    const GAP = clamp(Math.sqrt((ar.width * ar.height) / N) * 0.42, 34, 110); // no two pieces closer than this
    const r2 = mulberry(5);
    P = [];
    let tries = 0;
    while (P.length < N && tries < N * 40) {
      tries++;
      const x = r2() * ar.width, y = 60 + r2() * (ar.height - 60);
      // on the table round the book when the film fills the hero (onDesk), else round the film card
      if (inside(text, x, y) || (onDesk ? !onDesk(x + ar.left, y + ar.top) : inside(film, x, y))) continue;
      // scattered across the hero, a little denser near the film
      const d = Math.hypot(x - card.x, y - card.y) - card.r * 0.55;
      if (r2() > Math.exp(-Math.max(0, d) / 420) * 0.7 + 0.3) continue;
      // still more above the film and to its right (toward the text) than below it and to its left
      const top = clamp((card.y - y) / ch * 0.5 + 0.5), right = clamp((x - card.x) / cw * 0.5 + 0.5);
      if (r2() > 0.38 + 0.62 * Math.max(top, right) ** 1.2) continue;
      // spread out: none right on top of another
      const gap = tries < N * 30 ? GAP : GAP * 0.6;
      if (P.some((q) => Math.hypot(q.x - x, q.y - y) < gap)) continue;
      const u = r2();
      const kind = u < 0.86 ? 'piece' : 'dust';
      const piece = atlas.map[Math.floor(r2() * atlas.map.length)];
      // a piece is drawn 30-66 px across (smaller ones further from the film), big enough to see it is wood
      const size = (17 + r2() * 19) * (d < 140 ? 1.06 : 0.9);
      P.push({
        x, y, rot: r2() * TAU, kind, piece, k: size / Math.max(piece[2], piece[3]), dust: 0.8 + r2() * 1.3,
        dc: WOOD[Math.floor(r2() * 3)], ox: 0, oy: 0, vx: 0, vy: 0, z: 0, vz: 0, ra: 0, va: 0, ph: r2() * TAU, tilt: 0, vt: 0,
        dep: 0.35 + r2() * 0.9, px: 0, py: 0, // its depth for the pointer sway, and the sway itself
      });
    }
  }
  const resize = () => {
    dpr = Math.min(devicePixelRatio || 1, 2);
    vw = area.clientWidth; vh = area.clientHeight;
    canvas.width = Math.round(vw * dpr); canvas.height = Math.round(vh * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    layout();
  };

  // ---------- waves ----------
  const waves = [];
  let pointer = null, last = null, lastWave = null;
  // where the pointer is over the hero, -1..1 from its middle (eased), and how fast it last moved
  const aim = { x: 0, y: 0, tx: 0, ty: 0, sp: 0 };
  const SPEED = 620, WIDTH = 70;
  const wave = (x, y, strength) => { waves.push({ x, y, t: performance.now(), k: strength }); if (waves.length > 14) waves.shift(); };
  addEventListener('pointermove', (e) => {
    const ar = area.getBoundingClientRect();
    if (e.clientY > ar.bottom || e.clientY < ar.top) { pointer = null; return; }
    const x = e.clientX - ar.left, y = e.clientY - ar.top, now = performance.now();
    aim.tx = clamp((x / Math.max(1, ar.width)) * 2 - 1, -1, 1); aim.ty = clamp((y / Math.max(1, ar.height)) * 2 - 1, -1, 1);
    if (last) { const dt = Math.max(8, now - last.t); pointer = { x, y, vx: ((x - last.x) / dt) * 1000, vy: ((y - last.y) / dt) * 1000 }; aim.sp = Math.min(1, Math.hypot(pointer.vx, pointer.vy) / 2500); }
    last = { x, y, t: now };
    // a moving pointer sends a wave every ~120 px, stronger when it moves fast

  }, { passive: true });
  document.addEventListener('pointerleave', () => { pointer = null; last = null; });
  addEventListener('pointerdown', (e) => {
    if (!area.contains(e.target)) return;
    const ar = area.getBoundingClientRect();
    wave(e.clientX - ar.left, e.clientY - ar.top, 1.6);
  });
  const burst = () => { const ar = area.getBoundingClientRect(), h = home(); wave(h.x - ar.left, h.y - scrollY - ar.top, 2); };

  const ready = loadAtlas().then((a) => {
    atlas = a;
    resize();
    addEventListener('resize', resize);
    if ('ResizeObserver' in window) new ResizeObserver(() => resize()).observe(area);
    // the film card settles its size a moment after load
    setTimeout(layout, 600);
    requestAnimationFrame(frame);
  }).catch((e) => console.error('shavings', e));

  let prev = performance.now(), time = 0;
  function frame(now) {
    const dt = Math.min(0.05, (now - prev) / 1000) || 0.016; prev = now; time += dt;
    ctx.clearRect(0, 0, vw, vh);
    const ar = area.getBoundingClientRect();
    if (ar.bottom < -50 || ar.top > innerHeight + 50) { requestAnimationFrame(frame); return; }
    for (let i = waves.length - 1; i >= 0; i--) if (now - waves[i].t > 2600) waves.splice(i, 1);
    const ease = 1 - Math.exp(-dt * 2.6);
    aim.x += (aim.tx - aim.x) * ease; aim.y += (aim.ty - aim.y) * ease; aim.sp *= Math.exp(-dt * 2.5);

    for (const p of P) {
      let fx = 0, fy = 0, fz = 0, fa = 0;
      // the waves: a ring running outward; shavings under it are lifted, pushed out and spun
      for (const w of waves) {
        const age = (now - w.t) / 1000, r = age * SPEED;
        const dx = p.x - w.x, dy = p.y - w.y, d = Math.hypot(dx, dy) + 0.01;
        const band = Math.exp(-(((d - r) / WIDTH) ** 2)) * w.k * Math.exp(-age * 1.1);
        if (band < 0.01) continue;
        fx += (dx / d) * band * 1300; fy += (dy / d) * band * 1300;
        fz += band * 42; fa += band * 30 * (p.ph > Math.PI ? 1 : -1);
      }
      // the pointer's wake: shavings near a moving pointer are swept along a little
      if (pointer) {
        // the pointer brushes them aside: pushed away from it (harder the faster it moves) and along its path
        const dx = p.x + p.ox + p.px - pointer.x, dy = p.y + p.oy + p.py - pointer.y, d = Math.hypot(dx, dy) + 0.01, R = 46;
        if (d < R) {
          const f = (1 - d / R), sp = Math.hypot(pointer.vx, pointer.vy);
          fx += (dx / d) * f * (2600 + sp * 2.2) + pointer.vx * f * 2.4;
          fy += (dy / d) * f * (2600 + sp * 2.2) + pointer.vy * f * 2.4;
          fz += f * (8 + sp / 120); fa += f * (p.ph > Math.PI ? 1 : -1) * (6 + sp / 80);
        }
      }
      // springs back to where it lay (a little bouncy, so the wave rolls)
      p.vx += (fx - p.vx * 4.2) * dt; p.vy += (fy - p.vy * 4.2) * dt;
      p.vz += (fz - p.z * 70 - p.vz * 9) * dt; p.va += (fa - p.va * 3.5) * dt;
      p.ox += p.vx * dt; p.oy += p.vy * dt; p.z = Math.max(0, p.z + p.vz * dt); p.ra += p.va * dt;
      // keep them on the hero
      const px = p.x + p.ox, py = p.y + p.oy;
      if (px < 6) { p.ox += 6 - px; p.vx = Math.abs(p.vx) * 0.4; } else if (px > vw - 6) { p.ox -= px - (vw - 6); p.vx = -Math.abs(p.vx) * 0.4; }
      if (py < 70) { p.oy += 70 - py; p.vy = Math.abs(p.vy) * 0.4; } else if (py > vh - 6) { p.oy -= py - (vh - 6); p.vy = -Math.abs(p.vy) * 0.4; }
      // tumble: while lifted it turns over about its own axis, and lies flat again as it lands
      p.vt += (fz * 0.9 * (p.ph > Math.PI ? 1 : -1) - p.tilt * 24 - p.vt * 5) * dt; p.tilt += p.vt * dt;
      // a slow breeze across the desk
      const breeze = Math.sin(time * 1.1 - p.x * 0.011 + p.ph * 0.3);
      const z = p.z + Math.max(0, breeze) * 0.05;

      // the sway: every piece drifts a few px with the pointer (deeper ones further), and trembles while it moves
      const tremble = aim.sp * p.dep * Math.sin(time * 9 + p.ph * 3);
      p.px += (-aim.x * p.dep * 16 + tremble * 3 - p.px) * Math.min(1, dt * 5);
      p.py += (-aim.y * p.dep * 10 + tremble * 2 - p.py) * Math.min(1, dt * 5);
      const x = p.x + p.ox + p.px, y = p.y + p.oy + p.py;
      if (p.kind === 'dust') {
        ctx.globalAlpha = 0.6; ctx.fillStyle = p.dc;
        ctx.beginPath(); ctx.arc(x, y - z * 6, p.dust * (1 + z * 0.4), 0, TAU); ctx.fill();
        ctx.globalAlpha = 1;
        continue;
      }
      const [sx, sy, sw, shh] = p.piece;
      const sc = p.k * (1 + Math.min(z, 1.4) * 0.5), rot = p.rot + p.ra + breeze * 0.04 + p.px * 0.012 + tremble * 0.08;
      const w = sw * sc, h = shh * sc, flip = 0.35 + 0.65 * Math.abs(Math.cos(p.tilt));
      // shadow: further and softer as it lifts
      ctx.save();
      ctx.globalAlpha = 0.42 * (1 - Math.min(z, 1) * 0.5);
      ctx.translate(x + 1.5 + z * 9, y + 3 + z * 13); ctx.rotate(rot); ctx.scale(1, flip);
      ctx.drawImage(atlas.sh, sx, sy, sw, shh, -w / 2, -h / 2, w, h);
      ctx.restore();
      ctx.save();
      ctx.globalAlpha = 1;
      ctx.translate(x, y - z * 9); ctx.rotate(rot); ctx.scale(1, flip);
      ctx.drawImage(atlas.im, sx, sy, sw, shh, -w / 2, -h / 2, w, h);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
    requestAnimationFrame(frame);
  }
  // while the film plays the desk is calm; when the kitchen has risen, a wave runs out of the catalogue
  if (!wait) ready.then(burst);
  return { burst: () => ready.then(burst) };
}
