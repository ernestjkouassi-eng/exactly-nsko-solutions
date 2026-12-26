// NSKO Parts demo. Describe a part -> see it built in 3D -> download the STL.
// Plays saved example runs (real geometry built by text-to-cad in a sealed container); see config.js for live mode.
import * as THREE from './vendor/three/three.module.js';
import { OrbitControls } from './vendor/three/addons/controls/OrbitControls.js';
import { STLLoader } from './vendor/three/addons/loaders/STLLoader.js';
import { RoomEnvironment } from './vendor/three/addons/environments/RoomEnvironment.js';

const C = window.NSKO_CONFIG;
const PARTS = window.NSKO_PARTS;
const q = new URLSearchParams(location.search);
const RECORD = q.get('record') === '1';
const $ = (id) => document.getElementById(id);

document.querySelectorAll('[data-name]').forEach((e) => { e.textContent = C.NAME; });
document.title = `${C.NAME} · NSKO Solutions`;
$('site').textContent = C.SITE;
if (RECORD) {
  document.body.classList.add('record');
  if (innerHeight > innerWidth) document.body.classList.add('tall');
  // ?band=1: the tall film take laid out inside the phone's safe band only (1080x1280, placed at y 220 of a
  // 1080x1920 frame by the film kit), so nothing important sits under Instagram's top bar or caption
  if (q.get('band') === '1') document.body.classList.add('band');
}

// ---------------------------------------------------------------- 3D stage
const canvas = $('view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: RECORD });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;   // r188: PCFSoftShadowMap was removed (it fell back to this anyway)
renderer.localClippingEnabled = true;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0b0b0d);
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.55;

const camera = new THREE.PerspectiveCamera(28, 1, 1, 5000);
const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;
controls.enablePan = false;
controls.maxPolarAngle = Math.PI * 0.49;
controls.autoRotate = !RECORD;
controls.autoRotateSpeed = 0.7;
controls.enabled = !RECORD;

const key = new THREE.DirectionalLight(0xffffff, 2.2);
key.castShadow = true;
key.shadow.mapSize.set(2048, 2048);
key.shadow.bias = -0.0004;
key.shadow.normalBias = 0.6;
scene.add(key, key.target);
const rim = new THREE.DirectionalLight(0xdfe6ff, 1.1);
scene.add(rim);

// floor: a dark disc that takes the shadow, and a fine 10 mm grid that fades out
const floor = new THREE.Mesh(new THREE.CircleGeometry(1, 96), new THREE.MeshStandardMaterial({ color: 0x121316, roughness: 0.95 }));
floor.rotation.x = -Math.PI / 2;
floor.receiveShadow = true;
floor.position.y = -0.15;   // just under the part, so the part's underside never fights the floor
scene.add(floor);
let grid = null;

const partMat = new THREE.MeshPhysicalMaterial({
  color: 0xe9eaec, roughness: 0.44, metalness: 0.0, clearcoat: 0.18, clearcoatRoughness: 0.55,
});
const edgeMat = new THREE.LineBasicMaterial({ color: 0x5b626c, transparent: true, opacity: 0.55 });
const cut = new THREE.Plane(new THREE.Vector3(0, -1, 0), 1e6);
partMat.clippingPlanes = [cut];
edgeMat.clippingPlanes = [cut];
// the layer being printed: a thin purple outline at the cut height (the one purple thing while it builds)
const layerMat = new THREE.LineBasicMaterial({ color: 0x7b3ff0 });
let layer = null;

// a solid cut face while it builds: the inside of the clipped part is drawn flat in a pale cut colour (the
// standard 'back faces as the cap' trick), so the half-built part reads as solid material, never as a hollow shell
const capMat = new THREE.MeshBasicMaterial({ color: 0xc9ccd1, side: THREE.BackSide, clippingPlanes: [cut] });

const group = new THREE.Group();
scene.add(group);
const loader = new STLLoader();
const cache = new Map();
let current = null;     // { part, size }
let frameH = 1;

function loadGeometry(part) {
  if (cache.has(part.id)) return Promise.resolve(cache.get(part.id));
  return new Promise((res, rej) => loader.load(part.stl, (g) => {
    g.rotateX(-Math.PI / 2);           // CAD is Z-up, the view is Y-up
    g.computeBoundingBox();
    const bb = g.boundingBox; const c = new THREE.Vector3(); bb.getCenter(c);
    g.translate(-c.x, -bb.min.y, -c.z);  // stand it on the floor, centred
    g.computeVertexNormals();
    g.computeBoundingBox(); g.computeBoundingSphere();
    cache.set(part.id, g); res(g);
  }, undefined, rej));
}

async function showPart(part) {
  const g = await loadGeometry(part);
  group.clear();
  const mesh = new THREE.Mesh(g, partMat);
  mesh.castShadow = true; mesh.receiveShadow = true; mesh.renderOrder = 3;
  const edges = new THREE.LineSegments(new THREE.EdgesGeometry(g, 28), edgeMat);
  edges.renderOrder = 4;
  const inside = new THREE.Mesh(g, capMat);
  group.add(inside, mesh, edges);
  const bb = g.boundingBox; const size = new THREE.Vector3(); bb.getSize(size);
  const r = g.boundingSphere.radius;
  frameH = size.y;
  // layer outline = the part's footprint rectangle
  if (layer) scene.remove(layer);
  const hw = size.x / 2 + 2, hd = size.z / 2 + 2;
  const pts = [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]].map(([x, z]) => new THREE.Vector3(x, 0, z));
  layer = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(pts), layerMat);
  layer.visible = false;
  scene.add(layer);
  // floor, grid, lights and camera fitted to the part
  floor.scale.setScalar(r * 6);
  if (grid) scene.remove(grid);
  const span = Math.ceil((r * 5) / 10) * 10 * 2;
  grid = new THREE.GridHelper(span, span / 10, 0x2a2e34, 0x1d2025);
  grid.position.y = -0.1;
  grid.material.transparent = true; grid.material.opacity = 0.55;
  scene.add(grid);
  key.position.set(-r * 2.2, r * 3.2, r * 1.6);
  key.target.position.set(0, size.y * 0.3, 0);
  const s = key.shadow.camera; s.left = s.bottom = -r * 2; s.right = s.top = r * 2; s.near = 1; s.far = r * 10; s.updateProjectionMatrix();
  rim.position.set(r * 2, r * 1.5, -r * 3);
  const dist = r / Math.sin(THREE.MathUtils.degToRad(camera.fov / 2)) * (RECORD ? 0.88 : 1.0);
  scene.fog = new THREE.Fog(0x0b0b0d, dist * 1.1, dist * 2.6);
  controls.target.set(0, size.y * 0.42, 0);
  camera.position.set(dist * 0.72, dist * 0.42, dist * 0.62);
  camera.near = dist / 50; camera.far = dist * 20; camera.updateProjectionMatrix();
  controls.minDistance = dist * 0.45; controls.maxDistance = dist * 2.5;
  current = { part, size, dist };
  $('dims').innerHTML = `<b>${part.size_mm[0]} × ${part.size_mm[1]} × ${part.size_mm[2]} mm</b>`;
  $('code').textContent = part.script;
  return current;
}

function resize() {
  const el = canvas.parentElement; const w = el.clientWidth, h = el.clientHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h; camera.updateProjectionMatrix();
}
new ResizeObserver(resize).observe(canvas.parentElement);

// ---------------------------------------------------------------- the one clever thing, as a timeline
const stepsEl = [...$('steps').children];
const STEP_AT = [0.25, 0.7, 1.15, 2.45, 2.85];    // seconds after "Make it"
const BUILD = [1.15, 2.6];                          // the print-style reveal
const ease = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));

function specsHTML(p) {
  const cm3 = p.volume_mm3 / 1000;
  return [
    ['Size', `${p.size_mm[0]} × ${p.size_mm[1]} × ${p.size_mm[2]} mm`],
    ['Volume', `${cm3.toFixed(1)} cm³`],
    ['PLA if printed solid', `≈ ${Math.round(cm3 * 1.24)} g`],
    ['Check', p.valid && p.solids === 1 ? '1 closed solid' : 'needs a look'],
  ].map(([k, v]) => `<div class="spec"><span>${k}</span><b>${v}</b></div>`).join('');
}

function applyTimeline(tl) {   // tl: seconds since "Make it"; Infinity = finished, -1 = idle
  const idle = tl < 0;
  stepsEl.forEach((li, i) => li.classList.toggle('done', !idle && tl >= STEP_AT[i]));
  const k = idle ? 1 : ease((tl - BUILD[0]) / (BUILD[1] - BUILD[0]));
  const building = !idle && tl > BUILD[0] && k < 1;
  cut.constant = idle || k >= 1 ? 1e6 : -0.5 + k * (frameH + 1);
  group.visible = idle || tl >= BUILD[0];
  if (layer) { layer.visible = building; layer.position.y = Math.max(0.05, cut.constant); }
  const ready = idle || tl >= STEP_AT[4];
  ['specs', 'download', 'dims'].forEach((id) => $(id).classList.toggle('hidden', !ready || (idle && !shownOnce)));
}

let runStart = null;
let shownOnce = false;
async function make(part, { animate = true } = {}) {
  $('examples').querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.id === part.id));
  await showPart(part);
  $('specs').innerHTML = specsHTML(part);
  const dl = $('download');
  dl.onclick = () => {
    const a = document.createElement('a');
    a.href = part.stl; a.download = `${C.NAME.toLowerCase().replace(/\s+/g, '-')}-${part.id}.stl`;
    document.body.appendChild(a); a.click(); a.remove();
  };
  shownOnce = true;
  runStart = animate ? performance.now() / 1000 : null;
  applyTimeline(animate ? 0 : Infinity);
}

// match a description to a saved design (a simple keyword match: the saved example runs are all this demo has)
const KEYS = {
  pipe_bracket: ['pipe', 'bracket', 'clamp', 'tube', 'wall', 'hose'],
  spur_gear: ['gear', 'teeth', 'tooth', 'cog', 'module', 'bore'],
  phone_stand: ['phone', 'stand', 'tablet', 'holder', 'dock'],
  cable_organiser: ['cable', 'wire', 'cord', 'organiser', 'organizer', 'clip'],
};
function match(text) {
  const t = text.toLowerCase();
  let best = null, score = 0;
  for (const p of PARTS) {
    const s = (KEYS[p.id] || []).reduce((n, k) => n + (t.includes(k) ? 1 : 0), 0);
    if (s > score) { best = p; score = s; }
  }
  return best;
}

function onMake() {
  const text = $('prompt').value.trim();
  const part = match(text);
  if (!part) {
    $('msg').textContent = 'This demo has four saved designs: try one of the examples above. Designing from any description needs a business AI key, which is not switched on.';
    return;
  }
  $('msg').textContent = text === part.prompt ? '' : `Closest saved design: “${part.prompt}”`;
  make(part);
}

// ---------------------------------------------------------------- UI wiring
const ex = $('examples');
for (const p of PARTS) {
  const b = document.createElement('button');
  b.textContent = p.title; b.dataset.id = p.id;
  b.onclick = () => { $('prompt').value = p.prompt; $('msg').textContent = ''; make(p); };
  ex.appendChild(b);
}
$('make').onclick = onMake;
$('prompt').addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); onMake(); } });
$('codeBtn').onclick = () => { const c = $('code'); c.hidden = !c.hidden; $('codeBtn').textContent = c.hidden ? 'See the model script' : 'Hide the script'; };
$('creditsBtn').onclick = () => { $('credits').hidden = false; };
$('closeCredits').onclick = () => { $('credits').hidden = true; };
if (q.get('credits') === '1') $('credits').hidden = false;

// ---------------------------------------------------------------- loop
const timer = new THREE.Timer();   // r188: Timer replaces the deprecated Clock
function frame(ts) {
  timer.update(ts);
  const dt = timer.getDelta();
  if (runStart !== null) {
    const tl = performance.now() / 1000 - runStart;
    applyTimeline(tl);
    if (tl > 3.5) runStart = null;
  }
  controls.update(dt);
  renderer.render(scene, camera);
  if (!RECORD) requestAnimationFrame(frame);
}

const start = PARTS.find((p) => p.id === (q.get('part') || C.DEFAULT_PART)) || PARTS[0];
$('prompt').value = start.prompt;

// ---------------------------------------------------------------- film recording: 7 seconds, deterministic
// t 0..0.8 the description types in (fast, so the part is on screen early in the film's 7 s slot); 0.85
// "Make it"; then the steps tick, the part builds layer by layer, the specs and the download button arrive; the
// camera turns slowly the whole time.
const T_TYPE = 0.8, T_MAKE = 0.85, T_GO = 1.0;
window.__recordFrame = (t) => {
  if (!current) return;
  const full = start.prompt;
  const n = Math.round(full.length * Math.min(1, Math.max(0, t / T_TYPE)));
  $('prompt').value = t < T_MAKE ? full.slice(0, n) : full;
  $('make').classList.toggle('pressed', t >= T_MAKE && t < T_GO);
  const tl = t - T_GO;
  applyTimeline(tl < 0 ? -0.0001 : tl);
  if (tl < 0) { group.visible = false; stepsEl.forEach((li) => li.classList.remove('done')); ['specs', 'download', 'dims'].forEach((id) => $(id).classList.add('hidden')); }
  const a = -0.55 + t * 0.11;
  const d = current.dist * (1.06 - 0.06 * ease(t / 7));
  camera.position.set(Math.sin(a) * d * 0.95, d * 0.42, Math.cos(a) * d * 0.95);
  camera.lookAt(controls.target);
  renderer.render(scene, camera);
};

(async () => {
  resize();
  await make(start, { animate: false });
  await document.fonts.ready;
  if (RECORD) {
    shownOnce = true;
    window.__recordFrame(0);
  } else {
    applyTimeline(Infinity);
    requestAnimationFrame(frame);
  }
  window.__ready = true;
})();
