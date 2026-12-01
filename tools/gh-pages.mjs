// Prepares the built site (dist) for the GitHub Pages preview, where it lives under /<repo>/ instead of the domain
// root (after mina-mehrana-agency/gameplex-demo's tool):
// - photos and files that only live on auxwood.com (/wp-content/, /Catalogues/, /360/, /vtour/) point there;
// - every other root-relative link to this site's own pages and files gets the /<repo>/ prefix;
// - every page is noindex, nofollow (a preview copy of the live site must not be indexed).
// usage: node tools/gh-pages.mjs dist <repo>
import fs from 'node:fs';
import path from 'node:path';

const [dir = 'dist', baseArg = '/'] = process.argv.slice(2);
const base = '/' + baseArg.replace(/^\/+|\/+$/g, '');
if (base === '/') { console.log('base is /, nothing to do'); process.exit(0); }

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const before = `(["'\`(=,\\s]|&quot;|&#34;|&#39;)`;
// 1 live-only files: to auxwood.com
const live = new RegExp(`${before}/(?=(?:wp-content|Catalogues|360|vtour)/)`, 'g');
// 2 html attributes that hold a root-relative url
const attr = /(\s(?:href|src|action|poster|data-[\w-]+)=)(["'])\/(?!\/)/g;
// 3 inside scripts, styles and json: "/<a top-level name this site serves>" (Persian names also percent-encoded)
const names = new Set();
for (const n of fs.readdirSync(dir)) {
  names.add(n);
  const e = encodeURIComponent(n);
  names.add(e); names.add(e.replace(/%[0-9A-F]{2}/g, (m) => m.toLowerCase()));
}
const own = new RegExp(`${before}/(?=(?:${[...names].map(esc).join('|')})(?:[/?#&"'\`)\\s,]|$))`, 'g');
// 4 inside scripts: the home address with only a query, e.g. the header search's `/?s=…`
//   (Mina 2026-12-01: it opened the bare github.io domain, a 404)
const query = new RegExp(`${before}/(?=\\?)`, 'g');
const robots = /<meta\s+name=["']robots["'][^>]*>/gi;
const NOINDEX = '<meta name="robots" content="noindex, nofollow">';

let files = 0, hits = 0;
(function walk(d) {
  for (const n of fs.readdirSync(d)) {
    const p = path.join(d, n);
    if (fs.statSync(p).isDirectory()) { walk(p); continue; }
    if (!/\.(html|css|js|mjs|json|svg|webmanifest)$/.test(n)) continue;
    const s = fs.readFileSync(p, 'utf8');
    let c = 0;
    let out = s.replace(live, (m, q) => { c++; return `${q}https://auxwood.com/`; });
    if (n.endsWith('.html')) {
      out = out.replace(attr, (m, a, q) => { c++; return `${a}${q}${base}/`; });
      out = out.replace(robots, () => { c++; return ''; }).replace(/<head(\s[^>]*)?>/i, (m) => { c++; return `${m}${NOINDEX}`; });
    }
    if (n.endsWith('.json')) out = out.replace(/(")\/(?=[^/"])/g, (m, q) => { c++; return `${q}${base}/`; });
    else out = out.replace(own, (m, q) => { c++; return `${q}${base}/`; }).replace(query, (m, q) => { c++; return `${q}${base}/`; });
    if (c) { fs.writeFileSync(p, out); files++; hits += c; }
  }
})(dir);
console.log(`rewrote ${hits} links in ${files} files for ${base}/`);
