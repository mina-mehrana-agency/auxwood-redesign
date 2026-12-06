// Live 3D preview for the price calculator: builds the kitchen (or wardrobe) from the visitor's choices.
// Units are metres. Wall 1 is the back wall, wall 2 the right wall, wall 3 the left wall, wall 4 the front wall,
// matching the live site's wall-shape guide pictures.
// Look: rounded door edges, real raised panels on classic doors, drawers, display cabinets, appliances,
// under-cabinet light, and a neutral tone curve so a chosen colour shows as it is.
// Clean picture (Mina 2026-11-26, "striped, low quality"): drawn at twice the pixels and shown smaller
// (supersampling) on top of MSAA, so door gaps and edges stay smooth; no screen-space ambient occlusion (its
// noise drew dotted lines along every door frame); dark backing behind the doors so each gap reads as one line.
// Real look (Mina 2026-12-06, "a real vase, a real hood, a real sink and gas, real cabinets"): photographed light (a
// studio HDRI) for light and reflections, scanned oak laminate and plaster relief, and scanned objects (a potted
// plant, a ceramic vase, a cutting board, a wooden bowl, bar stools), all CC0 from Poly Haven, in /pc/3d/, loaded as
// the page opens (while the preview still waits, blurred, for a first choice); each object shows once its file is in.
// The sink is set into the worktop, the gas hob has burners, cast-iron pan supports and knobs, and the modern and
// neoclassic kitchens get a stainless chimney hood (brushed, not a mirror: mirror steel glared white under the key
// light). The key light comes from the front and high, so the wall cabinets' shadows fall on the wall, not across
// the worktop. Still no ambient occlusion: tried again on 2026-12-06, it thinned the door lines and lightened the
// contact shadows, for little gain.
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { RectAreaLightUniformsLib } from 'three/examples/jsm/lights/RectAreaLightUniformsLib.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js';
import { swatchById } from '../lib/palette';

const FA = '۰۱۲۳۴۵۶۷۸۹';
const fa = (n) => String(n).replace(/\d/g, (d) => FA[d]);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
function mulberry(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// ---------- procedural textures ----------
const canvasTex = (c, repeat = true) => {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
};
// UVs in metres over the texture's real size (`tile` metres a repeat), from each face's own plane, so a scanned
// texture keeps its scale on a worktop of any length
function worldUV(geo, tile) {
  const p = geo.attributes.position, n = geo.attributes.normal, uv = geo.attributes.uv;
  if (!uv || !n) return geo;
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
    if (ay >= ax && ay >= az) uv.setXY(i, p.getX(i) / tile, p.getZ(i) / tile);
    else if (ax >= az) uv.setXY(i, p.getZ(i) / tile, p.getY(i) / tile);
    else uv.setXY(i, p.getX(i) / tile, p.getY(i) / tile);
  }
  uv.needsUpdate = true;
  return geo;
}
const TILE = { floor: 1.7, top: 1.2, wall: 1.0 }; // the scans' real sizes (the worktop: its generated marble), in metres
function marbleTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 1024;
  const g = c.getContext('2d');
  const grd = g.createLinearGradient(0, 0, 1024, 1024);
  grd.addColorStop(0, '#efece6'); grd.addColorStop(1, '#e4e0d8');
  g.fillStyle = grd; g.fillRect(0, 0, 1024, 1024);
  const rnd = mulberry(7);
  for (let pass = 0; pass < 2; pass++) {
    g.filter = pass === 0 ? 'blur(3px)' : 'none';
    for (let k = 0; k < (pass === 0 ? 10 : 22); k++) {
      g.beginPath();
      let x = rnd() * 1024, y = -20;
      g.moveTo(x, y);
      while (y < 1044) { x += (rnd() - 0.45) * 70; y += 18 + rnd() * 34; g.lineTo(x, y); }
      g.strokeStyle = pass === 0 ? `rgba(150,146,138,${0.1 + rnd() * 0.14})` : `rgba(110,106,100,${0.07 + rnd() * 0.16})`;
      g.lineWidth = pass === 0 ? 6 + rnd() * 10 : 0.6 + rnd() * 1.8;
      g.stroke();
    }
  }
  g.filter = 'none';
  return canvasTex(c);
}
// Oak planks: rows of planks with their own tone, grain and a dark seam.
function floorTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 1024;
  const g = c.getContext('2d');
  const rnd = mulberry(3);
  const rows = 8, rh = 1024 / rows;
  for (let r = 0; r < rows; r++) {
    let x = -rnd() * 400;
    while (x < 1024) {
      const len = 300 + rnd() * 420;
      const v = rnd();
      g.fillStyle = `rgb(${Math.round(168 + v * 26)},${Math.round(132 + v * 22)},${Math.round(96 + v * 18)})`;
      g.fillRect(x, r * rh, len, rh);
      for (let k = 0; k < 16; k++) {
        const yy = r * rh + rnd() * rh;
        g.strokeStyle = `rgba(${rnd() < 0.5 ? '90,60,35' : '230,200,160'},${0.06 + rnd() * 0.1})`;
        g.lineWidth = 0.6 + rnd() * 1.6;
        g.beginPath(); g.moveTo(x, yy);
        g.bezierCurveTo(x + len * 0.3, yy + (rnd() - 0.5) * 8, x + len * 0.7, yy + (rnd() - 0.5) * 8, x + len, yy + (rnd() - 0.5) * 6);
        g.stroke();
      }
      g.fillStyle = 'rgba(40,28,18,0.55)';
      g.fillRect(x, r * rh, 2, rh);
      x += len;
    }
    g.fillStyle = 'rgba(40,28,18,0.5)';
    g.fillRect(0, r * rh, 1024, 2);
  }
  return canvasTex(c);
}
// Wood grain in the chosen wood colour (oak, walnut doors).
function woodTexture(hex) {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 1024;
  const g = c.getContext('2d');
  g.fillStyle = hex; g.fillRect(0, 0, 256, 1024);
  const rnd = mulberry(11);
  for (let k = 0; k < 90; k++) {
    let x = rnd() * 256;
    g.beginPath(); g.moveTo(x, 0);
    for (let y = 0; y <= 1024; y += 32) { x += (rnd() - 0.5) * 3; g.lineTo(x, y); }
    g.strokeStyle = rnd() < 0.65 ? `rgba(30,18,10,${0.05 + rnd() * 0.12})` : `rgba(255,235,200,${0.04 + rnd() * 0.07})`;
    g.lineWidth = 0.5 + rnd() * 2.4;
    g.stroke();
  }
  return canvasTex(c, false);
}
function plasterTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#d8d5ce'; g.fillRect(0, 0, 256, 256);
  const img = g.getImageData(0, 0, 256, 256);
  const rnd = mulberry(5);
  for (let i = 0; i < img.data.length; i += 4) { const n = (rnd() - 0.5) * 7; img.data[i] += n; img.data[i + 1] += n; img.data[i + 2] += n; }
  g.putImageData(img, 0, 0);
  return canvasTex(c);
}
// Soft contact shadows: a dark edge fading away from the cabinets, and a soft blob under the island.
function shadowTexture(kind) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const grd = kind === 'blob' ? g.createRadialGradient(64, 64, 8, 64, 64, 64) : g.createLinearGradient(0, 0, 0, 128);
  grd.addColorStop(0, 'rgba(0,0,0,0.38)');
  grd.addColorStop(0.45, 'rgba(0,0,0,0.12)');
  grd.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}
function labelSprite(text) {
  const c = document.createElement('canvas');
  const g = c.getContext('2d');
  const font = '600 44px IRANSans, Tahoma, sans-serif';
  g.font = font;
  const w = Math.ceil(g.measureText(text).width) + 56;
  c.width = w; c.height = 84;
  g.font = font;
  g.fillStyle = 'rgba(255,255,255,0.9)';
  const r = 42;
  g.beginPath(); g.moveTo(r, 0); g.lineTo(w - r, 0); g.arc(w - r, r, r, -Math.PI / 2, Math.PI / 2); g.lineTo(r, 84); g.arc(r, r, r, Math.PI / 2, -Math.PI / 2); g.fill();
  g.fillStyle = '#16171a';
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.direction = 'rtl';
  g.fillText(text, w / 2, 44);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: canvasTex(c, false), depthTest: false, transparent: true, toneMapped: false }));
  s.scale.set((w / 84) * 0.21, 0.21, 1);
  s.renderOrder = 10;
  return s;
}

// ---------- look per style + material + colour ----------
const STYLE_COLOR = { modern: '#3a3d42', neoclassic: '#b7c5bf', classic: '#e2cda6' };
function doorMaterial(style, material, swatch) {
  const hex = swatch?.hex || STYLE_COLOR[style] || STYLE_COLOR.modern;
  const map = swatch?.wood ? woodTexture(hex) : null;
  const base = { color: map ? '#ffffff' : hex, map, metalness: 0 };
  switch (material) {
    case 'polish': return new THREE.MeshPhysicalMaterial({ ...base, roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.04, envMapIntensity: 1.1 });
    case 'polyurethane': return new THREE.MeshPhysicalMaterial({ ...base, roughness: 0.78, envMapIntensity: 0.55 });
    case 'frameless': return new THREE.MeshStandardMaterial({ ...base, roughness: 0.55, envMapIntensity: 0.7 });
    default: return new THREE.MeshPhysicalMaterial({ ...base, roughness: 0.4, clearcoat: 0.2, clearcoatRoughness: 0.45, envMapIntensity: 0.85 }); // membrane (PVC)
  }
}
const luminance = (hex) => { const c = new THREE.Color(hex); return 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b; };

export function createKitchen(host) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true, alpha: false, powerPreference: 'high-performance' });
  // at least twice the screen's pixels: the canvas is shown at its CSS size, so the browser averages them down
  const pr = Math.min(Math.max(2, devicePixelRatio || 1), 2.5);
  renderer.setPixelRatio(pr);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  // a neutral curve keeps the door colour the visitor picked (ACES shifts hues)
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  host.appendChild(renderer.domElement);
  RectAreaLightUniformsLib.init();

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#b9bbb6');
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.38;

  const camera = new THREE.PerspectiveCamera(38, 1, 0.05, 60);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.enablePan = false;
  controls.minPolarAngle = 0.35;
  controls.maxPolarAngle = 1.42;

  scene.add(new THREE.HemisphereLight('#ffffff', '#b5a991', 0.18));
  const sun = new THREE.DirectionalLight('#fff4e6', 3.4);
  sun.castShadow = true;
  sun.shadow.mapSize.set(4096, 4096);
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.03;
  sun.shadow.radius = 5;
  scene.add(sun, sun.target);
  const fill = new THREE.DirectionalLight('#e8eef5', 0.3);
  scene.add(fill, fill.target);

  // floor measures are drawn last, on top of everything
  const labelScene = new THREE.Scene();
  let labels = null;
  const draw = () => {
    renderer.render(scene, camera);
    if (!labels) return;
    renderer.autoClear = false;
    renderer.render(labelScene, camera);
    renderer.autoClear = true;
  };

  const tex = { marble: marbleTexture(), floor: floorTexture(), plaster: plasterTexture() };
  const shared = new Set(Object.values(tex));
  const M = {
    wall: new THREE.MeshStandardMaterial({ map: tex.plaster, roughness: 0.95, envMapIntensity: 0.45 }),
    outerWall: new THREE.MeshStandardMaterial({ map: tex.plaster, roughness: 0.95, envMapIntensity: 1.1, emissive: '#efe9e0', emissiveIntensity: 0.3 }), // the walls' outside, mostly away from the key light: lighter in shade
    floor: new THREE.MeshStandardMaterial({ map: tex.floor, roughness: 0.5, envMapIntensity: 0.6 }),
    skirting: new THREE.MeshStandardMaterial({ color: '#efede8', roughness: 0.6 }),
    carcass: new THREE.MeshStandardMaterial({ color: '#d9d3c9', roughness: 0.7 }),
    interior: new THREE.MeshStandardMaterial({ color: '#f3eee6', roughness: 0.8, emissive: '#fff0d6', emissiveIntensity: 0.28 }),
    plinth: new THREE.MeshStandardMaterial({ color: '#1e1f22', roughness: 0.6 }),
    top: new THREE.MeshPhysicalMaterial({ map: tex.marble, roughness: 0.16, clearcoat: 0.7, clearcoatRoughness: 0.1 }),
    brass: new THREE.MeshStandardMaterial({ color: '#c39a5c', metalness: 1, roughness: 0.3 }),
    black: new THREE.MeshStandardMaterial({ color: '#17181b', metalness: 0.7, roughness: 0.38 }),
    steel: new THREE.MeshStandardMaterial({ color: '#cfd2d5', metalness: 1, roughness: 0.28 }),
    hoodSteel: new THREE.MeshStandardMaterial({ color: '#8f9499', metalness: 0.5, roughness: 0.6, envMapIntensity: 0.8 }), // the hood's brushed stainless: no white glare on its slopes
    iron: new THREE.MeshStandardMaterial({ color: '#141414', metalness: 0.35, roughness: 0.62 }), // cast-iron pan supports
    enamel: new THREE.MeshStandardMaterial({ color: '#1a1a1c', metalness: 0.2, roughness: 0.32 }), // burner caps
    none: new THREE.MeshBasicMaterial({ visible: false }),
    steelDark: new THREE.MeshStandardMaterial({ color: '#7d8186', metalness: 1, roughness: 0.42 }),
    glassBlack: new THREE.MeshPhysicalMaterial({ color: '#0b0c0e', roughness: 0.06, metalness: 0.1, clearcoat: 1 }),
    glass: new THREE.MeshPhysicalMaterial({ color: '#e6eef0', roughness: 0.05, metalness: 0, transparent: true, opacity: 0.22, depthWrite: false, envMapIntensity: 1.2 }),
    burner: new THREE.MeshBasicMaterial({ color: '#5d6166' }),
    led: new THREE.MeshBasicMaterial({ color: '#fff3dc' }),
    bulb: new THREE.MeshBasicMaterial({ color: '#fff6e5' }),
    display: new THREE.MeshBasicMaterial({ color: '#9fe3ff' }),
    groove: new THREE.MeshStandardMaterial({ color: '#1b1c1f', roughness: 0.5 }),
    gap: new THREE.MeshBasicMaterial({ color: '#2a2622' }),
    ceramic: new THREE.MeshStandardMaterial({ color: '#f4f2ee', roughness: 0.35 }),
    bowl: new THREE.MeshStandardMaterial({ color: '#efe9df', roughness: 0.35, side: THREE.DoubleSide }),
    leaf: new THREE.MeshStandardMaterial({ color: '#5f7d45', roughness: 0.8 }),
    board: new THREE.MeshStandardMaterial({ color: '#a77b50', roughness: 0.65 }),
    fabric: new THREE.MeshStandardMaterial({ color: '#4a4c50', roughness: 0.9 }),
    shade: new THREE.MeshStandardMaterial({ color: '#c39a5c', metalness: 1, roughness: 0.3, side: THREE.DoubleSide }),
    shadowEdge: new THREE.MeshBasicMaterial({ map: shadowTexture('edge'), transparent: true, depthWrite: false }),
    shadowBlob: new THREE.MeshBasicMaterial({ map: shadowTexture('blob'), transparent: true, depthWrite: false }),
  };
  Object.values(M).forEach((m) => shared.add(m));

  let group = null, drop = 0, need = true, raf = 0, lastKey = '', roomTop = 2.7;

  // ---------- the real things (Poly Haven, CC0), loaded once ----------
  const A = '/pc/3d/';
  new RGBELoader().load(A + 'white_home_studio.hdr', (hdr) => {
    hdr.mapping = THREE.EquirectangularReflectionMapping;
    scene.environment = pmrem.fromEquirectangular(hdr).texture;
    scene.environmentIntensity = 0.75;
    hdr.dispose(); need = true;
  });
  const tl = new THREE.TextureLoader();
  // a scanned surface: colour, normal and roughness maps, swapped in once all three are here
  const pbr = (mats, name, o = {}) => Promise.all(['_nor_gl.jpg', '_rough.jpg', ...(o.map === false ? [] : ['_diff.jpg'])].map((x) => tl.loadAsync(A + name + x))).then(([nor, rough, map]) => {
    for (const t of [map, nor, rough]) if (t) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; shared.add(t); }
    if (map) map.colorSpace = THREE.SRGBColorSpace;
    for (const mat of [mats].flat()) {
      Object.assign(mat, { normalMap: nor, roughnessMap: rough, roughness: o.roughness ?? 1 });
      if (o.map !== false) { mat.map = map; mat.color.set(o.color || '#ffffff'); } // else keep the plain colour, only the relief
      if (o.normal) mat.normalScale.set(o.normal, o.normal);
      mat.needsUpdate = true;
    }
    need = true;
  }).catch(() => {});
  pbr(M.floor, 'laminate_floor_02', { normal: 0.6 });
  pbr([M.wall, M.outerWall], 'white_plaster_02', { map: false, normal: 0.7 }); // the scan's relief on the light plaster colour
  // objects: each placed as an empty group now and filled in when its file arrives
  const models = {}, waiting = [];
  const FILES = { plant: 'potted_plant.glb', vase: 'ceramic_vase.glb', board: 'cutting_board.glb', bowl: 'wooden_bowl.glb', chair: 'bar_chair.glb' };
  function fillProp(g) {
    const { kind, size, rot } = g.userData.prop, o = models[kind].clone(true);
    if (rot) o.rotation.set(rot[0], rot[1], rot[2], rot[3] || 'XYZ');
    const wrap = new THREE.Group(); wrap.add(o);
    let b = new THREE.Box3().setFromObject(wrap); const sz = b.getSize(new THREE.Vector3());
    wrap.scale.setScalar(size / Math.max(sz.x, sz.y, sz.z)); // `size`: its largest side, in metres
    b = new THREE.Box3().setFromObject(wrap); const c = b.getCenter(new THREE.Vector3());
    wrap.position.set(-c.x, -b.min.y, -c.z); // standing on y = 0, centred
    g.add(wrap);
  }
  function prop(kind, size, rot) {
    const g = new THREE.Group();
    g.userData.prop = { kind, size, rot };
    if (models[kind]) fillProp(g); else waiting.push(g);
    return g;
  }
  const gltf = new GLTFLoader();
  for (const [kind, file] of Object.entries(FILES)) gltf.load(A + file, (res) => {
    res.scene.traverse((m) => {
      if (!m.isMesh) return;
      m.castShadow = true; m.receiveShadow = true;
      shared.add(m.geometry);
      for (const mt of [m.material].flat()) { shared.add(mt); mt.envMapIntensity = 0.9; for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap']) if (mt[k]) shared.add(mt[k]); }
    });
    models[kind] = res.scene;
    for (let i = waiting.length - 1; i >= 0; i--) if (waiting[i].userData.prop.kind === kind) { fillProp(waiting[i]); waiting.splice(i, 1); }
    need = true;
  });

  // ---------- small builders ----------
  const add = (parent, geo, mat, x, y, z, shadow = true) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = shadow; m.receiveShadow = true;
    parent.add(m);
    return m;
  };
  const box = (w, h, d, mat, x, y, z, parent, shadow = true) => add(parent, new THREE.BoxGeometry(w, h, d), mat, x, y, z, shadow);
  // a carcass whose ends (and top, when it shows) are finished in the door colour, like a real end panel
  const carcass = (w, h, d, s, x, y, z, parent, top = false) =>
    add(parent, new THREE.BoxGeometry(w, h, d), [s.mat, s.mat, top ? s.mat : M.none, M.carcass, M.carcass, M.carcass], x, y, z); // a hidden top is left out, so the sink bowl shows through the worktop
  const rbox = (w, h, d, r) => new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2 - 1e-4, h / 2 - 1e-4, d / 2 - 1e-4));
  const cyl = (r1, r2, h, seg = 16) => new THREE.CylinderGeometry(r1, r2, h, seg);
  // behind a row of doors: a dark sheet just in front of the carcass, seen only through the gaps
  const backing = (parent, w, h, x, y, z) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), M.gap);
    m.position.set(x, y, z + 0.0008);
    parent.add(m);
  };
  const contact = (parent, w, front, x = w / 2) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w + 0.1, 0.5), M.shadowEdge);
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, 0.003, front + 0.25);
    m.renderOrder = 1;
    parent.add(m);
  };

  // Hardware, in door space (door front at z = t).
  function bar(len, vertical, mat, x, y, t) {
    const g = new THREE.Group();
    const b = add(g, cyl(0.0058, 0.0058, len, 12), mat, 0, 0, 0.028);
    if (!vertical) b.rotation.z = Math.PI / 2;
    for (const k of [-1, 1]) {
      const p = add(g, cyl(0.0042, 0.0042, 0.028, 10), mat, vertical ? 0 : k * (len / 2 - 0.012), vertical ? k * (len / 2 - 0.012) : 0, 0.014);
      p.rotation.x = Math.PI / 2;
    }
    g.position.set(x, y, t);
    return g;
  }
  function knob(mat, x, y, t) {
    const g = new THREE.Group();
    const ros = add(g, cyl(0.016, 0.016, 0.004, 20), mat, 0, 0, 0.002); ros.rotation.x = Math.PI / 2;
    const neck = add(g, cyl(0.005, 0.007, 0.016, 12), mat, 0, 0, 0.012); neck.rotation.x = Math.PI / 2;
    add(g, new THREE.SphereGeometry(0.014, 18, 14), mat, 0, 0, 0.026);
    g.position.set(x, y, t);
    return g;
  }

  // brass bail pull for classic drawers: two round roses and a half ring hanging between them
  function bail(mat, x, y, t) {
    const g = new THREE.Group();
    for (const k of [-1, 1]) { const r = add(g, cyl(0.009, 0.009, 0.006, 16), mat, k * 0.034, 0.008, 0.003); r.rotation.x = Math.PI / 2; }
    const ring = add(g, new THREE.TorusGeometry(0.034, 0.0034, 8, 28, Math.PI), mat, 0, 0.008, 0.009);
    ring.rotation.z = Math.PI; ring.rotation.x = -0.3;
    g.position.set(x, y, t);
    return g;
  }
  // a door opening (w x h) pulled in by `inset`; arched at the top when `rise` > 0
  function outline(w, h, inset, rise) {
    const x = w / 2 - inset, y0 = -h / 2 + inset, y1 = h / 2 - inset, sh = new THREE.Shape();
    if (rise > 0) {
      const R = rise * (x / (w / 2));
      sh.moveTo(-x, y0); sh.lineTo(x, y0); sh.lineTo(x, y1 - R); sh.quadraticCurveTo(0, y1 + R, -x, y1 - R); sh.lineTo(-x, y0);
    } else {
      const r = Math.min(0.008, x * 0.3, (y1 - y0) * 0.15);
      sh.moveTo(-x + r, y0); sh.lineTo(x - r, y0); sh.quadraticCurveTo(x, y0, x, y0 + r);
      sh.lineTo(x, y1 - r); sh.quadraticCurveTo(x, y1, x - r, y1);
      sh.lineTo(-x + r, y1); sh.quadraticCurveTo(-x, y1, -x, y1 - r);
      sh.lineTo(-x, y0 + r); sh.quadraticCurveTo(-x, y0, -x + r, y0);
    }
    return sh;
  }
  // A classic field, after AUX's own classic doors: flush spandrels above an arch, a round moulding round the
  // opening and a bevelled raised panel inside it.
  function classicField(g, mat, w, h, y, t, arch) {
    const rise = arch ? Math.min(w * 0.18, h * 0.16) : 0;
    if (arch) {
      const sp = new THREE.Shape();
      sp.moveTo(w / 2, h / 2); sp.lineTo(w / 2, h / 2 - rise); sp.quadraticCurveTo(0, h / 2 + rise, -w / 2, h / 2 - rise); sp.lineTo(-w / 2, h / 2); sp.lineTo(w / 2, h / 2);
      add(g, new THREE.ExtrudeGeometry(sp, { depth: t, bevelEnabled: false, curveSegments: 16 }), mat, 0, y, 0);
    }
    const pts = outline(w, h, 0.006, rise).getPoints(arch ? 20 : 6).map((p) => new THREE.Vector3(p.x, p.y, 0));
    if (pts.length > 2 && pts[0].distanceTo(pts[pts.length - 1]) < 1e-5) pts.pop();
    add(g, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true, 'centripetal'), arch ? 140 : 90, 0.0048, 6, true), mat, 0, y, 0.012, false);
    const b = 0.015;
    if (w - 2 * (0.02 + b) > 0.03 && h - 2 * (0.02 + b) > 0.03) {
      const geo = new THREE.ExtrudeGeometry(outline(w, h, 0.02 + b, rise), { depth: 0.003, bevelEnabled: true, bevelThickness: 0.007, bevelSize: b, bevelSegments: 2, curveSegments: 14 });
      add(g, geo, mat, 0, y, 0.016);
    }
  }
  // A side-view profile (shape x = out from the wall, shape y = up) run along the wall for `len`: mouldings and
  // brackets. Returns a group whose origin is at the wall, at the profile's y = 0 and at the start of the run.
  function along(shape, len, mat, x, y, z) {
    const geo = new THREE.ExtrudeGeometry(shape, { depth: len, bevelEnabled: false, curveSegments: 14 });
    // shape (x, y) extruded along z; a quarter turn (a rotation, so faces keep their winding) maps it to
    // out from the wall = +z, up = +y, along the run = -x, then the run is moved back to start at x
    geo.rotateY(-Math.PI / 2);
    geo.translate(len, 0, 0);
    const holder = new THREE.Group();
    add(holder, geo, mat, 0, 0, 0);
    holder.position.set(x, y, z);
    return holder;
  }
  // Classic cornice on top of a run of cabinets `d` deep: a frieze with a row of dentils, a fillet, an ogee cove
  // and a broad cap, like the crowns on AUX's classic kitchens.
  function cornice(parent, len, d, y, mat) {
    const sh = new THREE.Shape();
    sh.moveTo(-0.002, 0); sh.lineTo(d + 0.004, 0); sh.lineTo(d + 0.004, 0.064); sh.lineTo(d + 0.017, 0.064); sh.lineTo(d + 0.017, 0.077);
    sh.bezierCurveTo(d + 0.05, 0.078, d + 0.04, 0.128, d + 0.078, 0.13);
    sh.lineTo(d + 0.09, 0.13); sh.lineTo(d + 0.09, 0.158); sh.lineTo(-0.002, 0.158); sh.lineTo(-0.002, 0);
    parent.add(along(sh, len + 0.004, mat, -0.002, y, 0));
    // dentils between the frieze and the fillet
    const n = Math.max(1, Math.floor((len - 0.02) / 0.03));
    const dent = new THREE.InstancedMesh(new THREE.BoxGeometry(0.014, 0.019, 0.012), mat, n);
    const mtx = new THREE.Matrix4();
    for (let k = 0; k < n; k++) { mtx.makeTranslation(0.025 + k * 0.03, y + 0.0535, d + 0.01); dent.setMatrixAt(k, mtx); }
    dent.castShadow = true; dent.receiveShadow = true;
    parent.add(dent);
  }
  // A carved bracket (scroll) against the wall, `d` deep and `h` tall, its top at y, centred on x.
  function corbel(parent, x, y, d, h, mat, w = 0.05) {
    const sh = new THREE.Shape();
    sh.moveTo(0, 0); sh.lineTo(d, 0); sh.lineTo(d, -h * 0.1);
    sh.bezierCurveTo(d, -h * 0.42, d * 0.32, -h * 0.34, d * 0.34, -h * 0.66);
    sh.bezierCurveTo(d * 0.36, -h * 0.86, d * 0.62, -h * 0.86, d * 0.6, -h * 0.72);
    sh.bezierCurveTo(d * 0.58, -h * 0.98, d * 0.2, -h * 1.02, 0, -h);
    sh.lineTo(0, 0);
    parent.add(along(sh, w, mat, x - w / 2, y, 0));
  }

  // One door or drawer front, facing +z in its own frame (centre at origin, back at z = 0).
  // o.handle: 'base' | 'upper' | 'tall' | 'drawer' | 'none'; o.side: 1 (handle on the right) or -1; o.glass
  function door(w, h, s, o = {}) {
    const g = new THREE.Group();
    const t = 0.019, mat = s.mat;
    const kind = s.material === 'frameless' || s.style === 'modern' ? 'slab' : s.style === 'classic' ? 'raised' : 'shaker';
    if (kind === 'slab') {
      add(g, rbox(w, h, t, 0.0035), mat, 0, 0, t / 2);
    } else {
      const f = o.glass ? Math.min(0.05, w * 0.14) : kind === 'raised' ? Math.min(0.075, w * 0.17, h * 0.17) : Math.min(0.058, w * 0.15, h * 0.15);
      // frame: stiles full height, rails between them
      add(g, rbox(f, h, t, 0.0025), mat, -w / 2 + f / 2, 0, t / 2);
      add(g, rbox(f, h, t, 0.0025), mat, w / 2 - f / 2, 0, t / 2);
      add(g, rbox(w - 2 * f, f, t, 0.0025), mat, 0, h / 2 - f / 2, t / 2);
      add(g, rbox(w - 2 * f, f, t, 0.0025), mat, 0, -h / 2 + f / 2, t / 2);
      const pw = w - 2 * f, ph = h - 2 * f;
      if (o.glass) {
        add(g, new THREE.PlaneGeometry(pw + 0.004, ph + 0.004), M.glass, 0, 0, t * 0.45, false).renderOrder = 2;
        if (kind === 'raised') { // mullions
          add(g, new THREE.BoxGeometry(0.012, ph, 0.012), mat, 0, 0, t * 0.55);
          for (const k of [-1, 1]) add(g, new THREE.BoxGeometry(pw, 0.012, 0.012), mat, 0, k * ph / 6, t * 0.55);
        }
      } else {
        add(g, new THREE.BoxGeometry(pw + 0.002, ph + 0.002, 0.008), mat, 0, 0, 0.005);
        if (kind === 'raised' && pw > 0.08 && ph > 0.08) {
          // arched fields on wall-cabinet and tall doors; a long door gets an arched field over a long one
          const arch = o.arch ?? ((o.handle === 'upper' || o.handle === 'tall') && ph > pw * 1.05 && ph > 0.3);
          if (ph > 1.1) {
            const top = Math.min(0.44, ph * 0.3), rail = f * 0.8, low = ph - top - rail;
            add(g, rbox(pw, rail, t, 0.0025), mat, 0, ph / 2 - top - rail / 2, t / 2);
            classicField(g, mat, pw, top, ph / 2 - top / 2, t, true);
            classicField(g, mat, pw, low, -ph / 2 + low / 2, t, false);
          } else classicField(g, mat, pw, ph, 0, t, arch);
        } else if (kind === 'shaker' && pw > 0.04 && ph > 0.04) {
          // a thin bead along the inside of the frame
          for (const k of [-1, 1]) {
            add(g, rbox(0.006, ph, 0.006, 0.0025), mat, k * (pw / 2 - 0.003), 0, 0.011, false);
            add(g, rbox(pw, 0.006, 0.006, 0.0025), mat, 0, k * (ph / 2 - 0.003), 0.011, false);
          }
        }
      }
    }
    // hardware
    const hk = o.handle || 'none';
    if (hk !== 'none' && s.material !== 'frameless') {
      const side = o.side || 1;
      const hw = s.hardware;
      if (s.style === 'classic') {
        if (hk === 'tall') g.add(bar(0.28, true, hw, side * (w / 2 - 0.045), 0, t));
        else if (hk === 'drawer') g.add(w > 0.3 ? bail(hw, 0, 0, t) : knob(hw, 0, 0, t));
        else g.add(knob(hw, side * (w / 2 - 0.045), hk === 'upper' ? -h / 2 + 0.07 : h / 2 - 0.07, t));
      } else if (s.style === 'neoclassic') {
        if (hk === 'drawer') g.add(bar(Math.min(0.14, w * 0.4), false, hw, 0, 0, t));
        else if (hk === 'tall') g.add(bar(0.3, true, hw, side * (w / 2 - 0.04), 0, t));
        else g.add(bar(0.13, true, hw, side * (w / 2 - 0.04), hk === 'upper' ? -h / 2 + 0.1 : h / 2 - 0.1, t));
      } else { // modern: slim long bars
        if (hk === 'drawer' || hk === 'base') g.add(bar(Math.min(0.34, w * 0.62), false, hw, 0, hk === 'base' ? h / 2 - 0.045 : 0, t));
        else if (hk === 'tall') g.add(bar(0.46, true, hw, side * (w / 2 - 0.035), 0, t));
        else g.add(bar(0.18, true, hw, side * (w / 2 - 0.035), -h / 2 + 0.11, t));
      }
    }
    return g;
  }

  // ---------- appliances and details ----------
  // a rounded rectangle centred on (0, 0), for the sink's hole, bowl rim and flange
  function rrect(w, d, r, sh = new THREE.Shape()) {
    sh.moveTo(-w / 2 + r, -d / 2); sh.lineTo(w / 2 - r, -d / 2); sh.quadraticCurveTo(w / 2, -d / 2, w / 2, -d / 2 + r);
    sh.lineTo(w / 2, d / 2 - r); sh.quadraticCurveTo(w / 2, d / 2, w / 2 - r, d / 2);
    sh.lineTo(-w / 2 + r, d / 2); sh.quadraticCurveTo(-w / 2, d / 2, -w / 2, d / 2 - r);
    sh.lineTo(-w / 2, -d / 2 + r); sh.quadraticCurveTo(-w / 2, -d / 2, -w / 2 + r, -d / 2);
    return sh;
  }
  const SINK = { w: 0.46, d: 0.36, r: 0.035 }; // the hole in the worktop
  // The worktop of a run (0..len along the wall, 0..D+0.03 out), a softened slab with a hole for the sink.
  function worktop(len, D, sinkX) {
    const b = 0.004, sh = new THREE.Shape();
    const x0 = -0.002 + b, x1 = len + 0.002 - b, z1 = D + 0.03 - b;
    sh.moveTo(x0, -b); sh.lineTo(x1, -b); sh.lineTo(x1, -z1); sh.lineTo(x0, -z1); sh.lineTo(x0, -b);
    if (sinkX != null) sh.holes.push(new THREE.Path(rrect(SINK.w + 2 * b, SINK.d + 2 * b, SINK.r).getPoints(8).map((pt) => new THREE.Vector2(pt.x + sinkX, pt.y - D * 0.5))));
    const geo = new THREE.ExtrudeGeometry(sh, { depth: 0.04 - 2 * b, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelSegments: 2, curveSegments: 8 });
    geo.rotateX(-Math.PI / 2); // shape y (-z) becomes +z, the extrusion goes up
    geo.translate(0, 0.86 + b, 0);
    geo.computeVertexNormals();
    return worldUV(geo, TILE.top);
  }
  // A stainless bowl set into the worktop, with a rim, a drain and a gooseneck mixer behind it.
  function sink(g, x, D) {
    const z = D * 0.5, y = 0.9, { w, d, r } = SINK;
    const bowl = add(g, new RoundedBoxGeometry(w + 0.004, 0.2, d + 0.004, 3, r), new THREE.MeshStandardMaterial({ color: '#c9ccd0', metalness: 1, roughness: 0.34, side: THREE.BackSide }), x, y - 0.1, z, false);
    bowl.receiveShadow = true;
    // rim: a thin brushed ring round the hole
    const rim = rrect(w + 0.03, d + 0.03, r + 0.012); rim.holes.push(rrect(w, d, r));
    const rg = new THREE.ExtrudeGeometry(rim, { depth: 0.0025, bevelEnabled: false, curveSegments: 10 });
    rg.rotateX(-Math.PI / 2);
    add(g, rg, M.steel, x, y, z, false);
    // drain
    const dr = add(g, cyl(0.045, 0.045, 0.003, 32), M.steelDark, x, y - 0.198, z, false); dr.receiveShadow = true;
    add(g, cyl(0.03, 0.03, 0.004, 24), M.black, x, y - 0.197, z, false);
    // mixer: a round base, a gooseneck and a side lever
    const tx = x, tz = z - d / 2 - 0.055;
    add(g, cyl(0.026, 0.028, 0.012, 32), M.steel, tx, y + 0.006, tz);
    add(g, cyl(0.02, 0.022, 0.07, 32), M.steel, tx, y + 0.047, tz);
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0.2, 0), new THREE.Vector3(0, 0.29, 0.04),
      new THREE.Vector3(0, 0.3, 0.12), new THREE.Vector3(0, 0.26, 0.2), new THREE.Vector3(0, 0.215, 0.215),
    ]);
    add(g, new THREE.TubeGeometry(curve, 64, 0.0115, 20, false), M.steel, tx, y + 0.08, tz);
    add(g, cyl(0.0135, 0.0115, 0.03, 24), M.steel, tx, y + 0.08 + 0.2, tz + 0.215);
    const lever = add(g, rbox(0.012, 0.012, 0.085, 0.005), M.steel, tx + 0.03, y + 0.095, tz + 0.02); lever.rotation.x = -0.35; lever.rotation.y = 0.5;
  }
  // A gas hob: black glass, four burners (base, crown, enamel cap), two cast-iron pan supports and a row of knobs.
  function cooktop(g, x, D, w) {
    const cw = Math.min(0.6, w * 0.95), cd = 0.51, z = D * 0.5, y = 0.9, k = cw / 0.6;
    add(g, rbox(cw, 0.008, cd, 0.004), M.glassBlack, x, y + 0.004, z, false);
    const gz = z - 0.035; // burners and supports sit back, the knobs in front
    const burners = [[-0.15, -0.1, 1.15], [0.15, -0.1, 0.9], [-0.15, 0.1, 0.9], [0.15, 0.1, 1]];
    for (const [dx, dz, sc] of burners) {
      const bx = x + dx * k, bz = gz + dz;
      add(g, cyl(0.05 * sc, 0.052 * sc, 0.006, 40), M.steelDark, bx, y + 0.011, bz, false);
      add(g, cyl(0.04 * sc, 0.042 * sc, 0.014, 40), M.black, bx, y + 0.021, bz);
      add(g, cyl(0.032 * sc, 0.035 * sc, 0.007, 40), M.enamel, bx, y + 0.031, bz);
    }
    // pan supports: a frame on four feet with arms reaching in toward each burner
    const bar = 0.011, hy = y + 0.045;
    for (const side of [-1, 1]) {
      const cx = x + side * cw / 4, gw = cw / 2 - 0.018, gd = 0.4;
      for (const dz of [-gd / 2, gd / 2]) add(g, rbox(gw, bar, bar, 0.003), M.iron, cx, hy, gz + dz);
      for (const dx of [-gw / 2, gw / 2]) {
        add(g, rbox(bar, bar, gd, 0.003), M.iron, cx + dx, hy, gz);
        for (const dz of [-gd / 2, gd / 2]) add(g, rbox(bar, 0.036, bar, 0.003), M.iron, cx + dx, y + 0.026, gz + dz);
      }
      for (const dz of [-0.1, 0.1]) {
        const bx = cx, bz = gz + dz;
        add(g, rbox(gw / 2 - 0.035, bar, bar, 0.003), M.iron, bx - gw / 4 - 0.0175, hy, bz);
        add(g, rbox(gw / 2 - 0.035, bar, bar, 0.003), M.iron, bx + gw / 4 + 0.0175, hy, bz);
        const arm = Math.abs(dz) < 0.2 ? 0.1 - 0.035 : 0.06;
        add(g, rbox(bar, bar, arm, 0.003), M.iron, bx, hy, bz + Math.sign(dz) * (0.035 + arm / 2));
        add(g, rbox(bar, bar, 0.1 - 0.035, 0.003), M.iron, bx, hy, bz - Math.sign(dz) * (0.035 + (0.1 - 0.035) / 2));
      }
    }
    // knobs along the front
    for (let i = 0; i < 4; i++) {
      const kx = x + (-0.165 + i * 0.11) * k, kz = z + cd / 2 - 0.045;
      add(g, cyl(0.02, 0.021, 0.006, 32), M.steelDark, kx, y + 0.011, kz, false);
      add(g, cyl(0.017, 0.018, 0.022, 32), M.steel, kx, y + 0.025, kz);
      add(g, new THREE.BoxGeometry(0.004, 0.002, 0.018), M.black, kx, y + 0.0365, kz, false);
    }
  }
  function oven(g, cx, dw, s, D) {
    // a drawer under the oven
    const d = door(dw, 0.13, s, { handle: 'drawer' }); d.position.set(cx, 0.18, D - 0.02); g.add(d);
    const oy = 0.545, oh = 0.585;
    add(g, rbox(dw, oh, 0.022, 0.004), M.steel, cx, oy, D - 0.009);
    add(g, new THREE.BoxGeometry(dw - 0.06, oh - 0.17, 0.004), M.glassBlack, cx, oy - 0.04, D + 0.003, false);
    const hb = add(g, cyl(0.007, 0.007, dw - 0.1, 12), M.steel, cx, oy + oh / 2 - 0.085, D + 0.035);
    hb.rotation.z = Math.PI / 2;
    for (const k of [-1, 1]) { const p = add(g, cyl(0.005, 0.005, 0.034, 8), M.steel, cx + k * (dw / 2 - 0.07), oy + oh / 2 - 0.085, D + 0.018); p.rotation.x = Math.PI / 2; }
    add(g, new THREE.BoxGeometry(dw - 0.02, 0.05, 0.004), M.glassBlack, cx, oy + oh / 2 - 0.035, D + 0.003, false);
    add(g, new THREE.PlaneGeometry(0.06, 0.016), M.display, cx, oy + oh / 2 - 0.035, D + 0.0055, false);
    for (const k of [-1, 1]) { const kn = add(g, cyl(0.012, 0.012, 0.016, 16), M.steel, cx + k * 0.12, oy + oh / 2 - 0.035, D + 0.012); kn.rotation.x = Math.PI / 2; }
  }
  // a solid between a bottom rectangle (bw x bd, back at z = 0) and a smaller top one (tw x td, also against the wall)
  function frustum(bw, bd, tw, td, h) {
    const v = [[-bw / 2, 0, 0], [bw / 2, 0, 0], [bw / 2, 0, bd], [-bw / 2, 0, bd], [-tw / 2, h, 0], [tw / 2, h, 0], [tw / 2, h, td], [-tw / 2, h, td]];
    const quads = [[3, 2, 6, 7], [2, 1, 5, 6], [0, 3, 7, 4], [7, 6, 5, 4], [0, 1, 2, 3], [1, 0, 4, 5]];
    const pos = [];
    for (const [a, b, c, d] of quads) for (const i of [a, b, c, a, c, d]) pos.push(...v[i]);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.computeVertexNormals();
    return geo;
  }
  function hood(g, cx, s, uy, uh, mw) {
    if (s.style !== 'classic') {
      // a stainless chimney hood: a canopy over the hob (sloped on neoclassic kitchens, a flat T on modern ones)
      // with lights and grease filters under it, a button strip, and a chimney up to the ceiling
      const hw = Math.min(0.9, Math.max(0.6, mw * 1.3)), hd = 0.5, by = uy - 0.1;
      let top;
      if (s.style === 'neoclassic' && s.material !== 'frameless') {
        add(g, rbox(hw, 0.075, hd, 0.004), M.hoodSteel, cx, by + 0.0375, hd / 2);
        add(g, frustum(hw - 0.004, hd - 0.004, 0.3, 0.27, 0.3), M.hoodSteel, cx, by + 0.075, 0);
        top = by + 0.375;
      } else {
        add(g, rbox(hw, 0.055, hd, 0.006), M.hoodSteel, cx, by + 0.0275, hd / 2);
        top = by + 0.055;
      }
      const ch = roomTop - top;
      if (ch > 0.02) add(g, rbox(0.3, ch, 0.27, 0.003), M.hoodSteel, cx, top + ch / 2, 0.135);
      const under = add(g, new THREE.PlaneGeometry(hw - 0.04, hd - 0.04), M.steelDark, cx, by - 0.001, hd / 2, false); under.rotation.x = Math.PI / 2;
      for (const k of [-1, 1]) { const f = add(g, new THREE.PlaneGeometry(hw / 2 - 0.08, hd - 0.14), M.groove, cx + k * (hw / 4 - 0.01), by - 0.0015, hd / 2 - 0.02, false); f.rotation.x = Math.PI / 2; }
      for (const k of [-1, 1]) { const l = add(g, cyl(0.022, 0.022, 0.003, 24), M.led, cx + k * hw * 0.3, by - 0.002, hd - 0.06, false); l.receiveShadow = false; }
      add(g, new THREE.BoxGeometry(0.16, 0.012, 0.003), M.glassBlack, cx + hw / 2 - 0.13, by + 0.0275, hd + 0.0015, false);
      for (let i = 0; i < 4; i++) add(g, new THREE.BoxGeometry(0.012, 0.004, 0.002), M.led, cx + hw / 2 - 0.19 + i * 0.04, by + 0.0275, hd + 0.0035, false);
      return;
    }
    if (s.style === 'classic') { // AUX's classic hoods: a flared bell on a moulded mantel between two brackets
      const hw = Math.min(1.0, mw * 1.45), hd = 0.5, by = uy - 0.09, bh = 0.5;
      const bell = new THREE.Shape();
      bell.moveTo(0, 0); bell.lineTo(hd, 0); bell.lineTo(hd, 0.03);
      bell.bezierCurveTo(hd - 0.02, 0.2, 0.3, 0.26, 0.29, bh); bell.lineTo(0, bh); bell.lineTo(0, 0);
      g.add(along(bell, hw, s.mat, cx - hw / 2, by + 0.07, 0));
      add(g, rbox(hw + 0.08, 0.075, hd + 0.04, 0.006), s.mat, cx, by + 0.035, (hd + 0.04) / 2); // mantel band
      add(g, rbox(hw + 0.12, 0.018, hd + 0.07, 0.006), s.mat, cx, by + 0.081, (hd + 0.07) / 2);
      const med = add(g, cyl(0.07, 0.07, 0.014, 32), s.mat, cx, by + 0.035, hd + 0.046); med.rotation.x = Math.PI / 2; med.scale.set(1.6, 1, 0.42);
      for (const k of [-1, 1]) corbel(g, cx + k * (hw / 2 + 0.01), by, hd - 0.02, 0.24, s.mat, 0.06);
      add(g, new THREE.BoxGeometry(hw - 0.04, 0.01, hd - 0.06), M.steelDark, cx, by - 0.004, (hd - 0.06) / 2 + 0.02, false);
      const top = by + 0.07 + bh, ch = uy + uh - top;
      if (ch > 0.02) add(g, rbox(0.56, ch, 0.3, 0.004), s.mat, cx, top + ch / 2, 0.15);
      return;
    }
  }
  // Display cabinet behind glass doors: lit back, two glass shelves, a few plates and cups.
  function displayInside(g, cx, w, uy, uh, ud) {
    const iw = w - 0.03;
    add(g, new THREE.BoxGeometry(iw, uh - 0.03, 0.01), M.interior, cx, uy + uh / 2, 0.012, false);
    for (const k of [-1, 1]) add(g, new THREE.BoxGeometry(0.016, uh, ud - 0.02), M.carcass, cx + k * (w / 2 - 0.008), uy + uh / 2, (ud - 0.02) / 2);
    add(g, new THREE.BoxGeometry(w, 0.018, ud - 0.02), M.carcass, cx, uy + 0.009, (ud - 0.02) / 2);
    add(g, new THREE.BoxGeometry(w, 0.018, ud - 0.02), M.carcass, cx, uy + uh - 0.009, (ud - 0.02) / 2);
    for (let k = 1; k <= 2; k++) {
      const y = uy + (uh / 3) * k;
      add(g, new THREE.BoxGeometry(iw, 0.008, ud - 0.06), M.glass, cx, y, (ud - 0.04) / 2, false);
      const rnd = mulberry(k * 13 + Math.round(cx * 100));
      if (k === 1) for (let p = 0; p < 3; p++) { const plate = add(g, cyl(0.1, 0.1, 0.012, 28), M.ceramic, cx - iw / 4 + p * 0.03, y + 0.105, 0.06 + p * 0.01); plate.rotation.x = Math.PI / 2 - 0.15; }
      else for (let c = 0; c < 3; c++) add(g, cyl(0.035, 0.03, 0.08, 18), M.ceramic, cx - iw / 3 + c * (iw / 3) + rnd() * 0.02, y + 0.044, 0.12 + rnd() * 0.05);
    }
  }
  // the worktop's things: a potted plant, and a cutting board leaning on the backsplash beside a ceramic vase
  function props(g, len, D, avoid) {
    const free = (x) => avoid.every((a) => Math.abs(a - x) > 0.4);
    const spots = [0.35, len - 0.35, len * 0.25, len * 0.75].filter((x) => x > 0.2 && x < len - 0.2 && free(x));
    if (spots[0] != null) { const p = prop('plant', 0.42); p.position.set(spots[0], 0.9, 0.2); p.rotation.y = 0.7; g.add(p); }
    if (spots[1] != null) {
      const x = spots[1];
      const b = prop('board', 0.45, [0, Math.PI / 2, Math.PI / 2, 'YZX']); // stood on its end
      b.position.set(x + 0.04, 0.9, 0.065); b.rotation.x = -0.13; g.add(b);
      const v = prop('vase', 0.26); v.position.set(x - 0.2, 0.9, 0.17); g.add(v);
    }
  }

  // ---------- cabinet runs ----------
  // A straight run in local space: x from 0..len along the wall, z=0 at the wall, front at +z.
  function run(len, s, opts = {}) {
    const g = new THREE.Group();
    if (len < 0.3) return g;
    const D = 0.6, gap = s.material === 'frameless' ? 0.0025 : 0.003;
    const n = Math.max(1, Math.round(len / 0.6));
    const mw = len / n;
    const idx = (v) => (v == null ? null : Math.min(n - 1, Math.max(0, v)));
    opts = { ...opts, sink: idx(opts.sink), cooktop: idx(opts.cooktop), oven: idx(opts.oven) };
    if (opts.sink != null && opts.sink === opts.cooktop) {
      if (n > 1) { opts.cooktop = (opts.sink + Math.ceil(n / 2)) % n; opts.oven = opts.cooktop; } else { opts.cooktop = null; opts.oven = null; }
    }
    const special = new Set([opts.sink, opts.cooktop, opts.oven].filter((v) => v != null));
    const drawerAt = [opts.cooktop != null ? opts.cooktop + 1 : null, opts.cooktop != null ? opts.cooktop - 1 : null, 0, n - 1]
      .find((i) => i != null && i >= 0 && i < n && !special.has(i) && n >= 2);

    contact(g, len, D);
    if (s.style === 'classic') { // furniture-like base in the door colour with a moulded top edge
      box(len, 0.1, D - 0.035, s.mat, len / 2, 0.05, (D - 0.035) / 2, g, false);
      add(g, rbox(len, 0.016, D - 0.012, 0.006), s.mat, len / 2, 0.104, (D - 0.012) / 2, false);
    } else box(len, 0.1, D - 0.07, M.plinth, len / 2, 0.05, (D - 0.07) / 2, g, false);
    carcass(len, 0.76, D - 0.02, s, len / 2, 0.48, (D - 0.02) / 2, g);
    backing(g, len, 0.74, len / 2, 0.48, D - 0.02);
    const fl = s.material === 'frameless';
    const top = fl ? 0.815 : 0.835;
    for (let i = 0; i < n; i++) {
      const cx = mw * i + mw / 2, dw = mw - gap * 2;
      if (opts.oven === i) { oven(g, cx, dw, s, D); continue; }
      if (drawerAt === i) {
        const hs = [0.17, 0.25, top - 0.115 - 0.17 - 0.25 - gap * 4];
        let y = top;
        hs.forEach((h, k) => { const d = door(dw, h, s, { handle: 'drawer' }); d.position.set(cx, y - h / 2, D - 0.02); g.add(d); y -= h + gap * 2; void k; });
        continue;
      }
      const dh = top - 0.115;
      const d = door(dw, dh, s, { handle: 'base', side: i % 2 ? -1 : 1 });
      d.position.set(cx, 0.115 + dh / 2, D - 0.02); g.add(d);
    }
    if (fl) box(len, 0.028, 0.012, M.groove, len / 2, 0.836, D - 0.03, g, false);
    // worktop with a softened edge and a hole for the sink
    add(g, worktop(len, D, opts.sink != null ? mw * opts.sink + mw / 2 : null), M.top, 0, 0, 0);
    if (opts.sink != null) sink(g, mw * opts.sink + mw / 2, D);
    if (opts.cooktop != null) cooktop(g, mw * opts.cooktop + mw / 2, D, mw);

    if (opts.wall !== false) {
      worldUV(box(len, 0.55, 0.012, M.top, len / 2, 1.175, 0.006, g, false).geometry, TILE.top); // backsplash
      const uy = 1.45, uh = 0.8, ud = 0.35; // up to the ceiling, level with the tall units (Mina 2026-12-06)
      const glassAt = new Set(s.style !== 'modern' && s.material !== 'frameless' && n >= 4 ? [0, n - 1].filter((i) => i !== opts.cooktop) : []);
      for (let i = 0; i < n; i++) {
        const cx = mw * i + mw / 2;
        if (opts.cooktop === i) continue; // the hood instead (a chimney hood, or AUX's classic mantel hood)
        if (glassAt.has(i)) displayInside(g, cx, mw, uy, uh, ud);
        else { carcass(mw, uh, ud - 0.02, s, cx, uy + uh / 2, (ud - 0.02) / 2, g, true); backing(g, mw, uh, cx, uy + uh / 2, ud - 0.02); }
        const d = door(mw - gap * 2, uh - 0.006, s, { handle: 'upper', side: i % 2 ? -1 : 1, glass: glassAt.has(i) });
        d.position.set(cx, uy + uh / 2, ud - 0.02); g.add(d);
      }
      // under-cabinet light: a warm strip and the soft wash it throws on the worktop and backsplash
      // (not over the hob: the hood has its own lights)
      const spans = opts.cooktop == null ? [[0, len]] : [[0, mw * opts.cooktop], [mw * (opts.cooktop + 1), len]];
      for (const [a, z] of spans) {
        if (z - a < 0.2) continue;
        box(z - a - 0.04, 0.008, 0.016, M.led, (a + z) / 2, uy - 0.004, ud - 0.07, g, false);
        const wash = new THREE.RectAreaLight('#ffe9c9', 3.2, z - a - 0.06, 0.05);
        wash.position.set((a + z) / 2, uy - 0.01, ud - 0.08);
        wash.rotation.x = -Math.PI / 2;
        g.add(wash);
      }
      if (opts.cooktop != null) hood(g, mw * opts.cooktop + mw / 2, s, uy, uh, mw);
      if (s.style === 'classic') {
        cornice(g, len, ud, uy + uh, s.mat);
        // carved brackets under both ends of the wall cabinets
        if (len > 0.9) for (const x of [0.04, len - 0.04]) corbel(g, x, uy, ud - 0.03, 0.26, s.mat);
      } else if (s.style !== 'modern') { // neoclassic: a plain band
        add(g, rbox(len + 0.02, 0.035, ud + 0.02, 0.004), s.mat, len / 2, uy + uh + 0.0175, (ud + 0.02) / 2);
      }
    }
    props(g, len, D, [opts.sink, opts.cooktop].filter((v) => v != null).map((i) => mw * i + mw / 2));
    return g;
  }

  function tallUnit(w, s, H = 2.25) {
    const g = new THREE.Group();
    contact(g, w, 0.58);
    if (s.style === 'classic') box(w, 0.1, 0.555, s.mat, w / 2, 0.05, 0.2775, g, false);
    else box(w, 0.1, 0.52, M.plinth, w / 2, 0.05, 0.26, g, false);
    carcass(w, H - 0.1, 0.58, s, w / 2, 0.1 + (H - 0.1) / 2, 0.29, g, true);
    backing(g, w, H - 0.1, w / 2, 0.1 + (H - 0.1) / 2, 0.58);
    const n = Math.max(1, Math.round(w / 0.45));
    const dw = w / n - 0.006;
    for (let i = 0; i < n; i++) {
      const cx = (w / n) * i + w / n / 2;
      const lower = H - 0.1 - 0.5;
      const d = door(dw, lower - 0.01, s, { handle: 'tall', side: i % 2 ? -1 : 1 }); d.position.set(cx, 0.1 + lower / 2 + 0.005, 0.58); g.add(d);
      const d2 = door(dw, 0.48, s, { handle: 'upper', side: i % 2 ? -1 : 1 }); d2.position.set(cx, H - 0.25, 0.58); g.add(d2);
    }
    if (s.style === 'classic') cornice(g, w, 0.6, H, s.mat);
    else if (s.style !== 'modern') add(g, rbox(w + 0.04, 0.04, 0.62, 0.005), s.mat, w / 2, H + 0.02, 0.31);
    return g;
  }

  function wardrobe(len, H, s, extras = true) {
    const g = new THREE.Group();
    if (len < 0.3) return g;
    const n = Math.max(2, Math.round(len / 0.45));
    const dw = len / n - 0.004;
    contact(g, len, 0.58);
    if (s.style === 'classic') {
      box(len, 0.08, 0.565, s.mat, len / 2, 0.04, 0.2825, g, false);
      add(g, rbox(len, 0.014, 0.59, 0.005), s.mat, len / 2, 0.083, 0.295, false);
    } else box(len, 0.08, 0.54, M.plinth, len / 2, 0.04, 0.27, g, false);
    carcass(len, H - 0.08, 0.58, s, len / 2, 0.08 + (H - 0.08) / 2, 0.29, g, true);
    backing(g, len, H - 0.08, len / 2, 0.08 + (H - 0.08) / 2, 0.58);
    for (let i = 0; i < n; i++) {
      const cx = (len / n) * i + len / n / 2;
      const main = H - 0.08 - 0.42;
      const side = i % 2 ? -1 : 1; // pairs open from the middle
      const d = door(dw, main - 0.006, s, { handle: 'tall', side: -side }); d.position.set(cx, 0.08 + main / 2, 0.58); g.add(d);
      const d2 = door(dw, 0.4, s, { handle: 'upper', side: -side }); d2.position.set(cx, H - 0.21, 0.58); g.add(d2);
    }
    box(len - 0.04, 0.008, 0.016, M.led, len / 2, H - 0.004, 0.5, g, false);
    if (s.style === 'classic') cornice(g, len, 0.6, H, s.mat);
    else if (s.style !== 'modern') add(g, rbox(len + 0.04, 0.045, 0.62, 0.005), s.mat, len / 2, H + 0.0225, 0.31);
    // a rug and a bench in front, for scale (only in front of the main run)
    if (!extras) return g;
    const rug = add(g, new THREE.PlaneGeometry(Math.min(2.2, len * 0.7), 1.2), M.fabric, len / 2, 0.004, 1.35, false); rug.rotation.x = -Math.PI / 2;
    add(g, rbox(0.9, 0.42, 0.4, 0.04), M.skirting, len / 2, 0.21, 1.5);
    return g;
  }

  function island(len, s) {
    const g = new THREE.Group();
    const D = 0.9;
    const blob = new THREE.Mesh(new THREE.PlaneGeometry(len + 0.9, D + 0.9), M.shadowBlob);
    blob.rotation.x = -Math.PI / 2; blob.position.set(0, 0.003, 0); blob.renderOrder = 1; g.add(blob);
    box(len, 0.1, D - 0.12, M.plinth, 0, 0.05, 0, g, false);
    carcass(len, 0.76, D - 0.04, s, 0, 0.48, 0, g);
    backing(g, len, 0.74, 0, 0.48, (D - 0.04) / 2);
    const n = Math.max(1, Math.round(len / 0.6));
    const mw = len / n;
    for (let i = 0; i < n; i++) {
      const cx = -len / 2 + mw * i + mw / 2;
      if (i % 2 === 0) {
        const hs = [0.22, 0.48];
        let y = 0.835;
        for (const h of hs) { const d = door(mw - 0.006, h, s, { handle: 'drawer' }); d.position.set(cx, y - h / 2, (D - 0.04) / 2); g.add(d); y -= h + 0.006; }
      } else {
        const d = door(mw - 0.006, 0.72, s, { handle: 'base', side: 1 }); d.position.set(cx, 0.475, (D - 0.04) / 2); g.add(d);
      }
    }
    worldUV(add(g, rbox(len + 0.06, 0.05, D + 0.06, 0.008), M.top, 0, 0.885, 0).geometry, TILE.top);
    if (s.style === 'modern' || s.material === 'frameless') { // waterfall ends
      for (const k of [-1, 1]) worldUV(add(g, rbox(0.05, 0.86, D + 0.06, 0.008), M.top, k * (len / 2 + 0.03), 0.43, 0).geometry, TILE.top);
    } else if (s.style === 'classic') { // turned legs, like AUX's island bases
      for (const x of [-len / 2 - 0.02, len / 2 + 0.02]) for (const z of [-D / 2 + 0.06, D / 2 - 0.06]) {
        const pts = [[0.04, 0], [0.055, 0.05], [0.035, 0.12], [0.045, 0.4], [0.03, 0.62], [0.05, 0.7], [0.04, 0.86]].map(([r, y]) => new THREE.Vector2(r, y));
        add(g, new THREE.LatheGeometry(pts, 20), s.mat, x, 0, z);
      }
    }
    // bar stools along the front
    const stools = Math.max(1, Math.floor(len / 0.6));
    for (let i = 0; i < stools; i++) {
      const c = prop('chair', 0.75); c.position.set(-len / 2 + (len / stools) * (i + 0.5), 0, D / 2 + 0.32); c.rotation.y = Math.PI; g.add(c);
    }
    // pendant lights
    const lamps = len > 1.7 ? 3 : 2;
    for (let i = 0; i < lamps; i++) {
      const x = -len / 2 + (len / lamps) * (i + 0.5);
      add(g, new THREE.CylinderGeometry(0.03, 0.09, 0.11, 32, 1, true), M.shade, x, 1.78, 0, false);
      add(g, new THREE.SphereGeometry(0.03, 16, 12), M.bulb, x, 1.735, 0, false);
      add(g, cyl(0.0025, 0.0025, roomTop - 1.835, 6), M.black, x, (roomTop + 1.835) / 2, 0, false); // the cord, to the ceiling
    }
    // a wooden bowl
    const bowl = prop('bowl', 0.3); bowl.position.set(len * 0.18, 0.91, 0); g.add(bowl);
    return g;
  }

  function place(obj, x, z, rotY) { obj.position.set(x, 0, z); obj.rotation.y = rotY; return obj; }

  function build(st) {
    const swatch = swatchById(st.color || '');
    const s = { style: st.style || 'modern', material: st.material || 'memberane' };
    s.mat = doorMaterial(s.style, s.material, swatch);
    const doorHex = swatch?.hex || STYLE_COLOR[s.style] || STYLE_COLOR.modern;
    // brass on classic styles; on modern doors a bar that reads against the door
    s.hardware = s.style === 'modern' ? (luminance(doorHex) < 0.18 ? M.steel : M.black) : M.brass;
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
    // the units reach the ceiling (Mina 2026-12-06: a taller room left the hood's chimney long and the wall bare
    // above the cabinets): the room is as high as the tall units with their cornice or band
    const trim = s.style === 'classic' ? 0.158 : s.style === 'neoclassic' ? (closet ? 0.045 : 0.04) : 0;
    const roomH = (closet ? H : 2.25) + trim;
    roomTop = roomH;

    // room shell: planes face the room, so walls between camera and room disappear
    const floor = new THREE.Mesh(worldUV(new THREE.PlaneGeometry(W1 + 3, depth + 3), TILE.floor), M.floor);
    floor.rotation.x = -Math.PI / 2; floor.position.set(W1 / 2, 0, depth / 2); floor.receiveShadow = true;
    g.add(floor);
    const wallPlane = (w, x, z, ry) => {
      const m = new THREE.Mesh(worldUV(new THREE.PlaneGeometry(w, roomH), TILE.wall), M.wall);
      m.position.set(x, roomH / 2, z); m.rotation.y = ry; m.receiveShadow = true; g.add(m);
      // skirting: a one-sided plane, so it hides with its wall when the camera is behind that wall
      const sk = new THREE.Mesh(new THREE.PlaneGeometry(w, 0.08), M.skirting);
      sk.position.set(x, 0.04, z); sk.rotation.y = ry; sk.translateZ(0.012); sk.receiveShadow = true; g.add(sk);
    };
    wallPlane(W1, W1 / 2, 0, 0);
    wallPlane(depth, W1, depth / 2, -Math.PI / 2);
    wallPlane(depth, 0, depth / 2, Math.PI / 2);
    // behind the units, a plain wall as high as they are (Mina 2026-12-06): a wall plane hides when the camera goes
    // behind it, and the units' open backs showed there; this one only shows from outside the room
    const T = 0.1, hasR = sides.includes('r'), hasL = sides.includes('l');
    const backWall = (len, h, x, z, ry) => {
      const m = new THREE.Mesh(worldUV(new THREE.BoxGeometry(len, h, T), TILE.wall), M.outerWall);
      m.position.set(x, h / 2, z); m.rotation.y = ry; g.add(m);
    };
    backWall(W1 + (hasR ? T : 0) + (hasL ? T : 0), roomH, W1 / 2 + ((hasR ? T : 0) - (hasL ? T : 0)) / 2, -T / 2, 0);
    if (hasR) backWall(W2, roomH, W1 + T / 2, W2 / 2, Math.PI / 2);
    if (hasL) backWall(W3, roomH, -T / 2, W3 / 2, Math.PI / 2);

    if (closet) {
      g.add(place(wardrobe(W1, H, s), 0, 0, 0));
      if (sides.includes('r')) g.add(place(wardrobe(W2 - 0.6, H, s, false), W1, 0.6, -Math.PI / 2));
      if (sides.includes('l')) g.add(place(wardrobe(W3 - 0.6, H, s, false), 0, 0.6 + (W3 - 0.6), Math.PI / 2));
    } else {
      const n1 = Math.max(1, Math.round(W1 / 0.6));
      if (shape === 'linear') {
        const tall = 0.7;
        g.add(place(run(W1 - tall, s, { sink: Math.max(0, n1 - 3), cooktop: 1, oven: 1 }), 0, 0, 0));
        g.add(place(tallUnit(tall, s), W1 - tall, 0, 0));
      } else {
        g.add(place(run(W1, s, { sink: Math.floor(n1 / 2), cooktop: Math.max(0, n1 - 2), oven: Math.max(0, n1 - 2) }), 0, 0, 0));
        // right wall: runs from the corner toward the front, tall unit at its end
        const r2 = W2 - 0.6 - 0.7;
        g.add(place(run(r2, s, {}), W1, 0.6, -Math.PI / 2));
        if (r2 > -0.1) g.add(place(tallUnit(0.7, s), W1, 0.6 + Math.max(0, r2), -Math.PI / 2));
        if (sides.includes('l')) g.add(place(run(W3 - 0.6, s, {}), 0, W3, Math.PI / 2));
        if (shape === 'full') {
          // front wall: base cabinets only, leaving a doorway
          const len = Math.min(W4, W1) - 1.2 - 0.95;
          if (len > 0.5) {
            g.add(place(run(len, s, { wall: false }), W1 - 0.6, depth, Math.PI));
            backWall(len, 0.9, W1 - 0.6 - len / 2, depth + T / 2, 0); // worktop high
          }
        }
      }
      const canIsland = st.island === 'yes' && shape !== 'full';
      if (canIsland) {
        const il = cm(st.islandLen, 180, 0.9, Math.max(1, W1 - 1.4));
        const iz = Math.min(depth - 0.9, 0.6 + 1.05 + 0.45);
        g.add(place(island(il, s), W1 / 2, Math.max(iz, 1.9), 0));
      }
    }

    // wall measures on the floor
    const tags = new THREE.Group();
    const lab = (t, x, z) => { const sp = labelSprite(t); sp.position.set(x, 0.06, z); tags.add(sp); };
    if (closet) {
      lab(`طول ${fa(Math.round(W1 * 100))}`, W1 / 2, 0.95);
    } else {
      lab(`دیوار ${fa(1)} · ${fa(Math.round(W1 * 100))}`, W1 / 2, 0.95);
      if (sides.includes('r')) lab(`دیوار ${fa(2)} · ${fa(Math.round(W2 * 100))}`, W1 - 0.95, W2 / 2 + 0.3);
      if (sides.includes('l')) lab(`دیوار ${fa(3)} · ${fa(Math.round(W3 * 100))}`, 0.95, W3 / 2 + 0.3);
      if (shape === 'full') lab(`دیوار ${fa(4)} · ${fa(Math.round(W4 * 100))}`, W1 / 2, depth - 0.95);
    }

    g.userData = { W1, depth, roomH, both: sides.length === 2 || shape === 'full', tags };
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
    sun.position.set(W1 * 0.4, 6.5, depth + 4.5); // from the front, high: the wall cabinets' shadows fall on the wall, not across the worktop
    sun.target.position.set(W1 / 2, 0, depth / 2);
    fill.position.set(W1 + 3, 4, depth + 2);
    fill.target.position.set(W1 / 2, 0.8, depth / 3);
    const sc = sun.shadow.camera; const e = size + 2;
    sc.left = -e; sc.right = e; sc.top = e; sc.bottom = -e; sc.near = 0.5; sc.far = 20; sc.updateProjectionMatrix();
  }

  function disposeGroup(g) {
    g.traverse((o) => {
      if (o.geometry && !shared.has(o.geometry)) o.geometry.dispose();
      if (o.isLight && o.dispose) o.dispose();
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
        if (m && !shared.has(m)) { if (m.map && !shared.has(m.map)) m.map.dispose(); m.dispose(); }
      }
    });
  }

  function update(st) {
    const key = JSON.stringify(st);
    if (key === lastKey) return;
    const layoutKey = [st.type, st.shape].join('|');
    const keep = group && group.userData.layoutKey === layoutKey;
    lastKey = key;
    if (group) { scene.remove(group); disposeGroup(group); }
    waiting.length = 0;
    if (labels) { labelScene.remove(labels); disposeGroup(labels); }
    group = build(st);
    group.userData.layoutKey = layoutKey;
    scene.add(group);
    labels = group.userData.tags;
    labelScene.add(labels);
    frame(group.userData, keep);
    drop = keep ? 0 : 1;
    need = true;
  }

  function setSize(w, h, ratio) {
    renderer.setPixelRatio(ratio);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  function resize() {
    const w = host.clientWidth, h = host.clientHeight;
    if (!w || !h) return;
    setSize(w, h, pr);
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
      if (labels) labels.position.y = group.position.y;
      need = true;
    }
    if (need || moving) { draw(); need = false; }
  }
  resize();
  loop();

  // the pattern laid over a saved picture (loaded now, so it is ready when the visitor saves)
  const mark = new Image();
  mark.src = '/home/aux-pattern-riz.svg'; // AUX's own pattern (Mina 2026-11-30)

  // Picture for saving: render once at a fixed size (at twice the pixels, averaged down), return a canvas.
  function snapshot(w = 1600, h = 1000) {
    const old = new THREE.Vector2();
    renderer.getSize(old);
    if (group) group.position.y = 0;
    if (labels) labels.position.y = 0;
    setSize(w, h, 2);
    draw();
    const out = document.createElement('canvas');
    out.width = w; out.height = h;
    const ctx = out.getContext('2d');
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(renderer.domElement, 0, 0, w, h);
    // AUX's pattern, faint, over the picture, the same size as on the page (a tile a fifth of the width)
    if (mark.complete && mark.naturalWidth) {
      const tw = Math.round(w * 0.2), th = Math.round(tw * (mark.naturalHeight / mark.naturalWidth));
      const tile = document.createElement('canvas');
      tile.width = tw; tile.height = th;
      tile.getContext('2d').drawImage(mark, 0, 0, tw, th);
      const pat = ctx.createPattern(tile, 'repeat');
      if (pat) {
        pat.setTransform(new DOMMatrix().translate(((w - tw) / 2) % tw, ((h - th) / 2) % th)); // a tile centred, as on the page
        ctx.save(); ctx.globalCompositeOperation = 'multiply'; ctx.globalAlpha = 0.4; /* fainter (Mina 2026-11-30) */ ctx.fillStyle = pat; ctx.fillRect(0, 0, w, h); ctx.restore();
      }
    }
    setSize(old.x, old.y, pr);
    need = true;
    return out;
  }

  return { update, snapshot, resetView: () => { if (group) frame(group.userData, false); need = true; } };
}
