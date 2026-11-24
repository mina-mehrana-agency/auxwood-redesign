// Fetch a sample of every page type from the local server and report status + timing.
import fs from 'node:fs';
const base = process.argv[2] || 'http://127.0.0.1:4621';
const j = (f) => JSON.parse(fs.readFileSync(`data/${f}.json`, 'utf8'));
const po = j('posts'), pr = j('products'), cb = j('cabinets'), pj = j('projects'), cc = j('cabinet-cats'), pc = j('product-cats'), pcat = j('post-cats'), pg = j('pages');
const all = process.argv[3] === 'all';
const urls = all
  ? [...pg.map((p) => p.path), ...po.map((p) => p.path), ...pr.map((p) => p.path), ...cb.map((p) => p.path), ...pj.map((p) => p.path), ...cc.map((p) => p.path), ...pc.map((p) => p.path), ...pcat.map((p) => p.path), '/', '/blog/', '/projects/', '/shop/', '/search.json']
  : ['/', '/about/', '/contact-us/', '/price-calc/', '/blog/', '/projects/', '/shop/', '/kitchen-cabinet/', '/branch/', '/catalogue/', '/gallery/', '/door/', '/search.json', po[3].path, pr[5].path, cb[2].path, pj[1].path, cc[1].path, '/product-cat/cabinet/', pc[4].path, pcat[1].path, '/wall-cupboard/wall-cupboard/'];
const bad = [];
let i = 0;
await Promise.all(Array.from({ length: all ? 6 : 1 }, async () => {
  while (i < urls.length) {
    const u = urls[i++];
    const t = Date.now();
    const r = await fetch(base + encodeURI(u));
    const body = await r.text();
    const ms = Date.now() - t;
    const h1 = (body.match(/<h1[^>]*>([\s\S]*?)<\/h1>/g) || []).length;
    if (!all) console.log(r.status, ms + 'ms', 'h1:' + h1, u);
    if (r.status !== 200 || (h1 !== 1 && !u.endsWith('.json') && !/http-equiv="refresh"/.test(body))) bad.push(`${r.status} h1:${h1} ${u}`);
  }
}));
console.log('checked', urls.length, 'problems', bad.length);
fs.writeFileSync('data/smoke-bad.txt', bad.join('\n'));
if (bad.length) console.log(bad.slice(0, 30).join('\n'));
