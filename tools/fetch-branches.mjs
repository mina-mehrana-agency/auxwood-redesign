// Designer ("مجری") pages: the live profile box, project list with photos, address, map and links,
// read field by field so the new template can lay them out (data/branches.json).
import fs from 'node:fs';
import * as cheerio from 'cheerio';
import { localUrl, imgSrc } from './clean.mjs';

const index = JSON.parse(fs.readFileSync('data/seo-index.json', 'utf8'));
const paths = Object.keys(index).filter((p) => /^\/branch\/.+\/$/.test(p) && index[p].s === 200);
const txt = (el) => el.text().replace(/\s+/g, ' ').trim();
const out = [];
for (const path of paths) {
  const r = await fetch('https://auxwood.com' + encodeURI(path), { headers: { 'user-agent': 'Mozilla/5.0' } });
  const $ = cheerio.load(await r.text());
  const main = $('.main-content').first();
  main.find('script,style').remove();
  const box = main.find('.workerBox').first();
  const logo = box.find('img.attachment-post-thumbnail, img.wp-post-image').first();
  const masked = box.find('a.masked-phone-number').first();
  const phone = box.find('a.unmask-phone-number').first();
  const email = box.find('a[href^="mailto:"]').first();
  const social = box.find('a[href^="http"]').filter((_, a) => !/auxwood\.com/.test($(a).attr('href') || '')).map((_, a) => ({ href: $(a).attr('href'), kind: /instagram/i.test($(a).attr('href')) ? 'instagram' : /t\.me|telegram/i.test($(a).attr('href')) ? 'telegram' : 'web' })).get();
  // the text under "درباره مجری" up to the next H2
  const aboutH = main.find('h2').filter((_, h) => txt($(h)) === 'درباره مجری').first();
  const about = [];
  if (aboutH.length) {
    let n = aboutH.next();
    while (n.length && !n.is('h2') && !n.find('h2').length) { const t = txt(n); if (t) about.push(t); n = n.next(); }
    if (!about.length) { const t = txt(aboutH.parent()).replace('درباره مجری', '').trim(); if (t) about.push(t); }
  }
  const projects = main.find('.project-container').map((_, pc) => ({
    name: txt($(pc).find('.project-name').first()),
    city: txt($(pc).find('.project-details').first()),
    images: $(pc).find('.project-images a[href]').map((__, a) => ({ full: localUrl($(a).attr('href')), thumb: imgSrc($, $(a).find('img')[0]), alt: $(a).find('img').attr('alt') || '' })).get(),
  })).get();
  const addr = main.find('.address-sec').first().clone();
  addr.find('div[style*="display:none"], button').remove();
  const iframe = main.find('iframe').filter((_, f) => /maps/.test($(f).attr('data-litespeed-src') || $(f).attr('src') || '')).first();
  const complaint = main.find('a.branch-form-btn').first();
  out.push({
    path,
    name: txt(box.find('.person-name').first()) || txt($('h1').first()),
    code: txt(box.find('.person-code').first()),
    logo: logo.length ? { src: localUrl(logo.attr('data-src') || logo.attr('src')), alt: logo.attr('alt') || '' } : null,
    masked: masked.length ? { text: txt(masked), href: localUrl(masked.attr('href')) } : null,
    phone: phone.length ? { text: txt(phone), href: phone.attr('href') } : null,
    email: email.length ? { text: txt(email), href: email.attr('href') } : null,
    social,
    qr: box.find('img.wpkqcg_qrcode').length > 0,
    about,
    projects,
    address: txt(addr),
    lat: txt(main.find('#latitude-num')),
    lng: txt(main.find('#altitude-num')),
    map: iframe.attr('data-litespeed-src') || iframe.attr('src') || '',
    complaint: complaint.length ? { href: localUrl(complaint.attr('href')), label: txt(complaint) } : null,
  });
}
fs.writeFileSync('data/branches.json', JSON.stringify(out, null, 1));
console.log(out.map((b) => `${b.path} code:${b.code} projects:${b.projects.length} photos:${b.projects.reduce((n, p) => n + p.images.length, 0)} about:${b.about.length} lat:${b.lat} social:${b.social.length} qr:${b.qr}`).join('\n'));
