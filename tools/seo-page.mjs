// Shows one URL's differences: live vs local headings (in order) and missing links / alts.
// node tools/seo-page.mjs <path> [base]
import fs from 'node:fs';
const path = process.argv[2];
const live = JSON.parse(fs.readFileSync('data/seo-live.json', 'utf8'))[path];
const rep = JSON.parse(fs.readFileSync('data/seo-report.json', 'utf8')).rows.filter((r) => r.path === path);
console.log('LIVE', live.status, live.title);
console.log((live.headings || []).map((h) => '  ' + h).join('\n'));
const MENU = /بر اساس|^H\d (محصولات|آکس چوب|لینک های مفید)$/;
for (const k of ['heading-missing', 'heading-extra', 'link-missing', 'alt-missing', 'text-coverage', 'schema']) {
  const r = rep.filter((x) => x.kind === k);
  if (r.length) console.log(`-- ${k} (${r.length}):`, r.slice(0, 40).map((x) => x.live || x.local).join(' | '));
}
