// Small index of the live crawl for routing and templates: every live URL with its status / redirect target,
// and for every 200 page its heading outline (h), internal links in order (l) and whether it shows the sidebar (sb).
// Pages that no content file covers are flagged extra (rendered by ArchiveView).
import fs from 'node:fs';
const live = JSON.parse(fs.readFileSync('data/seo-live.json', 'utf8'));
const covered = new Set();
for (const f of ['posts', 'products', 'cabinets', 'projects', 'post-cats', 'product-cats', 'cabinet-cats', 'pages']) {
  JSON.parse(fs.readFileSync(`data/${f}.json`, 'utf8')).forEach((x) => x.path && x.status !== 301 && covered.add(x.path));
}
// links every page has (menu, footer): left out of the per-page list to keep the file small
const all = Object.values(live).filter((r) => r.status === 200);
const count = new Map();
all.forEach((r) => new Set(r.links).forEach((l) => count.set(l, (count.get(l) || 0) + 1)));
const common = new Set([...count].filter(([, n]) => n > all.length * 0.9).map(([l]) => l));
const out = {};
let extra = 0, redirects = 0;
for (const [p, r] of Object.entries(live)) {
  if (r.status >= 300 && r.status < 400) { out[p] = { s: r.status, to: r.to }; redirects++; continue; }
  if (r.status !== 200) { out[p] = { s: r.status }; continue; }
  const e = { s: 200, h: r.headings, l: r.links.filter((l) => !common.has(l)) };
  // the designers sidebar: its picture (alt هنزا) or its "/branch/" link
  if ((r.alts || []).includes('هنزا') || r.links.includes('/branch/')) e.sb = 1;
  if (!covered.has(p) && !['/', '/blog/', '/projects/', '/shop/'].includes(p)) {
    Object.assign(e, { extra: true, h1: (r.headings.find((h) => h.startsWith('H1 ')) || '').slice(3), headings: r.headings, links: r.links });
    extra++;
  }
  out[p] = e;
}
fs.writeFileSync('data/seo-index.json', JSON.stringify(out));
console.log('index', Object.keys(out).length, 'redirects', redirects, 'uncovered 200 pages', extra, 'common links', common.size, 'bytes', JSON.stringify(out).length);
