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

// where the upper cabinets are: in the film's last frame (720x1280) and in the project photo (1200x800)
const FILM = [720, 1280];
const MINI = [[97, 448], [390, 428], [390, 537], [97, 582]];
const SLOT = [[378, 222], [823, 222], [823, 362], [378, 362]];
const rectPts = ([x0, y0, x1, y1]) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];

export function startCatalogue({ film, video, after, unit, empty, photo, travel }) {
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
  const finishFilm = () => { if (ended) return; ended = true; if (video.duration && video.currentTime < video.duration - 0.05) { video.pause(); video.currentTime = video.duration; } request(); };
  video.addEventListener('ended', () => { ended = true; request(); });

  // draw frame i, cross-faded toward frame j by t (adjacent frames, or the two closed poses of the two clips)
  function drawPair(i, j, t) {
    const ok = (k) => k >= 0 && k < meta.n && imgs[k] && imgs[k].complete && imgs[k].naturalWidth > 0;
    const near = (k) => { for (let d = 0; d < meta.n; d++) { if (ok(k - d)) return k - d; if (ok(k + d)) return k + d; } return -1; };
    if (!ok(i)) { i = near(i); }
    if (i < 0) return;
    if (!ok(j)) { j = i; t = 0; }
    const key = i + ':' + j + ':' + t.toFixed(2);
    if (key === drawn) return;
    ctx.clearRect(0, 0, unit.width, unit.height);
    ctx.globalAlpha = 1; ctx.drawImage(imgs[i], 0, 0);
    if (t > 0.01 && j !== i) { ctx.globalAlpha = t; ctx.drawImage(imgs[j], 0, 0); ctx.globalAlpha = 1; }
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

    let Q, ref, show, wall;
    if (hv > 0) {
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
      // the travel: closed, turning to the front on the way, lifted a little in the middle
      const t = clamp(sv / sD);
      const f = play(cum, M.turn0, M.turn1, (t - 0.12) / 0.8);
      draw(f);
      const tt = (cumAt(cum, f) - cum[M.turn0]) / (cum[M.turn1] - cum[M.turn0]);
      ref = first.map((v, k) => lerp(v, last[k], clamp(tt)));
      Q = grow(mix(A, quad, t), 1 + 0.45 * Math.sin(Math.PI * smooth(t)));
      // shows once the film is over and the page moves; melts into the photo when it lands
      show = ended ? lift * (1 - smooth((sv - (sD - 30)) / 30)) : 0;
      wall = show;
    }
    unit.style.transform = homography(rectPts(ref), Q);
    unit.style.opacity = String(show);
    // the photo's wall is empty while the unit is away from it
    empty.style.opacity = String(wall);
    const xs = Q.map((p) => p[0]), ys = Q.map((p) => p[1]);
    box = { l: Math.min(...xs), r: Math.max(...xs), t: Math.min(...ys), b: Math.max(...ys) };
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
      load(m.marks.turn0); load(m.n - 1);
      // the rest while the film plays (or as soon as the page moves): the travel's turn first, then the doors
      let started = false;
      const rest = () => {
        if (started) return; started = true;
        const order = [];
        for (let i = m.marks.turn0; i < m.n; i++) order.push(i);
        for (let i = 0; i <= m.marks.open1; i++) order.push(i);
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
  return { request, home: () => { const r = film.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + scrollY + r.height * 0.55, r: Math.max(r.width, r.height) * 0.62 }; } };
}
