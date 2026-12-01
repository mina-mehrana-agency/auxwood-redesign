// Content pulled from auxwood.com by tools/fetch-data.mjs. Layout is code; words and pictures come from here.
import chromeJson from '../../data/chrome.json';
import homeJson from '../../data/home.json';
import pagesJson from '../../data/pages.json';
import postsJson from '../../data/posts.json';
import postCatsJson from '../../data/post-cats.json';
import productsJson from '../../data/products.json';
import productCatsJson from '../../data/product-cats.json';
import cabinetsJson from '../../data/cabinets.json';
import cabinetCatsJson from '../../data/cabinet-cats.json';
import projectsJson from '../../data/projects.json';
import branchesJson from '../../data/branches.json';

export type Heading = { level: number; text: string };
export type MenuItem = { label: string; href: string; children?: MenuItem[] };
export type Page = { path: string; status: number; to?: string; h1?: string; seoTitle?: string; description?: string; ogImage?: string; heroImage?: string; html?: string; headings?: Heading[]; images?: { src: string; alt: string }[]; bodyClass?: string };
export type Post = { id: number; slug: string; path: string; title: string; date: string; modified: string; excerpt: string; html: string; image: string; card: string; imageAlt: string; author: string; categories: number[]; headings: Heading[] };
export type Cat = { id: number; name: string; slug: string; path: string; count: number; parent: number; description?: string; image?: string; page?: Page };
export type Product = { id: number; slug: string; path: string; name: string; sku: string; price: number; regular: number; currency: string; inStock: boolean; purchasable: boolean; short: string; html: string; images: { src: string; thumb: string; alt: string }[]; categories: { id: number; name: string; slug: string }[]; attributes: { name: string; values: string[] }[]; headings: Heading[] };
export type Cabinet = { id: number; slug: string; path: string; title: string; date: string; categories: number[]; image: string; images: { src: string; alt: string }[]; seoTitle?: string; description?: string; text?: string };
export type Project = { id: number; slug: string; path: string; title: string; date: string; image: string; images: { src: string; thumb: string; alt: string }[] };

const chromeData = chromeJson as { menu: MenuItem[]; footer: { columns: { title: string; links: { label: string; href: string }[] }[]; social: string[]; phone: string; phoneHref: string; address: string; copyright: string; enamad: string }; logo: string; topBar: string };
// the price calculator's link is «محاسبه‌گر قیمت» everywhere (Mina 2026-11-30); its page keeps its headings
export const PRICE_CALC_LABEL = 'محاسبه‌گر قیمت';
export const chrome = { ...chromeData, menu: chromeData.menu.map((m) => (m.href === '/price-calc/' ? { ...m, label: PRICE_CALC_LABEL } : m)) };
export const home = homeJson as Page;
export const pages = (pagesJson as Page[]).filter((p) => p.status === 200);
export const redirects = (pagesJson as Page[]).filter((p) => p.status === 301);
export const posts = (postsJson as Post[]).slice().sort((a, b) => b.date.localeCompare(a.date));
export const postCats = postCatsJson as Cat[];
export const products = productsJson as Product[];
export const productCats = productCatsJson as Cat[];
export const cabinets = cabinetsJson as Cabinet[];
export const cabinetCats = cabinetCatsJson as Cat[];
export const projects = (projectsJson as Project[]).slice().sort((a, b) => b.date.localeCompare(a.date));
// designer ("مجری") pages, read field by field from the live site (tools/fetch-branches.mjs)
export const branches = branchesJson as any[];

export const pageByPath = (p: string) => pages.find((x) => x.path === p);

const faDigits = '۰۱۲۳۴۵۶۷۸۹';
export const fa = (v: string | number) => String(v).replace(/\d/g, (d) => faDigits[+d]);
export const money = (n: number) => fa(new Intl.NumberFormat('en-US').format(n)).replace(/,/g, '٬');
export const jdate = (iso: string) => {
  try { return new Intl.DateTimeFormat('fa-IR-u-ca-persian', { year: 'numeric', month: 'long', day: 'numeric' }).format(new Date(iso)); } catch { return iso.slice(0, 10); }
};
export const stripTags = (s: string) => (s || '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
export const firstParagraph = (html: string) => {
  const m = (html || '').match(/<p>([\s\S]*?)<\/p>/);
  return m ? stripTags(m[1]) : '';
};
export const firstImage = (html: string) => (html || '').match(/<img src="([^"]+)"/)?.[1] || '';

// Give every h2/h3 an id and collect a contents list.
export function withAnchors(html: string) {
  const toc: { id: string; text: string; level: number }[] = [];
  let i = 0;
  const out = (html || '').replace(/<(h[23])((?: class="[^"]*")?)>([\s\S]*?)<\/\1>/g, (m, tag, cls, inner) => {
    if (cls.includes('vh')) return m;
    const text = stripTags(inner);
    if (!text) return m;
    const id = `s-${++i}`;
    toc.push({ id, text, level: +tag[1] });
    return `<${tag}${cls} id="${id}">${inner}</${tag}>`;
  });
  return { html: out, toc };
}

// Questions written as headings followed by their answer become accordions; the heading tag stays the same.
export function faqify(html: string) {
  return (html || '').replace(/<(h[3-6])>([^<]*?[؟?]\s*)<\/\1>\s*((?:<p>[\s\S]*?<\/p>\s*|<ul>[\s\S]*?<\/ul>\s*|<ol>[\s\S]*?<\/ol>\s*)+)/g,
    (_m, tag, q, a) => `<details class="faq-item"><summary><${tag}>${q.trim()}</${tag}><i aria-hidden="true"></i></summary><div class="faq__a">${a}</div></details>`)
    .replace(/(<details class="faq-item">[\s\S]*?<\/details>\s*)+/g, (run) => `<div class="faq">${run}</div>`);
}

// Layout helpers for long live pages (wording untouched):
// a run of picture + short label pairs becomes a card grid, a run of PDF links becomes download cards.
export function enhance(html: string) {
  const blocks = (html || '').split('\n');
  const out: string[] = [];
  const isFig = (b: string) => /^<figure class="solo">[\s\S]*<\/figure>$/.test(b);
  const isLabel = (b: string) => { const m = b.match(/^<(h[2-6]|p)(?: class="vh")?>([\s\S]*)<\/(?:h[2-6]|p)>$/); return !!m && stripTags(m[2]).length > 0 && stripTags(m[2]).length <= 70; };
  const isPdf = (b: string) => /^<p><a href="[^"]+\.pdf">[^<]+<\/a><\/p>$/i.test(b);
  for (let i = 0; i < blocks.length; ) {
    // the live "قیمت انواع کابینت" box (picture, title, text, link) keeps its box shape
    if (isFig(blocks[i]) && blocks[i + 1] === '<p>قیمت انواع کابینت</p>' && /^<p><a href="[^"]+">[^<]+<\/a><\/p>$/.test(blocks[i + 3] || '')) {
      out.push(`<div class="promo">${blocks[i]}<div><p class="promo__t" role="heading" aria-level="2">قیمت انواع کابینت</p>${blocks[i + 2]}${blocks[i + 3].replace('<a ', '<a class="promo__btn" ')}</div></div>`);
      i += 4;
      continue;
    }
    let j = i; const pairs: string[] = [];
    while (j + 1 < blocks.length && isFig(blocks[j]) && isLabel(blocks[j + 1])) { pairs.push(`<div class="tilegrid__item">${blocks[j]}${blocks[j + 1]}</div>`); j += 2; }
    if (pairs.length >= 3) { out.push(`<div class="tilegrid">${pairs.join('')}</div>`); i = j; continue; }
    let k = i; const pdfs: string[] = [];
    while (k < blocks.length && isPdf(blocks[k])) pdfs.push(blocks[k++]);
    if (pdfs.length >= 2) { out.push(`<div class="downloads">${pdfs.join('')}</div>`); i = k; continue; }
    // a lone «تماس با ما» link paragraph (a button on the live page) is the site's green button (Mina 2026-12-01)
    if (/^<p><a href="\/contact-us\/">[^<]+<\/a><\/p>$/.test(blocks[i])) { out.push(blocks[i].replace('<a ', '<a class="btn" ')); i++; continue; }
    out.push(blocks[i].startsWith('<table') ? `<div class="table-wrap">${blocks[i]}</div>` : blocks[i]); i++;
  }
  return out.join('\n');
}

export function catName(id: number, list: Cat[]) { return list.find((c) => c.id === id)?.name || ''; }

export const cabinetsIn = (catId: number) => cabinets.filter((c) => c.categories.includes(catId));
export const productsIn = (slug: string) => products.filter((p) => p.categories.some((c) => c.slug === slug || decodeURIComponent(c.slug) === slug));
export const cardImage = (c: Cabinet) => c.image || c.images[0]?.src || '';

export const CONTACT = {
  mobile: '۰۹۱۲۸۵۰۷۰۰۵',
  mobileHref: 'tel:+989128507005',
  phone: chrome.footer.phone,
  phoneHref: chrome.footer.phoneHref,
  email: 'info@auxwood.com',
  bale: 'https://ble.ir/auxwood', // Bale channel «کانال آکس چوب» (@auxwood)
  // the channel's post with the 2025 catalogue PDF (Mina 2026-11-30: the menu's Bale item opens this post itself)
  baleCatalogue: 'https://ble.ir/auxwood/5870965362282912781/1795520273005',
  // the contact page's messenger links (live site), also in the footer beside Bale
  whatsapp: 'https://api.whatsapp.com/send?phone=989128507005',
  telegram: 'http://t.me/auxchoob_admin',
};

// Head office: the pin of the Google place «Aux Choob» (the embed's centre sits ~400 m off it)
// and the map the live contact page embeds.
const OFFICE_AT = '35.728676,51.5609807';
export const OFFICE = {
  map: 'https://www.google.com/maps/embed?pb=!1m14!1m8!1m3!1d12955.405157557616!2d51.565097845507815!3d35.72987568672471!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x3f8e1d9c89ee2259%3A0xffa511dd3253b3e9!2sAux%20Choob!5e0!3m2!1sen!2sus!4v1657959217568!5m2!1sen!2sus',
  routes: [
    { label: 'بلد', href: `https://balad.ir/location?latitude=35.728676&longitude=51.5609807&zoom=16.5` },
    { label: 'نشان', href: `https://neshan.org/maps/@${OFFICE_AT},16.0z,0.0p` },
    { label: 'گوگل مپ', href: `https://www.google.com/maps/dir/?api=1&destination=${OFFICE_AT}` },
  ],
};
