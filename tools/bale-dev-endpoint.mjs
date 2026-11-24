// Local stand-in for the AUX Bale Leads WordPress plugin, so the "save picture" flow can be tested on localhost.
// Answers POST /wp-json/aux-bale/v1/lead exactly like the plugin: checks the phone, keeps a copy of the lead
// under .leads/, and sends the picture + details to the Bale bot(s) in BALE_TOKEN / BALE_CHAT_ID (.bale.local).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const LEADS = path.join(ROOT, '.leads');
const ROUTE = '/wp-json/aux-bale/v1/lead';
const MAX_BODY = 6 * 1024 * 1024;
const hits = new Map(); // ip -> [timestamps]

function env() {
  const out = {};
  // .bale.local first: Vite restarts the dev server whenever a .env file changes, so the secrets live elsewhere.
  for (const f of ['.bale.local', '.env.local', '.env']) {
    const p = path.join(ROOT, f);
    if (!fs.existsSync(p)) continue;
    for (const line of fs.readFileSync(p, 'utf8').split(/\r?\n/)) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
      if (m && !(m[1] in out)) out[m[1]] = m[2].replace(/^["']|["']$/g, '');
    }
  }
  return { token: process.env.BALE_TOKEN || out.BALE_TOKEN || '', chats: (process.env.BALE_CHAT_ID || out.BALE_CHAT_ID || '').split(',').map((s) => s.trim()).filter(Boolean) };
}

export function normPhone(raw) {
  let d = String(raw || '')
    .replace(/[۰-۹]/g, (c) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(c)))
    .replace(/[٠-٩]/g, (c) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(c)))
    .replace(/\D/g, '');
  if (d.startsWith('0098')) d = '0' + d.slice(4);
  else if (d.startsWith('98') && d.length === 12) d = '0' + d.slice(2);
  else if (d.length === 10 && d.startsWith('9')) d = '0' + d;
  return /^09\d{9}$/.test(d) ? d : ''; // Iranian mobile numbers only
}

const clean = (s, n = 120) => String(s ?? '').replace(/[\u0000-\u001f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);

// The price the visitor saw after «محاسبه قیمت» (digits and separators only), or '' if not calculated.
export function cleanPrice(p) {
  const s = String(p ?? '').trim();
  return /^[0-9۰-۹،,٬ ]{1,24}$/.test(s) && /[0-9۰-۹]/.test(s) ? s : '';
}

export function caption({ phone, items, page, price }) {
  const when = new Intl.DateTimeFormat('fa-IR-u-ca-persian', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Tehran' }).format(new Date());
  const amount = cleanPrice(price);
  const lines = ['📩 درخواست جدید از محاسبه قیمت', `📞 ${phone}`, `💰 مبلغ حدودی: ${amount ? amount + ' تومان' : 'محاسبه نشده'}`, ''];
  for (const it of (Array.isArray(items) ? items : []).slice(0, 20)) {
    const k = clean(it?.k, 60), v = clean(it?.v, 80);
    if (k && v) lines.push(`${k}: ${v}`);
  }
  lines.push('', `🕒 ${when}`);
  if (page) lines.push(clean(page, 200));
  let text = lines.join('\n');
  if (text.length > 1000) text = text.slice(0, 999) + '…';
  return text;
}

async function sendBale({ token, chats }, text, jpeg) {
  const base = `https://tapi.bale.ai/bot${token}`;
  let ok = 0;
  const errors = [];
  for (const chat of chats) {
    try {
      let r;
      if (jpeg) {
        const fd = new FormData();
        fd.append('chat_id', chat);
        fd.append('caption', text);
        fd.append('photo', new Blob([jpeg], { type: 'image/jpeg' }), 'aux-design.jpg');
        r = await (await fetch(`${base}/sendPhoto`, { method: 'POST', body: fd })).json();
      }
      if (!r || !r.ok) {
        r = await (await fetch(`${base}/sendMessage`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ chat_id: chat, text }) })).json();
      }
      if (r.ok) ok++; else errors.push(`${chat}: ${r.description || 'error'}`);
    } catch (e) {
      errors.push(`${chat}: ${e.message}`);
    }
  }
  return { sent: ok > 0, errors };
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => { size += c.length; if (size > MAX_BODY) { reject(Object.assign(new Error('too large'), { code: 413 })); req.destroy(); } else chunks.push(c); });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

export function baleDevEndpoint() {
  const handler = async (req, res, next) => {
    if ((req.url || '').split('?')[0].replace(/\/$/, '') !== ROUTE) return next();
    const reply = (status, body) => { res.statusCode = status; res.setHeader('content-type', 'application/json; charset=utf-8'); res.end(JSON.stringify(body)); };
    if (req.method !== 'POST') return reply(405, { ok: false, message: 'POST only' });
    let data;
    try { data = JSON.parse(await readBody(req)); } catch (e) { return reply(e.code === 413 ? 413 : 400, { ok: false, message: e.code === 413 ? 'too large' : 'bad json' }); }
    if (data.website) return reply(200, { ok: true }); // honeypot: bots fill the hidden field
    const phone = normPhone(data.phone);
    if (!phone) return reply(400, { ok: false, message: 'شماره موبایل معتبر نیست' });
    const ip = req.socket.remoteAddress || '';
    const now = Date.now();
    const recent = (hits.get(ip) || []).filter((t) => now - t < 10 * 60 * 1000);
    if (recent.length >= 6) return reply(429, { ok: false, message: 'too many requests' });
    hits.set(ip, [...recent, now]);

    let jpeg = null;
    const m = typeof data.image === 'string' && data.image.match(/^data:image\/(jpeg|png);base64,(.+)$/);
    if (m) {
      const buf = Buffer.from(m[2], 'base64');
      const isJpeg = buf[0] === 0xff && buf[1] === 0xd8, isPng = buf[0] === 0x89 && buf[1] === 0x50;
      if ((isJpeg || isPng) && buf.length <= 5 * 1024 * 1024) jpeg = buf;
    }
    const text = caption({ phone, items: data.items, page: data.page, price: data.price });

    // keep a local copy of every lead
    const day = new Date().toISOString().slice(0, 10);
    const dir = path.join(LEADS, day);
    fs.mkdirSync(dir, { recursive: true });
    const stamp = new Date().toISOString().slice(11, 19).replace(/:/g, '');
    const baseName = path.join(dir, `${stamp}-${phone}`);
    if (jpeg) fs.writeFileSync(baseName + '.jpg', jpeg);

    const cfg = env();
    let result = { sent: false, errors: ['not configured'] };
    if (cfg.token && cfg.chats.length) result = await sendBale(cfg, text, jpeg);
    fs.writeFileSync(baseName + '.json', JSON.stringify({ phone, items: data.items, page: data.page, caption: text, ...result }, null, 2));
    if (!cfg.token || !cfg.chats.length) return reply(503, { ok: false, stored: true, message: 'Bale bot not configured (BALE_TOKEN / BALE_CHAT_ID in .bale.local)' });
    return reply(200, { ok: true, sent: result.sent, ...(result.sent ? {} : { errors: result.errors }) });
  };
  // Run before Astro's own middleware: Astro puts its trailing-slash check first in a post hook,
  // so this post hook (which runs after Astro's) puts the lead route in front of it.
  const first = (server) => () => { server.middlewares.stack.unshift({ route: '', handle: handler }); };
  return {
    name: 'aux-bale-dev-endpoint',
    configureServer: first,
    configurePreviewServer: first,
  };
}
