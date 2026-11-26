// Home hero film (Mina 2026-11-26, after a pop-up catalogue reel; made in Google Flow): the black catalogue
// «کاتالوگ پروژه‌های آکس چوب» opens and project AUX507's kitchen rises out of its pages. Scrolling, the kitchen's
// upper-cabinet unit lifts out of the miniature (the film's last frame crossfades to the same frame without it),
// grows on the stage at the top of section 2 where its doors open and the stocked shelves slide out like a
// supermarket shelf, closes again and turns to the front (keyed frames in /home/unit/, played by scroll), passes
// down the lane between the cards and lands on the empty wall of the same project's photo in section 3, which
// then shows its cabinets again. One canvas, placed with a CSS matrix3d (a homography) every frame.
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

export function startCatalogue({ film, video, after, unit, empty, stage, lane, photo, travel }) {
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

  // scroll -> frame: [scroll, frame] stops, straight lines between them
  const at = (stops, s) => {
    if (s <= stops[0][0]) return stops[0][1];
    for (let i = 1; i < stops.length; i++) {
      const [s1, f1] = stops[i];
      if (s <= s1) { const [s0, f0] = stops[i - 1]; return lerp(f0, f1, clamp((s - s0) / Math.max(1, s1 - s0))); }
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
    if (sv === null || Math.abs(sy - sv) > vh * 1.5) sv = sy; else sv += (sy - sv) * (1 - Math.exp(-dt * 7));
    if (Math.abs(sy - sv) < 0.5) sv = sy; else request();
    const lift = smooth(sv / 90);
    if (sy > 4 && !ended) finishFilm();
    after.style.opacity = String(travel && ended ? lift : 0);
    if (!travel || !meta) return;

    const M = meta.marks, n = meta.n, first = meta.bbox[0], last = meta.bbox[n - 1];
    const wide = meta.bbox.reduce((m, b) => Math.max(m, b[2] - b[0]), 0);
    // 1 hero: the unit sits exactly where the miniature's cabinets are
    const A = MINI.map(filmPoint());
    // 2 the stage at the top of section 2 (tall): the unit's centre stays in the middle of the screen while it passes
    const st = pageRect(stage);
    const top = st.y + 250, bot = Math.max(top + 1, st.y + st.h - 250);
    const p0 = top - vh / 2, p1 = bot - vh / 2, R = p1 - p0;
    const cx = st.x + st.w / 2, cy = clamp(sy + vh / 2, top, bot) - sy;
    // 3 the lane between the cards; 4 the photo
    const ln = pageRect(lane);
    const sC = Math.max(ln.y + ln.h / 2 - vh / 2, p1 + vh * 0.4);
    const quad = photoQuad();
    const scy = (quad[0][1] + quad[2][1]) / 2;
    const sD = Math.max(sC + 200, scy + sy - vh * 0.5);

    // the frames: the doors open while it flies in, the shelves slide out as it arrives, it stays open for most of
    // the stage, closes at the stage's end, then turns to the front slowly on the way down to the lane
    const f = at([
      [p0 * 0.4, 0], [p0, M.doors], [p0 + R * 0.22, M.open1], [p0 + R * 0.64, M.open1],
      [p1, M.close1], [p1 + vh * 0.04, M.turn0], [sC, M.turn1],
    ], sv);
    draw(f);
    // the anchor rectangle stays the closed unit's until the turn, then moves to the front-facing one
    const tt = clamp((f - M.turn0) / (M.turn1 - M.turn0));
    const ref = first.map((v, k) => lerp(v, last[k], tt)), rw = ref[2] - ref[0];
    const ks = Math.min(st.w * 0.62, 760) / wide;               // frame px -> screen px on the stage
    const kl = Math.min(ln.w * 0.95, 300) / (last[2] - last[0]); // in the lane the front-facing unit is 300 px wide
    const S = fit(ref, cx, cy, rw * ks);
    const L = fit(ref, ln.x + ln.w / 2, ln.y + ln.h / 2 - sy, rw * kl);
    let Q;
    if (sv <= p0) Q = mix(A, S, sv / p0);
    else if (sv <= p1) Q = S;
    else if (sv <= sC) Q = mix(S, L, (sv - p1) / (sC - p1));
    else Q = mix(L, quad, clamp((sv - sC) / (sD - sC)));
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
      // the rest once the film has played (or the page moves): every 4th first, then the ones between
      let started = false;
      const rest = () => {
        if (started) return; started = true;
        const order = [];
        for (const step of [4, 2, 1]) for (let i = 0; i < m.n; i += step) if (!order.includes(i)) order.push(i);
        let k = 0;
        const next = () => { for (let c = 0; c < 6 && k < order.length; c++) load(order[k++]); if (k < order.length) setTimeout(next, 120); };
        next();
      };
      video.addEventListener('ended', rest, { once: true });
      addEventListener('scroll', rest, { once: true, passive: true });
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
