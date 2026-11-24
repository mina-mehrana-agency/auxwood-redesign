import { pages, posts, products, cabinets, projects, cabinetCats, productCats, cardImage } from '../lib/site';

export function GET() {
  const rows = [
    ...pages.filter((p) => p.h1 && p.path !== '/').map((p) => ({ t: p.h1!, u: p.path, i: p.images?.[0]?.src || '', k: 'برگه' })),
    ...cabinetCats.map((c) => ({ t: c.name, u: c.path, i: '', k: 'دسته کابینت' })),
    ...productCats.filter((c) => c.slug !== 'uncategorized').map((c) => ({ t: c.name, u: c.path, i: c.image || '', k: 'دسته محصول' })),
    ...cabinets.map((c) => ({ t: c.title, u: c.path, i: cardImage(c), k: 'مدل کابینت' })),
    ...products.map((p) => ({ t: p.name, u: p.path, i: p.images[0]?.thumb || '', k: 'محصول' })),
    ...posts.map((p) => ({ t: p.title, u: p.path, i: p.card, k: 'مقاله' })),
    ...projects.map((p) => ({ t: p.title, u: p.path, i: p.image, k: 'پروژه' })),
  ];
  return new Response(JSON.stringify(rows), { headers: { 'content-type': 'application/json; charset=utf-8' } });
}
