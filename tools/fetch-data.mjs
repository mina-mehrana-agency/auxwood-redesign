// Pulls every public page of auxwood.com into data/*.json for the redesign.
// Usage: node tools/fetch-data.mjs [pages|posts|products|cabinets|projects|chrome] (default: all)
import fs from 'node:fs/promises';
import { cleanHtml, localUrl, imgSrc, abs, headingsOf, cheerio } from './clean.mjs';

const ORIGIN = 'https://auxwood.com';
const OUT = new URL('../data/', import.meta.url);
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36';
const only = process.argv[2] || 'all';
const want = (k) => only === 'all' || only === k;

async function get(url, { tries = 3 } = {}) {
  for (let i = 1; i <= tries; i++) {
    try {
      const ctl = new AbortController();
      const t = setTimeout(() => ctl.abort(), 60000);
      const r = await fetch(url, { headers: { 'user-agent': UA, accept: '*/*' }, signal: ctl.signal, redirect: 'follow' });
      const body = await r.text();
      clearTimeout(t);
      if (r.status >= 500 && i < tries) throw new Error('HTTP ' + r.status);
      return { status: r.status, url: r.url, body, headers: r.headers };
    } catch (e) {
      if (i === tries) { console.error('FAIL', url, e.message); return { status: 0, url, body: '', headers: new Headers() }; }
      await new Promise((res) => setTimeout(res, 1500 * i));
    }
  }
}
async function json(url) { const r = await get(url); try { return { data: JSON.parse(r.body), headers: r.headers }; } catch { console.error('BAD JSON', url, r.status); return { data: [], headers: r.headers }; } }
async function rest(path) {
  const all = [];
  for (let page = 1; ; page++) {
    const sep = path.includes('?') ? '&' : '?';
    const { data, headers } = await json(`${ORIGIN}${path}${sep}per_page=100&page=${page}`);
    if (!Array.isArray(data) || !data.length) break;
    all.push(...data);
    const tp = +(headers.get('x-wp-totalpages') || 0);
    if (tp ? page >= tp : data.length < 100) break;
  }
  return all;
}
async function pool(items, n, fn) {
  const res = new Array(items.length);
  let i = 0, done = 0;
  await Promise.all(Array.from({ length: n }, async () => {
    while (i < items.length) {
      const k = i++;
      res[k] = await fn(items[k], k);
      if (++done % 20 === 0) console.log(`  ${done}/${items.length}`);
    }
  }));
  return res;
}
const save = (name, data) => fs.writeFile(new URL(name, OUT), JSON.stringify(data, null, 1));
const pathOf = (u) => { try { return decodeURI(new URL(abs(u)).pathname); } catch { return u; } };
const txt = (s) => cheerio.load(`<x>${s || ''}</x>`, null, false)('x').text().replace(/\s+/g, ' ').trim();
const sitemap = async (name) => { const r = await get(`${ORIGIN}/${name}`); return [...r.body.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].trim()); };

// Pick the biggest version of each picture on a page, in order of first appearance.
function pageImages($, scope) {
  const map = new Map();
  $(scope).find('img').each((_, el) => {
    const s = imgSrc($, el);
    if (!s || !s.startsWith('/wp-content/uploads/') || /logo|divider|icon|enamad/i.test(s)) return;
    const m = s.match(/-(\d+)x(\d+)(\.\w+)$/);
    const key = s.replace(/-\d+x\d+(\.\w+)$/, '$1');
    const w = m ? +m[1] : 4000;
    const prev = map.get(key);
    if (!prev || w > prev.w) map.set(key, { src: s, w, alt: $(el).attr('alt') || prev?.alt || '' });
  });
  return [...map.values()].map(({ src, alt }) => ({ src, alt }));
}

function metaOf($) {
  return {
    seoTitle: $('title').first().text().trim(),
    description: $('meta[name=description]').attr('content') || $('meta[property="og:description"]').attr('content') || '',
    ogImage: localUrl($('meta[property="og:image"]').attr('content') || ''),
    robots: $('meta[name=robots]').attr('content') || '',
    bodyClass: $('body').attr('class') || '',
  };
}

async function scrapePage(url) {
  const r = await get(url);
  const path = pathOf(url);
  const finalPath = pathOf(r.url);
  if (r.status !== 200) return { path, status: r.status };
  if (finalPath !== path) return { path, status: 301, to: finalPath };
  const $ = cheerio.load(r.body);
  const meta = metaOf($);
  const h1 = $('h1').first().text().replace(/\s+/g, ' ').trim();
  let main = $('.main-content').first();
  if (!main.length) main = $('.category-page-wrapper').first();
  if (!main.length) main = $('#main').first();
  if (!main.length) main = $('body');
  // the content-top block that holds the page title + hero sits outside .main-content: keep extra blocks from it
  const top = $('.porto-block-html-content-top').first().clone();
  top.find('.page-top').remove();
  let html = '';
  if (top.text().trim() || top.find('img').length) html += cleanHtml(top.html() || '');
  const mc = main.clone();
  mc.find('.page-top').remove();
  html += '\n' + cleanHtml(mc.html() || '');
  // drop the page H1 from the body (the template prints it in the hero)
  const firstH1 = html.match(/<h1>(.*?)<\/h1>/);
  if (firstH1 && txt(firstH1[1]) === h1) html = html.replace(firstH1[0], '');
  const hero = $('.page-top').first();
  const heroBg = (hero.attr('style') || hero.find('[style*=background]').attr('style') || '').match(/url\(['"]?([^'")]+)/);
  return { path, status: 200, h1, ...meta, heroImage: heroBg ? localUrl(heroBg[1]) : '', html, headings: [{ level: 1, text: h1 }, ...headingsOf(html)], images: pageImages($, main) };
}

function menuTree($, ul) {
  return $(ul).children('li').map((_, li) => {
    const a = $(li).children('a').first();
    const sub = $(li).children('ul').length ? $(li).children('ul').first() : $(li).children('div').find('ul').first();
    const item = { label: a.text().replace(/\s+/g, ' ').trim(), href: localUrl(a.attr('href') || '#') };
    if (sub.length) item.children = menuTree($, sub);
    return item;
  }).get();
}

async function chrome() {
  console.log('chrome');
  const r = await get(ORIGIN + '/');
  const $ = cheerio.load(r.body);
  const mainUl = $('ul[id^=menu-]').first();
  const menu = menuTree($, mainUl);
  const f = $('#footer').first();
  const footer = { columns: [], social: [], phone: '', phoneHref: '', address: '', copyright: '' };
  f.find('a[href^="tel:"]').first().each((_, a) => { footer.phone = $(a).text().trim(); footer.phoneHref = $(a).attr('href'); });
  f.find('a[href*="facebook"],a[href*="twitter"],a[href*="youtube"],a[href*="instagram"],a[href*="t.me"],a[href*="wa.me"],a[href*="linkedin"],a[href*="aparat"]').each((_, a) => footer.social.push($(a).attr('href')));
  const ps = f.find('p').map((_, p) => ({ t: $(p).text().replace(/\s+/g, ' ').trim(), a: $(p).find('a').attr('href') || '' })).get();
  // columns: a title paragraph without link followed by linked paragraphs
  let col = null;
  for (const p of ps) {
    if (!p.t) continue;
    if (!p.a) {
      if (/تهران|خیابان|پلاک/.test(p.t)) { footer.address = p.t; continue; }
      col = { title: p.t, links: [] }; footer.columns.push(col); continue;
    }
    if (p.a.startsWith('tel:')) continue;
    if (/namad\.agency/.test(p.a)) { footer.copyright = p.t; continue; }
    if (col) col.links.push({ label: p.t, href: localUrl(p.a) });
  }
  footer.columns = footer.columns.filter((c) => c.links.length);
  footer.enamad = f.find('a[href*="enamad"]').attr('href') || '';
  const logo = localUrl($('img.logohnnaz, .logo img').first().attr('src') || '');
  await save('chrome.json', { menu, footer, logo, topBar: $('.porto-block-html-top, .header-top').first().text().replace(/\s+/g, ' ').trim() });
  // keep the live home page parsed too, for the bespoke home template
  await save('home.json', await scrapePage(ORIGIN + '/'));
  return { menu, footer };
}

async function pages(extra = []) {
  console.log('pages');
  const urls = new Set(await sitemap('page-sitemap.xml'));
  for (const u of extra) urls.add(u);
  const list = [...urls].filter((u) => !/\/checkout\/?$/.test(u));
  const out = await pool(list, 5, scrapePage);
  await save('pages.json', out);
  console.log('pages', out.filter((p) => p.status === 200).length, 'ok of', out.length);
}

async function posts() {
  console.log('posts');
  const cats = await rest('/wp-json/wp/v2/categories');
  await save('post-cats.json', cats.map((c) => ({ id: c.id, name: c.name, slug: c.slug, path: pathOf(c.link), count: c.count, parent: c.parent, description: c.description })));
  const list = await rest('/wp-json/wp/v2/posts?_embed=wp:featuredmedia,wp:term,author');
  const out = list.map((p) => {
    const fm = p._embedded?.['wp:featuredmedia']?.[0];
    const sizes = fm?.media_details?.sizes || {};
    const img = (sizes.large || sizes.medium_large || sizes.full || {}).source_url || fm?.source_url || '';
    const card = (sizes.medium_large || sizes.large || sizes.medium || {}).source_url || img;
    return {
      id: p.id, slug: p.slug, path: pathOf(p.link), title: txt(p.title.rendered), date: p.date, modified: p.modified,
      excerpt: txt(p.excerpt.rendered).replace(/\[…\]|\[&hellip;\]|…$/g, '…'),
      html: cleanHtml(p.content.rendered),
      image: localUrl(img), card: localUrl(card), imageAlt: fm?.alt_text || '',
      author: p._embedded?.author?.[0]?.name || '',
      categories: p.categories,
    };
  });
  for (const p of out) p.headings = [{ level: 1, text: p.title }, ...headingsOf(p.html)];
  await save('posts.json', out);
  console.log('posts', out.length);
}

async function products() {
  console.log('products');
  const cats = [];
  for (let page = 1; page < 10; page++) {
    const { data } = await json(`${ORIGIN}/wp-json/wc/store/v1/products/categories?per_page=100&page=${page}`);
    if (!Array.isArray(data) || !data.length) break;
    cats.push(...data);
    if (data.length < 100) break;
  }
  await save('product-cats.json', cats.map((c) => ({ id: c.id, name: c.name, slug: c.slug, parent: c.parent, count: c.count, description: cleanHtml(c.description || ''), path: pathOf(c.permalink || `${ORIGIN}/product-category/${c.slug}/`), image: localUrl(c.image?.src || '') })));
  const list = [];
  for (let page = 1; page < 20; page++) {
    const { data } = await json(`${ORIGIN}/wp-json/wc/store/v1/products?per_page=100&page=${page}`);
    if (!Array.isArray(data) || !data.length) break;
    list.push(...data);
    if (data.length < 100) break;
  }
  const out = list.map((p) => ({
    id: p.id, slug: p.slug, path: pathOf(p.permalink), name: txt(p.name), sku: p.sku,
    price: p.prices?.price ? +p.prices.price / 10 ** (p.prices.currency_minor_unit || 0) : 0,
    regular: p.prices?.regular_price ? +p.prices.regular_price / 10 ** (p.prices.currency_minor_unit || 0) : 0,
    currency: (p.prices?.currency_suffix || p.prices?.currency_symbol || '').trim(),
    inStock: p.is_in_stock, purchasable: p.is_purchasable,
    short: cleanHtml(p.short_description || ''), html: cleanHtml(p.description || ''),
    images: (p.images || []).map((i) => ({ src: localUrl(i.src), thumb: localUrl(i.thumbnail), alt: i.alt || '' })),
    categories: (p.categories || []).map((c) => ({ id: c.id, name: c.name, slug: c.slug })),
    attributes: (p.attributes || []).map((a) => ({ name: a.name, values: (a.terms || []).map((t) => t.name) })),
  }));
  for (const p of out) p.headings = [{ level: 1, text: p.name }, ...headingsOf(p.short + p.html)];
  await save('products.json', out);
  console.log('products', out.length, 'cats', cats.length);
}

async function cabinets() {
  console.log('cabinets');
  const cats = await rest('/wp-json/wp/v2/cabinet_category');
  const catPages = await pool(cats.map((c) => c.link), 4, scrapePage);
  await save('cabinet-cats.json', cats.map((c, i) => ({ id: c.id, name: c.name, slug: c.slug, path: pathOf(c.link), count: c.count, description: cleanHtml(c.description || ''), parent: c.parent, page: catPages[i] })));
  const list = await rest('/wp-json/wp/v2/cabinet?_embed=wp:featuredmedia');
  const out = await pool(list, 6, async (c) => {
    const fm = c._embedded?.['wp:featuredmedia']?.[0];
    const sizes = fm?.media_details?.sizes || {};
    const r = await get(c.link);
    const $ = cheerio.load(r.body || '<html></html>');
    const scope = $('#main').length ? $('#main') : $('body');
    scope.find('#header,#footer,.sidebar,aside').remove();
    return {
      id: c.id, slug: c.slug, path: pathOf(c.link), title: txt(c.title.rendered), date: c.date, categories: c.cabinet_category,
      image: localUrl((sizes.medium_large || sizes.large || sizes.full || {}).source_url || fm?.source_url || ''),
      images: pageImages($, scope), ...metaOf($),
      text: cleanHtml(scope.find('.cabinet-description, .entry-content, .description').first().html() || ''),
    };
  });
  await save('cabinets.json', out);
  console.log('cabinets', out.length);
}

async function projects() {
  console.log('projects');
  const list = await rest('/wp-json/wp/v2/portfolio?_embed=wp:featuredmedia');
  const out = list.map((p) => {
    const $ = cheerio.load(p.content.rendered || '');
    const imgs = [];
    $('a.fg-thumb').each((_, a) => { const h = $(a).attr('href'); const im = $(a).find('img'); if (h) imgs.push({ src: localUrl(h), thumb: localUrl(im.attr('data-src-fg') || im.attr('src') || h), alt: im.attr('alt') || $(a).attr('data-caption-title') || '' }); });
    if (!imgs.length) $('img').each((_, el) => { const s = imgSrc($, el); if (s) imgs.push({ src: s, thumb: s, alt: $(el).attr('alt') || '' }); });
    const fm = p._embedded?.['wp:featuredmedia']?.[0];
    const sizes = fm?.media_details?.sizes || {};
    return { id: p.id, slug: p.slug, path: pathOf(p.link), title: txt(p.title.rendered), date: p.date, image: localUrl((sizes.medium_large || sizes.large || {}).source_url || fm?.source_url || imgs[0]?.thumb || ''), images: imgs };
  });
  await save('projects.json', out);
  console.log('projects', out.length);
}

await fs.mkdir(OUT, { recursive: true });
let extra = [];
if (want('chrome') || want('pages')) {
  const { menu, footer } = want('chrome') ? await chrome() : JSON.parse(await fs.readFile(new URL('chrome.json', OUT), 'utf8'));
  const hrefs = [];
  const walk = (items) => items.forEach((i) => { hrefs.push(i.href); if (i.children) walk(i.children); });
  walk(menu); footer.columns.forEach((c) => c.links.forEach((l) => hrefs.push(l.href)));
  extra = hrefs.filter((h) => h.startsWith('/') && !/^\/(blog|product|product-category|product-cat|prd|projects)\//.test(h) && !/\.pdf$/i.test(h) && h !== '/').map((h) => ORIGIN + h);
  extra.push(ORIGIN + '/projects/', ORIGIN + '/branch/', ORIGIN + '/shop/');
}
if (want('pages')) await pages(extra);
if (want('posts')) await posts();
if (want('products')) await products();
if (want('cabinets')) await cabinets();
if (want('projects')) await projects();
// Posts as the live page renders them (the REST content lacks what the theme adds: the in-content
// "قیمت انواع کابینت" box, the visible entry title H2, the author box), plus the shared sidebar widget.
// node tools/fetch-data.mjs posts-live
if (only === 'posts-live') {
  const list = JSON.parse(await fs.readFile(new URL('posts.json', OUT), 'utf8'));
  let sidebar = null;
  await pool(list, 5, async (p) => {
    const r = await get(ORIGIN + encodeURI(p.path));
    if (r.status !== 200) return;
    const $ = cheerio.load(r.body);
    const art = $('article.post-full').first();
    const content = art.find('.entry-content').first();
    if (content.length) p.html = cleanHtml(content.html() || '');
    p.entryTitle = art.find('h2.entry-title').first().text().replace(/\s+/g, ' ').trim();
    const au = art.find('.post-author').first();
    if (au.length) {
      const a = au.find('.name a').first();
      p.authorBox = { heading: au.find('h3').first().text().trim(), name: a.text().trim(), href: localUrl(a.attr('href') || ''), bio: au.find('.author-content').text().replace(/\s+/g, ' ').trim() };
    }
    p.headings = [{ level: 1, text: p.title }, ...headingsOf(p.html)];
    if (!sidebar) {
      const w = $('.sidebar #block-2').first();
      if (w.length) sidebar = {
        items: w.find('img').map((_, i) => ({ src: imgSrc($, i), alt: $(i).attr('alt') || '', name: $(i).closest('div').parent().find('span').first().text().trim() })).get(),
        link: { href: localUrl(w.find('a').last().attr('href') || ''), label: w.find('a').last().text().trim() },
      };
    }
  });
  await save('posts.json', list);
  if (sidebar) await save('sidebar.json', sidebar);
  console.log('posts-live', list.filter((p) => p.authorBox).length, 'with author box; sidebar', !!sidebar);
}
// Content pages the live crawl found that no sitemap lists (designer pages, team members, video, ...).
// node tools/fetch-data.mjs extra   → scraped with the page template and merged into pages.json
if (only === 'extra') {
  const index = JSON.parse(await fs.readFile(new URL('seo-index.json', OUT), 'utf8'));
  const list = Object.entries(index)
    .filter(([p, v]) => v.extra && !/\/page\/\d+\/$/.test(p) && !/^\/(author|category|product-category|product-cat|portfolio_cat)\//.test(p) && !/\.html$/.test(p))
    .map(([p]) => p);
  console.log('extra pages', list.length, list.join(' '));
  const got = await pool(list.map((p) => ORIGIN + encodeURI(p)), 4, scrapePage);
  const all = JSON.parse(await fs.readFile(new URL('pages.json', OUT), 'utf8'));
  for (const g of got) { const i = all.findIndex((x) => x.path === g.path); if (i >= 0) all[i] = g; else all.push(g); }
  await save('pages.json', all);
  console.log('pages now', all.length, got.map((g) => `${g.status} ${g.path}`).join(' | '));
}
console.log('done');
