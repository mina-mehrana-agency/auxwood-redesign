// Home hero film (Mina 2026-11-26, after a pop-up catalogue reel; made in Google Flow): the black catalogue
// «کاتالوگ پروژه‌های آکس چوب» opens and project AUX507's kitchen rises out of its pages. Scrolling, the kitchen's
// upper-cabinet unit lifts out of the miniature (the film's last frame crossfades to the same frame without it),
// opens fully as it comes down into the short stage at the top of section 2 (the stocked shelves slide out like
// a supermarket shelf), stays open in the middle of the screen over the first row of cards, closes over the second,
// turns to the front slowly above section 3 (keyed frames in /home/unit/, played by scroll) and lands on the empty
// wall of the same project's photo, which then shows its cabinets again. One canvas, placed with a CSS matrix3d
// (a homography) every frame.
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

export function startCatalogue({ film, video, after, unit, empty, stage, cards = [], photo, travel }) {
  const ctx = unit.getContext('2d');
  const pageRect = (el) => { const r = el.getBoundingClientRect(); return { x: r.left, y: r.top + scrollY, w: r.width, h: r.height }; };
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

  // scroll -> frame: [scroll, frame] stops; between two stops the frames play at an even visible speed (cum is the
  // frames' cumulative visible change, from unit.json), so a slow turn stays slow and still stretches are skipped
  const cumAt = (cum, f) => { const i = Math.floor(f), j = Math.min(cum.length - 1, i + 1); return lerp(cum[i], cum[j], f - i); };
  const frameAt = (cum, c, a, b) => {
    for (let i = Math.floor(a); i < Math.ceil(b); i++) {
      if (cum[i + 1] >= c) return clamp(i + (c - cum[i]) / Math.max(1e-6, cum[i + 1] - cum[i]), a, b);
    }
    return b;
  };
  const at = (stops, s, cum) => {
    for (let i = 1; i < stops.length; i++) stops[i][0] = Math.max(stops[i][0], stops[i - 1][0] + 1);
    if (s <= stops[0][0]) return stops[0][1];
    for (let i = 1; i < stops.length; i++) {
      const [s1, f1] = stops[i];
      if (s > s1) continue;
      const [s0, f0] = stops[i - 1];
      if (f0 === f1) return f0;
      const c = lerp(cumAt(cum, f0), cumAt(cum, f1), clamp((s - s0) / (s1 - s0)));
      return frameAt(cum, c, f0, f1);
    }
    return stops[stops.length - 1][1];
  };

  let meta = null, imgs = [], drawn = '', ended = false, raf = 0, sv = null, then = 0;
  const finishFilm = () => { if (ended) return; ended = true; if (video.duration && video.currentTime < video.duration - 0.05) { video.pause(); video.currentTime = video.duration; } request(); };
  video.addEventListener('ended', () => { ended = true; request(); });

  function draw(f) { // f: 0..n-1, fractional: cross-fade the two frames either side
    const ok = (k) => k >= 0 && k < meta.n && imgs[k] && imgs[k].complete && imgs[k].naturalWidth > 0;
    const near = (k) => { for (let d = 0; d < meta.n; d++) { if (ok(k - d)) return k - d; if (ok(k + d)) return k + d; } return -1; };
    let i = Math.floor(f), j = Math.min(meta.n - 1, i + 1), t = f - i;
    if (!ok(i)) { i = near(Math.round(f)); j = i; t = 0; }
    if (i < 0) return;
    if (!ok(j)) { j = i; t = 0; }
    const key = i + ':' + j + ':' + t.toFixed(2);
    if (key === drawn) return;
    const a = imgs[i], b = imgs[j];
    ctx.clearRect(0, 0, unit.width, unit.height);
    ctx.globalAlpha = 1; ctx.drawImage(a, 0, 0);
    if (t > 0.01 && b && b.complete && j !== i) { ctx.globalAlpha = t; ctx.drawImage(b, 0, 0); ctx.globalAlpha = 1; }
    drawn = key;
  }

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

    const M = meta.marks, n = meta.n, first = meta.bbox[0], last = meta.bbox[n - 1];
    const wide = meta.bbox.reduce((m, b) => Math.max(m, b[2] - b[0]), 0);
    // 1 hero: the unit sits exactly where the miniature's cabinets are
    const A = MINI.map(filmPoint());
    // where things are, as the scroll that brings them to the middle of the screen:
    // the short stage at the top of section 2, the first and the last row of cards, the top of section 3, the photo
    const centred = (y) => y - vh / 2;
    const st = pageRect(stage);
    const mid = st.y + st.h / 2;
    const p0 = centred(mid);
    const rows = cards.map((c) => pageRect(c)).sort((a, b) => a.y - b.y);
    const r1 = rows.length ? centred(rows[0].y + rows[0].h / 2) : p0 + vh * 0.4;
    const r2 = rows.length ? centred(rows[rows.length - 1].y + rows[rows.length - 1].h / 2) : r1 + vh * 0.3;
    const quad = photoQuad();
    const scy = (quad[0][1] + quad[2][1]) / 2;
    const sS = centred(scy + sy);
    // it arrives at the stage, then its centre stays in the middle of the screen while the cards pass under it
    const cx = st.x + st.w / 2, cy = Math.max(mid - sy, vh / 2);

    // the frames: the doors open as soon as it lifts off the film and it is fully open (shelves out) before it
    // comes into the stage, starts closing as the first row of cards comes under it and is closed when that row is
    // in the middle, then turns to the front slowly above section 3 before it goes in
    const turnEnd = Math.max(sS - vh * 0.02, r2 + vh * 0.4);
    const f = at([
      [Math.min(90, p0 * 0.1), 0], [p0 - vh * 0.34, M.doors], [p0 - vh * 0.16, M.open1], [r1 - vh * 0.32, M.open1],
      [r1, M.close1], [r2 + vh * 0.03, M.turn0], [turnEnd, M.turn1],
    ], sv, meta.cum);
    draw(f);
    // the anchor rectangle stays the closed unit's until the turn, then moves to the front-facing one
    const tt = f <= M.turn0 ? 0 : (cumAt(meta.cum, f) - meta.cum[M.turn0]) / (meta.cum[M.turn1] - meta.cum[M.turn0]);
    const ref = first.map((v, k) => lerp(v, last[k], clamp(tt))), rw = ref[2] - ref[0];
    const ks = Math.min(st.w * 0.62, 760) / wide; // frame px -> screen px while it floats
    const S = fit(ref, cx, cy, rw * ks);
    // it starts for the photo a little after it has closed and lands as the turn ends
    const go = r2 + vh * 0.15, sD = Math.max(turnEnd + vh * 0.05, go + 200);
    let Q;
    if (sv <= p0) Q = mix(A, S, sv / p0);
    else if (sv <= go) Q = S;
    else Q = mix(S, quad, clamp((sv - go) / (sD - go)));
    unit.style.transform = homography(rectPts(ref), Q);
    // shows once the film is over and the page moves; melts into the photo when it lands
    const land = 1 - smooth((sv - (sD - 30)) / 70);
    unit.style.opacity = String(ended ? lift * land : 0);
    // the photo's wall is empty while the unit is away, its cabinets come back as it lands
    empty.style.opacity = String(ended ? lift * land : 0);
  }
  const request = () => { if (!raf) raf = requestAnimationFrame(update); };

  if (travel) {
    fetch('/home/unit/unit.json').then((r) => r.json()).then((m) => {
      meta = m;
      unit.width = m.w; unit.height = m.h;
      unit.style.width = `${m.w}px`; unit.style.height = `${m.h}px`;
      const load = (i) => { if (imgs[i]) return; const im = new Image(); im.decoding = 'async'; im.src = `/home/unit/u${String(i).padStart(3, '0')}.webp`; im.onload = () => { drawn = ''; request(); }; imgs[i] = im; };
      load(0); load(m.n - 1);
      // the rest while the film plays (or as soon as the page moves): the opening first, in order, since it plays
      // right after the lift-off; then every 4th of the others, then the ones between
      let started = false;
      const rest = () => {
        if (started) return; started = true;
        const order = [];
        for (let i = 0; i <= m.marks.open1; i++) order.push(i);
        for (const step of [4, 2, 1]) for (let i = 0; i < m.n; i += step) if (!order.includes(i)) order.push(i);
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
  }
  addEventListener('scroll', request, { passive: true });
  addEventListener('resize', request);
  photo.addEventListener('load', request);
  request();
  return { request, home: () => { const r = film.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + scrollY + r.height * 0.55, r: Math.max(r.width, r.height) * 0.62 }; } };
}
