// Home hero film (Mina 2026-11-26, after a pop-up catalogue reel; made in Google Flow): the black catalogue
// «کاتالوگ پروژه‌های آکس چوب» opens and project AUX507's kitchen rises out of its pages. Scrolling, the
// kitchen's white upper cabinets lift out of the miniature (the film's last frame crossfades to the same frame
// without them), travel down the lane between the cards of section 2 and land on the same cabinets in the
// project photo of section 3 (one CSS matrix3d per frame, a homography onto the photo).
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

// where the upper cabinets are: in the film's last frame (720x1280), in the cut-out (458x152), in the photo (1200x800)
const FILM = [720, 1280];
const MINI = [[97, 448], [390, 428], [390, 537], [97, 582]];
const SPRITE = [[6, 8], [451, 8], [451, 148], [6, 148]];
const SLOT = [[378, 222], [823, 222], [823, 362], [378, 362]];

export function startCatalogue({ film, video, after, sprite, slot, hero, lane, photo, travel }) {
  const pageRect = (el) => { const r = el.getBoundingClientRect(); return { x: r.left, y: r.top + scrollY, w: r.width, h: r.height }; };
  // a point of the film (720x1280) on screen, through the card's object-fit: cover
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
  const similar = (quad, cx, cy, w) => { // the same shape, moved to (cx, cy) and scaled to width w
    const mx = (quad[0][0] + quad[1][0] + quad[2][0] + quad[3][0]) / 4, my = (quad[0][1] + quad[1][1] + quad[2][1] + quad[3][1]) / 4;
    const k = w / Math.max(1, quad[1][0] - quad[0][0]);
    return quad.map(([x, y]) => [cx + (x - mx) * k, cy + (y - my) * k]);
  };

  let ended = false, raf = 0;
  const finishFilm = () => { if (ended) return; ended = true; if (video.duration && video.currentTime < video.duration - 0.05) { video.pause(); video.currentTime = video.duration; } request(); };
  video.addEventListener('ended', () => { ended = true; request(); });

  function update() {
    raf = 0;
    const sy = scrollY, vh = innerHeight;
    // the cabinets start lifting out as soon as the page moves (the film jumps to its end if still playing)
    const lift = smooth(sy / 90);
    if (sy > 4 && !ended) finishFilm();
    // (phones: the cabinets stay in the model, there is no travel)
    after.style.opacity = String(travel && ended ? lift : 0);
    if (!travel) return;

    const toScreen = filmPoint();
    const A = MINI.map(toScreen);
    const ln = pageRect(lane);
    const lw = Math.min(ln.w * 0.92, 300);
    const B = similar(SLOT, ln.x + ln.w / 2, ln.y + ln.h / 2 - sy, lw);
    const quad = photoQuad();
    const scx = (quad[0][0] + quad[2][0]) / 2, scy = (quad[0][1] + quad[2][1]) / 2;
    const C = similar(quad, lerp(ln.x + ln.w / 2, scx, 0.6), lerp(ln.y + ln.h / 2 - sy, scy, 0.55), (quad[1][0] - quad[0][0]) * 1.6);
    const s1 = Math.max(160, ln.y + ln.h / 2 - vh / 2);
    const s2 = Math.max(s1 + 240, scy + sy - vh * 0.5);
    const sL = s1 + (s2 - s1) * 0.5;
    let Q;
    const mix = (P, R, t) => P.map((p, i) => [lerp(p[0], R[i][0], smooth(t)), lerp(p[1], R[i][1], smooth(t))]);
    if (sy <= s1) Q = mix(A, B, sy / s1);
    else if (sy <= sL) Q = mix(B, C, (sy - s1) / (sL - s1));
    else Q = mix(C, quad, clamp((sy - sL) / (s2 - sL)));
    sprite.style.transform = homography(SPRITE, Q);
    // it shows once the film is over and the page moves; it melts into the photo when it lands
    const land = 1 - smooth((sy - (s2 - 30)) / 70);
    sprite.style.opacity = String(ended ? lift * land : 0);
    slot.style.opacity = String(ended ? lift * land : 0);
    slot.querySelector('polygon').setAttribute('points', quad.map((q) => q.join(',')).join(' '));
  }
  const request = () => { if (!raf) raf = requestAnimationFrame(update); };
  addEventListener('scroll', request, { passive: true });
  addEventListener('resize', request);
  photo.addEventListener('load', request);
  if (sprite.complete) request(); else sprite.addEventListener('load', request);
  request();
  return { request, home: () => { const r = film.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + scrollY + r.height * 0.55, r: Math.max(r.width, r.height) * 0.62 }; } };
}
