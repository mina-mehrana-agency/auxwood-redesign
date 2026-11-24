// Prints the chat ids that recently wrote to the Bale bot (Bale keeps the last 2000 updates for 24 hours).
// 1) put BALE_TOKEN=... in .bale.local   2) send /start (or any text) to the bot from the account or group
// that should receive the leads   3) run: node tools/bale-chat-id.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
let token = process.env.BALE_TOKEN || '';
for (const f of ['.bale.local', '.env.local', '.env']) {
  const p = path.join(ROOT, f);
  if (token || !fs.existsSync(p)) continue;
  const m = fs.readFileSync(p, 'utf8').match(/^\s*BALE_TOKEN\s*=\s*["']?([^"'\r\n]+)/m);
  if (m) token = m[1].trim();
}
if (!token) {
  console.error('BALE_TOKEN not found. Add it to .bale.local first.');
  process.exit(1);
}
const base = `https://tapi.bale.ai/bot${token}`;
const me = await (await fetch(`${base}/getMe`)).json();
if (!me.ok) {
  console.error('Token rejected by Bale:', me.description || me);
  process.exit(1);
}
console.log(`Bot: ${me.result.first_name} (@${me.result.username})`);
const up = await (await fetch(`${base}/getUpdates`)).json();
if (!up.ok) {
  console.error('getUpdates failed:', up.description || up);
  process.exit(1);
}
const chats = new Map();
for (const u of up.result || []) {
  const msg = u.message || u.edited_message || u.channel_post || u.callback_query?.message;
  if (!msg?.chat) continue;
  const c = msg.chat;
  chats.set(c.id, `${c.type}  ${c.title || [c.first_name, c.last_name].filter(Boolean).join(' ') || ''}${c.username ? ' @' + c.username : ''}`);
}
if (!chats.size) {
  console.log('No messages yet. Send /start to the bot in Bale, then run this again.');
} else {
  console.log('Chat ids (put the one you want in BALE_CHAT_ID; several can be comma separated):');
  for (const [id, who] of chats) console.log(`  ${id}   ${who}`);
}
