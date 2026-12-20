import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { sfx } from './sound.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { GEO, INFO } from './game.js';

const TH = 0.3, MOBILE = matchMedia('(pointer: coarse)').matches || Math.min(innerWidth, innerHeight) < 600;
let framed = null, glide = null, saved = null, focusKey = null, primed = false, harborV = null, lastTap = null, returnT = 0;
let renderer, scene, camera, controls, sea, board, pieces, picks, arrows, dragon, dice = [], models = {};
let hover = null, pickCb = null, down = null, built = false, lastRoll = -1, diceAnim = null, composer, fly = null, dragonHex = -1;
const tokens = {};
const live = new Map(), teamMats = {}, ray = new THREE.Raycaster(), mouse = new THREE.Vector2(), clock = new THREE.Clock();

export async function init(canvas) {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, MOBILE ? 1.5 : 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.12;
  scene = new THREE.Scene();
  const g = document.createElement('canvas'); g.width = 2; g.height = 512;
  const gx = g.getContext('2d'), gr = gx.createLinearGradient(0, 0, 0, 512);
  gr.addColorStop(0, '#2a6fd0'); gr.addColorStop(0.55, '#86c8f0'); gr.addColorStop(1, '#dff1fb');
  gx.fillStyle = gr; gx.fillRect(0, 0, 2, 512);
  scene.background = new THREE.CanvasTexture(g); scene.background.colorSpace = THREE.SRGBColorSpace;
  scene.fog = new THREE.Fog(0xb4def5, 30, 80);
  camera = new THREE.PerspectiveCamera(42, 1, 0.1, 300);
  camera.position.set(0, 15, 14.5);
  controls = new OrbitControls(camera, canvas);
  Object.assign(controls, { enableDamping: true, dampingFactor: 0.09, maxPolarAngle: 1.25, minDistance: 3.5, maxDistance: 45, enablePan: true,
    screenSpacePanning: false, zoomToCursor: true, rotateSpeed: 0.6, panSpeed: 1.1 });
  controls.mouseButtons = { LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE };
  controls.touches = { ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_ROTATE };
  controls.target.set(0, 0, 2);

  scene.add(new THREE.HemisphereLight(0xe6f0ff, 0x3a5f6e, 1.2));
  const sun = new THREE.DirectionalLight(0xfff6ec, 2.9);
  sun.position.set(9, 15, 7); sun.castShadow = true;
  sun.shadow.mapSize.set(MOBILE ? 1024 : 2048, MOBILE ? 1024 : 2048);
  Object.assign(sun.shadow.camera, { left: -11, right: 11, top: 11, bottom: -11, near: 1, far: 50 });
  sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.02;
  scene.add(sun);
  const rim = new THREE.DirectionalLight(0x9cc0ff, 0.9); rim.position.set(-10, 6, -8); scene.add(rim);

  const sg = new THREE.PlaneGeometry(140, 140, MOBILE ? 50 : 90, MOBILE ? 50 : 90); sg.rotateX(-Math.PI / 2);
  sea = new THREE.Mesh(sg, new THREE.MeshStandardMaterial({ color: 0x12a4cc, roughness: 0.12, metalness: 0.1, flatShading: true, transparent: true, opacity: 0.7 }));
  sea.position.y = -0.15; sea.receiveShadow = true; sea.userData.base = sg.attributes.position.array.slice();
  scene.add(sea);
  const bed = new THREE.Mesh(new THREE.PlaneGeometry(200, 200).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x0a4a78, roughness: 1 }));
  bed.position.y = -1.6; scene.add(bed);

  composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  composer.addPass(new UnrealBloomPass(new THREE.Vector2(innerWidth / (MOBILE ? 2 : 1), innerHeight / (MOBILE ? 2 : 1)), 0.35, 0.4, 0.92));
  composer.addPass(new ShaderPass({
    uniforms: { tDiffuse: { value: null }, s: { value: 1.22 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform sampler2D tDiffuse; uniform float s; varying vec2 vUv; void main(){ vec4 c = texture2D(tDiffuse, vUv); float l = dot(c.rgb, vec3(0.2126, 0.7152, 0.0722)); gl_FragColor = vec4(max(mix(vec3(l), c.rgb, s), 0.0), c.a); }',
  }));
  composer.addPass(new OutputPass());
  board = new THREE.Group(); pieces = new THREE.Group(); picks = new THREE.Group(); arrows = new THREE.Group();
  scene.add(board, pieces, picks, arrows);
  await loadModels();
  makeDice();

  addEventListener('resize', resize); resize();
  canvas.addEventListener('pointermove', e => { setMouse(e); if (down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 8) userMoved(); });
  canvas.addEventListener('wheel', userMoved, { passive: true });
  canvas.addEventListener('contextmenu', e => e.preventDefault());
  canvas.addEventListener('pointerdown', e => { down = [e.clientX, e.clientY]; });
  canvas.addEventListener('pointerup', e => {
    if (down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) < (e.pointerType === 'touch' ? 14 : 6)) { setMouse(e); updateHover(); if (hover && pickCb) pickCb(hover.userData.id);
      else if (lastTap && clock.elapsedTime - lastTap[2] < 0.35 && Math.hypot(e.clientX - lastTap[0], e.clientY - lastTap[1]) < 30) { zoomAt(); lastTap = null; return; }
      lastTap = [e.clientX, e.clientY, clock.elapsedTime]; }
    down = null;
  });
  renderer.setAnimationLoop(tick);
  window.emberholdScene = { camera, controls, arrows, picks };
}

function setMouse(e) { mouse.set(e.clientX / innerWidth * 2 - 1, -e.clientY / innerHeight * 2 + 1); }
function resize() {
  renderer.setSize(innerWidth, innerHeight); composer?.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  const portrait = camera.aspect < 0.9;
  if (framed === portrait) return;
  framed = portrait; glide = saved = null;
  const h = homeView(); camera.position.copy(h.pos); controls.target.copy(h.tgt); controls.update();
}
function homeView() {
  if (camera.aspect < 0.9) { const d = Math.min(42, 15 / camera.aspect + 4); return { pos: new THREE.Vector3(0, d * 0.93, d * 0.37 + 2.3), tgt: new THREE.Vector3(0, 0, 2.3) }; }
  return { pos: new THREE.Vector3(0, 15, 14.5), tgt: new THREE.Vector3(0, 0, 2) };
}
function glideTo(pos, tgt, dur = 0.9) { glide = { t0: clock.elapsedTime, dur, p0: camera.position.clone(), q0: controls.target.clone(), p1: pos, q1: tgt }; }
function userMoved() { glide = saved = null; }
function remember() { if (!saved) saved = { pos: camera.position.clone(), tgt: controls.target.clone() }; }
function goBack(delay) {
  const id = ++returnT;
  setTimeout(() => { if (id === returnT && saved && !focusKey) { glideTo(saved.pos, saved.tgt, 1.1); saved = null; } }, delay);
}
function frame(pts, minD = 5) {
  const box = new THREE.Box3().setFromPoints(pts), c = box.getCenter(new THREE.Vector3()), sz = box.getSize(new THREE.Vector3());
  const half = Math.max(sz.z / 2 + 1.2, (sz.x / 2 + 1.2) / camera.aspect) * (innerWidth < 760 ? 1.7 : 1.3), d = THREE.MathUtils.clamp(half / Math.tan(THREE.MathUtils.degToRad(21)) * 0.95, minD, 40);
  const dir = camera.position.clone().sub(controls.target).normalize();
  if (dir.y < 0.65) { const h = Math.hypot(dir.x, dir.z) || 1; dir.set(dir.x / h * 0.76, 0.65, dir.z / h * 0.76); }
  c.y = 0; c.z += d * (innerWidth < 760 ? 0.05 : 0.02);
  return { pos: c.clone().addScaledVector(dir.normalize(), d), tgt: c };
}
export function resetView() { ++returnT; saved = null; const h = homeView(); glideTo(h.pos, h.tgt); }
function zoomAt() {
  ray.setFromCamera(mouse, camera);
  const p = ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -TH), new THREE.Vector3());
  if (!p) return;
  const dir = camera.position.clone().sub(controls.target), d = Math.max(4, dir.length() * 0.5);
  glideTo(p.clone().addScaledVector(dir.normalize(), d), p, 0.6);
}

async function loadModels() {
  try {
    const gl = await new GLTFLoader().loadAsync('assets/pieces.glb');
    gl.scene.children.forEach(o => { o.traverse(m => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } }); models[o.name] = o; });
  } catch (e) { console.warn('GLB failed, using fallback', e); }
  const team = new THREE.MeshStandardMaterial({ name: 'Team', color: 0xffffff, flatShading: true });
  const fb = { Village: [new THREE.ConeGeometry(0.14, 0.24, 4), team], Castle: [new THREE.CylinderGeometry(0.12, 0.16, 0.34, 6), team],
    Road: [new THREE.BoxGeometry(0.72, 0.07, 0.1), team], Dragon: [new THREE.ConeGeometry(0.25, 0.7, 5), new THREE.MeshStandardMaterial({ color: 0x701010 })] };
  for (const [k, [geo, m]] of Object.entries(fb)) if (!models[k]) { geo.translate(0, 0.12, 0); const g = new THREE.Group(); g.add(new THREE.Mesh(geo, m)); models[k] = g; }
}

function clone(name, color) {
  const src = models[name]; if (!src) return new THREE.Group();
  const o = src.clone(true);
  if (color) o.traverse(m => {
    const n = m.isMesh && m.material.name;
    if (n && n.startsWith('Team')) {
      m.material = teamMats[color + n] ||= Object.assign(m.material.clone(), { color: new THREE.Color(color).multiplyScalar(n === 'TeamDark' ? 0.45 : 1) });
    }
  });
  return o;
}

function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'));
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

export function buildBoard(s) {
  if (built) return; built = true;
  const hexGeo = new THREE.CylinderGeometry(0.98, 1.0, TH, 6); hexGeo.translate(0, TH / 2, 0);
  const inst = (geo, color, n, place, rough = 1) => {
    const m = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ color, roughness: rough, ...(color.isTexture ? { map: color, color: 0xffffff } : {}) }), n);
    const d = new THREE.Object3D();
    for (let i = 0; i < n; i++) { place(d, i); d.updateMatrix(); m.setMatrixAt(i, d.matrix); }
    m.receiveShadow = true; board.add(m); return m;
  };
  const hexAt = (d, i, y) => { d.position.set(GEO.hexes[i].x, y, GEO.hexes[i].z); };
  inst(new THREE.CylinderGeometry(1.24, 1.34, 0.32, 6), 0xf2d79a, 30, (d, i) => hexAt(d, i, -0.13));
  inst(new THREE.CylinderGeometry(1.95, 2.1, 0.3, 6), 0xf0dca8, 30, (d, i) => hexAt(d, i, -0.53));
  const cob = canvasTex(256, 32, x => {
    x.fillStyle = '#6b4a2c'; x.fillRect(0, 0, 256, 32);
    for (let r = 0; r < 2; r++) for (let c = 0; c < 17; c++) {
      const l = 70 + Math.random() * 25; x.fillStyle = `hsl(38,${35 + Math.random() * 20}%,${l}%)`;
      x.beginPath(); x.roundRect(c * 16 + (r ? 8 : 0) - 8 + Math.random() * 2, 2 + r * 15, 13, 12, 4); x.fill();
    }
  });
  const edgeAt = (d, i) => {
    const E = GEO.edges[i], A = GEO.verts[E.a], B = GEO.verts[E.b];
    d.position.set(E.x, TH + 0.012, E.z); d.rotation.set(0, -Math.atan2(B.z - A.z, B.x - A.x), 0);
  };
  inst(new THREE.BoxGeometry(1, 0.026, 0.15), 0x3b2412, GEO.edges.length, edgeAt);
  inst(new THREE.BoxGeometry(0.86, 0.03, 0.085), cob, GEO.edges.length, (d, i) => { edgeAt(d, i); d.position.y += 0.004; }, 0.9);
  inst(new THREE.CylinderGeometry(0.11, 0.12, 0.034, 10), 0x3b2412, GEO.verts.length, (d, i) => d.position.set(GEO.verts[i].x, TH + 0.015, GEO.verts[i].z));
  inst(new THREE.CylinderGeometry(0.075, 0.08, 0.04, 10), 0xe8d3a2, GEO.verts.length, (d, i) => d.position.set(GEO.verts[i].x, TH + 0.02, GEO.verts[i].z), 0.8);
  s.hexes.forEach((h, i) => {
    const G = GEO.hexes[i];
    const tile = models['Tile_' + h.res] ? clone('Tile_' + h.res)
      : new THREE.Mesh(hexGeo, new THREE.MeshStandardMaterial({ color: INFO[h.res].color, roughness: 0.9, flatShading: true }));
    tile.position.set(G.x, 0, G.z); tile.rotation.y = ((i * 5) % 6) * Math.PI / 3;
    tile.traverse(m => { if (m.isMesh) { m.receiveShadow = true; m.castShadow = true; } });
    board.add(tile);
    if (h.num) {
      const red = h.num === 6 || h.num === 8;
      const tex = canvasTex(256, 256, x => {
        x.fillStyle = '#f3e3bf'; x.beginPath(); x.arc(128, 128, 124, 0, 7); x.fill();
        x.lineWidth = 10; x.strokeStyle = '#8a6a3a'; x.stroke();
        x.fillStyle = red ? '#b3261e' : '#2b1d12'; x.font = 'bold 120px Cinzel, Georgia, serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
        x.fillText(h.num, 128, 116);
        const p = 6 - Math.abs(7 - h.num);
        for (let j = 0; j < p; j++) { x.beginPath(); x.arc(128 + (j - (p - 1) / 2) * 22, 200, 8, 0, 7); x.fill(); }
      });
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.32, 0.06, 32), new THREE.MeshStandardMaterial({ color: 0xc9a86a, roughness: 0.7 }));
      disc.position.set(G.x, TH + 0.03, G.z); disc.castShadow = true;
      const face = new THREE.Mesh(new THREE.CircleGeometry(0.3, 32).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.8 }));
      face.position.set(G.x, TH + 0.062, G.z);
      board.add(disc, face); tokens[i] = face.material;
    }
  });
  s.harbors.forEach(hb => {
    const E = GEO.edges[hb.e], H = GEO.hexes[E.hexes[0]];
    const out = new THREE.Vector2(E.x - H.x, E.z - H.z).normalize();
    const yaw = -Math.atan2(out.y, out.x), side = new THREE.Vector2(-out.y, out.x);
    const dock = clone('Dock'); dock.position.set(E.x + out.x * 0.2, 0, E.z + out.y * 0.2); dock.rotation.y = yaw; dock.scale.setScalar(1.3); board.add(dock);
    const ship = clone('Ship'); ship.position.set(E.x + out.x * 1.05 + side.x * 0.62, -0.12, E.z + out.y * 1.05 + side.y * 0.62);
    ship.rotation.y = yaw; ship.scale.setScalar(2.1); ship.userData.bob = Math.random() * 6;
    board.add(ship); sea.userData.ships = [...(sea.userData.ships || []), ship];
    for (const v of [E.a, E.b]) {
      const V = GEO.verts[v], P = new THREE.Vector3(E.x + out.x * 0.3, 0.1, E.z + out.y * 0.3), Q = new THREE.Vector3(V.x, TH + 0.02, V.z);
      const plank = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.025, P.distanceTo(Q)), new THREE.MeshStandardMaterial({ color: 0x8a5a2b, roughness: 0.9 }));
      plank.position.copy(P).lerp(Q, 0.5); plank.lookAt(Q); plank.castShadow = plank.receiveShadow = true; board.add(plank);
    }
    const label = hb.type === 'any' ? '3:1' : '2:1 ' + INFO[hb.type].icon;
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: canvasTex(256, 96, x => {
      x.fillStyle = 'rgba(40,24,12,0.82)'; x.beginPath(); x.roundRect(4, 4, 248, 88, 40); x.fill();
      x.strokeStyle = '#e2b866'; x.lineWidth = 5; x.stroke();
      x.fillStyle = '#ffe9b8'; x.font = 'bold 52px Cinzel, Georgia, serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(label, 128, 52);
    }), depthWrite: false }));
    sp.position.set(E.x + out.x * 1.3 - side.x * 0.35, 1.0, E.z + out.y * 1.3 - side.y * 0.35); sp.scale.set(1.15, 0.43, 1); board.add(sp);
  });
  dragon = clone('Dragon'); dragon.scale.setScalar(1.4);
  const glow = new THREE.PointLight(0xff6a1a, 2.5, 2.5); glow.position.set(0.5, -0.2, 0); dragon.add(glow);
  scene.add(dragon);
}

function spawn(key, obj) { obj.userData.t0 = clock.elapsedTime; obj.position.y += 1.5; obj.userData.y = obj.position.y - 1.5; pieces.add(obj); live.set(key, obj); }

export function update(s) {
  buildBoard(s);
  harborV ||= new Set(s.harbors.flatMap(h => [GEO.edges[h.e].a, GEO.edges[h.e].b]));
  const want = new Set();
  for (const v in s.buildings) {
    const b = s.buildings[v], key = `b${v}${b.type}`; want.add(key);
    if (!live.has(key)) {
      const o = clone(b.type === 'castle' ? 'Castle' : 'Village', s.players[b.p].color), V = GEO.verts[v];
      o.position.set(V.x, TH + 0.035, V.z); o.rotation.y = (v * 1.7) % 6.28; o.scale.setScalar(b.type === 'castle' ? 1.35 : 1.5); spawn(key, o);
      if (primed) { sfx[b.type](); if (harborV.has(+v)) sfx.ship(); }
    }
  }
  for (const e in s.roads) {
    const key = `r${e}`; want.add(key);
    if (!live.has(key)) {
      const E = GEO.edges[e], A = GEO.verts[E.a], B = GEO.verts[E.b], o = clone('Road', s.players[s.roads[e]].color);
      o.position.set(E.x, TH + 0.02, E.z); o.rotation.y = -Math.atan2(B.z - A.z, B.x - A.x); spawn(key, o);
      if (primed) sfx.road();
    }
  }
  for (const [k, o] of live) if (!want.has(k)) { pieces.remove(o); live.delete(k); }
  if (s.dragon !== dragonHex) {
    const D = GEO.hexes[s.dragon], to = new THREE.Vector3(D.x, TH + 0.75, D.z);
    if (dragonHex < 0) dragon.position.copy(to);
    else {
      fly = { from: dragon.position.clone(), to, t0: clock.elapsedTime, yaw0: dragon.rotation.y, yaw1: -Math.atan2(to.z - dragon.position.z, to.x - dragon.position.x) };
      sfx.dragon(2.2);
      if (!focusKey) { remember(); const f = frame([fly.from, to], 7); glideTo(f.pos, f.tgt, 0.8); goBack(3000); }
    }
    dragonHex = s.dragon;
    for (const i in tokens) tokens[i].color.set(+i === s.dragon ? 0x5a4a44 : 0xffffff);
  }
  if (s.rollId !== lastRoll) { if (lastRoll >= 0) { rollDice(s.dice); sfx.dice(); } else setDice(s.dice); lastRoll = s.rollId; }
  primed = true;
}

const FACE_ROT = { 1: [0, Math.PI / 2], 6: [0, -Math.PI / 2], 2: [0, 0], 5: [Math.PI, 0], 3: [-Math.PI / 2, 0], 4: [Math.PI / 2, 0] };
function makeDice() {
  const pips = { 1: [[1, 1]], 2: [[0, 0], [2, 2]], 3: [[0, 0], [1, 1], [2, 2]], 4: [[0, 0], [2, 0], [0, 2], [2, 2]], 5: [[0, 0], [2, 0], [1, 1], [0, 2], [2, 2]], 6: [[0, 0], [2, 0], [0, 1], [2, 1], [0, 2], [2, 2]] };
  const mats = [1, 6, 2, 5, 3, 4].map(n => new THREE.MeshStandardMaterial({ roughness: 0.4, map: canvasTex(128, 128, x => {
    x.fillStyle = '#f6ecd6'; x.fillRect(0, 0, 128, 128); x.strokeStyle = '#c9a86a'; x.lineWidth = 6; x.strokeRect(3, 3, 122, 122);
    x.fillStyle = n === 1 ? '#b3261e' : '#2b1d12';
    pips[n].forEach(([a, b]) => { x.beginPath(); x.arc(30 + a * 34, 30 + b * 34, n === 1 ? 16 : 11, 0, 7); x.fill(); });
  }) }));
  const tray = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.16, 1.2), new THREE.MeshStandardMaterial({ color: 0x7a4a22, roughness: 0.8 }));
  const felt = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.02, 1.0), new THREE.MeshStandardMaterial({ color: 0x8c1d2a, roughness: 1 }));
  tray.position.set(0, 0.0, 7.6); felt.position.set(0, 0.085, 7.6); tray.castShadow = tray.receiveShadow = felt.receiveShadow = true; scene.add(tray, felt);
  for (let i = 0; i < 2; i++) {
    const d = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 0.5), mats);
    d.rotation.order = 'YXZ'; d.castShadow = true; d.userData.home = new THREE.Vector3(-0.4 + i * 0.8, 0.35, 7.6);
    d.position.copy(d.userData.home); scene.add(d); dice.push(d);
  }
}
function setDice(v) { dice.forEach((d, i) => { const [x, z] = FACE_ROT[v[i]]; d.rotation.set(x, i * 0.5, z); }); }
function rollDice(v) {
  diceAnim = { t0: clock.elapsedTime, from: dice.map(() => [Math.random() * 20 - 10, Math.random() * 20 - 10]), to: v.map((n, i) => [...FACE_ROT[n], Math.random() * 6]) };
}

export function setPick(kind, ids, cb, focus) {
  picks.clear(); arrows.clear(); hover = null; pickCb = cb;
  const fk = focus && kind ? kind : null;
  if (fk !== focusKey) {
    focusKey = fk;
    if (fk && ids.length) { ++returnT; remember(); const f = frame(ids.map(id => pickPos(fk, id))); glideTo(f.pos, f.tgt); }
    else if (!fk) goBack(750);
  }
  if (!kind) return;
  const mat = () => new THREE.MeshStandardMaterial({ color: kind === 'dragon' ? 0xff6a3a : 0x2cff8f, emissive: kind === 'dragon' ? 0xff3b1f : 0x0fbf5f, emissiveIntensity: 0.6, transparent: true, opacity: 0.9 });
  for (const id of ids) {
    let m;
    if (kind === 'road') {
      const E = GEO.edges[id], A = GEO.verts[E.a], B = GEO.verts[E.b];
      m = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.08, 0.13), mat());
      m.position.set(E.x, TH + 0.08, E.z); m.rotation.y = -Math.atan2(B.z - A.z, B.x - A.x);
    } else if (kind === 'dragon') {
      const H = GEO.hexes[id];
      m = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.75, 0.06, 6), mat()); m.material.opacity = 0.35;
      m.position.set(H.x, TH + 0.1, H.z);
    } else {
      const V = GEO.verts[id];
      m = new THREE.Mesh(new THREE.SphereGeometry(kind === 'castle' ? 0.22 : 0.13, 16, 12), mat());
      m.position.set(V.x, TH + (kind === 'castle' ? 0.2 : 0.12), V.z);
    }
    m.userData.id = id; picks.add(m);
    const a = new THREE.Group(), head = new THREE.Mesh(ARROW[0], ARROW_MAT), shaft = new THREE.Mesh(ARROW[1], ARROW_MAT);
    head.position.y = 0.09; shaft.position.y = 0.26; a.add(head, shaft);
    head.userData.marker = shaft.userData.marker = m;
    a.position.copy(m.position); a.userData.y = m.position.y + (kind === 'dragon' ? 0.4 : 0.25); arrows.add(a);
  }
}
function pickPos(kind, id) { const P = kind === 'road' ? GEO.edges[id] : GEO.verts[id]; return new THREE.Vector3(P.x, 0, P.z); }
const ARROW = [new THREE.ConeGeometry(0.1, 0.18, 12).rotateX(Math.PI), new THREE.CylinderGeometry(0.035, 0.035, 0.18, 10)];
const ARROW_MAT = new THREE.MeshStandardMaterial({ color: 0x1fe07a, emissive: 0x08a84c, emissiveIntensity: 0.7, roughness: 0.35 });

function updateHover() {
  ray.setFromCamera(mouse, camera);
  const o = ray.intersectObjects([...picks.children, ...arrows.children])[0]?.object, h = o?.userData.marker || o || null;
  if (h !== hover) {
    if (hover) { hover.scale.setScalar(1); hover.material.emissiveIntensity = 0.6; hover.material.opacity = hover.userData.op ?? hover.material.opacity; }
    hover = h;
    if (hover) { hover.userData.op = hover.material.opacity; hover.scale.setScalar(1.35); hover.material.emissiveIntensity = 1.6; hover.material.opacity = Math.max(0.6, hover.material.opacity); }
    renderer.domElement.style.cursor = hover ? 'pointer' : '';
  }
}

function tick() {
  const t = clock.elapsedTime, dt = clock.getDelta();
  if (glide) {
    const k = Math.min(1, (t - glide.t0) / glide.dur), e = k * k * (3 - 2 * k);
    camera.position.lerpVectors(glide.p0, glide.p1, e); controls.target.lerpVectors(glide.q0, glide.q1, e);
    if (k === 1) glide = null;
  }
  controls.update();
  const T = controls.target, cx = THREE.MathUtils.clamp(T.x, -7.5, 7.5) - T.x, cz = THREE.MathUtils.clamp(T.z, -6.5, 9) - T.z;
  if (cx || cz) { T.x += cx; T.z += cz; camera.position.x += cx; camera.position.z += cz; }
  const p = sea.geometry.attributes.position, b = sea.userData.base;
  for (let i = 0; i < p.count; i++) { const x = b[i * 3], z = b[i * 3 + 2]; p.array[i * 3 + 1] = Math.sin(x * 0.6 + t * 1.3) * 0.07 + Math.cos(z * 0.5 + t * 0.9) * 0.07; }
  p.needsUpdate = true;
  (sea.userData.ships || []).forEach(s => { s.position.y = -0.12 + Math.sin(t * 1.5 + s.userData.bob) * 0.04; s.rotation.z = Math.sin(t * 1.2 + s.userData.bob) * 0.05; });
  for (const o of live.values()) if (o.userData.t0 != null) {
    const k = Math.min(1, (t - o.userData.t0) / 0.5);
    o.position.y = o.userData.y + (1 - k) * (1 - k) * 1.5 + Math.sin(k * Math.PI) * 0.05;
    if (k === 1) { o.position.y = o.userData.y; o.userData.t0 = null; }
  }
  if (dragon && dragonHex >= 0) {
    let flap, k = 1;
    if (fly) {
      k = Math.min(1, (t - fly.t0) / 2.2);
      const e = k * k * (3 - 2 * k), turn = Math.min(1, k * 4);
      let dy = fly.yaw1 - fly.yaw0; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
      dragon.position.lerpVectors(fly.from, fly.to, e);
      dragon.position.y += Math.sin(k * Math.PI) * 2;
      dragon.rotation.y = fly.yaw0 + dy * turn;
      dragon.rotation.z = Math.sin(k * Math.PI) * 0.25;
      flap = Math.sin(t * 11) * 0.75;
      if (k === 1) fly = null;
    } else {
      dragon.position.y = TH + 0.75 + Math.sin(t * 1.6) * 0.06;
      dragon.rotation.y += dt * 0.15;
      dragon.rotation.z = 0;
      flap = Math.sin(t * 2.4) * 0.35 + 0.1;
    }
    const wl = dragon.getObjectByName('WingL'), wr = dragon.getObjectByName('WingR');
    if (wl) wl.rotation.x = -flap;
    if (wr) wr.rotation.x = flap;
  }
  picks.children.forEach((m, i) => { if (m !== hover) m.scale.setScalar(1 + Math.sin(t * 4 + i) * 0.08); });
  arrows.children.forEach(a => { a.position.y = a.userData.y + Math.abs(Math.sin(t * 3.5)) * 0.1; a.rotation.y = t * 2; });
  if (diceAnim) {
    const k = Math.min(1, (t - diceAnim.t0) / 1.2), e = 1 - Math.pow(1 - k, 3);
    dice.forEach((d, i) => {
      const [fx, fz] = diceAnim.from[i], [tx, tz, ty] = diceAnim.to[i];
      d.rotation.set(tx + fx * (1 - e), ty + (1 - e) * 4, tz + fz * (1 - e));
      d.position.copy(d.userData.home); d.position.x += (1 - e) * (i ? 1.5 : -1.5);
      d.position.z -= (1 - e) * 2.5; d.position.y += Math.abs(Math.sin(k * Math.PI * 2.5)) * (1 - k) * 2.2;
    });
    if (k === 1) diceAnim = null;
  }
  if (pickCb && picks.children.length) updateHover();
  composer.render();
}
