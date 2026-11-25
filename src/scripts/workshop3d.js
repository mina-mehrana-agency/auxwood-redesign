// The home page's travelling cabinet, rendered for real (three.js): a two-door upper cabinet in raw MDF
// stands in the hero in a workshop's warm window light (a sawdust swarm, swarm.js, follows the pointer); it travels
// down the lane of section 2 while a CNC line routes the shaker doors (real geometry, revealed by a cutting
// plane) and a white lacquer sweeps over it, then lands on the kitchen photo's first two upper doors.
// The canvas is one fixed, transparent layer over the page; one world unit = one CSS pixel at depth 0.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (t) => { t = clamp(t); return t * t * (3 - 2 * t); };
function mulberry(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// ---------- procedural textures ----------
function canvasTex(c, repeat = true) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
function mdfTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 512;
  const g = c.getContext('2d');
  g.fillStyle = '#c3a27a'; g.fillRect(0, 0, 512, 512);
  const img = g.getImageData(0, 0, 512, 512), rnd = mulberry(9);
  for (let i = 0; i < img.data.length; i += 4) { const n = (rnd() - 0.5) * 26; img.data[i] += n; img.data[i + 1] += n * 0.85; img.data[i + 2] += n * 0.6; }
  g.putImageData(img, 0, 0);
  for (let k = 0; k < 900; k++) { g.fillStyle = `rgba(${rnd() < 0.5 ? '120,84,48' : '236,214,180'},${0.08 + rnd() * 0.12})`; g.fillRect(rnd() * 512, rnd() * 512, 1 + rnd() * 3, 1); }
  return canvasTex(c);
}
function woodTexture(base, dark, seed) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 1024;
  const g = c.getContext('2d'), rnd = mulberry(seed);
  g.fillStyle = base; g.fillRect(0, 0, 256, 1024);
  for (let k = 0; k < 110; k++) {
    let x = rnd() * 256; g.beginPath(); g.moveTo(x, 0);
    for (let y = 0; y <= 1024; y += 24) { x += (rnd() - 0.5) * 4; g.lineTo(x, y); }
    g.strokeStyle = rnd() < 0.7 ? dark + Math.floor(20 + rnd() * 70).toString(16).padStart(2, '0') : `rgba(255,240,215,${0.05 + rnd() * 0.08})`;
    g.lineWidth = 0.5 + rnd() * 2.6; g.stroke();
  }
  return canvasTex(c);
}
function dotTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, 'rgba(255,236,200,1)'); grd.addColorStop(0.4, 'rgba(240,205,150,0.55)'); grd.addColorStop(1, 'rgba(240,205,150,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}
function beamTexture() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 512;
  const g = c.getContext('2d'), grd = g.createLinearGradient(0, 0, 256, 0);
  grd.addColorStop(0, 'rgba(255,214,150,0)'); grd.addColorStop(0.5, 'rgba(255,220,160,0.55)'); grd.addColorStop(1, 'rgba(255,214,150,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 256, 512);
  const v = g.createLinearGradient(0, 0, 0, 512); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(0.25, 'rgba(0,0,0,1)'); v.addColorStop(1, 'rgba(0,0,0,0)');
  g.globalCompositeOperation = 'destination-in'; g.fillStyle = v; g.fillRect(0, 0, 256, 512);
  return new THREE.CanvasTexture(c);
}

// ---------- the lacquer that sweeps over the raw MDF ----------
// Every cabinet material mixes its MDF look with white lacquer where the sweep has passed (world space).
const sweep = { origin: { value: new THREE.Vector3() }, dir: { value: new THREE.Vector3(1, 0, 0) }, at: { value: -1e5 }, feather: { value: 40 } };
function lacquerable(params) {
  const m = new THREE.MeshPhysicalMaterial({ ...params, clearcoat: 1, clearcoatRoughness: 0.08 });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uOrigin: sweep.origin, uDir: sweep.dir, uAt: sweep.at, uFeather: sweep.feather });
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWp;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWp = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWp; uniform vec3 uOrigin; uniform vec3 uDir; uniform float uAt; uniform float uFeather;\nfloat lacq() { return 1.0 - smoothstep(uAt - uFeather, uAt, dot(vWp - uOrigin, uDir)); }')
      .replace('#include <map_fragment>', '#include <map_fragment>\nfloat L = lacq();\ndiffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.9, 0.9, 0.895), L);')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.3, L);')
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.clearcoat *= L;');
  };
  return m;
}

export function startWorkshop({ canvas, hero, scene: sceneEl, lane, photo, slot, onReady, onBuilt }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.6));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.localClippingEnabled = true;
  // shadows only inside the cabinet (shelf, door, carcass), so its depth reads
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.55;
  const FOV = 30;
  const camera = new THREE.PerspectiveCamera(FOV, 1, 10, 20000);

  // warm workshop light: a key from the window (top left), a cool rim from behind, a soft fill
  scene.add(new THREE.HemisphereLight('#fff3e2', '#8a6a48', 0.55));
  const key = new THREE.DirectionalLight('#ffe6c4', 3.0);
  key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.radius = 5; key.shadow.bias = -0.0005; key.shadow.normalBias = 1.5;
  scene.add(key, key.target);
  const rim = new THREE.DirectionalLight('#cfe0ff', 1.6);
  scene.add(rim, rim.target);

  // ---------- the cabinet (built at 400 px wide, scaled by the pose) ----------
  const W0 = 400, H0 = 412, D0 = 180, T = 18, DT = 20, GAP = 4;
  const mdf = mdfTexture();
  mdf.repeat.set(1.5, 1.5);
  const carcassMat = lacquerable({ map: mdf, roughness: 0.82, metalness: 0 });
  const slabMat = lacquerable({ map: mdf, roughness: 0.8, metalness: 0 });
  const routeMat = lacquerable({ map: mdf, roughness: 0.86, metalness: 0 });
  const cutAbove = new THREE.Plane(), cutBelow = new THREE.Plane();
  slabMat.clippingPlanes = [cutBelow];
  routeMat.clippingPlanes = [cutAbove];
  const cabinet = new THREE.Group();
  const add = (geo, mat, x, y, z, parent = cabinet) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; parent.add(m); return m; };
  const rb = (w, h, d, r = 3) => new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2 - 0.1, h / 2 - 0.1, d / 2 - 0.1));
  // carcass: sides, top, bottom, back; the doors sit in front of it (overlay doors)
  const sideL = add(rb(T, H0, D0), carcassMat, -W0 / 2 + T / 2, 0, -D0 / 2);
  const sideR = add(rb(T, H0, D0), carcassMat, W0 / 2 - T / 2, 0, -D0 / 2);
  const top = add(rb(W0 - 2 * T, T, D0), carcassMat, 0, H0 / 2 - T / 2, -D0 / 2);
  const bottom = add(rb(W0 - 2 * T, T, D0), carcassMat, 0, -H0 / 2 + T / 2, -D0 / 2);
  const back = add(rb(W0 - 2 * T, H0 - 2 * T, 8), carcassMat, 0, 0, -D0 + 4);
  const shelf = add(rb(W0 - 2 * T - 2, T, D0 - 34), carcassMat, 0, 0, -D0 / 2 - 6);   // the shelf inside
  const metal = new THREE.MeshStandardMaterial({ color: '#c9ccd0', metalness: 1, roughness: 0.3 });
  const dw = (W0 - GAP) / 2, dh = H0;
  const hinges = [];
  for (const sx of [-1, 1]) {
    const cx = sx * (dw / 2 + GAP / 2);
    // each door hangs on a hinge at its outer edge, so it can stand open
    const hinge = new THREE.Group(); hinge.position.set(sx * (W0 / 2), 0, DT + 1); cabinet.add(hinge); hinges.push(hinge);
    const door = new THREE.Group(); door.position.set(cx - sx * (W0 / 2), 0, -DT / 2); hinge.add(door);
    for (const hy of [-1, 1]) { const cup = add(new THREE.CylinderGeometry(9, 9, 34, 20), metal, -sx * 22, hy * (dh / 2 - 60), -DT - 4, hinge); cup.rotation.x = Math.PI / 2; }
    add(rb(dw, dh, DT, 3), slabMat, 0, 0, 0, door);                        // raw board
    const fs = dw * 0.17, fr = dh * 0.12;                                   // routed shaker: frame + recessed panel
    add(rb(fs, dh, DT, 3), routeMat, -dw / 2 + fs / 2, 0, 0, door);
    add(rb(fs, dh, DT, 3), routeMat, dw / 2 - fs / 2, 0, 0, door);
    add(rb(dw - 2 * fs, fr, DT, 3), routeMat, 0, dh / 2 - fr / 2, 0, door);
    add(rb(dw - 2 * fs, fr, DT, 3), routeMat, 0, -dh / 2 + fr / 2, 0, door);
    add(rb(dw - 2 * fs + 2, dh - 2 * fr + 2, DT - 10, 2), routeMat, 0, 0, -5, door);
    for (const k of [-1, 1]) {                                              // the bevel round the panel
      add(rb(4, dh - 2 * fr, 6, 1.5), routeMat, k * (dw / 2 - fs - 2), 0, 2, door).rotation.y = k * 0.6;
      add(rb(dw - 2 * fs, 4, 6, 1.5), routeMat, 0, k * (dh / 2 - fr - 2), 2, door).rotation.x = -k * 0.6;
    }
  }
  // the router's glowing line and its sparks
  const routerBar = new THREE.Mesh(new THREE.BoxGeometry(W0 + 30, 3, 26), new THREE.MeshBasicMaterial({ color: '#ffe3a8', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  routerBar.position.z = DT + 4; cabinet.add(routerBar);
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(W0 + 120, 70), new THREE.MeshBasicMaterial({ map: beamTexture(), color: '#ffb860', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  glow.rotation.z = Math.PI / 2; glow.scale.set(0.25, 1, 1); glow.position.z = DT + 6; cabinet.add(glow);
  const sparkGeo = new THREE.BufferGeometry();
  sparkGeo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(60 * 3), 3));
  const sparks = new THREE.Points(sparkGeo, new THREE.PointsMaterial({ map: dotTexture(), size: 9, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: '#ffc46a' }));
  cabinet.add(sparks);
  scene.add(cabinet);

  // ---------- arrival: the parts fly in from round the screen and assemble ----------
  // off = where it starts (cabinet space, px; far enough to be off screen), spin = extra turn it sheds on the way,
  // d = when it sets off (s). Order of a real assembly: bottom, sides, back, top, shelf, then the two doors.
  const parts = [
    { o: bottom, off: [120, -1000, 260], spin: [1.1, 0.5, -0.6], d: 0 },
    { o: sideL, off: [-1500, 260, 180], spin: [0.3, -1.6, 0.7], d: 0.12 },
    { o: sideR, off: [1600, -200, 240], spin: [-0.4, 1.7, -0.6], d: 0.2 },
    { o: back, off: [-900, 800, -1600], spin: [0.6, 0.8, 0.4], d: 0.34 },
    { o: top, off: [-160, 1100, 200], spin: [-1.0, -0.5, 0.6], d: 0.44 },
    { o: shelf, off: [1500, -420, 420], spin: [0.6, 1.3, 0.4], d: 0.58 },
    { o: hinges[0], off: [-1600, 380, 420], spin: [0.25, -1.9, 0.35], d: 0.76 },
    { o: hinges[1], off: [1700, -360, 420], spin: [-0.3, 2.0, -0.35], d: 0.88 },
  ];
  for (const pt of parts) { pt.p = pt.o.position.clone(); pt.r = pt.o.rotation.clone(); }
  const PART_DUR = 0.95, BUILD_END = 0.88 + PART_DUR;
  let build = null; // seconds into the arrival, null once it is done (or skipped)
  const backOut = (t) => { const c = 0.85; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); };
  function placeParts() {
    for (const pt of parts) {
      const t = build == null ? 1 : clamp((build - pt.d) / PART_DUR);
      const k = 1 - backOut(t), ks = Math.pow(1 - t, 3);
      pt.o.visible = build == null || build >= pt.d;
      pt.o.position.set(pt.p.x + pt.off[0] * k, pt.p.y + pt.off[1] * k, pt.p.z + pt.off[2] * k);
      pt.o.rotation.x = pt.r.x + pt.spin[0] * ks;
      pt.o.rotation.z = pt.r.z + pt.spin[2] * ks;
      if (pt.o.isMesh) pt.o.rotation.y = pt.r.y + pt.spin[1] * ks;
      else pt.o.rotation.y += pt.spin[1] * ks; // a door: its hinge angle (set by the scroll) plus the spin
    }
  }

  // shadow catcher under the cabinet while it stands in the hero
  const blob = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); const grd = g.createRadialGradient(64, 64, 4, 64, 64, 64); grd.addColorStop(0, 'rgba(40,26,12,0.55)'); grd.addColorStop(0.5, 'rgba(40,26,12,0.2)'); grd.addColorStop(1, 'rgba(40,26,12,0)'); g.fillStyle = grd; g.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c); })();
  const catcher = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: blob, transparent: true, depthWrite: false }));
  catcher.rotation.x = -Math.PI / 2 + 0.25; scene.add(catcher);

  // ---------- the workshop's window light (the sawdust swarm is drawn by swarm.js) ----------
  const beam = new THREE.Mesh(new THREE.PlaneGeometry(520, 1700), new THREE.MeshBasicMaterial({ map: beamTexture(), transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false }));
  scene.add(beam);

  // ---------- layout helpers ----------
  let vw = 1, vh = 1;
  const toWorld = (x, y) => [x - vw / 2, vh / 2 - y];
  const pageRect = (el) => { const r = el.getBoundingClientRect(); return { x: r.left, y: r.top + scrollY, w: r.width, h: r.height }; };
  const SLOT = [[54, 108], [187, 125], [187, 245], [54, 243]];
  const photoQuad = () => {
    const r = photo.getBoundingClientRect(), nw = photo.naturalWidth || 610, nh = photo.naturalHeight || 567;
    const s = Math.max(r.width / nw, r.height / nh), dx = (r.width - nw * s) / 2, dy = (r.height - nh * s) / 2;
    return SLOT.map(([x, y]) => [r.left + dx + x * s, r.top + dy + y * s]);
  };
  function resize() {
    vw = innerWidth; vh = innerHeight;
    renderer.setSize(vw, vh, false);
    camera.aspect = vw / vh;
    camera.position.set(0, 0, vh / (2 * Math.tan((FOV * Math.PI) / 360)));
    camera.near = 10; camera.far = camera.position.z * 4;
    camera.updateProjectionMatrix();
    need = true;
  }

  let need = true, raf = 0, lean = [0, 0], leanTo = [0, 0], t0 = performance.now(), heroOn = true;
  let heroHome = { x: innerWidth * 0.3, y: innerHeight * 0.55, r: 280 };
  const mix = (A, B, t) => Object.fromEntries(Object.keys(A).map((k) => [k, lerp(A[k], B[k], t)]));

  function update(now) {
    const sy = scrollY;
    const st = pageRect(sceneEl), hr = pageRect(hero), ln = pageRect(lane);
    const W = Math.min(st.w * 0.68, st.h * 0.76, 430);
    lean = [lean[0] + (leanTo[0] - lean[0]) * 0.08, lean[1] + (leanTo[1] - lean[1]) * 0.08];
    heroHome = { x: st.x + st.w * 0.54, y: st.y + st.h * 0.5, r: W * 0.75 };
    const A = { x: st.x + st.w * 0.54, y: st.y + st.h * 0.5, z: 0, s: W / W0, rx: 0.03 + lean[1], ry: 0.5 + lean[0], rz: 0 };
    const quad = photoQuad();
    const scx = (quad[0][0] + quad[2][0]) / 2, scy = (quad[0][1] + quad[2][1]) / 2 + sy;
    const sw = quad[1][0] - quad[0][0], shh = (quad[3][1] - quad[0][1] + quad[2][1] - quad[1][1]) / 2;
    const s1 = Math.max(160, ln.y + ln.h / 2 - vh / 2);
    const s2 = Math.max(s1 + 240, scy - vh * 0.5);
    const sL = s1 + (s2 - s1) * 0.5;
    const BW = Math.min(ln.w * 0.95, 280);
    const B = { x: ln.x + ln.w / 2, y: ln.y + ln.h / 2, z: 40, s: BW / W0, rx: 0.05, ry: 0.6, rz: 0 };
    const C = { x: lerp(B.x, scx, 0.6), y: lerp(B.y, scy, 0.55), z: 60, s: (sw * 1.9) / W0, rx: 0.03, ry: 0.42, rz: -0.01 };
    // the photo's doors recede to the right: the far edge is shorter, so turn the cabinet a little away there
    const ratio = (quad[2][1] - quad[1][1]) / Math.max(1, quad[3][1] - quad[0][1]);
    // the photo's doors recede to the right (right edge shorter): turn the cabinet's right side away, like them
    const dRy = Math.min(0.45, (1 - ratio) * 3);
    const D = { x: scx, y: scy, z: 0, s: sw / (W0 * Math.cos(dRy)), rx: 0, ry: dRy, rz: -Math.atan2(quad[1][1] - quad[0][1], quad[1][0] - quad[0][0]) * 0.4 };

    let p, land = 0;
    if (sy <= s1) p = mix(A, B, smooth(sy / s1));
    else if (sy <= sL) p = mix(B, C, smooth((sy - s1) / (sL - s1)));
    else { land = clamp((sy - sL) / (s2 - sL)); p = mix(C, D, smooth(land)); }
    const [wx, wy] = toWorld(p.x, p.y - sy);
    cabinet.position.set(wx, wy, p.z);
    cabinet.rotation.set(p.rx, p.ry, p.rz, 'YXZ');
    cabinet.scale.set(p.s, p.s * (land > 0 ? lerp(1, (shh / H0) / p.s, smooth(land)) : 1), p.s);
    const open = 1 - smooth(sy / (s1 * 0.55));
    hinges[0].rotation.y = -0.95 * open; hinges[1].rotation.y = 0.18 * open;
    placeParts();
    cabinet.updateMatrixWorld(true);

    // stages: the CNC routes on the way down, the lacquer goes on after the lane
    const cnc = smooth((sy / s1 - 0.1) / 0.8);
    const paint = smooth((sy - s1 * 0.98) / ((sL - s1) * 0.95));
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(cabinet.getWorldQuaternion(new THREE.Quaternion()));
    const cutY = lerp(H0 / 2 + 2, -H0 / 2 - 2, cnc);
    const pt = cabinet.localToWorld(new THREE.Vector3(0, cutY, 0));
    cutAbove.setFromNormalAndCoplanarPoint(up, pt);
    cutBelow.setFromNormalAndCoplanarPoint(up.clone().negate(), pt);
    const working = cnc > 0.01 && cnc < 0.99;
    routerBar.visible = glow.visible = sparks.visible = working;
    if (working) {
      routerBar.position.y = cutY; glow.position.y = cutY;
      routerBar.material.opacity = 0.9; glow.material.opacity = 0.8;
      const sp = sparkGeo.attributes.position, tt = now / 1000;
      for (let i = 0; i < 60; i++) {
        const side = i % 2 ? 1 : -1, life = (tt * 1.6 + i * 0.137) % 1;
        sp.setXYZ(i, side * (W0 / 2 + 4) + side * life * 60 * Math.cos(i), cutY + life * 50 * Math.sin(i * 1.7) - life * life * 60, DT + 10 + life * 30);
      }
      sp.needsUpdate = true;
    }
    // the lacquer sweeps from the cabinet's right edge to its left
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(cabinet.getWorldQuaternion(new THREE.Quaternion()));
    sweep.origin.value.copy(cabinet.localToWorld(new THREE.Vector3(W0 / 2 + 30, 0, 0)));
    sweep.dir.value.copy(right.negate());
    // (before the paint starts nothing is lacquered: parts flying in from the right lie beyond the sweep's start)
    sweep.at.value = paint > 0 ? lerp(-10, (W0 + 60) * cabinet.scale.x, paint) : -1e5;
    sweep.feather.value = 50 * cabinet.scale.x;

    // landing: the cabinet melts into the photo while the empty slot closes
    const fade = 1 - smooth((sy - (s2 - 40)) / 80);
    cabinet.visible = fade > 0.01;
    [carcassMat, slabMat, routeMat].forEach((m) => { m.transparent = fade < 0.999; m.opacity = fade; });
    slot.style.opacity = String(fade);
    // as it lands the front faces the room's light, so it matches the white doors of the photo
    renderer.toneMappingExposure = 1.05 + 0.42 * smooth(land);
    scene.environmentIntensity = 0.55 + 0.5 * smooth(land);
    slot.querySelector('polygon').setAttribute('points', quad.map((q) => q.join(',')).join(' '));

    // the floor under it, while it stands in the hero
    const heroK = 1 - smooth(sy / (hr.h * 0.7));
    catcher.visible = heroK > 0.02;
    catcher.position.set(wx - 20, wy - (H0 / 2) * p.s - 60, -60);
    catcher.scale.set(W0 * p.s * 1.9, D0 * p.s * 3.2, 1);
    catcher.material.opacity = heroK * (build == null ? 1 : smooth((build - 0.2) / (BUILD_END - 0.2)));
    key.position.set(wx - 500, wy + 1200, 650); key.target.position.set(wx, wy, 0);
    { const e = W0 * p.s * 0.95; const sc = key.shadow.camera; sc.left = -e; sc.right = e; sc.top = e; sc.bottom = -e; sc.near = 200; sc.far = 3200; sc.updateProjectionMatrix(); }
    rim.position.set(wx + 600, wy + 300, -700); rim.target.position.set(wx, wy, 0);

    heroOn = hr.y + hr.h - sy > -200;
    if (heroOn) {
      const [bxx, byy] = toWorld(st.x + st.w * 0.3, hr.y + hr.h * 0.35 - sy);
      beam.position.set(bxx, byy, -650); beam.rotation.z = 0.42; beam.visible = true;
      beam.material.opacity = 0.26 * heroK;
    } else beam.visible = false;
  }

  function frame(now) {
    raf = 0;
    update(now);
    renderer.render(scene, camera);
    // keep drawing only while something moves: the arrival, the pointer lean settling (scroll asks for frames itself)
    if (Math.abs(leanTo[0] - lean[0]) + Math.abs(leanTo[1] - lean[1]) > 0.002 || build != null) raf = requestAnimationFrame(frame);
  }
  const request = () => { if (!raf) raf = requestAnimationFrame(frame); };
  addEventListener('scroll', request, { passive: true });
  addEventListener('resize', () => { resize(); request(); });
  photo.addEventListener('load', request);
  if (matchMedia('(hover: hover) and (pointer: fine)').matches) {
    addEventListener('pointermove', (e) => {
      if (scrollY > innerHeight) return;
      leanTo = [(e.clientX / innerWidth - 0.5) * 0.5, (e.clientY / innerHeight - 0.5) * 0.08];
      request();
    }, { passive: true });
  }
  resize();
  // arrival: the parts fly in and assemble (only when the page opens at the top)
  if (scrollY < 40) {
    build = 0;
    const start = performance.now() + 300;
    const tick = (now) => {
      build = Math.max(0, (now - start) / 1000);
      if (build >= BUILD_END) { build = null; onBuilt && onBuilt(); }
      request();
      if (build != null) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }
  request();
  onReady && onReady();
  return { request, home: () => heroHome, building: build != null };
}
