// The projects tower (src/components/ProjectTower.astro): eight floors, one per project of 1405. It tours by itself
// until the visitor points at or taps it: the floors light up from the ground, then floor by floor from the top the
// camera dives in, the project's 3D plan comes up, three of its photos follow, and it flies back out to the next
// floor. The tour only counts time while the section is on screen.
const faDigits = '۰۱۲۳۴۵۶۷۸۹';
const fa = (v) => String(v).replace(/\d/g, (d) => faDigits[+d]);

export function startTower(root) {
  const data = JSON.parse(root.querySelector('#twData').textContent || '[]');
  if (!data.length) return;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const $ = (s) => root.querySelector(s);
  const views = { bld: $('.tw__bld'), plan: $('.tw__plan'), photo: $('.tw__ph') };
  const stage = $('.tw__stage'), zoom = $('.tw__zoom');
  const floors = [...root.querySelectorAll('.tw__fl')];
  const tip = $('.tw__tip');
  const planImg = $('.tw__plan-img');
  const chip = $('.tw__chip'), title = $('.tw__title'), meta = $('.tw__meta'), thumbs = $('.tw__thumbs'), page = $('.tw__page');
  const phImgs = [...root.querySelectorAll('.tw__ph-img')], phBg = $('.tw__ph-bg');
  const barName = $('.tw__bar-name'), count = $('.tw__count'), strip = $('.tw__strip');
  let state = 'bld', cur = -1, idx = 0, phOn = 0, stripFor = -1, showToken = 0;
  let auto = !still, visible = false;

  // ---------- the three views ----------
  function setState(v) {
    state = v;
    views.plan.classList.toggle('is-on', v === 'plan' || v === 'photo');
    views.plan.classList.toggle('is-out', v === 'photo');
    views.photo.classList.toggle('is-on', v === 'photo');
    root.classList.toggle('is-in', v !== 'bld');
    for (const [k, el] of Object.entries(views)) el.inert = k !== v;
  }
  // fly the camera to floor i (or back out when i < 0)
  function zoomTo(i) {
    if (i < 0) { zoom.style.transform = ''; return; }
    const sec = root.getBoundingClientRect(), st = stage.getBoundingClientRect(), fl = floors[i];
    const cx = zoom.offsetWidth / 2, cy = fl.offsetTop + fl.offsetHeight / 2;
    const fx = st.left - sec.left + cx, fy = st.top - sec.top + cy;
    const k = innerWidth < 700 ? 2.8 : 3.2;
    zoom.style.transformOrigin = `${cx}px ${cy}px`;
    zoom.style.transform = `translate(${sec.width / 2 - fx}px, ${sec.height / 2 - fy}px) scale(${k})`;
  }

  // ---------- the floor's card ----------
  function showTip(i) {
    // the floor where it is at rest (its layout box, not the camera's zoom, which may still be flying back)
    const p = data[i], sec = root.getBoundingClientRect(), st = stage.getBoundingClientRect(), fl = floors[i];
    const r = { left: st.left + fl.offsetLeft, top: st.top + fl.offsetTop, width: fl.offsetWidth, height: fl.offsetHeight };
    r.right = r.left + r.width;
    tip.querySelector('b').textContent = p.f;
    tip.querySelector('.tw__tip-t').textContent = p.t;
    tip.querySelector('.tw__tip-m').textContent = `${p.d} · ${p.n} تصویر`;
    const w = tip.offsetWidth, h = tip.offsetHeight;
    let x, y;
    if (sec.width < 700) { // phones: above the floor, or under it when the header is there
      x = (sec.width - w) / 2; y = r.top - sec.top - h - 8;
      if (y < 72) y = r.top - sec.top + r.height + 8;
    }
    else {
      x = r.right - sec.left + 22; // beside the building, else on its other side
      if (x + w > sec.width - 16) x = r.left - sec.left - w - 22;
      y = r.top - sec.top + r.height / 2 - h / 2;
    }
    tip.style.setProperty('--tx', `${Math.round(Math.max(8, x))}px`);
    tip.style.setProperty('--ty', `${Math.round(Math.max(8, y))}px`);
    tip.classList.add('is-on');
  }
  const hideTip = () => tip.classList.remove('is-on');
  const light = (i) => floors.forEach((f, k) => f.classList.toggle('is-lit', k === i));

  // ---------- a project ----------
  function fill(p) {
    chip.textContent = `طبقه ${p.f}`;
    title.textContent = p.t;
    meta.textContent = `${p.d} · ${p.n} تصویر`;
    page.href = p.u;
    thumbs.replaceChildren(...p.im.slice(0, 4).map(([, th], k) => {
      const b = document.createElement('button');
      b.type = 'button'; b.setAttribute('aria-label', `${p.t} - تصویر ${fa(k + 1)}`);
      const im = new Image(); im.src = th; im.alt = ''; im.loading = 'lazy'; im.decoding = 'async';
      b.append(im); b.addEventListener('click', () => { stopAuto(); openPhoto(k); });
      return b;
    }));
  }
  function enter(i) {
    cur = i; hideTip(); light(-1);
    const p = data[i];
    fill(p);
    planImg.src = p.plan; planImg.alt = `پلان سه بعدی ${p.t}`;
    p.im.slice(0, 3).forEach(([src]) => { const im = new Image(); im.src = src; }); // the first photos on their way
    zoomTo(i);
    setState('plan');
  }
  function toBuilding() {
    if (state === 'bld') return;
    setState('bld'); zoomTo(-1);
    if (!auto && cur >= 0) floors[cur].focus({ preventScroll: true });
  }
  function toPlan() { if (state === 'photo') setState('plan'); }

  // ---------- the photos ----------
  function buildStrip(p) {
    if (stripFor === cur) return;
    stripFor = cur;
    strip.replaceChildren(...p.im.map(([, th], k) => {
      const b = document.createElement('button');
      b.type = 'button'; b.setAttribute('aria-label', `تصویر ${fa(k + 1)}`);
      const im = new Image(); im.src = th; im.alt = ''; im.loading = 'lazy'; im.decoding = 'async';
      b.append(im); b.addEventListener('click', () => { stopAuto(); show(k); });
      return b;
    }));
  }
  // show photo k: loaded into the hidden picture first, then cross-faded (resolves when it is on screen)
  function show(k) {
    const p = data[cur], n = p.im.length;
    idx = (k + n) % n;
    const token = ++showToken, [src] = p.im[idx];
    count.textContent = `${fa(idx + 1)} / ${p.n}`;
    barName.textContent = p.t;
    [...strip.children].forEach((b, j) => b.classList.toggle('is-on', j === idx));
    strip.children[idx]?.scrollIntoView({ block: 'nearest', inline: 'center', behavior: still ? 'auto' : 'smooth' });
    const next = phImgs[1 - phOn];
    return new Promise((res) => {
      const swap = () => {
        if (token !== showToken) return res();
        next.classList.add('is-on'); phImgs[phOn].classList.remove('is-on'); phOn = 1 - phOn;
        phBg.style.backgroundImage = `url("${src}")`;
        const pre = new Image(); pre.src = p.im[(idx + 1) % n][0];
        res();
      };
      next.alt = `${p.t} - تصویر ${fa(idx + 1)}`;
      next.src = src;
      if (next.complete && next.naturalWidth) swap();
      else { next.onload = swap; next.onerror = swap; setTimeout(swap, 2500); }
    });
  }
  function openPhoto(k) {
    if (cur < 0) return Promise.resolve();
    buildStrip(data[cur]);
    setState('photo');
    return show(k);
  }

  // ---------- the tour ----------
  // waits that only count while the section is on screen, and end at once when the visitor takes over
  const sleep = (ms) => new Promise((res) => {
    let left = ms, last = performance.now();
    const tick = (now) => {
      if (!auto) return res(false);
      if (visible && !document.hidden) left -= now - last;
      last = now;
      if (left <= 0) return res(true);
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  function stopAuto() {
    if (!auto) return;
    auto = false;
    if (state === 'bld') { hideTip(); light(-1); }
  }
  async function tour() {
    if (!(await sleep(600))) return;
    // the building wakes up, ground to roof
    for (let i = 0; i < floors.length; i++) {
      const f = floors[i];
      f.classList.add('is-wake'); setTimeout(() => f.classList.remove('is-wake'), 560);
      if (!(await sleep(100))) return;
    }
    if (!(await sleep(800))) return;
    let f = data.length - 1;
    while (auto) {
      light(f); showTip(f);
      if (!(await sleep(1600))) return;
      enter(f);
      if (!(await sleep(2700))) return;
      await openPhoto(0);
      if (!(await sleep(1900))) return;
      for (let k = 1; k < 3; k++) { await show(k); if (!(await sleep(1900))) return; }
      toPlan();
      if (!(await sleep(1300))) return;
      toBuilding();
      if (!(await sleep(1600))) return;
      f = (f + data.length - 1) % data.length;
    }
  }

  // ---------- the visitor ----------
  floors.forEach((fl, i) => {
    fl.addEventListener('click', () => { stopAuto(); enter(i); });
    fl.addEventListener('pointerenter', (e) => { if (e.pointerType !== 'mouse' || state !== 'bld') return; stopAuto(); light(i); showTip(i); });
    fl.addEventListener('pointerleave', (e) => { if (e.pointerType !== 'mouse' || auto) return; light(-1); hideTip(); });
    fl.addEventListener('focus', () => { if (auto || state !== 'bld') return; light(i); showTip(i); });
    fl.addEventListener('blur', () => { if (auto) return; light(-1); hideTip(); });
  });
  root.addEventListener('pointerdown', stopAuto);
  root.addEventListener('keydown', (e) => {
    stopAuto();
    if (e.key === 'Escape') { if (state === 'photo') toPlan(); else if (state === 'plan') toBuilding(); }
    else if (state === 'photo' && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) { e.preventDefault(); show(idx + (e.key === 'ArrowLeft' ? 1 : -1)); }
  });
  root.querySelectorAll('[data-go]').forEach((b) => b.addEventListener('click', () => {
    stopAuto();
    const go = b.dataset.go;
    if (go === 'photo') openPhoto(0); else if (go === 'plan') toPlan(); else toBuilding();
  }));
  root.querySelectorAll('[data-step]').forEach((b) => b.addEventListener('click', () => { stopAuto(); show(idx + +b.dataset.step); }));
  // a swipe on the photo: towards the right brings the next one (the row runs right to left)
  let sx = null;
  views.photo.addEventListener('pointerdown', (e) => { if (e.pointerType !== 'mouse') sx = e.clientX; });
  views.photo.addEventListener('pointerup', (e) => {
    if (sx === null) return;
    const dx = e.clientX - sx; sx = null;
    if (Math.abs(dx) > 40 && !e.target.closest('.tw__bar')) show(idx + (dx > 0 ? 1 : -1));
  });
  addEventListener('resize', () => { if (state !== 'bld' && cur >= 0) zoomTo(cur); else hideTip(); });

  new IntersectionObserver(([e]) => { visible = e.isIntersecting && e.intersectionRatio > 0.3; }, { threshold: [0, 0.3, 0.6] }).observe(root);
  setState('bld');
  // the plans ready before the first dive
  const preload = () => data.forEach((p) => { const im = new Image(); im.src = p.plan; });
  if ('requestIdleCallback' in window) requestIdleCallback(preload, { timeout: 2500 }); else setTimeout(preload, 1200);
  if (auto) tour();
}
