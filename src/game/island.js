// The island lobby: a floating island made of cubes where your finished models wander about.
// Ben: "this is very nice. make it big enough for about 20 models to move around, and be careful with compute
// and over heating do this in a very easily coded way." And earlier: "army men toy style movements of bouncing
// around … sliding for the cars, bouncing around for any animal or dino, bouncing around for any food and
// desserts, sliding while spinning slowly for the planets. user should be able to zoom in and out".
//
// Kept cheap on purpose:
// - the island (and its clouds) is ONE mesh, built once; each model is ONE mesh (its cubes merged, inside
//   faces left out, colors in the vertices), so the whole scene is about 40 draw calls
// - flat light (ambient + one sun), no real-time shadows: a soft round blob under each model
// - at most 30 frames a second, pixel ratio at most 1.5 on phones (2 elsewhere)
// - nothing is drawn while the page is hidden, while another screen covers the island, or when nothing moves;
//   after a while with no touches the models settle down and the island stops drawing until the next touch
// - models move as one rigid piece: one simple movement per group (MOVES / moveOf below), no physics
import * as THREE from 'three';
import { COLORS } from '../colors.js';
import { unkey } from '../models/voxel.js';
import { BLOCKY_LOOK, brighter } from './look.js';
import { modelSize } from '../ui/shelf-size.js';
import { cubesHash } from './thumbs.js';

// ---------- sizes and speeds (tune these) ----------
export const ISLAND = {
  R: 22, // half the island's width in island units (44 x 44 of grass, Ben: "make the island bigger too")
  BLOCK: 2, // the island's cubes are 2 units, chunky
  FPS: 30, // the most frames a second it draws
  SLEEP_AFTER: 60000, // ms without a touch before the models settle down and the island stops drawing
  // a model stands this many units across: bigger models a bit bigger, with a cap (like the shelf)
  MODEL_MIN: 2.6, MODEL_MAX: 4.8, MODEL_K: 1.2, // across = K * sqrt(size in cubes), between MIN and MAX
  ZOOM_MIN: 0.55, ZOOM_MAX: 3, // (zoomed right out, the whole sky zone fits)
};

// One movement per group, coded once (step() below). Ben: "use the animation for the cars on the shapes series
// too. but have it float a little bit like it is currently doing. i just want it to move around and spin like the
// cars sometimes. use this animation on the desserts too. floating sliding occasionally turning."
//   bounce: little jumps toward a spot, facing where it goes, then a pause (animals, dinos)
//   slide: drives in smooth curves, speeding up and slowing down, now and then stopping (cars)
//   float: slides like a car, hovering a little off the ground with a gentle bob (shapes, desserts, planets)
//   fly: wanders in the air at varying heights, in loops and gentle circles, banking into turns (pterodactyls)
//   orbit: circles the island's middle at the distance it was left, floating and spinning (planets)
//   stay: stands still (buildings)
// Ben: "ok then add fly to pterodactyl and orbit to the planets". A model can override its group (MODEL_MOVE).
// plus an optional spin (turns slowly round as it goes: planets) and per-group tweaks of the numbers.
export const MOVES = {
  bounce: { hopLen: 1.1, hopTime: 0.42, height: 0.9, pause: [0.6, 2.4], range: [3, 7] },
  slide: { speed: 3.4, accel: 3, turn: 2.4, pause: [1, 3.5], range: [6, 12] },
  float: { speed: 1.5, accel: 1.4, turn: 1.6, pause: [1.5, 4], range: [4, 9], hover: 0.5, bob: 0.3 },
  // Ben: "flight can be faster. like its flying. right now it looks like its magically floating." speed: cruise;
  // turn: most it turns (radians a second); bank: most it leans into a turn; climb/dive: most up and down speed
  // Ben: "the flight animation is a bit glitchy. lets keep the flight animation above the island." It flies over the
  // grass only (out to edge past it), between low and high. turnRate: how fast its turning can change (smooth)
  fly: { speed: 6, turn: 0.8, turnRate: 1.6, low: 1.5, high: 6, climb: 2.2, dive: 3.5, bank: 0.7, edge: 1, every: [2.5, 6],
    // Ben: "its shaking side to side when it should more be bouncy. like goes up as it bounces and glides a bit, bounces
    // up glides a bit." A flap: a quick hop up (rise, over flapS seconds, nose up, a little stretch); then a glide that
    // eases back down (glideS seconds, nose a touch down); again. Climbing it flaps sooner, diving it glides longer.
    rise: [0.45, 0.75], flapS: 0.18, glideS: [0.6, 1.0], climbGlide: 0.6, diveGlide: 1.6 },
  // Ben: "I need a glide option too instead of fly for things like planes." Fly's path and bounds, but calm: no
  // flapping or swoops, a little faster, long gentle banked turns, slow climbs and descents.
  glide: { speed: 7.5, turn: 0.6, turnRate: 1.1, look: 1.9, low: 1.5, high: 6, climb: 1.3, dive: 1.8, bank: 0.6, edge: 1, every: [4, 9], calm: true },
  // Ben: "the planet is not orbiting right now. it just stays still. if its a speed thing i want it to orbit faster."
  // lap: seconds for one time round, lap[0] + lap[1] per unit of radius, kept between lap[2] and lap[3] (so nearer
  // ones go round sooner, and even the outermost one visibly moves); still: within this of the middle it only spins
  orbit: { lap: [8, 0.75, 10, 40], still: 0.5, hover: 1.4, bob: 0.4 },
  stay: {},
};
const PLANET = { move: 'orbit', spin: 0.35 };
const GROUP_MOVE = { critter: 'bounce', farm: 'bounce', dinos: 'bounce', littledinos: 'bounce', sweet: 'bounce', /* Ben: "i want desserts to bounce. i think that's more fun for desserts." */ cars: 'slide', space: PLANET, shapes: 'float' };
const MODEL_MOVE = { windmill: 'stay', barn: 'stay', pterodactyl: 'fly', littlepterodactyl: 'fly' };
// groups made in the Studio: going by their name (anything else floats)
const NAME_MOVE = [[/dino|animal|critter|pet|farm|zoo|wild|bird|bug|sea|ocean|fish/i, 'bounce'], [/car|vehicle|truck|race/i, 'slide'], [/space|planet|star/i, PLANET]];
// the movement of a model: its numbers, with .move = 'bounce' | 'slide' | 'float' | 'stay' and .spin (0 = none)
export function moveOf(m, seriesName = '', look = {}) {
  const pick = MODEL_MOVE[m.id] || GROUP_MOVE[m.series] || NAME_MOVE.find(([re]) => re.test(seriesName))?.[1] || 'float';
  const o = typeof pick === 'string' ? { move: pick } : pick;
  const out = { ...MOVES[o.move], spin: 0, ...o };
  // Ben: "when tapping on a model ... i want options to scale and change the animation." A copy's own choice (saved
  // with its spot: mv, sp) wins over its group's. Spin only where it fits (floating, orbiting, standing still).
  if (look.mv && MOVES[look.mv]) Object.assign(out, MOVES[look.mv], { move: look.mv });
  if (look.sp !== undefined) out.spin = look.sp ? 0.35 : 0;
  if (!SPIN_OK.has(out.move)) out.spin = 0;
  return out;
}
export const SPIN_OK = new Set(['float', 'orbit', 'stay']);
export const PICK_MOVES = ['slide', 'bounce', 'float', 'fly', 'glide', 'orbit'];
// Ben: "i want to adjust speed too." A copy's speed: everything it does goes this much faster (or slower)
export const SPEEDS = [0.5, 1, 1.75, 2.5];
const flying = (mv) => mv === 'fly' || mv === 'glide';
export const SIZES = [0.5, 1, 2, 4];
const SIZE_S = 0.25; // how long a size change takes
const FOOT_MAX = 16; // the most a model may stand across at any size (so a 4x Sun can't swallow the island)

// ---------- cube geometry: one mesh from many cubes ----------
const FACES = [
  [[1, 0, 0], [[1, -1, -1], [1, 1, -1], [1, 1, 1], [1, -1, 1]]],
  [[-1, 0, 0], [[-1, -1, 1], [-1, 1, 1], [-1, 1, -1], [-1, -1, -1]]],
  [[0, 1, 0], [[-1, 1, -1], [-1, 1, 1], [1, 1, 1], [1, 1, -1]]],
  [[0, -1, 0], [[-1, -1, 1], [-1, -1, -1], [1, -1, -1], [1, -1, 1]]],
  [[0, 0, 1], [[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]]],
  [[0, 0, -1], [[1, -1, -1], [-1, -1, -1], [-1, 1, -1], [1, 1, -1]]],
];
// blocks: [[x, y, z, THREE.Color], ...] on a grid of `size`; faces between two blocks are left out
function blocksGeometry(blocks, size = 1) {
  const solid = new Set(blocks.map(([x, y, z]) => `${x},${y},${z}`));
  const pos = [], nor = [], col = [], idx = [];
  for (const [x, y, z, c] of blocks) {
    for (const [n, corners] of FACES) {
      if (solid.has(`${x + n[0]},${y + n[1]},${z + n[2]}`)) continue;
      const base = pos.length / 3;
      for (const k of corners) {
        pos.push((x + k[0] * 0.5) * size, (y + k[1] * 0.5) * size, (z + k[2] * 0.5) * size);
        nor.push(...n);
        col.push(c.r, c.g, c.b);
      }
      idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  return g;
}

// A seeded random, so the island looks the same every time.
function rng(seed) {
  return () => ((seed = Math.imul(seed ^ (seed >>> 15), 2246822507) + 0x9e3779b9 >>> 0) / 4294967296);
}

// The island: grass top with a faint checker of cubes, layered soil sides stepping in, a few cubes hanging
// below, and a few soft clouds around it. Built once.
function islandGeometry() {
  const n = ISLAND.R / ISLAND.BLOCK; // blocks from the middle to the edge
  const r = rng(7);
  const grassA = new THREE.Color(0x9fd36a), grassB = new THREE.Color(0x97cc63);
  const soils = [0xc8955f, 0xb5814f, 0x9c6c42, 0x86593a].map((c) => new THREE.Color(c));
  const blocks = [];
  const LAYERS = Math.round((4 * ISLAND.R) / 16); // soil layers: deeper on a bigger island, in proportion
  // inside the rounded square of half-width w (in blocks)
  const inside = (i, j, w) => {
    const ai = Math.abs(i), aj = Math.abs(j), c = w - 1.6;
    return ai <= w && aj <= w && (ai <= c || aj <= c || (ai - c) ** 2 + (aj - c) ** 2 <= 1.6 ** 2 + 0.3);
  };
  for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) {
    if (!inside(i, j, n - 0.5)) continue;
    blocks.push([i, -0.5, j, (i + j) & 1 ? grassA : grassB]); // top layer: its top face is at y = 0
    for (let d = 1; d <= LAYERS; d++) {
      // each layer down steps in a little, unevenly
      const w = n - 0.5 - (d - 1) * 0.55 - r() * 0.7; // each layer down steps in a little: a chunky cliff
      if (inside(i, j, w)) blocks.push([i, -0.5 - d, j, soils[Math.min(Math.floor(((d - 1) * 4) / LAYERS), 3)]]);
    }
  }
  // a few cubes hanging under the island
  for (let k = 0; k < Math.round(n); k++) { // a few cubes hanging below, as many as the island is wide
    // near the bottom layer's edge, so they peek out from under the island
    const edge = n - 1 - LAYERS * 0.55, side = Math.floor(r() * 4), along = Math.round((r() - 0.5) * 2 * (edge - 1));
    const i = side < 2 ? (side ? edge : -edge) : along, j = side < 2 ? along : (side === 2 ? edge : -edge);
    const len = 1 + Math.floor(r() * 3);
    for (let d = 0; d < len; d++) blocks.push([i, -1.5 - LAYERS - d, j, soils[3]]);
  }
  const g = blocksGeometry(blocks, ISLAND.BLOCK);
  // soft clouds (flat clusters of white cubes) floating around and below the island
  const white = new THREE.Color(0xffffff), shade = new THREE.Color(0xeef6fb);
  const cloud = [];
  const puffs = [[-24, -9, 10], [22, -14, -6], [-14, -18, -22], [26, -4, 20], [-30, 2, -14]];
  for (const [px, cy, pz] of puffs) {
    const cx = Math.round((px * ISLAND.R) / 16), cz = Math.round((pz * ISLAND.R) / 16); // around the island, whatever its size
    const len = 3 + Math.floor(r() * 3);
    for (let a = 0; a < len; a++) for (let b = 0; b < 2; b++) {
      cloud.push([cx + a, cy, cz + b, white]);
      if (a > 0 && a < len - 1 && r() > 0.35) cloud.push([cx + a, cy + 1, cz + b, shade]);
    }
  }
  return { island: g, clouds: blocksGeometry(cloud, 1.4) };
}

// A model's mesh geometry: its cubes merged, standing on y = 0, centred. Shared by copies of a model.
const geoCache = new Map();
function modelGeometry(m) {
  const key = cubesHash(m.cubes);
  if (geoCache.has(key)) return geoCache.get(key);
  const pts = [...m.cubes].map(([k, c]) => [...unkey(k), c]);
  const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
  for (const p of pts) for (let i = 0; i < 3; i++) { mn[i] = Math.min(mn[i], p[i]); mx[i] = Math.max(mx[i], p[i]); }
  const colors = {};
  const blocks = pts.map(([x, y, z, c]) => [x, y, z, (colors[c] = colors[c] || brighter(COLORS[c]?.hex ?? 0xcccccc))]);
  const g = blocksGeometry(blocks, 1);
  g.translate(-(mn[0] + mx[0]) / 2, -(mn[1] - 0.5), -(mn[2] + mx[2]) / 2);
  g.computeBoundingSphere();
  const out = { g, w: mx[0] - mn[0] + 1, d: mx[2] - mn[2] + 1, hgt: mx[1] - mn[1] + 1 };
  geoCache.set(key, out);
  return out;
}

// ---------- the island view (one for the whole game) ----------
let renderer, scene, camera, islandMesh, mat, blobTex, blobGeo, blobMat;
const actors = new Map(); // figure -> actor
// Ben: "the island looks a little warped in some angles." A true isometric look: orthographic camera, the pitch
// fixed (about 35 degrees down), and a drag only turns the island around; when you let go it eases round to the
// nearest diamond view (45 degrees plus quarter turns), so at rest parallel edges always read as the classic iso.
const PITCH = 0.615; // atan(1 / sqrt(2)): the classic isometric angle, 35.3 degrees
const cam = { yaw: Math.PI / 4, pitch: PITCH, tx: 0, tz: 0, zoom: 1 };
let yawTo = null; // the diamond view the island is easing round to
const snapYaw = (y) => Math.PI / 4 + Math.round((y - Math.PI / 4) / (Math.PI / 2)) * (Math.PI / 2);
let running = false, raf = 0, lastFrame = 0, lastT = 0, lastInput = performance.now(), needDraw = true;
let hooks = {}; // { onTap(fig), onCarry(fig|null), onMoved(fig, x, z, a) }
let carry = null; // { fig, by: 'hold' | 'button' }
// Ben: "i kind of wanted the orbit to go beyond the confines of the island. flying too... higher and outside the
// borders", "flying yes it can go under", orbits "in all axis". Planets and flyers live in an invisible sky zone
// around the island (ground models stay on the grass): out to R from the middle, from below to above (island units,
// 0 = the grass). DEPTH: how far the island's soil and hanging cubes reach down.
const DEPTH = Math.round((4 * ISLAND.R) / 16) + 4.5;
export const SKY = { R: ISLAND.R * 2, below: DEPTH * 2, above: ISLAND.R * 2 };
const overIsland = (x, z) => Math.max(Math.abs(x), Math.abs(z)) < ISLAND.R + 0.5;
let orbitSpoke = null; // a faint line from the middle to the handle (which way the ring leans)
let orbitLine = null, orbitHandle = null; // the faint ring shown while placing a planet, and its tilt handle
let ringFor = null; // { a, until, drag } the planet whose ring is showing
let badMat = null, ringFlash = 0; // a planet tinted red while it can't go where it's held; the ring flashing red until then
// Ben: "don't make it possible for me to place planets in possible collision trajectories. like sometimes in games when
// you want to place an item, it turns red if its not possible right? i want something like that for the planets".
// All rings share the island's middle, so two of them always pass through a common direction (any two planes through
// one point share a line): the closest the two paths ever get is just the difference of their radii, whatever their
// tilts. So a ring is clear when its radius is far enough from every other planet's: both planets' sizes plus GAP.
// (A tilted ring may go through the island, as long as ringOk: the planet is out most of the time.) Earlier, Ben: "for planets make sure theyre not dropped in the same place."
const ORBIT_GAP = 0.6;
const ringR = (R) => (R < MOVES.orbit.still ? 0 : R);
function ringClear(a, R, among = actors.values()) {
  for (const b of among) {
    if (b === a || b.move.move !== 'orbit' || !Number.isFinite(b.R)) continue;
    if (Math.abs(ringR(R) - ringR(b.R)) < a.r + b.r + ORBIT_GAP) return false;
  }
  return true;
}
// the clear radius nearest R (for a planet arriving from the cabinet); R itself if nothing is clear
function clearRadius(a, R, among) {
  for (let d = 0; d <= SKY.R; d += 0.25) for (const s of [1, -1]) { const r = R + s * d; if (r >= 0 && r <= SKY.R && ringClear(a, r, among)) return r; }
  return R;
}

// Ben: "i also want a way for the camera to lock in on a model on the island and follow it around. make it
// intuitive and not some menu i have to open and close." Tap a model: it's selected (a soft ring under it) and
// the camera glides to it and follows it. Pinch zooms in on it; turning the island turns around it. Tap empty
// ground or pan away (two fingers) to let go; tap another model to switch; double-tap a model to zoom in close.
let follow = null; // the selected figure the camera follows
let zoomTo = null; // a zoom the camera is gliding to (double-tap)
let homing = false; // easing back to the default view (the Center button)
let ring = null;
const FOLLOW_EASE = 4; // how quickly the camera catches up with the model (higher = snappier)
const FOLLOW_EASE_AIR = 7; // (a flyer is quick: the camera keeps up more tightly)
const CLOSE_ZOOM = 2.4; // double-tap zooms to this
const stats = { frames: 0, ms: 0, worst: 0 };

function setup() {
  if (renderer) return;
  const phone = matchMedia('(pointer: coarse)').matches;
  const dpr = Math.min(devicePixelRatio || 1, phone ? 1.5 : 2);
  renderer = new THREE.WebGLRenderer({ antialias: dpr < 2, alpha: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(dpr);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setClearColor(0x000000, 0);
  renderer.domElement.className = 'island-canvas';
  scene = new THREE.Scene();
  scene.add(new THREE.AmbientLight(0xffffff, BLOCKY_LOOK.ambient * Math.PI));
  const sun = new THREE.DirectionalLight(0xffffff, BLOCKY_LOOK.sun * Math.PI);
  sun.position.set(...BLOCKY_LOOK.sunFrom);
  scene.add(sun);
  mat = new THREE.MeshLambertMaterial({ vertexColors: true, toneMapped: false });
  badMat = new THREE.MeshLambertMaterial({ vertexColors: true, toneMapped: false, color: 0xff6b6b, emissive: 0x661010 });
  const { island, clouds } = islandGeometry();
  islandMesh = new THREE.Mesh(island, mat);
  scene.add(islandMesh, new THREE.Mesh(clouds, new THREE.MeshLambertMaterial({ vertexColors: true, toneMapped: false, emissive: 0xffffff, emissiveIntensity: 0.25 })));
  scene.matrixAutoUpdate = true;
  islandMesh.matrixAutoUpdate = false;
  // the soft round shadow under each model
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(30,60,20,0.55)');
  grad.addColorStop(0.6, 'rgba(30,60,20,0.25)');
  grad.addColorStop(1, 'rgba(30,60,20,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  blobTex = new THREE.CanvasTexture(c);
  blobGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  blobMat = new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false });
  // the soft ring under the selected model
  const circle = [];
  for (let i = 0; i < 128; i++) circle.push(new THREE.Vector3(Math.cos((i / 128) * Math.PI * 2), 0, Math.sin((i / 128) * Math.PI * 2)));
  orbitLine = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(circle), new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55, depthWrite: false }));
  orbitHandle = new THREE.Mesh(new THREE.SphereGeometry(0.75, 16, 10), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.95 }));
  orbitSpoke = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(1, 0, 0)]), new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.35, depthWrite: false }));
  orbitLine.visible = orbitHandle.visible = orbitSpoke.visible = false;
  scene.add(orbitLine, orbitHandle, orbitSpoke);
  ring = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.5, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, depthWrite: false }));
  ring.position.y = 0.05;
  ring.visible = false;
  camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 400);
  bindInput(renderer.domElement);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { saveAll(); stopLoop(); } else wake();
  });
  addEventListener('pointerdown', () => wake(), true);
  addEventListener('pagehide', saveAll);
}

// ---------- figures on the island ----------
const rand = (a, b) => a + Math.random() * (b - a);
const LIMIT = () => ISLAND.R - 1.2; // how far from the middle a model's middle may go (before its own size)

// keep a point on the grass (the rounded square), allowing for the model's own radius r
function clampIn(p, r) {
  const L = LIMIT() - r;
  p.x = Math.max(-L, Math.min(L, p.x));
  p.z = Math.max(-L, Math.min(L, p.z));
  const c = L - 2.4; // the rounded corners
  const ex = Math.abs(p.x) - c, ez = Math.abs(p.z) - c;
  if (ex > 0 && ez > 0) {
    const d = Math.hypot(ex, ez);
    if (d > 2.4) { p.x = Math.sign(p.x) * (c + (ex * 2.4) / d); p.z = Math.sign(p.z) * (c + (ez * 2.4) / d); }
  }
  return p;
}
function freeSpot(r) {
  let best = null, bestGap = -Infinity;
  for (let t = 0; t < 40; t++) {
    const p = clampIn({ x: rand(-ISLAND.R, ISLAND.R), z: rand(-ISLAND.R, ISLAND.R) }, r);
    let gap = Infinity;
    for (const a of actors.values()) gap = Math.min(gap, Math.hypot(a.x - p.x, a.z - p.z) - a.r - r);
    if (gap > 1) return p;
    if (gap > bestGap) { bestGap = gap; best = p; }
  }
  return best;
}

// list: [{ fig, m, seriesName, spot: { x, z, a } or {} }]
// planets saved before the check could share a ring: once, on load, each one that clashes with one before it moves
// to the nearest clear ring (and that is saved)
function tidyOrbits() {
  const done = [];
  let moved = false;
  for (const a of actors.values()) {
    if (a.move.move !== 'orbit') continue;
    if (!ringClear(a, a.R, done)) { a.R = clearRadius(a, a.R, done); report(a); moved = true; }
    if (!ringOk(a, a.R, a.oAxis, a.oTilt)) { a.oTilt = nearestOkTilt(a); report(a); moved = true; } // (mostly buried: tipped back out)
    done.push(a);
  }
  if (moved && hooks.onSave) hooks.onSave();
}
export function setFigures(list) {
  setup();
  const want = new Set(list.map((f) => f.fig));
  const count = new Map(list.map((f) => [f.fig, (f.cubes || f.m.cubes).size]));
  for (const [fig, a] of actors) if (!want.has(fig) || a.n !== count.get(fig)) { scene.remove(a.mesh, a.blob); actors.delete(fig); }
  if (follow && !actors.has(follow)) select(null);
  if (!ring.parent) scene.add(ring);
  let added = false;
  for (const f of list) {
    if (actors.has(f.fig)) continue;
    const cubes = f.cubes || f.m.cubes; // a copy being built: only the cubes placed so far, one rigid piece
    const geo = modelGeometry({ ...f.m, cubes });
    const size = modelSize(cubes);
    const across = Math.min(ISLAND.MODEL_MAX, Math.max(ISLAND.MODEL_MIN, ISLAND.MODEL_K * Math.sqrt(size)));
    const s = across / size;
    const mesh = new THREE.Mesh(geo.g, mat);
    mesh.userData.fig = f.fig;
    const look = f.spot || {};
    const mv = moveOf(f.m, f.seriesName, look);
    const footBase = Math.max(geo.w, geo.d) * s, rBase = Math.min(3, footBase / 2);
    let mult = SIZES.includes(look.sc) ? look.sc : 1;
    while (mult > 0.5 && footBase * mult > FOOT_MAX) mult /= 2; // (too big to fit: the biggest that does)
    mesh.scale.setScalar(s * mult);
    const air = flying(mv.move) || mv.move === 'orbit'; // off the ground: no ground steering, a shadow that fades
    const blob = new THREE.Mesh(blobGeo, air ? blobMat.clone() : blobMat);
    const foot = footBase * mult;
    blob.scale.set(foot * 1.15, 1, foot * 1.15);
    blob.position.y = 0.03;
    const r = rBase * mult; // its footprint: half its larger side (capped), times its size
    const has = f.spot && Number.isFinite(f.spot.x);
    const p = has ? (mv.move === 'orbit' ? inSky({ x: f.spot.x, z: f.spot.z }) : clampIn({ x: f.spot.x, z: f.spot.z }, r)) : freeSpot(r);
    const a = { fig: f.fig, n: cubes.size, mesh, blob, s: s * mult, s0: s, sTo: s * mult, mult, rBase, footBase, r, foot, m: f.m, seriesName: f.seriesName, look: { sc: look.sc, mv: look.mv, sp: look.sp, spd: look.spd }, spd: SPEEDS.includes(look.spd) ? look.spd : 1, x: p.x, z: p.z, a: has ? f.spot.a || 0 : rand(0, Math.PI * 2), y: 0,
      move: mv, air, phase: 'pause', t: rand(0, 2), squash: 0, tilt: 0, spin: 0, v: 0, bobT: rand(0, 6) };
    if (mv.move === 'orbit') {
      // its ring: radius and angle in the ring's own plane, then tilted by oTilt about a level axis at oAxis
      a.R = Math.hypot(p.x, p.z);
      a.ang = Math.atan2(p.z, p.x);
      if (!has) a.R = clearRadius(a, a.R);
      a.oAxis = has && Number.isFinite(f.spot.ax) ? f.spot.ax : rand(0, Math.PI * 2);
      a.oTilt = has && Number.isFinite(f.spot.t) ? f.spot.t : autoTilt(a);
      if (!(has && Number.isFinite(f.spot.t))) report(a); // (an older save: give it its tilt for good)
    } else if (!has) report(a);
    actors.set(f.fig, a);
    scene.add(mesh, blob);
    place(a);
    added = true;
  }
  if (added) tidyOrbits();
  needDraw = true;
}

function place(a) {
  const sq = 1 - a.squash;
  a.mesh.position.set(a.x, a.y, a.z);
  a.mesh.rotation.set(a.tilt, a.a + a.spin, a.roll || 0, 'YXZ');
  a.mesh.scale.set(a.s * (1 + a.squash * 0.5), a.s * sq, a.s * (1 + a.squash * 0.5));
  a.blob.position.x = a.x;
  a.blob.position.z = a.z;
  const lift = a.air ? Math.max(0.35, 1 - a.y / 9) : Math.max(0, 1 - a.y / 4); // up high: smaller and fainter
  a.blob.scale.set(a.foot * 1.15 * lift, 1, a.foot * 1.15 * lift);
  if (a.air) {
    a.blob.visible = a.y > 0 && overIsland(a.x, a.z); // a shadow on the grass only, never out in the sky
    a.blob.material.opacity = Math.max(0.25, 1 - a.y / 8);
  }
}

// Ben: "if they run into each other they dont move away they just keep moving forward into each other and get
// stuck." Simple steering: look a step ahead, and turn away when that would bump into another model; and a
// model that has made no headway for a while picks a clear direction.
// the model a move to (x, z) would bump into (only when it brings them closer, so moving apart is always fine)
function bumps(a, x, z) {
  if (a.air) return null;
  for (const b of actors.values()) {
    if (b === a || b.air) continue;
    const min = a.r + b.r, now = Math.hypot(b.x - a.x, b.z - a.z), then = Math.hypot(b.x - x, b.z - z);
    if (then < min && then < now) return b;
  }
  return null;
}
// how much room there is around (x, z) for a, from the nearest other model
function room(a, x, z) {
  let gap = Infinity;
  for (const b of actors.values()) if (b !== a && !b.air) gap = Math.min(gap, Math.hypot(b.x - x, b.z - z) - a.r - b.r);
  return gap;
}
// pick a new spot to head for, inside the island; away from 'from' (a model in the way) when given, and in the
// clearest of a few directions
function newTarget(a, M, from) {
  const d = rand(M.range[0], M.range[1]);
  const away = from && Math.atan2(a.z - from.z, a.x - from.x);
  let best = null, score = -Infinity;
  for (let k = 0; k < 6; k++) {
    const ang = from ? away + rand(-1.2, 1.2) : rand(0, Math.PI * 2);
    const p = clampIn({ x: a.x + Math.cos(ang) * d, z: a.z + Math.sin(ang) * d }, a.r);
    const step = Math.min(d, a.r + 1.5), ux = (p.x - a.x) / (Math.hypot(p.x - a.x, p.z - a.z) || 1), uz = (p.z - a.z) / (Math.hypot(p.x - a.x, p.z - a.z) || 1);
    const s = Math.min(room(a, a.x + ux * step, a.z + uz * step), 3) + Math.min(room(a, p.x, p.z), 3) * 0.5 + Math.hypot(p.x - a.x, p.z - a.z) * 0.2;
    if (s > score) { score = s; best = p; }
    if (!from && s > 4) break;
  }
  a.gx = best.x;
  a.gz = best.z;
  a.best = Math.hypot(a.gx - a.x, a.gz - a.z);
  a.stuck = 0;
}
// no headway toward its target for 1.5 s: off in a clear direction
function checkStuck(a, M, dt) {
  const d = Math.hypot(a.gx - a.x, a.gz - a.z);
  if (!(d < (a.best ?? Infinity) - 0.25)) a.stuck = (a.stuck || 0) + dt;
  else { a.best = d; a.stuck = 0; }
  if (a.stuck > 1.5) { newTarget(a, M); return true; }
  return false;
}
const turnTo = (from, to, k) => from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * Math.min(1, k);

// One step of a model's movement (dt in seconds). Returns true while it is visibly moving.
function step(a, dt, sleepy) {
  const M = a.move;
  if (a.settle) return settleStep(a, dt);
  if (M.move === 'stay') {
    if (M.spin && !sleepy) { a.spin += M.spin * dt; return true; }
    return false;
  }
  if (flying(M.move)) return fly(a, M, dt, sleepy);
  if (M.move === 'orbit') return orbit(a, M, dt, sleepy);
  // float: hovering with a gentle bob (and a spin), settling down when the island is going to sleep
  let floating = false;
  if (M.move === 'float') {
    const calm = sleepy ? Math.max(0, (a.calm ?? 1) - dt) : Math.min(1, (a.calm ?? 1) + dt);
    a.calm = calm;
    a.bobT += dt;
    a.y = M.hover + (Math.sin(a.bobT * 1.6) * 0.5 + 0.5) * M.bob * calm;
    if (M.spin) a.spin += M.spin * dt * calm;
    floating = calm > 0;
  }
  if (a.phase === 'pause') {
    if (a.squash > 0) { a.squash = Math.max(0, a.squash - dt * 2.5); a.tilt *= 0.8; return true; }
    if (sleepy) return floating;
    if ((a.t -= dt) > 0) return floating;
    a.phase = 'go';
    newTarget(a, M);
    a.hopK = 1; // start a new hop straight away
    a.v = 0;
  }
  if (M.move === 'slide' || M.move === 'float') {
    // about to bump into another model, or getting nowhere: turn away / pick a clear way
    const look = Math.max(a.v, 1) * 0.35;
    const b = bumps(a, a.x + Math.sin(a.a) * look, a.z + Math.cos(a.a) * look);
    if (b && !sleepy) { newTarget(a, M, b); a.v *= 0.5; }
    else if (!sleepy) checkStuck(a, M, dt);
    const dx = a.gx - a.x, dz = a.gz - a.z, d = Math.hypot(dx, dz);
    const want = Math.atan2(dx, dz);
    a.a = turnTo(a.a, want, M.turn * dt);
    const ahead = Math.cos(Math.atan2(Math.sin(want - a.a), Math.cos(want - a.a)));
    const top = sleepy ? 0 : Math.min(M.speed, d * 1.2) * Math.max(0.2, ahead); // slows down to turn, to stop, and to settle
    a.v += Math.sign(top - a.v) * Math.min(Math.abs(top - a.v), M.accel * dt);
    const nx = a.x + Math.sin(a.a) * a.v * dt, nz = a.z + Math.cos(a.a) * a.v * dt;
    if (bumps(a, nx, nz)) a.v = 0; // never drive into another model; it turns away next frame
    else { a.x = nx; a.z = nz; }
    if (d < 0.35 || (sleepy && a.v < 0.3)) { a.phase = 'pause'; a.t = rand(M.pause[0], M.pause[1]); a.v = 0; }
    return true;
  }
  // hop / wobble: hops of hopLen toward the target
  a.hopK = (a.hopK ?? 1) + dt / M.hopTime;
  if (a.hopK >= 1) {
    // landed: squash a little (wobble), then the next hop or a pause
    if (a.hx !== undefined) { a.x = a.hx; a.z = a.hz; a.y = 0; if (M.squash) { a.squash = M.squash; a.tilt = rand(-0.12, 0.12); } }
    let dx = a.gx - a.x, dz = a.gz - a.z, d = Math.hypot(dx, dz);
    if (d < 0.2 || sleepy) { a.phase = 'pause'; a.t = rand(M.pause[0], M.pause[1]); a.hx = undefined; return true; }
    // the next hop would land on another model, or it is getting nowhere: turn away / pick a clear way
    let len = Math.min(M.hopLen, d);
    const b = bumps(a, a.x + (dx / d) * len, a.z + (dz / d) * len);
    if (b || checkStuck(a, M, M.hopTime)) {
      newTarget(a, M, b);
      dx = a.gx - a.x; dz = a.gz - a.z; d = Math.hypot(dx, dz) || 1e-3;
      len = Math.min(M.hopLen, d);
      if (bumps(a, a.x + (dx / d) * len, a.z + (dz / d) * len)) { a.phase = 'pause'; a.t = rand(0.3, 0.8); a.hx = undefined; return true; } // boxed in: wait a beat
    }
    a.fx = a.x; a.fz = a.z;
    a.hx = a.x + (dx / d) * len; a.hz = a.z + (dz / d) * len;
    a.face = Math.atan2(dx, dz);
    a.hopK = 0;
  }
  const k = a.hopK;
  a.x = a.fx + (a.hx - a.fx) * k;
  a.z = a.fz + (a.hz - a.fz) * k;
  a.y = M.height * 4 * k * (1 - k);
  a.a = turnTo(a.a, a.face, dt * 10);
  if (a.squash > 0) { a.squash = Math.max(0, a.squash - dt * 3); a.tilt *= 0.85; }
  return true;
}

// fly: forward at a steady speed, the rate of turning and the height drifting to new values every few seconds
// (loops and gentle circles), banking into turns; heads back in when near the edge. Lands when the island sleeps.
// toward v from x, by at most step (for smooth changes)
const toward = (x, v, step) => x + Math.max(-step, Math.min(step, v - x));
function fly(a, M, dt, sleepy) {
  if (!Number.isFinite(a.x + a.y + a.z + a.a)) Object.assign(a, { x: 0, z: 0, y: M.low, a: 0, v: 0, vy: 0, wantY: M.low }); // (never lost to a bad number)
  // its path's height is base; the flap-and-glide hop rides on top (a.y = base + hop). Moved by anything else
  // (picked up, put down, landed): start again from where it is.
  if (a.base === undefined || Math.abs(a.base + (a.hop || 0) - a.y) > 1e-6) { a.base = a.y; a.hop = 0; a.flapU = undefined; }
  if (sleepy) {
    a.base = undefined; // (it lands from where it is, hop and all)
    a.pathTilt = undefined;
    a.hop = 0;
    a.pitchHop = 0;
    // lands on the grass and settles
    a.roll = toward(a.roll || 0, 0, dt);
    a.tilt = toward(a.tilt || 0, 0, dt);
    a.v = 0;
    a.vy = 0;
    a.turnNow = 0;
    if (a.y <= 0.01) { a.y = 0; return Math.abs(a.roll) + Math.abs(a.tilt) > 0.001; }
    a.y = Math.max(0, a.y - dt * 1.5);
    return true;
  }
  a.v = a.v || M.speed * 0.6; // (taking off: it picks up speed)
  a.vy = a.vy || 0;
  const hop = a.hop;
  a.y = a.base; // (the path below works on the path's height; the hop goes back on at the end)
  if (a.y < M.low && !(a.wantY > M.low)) a.wantY = rand(M.low + 1, M.high); // (just took off)
  if ((a.t -= dt) <= 0) {
    a.t = rand(M.every[0], M.every[1]);
    a.wantTurn = Math.random() < 0.35 ? rand(-1, 1) * M.turn : rand(-0.35, 0.35) * M.turn; // now and then a wide circle
    a.wantY = rand(M.low, M.high);
    if (!M.calm && a.y > M.high - 1.5 && Math.random() < 0.5) { a.wantY = M.low + rand(0, 0.6); a.swoop = true; } // a swoop: dive low, then pull up
  }
  if (a.swoop && a.y < a.wantY + 0.4) { a.swoop = false; a.wantY = rand(M.high - 1.5, M.high); a.t = Math.max(a.t, 2.5); } // bottom of the swoop
  // steering: look a second ahead; if that would leave the grass (plus its edge), turn toward the middle, harder
  // the farther out it would be; and round another flyer near its height
  let turn = a.wantTurn ?? 0;
  const L = ISLAND.R + M.edge, look = a.v * (M.look || 1.3);
  const ax = a.x + Math.sin(a.a) * look, az = a.z + Math.cos(a.a) * look;
  const out = Math.max(Math.abs(ax), Math.abs(az)) - (L - 3);
  if (out > 0) {
    const home = Math.atan2(-a.x, -a.z), off = Math.atan2(Math.sin(home - a.a), Math.cos(home - a.a));
    turn = Math.sign(off || 1) * M.turn * Math.min(1.6, 0.6 + out / 3);
  }
  for (const b of actors.values()) {
    if (b === a || !flying(b.move.move) || Math.abs(b.y - a.y) > 1.2) continue; // (at clearly different heights they pass)
    const dx = b.x - ax, dz = b.z - az;
    if (Math.hypot(dx, dz) < (a.r + b.r) * 1.3) {
      const side = Math.sin(a.a) * dz - Math.cos(a.a) * dx; // which side of it the other one is
      turn = (side > 0 ? -1 : 1) * M.turn;
      if (!a.swoop && !(a.dodge > 0)) { a.wantY = b.y > a.y ? Math.max(M.low, a.y - 1.5) : Math.min(M.high, a.y + 1.5); a.dodge = 2; } // and pass a little above or below (decided once)
    }
  }
  if (a.dodge > 0) a.dodge -= dt;
  // turning changes gradually (no snaps), and the heading follows it
  a.turnNow = toward(a.turnNow || 0, turn, M.turnRate * dt);
  a.a += a.turnNow * dt;
  // up and down: eases toward the height it wants, diving faster than it climbs
  const wantVy = Math.max(-M.dive, Math.min(M.climb, ((a.wantY ?? M.low) - a.y) * 0.9));
  a.vy = toward(a.vy, wantVy, 4 * dt);
  // speed: faster in a dive, a little slower climbing; never stops in the air
  a.v = toward(a.v, M.speed * (1 - Math.max(-0.5, Math.min(0.2, a.vy * 0.12))), 3 * dt);
  a.x += Math.sin(a.a) * a.v * dt;
  a.z += Math.cos(a.a) * a.v * dt;
  a.y += a.vy * dt;
  // a gentle backstop only (steering keeps it well inside): a soft pull back in, never a jump
  const o = Math.max(Math.abs(a.x), Math.abs(a.z)) - L;
  if (o > 0) { const k = Math.min(1, dt * 3); if (Math.abs(a.x) > L) a.x -= Math.sign(a.x) * (Math.abs(a.x) - L) * k; if (Math.abs(a.z) > L) a.z -= Math.sign(a.z) * (Math.abs(a.z) - L) * k; }
  if (a.y < M.low * 0.8 && a.vy < 0) a.vy = toward(a.vy, 0, 8 * dt);
  // flap, glide, flap: the hop goes up quickly (an ease-out) and floats back down (a gentle ease); each flap a little
  // different, so it isn't robotic. All of it is continuous, so there are no jumps from frame to frame.
  if (!M.calm && a.flapU === undefined) { a.flapU = 1; a.phaseF = 'glide'; a.glideS = rand(M.glideS[0], M.glideS[1]); a.from = hop; a.riseNow = 0; }
  let pitch = 0, stretch = 0, h;
  if (M.calm) h = (a.from = hop) * Math.max(0, 1 - dt * 3); // gliding: no flaps (any hop left from flying fades away)
  else if (a.phaseF === 'flap') {
    a.flapU = Math.min(1, a.flapU + dt / M.flapS);
    const u = a.flapU;
    h = a.from + (a.riseNow - a.from) * Math.sin((u * Math.PI) / 2);
    pitch = -0.16 * Math.sin(u * Math.PI); // nose up
    stretch = 0.1 * Math.sin(u * Math.PI);
    if (u >= 1) {
      // a glide: longer going down, shorter climbing
      const k = Math.max(-1, Math.min(1, a.vy / 1.5));
      const g = rand(M.glideS[0], M.glideS[1]) * (k > 0 ? 1 - (1 - M.climbGlide) * k : 1 + (M.diveGlide - 1) * -k);
      Object.assign(a, { phaseF: 'glide', flapU: 0, glideS: g, from: h });
    }
  } else {
    a.flapU = Math.min(1, a.flapU + dt / a.glideS);
    const u = a.flapU;
    h = a.from * (0.5 + 0.5 * Math.cos(u * Math.PI));
    pitch = 0.07 * Math.sin(u * Math.PI); // nose a touch down
    if (u >= 1) Object.assign(a, { phaseF: 'flap', flapU: 0, from: h, riseNow: rand(M.rise[0], M.rise[1]) });
  }
  a.hop = h;
  a.pitchHop = pitch;
  a.squash = -stretch;
  a.base = a.y;
  a.y = a.base + a.hop;
  // the look: leaning into turns (smoothly, nothing else side to side), nose along its path plus the flap's nod
  const roll = -Math.max(-M.bank, Math.min(M.bank, Math.atan((a.v * a.turnNow) / 6)));
  const tilt = Math.max(-0.45, Math.min(0.45, -Math.atan2(a.vy, a.v)));
  a.roll = toward(a.roll || 0, roll, 2.5 * dt);
  a.pathTilt = toward(a.pathTilt ?? a.tilt ?? 0, tilt, 2 * dt);
  a.tilt = a.pathTilt + a.pitchHop;
  return true;
}

// orbit: round the island's middle on its own ring (radius R, angle ang), the ring tilted by oTilt about a level
// axis at oAxis, floating and spinning; slows down behind another planet near it on the ring
// Ben: "does it have to be 3 it cant be zero?" and "all of them orbiting at the same pace might be boring". A planet
// at the middle stays there and just spins. Speed along the ring goes like 1/sqrt(radius) (clamped), times a small
// fixed factor of its own (from its name, so it's stable); spin varies a little too. All go the same way round.
const own = (fig, salt) => { let h = salt; for (const c of fig) h = (h * 31 + c.charCodeAt(0)) >>> 0; return (h % 1000) / 1000; }; // 0..1
const qTmp = new THREE.Quaternion(), vTmp = new THREE.Vector3(), axTmp = new THREE.Vector3();
const ringQ = (axis, tilt) => qTmp.setFromAxisAngle(axTmp.set(Math.cos(axis), 0, Math.sin(axis)), tilt);
// a point of a tilted ring (y relative to the ring's middle)
const ringPoint = (R, ang, axis, tilt) => vTmp.set(Math.cos(ang) * R, 0, Math.sin(ang) * R).applyQuaternion(ringQ(axis, tilt));
// Ben: "ok make the orbit full angles possible. if it goes into the island make it red and not possible". Any tilt
// from flat to upright, as long as the planet's path never goes through the island's block or its hanging soil:
// over the island (out to its edge plus half the planet's size) the planet's middle must stay above the grass, or
// below the soil. (It hovers HOVER above its ring.)
function ringOffIsland(a, R, axis, tilt) {
  if (R < MOVES.orbit.still) return true;
  const edge = ISLAND.R + 1 + a.r * 0.5, top = 0.3, bottom = -DEPTH - a.r * 0.5;
  for (let i = 0; i < 64; i++) {
    const p = ringPoint(R, (i / 64) * Math.PI * 2, axis, tilt), y = p.y + MOVES.orbit.hover;
    if (Math.abs(p.x) < edge && Math.abs(p.z) < edge && y < top && y > bottom) return false;
  }
  return true;
}
// Then Ben: "i think its ok if a planet orbits through the island actually. you can make things pop in and out of
// the ground… but i want it to block accidentally making the orbit too small and inside the island and you cant take
// it out." So a ring may go through the island (the planet sinks into the ground and pops out with a puff of grass),
// as long as the planet is out where it can be seen and tapped most of the time: at most half its lap buried, and
// never buried for more than BURIED_RUN of a lap at a stretch. Buried: its middle inside the island's block or soil.
const BURIED_MAX = 0.5, BURIED_RUN = 0.4, RING_SAMPLES = 64;
const buriedAt = (x, y, z) => Math.abs(x) < ISLAND.R + 1 && Math.abs(z) < ISLAND.R + 1 && y < 0 && y > -DEPTH;
function ringOk(a, R, axis, tilt) {
  if (R < MOVES.orbit.still) return true;
  const under = [];
  for (let i = 0; i < RING_SAMPLES; i++) {
    const p = ringPoint(R, (i / RING_SAMPLES) * Math.PI * 2, axis, tilt);
    under.push(buriedAt(p.x, p.y + MOVES.orbit.hover, p.z));
  }
  const n = under.filter(Boolean).length;
  if (n > RING_SAMPLES * BURIED_MAX) return false;
  if (n === 0) return true;
  // the longest buried stretch (going round past the start)
  let run = 0, best = 0;
  for (let i = 0; i < RING_SAMPLES * 2; i++) { run = under[i % RING_SAMPLES] ? run + 1 : 0; best = Math.max(best, run); }
  return best <= RING_SAMPLES * BURIED_RUN;
}
// the nearest allowed ring for one that isn't (old saves): the same ring, tipped back toward level (level always is)
function nearestOkTilt(a) {
  const s = Math.sign(a.oTilt || 0);
  for (let tl = Math.abs(a.oTilt || 0); tl > 0; tl -= 0.02) if (ringOk(a, a.R, a.oAxis, s * tl)) return s * tl;
  return 0;
}
const MAX_TILT = Math.PI / 2, AUTO_TILT = (35 * Math.PI) / 180;
// a gentle tilt for a planet just put down (steep ones are the player's choice, with the handle): a few random tries
// that keep off the island altogether; level if none does
function autoTilt(a) {
  for (let i = 0; i < 8; i++) { const tl = rand(0, AUTO_TILT); if (ringOffIsland(a, a.R, a.oAxis, tl)) return tl; }
  return 0;
}
const inSky = (p) => { const d = Math.hypot(p.x, p.z); if (d > SKY.R) { p.x *= SKY.R / d; p.z *= SKY.R / d; } return p; };
// a few small grass cubes thrown up and falling back (a pool, reused; no physics beyond a fall)
const PUFF_N = 6, PUFFS = 4;
let puffs = null, puffAt = 0;
function puff(x, z) {
  if (!puffs) {
    const g = new THREE.BoxGeometry(0.45, 0.45, 0.45), m = new THREE.MeshLambertMaterial({ color: 0x7ccf5a });
    puffs = Array.from({ length: PUFFS * PUFF_N }, () => { const c = new THREE.Mesh(g, m); c.visible = false; c.v = new THREE.Vector3(); c.life = 0; scene.add(c); return c; });
  }
  const set = puffs.slice((puffAt % PUFFS) * PUFF_N, (puffAt % PUFFS + 1) * PUFF_N);
  puffAt++;
  set.forEach((c, i) => {
    const ang = (i / PUFF_N) * Math.PI * 2 + rand(-0.4, 0.4), sp = rand(1.5, 3);
    c.position.set(x, 0.3, z);
    c.v.set(Math.cos(ang) * sp, rand(3, 5), Math.sin(ang) * sp);
    c.rotation.set(rand(0, 3), rand(0, 3), 0);
    c.scale.setScalar(1);
    c.life = 0.7;
    c.visible = true;
  });
}
function stepPuffs(dt) {
  if (!puffs) return false;
  let any = false;
  for (const c of puffs) {
    if (!c.visible) continue;
    c.life -= dt;
    if (c.life <= 0) { c.visible = false; continue; }
    c.v.y -= 14 * dt;
    c.position.addScaledVector(c.v, dt);
    c.rotation.x += 6 * dt;
    c.scale.setScalar(Math.min(1, c.life / 0.3));
    any = true;
  }
  return any;
}
function orbit(a, M, dt, sleepy) {
  const calm = sleepy ? Math.max(0, (a.calm ?? 1) - dt) : Math.min(1, (a.calm ?? 1) + dt);
  a.calm = calm;
  a.bobT += dt;
  if (M.spin) a.spin += M.spin * (0.75 + own(a.fig, 7) * 0.5) * dt * calm;
  const R = Math.min(SKY.R, a.R);
  a.w = 0;
  if (R >= M.still) {
    const lap = Math.max(M.lap[2], Math.min(M.lap[3], M.lap[0] + M.lap[1] * R)) * (0.85 + own(a.fig, 3) * 0.3);
    let w = (Math.PI * 2) / lap;
    // right behind another planet (really close, in 3D): keep pace just under it instead of going through it
    for (const b of actors.values()) {
      if (b === a || b.move.move !== 'orbit' || !(b.R >= M.still) || !(b.w > 0)) continue;
      const near = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) < (a.r + b.r) * 1.15;
      if (near && Math.sin(b.ang - a.ang) > 0 && Math.abs(b.R - R) < a.r + b.r) w = Math.min(w, b.w * 0.9);
    }
    a.w = a.hold ? 0 : w;
    a.ang += a.w * calm * dt;
  }
  const p = ringPoint(R, a.ang, a.oAxis, a.oTilt).clone();
  const ahead = ringPoint(R, a.ang + 0.05, a.oAxis, a.oTilt);
  const face = Math.atan2(ahead.x - p.x, ahead.z - p.z);
  if (Math.hypot(ahead.x - p.x, ahead.z - p.z) > 1e-4) a.a += Math.max(-3 * dt, Math.min(3 * dt, Math.atan2(Math.sin(face - a.a), Math.cos(face - a.a)))); // facing along the ring (turning smoothly)
  a.x = p.x;
  a.z = p.z;
  const want = M.hover + p.y + (Math.sin(a.bobT * 1.3) * 0.5 + 0.5) * M.bob * calm;
  a.y += (want - a.y) * Math.min(1, dt * 6);
  // going into the grass or coming out of it: a little puff of grass cubes where it went through
  const under = buriedAt(a.x, a.y, a.z);
  if (a.under !== undefined && under !== a.under && !a.glide && Math.abs(a.y) < 1.5 && overIsland(a.x, a.z)) puff(a.x, a.z);
  a.under = under;
  if (a.glide) {
    const g = a.glide;
    g.t = Math.min(1, g.t + dt / 0.7);
    const e = g.t * g.t * (3 - 2 * g.t), shake = g.soft ? 0 : Math.sin(g.t * 50) * 0.45 * Math.max(0, 1 - g.t * 2.2); // a quick shake first (not when re-tilting)
    a.x = g.x + (p.x - g.x) * e + shake;
    a.z = g.z + (p.z - g.z) * e + shake;
    a.y = g.y + (want - g.y) * e;
    if (g.t >= 1) a.glide = null;
    return true;
  }
  return calm > 0 || Math.abs(want - a.y) > 0.01;
}


// keep models from standing in each other (a gentle push apart) and on the grass
function separate() {
  const list = [...actors.values()];
  for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
    const a = list[i], b = list[j];
    if (a.air || b.air) continue; // ground and air don't meet; planets space themselves and flyers steer round each other
    const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz) || 1e-3, min = a.r + b.r;
    if (d >= min) continue;
    const push = (min - d) / 2, ux = dx / d, uz = dz / d;
    const aFixed = carry && carry.fig === a.fig, bFixed = carry && carry.fig === b.fig;
    if (!aFixed) { a.x -= ux * push * (bFixed ? 2 : 1); a.z -= uz * push * (bFixed ? 2 : 1); }
    if (!bFixed) { b.x += ux * push * (aFixed ? 2 : 1); b.z += uz * push * (aFixed ? 2 : 1); }
    // a hop in progress lands where it was pushed to
    if (a.hx !== undefined && !aFixed) { a.hx -= ux * push; a.hz -= uz * push; }
    if (b.hx !== undefined && !bFixed) { b.hx += ux * push; b.hz += uz * push; }
    needDraw = true;
  }
  for (const a of list) { if (a.air) continue; clampIn(a, a.r); /* (sky models aren't kept on the grass) */ if (a.hx !== undefined) { const p = clampIn({ x: a.hx, z: a.hz }, a.r); a.hx = p.x; a.hz = p.z; } }
}

// ---------- camera ----------
const fitted = { w: 0, h: 0 };
function fitCamera() {
  const el = renderer.domElement;
  const w = el.clientWidth || innerWidth, hgt = el.clientHeight || innerHeight;
  fitted.w = el.clientWidth;
  fitted.h = el.clientHeight;
  renderer.setSize(w, hgt, false);
  const aspect = w / hgt;
  // the whole island fits across (its diagonal is about 1.42 R each side) and, in the space the lobby leaves
  // free between its top bar and tray and its bottom buttons, from top to bottom (grass seen at a slant + soil)
  const free = hooks.freeArea ? hooks.freeArea() : { top: 0, bottom: 0 };
  const freeH = Math.max(120, hgt - free.top - free.bottom);
  const tall = ISLAND.R * 2.84 * Math.sin(cam.pitch) + ISLAND.R * 0.75 * Math.cos(cam.pitch); // grass + soil (in proportion)
  const halfH = Math.max((ISLAND.R * 1.5) / aspect, ((tall / 2) * 1.08 * hgt) / freeH);
  const halfW = halfH * aspect;
  // centre it (a little below its grass, for the soil) in that free space
  const upp = (2 * halfH) / hgt;
  const k = ((free.top - free.bottom) / 2) * upp - (follow ? 0 : 2.5 * Math.cos(cam.pitch)); // a followed model sits right in the middle
  Object.assign(camera, { left: -halfW, right: halfW, top: halfH + k, bottom: -halfH + k });
  aimCamera();
}
function aimCamera() {
  const D = 120;
  const t = new THREE.Vector3(cam.tx, cam.ty || 0, cam.tz);
  camera.position.set(t.x + Math.sin(cam.yaw) * Math.cos(cam.pitch) * D, Math.sin(cam.pitch) * D, t.z + Math.cos(cam.yaw) * Math.cos(cam.pitch) * D);
  camera.zoom = cam.zoom;
  camera.lookAt(t);
  camera.updateProjectionMatrix();
  needDraw = true;
}
const clampCam = (following = false) => {
  cam.zoom = Math.max(ISLAND.ZOOM_MIN, Math.min(ISLAND.ZOOM_MAX, cam.zoom));
  cam.pitch = PITCH;
  const L = following || follow ? SKY.R : ISLAND.R * 1.2;
  cam.tx = Math.max(-L, Math.min(L, cam.tx));
  cam.tz = Math.max(-L, Math.min(L, cam.tz));
};

// ---------- touches ----------
const ray = new THREE.Raycaster();
const ndc = new THREE.Vector2();
const ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
function toNdc(e) {
  const r = renderer.domElement.getBoundingClientRect();
  ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ndc, camera);
}
function hitFigure(e) {
  toNdc(e);
  const hits = ray.intersectObjects([...actors.values()].map((a) => a.mesh), false);
  return hits.length ? hits[0].object.userData.fig : null;
}
function groundAt(e) {
  toNdc(e);
  const p = new THREE.Vector3();
  return ray.ray.intersectPlane(ground, p) ? p : null;
}
// world distance per screen pixel (for panning)
const unitsPerPx = () => (camera.right - camera.left) / camera.zoom / renderer.domElement.clientWidth;

function bindInput(el) {
  const pts = new Map();
  let gesture = null; // { kind: 'one' | 'two', ... }
  let holdT = 0;
  const pinchInfo = () => {
    const [a, b] = [...pts.values()];
    return { d: Math.hypot(a.x - b.x, a.y - b.y), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  };
  el.addEventListener('pointerdown', (e) => {
    wake();
    homing = false;
    try { el.setPointerCapture(e.pointerId); } catch {}
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    clearTimeout(holdT);
    if (pts.size === 2) { gesture = { kind: 'two', ...pinchInfo(), zoom: cam.zoom }; return; }
    if (pts.size > 2) return;
    // Ben: "the pc controls are switched. the right and left mouse buttons do opposite things from when you are
    // building the model". As in the build view (view.js): left mouse drag pans, right mouse drag turns, the wheel
    // zooms. A finger turns (two fingers pinch and pan), as before. Only a left click or a tap selects a model.
    // the tilt handle on a planet's ring (just after it was put down): drag it up or down to tilt the ring
    if (ringFor && orbitHandle.visible && !carry && nearHandle(e)) {
      const a = ringFor.a, top = topOf(a);
      const hs = handleOnScreen();
      gesture = { kind: 'handle', bearing: top.bearing, tilt: top.tilt, offX: hs.x - e.clientX, offY: hs.y - e.clientY };
      ringFor.drag = true;
      ringFor.hinted = true; // (the first-time hint goes once it's been used)
      if (hooks.onTiltUsed) hooks.onTiltUsed();
      return;
    }
    const mouse = e.pointerType === 'mouse';
    if (mouse && e.button !== 0 && e.button !== 2) return; // the middle button does nothing (as in the build view)
    const mode = mouse && e.button === 0 ? 'pan' : 'turn';
    gesture = { kind: 'one', mode, x: e.clientX, y: e.clientY, t: performance.now(), moved: false, fig: carry || (mouse && e.button === 2) ? null : hitFigure(e) };
    if (carry) { carry.d0 = undefined; moveCarried(e); return; }
    // press and hold on a model to pick it up
    if (gesture.fig) holdT = setTimeout(() => { if (gesture && !gesture.moved && gesture.kind === 'one') { pickUp(gesture.fig, 'hold'); gesture.holding = true; } }, 450);
  });
  el.addEventListener('pointermove', (e) => {
    if (carry && (!pts.size || pts.has(e.pointerId)) && (!gesture || gesture.kind === 'one')) {
      if (e.pointerType === 'mouse' || pts.size) moveCarried(e);
      if (gesture) gesture.moved = gesture.moved || Math.hypot(e.clientX - gesture.x, e.clientY - gesture.y) > 8;
      return;
    }
    if (!pts.has(e.pointerId)) return;
    const prev = pts.get(e.pointerId);
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (!gesture) return;
    lastInput = performance.now();
    if (gesture.kind === 'handle') {
      const a = ringFor && ringFor.a;
      if (!a) return;
      // Ben: "i want to control the orbit a bit more easily ... how to change the axis of the angle." The handle is
      // the ring's highest point, and it follows the finger like the top of a hula hoop: round the island turns the
      // way the ring leans, toward or away from the middle (up or down the screen) makes it steeper or flatter.
      const want = dragTop(a, e, gesture);
      const ring2 = fromTop(want.bearing, want.tilt);
      // the ring follows the finger; where it would go into the island it shows red and the planet stays on its last
      // good ring (letting go there snaps the ring back). A planet whose ring jumps (past a red stretch, to a loop
      // over the top and under the island) glides across to it.
      if (ringOk(a, a.R, ring2.axis, ring2.tilt)) {
        const far = Math.hypot(...['x', 'y', 'z'].map((k) => ringPoint(a.R, a.ang, ring2.axis, ring2.tilt)[k] - (k === 'y' ? a.y - MOVES.orbit.hover : a[k])));
        if (far > 1) a.glide = { x: a.x, y: a.y, z: a.z, t: 0, soft: true };
        a.oAxis = ring2.axis;
        a.oTilt = ring2.tilt;
        gesture.bad = false;
      } else {
        ringFlash = (lastFrame || performance.now()) + 200;
        gesture.bad = true;
      }
      gesture.show = ring2;
      if (!ringFor.pinned) ringFor.until = (lastFrame || performance.now()) + 4000;
      showRing({ ...a, oAxis: ring2.axis, oTilt: ring2.tilt }, true);
      wake();
      return;
    }
    if (gesture.kind === 'two' && pts.size === 2) {
      // pinch to zoom, move both fingers to pan
      const now = pinchInfo();
      cam.zoom = gesture.zoom * (now.d / Math.max(20, gesture.d));
      const u = unitsPerPx();
      gesture.sx = gesture.sx ?? gesture.x;
      gesture.sy = gesture.sy ?? gesture.y;
      if (follow && Math.hypot(now.x - gesture.sx, now.y - gesture.sy) > 45) select(null); // moving both fingers together: pan away, stop following
      if (!follow) pan((now.x - gesture.x) * u, (now.y - gesture.y) * u);
      zoomTo = null;
      gesture.x = now.x;
      gesture.y = now.y;
      clampCam();
      aimCamera();
      return;
    }
    if (gesture.kind !== 'one') return;
    if (!gesture.moved && Math.hypot(e.clientX - gesture.x, e.clientY - gesture.y) > 8) { gesture.moved = true; clearTimeout(holdT); }
    if (!gesture.moved) return;
    // a finger or the right mouse button turns the island; the left mouse button pans (letting go of a followed model)
    const dx = e.clientX - prev.x, dy = e.clientY - prev.y;
    if (gesture.mode === 'pan') { if (follow) select(null); pan(dx * unitsPerPx(), dy * unitsPerPx()); }
    else { cam.yaw -= dx * 0.008; yawTo = null; }
    clampCam();
    aimCamera();
  });
  const up = (e) => {
    if (!pts.has(e.pointerId)) return;
    pts.delete(e.pointerId);
    clearTimeout(holdT);
    const g = gesture;
    if (pts.size === 0) gesture = null;
    if (g && g.kind === 'handle') {
      if (ringFor) {
        ringFor.drag = false;
        if (g.bad) { ringFlash = (lastFrame || performance.now()) + 350; hooks.onRefuse && hooks.onRefuse(ringFor.a.fig); } // let go on red: back to the last good ring
        showRing(ringFor.a, true);
        report(ringFor.a);
        hooks.onSave && hooks.onSave();
        if (ringFor.step === 'tilt') endOrbitEdit(); // (step 2 done: that ends it)
      }
      return;
    }
    else if (pts.size === 1 && g && g.kind === 'two') { const [p] = [...pts.values()]; gesture = { kind: 'one', x: p.x, y: p.y, moved: true }; }
    if (g && g.kind === 'one' && g.moved && !carry && g.mode === 'turn') { yawTo = snapYaw(cam.yaw); wake(); }
    if (!g || g.kind !== 'one') return;
    if (carry) {
      // a held model drops where you let go; one picked up with the button drops where you tap or let go
      if (carry.by === 'hold' || g.moved || e.type === 'pointerup') { moveCarried(e); drop(); }
      return;
    }
    if (e.type !== 'pointerup' || g.moved || performance.now() - g.t >= 450 || (e.pointerType === 'mouse' && e.button === 2)) return; // a right click selects nothing
    const now = performance.now();
    if (g.fig && lastTap.fig === g.fig && now - lastTap.at < 320) { zoomTo = Math.max(cam.zoom, CLOSE_ZOOM); lastTap.fig = null; }
    else lastTap = { fig: g.fig, at: now };
    select(g.fig);
  };
  let lastTap = { fig: null, at: 0 };
  el.addEventListener('pointerup', up);
  el.addEventListener('pointercancel', up);
  el.addEventListener('contextmenu', (e) => e.preventDefault());
  el.addEventListener('wheel', (e) => {
    homing = false;
    e.preventDefault();
    wake();
    // zoom toward the pointer
    const before = groundAt(e);
    cam.zoom *= Math.exp(-e.deltaY * 0.0015);
    zoomTo = null;
    clampCam();
    aimCamera();
    const after = groundAt(e);
    if (before && after && !follow) { cam.tx += before.x - after.x; cam.tz += before.z - after.z; clampCam(); aimCamera(); }
  }, { passive: false });
}
// move the camera's aim by a screen drag (in world units across and up the screen)
function pan(sx, sy) {
  const rx = Math.cos(cam.yaw), rz = -Math.sin(cam.yaw); // screen right on the ground
  const fx = -Math.sin(cam.yaw), fz = -Math.cos(cam.yaw); // screen up on the ground (away from the camera)
  const k = 1 / Math.sin(cam.pitch); // a screen pixel up covers more ground when looking down at a slant
  cam.tx -= rx * sx - fx * sy * k;
  cam.tz -= rz * sx - fz * sy * k;
}

// ---------- select and follow ----------
export function select(fig) {
  if (fig && !actors.has(fig)) fig = null;
  if (fig === follow) return;
  if (ringFor && ringFor.pinned && ringFor.a.fig !== fig) hideRing();
  follow = fig;
  ring.visible = !!fig;
  hooks.onSelect && hooks.onSelect(fig); // (the lobby shows or hides its strip, which changes the free space)
  fitCamera();
  needDraw = true;
  wake();
}
export const selected = () => follow;

// ---------- a copy's own size and movement (Ben: "options to scale and change the animation") ----------
// What the strip's Size and Move rows show for a figure: its size, its movement and spin, its group's defaults,
// and which sizes fit.
export function lookOf(fig) {
  const a = actors.get(fig);
  if (!a) return null;
  const def = moveOf(a.m, a.seriesName);
  return { mult: a.mult, move: a.move.move, spin: !!a.move.spin, defMove: def.move, defSpin: !!def.spin,
    fits: SIZES.filter((k) => a.footBase * k <= FOOT_MAX), spinOk: SPIN_OK.has(a.move.move), spd: a.spd || 1, changed: !!(a.look.sc || a.look.mv || a.look.sp !== undefined || a.look.spd) };
}
// change it live: { sc } a size (0.5, 1, 2, 4), { mv } a movement, { sp } spin on/off, { reset: true } back to the
// group's. It eases over: the size grows or shrinks over about a quarter second; a new movement starts from where
// the model is (a flyer lands first, a walker lifts off) without jumping. Saved with its spot (hooks.onLook).
export function setLook(fig, change) {
  const a = actors.get(fig);
  if (!a) return null;
  const before = { look: a.look, mult: a.mult, r: a.r, foot: a.foot, sTo: a.sTo, sFrom: a.sFrom, sT: a.sT };
  const look = change.reset ? {} : { ...a.look, ...change };
  if (look.sc === 1) delete look.sc;
  if (look.spd === 1 || !SPEEDS.includes(look.spd)) delete look.spd;
  a.spd = look.spd || 1;
  const def = moveOf(a.m, a.seriesName);
  if (look.mv === def.move) delete look.mv;
  for (const k of Object.keys(look)) if (look[k] === undefined) delete look[k];
  a.look = look;
  // size
  let mult = look.sc || 1;
  while (mult > 0.5 && a.footBase * mult > FOOT_MAX) mult /= 2;
  a.mult = mult;
  if (a.sTo !== a.s0 * mult) { a.sFrom = a.s; a.sT = 0; }
  a.sTo = a.s0 * mult;
  a.r = a.rBase * mult;
  a.foot = a.footBase * mult;
  // movement
  const was = a.move.move, mv = moveOf(a.m, a.seriesName, look);
  // an orbit needs a ring of its own clear of the other planets (at its new size): none left, so no
  if (mv.move === 'orbit') {
    const R0 = was === 'orbit' ? a.R : Math.min(SKY.R, Math.max(MOVES.orbit.still, Math.hypot(a.x, a.z)));
    if (!ringClear(a, R0) && !ringClear(a, clearRadius(a, R0))) {
      Object.assign(a, before);
      ringFlash = (lastFrame || performance.now()) + 450;
      if (navigator.vibrate) try { navigator.vibrate([18, 50, 18]); } catch {}
      hooks.onRefuse && hooks.onRefuse(a.fig);
      return { ...lookOf(fig), refused: true };
    }
  }
  if (!SPIN_OK.has(mv.move) && look.sp !== undefined) delete look.sp;
  if (mv.move !== was) switchMove(a, mv);
  else a.move = mv;
  if (a.move.move === 'orbit' && !ringClear(a, a.R)) { // grown into another planet's way: out to a clear ring
    a.R = clearRadius(a, a.R);
    a.glide = { x: a.x, y: a.y, z: a.z, t: 0, soft: true };
  }
  if (a.move.move !== 'orbit' && !a.settle) { // grown past the edge: eased back onto the grass
    const p = clampIn({ x: a.x, z: a.z }, a.r);
    if (Math.hypot(p.x - a.x, p.z - a.z) > 0.01) a.settle = { x0: a.x, y0: a.y, z0: a.z, tilt0: a.tilt || 0, roll0: a.roll || 0, x1: p.x, y1: a.y, z1: p.z, t: 0, dur: 0.5 };
  }
  report(a);
  if (hooks.onLook) hooks.onLook(fig, { ...look });
  if (ringFor && ringFor.a === a && a.move.move !== 'orbit') hideRing();
  wake();
  needDraw = true;
  return lookOf(fig);
}
// from one movement to another without a jump: an easy glide from where it is to where the new one starts
function switchMove(a, mv) {
  const air = flying(mv.move) || mv.move === 'orbit';
  if (air !== a.air) a.blob.material = air ? blobMat.clone() : blobMat;
  a.move = mv;
  a.air = air;
  a.phase = 'pause';
  a.t = rand(0.5, 1.2);
  a.base = undefined;
  a.flapU = undefined;
  a.glide = null;
  if (mv.move === 'orbit') {
    // a ring through where it is now, tilted gently; it glides on to it
    a.R = Math.min(SKY.R, Math.max(MOVES.orbit.still, Math.hypot(a.x, a.z)));
    a.ang = Math.atan2(a.z, a.x);
    a.oAxis = rand(0, Math.PI * 2);
    a.oTilt = 0;
    if (!ringClear(a, a.R)) a.R = clearRadius(a, a.R);
    a.oTilt = autoTilt(a);
    a.glide = { x: a.x, y: a.y, z: a.z, t: 0, soft: true };
    a.settle = null;
    return;
  }
  // over the grass, at the new movement's height
  const p = clampIn({ x: a.x, z: a.z }, a.r);
  const y = flying(mv.move) ? mv.low + 1 : mv.move === 'float' ? mv.hover : 0;
  a.settle = { x0: a.x, y0: a.y, z0: a.z, tilt0: a.tilt || 0, roll0: a.roll || 0, x1: p.x, y1: y, z1: p.z, t: 0,
    dur: Math.min(1.6, 0.6 + Math.hypot(p.x - a.x, a.y - y, p.z - a.z) / 12) };
}
function settleStep(a, dt) {
  const g = a.settle;
  g.t = Math.min(1, g.t + dt / g.dur);
  const e = g.t * g.t * (3 - 2 * g.t);
  a.x = g.x0 + (g.x1 - g.x0) * e;
  a.z = g.z0 + (g.z1 - g.z0) * e;
  a.y = g.y0 + (g.y1 - g.y0) * e;
  a.tilt = g.tilt0 * (1 - e);
  a.roll = g.roll0 * (1 - e);
  a.squash = 0;
  if (g.t >= 1) { a.settle = null; a.calm = 0; if (!flying(a.move.move)) { a.tilt = 0; a.roll = 0; } report(a); }
  return true;
}
// the lobby's free space changed (the capsule tray folding or unfolding): frame the island again
export function refit() { if (renderer && renderer.domElement.isConnected) { fitCamera(); needDraw = true; wake(); } }

// Ben: "i also need a 'center' button for the island to snap the default camera view". Lets go of a followed
// model and eases back to the default: centred, the whole island fitting (zoom 1), the first diamond view
// (taking the short way round).
export function recentre() {
  select(null);
  const turns = Math.round((cam.yaw - Math.PI / 4) / (Math.PI * 2));
  yawTo = Math.PI / 4 + turns * Math.PI * 2;
  zoomTo = 1;
  homing = true;
  wake();
}

// ---------- pick up and drop ----------
export function pickUp(fig, by = 'button') {
  const a = actors.get(fig);
  if (!a) return;
  carry = { fig, by, from: { R: a.R, ang: a.ang, oTilt: a.oTilt, oAxis: a.oAxis }, ok: true };
  hideRing();
  // Ben: "when i Pick up anything in orbit it stops at that axis. adjust diameter, then adjust tilt. and that ends
  // it." An orbiter stops where it is on its ring, keeping its tilt; dragging makes the ring bigger or smaller
  // (step 1), and letting go brings up the tilt handle (step 2), which ends it.
  if (a.move.move === 'orbit' && Number.isFinite(a.R)) {
    Object.assign(carry, { step: 'size', okR: a.R, ok: ringFits(a, a.R) });
    showRing(a, false);
    needDraw = true;
    if (navigator.vibrate) try { navigator.vibrate(8); } catch {}
    hooks.onCarry && hooks.onCarry(fig);
    hooks.onOrbitStep && hooks.onOrbitStep('size');
    return;
  }
  a.phase = 'pause';
  a.t = 1;
  a.hx = undefined;
  a.y = 1.6;
  a.squash = 0;
  a.tilt = 0;
  place(a);
  needDraw = true;
  if (navigator.vibrate) try { navigator.vibrate(8); } catch {}
  hooks.onCarry && hooks.onCarry(fig);
}
// a ring of this size, with the planet's own tilt: clear of the other rings and out of the island (mostly)
const ringFits = (a, R) => ringClear(a, R) && ringOk(a, R, a.oAxis, a.oTilt);
function moveCarried(e) {
  const a = carry && actors.get(carry.fig);
  const p = a && groundAt(e);
  if (!p) return;
  if (carry.step === 'size') {
    // the ring grows as the finger moves away from the middle, shrinks as it comes in (one for one, on the ground)
    const d = Math.hypot(p.x, p.z);
    if (carry.d0 === undefined) { carry.d0 = d; carry.R0 = a.R; }
    const R = Math.max(MOVES.orbit.still, Math.min(SKY.R, carry.R0 + d - carry.d0));
    a.R = R;
    carry.ok = ringFits(a, R);
    if (carry.ok) carry.okR = R;
    a.mesh.material = carry.ok ? mat : badMat;
    const q = ringPoint(R, a.ang, a.oAxis, a.oTilt);
    a.x = q.x;
    a.z = q.z;
    a.y = MOVES.orbit.hover + q.y;
    showRing(a, false);
    place(a);
    needDraw = true;
    return;
  }
  if (a.move.move === 'orbit') inSky(p);
  else clampIn(p, a.r);
  a.x = p.x;
  a.z = p.z;
  if (a.move.move === 'orbit') {
    // where its ring will be: white-green if it's clear, red (and the planet tinted red) if not
    a.R = Math.hypot(p.x, p.z);
    a.ang = Math.atan2(p.z, p.x);
    carry.ok = ringClear(a, a.R);
    a.mesh.material = carry.ok ? mat : badMat;
    showRing({ ...a, oTilt: 0 }, false);
  }
  place(a);
  needDraw = true;
}
export function drop() {
  const a = carry && actors.get(carry.fig);
  const held = carry;
  carry = null;
  if (!a) return;
  if (held.step === 'size') {
    // step 1 done: the size is set (on red, back to the last size that fitted); now the tilt handle (step 2)
    a.mesh.material = mat;
    if (!held.ok) {
      a.R = held.okR;
      ringFlash = (lastFrame || performance.now()) + 450;
      a.glide = { x: a.x, y: a.y, z: a.z, t: 0, soft: true };
      if (navigator.vibrate) try { navigator.vibrate([18, 50, 18]); } catch {}
      hooks.onRefuse && hooks.onRefuse(a.fig);
    }
    a.hold = true; // (it stays put on its ring while its tilt is set)
    report(a);
    saveAll();
    hooks.onCarry && hooks.onCarry(null);
    ringFor = { a, until: Infinity, drag: false, pinned: true, step: 'tilt' };
    showRing(a, true);
    hooks.onOrbitStep && hooks.onOrbitStep('tilt');
    wake();
    needDraw = true;
    return;
  }
  if (a.move.move === 'orbit') {
    a.mesh.material = mat;
    if (!ringClear(a, a.R) && held.from && Number.isFinite(held.from.R)) {
      // not there: back to its old ring (gliding from here, with a little shake)
      Object.assign(a, held.from);
      a.glide = { x: a.x, y: a.y, z: a.z, t: 0 };
      a.calm = 1;
      ringFlash = (lastFrame || performance.now()) + 450;
      showRing(a, false);
      ringFor = { a, until: (lastFrame || performance.now()) + 700, drag: false, noHandle: true };
      if (navigator.vibrate) try { navigator.vibrate([18, 50, 18]); } catch {}
      hooks.onRefuse && hooks.onRefuse(a.fig);
      hooks.onCarry && hooks.onCarry(null);
      needDraw = true;
      return;
    }
  }
  a.y = a.air ? 1.6 : 0; // (one in the air rises or sinks back to its height from where it was held)
  a.squash = a.air ? 0 : 0.18;
  a.phase = 'pause';
  a.t = rand(1, 2);
  if (a.move.move === 'orbit') {
    // its ring: where it was let go (the nearest free spot), tilted a random way; the ring and its tilt handle
    // stay up a few seconds to adjust it
    a.R = Math.hypot(a.x, a.z);
    a.ang = Math.atan2(a.z, a.x);
    a.oAxis = rand(0, Math.PI * 2);
    a.oTilt = autoTilt(a);
    const p = ringPoint(a.R, a.ang, a.oAxis, a.oTilt);
    a.x = p.x;
    a.z = p.z;
    ringFor = { a, until: (lastFrame || performance.now()) + 4000, drag: false };
    showRing(a, true);
  }
  separate();
  place(a);
  report(a);
  saveAll();
  hooks.onCarry && hooks.onCarry(null);
  needDraw = true;
}
export const carrying = () => (carry ? carry.fig : null);

// what is saved for a model: where it stands (for a planet: on its ring, untilted, with the ring's tilt and axis)
function report(a) {
  if (!hooks.onMoved) return;
  if (a.move.move === 'orbit') hooks.onMoved(a.fig, a.R * Math.cos(a.ang), a.R * Math.sin(a.ang), a.a, { t: a.oTilt, ax: a.oAxis });
  else hooks.onMoved(a.fig, a.x, a.z, a.a);
}
// the faint ring of a planet's orbit (handle: with its tilt handle, at its highest point or at side)
const handleSide = (a) => { const p = ringPoint(a.R, a.oAxis + Math.PI / 2, a.oAxis, a.oTilt).y; return a.oAxis + (p >= 0 ? Math.PI / 2 : -Math.PI / 2); };
// the ring's highest point: which way it leans (bearing round the middle) and how steeply (0 flat .. pi/2 upright)
function topOf(a) {
  return { bearing: handleSide(a), tilt: Math.min(MAX_TILT, Math.abs(a.oTilt)) }; // (the top is straight out from the middle that way)
}
// the ring whose highest point leans toward bearing, tilted by tilt (rotating by -tilt about the level axis a
// quarter turn before the bearing lifts the point at the bearing)
const fromTop = (bearing, tilt) => ({ axis: bearing - Math.PI / 2, tilt: -Math.max(0, Math.min(MAX_TILT, tilt)) });
// where the finger puts the top: each move nudges the leaning way and the steepness so the handle on the screen
// lands under the finger (a few damped steps, from where it is now). Small steps from the last pose mean no jumps;
// near upright the leaning way barely moves the handle, so the damping keeps it still (no flips). Past upright it
// carries on over the top (to the other side, leaning back down), as a hoop would.
const topTmp = new THREE.Vector3();
function topScreen(R, b, tl) {
  topTmp.set(Math.cos(tl) * Math.cos(b) * R, MOVES.orbit.hover + Math.sin(tl) * R, Math.cos(tl) * Math.sin(b) * R).project(camera);
  const r = renderer.domElement.getBoundingClientRect();
  return [((topTmp.x + 1) / 2) * r.width + r.left, ((1 - topTmp.y) / 2) * r.height + r.top];
}
function dragTop(a, e, g) {
  const R = a.R, fx = e.clientX + (g.offX || 0), fy = e.clientY + (g.offY || 0);
  let b = g.bearing, tl = g.tilt; // (tl may run past upright, up to pi: the top gone over to the other side)
  for (let it = 0; it < 6; it++) {
    const [x, y] = topScreen(R, b, tl), ex = fx - x, ey = fy - y;
    if (ex * ex + ey * ey < 0.25) break;
    const h = 1e-3, [xb, yb] = topScreen(R, b + h, tl), [xt, yt] = topScreen(R, b, tl + h);
    const j11 = (xb - x) / h, j21 = (yb - y) / h, j12 = (xt - x) / h, j22 = (yt - y) / h;
    const a11 = j11 * j11 + j21 * j21, a12 = j11 * j12 + j21 * j22, a22 = j12 * j12 + j22 * j22;
    const lam = 0.02 * (a11 + a22) + 1;
    const r1 = j11 * ex + j21 * ey, r2 = j12 * ex + j22 * ey;
    const A = a11 + lam, D = a22 + lam, det = A * D - a12 * a12;
    let db = (D * r1 - a12 * r2) / det, dt = (A * r2 - a12 * r1) / det;
    const big = Math.max(Math.abs(db), Math.abs(dt)) / 0.25;
    if (big > 1) { db /= big; dt /= big; }
    b += db;
    tl = Math.max(0, Math.min(Math.PI, tl + dt));
  }
  if (tl > Math.PI / 2) { b += Math.PI; tl = Math.PI - tl; } // over the top: the same as leaning the other way
  b = Math.atan2(Math.sin(b), Math.cos(b));
  g.bearing = b;
  g.tilt = tl;
  return { bearing: b, tilt: tl };
}
function showRing(a, handle, side) {
  orbitLine.visible = true;
  const bad = (carry && !carry.ok) || ringFlash > (lastFrame || performance.now());
  orbitLine.material.color.set(bad ? 0xff4d4d : carry ? 0xd6ffe2 : 0xffffff);
  orbitLine.material.opacity = bad ? 0.9 : 0.55;
  orbitLine.scale.setScalar(Math.max(0.01, a.R));
  orbitLine.quaternion.copy(ringQ(a.oAxis, a.oTilt));
  orbitLine.position.set(0, MOVES.orbit.hover, 0);
  orbitHandle.visible = !!handle && a.R >= MOVES.orbit.still;
  if (orbitHandle.visible) {
    const p = ringPoint(a.R, side ?? handleSide(a), a.oAxis, a.oTilt);
    orbitHandle.position.set(p.x, p.y + MOVES.orbit.hover, p.z);
    orbitHandle.scale.setScalar((unitsPerPx() * 15) / 0.75); // the same size on screen however far you zoom (about 30 px, thumb-sized)
    orbitHandle.material.opacity = 0.95;
    // the faint line from the middle to it
    const pos = orbitSpoke.geometry.attributes.position;
    pos.setXYZ(0, 0, MOVES.orbit.hover, 0);
    pos.setXYZ(1, orbitHandle.position.x, orbitHandle.position.y, orbitHandle.position.z);
    pos.needsUpdate = true;
    orbitSpoke.geometry.computeBoundingSphere();
    orbitSpoke.visible = true;
  } else orbitSpoke.visible = false;
  needDraw = true;
}
// the end of a pick-up's tilt step: the planet goes on round, the ring fades
function endOrbitEdit() {
  if (!ringFor || ringFor.step !== 'tilt') return;
  ringFor.a.hold = false;
  ringFor.pinned = false;
  ringFor.step = null;
  ringFor.until = (lastFrame || performance.now()) + 900;
  hooks.onOrbitStep && hooks.onOrbitStep(null);
  wake();
}
function hideRing() {
  if (ringFor && ringFor.a.hold) { ringFor.a.hold = false; if (ringFor.step === 'tilt' && hooks.onOrbitStep) hooks.onOrbitStep(null); }
  const was = ringFor && ringFor.pinned;
  orbitLine.visible = orbitHandle.visible = orbitSpoke.visible = false;
  ringFor = null;
  needDraw = true;
}
// where the handle is on the screen (px, in the page), or null
export function handleOnScreen() {
  if (orbitHandle && orbitHandle.visible && ringFor && !ringFor.drag && ringFor.pinned) showRing(ringFor.a, true); // (keep it on the planet's current ring)
  if (!orbitHandle || !orbitHandle.visible) return null;
  const r = renderer.domElement.getBoundingClientRect(), p = orbitHandle.position.clone().project(camera);
  return { x: ((p.x + 1) / 2) * r.width + r.left, y: ((1 - p.y) / 2) * r.height + r.top };
}
function nearHandle(e) {
  const p = handleOnScreen();
  return !!p && Math.hypot(p.x - e.clientX, p.y - e.clientY) < 44; // a generous touch area
}
// Ben's "Tilt" button: the ring and its handle for a planet, staying up (no fade) until Done or a tap elsewhere
export function editTilt(fig) {
  const a = actors.get(fig);
  if (!a || a.move.move !== 'orbit' || carry) return false;
  ringFor = { a, until: Infinity, drag: false, pinned: true };
  showRing(a, true);
  wake();
  return true;
}
export const tiltEditing = () => (ringFor && ringFor.pinned ? ringFor.a.fig : null);
export function endTilt() { if (ringFor && ringFor.step === 'tilt') endOrbitEdit(); else if (ringFor && ringFor.pinned) hideRing(); }
function saveAll() {
  if (!hooks.onMoved) return;
  for (const a of actors.values()) report(a);
  hooks.onSave && hooks.onSave();
}

// ---------- the loop ----------
function frame(now) {
  raf = 0;
  if (!running) return;
  const el = renderer.domElement;
  if (!el.isConnected) { saveAll(); running = false; return; } // the lobby was closed: stop for good
  raf = requestAnimationFrame(frame);
  if (now - lastFrame < 1000 / ISLAND.FPS - 2) return;
  const dt = Math.min(0.1, (now - (lastT || now)) / 1000);
  lastFrame = lastT = now;
  // another screen or sheet covering the island (not our own info card): nothing to draw
  if (document.querySelector('.overlay:not(.island-sheet)')) return;
  const t0 = performance.now();
  const sleepy = now - lastInput > ISLAND.SLEEP_AFTER * (follow ? 3 : 1) && !carry;
  let moving = false;
  for (const a of actors.values()) {
    if (carry && carry.fig === a.fig) continue;
    // a copy's own speed: its time runs faster or slower; fast ones in small steps, so steering stays smooth
    const run = dt * (a.spd || 1), n = Math.max(1, Math.ceil(run / 0.035));
    for (let k = 0; k < n; k++) if (step(a, run / n, sleepy)) moving = true;
  }
  for (const a of actors.values()) {
    if (a.sT !== undefined && a.sT < 1) { // (a new size eases in and out over SIZE_S)
      a.sT = Math.min(1, a.sT + dt / SIZE_S);
      a.s = a.sFrom + (a.sTo - a.sFrom) * a.sT * a.sT * (3 - 2 * a.sT);
      moving = true;
    } else a.s = a.sTo;
  }
  if (moving) separate();
  if (stepPuffs(dt)) moving = true;
  for (const a of actors.values()) place(a);
  // follow the selected model: the camera's aim eases toward it (and a double-tap's zoom eases in)
  const f = follow && actors.get(follow);
  if (f) {
    ring.position.x = f.x;
    ring.position.z = f.z;
    ring.scale.setScalar(f.foot * 1.25);
    ring.visible = !f.air || (f.y >= 0 && overIsland(f.x, f.z)); // (its ring on the grass: not out in the sky or under the island)
    // tilting a planet's ring: the view settles on the ring's middle (the island) and holds still while it's dragged
    const tilting = ringFor && ringFor.pinned && ringFor.a === f;
    if (!carry && !(tilting && ringFor.drag)) {
      const k = 1 - Math.exp(-dt * (tilting ? FOLLOW_EASE : flying(f.move.move) ? FOLLOW_EASE_AIR : FOLLOW_EASE));
      const dx = (tilting ? 0 : f.x) - cam.tx, dz = (tilting ? 0 : f.z) - cam.tz;
      const dy = (tilting ? 0 : f.air ? f.y - (f.hop || 0) * 0.8 : 0) - (cam.ty || 0); // (up or down with one in the sky; only a little of a flyer's flap bounce)
      if (Math.abs(dx) + Math.abs(dz) + Math.abs(dy) > 0.01) { cam.tx += dx * k; cam.tz += dz * k; cam.ty = (cam.ty || 0) + dy * k; moving = true; }
    }
  } else if (Math.abs(cam.ty || 0) > 0.01 && !homing) {
    cam.ty *= Math.exp(-dt * 2); // let go of one up in the sky: the view sinks back to the island's level
    moving = true;
    aimCamera();
  }
  if (ringFor && !carry) {
    if (ringFor.pinned) ringFor.until = Infinity;
    else if (ringFor.drag) ringFor.until = now + 4000;
    const left = (ringFor.until - now) / 1000;
    if (left <= 0) hideRing();
    else {
      if (!ringFor.drag) showRing(ringFor.a, !ringFor.noHandle);
      if (left < 0.5) { orbitLine.material.opacity = 0.55 * (left / 0.5); orbitHandle.material.opacity = 0.95 * (left / 0.5); }
      moving = true;
    }
  } else if (!carry && orbitLine && orbitLine.visible) hideRing();
  if (homing) {
    const k = 1 - Math.exp(-dt * 5);
    cam.tx -= cam.tx * k;
    cam.tz -= cam.tz * k;
    cam.ty = (cam.ty || 0) * (1 - k);
    if (Math.abs(cam.tx) + Math.abs(cam.tz) < 0.01) { cam.tx = cam.tz = 0; if (yawTo === null && zoomTo === null) homing = false; }
    moving = true;
    aimCamera();
  }
  if (yawTo !== null) {
    cam.yaw += (yawTo - cam.yaw) * (1 - Math.exp(-dt * 6));
    if (Math.abs(yawTo - cam.yaw) < 0.002) { cam.yaw = yawTo; yawTo = null; }
    moving = true;
    aimCamera();
  }
  if (zoomTo) {
    const k = 1 - Math.exp(-dt * 5);
    cam.zoom += (zoomTo - cam.zoom) * k;
    if (Math.abs(zoomTo - cam.zoom) < 0.01) { cam.zoom = zoomTo; zoomTo = null; } // land exactly on it
    moving = true;
  }
  if (f || zoomTo !== null) { clampCam(true); aimCamera(); }
  if (el.clientWidth !== fitted.w || el.clientHeight !== fitted.h) fitCamera(); // a resize or turn of the phone
  if (moving || needDraw) {
    renderer.render(scene, camera);
    needDraw = false;
    const ms = performance.now() - t0;
    stats.frames++;
    stats.ms += ms;
    stats.worst = Math.max(stats.worst, ms);
  } else if (sleepy) {
    // everything has settled and nobody is touching: stop until the next touch (wake)
    running = false;
    cancelAnimationFrame(raf);
    raf = 0;
    saveAll();
  }
}
function stopLoop() {
  running = false;
  cancelAnimationFrame(raf);
  raf = 0;
}
function wake() {
  lastInput = performance.now();
  if (!renderer || running || document.hidden || !renderer.domElement.isConnected) return;
  running = true;
  lastT = 0;
  needDraw = true;
  raf = requestAnimationFrame(frame);
}

// Put the island into a screen element and start it. h = { onTap, onCarry, onMoved, onSave }
export function mount(host, h) {
  setup();
  hooks = h || {};
  carry = null;
  follow = null;
  zoomTo = null;
  homing = false;
  if (ring) ring.visible = false;
  if (orbitLine) hideRing();
  host.append(renderer.domElement);
  requestAnimationFrame(() => { fitCamera(); wake(); });
  return renderer.domElement;
}

// For tests: frame cost (CPU ms for movement + drawing) and how much is drawn.
export function frameStats(reset = false) {
  const out = { frames: stats.frames, avgMs: stats.frames ? +(stats.ms / stats.frames).toFixed(2) : 0, worstMs: +stats.worst.toFixed(2),
    drawCalls: renderer ? renderer.info.render.calls : 0, triangles: renderer ? renderer.info.render.triangles : 0, models: actors.size, running, pixelRatio: renderer ? renderer.getPixelRatio() : 0 };
  if (reset) Object.assign(stats, { frames: 0, ms: 0, worst: 0 });
  return out;
}
// where a figure is on screen (for tests)
function screenOf(fig) {
  const a = actors.get(fig);
  if (!a) return null;
  const r = renderer.domElement.getBoundingClientRect();
  const v = new THREE.Vector3(a.x, a.y + 0.8, a.z).project(camera);
  return { x: r.left + ((v.x + 1) / 2) * r.width, y: r.top + ((1 - v.y) / 2) * r.height };
}
export const debug = { topOf, fromTop, dragTop, handleOnScreen: () => handleOnScreen(), endTilt: () => endTilt(), editTilt: (f) => editTilt(f), lookOf, setLook, ringOk, nearestOkTilt, puffs: () => puffs, ringClear, clearRadius, carryState: () => carry, SKY, ringOffIsland, autoTilt, ringPoint, ringFor: () => ringFor, handle: () => orbitHandle, line: () => orbitLine, cam, actors, wake, aimCamera, clampCam, screenOf, stats, ISLAND, camera: () => camera, canvas: () => renderer.domElement };
if (import.meta.env.DEV) window.__island = { frameStats, debug, pickUp, drop, carrying, setFigures, select, selected };
// Dev test: n frames of movement + drawing back to back, waiting for the GPU each time (gl.finish), so the time
// includes the graphics work. Returns ms per frame.
if (import.meta.env.DEV) window.__island.bench = (n = 120) => {
  const gl = renderer.getContext();
  const times = [];
  for (let i = 0; i < n; i++) {
    const t0 = performance.now();
    for (const a of actors.values()) step(a, 1 / ISLAND.FPS, false);
    separate();
    for (const a of actors.values()) place(a);
    renderer.render(scene, camera);
    gl.finish();
    times.push(performance.now() - t0);
  }
  times.sort((a, b) => a - b);
  return { frames: n, avgMs: +(times.reduce((s, x) => s + x, 0) / n).toFixed(2), medianMs: +times[n >> 1].toFixed(2), p95Ms: +times[Math.floor(n * 0.95)].toFixed(2),
    drawCalls: renderer.info.render.calls, triangles: renderer.info.render.triangles, models: actors.size, canvas: `${renderer.domElement.width}x${renderer.domElement.height}`, pixelRatio: renderer.getPixelRatio() };
};
// Dev test: run n frames by hand at the capped rate (for a hidden browser pane, where animation frames don't fire).
if (import.meta.env.DEV) window.__island.pump = (n = 30, awake = false) => { // (awake: as if someone kept touching it)
  fitCamera();
  let t = (lastFrame || performance.now()) + 1000 / ISLAND.FPS + 1;
  for (let i = 0; i < n; i++) { running = true; if (awake) lastInput = t; frame(t); t += 1000 / ISLAND.FPS + 1; }
  return frameStats();
};
