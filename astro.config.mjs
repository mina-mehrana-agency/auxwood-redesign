import { defineConfig } from 'astro/config';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { baleDevEndpoint } from './tools/bale-dev-endpoint.mjs';

// Local preview only: pictures keep their live paths (/wp-content/uploads/...).
// The first request fetches the file from auxwood.com and keeps a copy in .cache/,
// so every later view is served from disk.
const CACHE = fileURLToPath(new URL('./.cache', import.meta.url));
const TYPES = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.gif': 'image/gif', '.svg': 'image/svg+xml', '.avif': 'image/avif', '.pdf': 'application/pdf', '.mp4': 'video/mp4', '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.xml': 'application/xml', '.json': 'application/json', '.swf': 'application/x-shockwave-flash' };
const inflight = new Map();

function remoteMedia() {
  const handler = async (req, res, next) => {
    const url = (req.url || '').split('?')[0];
    // uploads, catalogues and the static 360° / virtual-tour files that live outside WordPress
    if (!/^\/(wp-content|Catalogues|360|vtour)\//.test(url)) return next();
    let rel;
    try { rel = decodeURIComponent(url); } catch { rel = url; }
    if (rel.includes('..')) { res.statusCode = 400; return res.end(); }
    const file = path.join(CACHE, rel);
    const type = TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream';
    const send = (buf) => { res.setHeader('content-type', type); res.setHeader('cache-control', 'public, max-age=86400'); res.end(buf); };
    if (fs.existsSync(file)) return send(fs.readFileSync(file));
    try {
      if (!inflight.has(file)) {
        inflight.set(file, (async () => {
          const r = await fetch('https://auxwood.com' + encodeURI(rel), { headers: { 'user-agent': 'Mozilla/5.0 auxwood-redesign-preview' } });
          if (!r.ok) throw new Error('HTTP ' + r.status);
          const buf = Buffer.from(await r.arrayBuffer());
          fs.mkdirSync(path.dirname(file), { recursive: true });
          fs.writeFileSync(file, buf);
          return buf;
        })().finally(() => setTimeout(() => inflight.delete(file), 1000)));
      }
      send(await inflight.get(file));
    } catch (e) {
      res.statusCode = 404;
      res.end('not found');
    }
  };
  return {
    name: 'auxwood-remote-media',
    configureServer(server) { server.middlewares.use(handler); },
    configurePreviewServer(server) { server.middlewares.use(handler); },
  };
}

export default defineConfig({
  site: 'https://auxwood.com',
  trailingSlash: 'always',
  build: { format: 'directory' },
  devToolbar: { enabled: false },
  vite: { plugins: [remoteMedia(), baleDevEndpoint()] },
});
