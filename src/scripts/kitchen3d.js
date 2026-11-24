// Live 3D preview for the price calculator: builds the kitchen (or wardrobe) from the visitor's choices.
// Units are metres. Wall 1 is the back wall, wall 2 the right wall, wall 3 the left wall, wall 4 the front wall,
// matching the live site's wall-shape guide pictures.
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

const FA = '۰۱۲۳۴۵۶۷۸۹';
const fa = (n) => String(n).replace(/\d/g, (d) => FA[d]);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

// ---------- procedural textures ----------
function marbleTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const g = c.getContext('2d');
  g.fillStyle = '#e9e6e0';
  g.fillRect(0, 0, 512, 512);
  const rnd = mulberry(7);
  for (let k = 0; k < 14; k++) {
    g.beginPath();
    let x = rnd() * 512, y = 0;
    g.moveTo(x, y);
    while (y < 512) { x += (rnd() - 0.5) * 60; y += 20 + rnd() * 30; g.lineTo(x, y); }
    g.strokeStyle = `rgba(120,118,112,${0.08 + rnd() * 0.18})`;
    g.lineWidth = 0.6 + rnd() * 2.2;
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
function floorTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const g = c.getContext('2d');
  g.fillStyle = '#5f5850';
  g.fillRect(0, 0, 512, 512);
  const rnd = mulberry(3);
  for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) {
    const v = 104 + Math.floor(rnd() * 10);
    g.fillStyle = `rgb(${v},${v - 6},${v - 13})`;
    g.fillRect(i * 256 + 2, j * 256 + 2, 252, 252);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
// Soft contact shadows: a dark edge fading away from the cabinets, and a soft blob under the island.
function shadowTexture(kind) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const grd = kind === 'blob'
    ? g.createRadialGradient(64, 64, 8, 64, 64, 64)
    : g.createLinearGradient(0, 0, 0, 128);
  grd.addColorStop(0, 'rgba(0,0,0,0.42)');
  grd.addColorStop(0.45, 'rgba(0,0,0,0.14)');
  grd.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}
function mulberry(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

function labelSprite(text) {
  const c = document.createElement('canvas');
  const g = c.getContext('2d');
  const font = '600 44px IRANSans, Tahoma, sans-serif';
  g.font = font;
  const w = Math.ceil(g.measureText(text).width) + 56;
  c.width = w; c.height = 84;
  g.font = font;
  g.fillStyle = 'rgba(255,255,255,0.86)';
  const r = 42;
  g.beginPath(); g.moveTo(r, 0); g.lineTo(w - r, 0); g.arc(w - r, r, r, -Math.PI / 2, Math.PI / 2); g.lineTo(r, 84); g.arc(r, r, r, Math.PI / 2, -Math.PI / 2); g.fill();
  g.fillStyle = '#16171a';
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.direction = 'rtl';
  g.fillText(text, w / 2, 44);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true }));
  s.scale.set((w / 84) * 0.21, 0.21, 1);
  s.renderOrder = 10;
  return s;
}

// ---------- look per style + material ----------
const STYLE_COLOR = { modern: '#3a3d42', neoclassic: '#b7c5bf', classic: '#e2cda6' };
function doorMaterial(style, material) {
  const color = new THREE.Color(STYLE_COLOR[style] || STYLE_COLOR.modern);
  const base = { color, metalness: 0 };
  switch (material) {
    case 'polish': return new THREE.MeshPhysicalMaterial({ ...base, roughness: 0.06, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 1.25 });
    case 'polyurethane': return new THREE.MeshStandardMaterial({ ...base, roughness: 0.86, envMapIntensity: 0.5 });
    case 'frameless': return new THREE.MeshStandardMaterial({ ...base, roughness: 0.62, envMapIntensity: 0.7 });
    default: return new THREE.MeshPhysicalMaterial({ ...base, roughness: 0.36, clearcoat: 0.25, clearcoatRoughness: 0.4, envMapIntensity: 0.9 }); // membrane (PVC)
  }
}

export function createKitchen(host) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true, alpha: false });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.75));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.92;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  host.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  // Mid-tone warm grey backdrop: light doors (cream, white, sage) stand out, dark modern doors still read.
  scene.background = new THREE.Color('#8d857b');
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.45;

  const camera = new THREE.PerspectiveCamera(38, 1, 0.05, 60);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.enablePan = false;
  controls.minPolarAngle = 0.35;
  controls.maxPolarAngle = 1.42;

  scene.add(new THREE.HemisphereLight('#ffffff', '#a8987f', 0.25));
  const sun = new THREE.DirectionalLight('#fff3e2', 3.0);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.02;
  sun.shadow.radius = 4;
  scene.add(sun, sun.target);

  const tex = { marble: marbleTexture(), floor: floorTexture() };
  const M = {
    wall: new THREE.MeshStandardMaterial({ color: '#a0978c', roughness: 0.95, envMapIntensity: 0.5 }),
    floor: new THREE.MeshStandardMaterial({ map: tex.floor, roughness: 0.55, envMapIntensity: 0.6 }),
    carcass: new THREE.MeshStandardMaterial({ color: '#d6cec2', roughness: 0.7 }),
    plinth: new THREE.MeshStandardMaterial({ color: '#222326', roughness: 0.6 }),
    top: new THREE.MeshPhysicalMaterial({ map: tex.marble, roughness: 0.18, clearcoat: 0.6, clearcoatRoughness: 0.12 }),
    brass: new THREE.MeshStandardMaterial({ color: '#b8925a', metalness: 1, roughness: 0.28 }),
    black: new THREE.MeshStandardMaterial({ color: '#141518', metalness: 0.6, roughness: 0.35 }),
    steel: new THREE.MeshStandardMaterial({ color: '#c9ccd0', metalness: 1, roughness: 0.32 }),
    glass: new THREE.MeshPhysicalMaterial({ color: '#0c0d10', roughness: 0.05, metalness: 0.2, clearcoat: 1 }),
    led: new THREE.MeshBasicMaterial({ color: '#fff1d6' }),
    groove: new THREE.MeshStandardMaterial({ color: '#1b1c1f', roughness: 0.5 }),
    shadowEdge: new THREE.MeshBasicMaterial({ map: shadowTexture('edge'), transparent: true, depthWrite: false, toneMapped: false }),
    shadowBlob: new THREE.MeshBasicMaterial({ map: shadowTexture('blob'), transparent: true, depthWrite: false, toneMapped: false }),
  };

  let group = null, drop = 0, need = true, raf = 0, lastKey = '';

  // Contact shadow on the floor in local run space (front of the cabinets at z = front).
  const contact = (parent, w, front, x = w / 2) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w + 0.1, 0.5), M.shadowEdge);
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, 0.003, front + 0.25);
    m.renderOrder = 1;
    parent.add(m);
  };

  const box = (w, h, d, mat, x, y, z, parent, shadow = true) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.castShadow = shadow; m.receiveShadow = true;
    parent.add(m);
    return m;
  };

  // One door, facing +z in its own frame (centre at origin, back at z=0).
  function door(w, h, s) {
    const g = new THREE.Group();
    const t = 0.02, mat = s.mat;
    if (s.material === 'frameless' || s.style === 'modern') {
      box(w, h, t, mat, 0, 0, t / 2, g);
    } else {
      const f = s.style === 'classic' ? Math.min(0.085, w * 0.18) : Math.min(0.065, w * 0.15);
      box(f, h, t, mat, -w / 2 + f / 2, 0, t / 2, g);
      box(f, h, t, mat, w / 2 - f / 2, 0, t / 2, g);
      box(w - 2 * f, f, t, mat, 0, h / 2 - f / 2, t / 2, g);
      box(w - 2 * f, f, t, mat, 0, -h / 2 + f / 2, t / 2, g);
      if (s.style === 'classic') {
        box(w - 2 * f, h - 2 * f, t * 0.55, mat, 0, 0, t * 0.3, g); // panel
        box(w - 2 * f - 0.05, h - 2 * f - 0.05, t * 0.5, mat, 0, 0, t * 0.62, g); // raised field
      } else {
        box(w - 2 * f, h - 2 * f, t * 0.4, mat, 0, 0, t * 0.22, g); // shaker recess
      }
    }
    return g;
  }
  function handle(w, h, s, upper, tall) {
    const g = new THREE.Group();
    if (s.material === 'frameless') return g; // handleless
    const side = w / 2 - 0.05;
    if (s.style === 'classic') {
      const k = new THREE.Mesh(new THREE.SphereGeometry(0.014, 16, 12), M.brass);
      k.position.set(side, upper ? -h / 2 + 0.07 : h / 2 - 0.07, 0.034);
      k.castShadow = true; g.add(k);
    } else {
      const len = tall ? 0.42 : s.style === 'modern' ? Math.min(0.32, h * 0.5) : 0.13;
      const mat = s.style === 'modern' ? M.black : M.brass;
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, len, 10), mat);
      bar.position.set(side, upper ? -h / 2 + len / 2 + 0.05 : h / 2 - len / 2 - 0.05, 0.04);
      bar.castShadow = true; g.add(bar);
      if (!upper && s.style === 'modern' && !tall) { bar.rotation.z = Math.PI / 2; bar.position.set(0, h / 2 - 0.04, 0.04); bar.scale.y = (w * 0.6) / len; }
    }
    return g;
  }

  // A straight run of cabinets in local space: x from 0..len along the wall, z=0 at the wall, front at +z.
  function run(len, s, opts = {}) {
    const g = new THREE.Group();
    if (len < 0.3) return g;
    const D = 0.6, gap = s.material === 'frameless' ? 0.003 : 0.004;
    const n = Math.max(1, Math.round(len / 0.6));
    const mw = len / n;
    // keep sink / cooktop / oven inside this run and apart from each other
    const idx = (v) => (v == null ? null : Math.min(n - 1, Math.max(0, v)));
    opts = { ...opts, sink: idx(opts.sink), cooktop: idx(opts.cooktop), oven: idx(opts.oven) };
    if (opts.sink != null && opts.sink === opts.cooktop) {
      if (n > 1) { opts.cooktop = (opts.sink + Math.ceil(n / 2)) % n; opts.oven = opts.cooktop; } else { opts.cooktop = null; opts.oven = null; }
    }
    // base
    contact(g, len, D);
    box(len, 0.1, D - 0.06, M.plinth, len / 2, 0.05, (D - 0.06) / 2, g, false);
    box(len, 0.72, D - 0.02, M.carcass, len / 2, 0.46, (D - 0.02) / 2, g);
    for (let i = 0; i < n; i++) {
      const cx = mw * i + mw / 2;
      if (opts.oven === i) {
        box(mw - gap * 2, 0.56, 0.02, M.glass, cx, 0.48, D + 0.01, g);
        box(mw - gap * 2, 0.12, 0.02, s.mat, cx, 0.79, D + 0.01, g);
        continue;
      }
      const dw = mw - gap * 2, dh = 0.7;
      const d = door(dw, dh, s); d.position.set(cx, 0.46, D - 0.02); g.add(d);
      const h = handle(dw, dh, s, false, false); h.position.copy(d.position); g.add(h);
    }
    if (s.material === 'frameless') box(len, 0.025, 0.01, M.groove, len / 2, 0.82, D - 0.015, g, false);
    // worktop
    box(len, 0.04, D + 0.03, M.top, len / 2, 0.88, (D + 0.03) / 2, g);
    if (opts.sink != null) {
      const sx = mw * opts.sink + mw / 2;
      box(Math.min(0.5, mw * 0.85), 0.012, 0.36, M.steel, sx, 0.902, D * 0.52, g, false);
      const tap = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.008, 8, 24, Math.PI), M.steel);
      tap.position.set(sx, 0.98, 0.1); tap.rotation.y = Math.PI / 2; g.add(tap);
      box(0.012, 0.08, 0.012, M.steel, sx, 0.94, 0.1, g, false);
    }
    if (opts.cooktop != null) {
      const cx = mw * opts.cooktop + mw / 2;
      box(Math.min(0.58, mw * 0.95), 0.008, 0.5, M.glass, cx, 0.904, D * 0.5, g, false);
    }
    if (opts.wall !== false) {
      // backsplash + uppers
      box(len, 0.55, 0.012, M.top, len / 2, 1.175, 0.006, g, false);
      const uy = 1.45, uh = s.style === 'modern' ? 0.72 : 0.8, ud = 0.35;
      box(len, uh, ud - 0.02, M.carcass, len / 2, uy + uh / 2, (ud - 0.02) / 2, g);
      for (let i = 0; i < n; i++) {
        const cx = mw * i + mw / 2;
        if (opts.cooktop === i && s.style !== 'modern') continue; // chimney hood instead
        const d = door(mw - gap * 2, uh - 0.01, s); d.position.set(cx, uy + uh / 2, ud - 0.02); g.add(d);
        const h = handle(mw - gap * 2, uh - 0.01, s, true, false); h.position.copy(d.position); g.add(h);
      }
      box(len, 0.012, 0.02, M.led, len / 2, uy - 0.006, ud - 0.06, g, false);
      if (opts.cooktop != null) {
        const cx = mw * opts.cooktop + mw / 2;
        if (s.style === 'modern') box(Math.min(0.6, mw), 0.05, 0.36, M.black, cx, uy - 0.03, 0.18, g);
        else {
          const hood = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.42, 0.5, 4, 1), s.mat);
          hood.rotation.y = Math.PI / 4; hood.scale.set(1.15, 1, 0.85);
          hood.position.set(cx, uy + 0.25, 0.27); hood.castShadow = true; g.add(hood);
          box(0.32, uh - 0.5, 0.28, s.mat, cx, uy + 0.5 + (uh - 0.5) / 2, 0.14, g);
        }
      }
      if (s.style !== 'modern') {
        const ch = s.style === 'classic' ? 0.09 : 0.045;
        box(len + 0.04, ch, ud + 0.04, s.mat, len / 2, uy + uh + ch / 2, (ud + 0.04) / 2, g);
        if (s.style === 'classic') box(len + 0.08, 0.025, ud + 0.08, s.mat, len / 2, uy + uh + ch + 0.012, (ud + 0.08) / 2, g);
      }
    }
    return g;
  }

  function tallUnit(w, s, H = 2.25) {
    const g = new THREE.Group();
    contact(g, w, 0.58);
    box(w, 0.1, 0.54, M.plinth, w / 2, 0.05, 0.27, g, false);
    box(w, H - 0.1, 0.58, M.carcass, w / 2, 0.1 + (H - 0.1) / 2, 0.29, g);
    const n = Math.max(1, Math.round(w / 0.45));
    const dw = w / n - 0.006;
    for (let i = 0; i < n; i++) {
      const cx = (w / n) * i + w / n / 2;
      const lower = H - 0.1 - 0.5;
      const d = door(dw, lower - 0.01, s); d.position.set(cx, 0.1 + lower / 2, 0.58); g.add(d);
      const h = handle(dw, lower - 0.01, s, false, true); h.position.copy(d.position); g.add(h);
      const d2 = door(dw, 0.48, s); d2.position.set(cx, H - 0.25, 0.58); g.add(d2);
    }
    if (s.style !== 'modern') box(w + 0.04, s.style === 'classic' ? 0.09 : 0.045, 0.62, s.mat, w / 2, H + 0.03, 0.31, g);
    return g;
  }

  function wardrobe(len, H, s) {
    const g = new THREE.Group();
    if (len < 0.3) return g;
    const n = Math.max(2, Math.round(len / 0.45));
    const dw = len / n - 0.004;
    contact(g, len, 0.58);
    box(len, 0.08, 0.56, M.plinth, len / 2, 0.04, 0.28, g, false);
    box(len, H - 0.08, 0.58, M.carcass, len / 2, 0.08 + (H - 0.08) / 2, 0.29, g);
    for (let i = 0; i < n; i++) {
      const cx = (len / n) * i + len / n / 2;
      const main = H - 0.08 - 0.42;
      const d = door(dw, main - 0.006, s); d.position.set(cx, 0.08 + main / 2, 0.58); g.add(d);
      const h = handle(dw, main, s, false, true); h.position.copy(d.position);
      if (i % 2 === 1) h.scale.x = -1;
      g.add(h);
      const d2 = door(dw, 0.4, s); d2.position.set(cx, H - 0.21, 0.58); g.add(d2);
    }
    if (s.style !== 'modern') box(len + 0.04, s.style === 'classic' ? 0.1 : 0.05, 0.62, s.mat, len / 2, H + 0.04, 0.31, g);
    return g;
  }

  function island(len, s) {
    const g = new THREE.Group();
    const D = 0.9;
    const blob = new THREE.Mesh(new THREE.PlaneGeometry(len + 0.9, D + 0.9), M.shadowBlob);
    blob.rotation.x = -Math.PI / 2; blob.position.set(0, 0.003, 0); blob.renderOrder = 1; g.add(blob);
    box(len, 0.1, D - 0.1, M.plinth, 0, 0.05, 0, g, false);
    box(len, 0.72, D - 0.04, M.carcass, 0, 0.46, 0, g);
    const n = Math.max(1, Math.round(len / 0.6));
    const mw = len / n;
    for (let i = 0; i < n; i++) {
      const d = door(mw - 0.008, 0.7, s); d.position.set(-len / 2 + mw * i + mw / 2, 0.46, (D - 0.04) / 2); g.add(d);
      const h = handle(mw - 0.008, 0.7, s, false, false); h.position.copy(d.position); g.add(h);
    }
    box(len + 0.06, 0.05, D + 0.06, M.top, 0, 0.885, 0, g);
    if (s.style === 'classic') { // turned legs, like AUX's island bases
      for (const x of [-len / 2 - 0.02, len / 2 + 0.02]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.06, 0.82, 16), s.mat);
        leg.position.set(x, 0.43, -D / 2 + 0.06); leg.castShadow = true; g.add(leg);
        const leg2 = leg.clone(); leg2.position.z = D / 2 - 0.06; g.add(leg2);
      }
    }
    // stools
    const stools = Math.max(1, Math.floor(len / 0.6));
    for (let i = 0; i < stools; i++) {
      const x = -len / 2 + (len / stools) * (i + 0.5);
      const seat = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.05, 24), M.plinth); seat.position.set(x, 0.66, D / 2 + 0.32); seat.castShadow = true; g.add(seat);
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.62, 10), M.brass); post.position.set(x, 0.33, D / 2 + 0.32); g.add(post);
    }
    return g;
  }

  function place(obj, x, z, rotY) { obj.position.set(x, 0, z); obj.rotation.y = rotY; return obj; }

  function build(st) {
    const s = { style: st.style || 'modern', material: st.material || 'memberane' };
    s.mat = doorMaterial(s.style, s.material);
    const g = new THREE.Group();
    const cm = (v, d, a, b) => clamp((+v || d) / 100, a, b);
    const closet = st.type === 'closet';
    let shape = st.shape || 'lshape';
    if (closet && shape === 'full') shape = 'ushape';

    let W1, W2, W3, W4, H = 2.7;
    if (closet) {
      W1 = cm(st.length, 300, 0.9, 8);
      W2 = W3 = clamp(W1 * 0.6, 1.2, 2.6);
      H = cm(st.height, 260, 1.8, 3.2);
    } else {
      W1 = cm(st.walls[0], 320, 1.2, 9);
      W2 = cm(st.walls[1], 260, 1.2, 8);
      W3 = cm(st.walls[2], 260, 1.2, 8);
      W4 = cm(st.walls[3], W1 * 100, 1.2, 9);
    }
    const sides = shape === 'linear' ? [] : shape === 'lshape' ? ['r'] : ['r', 'l'];
    const depth = Math.max(shape === 'linear' ? 3.2 : 0, sides.includes('r') ? W2 : 0, sides.includes('l') ? W3 : 0, 2.8);
    const roomH = Math.max(2.7, H + 0.3);

    // room shell: planes face the room, so walls between camera and room disappear
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(W1 + 3, depth + 3), M.floor);
    floor.rotation.x = -Math.PI / 2; floor.position.set(W1 / 2, 0, depth / 2); floor.receiveShadow = true;
    floor.material.map.repeat.set((W1 + 3) / 1.2, (depth + 3) / 1.2);
    g.add(floor);
    const wallPlane = (w, x, z, ry) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, roomH), M.wall); m.position.set(x, roomH / 2, z); m.rotation.y = ry; m.receiveShadow = true; g.add(m); };
    wallPlane(W1, W1 / 2, 0, 0);
    wallPlane(depth, W1, depth / 2, -Math.PI / 2);
    wallPlane(depth, 0, depth / 2, Math.PI / 2);

    const st2 = s;
    if (closet) {
      g.add(place(wardrobe(W1, H, st2), 0, 0, 0));
      if (sides.includes('r')) g.add(place(wardrobe(W2 - 0.6, H, st2), W1, 0.6, -Math.PI / 2));
      if (sides.includes('l')) g.add(place(wardrobe(W3 - 0.6, H, st2), 0, 0.6 + (W3 - 0.6), Math.PI / 2));
    } else {
      const n1 = Math.max(1, Math.round(W1 / 0.6));
      if (shape === 'linear') {
        const tall = 0.7;
        g.add(place(run(W1 - tall, st2, { sink: Math.max(0, n1 - 3), cooktop: 1, oven: 1 }), 0, 0, 0));
        g.add(place(tallUnit(tall, st2), W1 - tall, 0, 0));
      } else {
        g.add(place(run(W1, st2, { sink: Math.floor(n1 / 2), cooktop: Math.max(0, n1 - 2), oven: Math.max(0, n1 - 2) }), 0, 0, 0));
        // right wall: runs from the corner toward the front, tall unit at its end
        const r2 = W2 - 0.6 - 0.7;
        g.add(place(run(r2, st2, {}), W1, 0.6, -Math.PI / 2));
        if (r2 > -0.1) g.add(place(tallUnit(0.7, st2), W1, 0.6 + Math.max(0, r2), -Math.PI / 2));
        if (sides.includes('l')) g.add(place(run(W3 - 0.6, st2, {}), 0, W3, Math.PI / 2));
        if (shape === 'full') {
          // front wall: base cabinets only, leaving a doorway
          const len = Math.min(W4, W1) - 1.2 - 0.95;
          if (len > 0.5) g.add(place(run(len, st2, { wall: false }), W1 - 0.6, depth, Math.PI));
        }
      }
      const canIsland = st.island === 'yes' && shape !== 'full';
      if (canIsland) {
        const il = cm(st.islandLen, 180, 0.9, Math.max(1, W1 - 1.4));
        const iz = Math.min(depth - 0.9, 0.6 + 1.05 + 0.45);
        g.add(place(island(il, st2), W1 / 2, Math.max(iz, 1.9), 0));
      }
    }

    // wall measures on the floor
    const lab = (t, x, z) => { const sp = labelSprite(t); sp.position.set(x, 0.06, z); g.add(sp); };
    if (closet) {
      lab(`طول ${fa(Math.round(W1 * 100))}`, W1 / 2, 0.95);
    } else {
      lab(`دیوار ${fa(1)} · ${fa(Math.round(W1 * 100))}`, W1 / 2, 0.95);
      if (sides.includes('r')) lab(`دیوار ${fa(2)} · ${fa(Math.round(W2 * 100))}`, W1 - 0.95, W2 / 2 + 0.3);
      if (sides.includes('l')) lab(`دیوار ${fa(3)} · ${fa(Math.round(W3 * 100))}`, 0.95, W3 / 2 + 0.3);
      if (shape === 'full') lab(`دیوار ${fa(4)} · ${fa(Math.round(W4 * 100))}`, W1 / 2, depth - 0.95);
    }

    g.userData = { W1, depth, roomH, both: sides.length === 2 || shape === 'full' };
    return g;
  }

  // Camera: an L or a straight run is seen from the front-left; when both side walls (or the front wall)
  // carry cabinets, look from the front centre and higher, so every run is seen from inside the room.
  function frame(info, keep) {
    const { W1, depth, both } = info;
    const size = Math.max(W1, depth);
    const target = new THREE.Vector3(W1 / 2, both ? 0.7 : 1.05, depth * (both ? 0.48 : 0.42));
    controls.target.copy(target);
    controls.minDistance = size * 0.6;
    controls.maxDistance = size * 2.6;
    if (!keep) {
      const dist = size * 1.55 + 1.2;
      if (both) camera.position.set(target.x + size * 0.12, 2.6 + size * 0.75, target.z + dist * 0.78);
      else camera.position.set(target.x - dist * 0.42, 2.9 + size * 0.18, target.z + dist * 0.88);
    }
    sun.position.set(W1 * 0.2 - 2, 6, depth + 4);
    sun.target.position.set(W1 / 2, 0, depth / 2);
    const sc = sun.shadow.camera; const e = size + 2;
    sc.left = -e; sc.right = e; sc.top = e; sc.bottom = -e; sc.near = 0.5; sc.far = 20; sc.updateProjectionMatrix();
  }

  function disposeGroup(g) {
    g.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.material && !Object.values(M).includes(o.material)) { if (o.material.map && o.material.map !== tex.floor && o.material.map !== tex.marble) o.material.map.dispose(); o.material.dispose(); }
    });
  }

  function update(st) {
    const key = JSON.stringify(st);
    if (key === lastKey) return;
    const layoutKey = [st.type, st.shape].join('|');
    const keep = group && group.userData.layoutKey === layoutKey;
    lastKey = key;
    if (group) { scene.remove(group); disposeGroup(group); }
    group = build(st);
    group.userData.layoutKey = layoutKey;
    scene.add(group);
    frame(group.userData, keep);
    drop = keep ? 0 : 1;
    need = true;
  }

  function resize() {
    const w = host.clientWidth, h = host.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    need = true;
  }
  new ResizeObserver(resize).observe(host);
  controls.addEventListener('change', () => { need = true; });

  function loop() {
    raf = requestAnimationFrame(loop);
    const moving = controls.update();
    if (drop > 0) {
      drop = Math.max(0, drop - 0.06);
      const k = drop * drop;
      group.position.y = k * 0.25;
      need = true;
    }
    if (need || moving) { renderer.render(scene, camera); need = false; }
  }
  resize();
  loop();

  // Picture for saving: render once at a fixed size, return a canvas.
  function snapshot(w = 1600, h = 1000) {
    const old = new THREE.Vector2();
    renderer.getSize(old);
    const oldAspect = camera.aspect, oldPR = renderer.getPixelRatio();
    renderer.setPixelRatio(1);
    renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
    if (group) group.position.y = 0;
    renderer.render(scene, camera);
    const out = document.createElement('canvas');
    out.width = w; out.height = h;
    out.getContext('2d').drawImage(renderer.domElement, 0, 0, w, h);
    renderer.setPixelRatio(oldPR);
    renderer.setSize(old.x, old.y, false);
    camera.aspect = oldAspect; camera.updateProjectionMatrix();
    need = true;
    return out;
  }

  return { update, snapshot, resetView: () => { if (group) frame(group.userData, false); need = true; } };
}
