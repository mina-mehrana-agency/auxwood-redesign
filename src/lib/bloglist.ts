// Blog lists (/blog/ and every post category, /category/news/ too): 12 cards a page (Mina 2026-11-30), newest
// first, built from the posts themselves. A category holds its sub-categories' posts too, as WordPress does.
// The live site shows 10 a page, so its last page URLs (e.g. /blog/page/21/–24/) send visitors to the new last page.
import { posts, postCats } from './site';

export const BLOG_PER_PAGE = 12;

const kids = (id: number): number[] => postCats.filter((c: any) => c.parent === id).flatMap((c: any) => [c.id, ...kids(c.id)]);

export function blogListing(path: string) {
  const base = path.replace(/page\/\d+\/$/, '');
  let list: typeof posts;
  if (base === '/blog/') list = posts;
  else {
    if (!base.startsWith('/category/')) return null;
    // a category answers at its own path and at its short alias (/category/blog/small-kitchen/ = /category/small-kitchen/)
    const c: any = postCats.find((x: any) => x.path === base) || postCats.find((x: any) => base === `/category/${x.slug}/`);
    if (!c) return null;
    const ids = [c.id, ...kids(c.id)];
    list = posts.filter((p: any) => (p.categories || []).some((i: number) => ids.includes(i)));
  }
  const pages = Math.max(1, Math.ceil(list.length / BLOG_PER_PAGE));
  const cur = path === base ? 1 : +(path.match(/page\/(\d+)\/$/)?.[1] || 1);
  const pageUrl = (n: number) => (n === 1 ? base : `${base}page/${n}/`);
  return { base, pages, cur, pageUrl, items: list.slice((cur - 1) * BLOG_PER_PAGE, cur * BLOG_PER_PAGE) };
}
