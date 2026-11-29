// Shared motion: reveal on scroll, 3D tilt on pointer, image lightbox, contents highlight.
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const fine = matchMedia('(hover: hover) and (pointer: fine)').matches;

// Reveal
// Once revealed, the reveal classes are taken off (after their fade), so the element's own hover works: they
// set transform and a slow, delayed transition that cancelled the lift on cards and buttons. Parallax and the
// layered pictures keep them (their motion is tuned to them).
const settle = (n) => {
  if (n.matches('[data-par], .pillars__img')) return;
  const d = parseFloat(getComputedStyle(n).getPropertyValue('--d')) || 0;
  setTimeout(() => n.classList.remove('rv', 'is-in'), 1000 + d * 1000);
};
const io = new IntersectionObserver((entries) => entries.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target); settle(e.target); } }), { rootMargin: '0px 0px -8% 0px' });
document.querySelectorAll('.rv').forEach((n) => io.observe(n));

// 3D tilt: the element leans toward the pointer, with depth layers inside ([data-depth]).
if (fine && !reduce) {
  document.querySelectorAll('[data-tilt]').forEach((t) => {
    const max = +(t.dataset.tilt || 8);
    let raf = 0;
    t.addEventListener('pointermove', (e) => {
      const b = t.getBoundingClientRect();
      const x = (e.clientX - b.left) / b.width - 0.5, y = (e.clientY - b.top) / b.height - 0.5;
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        t.style.transform = `perspective(1200px) rotateY(${x * max}deg) rotateX(${-y * max}deg)`;
        t.querySelectorAll('[data-depth]').forEach((l) => { const d = +l.dataset.depth; l.style.transform = `translate3d(${x * d}px, ${y * d}px, ${d}px)`; });
      });
    });
    t.addEventListener('pointerleave', () => { cancelAnimationFrame(raf); t.style.transform = ''; t.querySelectorAll('[data-depth]').forEach((l) => (l.style.transform = '')); });
  });
}

// Every form dialog's close button (✕ in the corner)
document.addEventListener('click', (e) => {
  const x = e.target.closest('[data-dlg-close]');
  if (x) x.closest('dialog')?.close();
});

// Lightbox for galleries
const lb = document.getElementById('lb');
if (lb) {
  const img = lb.querySelector('img');
  let list = [], at = 0;
  const show = (i) => { at = (i + list.length) % list.length; img.src = list[at].dataset.full || list[at].currentSrc || list[at].src; img.alt = list[at].alt || ''; };
  document.addEventListener('click', (e) => {
    const t = e.target.closest('.prose .gallery img, .prose figure.solo img, [data-lb] img');
    if (!t) return;
    // a product page's small pictures only change the big one (Mina 2026-11-29: they must not open)
    if (t.closest('.pd__thumb')) return;
    e.preventDefault();
    const group = t.closest('[data-lb], .gallery') || t.closest('.prose');
    list = [...group.querySelectorAll('img')];
    show(list.indexOf(t));
    lb.classList.add('is-open');
  });
  lb.querySelector('.lb__prev').addEventListener('click', () => show(at - 1));
  lb.querySelector('.lb__next').addEventListener('click', () => show(at + 1));
  const close = () => lb.classList.remove('is-open');
  lb.querySelector('.lb__close').addEventListener('click', close);
  lb.addEventListener('click', (e) => { if (e.target === lb) close(); });
  document.addEventListener('keydown', (e) => {
    if (!lb.classList.contains('is-open')) return;
    if (e.key === 'Escape') close();
    if (e.key === 'ArrowLeft') show(at + 1);
    if (e.key === 'ArrowRight') show(at - 1);
  });
}

// Contents: mark the section in view
const tocLinks = [...document.querySelectorAll('.toc a[href^="#"]')];
if (tocLinks.length) {
  const heads = tocLinks.map((a) => document.getElementById(a.getAttribute('href').slice(1))).filter(Boolean);
  const mark = () => {
    let cur = 0;
    heads.forEach((h, i) => { if (h.getBoundingClientRect().top < 140) cur = i; });
    tocLinks.forEach((a, i) => a.classList.toggle('is-on', i === cur));
  };
  addEventListener('scroll', mark, { passive: true });
  mark();
}

// "Load more" lists
document.querySelectorAll('[data-more]').forEach((btn) => {
  const list = document.getElementById(btn.dataset.more);
  const step = +(btn.dataset.step || 12);
  const update = () => {
    const hidden = [...list.children].filter((c) => c.hidden && !c.dataset.filtered);
    btn.parentElement.hidden = hidden.length === 0;
  };
  btn.addEventListener('click', () => {
    [...list.children].filter((c) => c.hidden && !c.dataset.filtered).slice(0, step).forEach((c) => (c.hidden = false));
    update();
  });
  update();
});

// Filter chips (client side)
document.querySelectorAll('[data-filter-for]').forEach((bar) => {
  const list = document.getElementById(bar.dataset.filterFor);
  const more = document.querySelector(`[data-more="${bar.dataset.filterFor}"]`);
  const step = +(more?.dataset.step || 12);
  bar.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-f]');
    if (!b) return;
    bar.querySelectorAll('button').forEach((x) => x.classList.toggle('is-on', x === b));
    let shown = 0;
    [...list.children].forEach((c) => {
      const ok = b.dataset.f === '*' || (c.dataset.cats || '').split(' ').includes(b.dataset.f);
      if (!ok) { c.hidden = true; c.dataset.filtered = '1'; return; }
      delete c.dataset.filtered;
      c.hidden = shown++ >= step;
    });
    if (more) more.parentElement.hidden = ![...list.children].some((c) => c.hidden && !c.dataset.filtered);
  });
});
