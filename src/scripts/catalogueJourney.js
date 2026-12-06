// Home hero film (Mina 2026-11-26, after a pop-up catalogue reel; made in Google Flow): the black catalogue
// «کاتالوگ پروژه‌های آکس چوب» opens and project AUX507's kitchen rises out of its pages. Scrolling, the kitchen's
// upper-cabinet unit lifts out of the miniature (the film's last frame crossfades to the same frame without it),
// travels closed down to section 2, turning to the front on the way, and lands on the empty wall of the same
// project's photo, which then shows its cabinets again. Pointing at the cabinets there brings the unit out of the
// wall: it grows, turns and opens its doors, and the stocked shelves slide out like a supermarket shelf; it goes
// back in when the pointer leaves. Keyed frames in /home/unit/; one canvas, placed with a CSS matrix3d (a homography).
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (t) => { t = clamp(t); return t * t * (3 - 2 * t); };

function homography(src, dst) {
  const A = [], b = [];
  for (let i = 0; i < 4; i++) {
    const [x, y] = src[i], [X, Y] = dst[i];
    A.push([x, y, 1, 0, 0, 0, -X * x, -X * y]); b.push(X);
    A.push([0, 0, 0, x, y, 1, -Y * x, -Y * y]); b.push(Y);
  }
  for (let c = 0; c < 8; c++) {
    let p = c;
    for (let r = c + 1; r < 8; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
    [A[c], A[p]] = [A[p], A[c]]; [b[c], b[p]] = [b[p], b[c]];
    for (let r = 0; r < 8; r++) {
      if (r === c) continue;
      const f = A[r][c] / A[c][c];
      for (let k = c; k < 8; k++) A[r][k] -= f * A[c][k];
      b[r] -= f * b[c];
    }
  }
  const h = b.map((v, i) => v / A[i][i]);
  return `matrix3d(${h[0]},${h[3]},0,${h[6]},${h[1]},${h[4]},0,${h[7]},0,0,1,0,${h[2]},${h[5]},0,1)`;
}

// where the upper cabinets are: in the film's last frame (1376x768, the Flow films of 2026-12-06; the kitchen is seen
// from the front) and in the project photo (1200x800)
const FILM = [1376, 768];
const MINI = [[304, 211], [575, 211], [575, 340], [304, 340]];
const SLOT = [[378, 222], [823, 222], [823, 362], [378, 362]];
const rectPts = ([x0, y0, x1, y1]) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];

export function startCatalogue({ film, video, after, unit, fx, empty, photo, travel }) {
  const ctx = unit.getContext('2d');
  const filmPoint = () => {
    const r = film.getBoundingClientRect();
    const s = Math.max(r.width / FILM[0], r.height / FILM[1]);
    const dx = (r.width - FILM[0] * s) / 2, dy = (r.height - FILM[1] * s) / 2;
    return ([x, y]) => [r.left + dx + x * s, r.top + dy + y * s];
  };
  const photoQuad = () => {
    const r = photo.getBoundingClientRect(), nw = photo.naturalWidth || 1200, nh = photo.naturalHeight || 800;
    const s = Math.max(r.width / nw, r.height / nh), dx = (r.width - nw * s) / 2, dy = (r.height - nh * s) / 2;
    return SLOT.map(([x, y]) => [r.left + dx + x * s, r.top + dy + y * s]);
  };
  const fit = (ref, cx, cy, w) => { // the frame's reference rectangle, centred at (cx, cy), w wide
    const [x0, y0, x1, y1] = ref, k = w / (x1 - x0), h = (y1 - y0) * k;
    return [[cx - w / 2, cy - h / 2], [cx + w / 2, cy - h / 2], [cx + w / 2, cy + h / 2], [cx - w / 2, cy + h / 2]];
  };
  const mix = (P, R, t) => P.map((p, i) => [lerp(p[0], R[i][0], smooth(t)), lerp(p[1], R[i][1], smooth(t))]);
  const grow = (P, k) => { // scale a quad about its centre
    const cx = P.reduce((s, p) => s + p[0], 0) / 4, cy = P.reduce((s, p) => s + p[1], 0) / 4;
    return P.map(([x, y]) => [cx + (x - cx) * k, cy + (y - cy) * k]);
  };
  // frames between a and b at an even visible speed (cum: the frames' cumulative visible change, from unit.json)
  const cumAt = (cum, f) => { const i = Math.floor(f), j = Math.min(cum.length - 1, i + 1); return lerp(cum[i], cum[j], f - i); };
  const play = (cum, a, b, t) => {
    const c = lerp(cumAt(cum, a), cumAt(cum, b), clamp(t)), lo = Math.min(a, b), hi = Math.max(a, b);
    for (let i = lo; i < hi; i++) {
      if ((cum[i + 1] - c) * (cum[i] - c) <= 0) return clamp(i + (c - cum[i]) / Math.max(1e-6, cum[i + 1] - cum[i]), lo, hi);
    }
    return t < 0.5 ? a : b;
  };

  let meta = null, imgs = [], drawn = '', ended = false, raf = 0, sv = null, then = 0;
  let hv = 0, want = 0, px = -1, py = -1, box = null; // hover: progress 0..1, its target, the pointer, the unit's box

  // Round the unit on its way (Mina 2026-11-26: "raw and empty mid-way"): a warm glow and a lift shadow behind it,
  // a blueprint (dot grid, corner marks, dimension lines) drawn in round it and gone before it lands, small glass
  // labels beside it (Mina 2026-12-06, in place of the falling wood shavings), and a light sweep across
  // its doors (drawn into the unit's own canvas).
  const fc = fx ? fx.getContext('2d') : null;
  let fw = 0, fh = 0, sheenAt = -1;
  const fxSize = () => { if (!fc) return; const d = Math.min(devicePixelRatio || 1, 2); fw = innerWidth; fh = innerHeight; fx.width = Math.round(fw * d); fx.height = Math.round(fh * d); fc.setTransform(d, 0, 0, d, 0, 0); };
  fxSize();
  addEventListener('resize', fxSize);
  const line = (pts) => { fc.beginPath(); fc.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) fc.lineTo(pts[i], pts[i + 1]); fc.stroke(); };
  function blueprint(b, a) {
    const m = 14, l = b.l - m, r = b.r + m, tp = b.t - m, bt = b.b + m, w = r - l, h = bt - tp, cx = (l + r) / 2, cy = (tp + bt) / 2;
    const ink = (al) => `rgba(84, 114, 49, ${al * a})`;
    fc.save();
    // blueprint paper: a dot grid round it, fading out at the edge
    fc.fillStyle = ink(0.4);
    for (let x = Math.round((l - 60) / 18) * 18; x <= r + 60; x += 18) {
      for (let y = Math.round((tp - 44) / 18) * 18; y <= bt + 44; y += 18) {
        if (Math.hypot((x - cx) / (w * 0.66), (y - cy) / (h * 0.8)) < 1) fc.fillRect(x - 0.8, y - 0.8, 1.6, 1.6);
      }
    }
    fc.strokeStyle = ink(0.85); fc.lineWidth = 1.3; fc.lineCap = 'round'; fc.lineJoin = 'round';
    const k = Math.min(20, w * 0.07);
    line([l, tp + k, l, tp, l + k, tp]); line([r - k, tp, r, tp, r, tp + k]); line([r, bt - k, r, bt, r - k, bt]); line([l + k, bt, l, bt, l, bt - k]);
    // dimension lines, drawn in: across under it and up its side, arrowheads once complete
    const q = clamp(a * 1.3), y = bt + 16, x = l - 16, ah = 5;
    line([l, bt + 4, l, y + 6]); line([r, bt + 4, r, y + 6]); line([l, y, l + w * q, y]);
    line([l - 4, tp, x - 6, tp]); line([l - 4, bt, x - 6, bt]); line([x, bt, x, bt - h * q]);
    if (q > 0.98) {
      line([l + ah, y - ah * 0.6, l, y, l + ah, y + ah * 0.6]); line([r - ah, y - ah * 0.6, r, y, r - ah, y + ah * 0.6]);
      line([x - ah * 0.6, bt - ah, x, bt, x + ah * 0.6, bt - ah]); line([x - ah * 0.6, tp + ah, x, tp, x + ah * 0.6, tp + ah]);
    }
    fc.setLineDash([4, 5]); fc.strokeStyle = ink(0.45); line([cx, tp - 12, cx, tp - 12 + (h + 24) * q]);
    fc.restore();
  }
  // the labels: small glass tags (.cj__tag in CatalogueJourney.astro, AUX's own words) that come in one after another
  // on its way, each on a thin leader line from a point on the unit (data-u/v: across/down the unit; data-dx/dy: where
  // the line ends; data-in/out: when, as travel progress) and go before it lands
  const tags = [...unit.parentElement.querySelectorAll('.cj__tag')].map((el) => ({ el, u: +el.dataset.u, v: +el.dataset.v, dx: +el.dataset.dx, dy: +el.dataset.dy, a: +el.dataset.in, z: +el.dataset.out, w: 0, h: 0, k: 0, line: null }));
  for (const g of tags) g.el.classList.toggle('cj__tag--r', g.dx >= 0);
  const onQuad = (Q, u, v) => {
    const tx = lerp(Q[0][0], Q[1][0], u), ty = lerp(Q[0][1], Q[1][1], u), bx = lerp(Q[3][0], Q[2][0], u), by = lerp(Q[3][1], Q[2][1], u);
    return [lerp(tx, bx, v), lerp(ty, by, v)];
  };
  function placeTags(Q, t, vis) {
    for (const g of tags) {
      const k = vis * smooth((t - g.a) / 0.06) * (1 - smooth((t - g.z + 0.06) / 0.06));
      if (k < 0.01) { if (g.k) { g.el.style.opacity = '0'; g.k = 0; g.line = null; } continue; }
      if (!g.w) { g.w = g.el.offsetWidth; g.h = g.el.offsetHeight; }
      const [ax, ay] = onQuad(Q, g.u, g.v), lx = ax + g.dx, ly = ay + g.dy;
      const x = g.dx >= 0 ? lx : lx - g.w, y = ly - g.h / 2 + (1 - k) * 8; // the line meets the tag's near end
      g.el.style.opacity = String(k);
      g.el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) scale(${(0.92 + 0.08 * k).toFixed(3)})`;
      g.k = k; g.line = [ax, ay, lx, ly + (1 - k) * 8];
    }
  }
  function leaders() {
    fc.save(); fc.lineCap = 'round';
    for (const g of tags) {
      if (!g.line) continue;
      const [ax, ay, lx, ly] = g.line, e = [lerp(ax, lx, clamp(g.k * 1.4)), lerp(ay, ly, clamp(g.k * 1.4))]; // drawn out from the unit
      fc.strokeStyle = `rgba(255, 255, 255, ${0.55 * g.k})`; fc.lineWidth = 3; line([ax, ay, e[0], e[1]]);
      fc.strokeStyle = `rgba(84, 114, 49, ${0.95 * g.k})`; fc.lineWidth = 1.2; line([ax, ay, e[0], e[1]]);
      fc.beginPath(); fc.arc(ax, ay, 3.5, 0, Math.PI * 2); fc.fillStyle = `rgba(255, 255, 255, ${g.k})`; fc.fill();
      fc.lineWidth = 1.5; fc.strokeStyle = `rgba(84, 114, 49, ${g.k})`; fc.stroke();
    }
    fc.restore();
  }
  function fxDraw(b, mid, t) {
    if (!fc) return;
    fc.clearRect(0, 0, fw, fh);
    leaders();
    if (!b) return;
    const cx = (b.l + b.r) / 2, cy = (b.t + b.b) / 2, w = b.r - b.l;
    if (mid > 0.01) {
      const g = fc.createRadialGradient(cx, cy, 0, cx, cy, w * 0.8);
      g.addColorStop(0, `rgba(244, 222, 180, ${0.5 * mid})`); g.addColorStop(0.55, `rgba(244, 222, 180, ${0.18 * mid})`); g.addColorStop(1, 'rgba(244, 222, 180, 0)');
      fc.fillStyle = g; fc.fillRect(cx - w, cy - w, w * 2, w * 2);
      fc.save(); fc.translate(cx, b.b + 12 + 30 * mid); fc.scale(1, 0.16);
      const sg = fc.createRadialGradient(0, 0, 0, 0, 0, w * 0.5);
      sg.addColorStop(0, `rgba(48, 36, 24, ${0.32 * mid})`); sg.addColorStop(1, 'rgba(48, 36, 24, 0)');
      fc.fillStyle = sg; fc.fillRect(-w, -w, w * 2, w * 2); fc.restore();
      const bp = smooth((t - 0.06) / 0.28) * (1 - smooth((t - 0.7) / 0.2));
      if (bp > 0.01) blueprint(b, bp);
    }
  }
  const finishFilm = () => { if (ended) return; ended = true; if (video.duration && video.currentTime < video.duration - 0.05) { video.pause(); video.currentTime = video.duration; } request(); };
  video.addEventListener('ended', () => { ended = true; request(); });

  // draw frame i, cross-faded toward frame j by t (adjacent frames, or the two closed poses of the two clips)
  function drawPair(i, j, t) {
    const ok = (k) => k >= 0 && k < meta.n && imgs[k] && imgs[k].complete && imgs[k].naturalWidth > 0;
    const near = (k) => { for (let d = 0; d < meta.n; d++) { if (ok(k - d)) return k - d; if (ok(k + d)) return k + d; } return -1; };
    if (!ok(i)) { i = near(i); }
    if (i < 0) return;
    if (!ok(j)) { j = i; t = 0; }
    const key = i + ':' + j + ':' + t.toFixed(2) + ':' + sheenAt.toFixed(2);
    if (key === drawn) return;
    ctx.clearRect(0, 0, unit.width, unit.height);
    ctx.globalAlpha = 1; ctx.drawImage(imgs[i], 0, 0);
    if (t > 0.01 && j !== i) { ctx.globalAlpha = t; ctx.drawImage(imgs[j], 0, 0); ctx.globalAlpha = 1; }
    // a band of light sweeping across the doors, only on the unit itself
    if (sheenAt >= 0 && sheenAt <= 1) {
      const W = unit.width, H = unit.height, x = -0.4 * W + sheenAt * 1.8 * W;
      const g = ctx.createLinearGradient(x - W * 0.12, 0, x + W * 0.12, H * 0.3);
      g.addColorStop(0, 'rgba(255, 255, 255, 0)'); g.addColorStop(0.5, 'rgba(255, 255, 255, 0.55)'); g.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.globalCompositeOperation = 'source-atop'; ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); ctx.globalCompositeOperation = 'source-over';
    }
    drawn = key;
  }
  const draw = (f) => { const i = Math.floor(f); drawPair(i, Math.min(meta.n - 1, i + 1), f - i); };

  function update(now = performance.now()) {
    raf = 0;
    const sy = scrollY, vh = innerHeight;
    // the journey follows the scroll with a little inertia (sv), so one wheel notch never jumps a run of frames;
    // where things are on screen always comes from the real scroll
    const dt = then ? Math.min(0.1, Math.max(0, now - then) / 1000) : 0.1; then = now;
    if (sv === null || Math.abs(sy - sv) > vh * 1.5) sv = sy; else sv += (sy - sv) * (1 - Math.exp(-dt * 12));
    if (Math.abs(sy - sv) < 0.5) sv = sy; else request();
    const lift = smooth(sv / 90);
    if (sy > 4 && !ended) finishFilm();
    after.style.opacity = String(travel && ended ? lift : 0);
    if (!travel || !meta) return;

    const M = meta.marks, cum = meta.cum, first = meta.bbox[0], last = meta.bbox[meta.n - 1];
    const wide = meta.bbox.reduce((m, b) => Math.max(m, b[2] - b[0]), 0);
    const A = MINI.map(filmPoint());
    const quad = photoQuad();
    const scy = (quad[0][1] + quad[2][1]) / 2;
    // it lands when the photo's wall is a little above the middle of the screen
    const sD = Math.max(260, scy + sy - vh * 0.42);
    const landed = ended && sv >= sD - 2;

    // hover: only once it has landed; eases out of the wall in ~1.4 s, back in ~0.9 s
    if (!landed) { want = 0; hv = 0; }
    else if (hv !== want) {
      hv = want > hv ? Math.min(want, hv + dt / 1.4) : Math.max(want, hv - dt / 0.9);
      request();
    }

    let Q, ref, show, wall, mid = 0, tr = 0;
    if (hv > 0) {
      sheenAt = -1;
      // out of the wall: turn from the front back to the side (the travel's frames backwards), then the doors open
      const T = 0.32, X = 0.06; // the turn, then a short cross-fade between the two clips' closed poses, then the doors
      let tt;
      if (hv < T) { const f = play(cum, M.turn1, M.turn0, hv / T); draw(f); tt = (cumAt(cum, f) - cum[M.turn0]) / (cum[M.turn1] - cum[M.turn0]); }
      else if (hv < T + X) { drawPair(M.turn0, 0, (hv - T) / X); tt = 0; }
      else { draw(play(cum, 0, M.open1, (hv - T - X) / (1 - T - X))); tt = 0; }
      ref = first.map((v, k) => lerp(v, last[k], clamp(tt)));
      const pr = photo.getBoundingClientRect();
      const k = Math.min(pr.width * 1.15, 460) / wide; // the open unit about as wide as the photo
      const P = fit(ref, (quad[0][0] + quad[1][0]) / 2, scy - 6, (ref[2] - ref[0]) * k);
      Q = mix(quad, P, hv / T);
      show = 1; wall = 1;
    } else {
      // the travel (Mina 2026-11-29): its doors open as it leaves the film (fully open over the desk), stay open past
      // the stories, close just above the project photo, then it turns to the front as it goes in; lifted a little in
      // the middle
      const t = clamp(sv / sD);
      tr = t;
      sheenAt = t > 0.3 && t < 0.62 ? (t - 0.3) / 0.32 : -1;
      const O0 = 0.14, O1 = 0.3, H1 = 0.58, C1 = 0.75, X = 0.02, T1 = 0.97; // open over the desk, closed just above the photo (Mina 2026-11-29)
      // the film's kitchen is seen from the front (2026-12-06): it leaves from the front, turns to the side (the turn's
      // frames backwards), then the two clips' closed poses cross-fade and the doors open
      const F0 = 0.04, F1 = 0.12;
      let tt = 0;
      if (t < F1) { const f = play(cum, M.turn1, M.turn0, (t - F0) / (F1 - F0)); draw(f); tt = (cumAt(cum, f) - cum[M.turn0]) / (cum[M.turn1] - cum[M.turn0]); }
      else if (t < O0) drawPair(M.turn0, 0, (t - F1) / (O0 - F1));
      else if (t < O1) draw(play(cum, 0, M.open1, (t - O0) / (O1 - O0)));
      else if (t < H1) draw(M.open1);
      else if (t < C1) draw(play(cum, M.open1, 0, (t - H1) / (C1 - H1)));
      else if (t < C1 + X) drawPair(0, M.turn0, (t - C1) / X); // the two clips' closed poses, cross-faded
      else {
        const f = play(cum, M.turn0, M.turn1, (t - C1 - X) / (T1 - C1 - X));
        draw(f);
        tt = (cumAt(cum, f) - cum[M.turn0]) / (cum[M.turn1] - cum[M.turn0]);
      }
      ref = first.map((v, k) => lerp(v, last[k], clamp(tt)));
      Q = grow(mix(A, quad, t), 1 + 0.45 * Math.sin(Math.PI * smooth(t)));
      // shows once the film is over and the page moves; melts into the photo when it lands
      show = ended ? lift * (1 - smooth((sv - (sD - 30)) / 30)) : 0;
      wall = show;
      mid = ended ? Math.sin(Math.PI * smooth(t)) * show : 0;
    }
    unit.style.transform = homography(rectPts(ref), Q);
    unit.style.opacity = String(show);
    // the photo's wall is empty while the unit is away from it
    empty.style.opacity = String(wall);
    const xs = Q.map((p) => p[0]), ys = Q.map((p) => p[1]);
    box = { l: Math.min(...xs), r: Math.max(...xs), t: Math.min(...ys), b: Math.max(...ys) };
    placeTags(Q, tr, hv > 0 ? 0 : show);
    fxDraw(hv > 0 || !show ? null : box, mid, tr);
    hit();
  }
  const request = () => { if (!raf) raf = requestAnimationFrame(update); };

  // is the pointer on the cabinets in the photo (or on the unit while it is out)?
  function hit() {
    if (px < 0 || !meta) return;
    const q = photoQuad(), pad = 14;
    const onSlot = px > q[0][0] - pad && px < q[1][0] + pad && py > q[0][1] - pad && py < q[2][1] + pad;
    const onUnit = hv > 0 && box && px > box.l && px < box.r && py > box.t && py < box.b;
    const w = onSlot || onUnit ? 1 : 0;
    if (w !== want) { want = w; request(); }
  }

  if (travel) {
    fetch('/home/unit/unit.json').then((r) => r.json()).then((m) => {
      meta = m;
      unit.width = m.w; unit.height = m.h;
      unit.style.width = `${m.w}px`; unit.style.height = `${m.h}px`;
      const load = (i) => { if (imgs[i]) return; const im = new Image(); im.decoding = 'async'; im.src = `/home/unit/u${String(i).padStart(3, '0')}.webp`; im.onload = () => { drawn = ''; request(); }; imgs[i] = im; };
      load(0); load(m.marks.turn0); load(m.n - 1);
      // the rest while the film plays (or as soon as the page moves): the doors first (they open as it leaves the
      // film), then the turn
      let started = false;
      const rest = () => {
        if (started) return; started = true;
        const order = [];
        for (let i = 0; i <= m.marks.open1; i++) order.push(i);
        for (let i = m.marks.turn0; i < m.n; i++) order.push(i);
        let k = 0;
        const next = () => { for (let c = 0; c < 6 && k < order.length; c++) load(order[k++]); if (k < order.length) setTimeout(next, 80); };
        next();
      };
      video.addEventListener('ended', rest, { once: true });
      addEventListener('scroll', rest, { once: true, passive: true });
      setTimeout(rest, 1500);
      if (video.ended) rest();
      request();
    }).catch((e) => console.error('unit', e));
    addEventListener('pointermove', (e) => { px = e.clientX; py = e.clientY; hit(); }, { passive: true });
    document.documentElement.addEventListener('pointerleave', () => { px = py = -1; if (want) { want = 0; request(); } });
  }
  addEventListener('scroll', () => { request(); }, { passive: true });
  addEventListener('resize', request);
  photo.addEventListener('load', request);
  request();
  return {
    request,
  };
}
