// Local stand-in for the AUX Bale Leads WordPress plugin, so its forms can be tested on localhost.
// Answers the same routes as the plugin, checks the fields, keeps a copy under .leads/, and sends the details
// to the Bale bot(s) in BALE_TOKEN / BALE_CHAT_ID (.bale.local):
//   POST /wp-json/aux-bale/v1/lead       "save picture" on the price calculator (phone + picture + choices)
//   POST /wp-json/aux-bale/v1/complaint  the complaint form about a designer (/branch-complaint/)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const LEADS = path.join(ROOT, '.leads');
const ROUTE = '/wp-json/aux-bale/v1/lead';
const COMPLAINT = '/wp-json/aux-bale/v1/complaint';
const DESIGNERS = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/branches.json'), 'utf8')).map((b) => b.name);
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

const digits = (raw) => String(raw || '')
  .replace(/[۰-۹]/g, (c) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(c)))
  .replace(/[٠-٩]/g, (c) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(c)))
  .replace(/\D/g, '');

// Any Iranian phone number, mobile or landline with its area code: 0 + 10 digits ('' otherwise).
export function normAnyPhone(raw) {
  let d = digits(raw);
  if (d.startsWith('0098')) d = '0' + d.slice(4);
  else if (d.startsWith('98') && d.length === 12) d = '0' + d.slice(2);
  else if (d.length === 10 && /^[1-9]/.test(d)) d = '0' + d;
  return /^0[1-9]\d{9}$/.test(d) ? d : '';
}

// A person's name: letters (Persian or Latin), spaces and the half-space only, at least 3 letters.
export const validName = (s) => /^[\p{L}\p{M}\u200c ]+$/u.test(s) && (s.match(/\p{L}/gu) || []).length >= 3;
const validEmail = (s) => /^[^\s@<>]+@[^\s@<>]+\.[a-z]{2,}$/i.test(s);

export function normPhone(raw) {
  let d = digits(raw);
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

// kind 'quote' = the price request form («فرم درخواست قیمت»: name + note too), 'consult' = the consultation
// form on every page («درخواست مشاوره»: name + note, no price); otherwise "save picture".
export function caption({ phone, items, page, price, kind, name, note }) {
  const when = new Intl.DateTimeFormat('fa-IR-u-ca-persian', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Tehran' }).format(new Date());
  const amount = cleanPrice(price);
  // the title says which one it is: the price request form, or a downloaded design picture
  const titles = {
    quote: '📋 فرم درخواست قیمت — مشتری فرم را پر کرده است',
    consult: '💬 درخواست مشاوره — مشتری فرم مشاوره را پر کرده است',
    save: '⬇️ دانلود تصویر طرح — مشتری تصویر را ذخیره کرده است',
  };
  const lines = [titles[kind] || titles.save];
  if (name) lines.push(`👤 ${name}`);
  lines.push(`📞 ${phone}`);
  if (kind !== 'consult') lines.push(`💰 مبلغ حدودی: ${amount ? amount + ' تومان' : 'محاسبه نشده'}`);
  if (note) lines.push(`📝 ${note}`);
  lines.push('');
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

// The Bale message for a complaint about a designer.
export function complaintText(c) {
  const when = new Intl.DateTimeFormat('fa-IR-u-ca-persian', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Tehran' }).format(new Date());
  const lines = [
    '📣 شکایت از مجری',
    `🛠 مجری: ${c.designer}`,
    `☎️ شماره تماس مجری: ${c.designerPhone}`,
    `📍 آدرس پروژه: ${c.address}`,
    '',
    `👤 ${c.name}`,
    `📞 ${c.phone}`,
  ];
  if (c.email) lines.push(`✉️ ${c.email}`);
  lines.push('', '📝 توضیحات:', c.text, '', `🕒 ${when}`);
  if (c.page) lines.push(c.page);
  let text = lines.join('\n');
  if (text.length > 4000) text = text.slice(0, 3999) + '…';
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
    const route = (req.url || '').split('?')[0].replace(/\/$/, '');
    if (route !== ROUTE && route !== COMPLAINT) return next();
    const reply = (status, body) => { res.statusCode = status; res.setHeader('content-type', 'application/json; charset=utf-8'); res.end(JSON.stringify(body)); };
    if (req.method !== 'POST') return reply(405, { ok: false, message: 'POST only' });
    let data;
    try { data = JSON.parse(await readBody(req)); } catch (e) { return reply(e.code === 413 ? 413 : 400, { ok: false, message: e.code === 413 ? 'too large' : 'bad json' }); }
    if (data.website) return reply(200, { ok: true }); // honeypot: bots fill the hidden field
    // at most 6 per route and IP every 10 minutes
    const limited = () => {
      const key = route + '|' + (req.socket.remoteAddress || '');
      const now = Date.now();
      const recent = (hits.get(key) || []).filter((t) => now - t < 10 * 60 * 1000);
      if (recent.length >= 6) return true;
      hits.set(key, [...recent, now]);
      return false;
    };
    if (route === COMPLAINT) return complaint(data, reply, limited);
    const phone = normPhone(data.phone);
    if (!phone) return reply(400, { ok: false, message: 'شماره موبایل معتبر نیست' });
    const kind = data.kind === 'quote' || data.kind === 'consult' ? data.kind : 'save';
    const named = kind !== 'save';
    const name = named ? clean(data.name, 60) : '';
    const note = named ? clean(data.note, 300) : '';
    if (named && !validName(name)) return reply(400, { ok: false, message: 'نام معتبر نیست', fields: ['name'] });
    if (limited()) return reply(429, { ok: false, message: 'too many requests' });

    let jpeg = null;
    const m = typeof data.image === 'string' && data.image.match(/^data:image\/(jpeg|png);base64,(.+)$/);
    if (m) {
      const buf = Buffer.from(m[2], 'base64');
      const isJpeg = buf[0] === 0xff && buf[1] === 0xd8, isPng = buf[0] === 0x89 && buf[1] === 0x50;
      if ((isJpeg || isPng) && buf.length <= 5 * 1024 * 1024) jpeg = buf;
    }
    const text = caption({ phone, items: data.items, page: data.page, price: data.price, kind, name, note });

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
    fs.writeFileSync(baseName + '.json', JSON.stringify({ kind, name, phone, note, items: data.items, page: data.page, caption: text, ...result }, null, 2));
    if (!cfg.token || !cfg.chats.length) return reply(503, { ok: false, stored: true, message: 'Bale bot not configured (BALE_TOKEN / BALE_CHAT_ID in .bale.local)' });
    return reply(200, { ok: true, sent: result.sent, ...(result.sent ? {} : { errors: result.errors }) });
  };
  // Complaint form: every field is checked again here (the page checks them too).
  const complaint = async (data, reply, limited) => {
    const c = {
      name: clean(data.name, 60), phone: normAnyPhone(data.phone), email: clean(data.email, 100),
      designer: clean(data.designer, 80), designerPhone: normAnyPhone(data.designerPhone),
      address: clean(data.address, 200),
      text: String(data.text ?? '').replace(/[\u0000-\u0008\u000b-\u001f<>]/g, ' ').trim().slice(0, 2000),
      page: clean(data.page, 200),
    };
    const bad = [];
    if (!validName(c.name)) bad.push('name');
    if (!c.phone) bad.push('phone');
    if (c.email && !validEmail(c.email)) bad.push('email');
    if (!DESIGNERS.includes(c.designer)) bad.push('designer');
    if (!c.designerPhone) bad.push('designerPhone');
    if (c.address.length < 3) bad.push('address');
    if (c.text.length < 3) bad.push('text');
    if (bad.length) return reply(400, { ok: false, message: 'invalid fields', fields: bad });
    if (limited()) return reply(429, { ok: false, message: 'too many requests' });
    const text = complaintText(c);
    const dir = path.join(LEADS, new Date().toISOString().slice(0, 10));
    fs.mkdirSync(dir, { recursive: true });
    const file = path.join(dir, `${new Date().toISOString().slice(11, 19).replace(/:/g, '')}-complaint-${c.phone}.json`);
    const cfg = env();
    let result = { sent: false, errors: ['not configured'] };
    if (cfg.token && cfg.chats.length) result = await sendBale(cfg, text, null);
    fs.writeFileSync(file, JSON.stringify({ kind: 'complaint', ...c, message: text, ...result }, null, 2));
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
