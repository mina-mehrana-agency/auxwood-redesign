// Adds each cabinet model's featured image (and its alt) as WordPress serves it, so archive cards match the live alt text.
import fs from 'node:fs';
const all = [];
for (let page = 1; page < 10; page++) {
  const r = await fetch(`https://auxwood.com/wp-json/wp/v2/cabinet?per_page=100&page=${page}&_embed=wp:featuredmedia&_fields=id,_links,_embedded`);
  if (!r.ok) break;
  const d = await r.json();
  if (!Array.isArray(d) || !d.length) break;
  all.push(...d);
  if (d.length < 100) break;
}
const f = 'data/cabinets.json';
const cabs = JSON.parse(fs.readFileSync(f, 'utf8'));
let n = 0;
for (const c of cabs) {
  const r = all.find((x) => x.id === c.id);
  const fm = r?._embedded?.['wp:featuredmedia']?.[0];
  if (!fm) continue;
  const sizes = fm.media_details?.sizes || {};
  const src = (sizes.medium_large || sizes.large || sizes.full || {}).source_url || fm.source_url;
  if (src) { c.image = decodeURI(new URL(src).pathname); c.imageAlt = fm.alt_text || ''; n++; }
}
fs.writeFileSync(f, JSON.stringify(cabs, null, 1));
console.log('cabinets with featured image', n, 'of', cabs.length);
