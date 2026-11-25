// Sawdust swarm for the home hero (after reactbits' Swarm Cursor, written fresh for AUX): ~700 specks of
// sawdust and small wood chips swirl round the pointer like a fluid, stretch into streaks when it moves fast,
// circle a hovered button, roam round the cabinet when the pointer rests, and scatter on a click.
// Drawn on one fixed 2D canvas over the hero only.
const TAU = Math.PI * 2;
const COLORS = ['#c79a66', '#a8784a', '#e2c093', '#8a5e38', '#d8b07c', '#b98a58', '#efd3a8'];

export function startSwarm({ canvas, area, home, targets = 'a, button', wait = false }) {
  const ctx = canvas.getContext('2d');
  const N = 700;
  const P = Array.from({ length: N }, (_, i) => {
    const r = Math.random();
    return {
      x: 0, y: 0, vx: 0, vy: 0,
      rr: Math.sqrt(Math.random()),            // where in the cloud it sits (0 centre, 1 rim)
      th: Math.random() * TAU,                 // its angle round the anchor
      w: 0.6 + Math.random() * 1.4,            // how fast it swirls
      k: 6 + Math.random() * 10,               // how eagerly it follows
      size: r < 0.72 ? 1 + Math.random() * 1.8 : r < 0.94 ? 2.4 + Math.random() * 2.6 : 4 + Math.random() * 3,
      shape: r < 0.72 ? 0 : r < 0.94 ? 1 : 2,  // dust dot, chip, sliver
      color: COLORS[i % COLORS.length],
      a: 0.45 + Math.random() * 0.5,
      spin: Math.random() * TAU,
    };
  });
  let vw = 1, vh = 1, dpr = 1;
  const resize = () => {
    dpr = Math.min(devicePixelRatio || 1, 1.75);
    vw = innerWidth; vh = innerHeight;
    canvas.width = Math.round(vw * dpr); canvas.height = Math.round(vh * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  resize();
  addEventListener('resize', resize);

  // pointer in page coordinates; anchor = where the cloud gathers
  let pointer = null, lastMove = 0;
  const anchor = { x: 0, y: 0, mx: 0, my: 0, lx: 0, ly: 0 };
  let ring = null; // a hovered button: the cloud runs round its edge
  addEventListener('pointermove', (e) => {
    pointer = { x: e.clientX, y: e.clientY + scrollY }; lastMove = performance.now();
    const t = (e.target instanceof Element) ? e.target.closest(targets) : null;
    ring = t && area.contains(t) ? t : null;
  }, { passive: true });
  document.addEventListener('pointerleave', () => { pointer = null; ring = null; });
  addEventListener('pointerdown', (e) => {
    if (!area.contains(e.target)) return;
    const x = e.clientX, y = e.clientY + scrollY;
    for (const p of P) { // scatter
      const dx = p.x - x, dy = p.y - y, d = Math.hypot(dx, dy) + 1;
      const f = 900 * Math.exp(-d / 220);
      p.vx += (dx / d) * f; p.vy += (dy / d) * f;
    }
  });

  // start: the dust bursts out of the cabinet (while the cabinet assembles, it drifts in from the edges and
  // bursts once the last part snaps in: wait = true, then burst())
  const burst = () => {
    const h = home();
    // it puffs out of the joints, round the cabinet's outline
    for (const p of P) { const a = Math.random() * TAU, s = 80 + Math.random() * 520; p.x = h.x + Math.cos(a) * h.r * 0.62; p.y = h.y + Math.sin(a) * h.r * 0.72; p.vx = Math.cos(a) * s; p.vy = Math.sin(a) * s - 120; }
  };
  if (wait) {
    const ar0 = area.getBoundingClientRect();
    for (const p of P) {
      const a = Math.random() * TAU, r = 0.6 + Math.random() * 0.5;
      p.x = ar0.left + ar0.width / 2 + Math.cos(a) * ar0.width * r; p.y = ar0.top + scrollY + ar0.height / 2 + Math.sin(a) * ar0.height * r;
    }
  } else burst();

  let last = performance.now(), raf = 0, time = 0;
  const noise = (x, y, t) => [ // a smooth swirling field (curl of two sines), gives the dust its drift
    -Math.sin(x * 0.011 + t) * Math.sin(y * 0.012 - t * 0.8) + Math.cos(y * 0.019 + t * 1.2) * Math.cos(x * 0.014 - 0.7),
    -(Math.cos(x * 0.011 + t) * Math.cos(y * 0.012 - t * 0.8) - 0.8 * Math.sin(y * 0.019 + t * 1.2) * Math.sin(x * 0.014 - 0.7)),
  ];

  function frame(now) {
    raf = 0;
    const dt = Math.min(0.05, (now - last) / 1000) || 0.016; last = now; time += dt;
    const sy = scrollY;
    const ar = area.getBoundingClientRect();
    const visible = ar.bottom > -100 && ar.top < vh + 100;
    ctx.clearRect(0, 0, vw, vh);
    if (!visible) { raf = requestAnimationFrame(frame); return; }

    // where the cloud gathers: the pointer, a hovered button, or round the cabinet when the pointer rests
    const h = home();
    const resting = !pointer || now - lastMove > 2400 || pointer.y - sy > ar.bottom;
    let ax, ay, spread = 110, rect = null;
    if (ring) { const b = ring.getBoundingClientRect(); rect = { x: b.left + b.width / 2, y: b.top + b.height / 2 + sy, hx: b.width / 2 + 10, hy: b.height / 2 + 10 }; ax = rect.x; ay = rect.y; }
    else if (!resting) { ax = pointer.x; ay = pointer.y; }
    else { ax = h.x + Math.sin(time * 0.35) * h.r * 0.08; ay = h.y + Math.sin(time * 0.47 + 1.3) * h.r * 0.06; spread = h.r * 1.05; }
    anchor.mx += ((ax - anchor.lx) / dt - anchor.mx) * Math.min(1, dt * 12);
    anchor.my += ((ay - anchor.ly) / dt - anchor.my) * Math.min(1, dt * 12);
    anchor.lx = ax; anchor.ly = ay;

    for (const p of P) {
      p.th += p.w * dt * (resting ? 0.5 : 1.1);
      let tx, ty;
      if (rect) { // run round the button's edge
        const c = Math.cos(p.th), s = Math.sin(p.th), k = 1 / Math.max(Math.abs(c) / rect.hx, Math.abs(s) / rect.hy);
        tx = rect.x + c * (k + p.rr * 14); ty = rect.y + s * (k + p.rr * 14);
      } else {
        // round the pointer a full cloud; round the resting cabinet a ring, so the cabinet stays clear
        const rad = resting && !ring ? (0.78 + 0.4 * p.rr) * spread : p.rr * spread;
        tx = ax + Math.cos(p.th) * rad; ty = ay + Math.sin(p.th) * rad * 0.8;
      }
      const [nx, ny] = noise(p.x, p.y, time * 0.6);
      p.vx += ((tx - p.x) * p.k + nx * 160 + anchor.mx * 0.04) * dt;
      p.vy += ((ty - p.y) * p.k + ny * 160 + anchor.my * 0.04 + 6) * dt;
      const damp = Math.exp(-dt * 3.2);
      p.vx *= damp; p.vy *= damp;
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.spin += dt * (2 + Math.hypot(p.vx, p.vy) * 0.01);

      // draw: dust as dots, chips as small turning squares, slivers as streaks; fast ones stretch
      const x = p.x, y = p.y - sy;
      if (y < -20 || y > vh + 20) continue;
      const speed = Math.hypot(p.vx, p.vy);
      const stretch = Math.min(24, speed * 0.035);
      ctx.globalAlpha = p.a;
      ctx.fillStyle = ctx.strokeStyle = p.color;
      if (p.shape === 1) {
        ctx.save(); ctx.translate(x, y); ctx.rotate(p.spin);
        ctx.fillRect(-p.size / 2, -p.size * 0.32, p.size, p.size * 0.64);
        ctx.restore();
      } else if (stretch > 1.2 || p.shape === 2) {
        const ux = speed ? p.vx / speed : 1, uy = speed ? p.vy / speed : 0;
        const len = p.shape === 2 ? Math.max(p.size * 2.2, stretch * 1.2) : stretch;
        ctx.lineWidth = p.shape === 2 ? p.size * 0.45 : p.size;
        ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(x - ux * len, y - uy * len); ctx.lineTo(x, y); ctx.stroke();
      } else {
        ctx.beginPath(); ctx.arc(x, y, p.size / 2, 0, TAU); ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
    raf = requestAnimationFrame(frame);
  }
  raf = requestAnimationFrame(frame);
  return { burst };
}
