// Price calculator page: live show/hide rules (same as the live Forminator form), live 3D preview,
// and "save picture" that first asks for a phone number and sends it to the Bale bot.
import { createKitchen } from './kitchen3d.js';

// Where the phone number + design go: the AUX Bale Leads WordPress plugin route.
// The local dev server answers the same route (astro.config.mjs) so it can be tested here.
const ENDPOINT = '/wp-json/aux-bale/v1/lead';

const f = document.getElementById('pc') as HTMLFormElement;
const val = (n: string) => (f.querySelector(`[name="${n}"]:checked`) as HTMLInputElement | null)?.value || '';
const latin = (s: string) => String(s || '').replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d))).replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
const num = (n: string) => { const el = f.elements.namedItem(n) as HTMLInputElement | null; const v = parseFloat(latin(el?.value || '')); return isFinite(v) && v > 0 ? v : 0; };
const fa = (v: string | number) => String(v).replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[+d]);

const rules: Record<string, () => boolean> = {
  'html-4': () => val('select-1') === 'cabinet',
  'html-3': () => val('select-1') === 'closet',
  'number-2': () => val('select-1') === 'cabinet',
  'number-3': () => !(val('select-1') === 'closet' || val('select-4') === 'linear'),
  'number-4': () => !(val('select-1') === 'closet' || val('select-4') === 'lshape' || val('select-4') === 'linear'),
  'number-5': () => val('select-4') === 'full' && val('select-1') === 'cabinet',
  'number-6': () => val('select-1') === 'closet',
  'number-7': () => val('select-1') === 'closet',
  'radio-5': () => !(val('select-4') === 'full' || val('select-1') === 'closet'),
  'number-1': () => val('radio-5') === 'yes' && val('select-1') !== 'closet' && val('select-4') !== 'full',
};
const shown = (n: string) => !!val('select-1') && rules[n]();
const shapeImg: Record<string, Record<string, string>> = {
  cabinet: { lshape: 'l-j2.png', linear: 'line-j.png', ushape: 'u-j.png', full: 'closed.png' },
  closet: { lshape: 'closet-L.png', linear: 'closet-line.png', ushape: 'closet-u.png', full: 'closet-u.png' },
};
const picked = document.getElementById('picked')!;
const plan = document.getElementById('pcShape') as HTMLImageElement;

// What the visitor chose, as label / value pairs (summary, saved picture, Bale message).
function items() {
  const out: { k: string; v: string }[] = [];
  f.querySelectorAll('fieldset').forEach((fs) => {
    fs.querySelectorAll('.seg').forEach((seg) => {
      const c = seg.querySelector('input:checked') as HTMLInputElement | null;
      const wrap = seg.closest('[data-show]') as HTMLElement | null;
      if (!c || wrap?.hidden) return;
      const k = wrap?.dataset.show === 'radio-5' ? 'جزیره داشته باشد؟' : (fs.querySelector('legend')?.textContent || '').replace(/[*۱-۹]/g, '').trim();
      out.push({ k, v: (c.nextElementSibling?.textContent || '').trim() });
    });
    fs.querySelectorAll<HTMLElement>('label.num').forEach((l) => {
      const inp = l.querySelector('input') as HTMLInputElement;
      if (l.hidden || !num(inp.name)) return;
      out.push({ k: (l.querySelector('span')?.textContent || '').replace('*', '').trim(), v: fa(num(inp.name)) });
    });
  });
  return out;
}
function state() {
  return {
    type: val('select-1') || 'cabinet', style: val('select-2'), material: val('select-3'), shape: val('select-4'),
    walls: ['number-2', 'number-3', 'number-4', 'number-5'].map((n) => (shown(n) ? num(n) : 0)),
    length: num('number-6'), height: num('number-7'),
    island: shown('radio-5') ? val('radio-5') : 'no', islandLen: num('number-1'),
  };
}

let kitchen: ReturnType<typeof createKitchen> | null = null;
let timer = 0;
function update() {
  const has = !!val('select-1');
  f.querySelectorAll('[data-needs]').forEach((el) => el.classList.toggle('is-off', !has));
  f.querySelectorAll<HTMLElement>('[data-show]').forEach((el) => {
    const on = has && rules[el.dataset.show!]();
    el.hidden = !on;
    el.querySelectorAll<HTMLInputElement>('input[type=number]').forEach((i) => (i.required = on));
  });
  f.querySelectorAll<HTMLElement>('.guide__opt').forEach((b) => {
    const on = b.dataset.val === val('select-4');
    b.classList.toggle('is-on', on);
    b.setAttribute('aria-pressed', String(on));
  });
  const next = '/wp-content/uploads/2025/10/' + shapeImg[val('select-1') || 'cabinet'][val('select-4') || 'lshape'];
  if (!plan.src.endsWith(next)) plan.src = next;
  picked.innerHTML = items().map((i) => `<div><dt>${i.k}</dt><dd>${i.v}</dd></div>`).join('');
  clearTimeout(timer);
  timer = window.setTimeout(() => kitchen?.update(state()), 120);
}
f.addEventListener('change', update);
f.addEventListener('input', update);
// Clicking a guide picture selects the same wall shape as its chip.
f.addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest('.guide__opt') as HTMLElement | null;
  if (!b) return;
  const r = f.querySelector(`[name="select-4"][value="${b.dataset.val}"]`) as HTMLInputElement | null;
  if (r && !r.checked) r.click();
});
f.addEventListener('submit', (e) => { e.preventDefault(); if (f.reportValidity()) document.getElementById('pcResult')!.hidden = false; });

// 3D view; canvas labels need the site font first.
const host = document.getElementById('pc3d')!;
document.fonts.ready.then(() => {
  try {
    kitchen = createKitchen(host);
    kitchen.update(state());
    host.classList.add('is-ready');
  } catch (err) {
    console.error(err);
    host.classList.add('is-failed');
  }
});
document.getElementById('pcReset')!.addEventListener('click', () => kitchen?.resetView());
update();

// ---------- save the picture (phone number first) ----------
const dlg = document.getElementById('saveDlg') as HTMLDialogElement;
const form = document.getElementById('saveForm') as HTMLFormElement;
const err = document.getElementById('saveErr')!;
const go = document.getElementById('saveGo') as HTMLButtonElement;
const logo = new Image();
logo.src = '/brand/logo-white.png';

function compose() {
  const W = 1600, H3 = 1000, band = 190;
  const shot = kitchen!.snapshot(W, H3);
  const c = document.createElement('canvas');
  c.width = W; c.height = H3 + band;
  const g = c.getContext('2d')!;
  g.drawImage(shot, 0, 0);
  if (plan.complete && plan.naturalWidth) { // the wall-shape plan, bottom right, as on the page
    const s = 150 / Math.max(plan.naturalWidth, plan.naturalHeight);
    const w = plan.naturalWidth * s, h = plan.naturalHeight * s;
    g.fillStyle = 'rgba(255,255,255,0.9)';
    g.beginPath(); g.roundRect(W - w - 64, H3 - h - 64, w + 40, h + 40, 22); g.fill();
    g.drawImage(plan, W - w - 44, H3 - h - 44, w, h);
  }
  g.fillStyle = '#16171a';
  g.fillRect(0, H3, W, band);
  if (logo.complete && logo.naturalWidth) g.drawImage(logo, 56, H3 + (band - 70) / 2, 161, 70);
  g.direction = 'rtl'; g.textAlign = 'right'; g.fillStyle = '#fff';
  g.font = '700 34px IRANSans, Tahoma, sans-serif';
  g.fillText('طرح شما در آکس چوب', W - 56, H3 + 64);
  g.font = '400 24px IRANSans, Tahoma, sans-serif';
  g.fillStyle = 'rgba(255,255,255,0.78)';
  const words = items().map((i) => i.v).join('  ·  ').split(' ');
  let row = '', y = H3 + 112;
  for (const w of words) {
    const t = row ? row + ' ' + w : w;
    if (g.measureText(t).width > W - 360 && row) { g.fillText(row, W - 56, y); row = w; y += 36; } else row = t;
  }
  if (row) g.fillText(row, W - 56, y);
  return c.toDataURL('image/jpeg', 0.86);
}
function download(url: string) {
  const a = document.createElement('a');
  a.href = url;
  a.download = `aux-design-${new Date().toISOString().slice(0, 10)}.jpg`;
  document.body.appendChild(a); a.click(); a.remove();
}
function normPhone(raw: string) {
  let d = latin(raw).replace(/\D/g, '');
  if (d.startsWith('0098')) d = '0' + d.slice(4);
  else if (d.startsWith('98') && d.length === 12) d = '0' + d.slice(2);
  else if (d.length === 10 && d.startsWith('9')) d = '0' + d;
  return /^0\d{10}$/.test(d) ? d : '';
}

document.getElementById('pcSave')!.addEventListener('click', () => {
  if (!kitchen) return;
  err.hidden = true; go.disabled = false; go.textContent = 'ذخیره تصویر';
  (document.getElementById('saveThumb') as HTMLImageElement).src = kitchen.snapshot(480, 300).toDataURL('image/jpeg', 0.8);
  dlg.showModal();
  setTimeout(() => (form.elements.namedItem('phone') as HTMLInputElement).focus(), 60);
});
document.getElementById('saveCancel')!.addEventListener('click', () => dlg.close());
dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const phone = normPhone((form.elements.namedItem('phone') as HTMLInputElement).value);
  if (!phone) { err.textContent = 'شماره تماس معتبر نیست'; err.hidden = false; return; }
  err.hidden = true; go.disabled = true; go.textContent = '…';
  const image = compose();
  try {
    await fetch(ENDPOINT, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ phone, website: (form.elements.namedItem('website') as HTMLInputElement).value, items: items(), page: location.href, image }),
    });
  } catch { /* the visitor still gets the picture */ }
  download(image);
  go.textContent = 'ذخیره شد ✓';
  setTimeout(() => dlg.close(), 900);
});
