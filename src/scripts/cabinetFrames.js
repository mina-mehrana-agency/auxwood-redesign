// The home page's travelling cabinet, as real rendered frames (Blender/Cycles, transparent WebP in /cabinet/):
// frames 1..intro play by time when the page opens (the parts fly in and assemble), the rest follow the scroll
// (the door closes, the CNC line routes the doors, white lacquer sweeps over it, it turns to the front).
// One canvas is placed on the page with a CSS matrix3d: a plain scale + move in the hero and the lane of
// section 2, then a homography that lands the last frame's door fronts exactly on the kitchen photo's two
// upper doors, where it fades into the photo.
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (t) => { t = clamp(t); return t * t * (3 - 2 * t); };

// 3x3 homography taking 4 points to 4 points (h8 = 1), as a CSS matrix3d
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

export function startCabinet({ canvas, hero, scene: sceneEl, lane, photo, slot, base = '/cabinet/', onReady, onBuilt }) {
  const ctx = canvas.getContext('2d');
  const SLOT = [[54, 108], [187, 125], [187, 245], [54, 243]]; // the photo's first two upper doors (610x567 px)
  const pageRect = (el) => { const r = el.getBoundingClientRect(); return { x: r.left, y: r.top + scrollY, w: r.width, h: r.height }; };
  const photoQuad = () => {
    const r = photo.getBoundingClientRect(), nw = photo.naturalWidth || 610, nh = photo.naturalHeight || 567;
    const s = Math.max(r.width / nw, r.height / nh), dx = (r.width - nw * s) / 2, dy = (r.height - nh * s) / 2;
    return SLOT.map(([x, y]) => [r.left + dx + x * s, r.top + dy + y * s]);
  };

  let meta = null, F = 1000, imgs = [], shown = 0, shownShadow = '', raf = 0;
  const shadows = {}; // floor shadow layers for the first scroll poses (frame -> image): it fades as the cabinet lifts off
  let build = null, buildStart = 0; // intro clock (s), null when not playing
  let heroHome = { x: innerWidth * 0.3, y: innerHeight * 0.55, r: 260 };
  let lean = [0, 0], leanTo = [0, 0];

  const frameOf = (n) => meta.frames[String(n)];
  const loaded = (n) => imgs[n] && imgs[n].complete && imgs[n].naturalWidth > 0;
  const load = (n) => {
    if (imgs[n]) return imgs[n].decode ? imgs[n].decode().catch(() => {}) : Promise.resolve();
    const im = new Image();
    im.decoding = 'async';
    im.src = `${base}f${String(n).padStart(3, '0')}.webp`;
    imgs[n] = im;
    return im.decode().catch(() => {});
  };
  const nearest = (n) => { // the closest frame that is already here
    for (let d = 0; d < meta.end; d++) { if (loaded(n - d)) return n - d; if (loaded(n + d)) return n + d; }
    return 0;
  };

  // where the frame's reference points (the last frame's door fronts) go on screen, for a plain scale + move
  const place = (k, cx, cy, ref) => {
    const R = meta.ref;
    return R.map(([x, y]) => [cx + (x - ref[0]) * F * k, cy + (y - ref[1]) * F * k]);
  };

  function update() {
    raf = 0;
    if (!meta) return;
    const sy = scrollY, vh = innerHeight;
    const st = pageRect(sceneEl), hr = pageRect(hero), ln = pageRect(lane);
    const rest = frameOf(meta.intro), last = frameOf(meta.end);
    const rb = rest.box, boxH = (rb[3] - rb[1]) * F;
    lean = [lerp(lean[0], leanTo[0], 0.08), lerp(lean[1], leanTo[1], 0.08)];

    // hero: the finished cabinet about as tall as the scene allows
    const kA = Math.min(st.h * 0.7, st.w * 0.8, 450) / boxH;
    const ax = st.x + st.w * 0.5 + lean[0] * 10, ay = st.y + st.h * 0.53 + lean[1] * 6;
    heroHome = { x: ax, y: ay, r: (rb[2] - rb[0]) * F * kA * 0.75 };
    const QA = place(kA, ax, ay - sy, rest.c);
    // lane between the cards of section 2
    const mid = frameOf(Math.round(meta.intro + 1 + (meta.end - meta.intro - 1) * 0.5));
    const kB = Math.min(ln.w * 0.92, 270) / ((mid.box[2] - mid.box[0]) * F);
    const QB = place(kB, ln.x + ln.w / 2, ln.y + ln.h / 2 - sy, mid.c);
    // the kitchen photo
    const quad = photoQuad();
    const scx = (quad[0][0] + quad[2][0]) / 2, scy = (quad[0][1] + quad[2][1]) / 2;
    const sw = quad[1][0] - quad[0][0];
    const s1 = Math.max(160, ln.y + ln.h / 2 - vh / 2);
    const s2 = Math.max(s1 + 240, scy + sy - vh * 0.5);
    const sL = s1 + (s2 - s1) * 0.5;
    const fw = (last.front[1][0] - last.front[0][0]) * F;
    const QC = place((sw * 1.7) / fw, lerp(ln.x + ln.w / 2, scx, 0.6), lerp(ln.y + ln.h / 2 - sy, scy, 0.55), last.c);

    let Q, u;
    if (sy <= s1) { const t = sy / s1; Q = QA.map((p, i) => [lerp(p[0], QB[i][0], smooth(t)), lerp(p[1], QB[i][1], smooth(t))]); u = 0.5 * t; }
    else if (sy <= sL) { const t = (sy - s1) / (sL - s1); Q = QB.map((p, i) => [lerp(p[0], QC[i][0], smooth(t)), lerp(p[1], QC[i][1], smooth(t))]); u = 0.5 + 0.3 * t; }
    else { const t = clamp((sy - sL) / (s2 - sL)); Q = QC.map((p, i) => [lerp(p[0], quad[i][0], smooth(t)), lerp(p[1], quad[i][1], smooth(t))]); u = 0.8 + 0.2 * t; }
    canvas.style.transform = homography(meta.ref.map(([x, y]) => [x * F, y * F]), Q);

    // which frame
    let n;
    if (build != null) n = clamp(1 + Math.floor(build * meta.fps), 1, meta.intro);
    else n = sy <= 2 ? meta.intro : Math.round(meta.intro + 1 + u * (meta.end - meta.intro - 1));
    const have = nearest(n);
    // the two shadow layers either side of this frame, cross-faded, the whole shadow fading as it rises
    const sl = meta.shadows || [], fade0 = 1 - smooth((u - 0.02) / 0.3);
    let lay = [];
    if (have > meta.intro && fade0 > 0.01 && sl.length) {
      let i = 0;
      while (i < sl.length - 1 && sl[i + 1] <= have) i++;
      const a = sl[i], b = sl[Math.min(i + 1, sl.length - 1)], w = b > a ? clamp((have - a) / (b - a)) : 0;
      lay = [[a, (1 - w) * fade0], [b, w * fade0]].filter(([k, al]) => al > 0.01 && shadows[k] && shadows[k].complete && shadows[k].naturalWidth);
    }
    // in the hero the frame's edges fade out (parts fly in from nowhere, the floor shadow has no edge)
    const edge = build != null ? 1 : Math.round((1 - smooth(sy / 300)) * 20) / 20;
    const key = lay.map(([k, al]) => k + ':' + al.toFixed(2)).join('|') + '/' + edge;
    if (have && (have !== shown || key !== shownShadow)) {
      const cw = canvas.width;
      ctx.clearRect(0, 0, cw, cw);
      for (const [k, al] of lay) { ctx.globalAlpha = al * 0.7; ctx.drawImage(shadows[k], 0, 0, cw, cw); }
      ctx.globalAlpha = 1;
      ctx.drawImage(imgs[have], 0, 0, cw, cw);
      if (edge > 0) {
        const g = ctx.createRadialGradient(cw / 2, cw / 2, 0, cw / 2, cw / 2, cw / 2);
        g.addColorStop(0, '#000'); g.addColorStop(0.74, '#000'); g.addColorStop(1, `rgba(0,0,0,${1 - edge})`);
        ctx.globalCompositeOperation = 'destination-in';
        ctx.fillStyle = g; ctx.fillRect(0, 0, cw, cw);
        ctx.globalCompositeOperation = 'source-over';
      }
      shown = have; shownShadow = key;
    }

    // landing: it melts into the photo while the empty slot closes
    const fade = 1 - smooth((sy - (s2 - 40)) / 80);
    canvas.style.opacity = String(fade);
    slot.style.opacity = String(fade * smooth(sy / 200));
    slot.querySelector('polygon').setAttribute('points', quad.map((q) => q.join(',')).join(' '));

    if (build != null || Math.abs(leanTo[0] - lean[0]) + Math.abs(leanTo[1] - lean[1]) > 0.002) request();
  }
  const request = () => { if (!raf) raf = requestAnimationFrame(update); };

  function finishBuild() {
    if (build == null) return;
    build = null;
    onBuilt && onBuilt();
    request();
  }

  (async () => {
    meta = await (await fetch(`${base}meta.json`)).json();
    // reference points: the last frame's door fronts (the slot on the photo takes exactly these)
    meta.ref = frameOf(meta.end).front;
    F = meta.size || 1000;
    canvas.width = canvas.height = meta.px || 1000;
    canvas.style.width = canvas.style.height = `${F}px`;
    const atTop = scrollY < 40;
    await load(meta.intro);
    for (const k of meta.shadows || []) { const im = new Image(); im.src = `${base}s${String(k).padStart(3, '0')}.webp`; im.onload = request; shadows[k] = im; }
    if (atTop) {
      // the arrival plays only when its frames are here quickly; else the finished cabinet just appears
      const intro = Promise.all(Array.from({ length: meta.intro - 1 }, (_, i) => load(i + 1)));
      const inTime = await Promise.race([intro.then(() => true), new Promise((r) => setTimeout(() => r(false), 2600))]);
      if (inTime && scrollY < 40) {
        build = 0; buildStart = performance.now();
        const tick = (now) => {
          if (build == null) return;
          build = (now - buildStart) / 1000;
          if (build * meta.fps >= meta.intro || scrollY > 40) finishBuild();
          else { request(); requestAnimationFrame(tick); }
        };
        requestAnimationFrame(tick);
      }
    }
    onReady && onReady(build != null);
    request();
    // then the scroll frames: every 4th first, so the whole path works early, then the rest
    const order = [];
    for (let step of [4, 2, 1]) for (let n = meta.intro + 1; n <= meta.end; n += step) if (!order.includes(n)) order.push(n);
    for (const n of order) { await load(n); if (Math.abs(n - shown) < 6) request(); }
    if (!atTop) for (let n = 1; n < meta.intro; n++) load(n);
  })().catch((e) => console.error('cabinet frames', e));

  addEventListener('scroll', request, { passive: true });
  addEventListener('resize', request);
  photo.addEventListener('load', request);
  if (matchMedia('(hover: hover) and (pointer: fine)').matches) {
    addEventListener('pointermove', (e) => {
      if (scrollY > innerHeight) return;
      leanTo = [(e.clientX / innerWidth - 0.5) * 2, (e.clientY / innerHeight - 0.5) * 2];
      request();
    }, { passive: true });
  }
  return { request, home: () => heroHome, get building() { return build != null; } };
}
