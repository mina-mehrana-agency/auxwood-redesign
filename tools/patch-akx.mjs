// Builds public/js/akx.js from the approved kitchen-scroll sample, adapted to the home "process" section:
// progress comes from the tall track around the section, and the layout belongs to the page.
import fs from 'node:fs';
let s = fs.readFileSync('D:/Mehrana Holding/auxwood-kitchen-scroll/akx.js', 'utf8');
const rep = (a, b, re = false) => {
  const before = s;
  s = re ? s.replace(a, b) : s.split(a).join(b);
  if (s === before) throw new Error('no match: ' + a);
};
rep(".akx{position:relative;background:#f3f0ea;direction:ltr;color:#23262b}", ".akx{position:relative;direction:ltr;height:100%}");
rep(/\.akx-pin\{[^}]*\}/, '.akx-pin{position:relative;height:100%}', true);
rep(/\.akx-box\{[^}]*\}/, '.akx-box{height:100%;display:flex;align-items:center}', true);
rep('border-radius:15px', 'border-radius:inherit');
rep(/@media \(max-aspect-ratio:1\/1\)\{[\s\S]*?\}\}'/, "@media (max-width:760px){.akx-frame{aspect-ratio:auto;height:min(78vw,46vh);height:min(78vw,46svh)}.akx-stage{inset:0 auto 0 50%;width:calc(min(78vw,46vh)*1.7917);width:calc(min(78vw,46svh)*1.7917);margin-left:calc(min(78vw,46vh)*-.8958);margin-left:calc(min(78vw,46svh)*-.8958)}}.akx-e{display:none}'", true);
rep("var D=", "var track=document.getElementById(root.getAttribute('data-track'))||root;var D=");
rep("function frame(){raf=0;var b=root.getBoundingClientRect(),g=clamp(-b.top/(b.height-pinH));", "function frame(){raf=0;var b=track.getBoundingClientRect(),g=clamp(-b.top/(b.height-innerHeight));");
rep("function draw(p){", "function draw(p){root.dispatchEvent(new CustomEvent('akxp',{detail:p}));");
rep("}).observe(root);", "}).observe(track);");
rep("root.style.height='auto';", "track.style.height='auto';");
fs.writeFileSync('public/js/akx.js', '/* Adapted from the AUX kitchen-scroll sample (Blender render in layers). */\n' + s);
console.log('ok', s.length);
