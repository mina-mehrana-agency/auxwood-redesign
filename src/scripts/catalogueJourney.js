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

// where the upper cabinets are: in the film's last frame (1920x1080, the wide film of 2026-11-30) and in the
// project photo (1200x800)
const FILM = [1920, 1080];
const MINI = [[463, 421], [678, 396], [678, 483], [463, 517]];
// the book on the table in the film (closed at the start, open at the end), and the table's far edge: the shavings
// lie on the table round the book
const BOOK = { x: 672, y: 615, rx: 430, ry: 250 };
const EDGE = [[0, 590], [1530, 400], [1920, 400]];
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
  // a blueprint (dot grid, corner marks, dimension lines) drawn in round it and gone before it lands, wood shavings
  // shed from the edge it leaves behind, and a light sweep across its doors (drawn into the unit's own canvas).
  const fc = fx ? fx.getContext('2d') : null;
  let fw = 0, fh = 0, sheenAt = -1, lastC = null, chips = null;
  const parts = [];
  fetch('/home/shavings.json').then((r) => r.json()).then((map) => { const im = new Image(); im.onload = () => (chips = { im, map }); im.src = '/home/shavings.webp'; }).catch(() => {});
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
  function fxDraw(b, mid, t, dt) {
    if (!fc) return;
    fc.clearRect(0, 0, fw, fh);
    if (!b) { parts.length = 0; lastC = null; return; }
    const cx = (b.l + b.r) / 2, cy = (b.t + b.b) / 2, w = b.r - b.l, h = b.b - b.t;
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
    // the trail: a few shavings fall from the edge it leaves behind while it moves
    if (chips && mid > 0.15 && lastC) {
      const vx = cx - lastC.x, vy = cy - lastC.y, sp = Math.hypot(vx, vy) || 1;
      let n = Math.min(3, Math.floor(sp / 9 + Math.random()));
      while (n-- > 0 && parts.length < 60) {
        const e = chips.map[Math.floor(Math.random() * chips.map.length)];
        parts.push({
          x: cx - (vx / sp) * w * 0.45 + (Math.random() - 0.5) * w * 0.5, y: cy - (vy / sp) * h * 0.45 + (Math.random() - 0.3) * h * 0.6,
          vx: -vx * 6 + (Math.random() - 0.5) * 60, vy: -vy * 6 - 40 - Math.random() * 60, r: Math.random() * 6.3, vr: (Math.random() - 0.5) * 8,
          s: 9 + Math.random() * 9, e, life: 0, max: 1.1 + Math.random() * 0.8,
        });
      }
    }
    lastC = mid > 0.01 ? { x: cx, y: cy } : null;
    for (let i = parts.length - 1; i >= 0; i--) {
      const q = parts[i];
      q.life += dt;
      if (q.life > q.max) { parts.splice(i, 1); continue; }
      q.vy += 520 * dt; q.vx *= 1 - dt * 1.2; q.x += q.vx * dt; q.y += q.vy * dt; q.r += q.vr * dt;
      const [sx, sy, sw, sh] = q.e, k = q.s / Math.max(sw, sh);
      fc.save(); fc.globalAlpha = 1 - smooth((q.life - q.max * 0.55) / (q.max * 0.45));
      fc.translate(q.x, q.y); fc.rotate(q.r); fc.scale(1, 0.4 + 0.6 * Math.abs(Math.cos(q.life * 5 + q.r)));
      fc.drawImage(chips.im, sx, sy, sw, sh, (-sw * k) / 2, (-sh * k) / 2, sw * k, sh * k);
      fc.restore();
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
      const O0 = 0.1, O1 = 0.3, H1 = 0.58, C1 = 0.75, X = 0.02, T1 = 0.97; // open over the desk, closed just above the photo (Mina 2026-11-29)
      let tt = 0;
      if (t < O1) draw(play(cum, 0, M.open1, (t - O0) / (O1 - O0)));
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
    fxDraw(hv > 0 || !show ? null : box, mid, tr, dt);
    if (parts.length) request(); // the falling shavings keep moving after the page stops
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
  // the film's pixels for a point on screen (the inverse of filmPoint)
  const toFilm = (x, y) => {
    const r = film.getBoundingClientRect(), s = Math.max(r.width / FILM[0], r.height / FILM[1]);
    return [(x - r.left - (r.width - FILM[0] * s) / 2) / s, (y - r.top - (r.height - FILM[1] * s) / 2) / s];
  };
  const edgeY = (x) => { for (let i = 1; i < EDGE.length; i++) if (x <= EDGE[i][0]) { const [a, b] = [EDGE[i - 1], EDGE[i]]; return lerp(a[1], b[1], (x - a[0]) / (b[0] - a[0])); } return EDGE[EDGE.length - 1][1]; };
  return {
    request,
    // the book: where the shavings gather and where the wave runs out from when the kitchen has risen
    home: () => {
      const [x, y] = filmPoint()([BOOK.x, BOOK.y]), s = Math.max(film.getBoundingClientRect().width / FILM[0], film.getBoundingClientRect().height / FILM[1]);
      return { x, y: y + scrollY, r: BOOK.rx * s };
    },
    // a point on screen lies on the open table (below its far edge, off the book)
    onDesk: (x, y) => {
      const [fx, fy] = toFilm(x, y);
      return fy > edgeY(fx) + 30 && Math.hypot((fx - BOOK.x) / BOOK.rx, (fy - BOOK.y) / BOOK.ry) > 1;
    },
  };
}
