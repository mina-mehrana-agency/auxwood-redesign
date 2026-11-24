// The live sidebar's «آخرین نظرات»: the 5 newest approved comments (name, post title, link to the comment).
// node tools/fetch-comments.mjs  →  data/comments.json
import fs from 'node:fs/promises';

const api = 'https://auxwood.com/wp-json/wp/v2/comments?per_page=5&_fields=id,post,author_name,link,date';
const comments = await (await fetch(api, { headers: { 'user-agent': 'Mozilla/5.0' } })).json();
const posts = JSON.parse(await fs.readFile(new URL('../data/posts.json', import.meta.url), 'utf8'));
const byId = new Map((Array.isArray(posts) ? posts : Object.values(posts)).map((p) => [p.id, p]));

const rows = comments.map((c) => {
  const url = new URL(c.link);
  const post = byId.get(c.post);
  return { name: c.author_name, title: post?.title || '', href: decodeURI(url.pathname) + url.hash, date: c.date };
});
await fs.writeFile(new URL('../data/comments.json', import.meta.url), JSON.stringify(rows, null, 1) + '\n');
console.log(rows.length, 'comments', rows.filter((r) => !r.title).length, 'without a known post');
