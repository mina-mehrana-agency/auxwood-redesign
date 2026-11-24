// Structured data the live pages print inside <body> (e.g. the Blog schema on /blog/ pages):
// kept verbatim in data/seo-body.json and printed by Base.astro before </body>.
// Checks the pages the last comparison flagged for schema (data/seo-report.json), or all pages with "all".
import fs from 'node:fs';
import * as cheerio from 'cheerio';
const all = process.argv[2] === 'all';
const live = JSON.parse(fs.readFileSync('data/seo-live.json', 'utf8'));
const report = JSON.parse(fs.readFileSync('data/seo-report.json', 'utf8'));
const need = all
  ? Object.keys(live).filter((p) => live[p].status === 200)
  : [...new Set(report.rows.filter((r) => r.kind === 'schema').map((r) => r.path))];
const file = 'data/seo-body.json';
const out = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {};
let i = 0;
await Promise.all(Array.from({ length: 6 }, async () => {
  while (i < need.length) {
    const p = need[i++];
    const r = await fetch('https://auxwood.com' + encodeURI(p), { headers: { 'user-agent': 'Mozilla/5.0' } });
    if (!r.ok) continue;
    const $ = cheerio.load(await r.text());
    const body = $('body script[type="application/ld+json"]').map((_, e) => $.html(e)).get();
    if (body.length) out[p] = body.join('\n'); else delete out[p];
  }
}));
fs.writeFileSync(file, JSON.stringify(out));
console.log('checked', need.length, 'pages with body structured data', Object.keys(out).length);
