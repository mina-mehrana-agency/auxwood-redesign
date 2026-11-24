// Compares every live URL (data/seo-live.json) with the local redesign and lists every SEO difference.
// Usage: node tools/seo-diff.mjs [http://127.0.0.1:4621] [path-filter]
// Output: data/seo-report.json + data/seo-report.csv (one row per difference).
import fs from 'node:fs/promises';
import * as cheerio from 'cheerio';

const BASE = process.argv[2] || 'http://127.0.0.1:4621';
const FILTER = process.argv[3] || '';
const live = JSON.parse(await fs.readFile(new URL('../data/seo-live.json', import.meta.url), 'utf8'));
const SKIP = /^\/(wp-admin|wp-json|wp-content|wp-includes|cdn-cgi)|\/feed\/?$|\.(jpe?g|png|webp|gif|svg|pdf|zip|rar|mp4|css|js|xml|txt)$/i;
const norm = (u) => {
  try {
    const x = new URL(u, 'https://auxwood.com/');
    if (!/^(www\.)?auxwood\.com$|^127\.0\.0\.1$/.test(x.hostname)) return null;
    let p = decodeURI(x.pathname);
    if (!p.endsWith('/') && !/\.[a-z0-9]{2,4}$/i.test(p)) p += '/';
    return p;
  } catch { return null; }
};
const words = (t) => (t || '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim().split(' ').filter((w) => w.length > 1);

function analyse(html) {
  const $ = cheerio.load(html);
  const tag = (s, a = 'content') => $(s).first().attr(a) ?? null;
  const ld = $('script[type="application/ld+json"]').map((_, e) => $(e).html()).get();
  const types = [];
  for (const raw of ld) {
    try { const walk = (o) => { if (!o || typeof o !== 'object') return; if (Array.isArray(o)) return o.forEach(walk); if (o['@type']) types.push([].concat(o['@type']).join('+')); if (o['@graph']) walk(o['@graph']); }; walk(JSON.parse(raw)); } catch { types.push('INVALID'); }
  }
  const body = $('body').clone();
  body.find('script,style,noscript,template,dialog').remove();
  const links = new Set();
  body.find('a[href]').each((_, a) => { const p = norm($(a).attr('href')); if (p && !SKIP.test(p)) links.add(p); });
  return {
    title: $('title').first().text().trim(),
    description: tag('meta[name="description"]'), robots: tag('meta[name="robots"]'), canonical: tag('link[rel="canonical"]', 'href'),
    prev: tag('link[rel="prev"]', 'href'), next: tag('link[rel="next"]', 'href'),
    og: Object.fromEntries($('meta[property^="og:"]').map((_, e) => [[$(e).attr('property'), $(e).attr('content')]]).get()),
    schema: types,
    headings: body.find('h1,h2,h3,h4,h5,h6').map((_, h) => `H${h.tagName[1]} ${$(h).text().replace(/\s+/g, ' ').trim()}`).get(),
    links: [...links],
    alts: body.find('img').map((_, i) => ($(i).attr('alt') || '').trim()).get().filter(Boolean),
    text: body.text().replace(/\s+/g, ' '),
  };
}

// Heading outline diff: what is missing, extra, or out of order (longest common subsequence).
function outlineDiff(a, b) {
  const n = a.length, m = b.length;
  const dp = Array.from({ length: n + 1 }, () => new Int32Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
  const missing = [], extra = [];
  let i = 0, j = 0;
  while (i < n && j < m) { if (a[i] === b[j]) { i++; j++; } else if (dp[i + 1][j] >= dp[i][j + 1]) missing.push(a[i++]); else extra.push(b[j++]); }
  while (i < n) missing.push(a[i++]);
  while (j < m) extra.push(b[j++]);
  return { missing, extra };
}

const rows = [];
const add = (path, kind, liveV, localV) => rows.push({ path, kind, live: liveV, local: localV });
const paths = Object.keys(live).filter((p) => p.includes(FILTER));
let k = 0;
const summary = { urls: paths.length, ok: 0 };
await Promise.all(Array.from({ length: 3 }, async () => {
  while (k < paths.length) {
    const path = paths[k++];
    const L = live[path];
    let r;
    for (let t = 1; t <= 4 && !r; t++) { try { r = await fetch(BASE + encodeURI(path), { redirect: 'manual' }); } catch (e) { if (t === 4) { add(path, 'fetch-error', '', e.message); } else await new Promise((ok) => setTimeout(ok, 1500 * t)); } }
    if (!r) continue;
    const html = r.status === 200 ? await r.text() : '';
    const refresh = html.match(/http-equiv="refresh" content="0;url=([^"]+)"/);
    const localStatus = refresh ? 301 : r.status;
    const localTo = refresh ? norm(refresh[1]) : r.headers.get('location') ? norm(r.headers.get('location')) : null;
    const before = rows.length;
    if (L.status >= 300 && L.status < 400) {
      if (!(localStatus >= 300 && localStatus < 400)) add(path, 'status', `${L.status} → ${L.to}`, String(localStatus));
      else if (L.to && localTo && norm(L.to) !== localTo) add(path, 'redirect-target', L.to, localTo);
    } else if (L.status !== 200) {
      if (localStatus === 200) add(path, 'status', String(L.status), '200');
    } else if (localStatus !== 200) {
      add(path, 'status', '200', String(localStatus));
    } else {
      const N = analyse(html);
      for (const f of ['title', 'description', 'robots', 'canonical', 'prev', 'next']) if ((L[f] ?? null) !== (N[f] ?? null)) add(path, f, L[f], N[f]);
      for (const key of new Set([...Object.keys(L.og || {}), ...Object.keys(N.og)])) if ((L.og || {})[key] !== N.og[key]) add(path, key, (L.og || {})[key], N.og[key]);
      if ((L.schema || []).join('|') !== N.schema.join('|')) add(path, 'schema', (L.schema || []).join(', '), N.schema.join(', '));
      const od = outlineDiff(L.headings || [], N.headings);
      od.missing.forEach((h) => add(path, 'heading-missing', h, ''));
      od.extra.forEach((h) => add(path, 'heading-extra', '', h));
      const nl = new Set(N.links);
      (L.links || []).filter((l) => !nl.has(l)).forEach((l) => add(path, 'link-missing', l, ''));
      const na = new Set(N.alts);
      [...new Set(L.alts || [])].filter((a) => !na.has(a)).forEach((a) => add(path, 'alt-missing', a, ''));
      const lw = words(L.text), nw = new Set(words(N.text));
      // the live text was read without spaces between elements ("رنگآکس"): a word made of two local words counts
      const has = (w) => nw.has(w) || [...Array(w.length - 1).keys()].some((i) => i > 0 && nw.has(w.slice(0, i)) && nw.has(w.slice(i)));
      if (lw.length) {
        const miss = lw.filter((w) => !has(w));
        const cover = 1 - miss.length / lw.length;
        if (cover < 0.995) add(path, 'text-coverage', `${lw.length} words`, `${(cover * 100).toFixed(1)}% · missing: ${[...new Set(miss)].slice(0, 25).join(' ')}`);
      }
    }
    if (rows.length === before) summary.ok++;
  }
}));
rows.sort((a, b) => a.path.localeCompare(b.path) || a.kind.localeCompare(b.kind));
const byKind = {};
for (const r of rows) byKind[r.kind] = (byKind[r.kind] || 0) + 1;
summary.byKind = byKind;
summary.pagesWithDiffs = new Set(rows.map((r) => r.path)).size;
await fs.writeFile(new URL('../data/seo-report.json', import.meta.url), JSON.stringify({ summary, rows }, null, 1));
const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
await fs.writeFile(new URL('../data/seo-report.csv', import.meta.url), '﻿path,kind,live,local\n' + rows.map((r) => [r.path, r.kind, r.live, r.local].map(esc).join(',')).join('\n'));
console.log(JSON.stringify(summary, null, 1));
