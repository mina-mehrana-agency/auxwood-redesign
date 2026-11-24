// The blog sidebar's data (same widgets as the live /blog/ page): latest posts, post categories, latest comments.
import { posts, postCats } from './site';
import comments from '../../data/comments.json';

export type WidgetKind = 'search' | 'latest' | 'cats' | 'comments';
export const WIDGETS: { kind: WidgetKind; title: string }[] = [
  { kind: 'search', title: 'جستجو' },
  { kind: 'latest', title: 'آخرین مقالات' },
  { kind: 'cats', title: 'دسته‌ها' },
  { kind: 'comments', title: 'آخرین نظرات' },
];
export const widgetKind = (t: string): WidgetKind | '' =>
  t === 'جستجو' ? 'search' : t === 'آخرین مقالات' ? 'latest' : t.startsWith('دسته') ? 'cats' : t === 'آخرین نظرات' ? 'comments' : '';

export const latestPosts = [...posts].sort((a, b) => +new Date(b.date) - +new Date(a.date)).slice(0, 5);
export const sideCats = postCats.filter((c) => c.count > 0);
export const recentComments = comments as { name: string; title: string; href: string; date: string }[];
// every link the sidebar already shows (a page's leftover-link list skips them)
export const sideLinks = new Set([...latestPosts.map((p) => p.path), ...sideCats.map((c) => c.path), ...recentComments.map((c) => c.href.split('#')[0])]);
