// SEO parity: every page prints the live site's own head tags (title, description, robots, canonical,
// Open Graph, Twitter, JSON-LD schema...) exactly as auxwood.com serves them today.
// Source: data/seo-head.json, written by tools/seo-capture.mjs.
import fs from 'node:fs';

let cache: Record<string, string> | null = null;
function load() {
  if (cache) return cache;
  try {
    cache = JSON.parse(fs.readFileSync(new URL('../../data/seo-head.json', import.meta.url), 'utf8'));
  } catch {
    cache = {};
  }
  return cache!;
}

// Every live URL: status (200 / 301 / 302 / 404), redirect target, and for pages no content file covers,
// their H1, headings and links (data/seo-index.json, written by tools/seo-index.mjs).
type LiveEntry = { s: number; to?: string; extra?: boolean; h1?: string; headings?: string[]; links?: string[]; h?: string[]; l?: string[]; sb?: number };
let index: Record<string, LiveEntry> | null = null;
export function liveIndex() {
  if (index) return index;
  try { index = JSON.parse(fs.readFileSync(new URL('../../data/seo-index.json', import.meta.url), 'utf8')); } catch { index = {}; }
  return index!;
}
export const livePage = (path: string): LiveEntry | undefined => liveIndex()[pathKey(path)];

// Visible breadcrumbs follow the page's own BreadcrumbList schema (labels and links as on the live site).
export function liveCrumbs(path: string): { label: string; href: string }[] | null {
  const head = load()[pathKey(path)];
  if (!head) return null;
  for (const m of head.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)) {
    try {
      const j = JSON.parse(m[1]);
      const nodes = j['@graph'] || [j];
      const bl = nodes.find((n: any) => n['@type'] === 'BreadcrumbList');
      if (!bl) continue;
      return bl.itemListElement.map((it: any) => {
        const url = (it.item && (it.item['@id'] || it.item)) || '';
        let href = '/';
        try { href = decodeURI(new URL(url, 'https://auxwood.com').pathname); } catch { /* keep */ }
        return { label: (it.item && it.item.name) || it.name || '', href };
      });
    } catch { /* next */ }
  }
  return null;
}

// Sections the live page shows after its main content, e.g. "H2 محصولات مشابه" followed by H3 item titles.
export function liveSections(path: string, names: string[]) {
  const h = livePage(path)?.h || [];
  const out: { level: number; title: string; items: { level: number; text: string }[] }[] = [];
  let cur: (typeof out)[number] | null = null;
  for (const x of h) {
    const level = +x[1], text = x.slice(3);
    if (names.includes(text)) { cur = { level, title: text, items: [] }; out.push(cur); continue; }
    if (cur && level > cur.level) cur.items.push({ level, text });
    else if (cur && level <= cur.level) cur = null;
  }
  return out;
}

// Structured data the live page prints inside <body> (data/seo-body.json, tools/seo-body-ld.mjs).
let bodyLd: Record<string, string> | null = null;
export function liveBodyLd(path: string) {
  if (!bodyLd) { try { bodyLd = JSON.parse(fs.readFileSync(new URL('../../data/seo-body.json', import.meta.url), 'utf8')); } catch { bodyLd = {}; } }
  return bodyLd![pathKey(path)] || null;
}

export function pathKey(p: string) {
  let k = p;
  try { k = decodeURI(p); } catch { /* keep */ }
  if (!k.endsWith('/') && !/\.[a-z0-9]{2,4}$/i.test(k)) k += '/';
  return k;
}

export function liveHead(path: string) {
  const head = load()[pathKey(path)];
  if (!head) return null;
  // On a staging copy, keep search engines out without touching anything else.
  if (import.meta.env.PUBLIC_NOINDEX === '1') {
    return head.replace(/<meta name="robots"[^>]*>/, '<meta name="robots" content="noindex, nofollow">');
  }
  return head;
}
