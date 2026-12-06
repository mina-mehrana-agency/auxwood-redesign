// Price calculator page: live show/hide rules (same as the live Forminator form), live 3D preview,
// and "save picture" that first asks for a phone number and sends it to the Bale bot.
import { createKitchen } from './kitchen3d.js';

// Where the phone number + design go: the AUX Bale Leads WordPress plugin route.
// The local dev server answers the same route (astro.config.mjs) so it can be tested here.
// the form endpoint: this site's own (WordPress plugin, or the local dev server); the GitHub Pages preview has no
// server, so its build sets PUBLIC_LEADS_BASE=https://auxwood.com and the forms go to the plugin there (2026-11-29)
const ENDPOINT = (import.meta.env.PUBLIC_LEADS_BASE || '') + '/wp-json/aux-bale/v1/lead';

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
    color: val('select-color'), // a palette id; '' = the style's own colour
    walls: ['number-2', 'number-3', 'number-4', 'number-5'].map((n) => (shown(n) ? num(n) : 0)),
    length: num('number-6'), height: num('number-7'),
    island: shown('radio-5') ? val('radio-5') : 'no', islandLen: num('number-1'),
  };
}

// Fields the live form checks before it shows a price (its validateForm): the wall sizes the chosen shape needs.
function needed(n: string) {
  const s = val('select-4');
  if (val('select-1') === 'closet') return n === 'number-6' || n === 'number-7';
  if (n === 'number-2') return ['linear', 'lshape', 'ushape'].includes(s);
  if (n === 'number-3') return ['lshape', 'ushape'].includes(s);
  if (n === 'number-4') return s === 'ushape';
  if (n === 'number-1') return val('radio-5') === 'yes'; // with an island its length must be given too (Mina 2026-12-06)
  return false;
}

// The price formula of the live auxwood.com calculator (its page script), unchanged.
// Sizes are typed in centimetres and used in metres; the result is in toman, written like the live site.
function calcPrice() {
  const style = val('select-2'), material = val('select-3'), shape = val('select-4');
  let price = 0;
  // frameless has no price in the live formula; Mina set it like polish (2026-11-24)
  if (material === 'polish' || material === 'frameless') price = 55000000;
  else if (style === 'classic') { if (material === 'polyurethane') price = 55000000; if (material === 'memberane') price = 45000000; }
  else if (style === 'neoclassic') { if (material === 'polyurethane') price = 50000000; if (material === 'memberane') price = 40000000; }
  else if (style === 'modern') { if (material === 'memberane') price = 35000000; if (material === 'polyurethane') price = 45000000; }
  price += price * 0.1;
  const m = (n: string) => (shown(n) ? num(n) / 100 : 0);
  let total: number;
  if (val('select-1') === 'closet') {
    const nama = ({ ushape: 0, lshape: 1.8, linear: 3.6 } as Record<string, number>)[shape] ?? 0;
    const t = m('number-6') * m('number-7') * (price * 0.8) + nama * (price * 0.4);
    total = t + t * 0.1;
  } else {
    const [islandFactor, doors] = ({ ushape: [1, 7], full: [0, 6], lshape: [1.2, 8], linear: [1.2, 7] } as Record<string, number[]>)[shape] ?? [1.2, 0];
    const walls = m('number-2') + m('number-3') + m('number-4') + m('number-5');
    const t = walls * 1.3 * price + m('number-1') * islandFactor * price + doors * (0.4 * price);
    total = t + t * 0.1;
  }
  return Math.trunc(total).toLocaleString('en-US').replace(/,/g, '،');
}

let kitchen: ReturnType<typeof createKitchen> | null = null;
let timer = 0;
function update() {
  const has = !!val('select-1');
  f.querySelectorAll('[data-needs]').forEach((el) => el.classList.toggle('is-off', !has));
  f.querySelectorAll<HTMLElement>('[data-show]').forEach((el) => {
    const on = has && rules[el.dataset.show!]();
    el.hidden = !on;
    el.querySelectorAll<HTMLInputElement>('input[type=number]').forEach((i) => (i.required = on && needed(i.name)));
  });
  // as on the live form: "فریم لس" only for closets, "دیوار بسته" only for kitchens
  const offer = (name: string, value: string, ok: boolean) => {
    const r = f.querySelector(`[name="${name}"][value="${value}"]`) as HTMLInputElement | null;
    if (!r) return;
    (r.closest('label') as HTMLElement).hidden = !ok;
    if (!ok && r.checked) r.checked = false;
  };
  offer('select-3', 'frameless', val('select-1') !== 'cabinet');
  offer('select-4', 'full', val('select-1') !== 'closet');
  f.querySelectorAll<HTMLElement>('.guide__opt').forEach((b) => {
    const on = b.dataset.val === val('select-4');
    b.classList.toggle('is-on', on);
    b.setAttribute('aria-pressed', String(on));
  });
  // the plans are this site's own copies (Mina 2026-11-30: on the GitHub preview the forms did not send: a plan
  // from auxwood.com made the saved picture's canvas cross-origin, so it could not be exported)
  const next = '/pc/shapes/' + shapeImg[val('select-1') || 'cabinet'][val('select-4') || 'lshape'];
  if (!plan.src.endsWith(next)) plan.src = next;
  picked.innerHTML = items().map((i) => `<div><dt>${i.k}</dt><dd>${i.v}</dd></div>`).join('');
  // Until the first choice the preview stays blurred and the picture cannot be saved.
  const chosen = !!f.querySelector('input[type=radio]:checked');
  document.getElementById('pc3d')!.classList.toggle('is-empty', !chosen);
  (document.getElementById('pcSave') as HTMLButtonElement).disabled = !chosen;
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
// The last price shown to the visitor, kept with the choices it was worked out for:
// it goes into the Bale message only while those choices are still the current ones.
let priced: { text: string; key: string } | null = null;
// the colour does not change the price, so it is left out of the key
const choicesKey = () => JSON.stringify(items().filter((i) => i.k !== 'رنگ'));
// Missing answers get a Persian note right under them (the browser's own bubble was English and, the first
// time, did not show at all); the page scrolls to the first one.
const clearErr = (step: Element | null) => {
  if (!step) return;
  step.querySelectorAll('.pc-err').forEach((n) => n.remove());
  step.classList.remove('has-err');
};
function check(): boolean {
  f.querySelectorAll('.pc-step').forEach(clearErr);
  const seen = new Set<string>();
  let first: HTMLElement | null = null;
  f.querySelectorAll<HTMLInputElement>('input').forEach((i) => {
    if (i.checkValidity() || seen.has(i.name)) return;
    seen.add(i.name);
    const step = i.closest('.pc-step');
    const note = document.createElement('p');
    note.className = 'pc-err';
    note.setAttribute('role', 'alert');
    if (i.type === 'radio') {
      note.textContent = 'لطفاً یکی از گزینه‌ها را انتخاب کنید.';
      (i.closest('.seg') ?? i.closest('fieldset'))!.after(note);
    } else {
      note.textContent = i.validity.valueMissing ? 'لطفاً این اندازه را وارد کنید.' : 'لطفاً یک عدد درست وارد کنید.';
      (i.closest('label') ?? i).append(note);
    }
    step?.classList.add('has-err');
    first ??= (step as HTMLElement) ?? i;
  });
  if (first) {
    (first as HTMLElement).scrollIntoView({ behavior: 'smooth', block: 'center' });
    return false;
  }
  return true;
}
// the note goes as soon as that answer is given
f.addEventListener('change', (e) => {
  const i = e.target as HTMLInputElement;
  const step = i.closest('.pc-step');
  if (step && [...step.querySelectorAll('input')].every((x) => x.checkValidity())) clearErr(step);
});
f.addEventListener('input', (e) => {
  const i = e.target as HTMLInputElement;
  if (i.type === 'number' && i.checkValidity()) i.closest('label')?.querySelector('.pc-err')?.remove();
});
f.addEventListener('submit', (e) => {
  e.preventDefault();
  if (!check()) return;
  const box = document.getElementById('pcResult')!;
  const text = calcPrice();
  box.querySelector('b')!.textContent = text;
  box.hidden = false;
  priced = { text, key: choicesKey() };
});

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

function compose(withPlan = true): string {
  const W = 1600, H3 = 1000, band = 190;
  const shot = kitchen!.snapshot(W, H3);
  const c = document.createElement('canvas');
  c.width = W; c.height = H3 + band;
  const g = c.getContext('2d')!;
  g.drawImage(shot, 0, 0);
  if (withPlan && plan.complete && plan.naturalWidth) { // the wall-shape plan, bottom right, as on the page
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
  // a picture that cannot be exported never stops the form: then it goes without the plan
  try { return c.toDataURL('image/jpeg', 0.86); } catch { return withPlan ? compose(false) : ''; }
}
function download(url: string) {
  const a = document.createElement('a');
  a.href = url;
  a.download = `aux-design-${new Date().toISOString().slice(0, 10)}.jpg`;
  document.body.appendChild(a); a.click(); a.remove();
}
// Mobile numbers only (09xxxxxxxxx): Persian/Arabic digits become Latin, letters never get in,
// a pasted +98 / 0098 / 98 prefix becomes 0, anything that cannot start a mobile number is dropped,
// and the field stops at 11 digits. (No maxlength in the HTML, so a pasted +98 number is not cut short.)
const phoneInput = form.elements.namedItem('phone') as HTMLInputElement;
function mobileDigits(raw: string) {
  let d = latin(raw).replace(/\D/g, '');
  if (d.startsWith('0098')) d = '0' + d.slice(4);
  else if (d.startsWith('98') && d.length > 2) d = '0' + d.slice(2);
  else if (d.startsWith('9')) d = '0' + d;
  if (d && d[0] !== '0') d = '';
  if (d.length > 1 && d[1] !== '9') d = '0';
  return d.slice(0, 11);
}
const isMobile = (d: string) => /^09\d{9}$/.test(d);
phoneInput.addEventListener('beforeinput', (e) => {
  const data = (e as InputEvent).data;
  if (data && /[^\d۰-۹٠-٩+\s()-]/.test(data)) e.preventDefault(); // letters are never typed in
});
phoneInput.addEventListener('input', () => {
  const d = mobileDigits(phoneInput.value);
  if (phoneInput.value !== d) phoneInput.value = d;
  err.hidden = true;
  phoneInput.classList.toggle('is-ok', isMobile(d));
});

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
  const phone = mobileDigits(phoneInput.value);
  if (!isMobile(phone)) { err.textContent = 'شماره موبایل باید ۱۱ رقم باشد و با ۰۹ شروع شود'; err.hidden = false; phoneInput.focus(); return; }
  err.hidden = true; go.disabled = true; go.textContent = '…';
  const image = compose();
  // the lead goes out in the background: the picture does not wait for auxwood.com to finish sending it to Bale
  // (that can take a while, and the button sat on «…» meanwhile; Mina 2026-12-06)
  fetch(ENDPOINT, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      phone, website: (form.elements.namedItem('website') as HTMLInputElement).value, items: items(), page: location.href, image,
      price: priced && priced.key === choicesKey() ? priced.text : '', // '' = the visitor did not press «محاسبه قیمت» for these choices
    }),
  }).catch(() => { /* the visitor still gets the picture */ });
  download(image);
  go.textContent = 'ذخیره شد ✓';
  setTimeout(() => dlg.close(), 900);
});

// ---------- price request form («فرم درخواست قیمت»): name + mobile (+ note) with the choices, price and picture ----------
const qDlg = document.getElementById('quoteDlg') as HTMLDialogElement;
const qForm = document.getElementById('quoteForm') as HTMLFormElement;
const qErr = document.getElementById('quoteErr')!;
const qGo = document.getElementById('quoteGo') as HTMLButtonElement;
const qName = qForm.elements.namedItem('name') as HTMLInputElement;
const qPhone = qForm.elements.namedItem('phone') as HTMLInputElement;
const qNote = qForm.elements.namedItem('note') as HTMLTextAreaElement;
const qDone = document.createElement('div');
qDone.className = 'pc-dlg__done';
qDone.setAttribute('role', 'status');
qDone.innerHTML = '<b>درخواست شما با موفقیت ثبت شد ✓</b><span>کارشناسان آکس چوب در اسرع وقت با شما تماس می‌گیرند.</span>';
// a name: letters (Persian or Latin), spaces and the half-space only, at least 3 letters
const nameOk = (v: string) => /^[\p{L}\p{M}‌ ]+$/u.test(v) && (v.match(/\p{L}/gu) || []).length >= 3;
const qBad = (el: HTMLElement | null, msg: string) => {
  qErr.textContent = msg; qErr.hidden = !msg;
  qForm.querySelectorAll('.is-bad').forEach((x) => x.classList.remove('is-bad'));
  if (msg && el) { el.closest('label')?.classList.add('is-bad'); el.focus(); }
};
qName.addEventListener('input', () => {
  const v = qName.value.replace(/[0-9۰-۹٠-٩]/g, '');
  if (v !== qName.value) { qName.value = v; qBad(qName, 'در نام عدد نمی‌شود نوشت'); } else if (!qErr.hidden) qBad(null, '');
});
qPhone.addEventListener('beforeinput', (e) => {
  const data = (e as InputEvent).data;
  if (data && /[^\d۰-۹٠-٩+\s()-]/.test(data)) e.preventDefault(); // letters are never typed in
});
qPhone.addEventListener('input', () => {
  const d = mobileDigits(qPhone.value);
  if (qPhone.value !== d) qPhone.value = d;
  qPhone.classList.toggle('is-ok', isMobile(d));
  if (!qErr.hidden) qBad(null, '');
});
// the link in the note and the «درخواست قیمت دقیق» button under it open the same form
document.querySelectorAll('[data-quote]').forEach((b) => b.addEventListener('click', () => {
  if (qForm.classList.contains('is-sent')) { qForm.classList.remove('is-sent'); qDone.remove(); qNote.value = ''; }
  qBad(null, ''); qGo.disabled = false; qGo.textContent = 'ارسال درخواست';
  qDlg.showModal();
  setTimeout(() => qName.focus(), 60);
}));
document.getElementById('quoteCancel')!.addEventListener('click', () => qDlg.close());
qDlg.addEventListener('click', (e) => { if (e.target === qDlg) qDlg.close(); });
qForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const name = qName.value.trim().replace(/\s+/g, ' ');
  const phone = mobileDigits(qPhone.value);
  if (!name) return qBad(qName, 'نام و نام خانوادگی را بنویسید');
  if (!nameOk(name)) return qBad(qName, 'نام را فقط با حروف بنویسید (بدون عدد و علامت)');
  if (!isMobile(phone)) return qBad(qPhone, 'شماره موبایل باید ۱۱ رقم باشد و با ۰۹ شروع شود');
  qBad(null, '');
  qGo.disabled = true; qGo.textContent = 'در حال ارسال…';
  const picked = items();
  let ok = false, status = 0;
  try {
    const r = await fetch(ENDPOINT, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        kind: 'quote', name, phone, note: qNote.value.trim(), items: picked, page: location.href,
        website: (qForm.elements.namedItem('website') as HTMLInputElement).value,
        price: priced && priced.key === choicesKey() ? priced.text : '', // '' = not calculated for these choices
        image: kitchen && picked.length ? compose() : '', // the 3D picture once something is chosen
      }),
    });
    status = r.status;
    const j = await r.json().catch(() => ({}));
    ok = r.ok && j.ok !== false;
  } catch { /* shown below */ }
  if (!ok) {
    qBad(null, status === 429 ? 'تعداد درخواست‌ها زیاد بود، چند دقیقه بعد دوباره امتحان کنید' : 'ارسال نشد، لطفاً دوباره امتحان کنید یا با ما تماس بگیرید');
    qGo.disabled = false; qGo.textContent = 'ارسال درخواست';
    return;
  }
  qForm.classList.add('is-sent');
  qForm.prepend(qDone);
  setTimeout(() => qDlg.close(), 4500); // long enough to read the message
});
