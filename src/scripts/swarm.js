// Wood shavings on the hero (Mina 2026-11-26: the old sawdust swarm felt like a beehive; she wants waves and
// real shavings). Curled shavings, thin strips, chips and fine dust lie loose round the catalogue film like
// on a workshop desk. Moving the pointer sends waves through them: the shavings in the wave lift (bigger, with a
// longer shadow), spin and roll outward, then settle back where they lay. A click sends a strong wave; so does
// the moment the film's kitchen has risen (burst). A slow breeze keeps them barely moving when nothing happens.
// One fixed 2D canvas over the page, drawn only while the hero is on screen.
const TAU = Math.PI * 2;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
function mulberry(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// ---------- the shavings, drawn once into small sprites (2x for sharp edges) ----------
const WOOD = [['#f6ead3', '#e6cfa6', '#c9a476'], ['#f2e3c5', '#dfc293', '#bf9563'], ['#f8eedb', '#ead6b0', '#d0ad7e'], ['#efdcba', '#d9b986', '#b98d5a']];
const S = 2;
function sprite(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = Math.ceil(w * S); c.height = Math.ceil(h * S);
  const g = c.getContext('2d');
  g.scale(S, S); g.translate(w / 2, h / 2);
  draw(g);
  // its shadow: the same shape, dark and soft
  const sh = document.createElement('canvas');
  sh.width = c.width + 16 * S; sh.height = c.height + 16 * S;
  const sg = sh.getContext('2d');
  sg.filter = `blur(${2.2 * S}px)`;
  sg.drawImage(c, 8 * S, 8 * S);
  sg.globalCompositeOperation = 'source-in';
  sg.filter = 'none';
  sg.fillStyle = 'rgb(60 38 18)';
  sg.fillRect(0, 0, sh.width, sh.height);
  return { img: c, shadow: sh, w, h };
}
function grain(g, rnd, len, width, color) {
  g.strokeStyle = color; g.lineWidth = 0.35;
  for (let i = 0; i < 4; i++) {
    const y = (rnd() - 0.5) * width * 0.7;
    g.beginPath(); g.moveTo(-len / 2, y); g.bezierCurveTo(-len / 6, y + (rnd() - 0.5) * 1.2, len / 6, y + (rnd() - 0.5) * 1.2, len / 2, y); g.stroke();
  }
}
function makeCurl(rnd, [hi, mid, lo]) {
  const R = 9 + rnd() * 16, sweep = (0.55 + rnd() * 0.45) * TAU, w = 3.2 + rnd() * 4.6, grow = 0.25 + rnd() * 0.5, flat = 0.55 + rnd() * 0.35;
  const a0 = rnd() * TAU;
  return sprite(R * 2.9 + 8, R * 2.9 + 8, (g) => {
    // a thin plane shaving: an open curl that widens as it unrolls, thin at both ends, light shining through
    const pts = [];
    for (let i = 0; i <= 60; i++) { const t = i / 60, a = a0 + t * sweep, r = R * (1 - grow + grow * t * 1.4); pts.push([Math.cos(a) * r, Math.sin(a) * r * flat, t]); }
    g.lineCap = 'round';
    for (const [col, k, alpha] of [[lo, 1, 0.55], [mid, 0.78, 0.92], [hi, 0.38, 0.9]]) {
      g.strokeStyle = col; g.globalAlpha = alpha;
      for (let i = 1; i < pts.length; i++) {
        const t = pts[i][2], taper = Math.pow(Math.sin(Math.PI * t), 0.55);
        g.lineWidth = Math.max(0.4, w * k * taper);
        g.beginPath(); g.moveTo(pts[i - 1][0], pts[i - 1][1]); g.lineTo(pts[i][0], pts[i][1]); g.stroke();
      }
    }
    g.globalAlpha = 1;
  });
}
function makeStrip(rnd, [hi, mid, lo]) {
  const len = 16 + rnd() * 26, wid = 2.6 + rnd() * 3.2, bend = (rnd() - 0.5) * len * 0.35;
  return sprite(len + 6, wid + Math.abs(bend) + 6, (g) => {
    g.translate(0, -bend / 2);
    g.beginPath(); g.moveTo(-len / 2, -wid / 2); g.quadraticCurveTo(0, -wid / 2 + bend, len / 2, -wid / 2);
    g.lineTo(len / 2, wid / 2); g.quadraticCurveTo(0, wid / 2 + bend, -len / 2, wid / 2); g.closePath();
    const gr = g.createLinearGradient(0, -wid / 2 + bend / 2, 0, wid / 2 + bend / 2);
    gr.addColorStop(0, lo); gr.addColorStop(0.35, hi); gr.addColorStop(0.7, mid); gr.addColorStop(1, lo);
    g.fillStyle = gr; g.fill();
    g.save(); g.clip(); g.translate(0, bend / 2); grain(g, rnd, len, wid, 'rgb(120 80 40 / 0.35)'); g.restore();
  });
}
function makeChip(rnd, [hi, mid, lo]) {
  const r = 3 + rnd() * 5, n = 5 + Math.floor(rnd() * 3);
  return sprite(r * 2.4 + 4, r * 2.4 + 4, (g) => {
    g.beginPath();
    for (let i = 0; i < n; i++) { const a = (i / n) * TAU + rnd() * 0.5, rr = r * (0.6 + rnd() * 0.5); const x = Math.cos(a) * rr * 1.2, y = Math.sin(a) * rr * 0.8; i ? g.lineTo(x, y) : g.moveTo(x, y); }
    g.closePath();
    const gr = g.createLinearGradient(-r, -r, r, r); gr.addColorStop(0, hi); gr.addColorStop(1, mid);
    g.fillStyle = gr; g.fill(); g.strokeStyle = lo; g.lineWidth = 0.7; g.stroke();
  });
}

export function startSwarm({ canvas, area, home, avoid = '.hero__copy', wait = false }) {
  const ctx = canvas.getContext('2d');
  const rnd = mulberry(11);
  const kinds = [];
  for (let i = 0; i < 10; i++) kinds.push({ t: 'curl', s: makeCurl(rnd, WOOD[i % 4]) });
  for (let i = 0; i < 12; i++) kinds.push({ t: 'strip', s: makeStrip(rnd, WOOD[(i + 1) % 4]) });
  for (let i = 0; i < 10; i++) kinds.push({ t: 'chip', s: makeChip(rnd, WOOD[(i + 2) % 4]) });
  const pick = (t, r) => { const k = kinds.filter((x) => x.t === t); return k[Math.floor(r() * k.length)].s; };

  let vw = 1, vh = 1, dpr = 1;
  // ---------- where they lie: round the film, on the hero's open space, off the text ----------
  let P = [];
  function layout() {
    const ar = area.getBoundingClientRect();
    const h = home();
    const card = { x: h.x - ar.left, y: h.y - scrollY - ar.top, r: h.r };
    const box = (sel, pad) => { const r = document.querySelector(sel)?.getBoundingClientRect(); return r ? { l: r.left - ar.left - pad, r: r.right - ar.left + pad, t: r.top - ar.top - pad, b: r.bottom - ar.top + pad } : null; };
    const text = box(avoid, 24), film = box('.hero__film', 6);
    const inside = (b, x, y) => b && x > b.l && x < b.r && y > b.t && y < b.b;
    const N = Math.round(clamp((ar.width * ar.height) / 11000, 60, 120));
    const r2 = mulberry(5);
    P = [];
    let tries = 0;
    while (P.length < N && tries < N * 40) {
      tries++;
      const x = r2() * ar.width, y = 60 + r2() * (ar.height - 60);
      if (inside(text, x, y) || inside(film, x, y)) continue;
      // denser close to the film (spilled round the catalogue), thinning out across the hero
      const d = Math.hypot(x - card.x, y - card.y) - card.r * 0.55;
      if (r2() > Math.exp(-Math.max(0, d) / 180) * 0.85 + 0.04) continue;
      // they lie on the desk: mostly low in the hero, round the foot of the film, a few drifts
      const low = (y - card.y) / Math.max(1, ar.height - card.y);
      if (r2() > clamp(0.25 + low * 1.1, 0.12, 1)) continue;
      const u = r2();
      const kind = u < 0.42 ? 'curl' : u < 0.74 ? 'strip' : u < 0.86 ? 'chip' : 'dust';
      P.push({
        x, y, rot: r2() * TAU, kind, s: kind === 'dust' ? null : pick(kind, r2), dust: 0.8 + r2() * 1.4,
        dc: WOOD[Math.floor(r2() * 4)][1], scale: 0.75 + r2() * 0.45,
        ox: 0, oy: 0, vx: 0, vy: 0, z: 0, vz: 0, ra: 0, va: 0, ph: r2() * TAU,
      });
    }
  }
  const resize = () => {
    dpr = Math.min(devicePixelRatio || 1, 2);
    vw = innerWidth; vh = innerHeight;
    canvas.width = Math.round(vw * dpr); canvas.height = Math.round(vh * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    layout();
  };

  // ---------- waves ----------
  const waves = [];
  let pointer = null, last = null, lastWave = null;
  const SPEED = 620, WIDTH = 70;
  const wave = (x, y, strength) => { waves.push({ x, y, t: performance.now(), k: strength }); if (waves.length > 14) waves.shift(); };
  addEventListener('pointermove', (e) => {
    const ar = area.getBoundingClientRect();
    if (e.clientY > ar.bottom || e.clientY < ar.top) { pointer = null; return; }
    const x = e.clientX - ar.left, y = e.clientY - ar.top, now = performance.now();
    if (last) { const dt = Math.max(8, now - last.t); pointer = { x, y, vx: ((x - last.x) / dt) * 1000, vy: ((y - last.y) / dt) * 1000 }; }
    last = { x, y, t: now };
    // a moving pointer sends a wave every ~120 px, stronger when it moves fast
    if (!lastWave || Math.hypot(x - lastWave.x, y - lastWave.y) > 120) {
      const sp = pointer ? Math.hypot(pointer.vx, pointer.vy) : 0;
      wave(x, y, clamp(sp / 1600, 0.25, 1));
      lastWave = { x, y };
    }
  }, { passive: true });
  document.addEventListener('pointerleave', () => { pointer = null; last = null; });
  addEventListener('pointerdown', (e) => {
    if (!area.contains(e.target)) return;
    const ar = area.getBoundingClientRect();
    wave(e.clientX - ar.left, e.clientY - ar.top, 1.6);
  });
  const burst = () => { const ar = area.getBoundingClientRect(), h = home(); wave(h.x - ar.left, h.y - scrollY - ar.top, 2); };

  resize();
  addEventListener('resize', resize);
  // the film card settles its size a moment after load
  setTimeout(layout, 600);

  let prev = performance.now(), time = 0;
  function frame(now) {
    const dt = Math.min(0.05, (now - prev) / 1000) || 0.016; prev = now; time += dt;
    ctx.clearRect(0, 0, vw, vh);
    const ar = area.getBoundingClientRect();
    if (ar.bottom < -50 || ar.top > vh + 50) { requestAnimationFrame(frame); return; }
    for (let i = waves.length - 1; i >= 0; i--) if (now - waves[i].t > 2600) waves.splice(i, 1);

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
        const dx = p.x - pointer.x, dy = p.y - pointer.y, d = Math.hypot(dx, dy);
        if (d < 110) { const f = (1 - d / 110) ** 2; fx += pointer.vx * f * 1.6; fy += pointer.vy * f * 1.6; fz += f * 6; }
      }
      // springs back to where it lay (a little bouncy, so the wave rolls)
      p.vx += (fx - p.ox * 42 - p.vx * 7.5) * dt; p.vy += (fy - p.oy * 42 - p.vy * 7.5) * dt;
      p.vz += (fz - p.z * 70 - p.vz * 9) * dt; p.va += (fa - p.ra * 30 - p.va * 6) * dt;
      p.ox += p.vx * dt; p.oy += p.vy * dt; p.z = Math.max(0, p.z + p.vz * dt); p.ra += p.va * dt;
      // a slow breeze across the desk
      const breeze = Math.sin(time * 1.1 - p.x * 0.011 + p.ph * 0.3);
      const z = p.z + Math.max(0, breeze) * 0.05;

      const x = ar.left + p.x + p.ox, y = ar.top + p.y + p.oy;
      if (y < -40 || y > vh + 40) continue;
      if (p.kind === 'dust') {
        ctx.globalAlpha = 0.55; ctx.fillStyle = p.dc;
        ctx.beginPath(); ctx.arc(x, y - z * 6, p.dust * (1 + z * 0.4), 0, TAU); ctx.fill();
        continue;
      }
      const sc = p.scale * (1 + Math.min(z, 1.4) * 0.45), rot = p.rot + p.ra + breeze * 0.04;
      const s = p.s, w = s.w * sc, h = s.h * sc;
      // shadow: further and softer as it lifts
      ctx.save();
      ctx.globalAlpha = 0.16 * (1 - Math.min(z, 1) * 0.5);
      ctx.translate(x + 1.5 + z * 9, y + 2.5 + z * 13); ctx.rotate(rot);
      ctx.drawImage(s.shadow, -w / 2 - 8 * sc, -h / 2 - 8 * sc, w + 16 * sc, h + 16 * sc);
      ctx.restore();
      ctx.save();
      ctx.globalAlpha = 1;
      ctx.translate(x, y - z * 8); ctx.rotate(rot);
      ctx.drawImage(s.img, -w / 2, -h / 2, w, h);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  // while the film plays the desk is calm; when the kitchen has risen, a wave runs out of the catalogue
  if (!wait) burst();
  return { burst };
}
