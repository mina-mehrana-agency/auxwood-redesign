// Liquid glass header for AUX: refraction on the rim (Chromium), frosted glass elsewhere,
// a pill that glides under the pointer, mega/small panels, mobile sheet and site search.
const SVG_NS = 'http://www.w3.org/2000/svg';
const nav = document.getElementById('nav');
const bar = nav.querySelector('.nav__bar');
const links = nav.querySelector('.nav__links');
const pill = nav.querySelector('.nav__pill');
const fineHover = matchMedia('(hover: hover) and (pointer: fine)').matches;

function canRefract() {
  const ua = navigator.userAgent;
  if ((/Safari/.test(ua) && !/Chrome|Chromium|Edg/.test(ua)) || /Firefox/.test(ua)) return false;
  const probe = document.createElement('div');
  probe.style.backdropFilter = 'url(#probe)';
  return probe.style.backdropFilter !== '';
}
function displacementMap(width, height, radius) {
  const short = Math.min(width, height);
  const edge = short * 0.035;
  const soft = Math.min(10, short * 0.12);
  const svg = `<svg xmlns="${SVG_NS}" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><defs>
    <linearGradient id="r" x1="100%" y1="0%" x2="0%" y2="0%"><stop offset="0%" stop-color="#0000"/><stop offset="100%" stop-color="red"/></linearGradient>
    <linearGradient id="b" x1="0%" y1="0%" x2="0%" y2="100%"><stop offset="0%" stop-color="#0000"/><stop offset="100%" stop-color="blue"/></linearGradient>
    <filter id="s" filterUnits="userSpaceOnUse" x="0" y="0" width="${width}" height="${height}"><feGaussianBlur stdDeviation="${soft}"/></filter></defs>
    <rect width="${width}" height="${height}" fill="black"/>
    <rect width="${width}" height="${height}" rx="${radius}" fill="url(#r)"/>
    <rect width="${width}" height="${height}" rx="${radius}" fill="url(#b)" style="mix-blend-mode:difference"/>
    <rect x="${edge}" y="${edge}" width="${width - edge * 2}" height="${height - edge * 2}" rx="${radius}" fill="hsl(0 0% 50% / 0.93)" filter="url(#s)"/></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}
const el = (name, attrs = {}) => { const n = document.createElementNS(SVG_NS, name); for (const k in attrs) n.setAttribute(k, attrs[k]); return n; };
function buildFilter(defs, id) {
  const filter = el('filter', { id, x: '0%', y: '0%', width: '100%', height: '100%', 'color-interpolation-filters': 'sRGB' });
  const image = el('feImage', { x: 0, y: 0, width: '100%', height: '100%', preserveAspectRatio: 'none', result: 'map' });
  filter.append(image);
  const ch = [['red', '1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0', 1], ['green', '0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0', 0.94], ['blue', '0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0', 0.88]];
  const maps = ch.map(([n, m]) => { const d = el('feDisplacementMap', { in: 'SourceGraphic', in2: 'map', xChannelSelector: 'R', yChannelSelector: 'B', result: `d-${n}` }); filter.append(d, el('feColorMatrix', { in: `d-${n}`, type: 'matrix', values: m, result: n })); return d; });
  filter.append(el('feBlend', { in: 'red', in2: 'green', mode: 'screen', result: 'rg' }), el('feBlend', { in: 'rg', in2: 'blue', mode: 'screen', result: 'out' }), el('feGaussianBlur', { in: 'out', stdDeviation: 0.6 }));
  defs.append(filter);
  return (url, short) => { image.setAttribute('href', url); maps.forEach((m, i) => m.setAttribute('scale', String(-Math.min(90, short * 0.45) * ch[i][2]))); };
}
function setUpRefraction() {
  const host = el('svg', { class: 'lg-defs', 'aria-hidden': 'true', focusable: 'false' });
  const defs = el('defs');
  host.append(defs);
  document.body.append(host);
  document.querySelectorAll('[data-lg]').forEach((glass, i) => {
    const id = `lg-${i}`;
    const update = buildFilter(defs, id);
    const frost = glass.classList.contains('panel') || glass.classList.contains('search__box') ? 14 : 5;
    const refresh = () => {
      const { width, height } = glass.getBoundingClientRect();
      if (!width || !height) return;
      const radius = Math.min(parseFloat(getComputedStyle(glass).borderTopLeftRadius) || 0, height / 2);
      update(displacementMap(Math.round(width), Math.round(height), radius), Math.min(width, height));
      glass.style.backdropFilter = `url(#${id}) blur(${frost}px) saturate(180%)`;
    };
    new ResizeObserver(refresh).observe(glass);
    refresh();
  });
}
if (canRefract()) setUpRefraction();

// Rim light follows the pointer.
if (fineHover) {
  let frame = 0, pointer = null;
  addEventListener('pointermove', (e) => {
    pointer = e;
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      document.querySelectorAll('.glass').forEach((s) => {
        const b = s.getBoundingClientRect();
        if (b.bottom < -200 || b.top > innerHeight + 200) return;
        s.style.setProperty('--lx', `${pointer.clientX - b.left}px`);
        s.style.setProperty('--ly', `${pointer.clientY - b.top}px`);
      });
    });
  }, { passive: true });
}

// Pill under the link (RTL: measure from the right edge).
function movePill(t) {
  if (!t) { pill.classList.remove('is-on'); return; }
  const lb = links.getBoundingClientRect(), tb = t.getBoundingClientRect();
  pill.style.width = `${tb.width}px`;
  pill.style.transform = `translateX(${tb.right - lb.right}px)`;
  pill.classList.add('is-on');
}
links.querySelectorAll('.nav__link').forEach((l) => { l.addEventListener('pointerenter', () => movePill(l)); l.addEventListener('focus', () => movePill(l)); });

// Panels
const toggles = [...nav.querySelectorAll('[data-panel]')];
let openId = null, closeTimer = 0;
function place(panel, toggle) {
  if (!panel.hasAttribute('data-small')) return;
  const nb = nav.getBoundingClientRect(), tb = toggle.getBoundingClientRect();
  const w = panel.offsetWidth || 300;
  let right = nb.right - tb.right - 12;
  right = Math.max(16, Math.min(right, nb.width - w - 16));
  panel.style.right = `${right}px`;
}
function setPanel(id) {
  clearTimeout(closeTimer);
  openId = id;
  toggles.forEach((t) => {
    const on = t.dataset.panel === id;
    t.setAttribute('aria-expanded', String(on));
    const p = document.getElementById(t.dataset.panel);
    if (on) place(p, t);
    p.classList.toggle('is-open', on);
  });
  if (!id && !links.matches(':hover')) movePill(null);
}
toggles.forEach((t) => {
  t.addEventListener('click', (e) => { e.stopPropagation(); setPanel(openId === t.dataset.panel ? null : t.dataset.panel); });
  if (fineHover) {
    const p = document.getElementById(t.dataset.panel);
    t.addEventListener('pointerenter', () => { clearTimeout(closeTimer); closeTimer = setTimeout(() => setPanel(t.dataset.panel), openId ? 0 : 90); });
    [t, p].forEach((z) => {
      z.addEventListener('pointerleave', () => { clearTimeout(closeTimer); closeTimer = setTimeout(() => setPanel(null), 280); });
      z.addEventListener('pointerenter', () => { if (z === p) clearTimeout(closeTimer); });
    });
  }
});
links.addEventListener('pointerleave', () => { if (!openId) movePill(null); });
document.addEventListener('click', (e) => { if (!nav.contains(e.target)) setPanel(null); });

// Mobile sheet
const sheet = document.getElementById('sheet');
const burger = nav.querySelector('[data-burger]');
burger.addEventListener('click', () => {
  const open = !sheet.classList.contains('is-open');
  sheet.classList.toggle('is-open', open);
  burger.setAttribute('aria-expanded', String(open));
});

// Search: one entry point, loads the index on first open.
const search = document.getElementById('search');
const input = search.querySelector('input');
const results = search.querySelector('.search__results');
let index = null, active = -1;
const norm = (s) => s.replace(/[يى]/g, 'ی').replace(/ك/g, 'ک').replace(/[‌\s]+/g, ' ').trim().toLowerCase();
async function openSearch() {
  search.classList.add('is-open');
  setTimeout(() => input.focus(), 50);
  if (!index) { try { index = await (await fetch('/search.json')).json(); index.forEach((r) => (r.n = norm(r.t))); } catch { index = []; } render(); }
}
function closeSearch() { search.classList.remove('is-open'); }
function render() {
  const q = norm(input.value);
  if (!index) return;
  const words = q.split(' ').filter(Boolean);
  const hits = words.length ? index.filter((r) => words.every((w) => r.n.includes(w))).slice(0, 40) : index.filter((r) => r.k === 'برگه').slice(0, 12);
  active = -1;
  results.innerHTML = hits.length ? hits.map((r) => `<a href="${r.u}" role="option">${r.i ? `<img src="${r.i}" alt="" loading="lazy">` : '<img alt="">'}<span>${r.t}</span><small>${r.k}</small></a>`).join('') : '<p style="padding:14px;color:var(--muted)">نتیجه‌ای پیدا نشد</p>';
}
document.querySelectorAll('[data-search-open]').forEach((b) => b.addEventListener('click', openSearch));
input.addEventListener('input', render);
search.addEventListener('click', (e) => { if (e.target === search) closeSearch(); });
input.addEventListener('keydown', (e) => {
  const items = [...results.querySelectorAll('a')];
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault();
    active = (active + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
    items.forEach((a, i) => a.classList.toggle('is-active', i === active));
    items[active]?.scrollIntoView({ block: 'nearest' });
  }
  // Enter: an item picked with the arrow keys opens; otherwise the site-wide results page (/?s=…, as on the live site)
  if (e.key === 'Enter') {
    e.preventDefault();
    const q = input.value.trim();
    if (active >= 0 && items[active]) location.href = items[active].href;
    else if (q) location.href = `/?s=${encodeURIComponent(q)}`;
  }
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') { setPanel(null); closeSearch(); sheet.classList.remove('is-open'); burger.setAttribute('aria-expanded', 'false'); }
  if ((e.key === 'k' && (e.ctrlKey || e.metaKey)) || (e.key === '/' && !/INPUT|TEXTAREA/.test(document.activeElement.tagName))) { e.preventDefault(); openSearch(); }
});

// Over dark sections the glass turns smoky and the words turn white.
const dark = [...document.querySelectorAll('[data-dark]')];
function onScroll() {
  const y = bar.getBoundingClientRect().top + 30;
  nav.classList.toggle('is-dark', dark.some((s) => { const b = s.getBoundingClientRect(); return b.top <= y && b.bottom >= y; }));
}
addEventListener('scroll', onScroll, { passive: true });
addEventListener('resize', onScroll);
onScroll();
