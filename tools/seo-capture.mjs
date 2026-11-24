// Crawls the live auxwood.com and records, for every URL, what search engines see:
// status / redirect, the SEO head tags verbatim, the heading outline, internal links, image alts and body text.
// Output: data/seo-live.json (audit data) and data/seo-head.json (path -> head tags HTML, injected by Base.astro).
// Usage: node tools/seo-capture.mjs [maxPages]
import fs from 'node:fs/promises';
import * as cheerio from 'cheerio';

const ORIGIN = 'https://auxwood.com';
const MAX = +(process.argv[2] || 4000);
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36';
const SKIP = /^\/(wp-admin|wp-json|wp-content|wp-includes|cdn-cgi|xmlrpc\.php|wp-login\.php)|\/feed\/?$|\/(trackback|embed)\/?$|\.(jpe?g|png|webp|gif|svg|pdf|zip|rar|mp4|css|js|xml|txt)$/i;

const norm = (u, base = ORIGIN + '/') => {
  try {
    const x = new URL(u, base);
    if (!/^(www\.)?auxwood\.com$/.test(x.hostname)) return null;
    let p = decodeURI(x.pathname);
    if (!p.endsWith('/') && !/\.[a-z0-9]{2,4}$/i.test(p)) p += '/';
    return p;
  } catch { return null; }
};

async function get(path, tries = 3) {
  for (let i = 1; i <= tries; i++) {
    try {
      const ctl = new AbortController();
      const t = setTimeout(() => ctl.abort(), 60000);
      const r = await fetch(ORIGIN + encodeURI(path), { headers: { 'user-agent': UA }, redirect: 'manual', signal: ctl.signal });
      const body = r.status === 200 ? await r.text() : '';
      clearTimeout(t);
      return { status: r.status, location: r.headers.get('location'), xrobots: r.headers.get('x-robots-tag'), body };
    } catch (e) {
      if (i === tries) return { status: 0, error: e.message, body: '' };
      await new Promise((r) => setTimeout(r, 1500 * i));
    }
  }
}

const HEAD_SEL = [
  'title', 'meta[name="description"]', 'meta[name="robots"]', 'meta[name="googlebot"]', 'meta[name="bingbot"]', 'meta[name="keywords"]',
  'link[rel="canonical"]', 'link[rel="prev"]', 'link[rel="next"]', 'link[rel="alternate"][hreflang]', 'link[rel="shortlink"]',
  'meta[property^="og:"]', 'meta[name^="twitter:"]', 'meta[property^="article:"]', 'meta[property^="product:"]',
  'meta[name="google-site-verification"]', 'script[type="application/ld+json"]',
].join(',');

function analyse($) {
  const head = $('head').find(HEAD_SEL).map((_, e) => $.html(e)).get().join('\n');
  const tag = (s, a = 'content') => $(s).first().attr(a) ?? null;
  const ld = $('script[type="application/ld+json"]').map((_, e) => $(e).html()).get();
  const types = [];
  for (const raw of ld) {
    try {
      const j = JSON.parse(raw);
      const walk = (o) => { if (!o || typeof o !== 'object') return; if (Array.isArray(o)) return o.forEach(walk); if (o['@type']) types.push([].concat(o['@type']).join('+')); if (o['@graph']) walk(o['@graph']); };
      walk(j);
    } catch { types.push('INVALID'); }
  }
  const body = $('body').clone();
  body.find('script,style,noscript,template').remove();
  const headings = body.find('h1,h2,h3,h4,h5,h6').map((_, h) => `H${h.tagName[1]} ${$(h).text().replace(/\s+/g, ' ').trim()}`).get();
  const links = new Set();
  body.find('a[href]').each((_, a) => { const p = norm($(a).attr('href')); if (p && !SKIP.test(p)) links.add(p); });
  const alts = body.find('img').map((_, i) => ($(i).attr('alt') || '').trim()).get().filter(Boolean);
  const main = body.find('.main-content, .category-page-wrapper, #main').first();
  const text = (main.length ? main : body).text().replace(/\s+/g, ' ').trim();
  return {
    head,
    title: $('title').first().text().trim(),
    description: tag('meta[name="description"]'),
    robots: tag('meta[name="robots"]'),
    canonical: tag('link[rel="canonical"]', 'href'),
    prev: tag('link[rel="prev"]', 'href'),
    next: tag('link[rel="next"]', 'href'),
    og: Object.fromEntries($('meta[property^="og:"]').map((_, e) => [[$(e).attr('property'), $(e).attr('content')]]).get()),
    schema: types,
    headings,
    links: [...links],
    alts,
    text,
  };
}

const seeds = new Set(['/']);
for (const sm of ['page-sitemap.xml', 'post-sitemap.xml', 'product-sitemap.xml', 'cabinet_category-sitemap.xml']) {
  const r = await get('/' + sm);
  for (const m of (r.body || '').matchAll(/<loc>([^<]+)<\/loc>/g)) { const p = norm(m[1].trim()); if (p) seeds.add(p); }
}
// everything the redesign renders, so nothing is missed even if the live site does not link to it
for (const f of ['posts', 'products', 'cabinets', 'projects', 'post-cats', 'product-cats', 'cabinet-cats', 'pages']) {
  try { JSON.parse(await fs.readFile(new URL(`../data/${f}.json`, import.meta.url), 'utf8')).forEach((x) => x.path && seeds.add(x.path)); } catch {}
}

const seen = new Map();
const queue = [...seeds];
const inQueue = new Set(queue);
let active = 0, done = 0;
await new Promise((resolve) => {
  const pump = () => {
    if (!queue.length && !active) return resolve();
    while (active < 6 && queue.length && seen.size < MAX) {
      const path = queue.shift();
      active++;
      get(path).then((r) => {
        const rec = { status: r.status };
        if (r.xrobots) rec.xrobots = r.xrobots;
        if (r.status >= 300 && r.status < 400) rec.to = r.location ? (norm(r.location) || r.location) : null;
        if (r.status === 200 && r.body) {
          const $ = cheerio.load(r.body);
          // Porto "skeleton" archives ship their posts inside <script type="text/template"> and draw them
          // with JS; Google renders them, so they count as page content here.
          $('script[type="text/template"]').each((_, e) => { let x = $(e).html() || ''; try { x = JSON.parse(x); } catch { /* raw html */ } $(e).replaceWith(x); });
          Object.assign(rec, analyse($));
          for (const l of rec.links) if (!inQueue.has(l) && seen.size + queue.length < MAX) { inQueue.add(l); queue.push(l); }
          if (rec.next) { const n = norm(rec.next); if (n && !inQueue.has(n)) { inQueue.add(n); queue.push(n); } }
        }
        if (rec.to && rec.to.startsWith('/') && !inQueue.has(rec.to)) { inQueue.add(rec.to); queue.push(rec.to); }
        seen.set(path, rec);
        if (++done % 50 === 0) console.log(`  ${done} done, ${queue.length} queued`);
      }).finally(() => { active--; pump(); });
    }
    if (!queue.length && !active) resolve();
  };
  pump();
});

const out = Object.fromEntries([...seen].sort(([a], [b]) => a.localeCompare(b)));
const heads = Object.fromEntries(Object.entries(out).filter(([, v]) => v.head).map(([k, v]) => [k, v.head]));
await fs.writeFile(new URL('../data/seo-live.json', import.meta.url), JSON.stringify(out));
await fs.writeFile(new URL('../data/seo-head.json', import.meta.url), JSON.stringify(heads));
const by = {};
for (const v of Object.values(out)) by[v.status] = (by[v.status] || 0) + 1;
console.log('urls', seen.size, JSON.stringify(by));
// robots.txt and the sitemaps are copied as they are
for (const f of ['robots.txt', 'sitemap_index.xml', 'page-sitemap.xml', 'post-sitemap.xml', 'product-sitemap.xml', 'cabinet_category-sitemap.xml', 'main-sitemap.xsl']) {
  const r = await fetch(ORIGIN + '/' + f, { headers: { 'user-agent': UA } });
  if (r.ok) { await fs.mkdir(new URL('../data/live-files/', import.meta.url), { recursive: true }); await fs.writeFile(new URL(`../data/live-files/${f}`, import.meta.url), await r.text()); }
  console.log(f, r.status);
}
