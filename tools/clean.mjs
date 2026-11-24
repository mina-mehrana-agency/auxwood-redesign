// Turns WordPress / WPBakery markup into simple, safe HTML for the new templates.
// Keeps the text and headings exactly as they are; only the wrappers and styling go.
import * as cheerio from 'cheerio';

const ORIGIN = 'https://auxwood.com';
const BLOCK = new Set(['h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'p', 'ul', 'ol', 'blockquote', 'table', 'figure', 'iframe', 'hr']);
const INLINE_KEEP = new Set(['a', 'strong', 'b', 'em', 'i', 'br', 'sup', 'sub', 'u']);
const DROP = 'script,style,noscript,form,link,meta,svg,button,input,select,textarea,label,' +
  '.vc_hidden-lg,.d-lg-none,.visible-xs,.visible-sm,.hidden-lg,.owl-item.cloned,' +
  '#ez-toc-container,.ez-toc-container,.ez-toc-v2_0_75,.post-share,.share-links,.sharedaddy,.kk-star-ratings,.rmp-widgets-container,' +
  '.comments,#comments,.comment-respond,.post-meta,.porto-separator,.divider,.page-top,.breadcrumbs-wrap,.sidebar,aside,' +
  '[itemprop=author],[itemprop=datePublished],[itemprop=dateModified],time,.yuzo_related_post,.related-posts,.pum,.popmake';

export function abs(u) {
  if (!u) return '';
  u = u.trim();
  if (u.startsWith('//')) u = 'https:' + u;
  if (u.startsWith('/')) u = ORIGIN + u;
  return u;
}

// Internal links and uploads become root-relative so the local site serves them.
export function localUrl(u) {
  u = abs(u);
  if (!u) return '';
  try {
    const x = new URL(u);
    if (x.hostname === 'auxwood.com' || x.hostname === 'www.auxwood.com') {
      if (/\.(pdf|zip|rar)$/i.test(x.pathname) && !x.pathname.startsWith('/wp-content/uploads/')) return u; // catalogues stay remote
      return decodeURI(x.pathname) + x.search + x.hash;
    }
  } catch { /* keep as is */ }
  return u;
}

export function imgSrc($, el) {
  const e = $(el);
  const cands = [e.attr('data-src-fg'), e.attr('data-src'), e.attr('data-lazy-src'), e.attr('data-oi'), e.attr('data-original'), e.attr('src')];
  let s = cands.find((c) => c && !c.startsWith('data:'));
  const ss = e.attr('data-srcset') || e.attr('srcset') || e.attr('data-lazy-srcset');
  if (ss) {
    // Prefer a version close to 1000px wide.
    const opts = ss.split(',').map((p) => p.trim().split(/\s+/)).filter((p) => p[0] && !p[0].startsWith('data:'))
      .map(([url, w]) => ({ url, w: parseInt(w) || 0 }));
    if (opts.length) {
      const big = opts.filter((o) => o.w >= 900).sort((a, b) => a.w - b.w)[0] || opts.sort((a, b) => b.w - a.w)[0];
      if (big) s = big.url;
    }
  }
  return s ? localUrl(s) : '';
}

const esc = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const escAttr = (t) => esc(String(t)).replace(/"/g, '&quot;');

// Split long paragraphs at sentence ends so no paragraph runs past ~3 desktop lines.
function splitParagraph(html) {
  const text = html.replace(/<[^>]+>/g, '');
  if (text.length < 330 || /<(a|strong|b|em)\b/.test(html) && html.length - text.length > 400) return [html];
  const parts = html.split(/(?<=[.!؟?])\s+(?=[^\s<])/);
  if (parts.length < 2) return [html];
  const out = [];
  let cur = '';
  for (const p of parts) {
    const len = (cur + p).replace(/<[^>]+>/g, '').length;
    if (cur && len > 300) { out.push(cur.trim()); cur = p; } else cur = cur ? cur + ' ' + p : p;
  }
  if (cur.trim()) out.push(cur.trim());
  // Do not split if it would break an open tag across paragraphs.
  if (out.some((o) => (o.match(/<a\b/g) || []).length !== (o.match(/<\/a>/g) || []).length)) return [html];
  return out;
}

export function cleanHtml(html, { dropFirstH1 = false } = {}) {
  const $ = cheerio.load(`<div id="__root">${html}</div>`, null, false);
  const root = $('#__root');
  root.find(DROP).remove();
  root.find('.screen-reader-text,.d-none')
    .filter((_, e) => !/^h[1-6]$/i.test(e.tagName) && !/\bd-(sm|md|lg|xl)-(block|flex|inline|grid)/.test($(e).attr('class') || ''))
    .remove();
  // Hidden on the live page (entry title, author vcard, date): kept in the HTML, as search engines read it,
  // and kept hidden.
  root.find('[style]').each((_, e) => {
    if (/display\s*:\s*none/i.test($(e).attr('style') || '')) $(e).attr('data-vh', '1');
  });
  root.find('.vcard,.updated').attr('data-vh', '1');
  root.find('img').each((_, el) => {
    const s = imgSrc($, el);
    const alt = $(el).attr('alt') || '';
    if (!s || /divider|spacer|placeholder|blank\.gif|loading/i.test(s)) { $(el).remove(); return; }
    $(el).attr('data-clean-src', s).attr('data-clean-alt', alt);
  });

  const out = [];
  let inline = '';
  const flush = () => {
    const t = inline.replace(/(<br>\s*)+$/g, '').replace(/^(\s*<br>)+/g, '').trim();
    if (t && t.replace(/<[^>]+>/g, '').trim()) for (const p of splitParagraph(t)) out.push(`<p>${p}</p>`);
    inline = '';
  };

  const inlineHtml = (node) => {
    let s = '';
    $(node).contents().each((_, c) => {
      if (c.type === 'text') { s += esc(c.data.replace(/\s+/g, ' ')); return; }
      if (c.type !== 'tag') return;
      const t = c.tagName.toLowerCase();
      if (t === 'img') return; // images are lifted out as blocks
      if (t === 'br') { s += '<br>'; return; }
      // hidden on the live page (e.g. the full phone number next to the masked one): kept, still hidden
      if ($(c).attr('data-vh')) { const inner = inlineHtml($('<x></x>').append($(c).clone().removeAttr('data-vh'))); if (inner.trim()) s += `<span class="vh">${inner}</span>`; return; }
      if (t === 'a') {
        const href = localUrl($(c).attr('href') || '');
        const inner = inlineHtml(c);
        if (!inner.trim()) return;
        s += href && !href.startsWith('#') && !href.startsWith('javascript') ? `<a href="${escAttr(href)}">${inner}</a>` : inner;
        return;
      }
      if (t === 'strong' || t === 'b') { const i = inlineHtml(c); if (i.trim()) s += `<strong>${i}</strong>`; return; }
      if (t === 'em' || t === 'i') { const i = inlineHtml(c); if (i.trim()) s += `<em>${i}</em>`; return; }
      if (t === 'sup' || t === 'sub') { s += `<${t}>${inlineHtml(c)}</${t}>`; return; }
      s += inlineHtml(c);
    });
    return s;
  };

  const imgsIn = (node) => {
    const list = [];
    $(node).find('img[data-clean-src]').each((_, i) => list.push(i));
    if ($(node).is('img[data-clean-src]')) list.unshift(node);
    return list;
  };
  const imgBlock = (i) => {
    const w = parseInt($(i).attr('width')) || 0, h = parseInt($(i).attr('height')) || 0;
    const tag = `<img src="${escAttr($(i).attr('data-clean-src'))}" alt="${escAttr($(i).attr('data-clean-alt'))}"${w && h ? ` width="${w}" height="${h}"` : ''} loading="lazy" decoding="async">`;
    // a picture inside a link keeps that link (an image-only link is a real link on the live page)
    const href = localUrl($(i).closest('a[href]').attr('href') || '');
    return href && !href.startsWith('#') && !href.startsWith('javascript') ? `<a class="imglink" href="${escAttr(href)}">${tag}</a>` : tag;
  };

  let h1Dropped = false;
  const walk = (node) => {
    $(node).contents().each((_, c) => {
      if (c.type === 'text') { if (c.data.trim()) inline += esc(c.data.replace(/\s+/g, ' ')); else if (inline) inline += ' '; return; }
      if (c.type !== 'tag') return;
      const t = c.tagName.toLowerCase();
      if (t === 'img') { flush(); if ($(c).attr('data-clean-src')) out.push(imgBlock(c)); return; }
      if ($(c).attr('data-vh') && !/^h[1-6]$/.test(t)) {
        flush();
        out.push('<div class="vh">');
        const inner = $(c).clone().removeAttr('data-vh');
        if ($(c).find('p,div,h1,h2,h3,h4,h5,h6,ul,ol,table').length) walk(inner);
        else inline += inlineHtml($('<x></x>').append(inner));
        flush();
        out.push('</div>');
        return;
      }
      if (INLINE_KEEP.has(t) || t === 'span' || t === 'font' || t === 'small' || t === 'mark' || t === 'abbr' || t === 'code') {
        // an inline wrapper that holds block content (Porto does this) is walked as a block
        if ($(c).find('p,div,h1,h2,h3,h4,h5,h6,ul,ol,table,img').length) {
          if (t === 'a' && !$(c).find('p,div,h1,h2,h3,h4,h5,h6,ul,ol,table').length) {
            // linked image(s)
            flush();
            const lhref = localUrl($(c).attr('href') || '');
            // the picture keeps its link (an image-only link is a real link on the live page)
            imgsIn(c).forEach((i) => out.push(imgBlock(i)));
            const txt = inlineHtml(c).trim();
            if (txt) { inline += `<a href="${escAttr(localUrl($(c).attr('href') || ''))}">${txt}</a>`; }
            return;
          }
          walk(c); return;
        }
        inline += inlineHtml($('<x></x>').append($(c).clone()));
        return;
      }
      if (/^h[1-6]$/.test(t)) {
        flush();
        // empty headings stay too: they are part of the live outline
        if (t === 'h1' && dropFirstH1 && !h1Dropped) { h1Dropped = true; return; }
        out.push(`<${t}${$(c).attr('data-vh') ? ' class="vh"' : ''}>${inlineHtml(c).replace(/\s+/g, ' ').trim()}</${t}>`);
        imgsIn(c).forEach((i) => out.push(imgBlock(i)));
        return;
      }
      if (t === 'p') {
        flush();
        imgsIn(c).forEach((i) => out.push(imgBlock(i)));
        const inner = inlineHtml(c).replace(/^(\s*<br>)+|(<br>\s*)+$/g, '').trim();
        if (inner.replace(/<[^>]+>|&nbsp;/g, '').trim()) for (const p of splitParagraph(inner)) out.push(`<p>${p}</p>`);
        return;
      }
      if (t === 'ul' || t === 'ol') {
        flush();
        const items = $(c).children('li').map((_, li) => {
          const nested = $(li).children('ul,ol');
          const clone = $(li).clone(); clone.children('ul,ol').remove();
          // a heading inside a list item keeps its level
          let s = clone.find('h1,h2,h3,h4,h5,h6').length
            ? clone.contents().map((___, k) => (k.type === 'tag' && /^h[1-6]$/i.test(k.tagName)
              ? `<${k.tagName.toLowerCase()}>${inlineHtml(k).replace(/\s+/g, ' ').trim()}</${k.tagName.toLowerCase()}>`
              : inlineHtml($('<x></x>').append($(k).clone())))).get().join('').trim()
            : inlineHtml(clone).trim();
          if (nested.length) s += nested.map((__, n) => `<${n.tagName}>` + $(n).children('li').map((___, l) => `<li>${inlineHtml(l).trim()}</li>`).get().join('') + `</${n.tagName}>`).get().join('');
          imgsIn(li).forEach((i) => out.push(imgBlock(i)));
          return s ? `<li>${s}</li>` : '';
        }).get().join('');
        if (items) out.push(`<${t}>${items}</${t}>`);
        return;
      }
      if (t === 'table') {
        flush();
        const rows = $(c).find('tr').map((_, tr) => '<tr>' + $(tr).children('td,th').map((__, td) => {
          const tag = td.tagName.toLowerCase() === 'th' ? 'th' : 'td';
          const pics = $(td).find('img[data-clean-src]').map((___, i) => imgBlock(i)).get().join('');
          return `<${tag}>${pics}${inlineHtml(td).trim()}</${tag}>`;
        }).get().join('') + '</tr>').get().join('');
        if (rows) out.push(`<table>${rows}</table>`);
        return;
      }
      if (t === 'blockquote') { flush(); const i = inlineHtml(c).trim(); if (i) out.push(`<blockquote>${i}</blockquote>`); return; }
      if (t === 'iframe') {
        flush();
        const src = abs($(c).attr('data-litespeed-src') || $(c).attr('data-src') || ($(c).attr('src') !== 'about:blank' && $(c).attr('src')) || '');
        if (/youtube|aparat|vimeo|google\.com\/maps/.test(src)) out.push(`<iframe src="${escAttr(src)}" loading="lazy" allowfullscreen title="video"></iframe>`);
        return;
      }
      if (t === 'video') {
        flush();
        const src = abs($(c).attr('src') || $(c).find('source').attr('src') || '');
        if (src) out.push(`<video src="${escAttr(localUrl(src))}" controls preload="none" playsinline></video>`);
        return;
      }
      if (t === 'hr') { flush(); return; }
      // containers: div, section, article, figure, etc.
      flush();
      walk(c);
      flush();
    });
  };
  walk(root);
  flush();

  // Remove exact duplicate neighbours (responsive copies) and group image runs into galleries.
  const blocks = [];
  for (const b of out) if (blocks[blocks.length - 1] !== b) blocks.push(b);
  const grouped = [];
  let run = [];
  const seenImg = new Set();
  const endRun = () => {
    if (!run.length) return;
    grouped.push(run.length === 1 ? `<figure class="solo">${run[0]}</figure>` : `<div class="gallery" data-count="${run.length}">${run.join('')}</div>`);
    run = [];
  };
  for (const b of blocks) {
    if (b.startsWith('<img') || b.startsWith('<a class="imglink"')) {
      const key = b.match(/src="([^"]+)"/)[1].replace(/-\d+x\d+(\.\w+)$/, '$1') + (b.match(/^<a class="imglink" href="([^"]+)"/)?.[1] || '');
      if (seenImg.has(key)) continue;
      seenImg.add(key);
      run.push(b);
    } else { endRun(); grouped.push(b); }
  }
  endRun();
  return grouped.join('\n');
}

export function headingsOf(html) {
  const $ = cheerio.load(html, null, false);
  return $('h1,h2,h3,h4,h5,h6').map((_, h) => ({ level: +h.tagName[1], text: $(h).text().trim() })).get();
}

export { cheerio };
