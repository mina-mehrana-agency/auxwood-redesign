// Adds each product's price range (variable products show "min – max" on the live site) and its type.
import fs from 'node:fs';
const list = [];
for (let page = 1; page < 20; page++) {
  const r = await fetch(`https://auxwood.com/wp-json/wc/store/v1/products?per_page=100&page=${page}`);
  const d = await r.json();
  if (!Array.isArray(d) || !d.length) break;
  list.push(...d);
  if (d.length < 100) break;
}
const f = 'data/products.json';
const products = JSON.parse(fs.readFileSync(f, 'utf8'));
let n = 0;
for (const p of products) {
  const r = list.find((x) => x.id === p.id);
  if (!r) continue;
  p.type = r.type;
  const pr = r.prices?.price_range;
  if (pr) { p.min = +pr.min_amount; p.max = +pr.max_amount; n++; }
}
fs.writeFileSync(f, JSON.stringify(products, null, 1));
console.log('products', products.length, 'with a price range', n);
