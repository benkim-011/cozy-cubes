// Capsules: Ben's 3D capsule (src/assets/capsule.glb, made with Codex: a rounded-cube base and a clear lid).
// Ben: "I want the capsules to be glossy and 3d but an aesthetic that comes with the same world" and
// "i would also like to see the colors of the cubes of the model in the capsule".
// Nothing here runs as live 3D except the opening (openingStage): every capsule is drawn once into a
// picture and reused (Ben: "i don't want any memory issues").
// - Capsules you own (tray, shelf, chute, opening card): the base with a 3D pile of the model's colors.
// - Capsules inside the machines: a plain base picture per color + the pile painted in 2D + the lid picture,
//   so a machine full of capsules costs a few tiny pictures, however many series there are.
import * as THREE from 'three';
import { h } from './dom.js';
import { COLORS } from '../colors.js';
import glb from '../assets/capsule.glb?inline';

// The capsule colors. A model always keeps its color (see capsuleColor in economy.js).
export const CAPSULE_PALETTE = [
  { name: 'Cherry', c: '#ff4d5e' },
  { name: 'Tangerine', c: '#ff8a2b' },
  { name: 'Lemon', c: '#ffc928' },
  { name: 'Lime', c: '#86d23f' },
  { name: 'Mint', c: '#27c07a' },
  { name: 'Teal', c: '#1fc2c4' },
  { name: 'Sky', c: '#45b3ff' },
  { name: 'Blue', c: '#3f6dff' },
  { name: 'Grape', c: '#9867ff' },
  { name: 'Bubblegum', c: '#ff6fb8' },
];

const BIG = 256; // owned capsules, drawn at this many pixels
const SMALL = 112; // capsules inside the machines
const CUBE = 0.17; // pile cube size (the capsule is 1 wide)
const FLOOR = 0.16; // a little above the base's real floor (hidden under the cubes), so the pile shows over the rim
const cache = new Map();
let R = null;

// Read the two meshes out of the .glb (plain float positions/normals and 16-bit indices).
function readGlb() {
  const bytes = Uint8Array.from(atob(glb.slice(glb.indexOf(',') + 1)), (ch) => ch.charCodeAt(0));
  const dv = new DataView(bytes.buffer);
  const jsonLen = dv.getUint32(12, true);
  const j = JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + jsonLen)));
  const binAt = 20 + jsonLen + 8;
  const read = (i, T) => {
    const a = j.accessors[i], at = binAt + (j.bufferViews[a.bufferView].byteOffset || 0) + (a.byteOffset || 0);
    const n = a.count * (a.type === 'VEC3' ? 3 : 1);
    return new T(bytes.buffer.slice(at, at + n * T.BYTES_PER_ELEMENT));
  };
  const S = 1 / 0.0643; // the file is in metres (6.4 cm wide)
  const geo = (name) => {
    const p = j.meshes.find((m) => m.name === name).primitives[0];
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(read(p.attributes.POSITION, Float32Array), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(read(p.attributes.NORMAL, Float32Array), 3));
    g.setIndex(new THREE.BufferAttribute(read(p.indices, Uint16Array), 1));
    g.scale(S, S, S);
    const node = j.nodes.find((n) => n.name === name);
    if (node.translation) g.translate(node.translation[0] * S, node.translation[1] * S, node.translation[2] * S);
    return g;
  };
  return { base: geo('Base'), lid: geo('Lid') };
}

// What the glossy plastic reflects: a soft grey room with a few bright softboxes, like a product photo.
// Glossy reads as glossy because of those sharp bright reflections.
function studio() {
  const env = new THREE.Scene();
  env.add(new THREE.Mesh(new THREE.SphereGeometry(10), new THREE.MeshBasicMaterial({ color: 0x8a95a8, side: THREE.BackSide })));
  const box = (w, hh, x, y, z, bright) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, hh), new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 1, 1).multiplyScalar(bright), side: THREE.DoubleSide }));
    m.position.set(x, y, z);
    m.lookAt(0, 0, 0);
    env.add(m);
  };
  // placed where the camera sees them mirrored in the capsule's two front faces (low: we look down at it)
  box(0.9, 4, -3.2, -1.2, 5, 18); // shine on the left (front) face
  box(1.4, 4, 3.2, -1.2, -5, 12); // shine on the right face
  box(6, 6, 0, 7, 0, 2); // overhead, the soft light on the rims
  return env;
}

function setup() {
  if (R) return R;
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping;
  const scene = new THREE.Scene();
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(studio(), 0.02).texture;
  scene.environmentIntensity = 0.9;
  scene.add(new THREE.HemisphereLight(0xffffff, 0x8899aa, 1.5));
  const sun = new THREE.DirectionalLight(0xffffff, 1.6);
  sun.position.set(-2, 4, 3);
  scene.add(sun);
  const cam = new THREE.PerspectiveCamera(26, 1, 0.01, 50);
  cam.position.set(1.62, 1.07, 2.55);
  cam.lookAt(0, 0.45, 0);
  cam.updateMatrixWorld();
  const g = readGlb();
  const capsule = new THREE.Group();
  const base = new THREE.Mesh(g.base, new THREE.MeshPhysicalMaterial({ roughness: 0.4, clearcoat: 1, clearcoatRoughness: 0.03 })); // glossy hard plastic (Ben: not rubbery)
  // a light see-through plastic, much cheaper than true glass and the same at this size
  const lid = new THREE.Mesh(g.lid, new THREE.MeshPhysicalMaterial({ color: 0xffffff, transparent: true, opacity: 0.3, roughness: 0.05, clearcoat: 1, depthWrite: false }));
  const pile = new THREE.Group();
  capsule.add(base, pile, lid);
  scene.add(capsule);
  R = { renderer, scene, cam, capsule, base, lid, pile, cube: new THREE.BoxGeometry(1, 1, 1), mats: {} };
  return R;
}

// The model's colors as a loose pile: the mix stays true to the model (small colors count as at least 1 in
// 10 so they still show), and cubes are dropped one by one at random spots, rolling into the lowest of a
// few, so they settle into a mound inside the capsule. Same pile every time for the same model.
export function pileOf(m, N = 56) {
  const counts = {};
  for (const c of m.cubes.values()) counts[c] = (counts[c] || 0) + 1;
  const order = Object.entries(counts), total = m.cubes.size;
  const w = Object.fromEntries(order.map(([c, k]) => [c, Math.max(k / total, 0.1)]));
  const got = {}, picks = [];
  for (let i = 0; i < N; i++) {
    let best = null, bestD = -Infinity;
    for (const [c] of order) {
      const d = w[c] * (i + 1) - (got[c] || 0);
      if (d > bestD) { bestD = d; best = c; }
    }
    got[best] = (got[best] || 0) + 1;
    picks.push(best);
  }
  picks.reverse(); // the last cubes dropped end up on top, where they're seen
  let r = [...m.id].reduce((a, ch) => a * 31 + ch.charCodeAt(0), 7) % 233280;
  const rnd = () => (r = (r * 9301 + 49297) % 233280) / 233280;
  const G = 0.05, RAD = 0.29, WIDE = 0.43 - CUBE / 2, s = CUBE, heights = new Map();
  const key = (x, z) => `${Math.round(x / G)},${Math.round(z / G)}`;
  const landing = (x, z) => {
    let top = 0;
    for (let dx = G / 2 - s / 2; dx < s / 2; dx += G) for (let dz = G / 2 - s / 2; dz < s / 2; dz += G) top = Math.max(top, heights.get(key(x + dx, z + dz)) || 0);
    return top;
  };
  const out = [];
  for (let i = 0; i < N; i++) {
    let x = 0, z = 0, best = Infinity;
    const roomy = (cx, cz) => landing(cx, cz) <= 0.44 - Math.hypot(cx, cz) * 0.25; // under the lid's curved top
    for (let t = 0; t < 6; t++) {
      const cx = ((rnd() + rnd()) / 2 - 0.5) * 2 * RAD, cz = ((rnd() + rnd()) / 2 - 0.5) * 2 * RAD;
      const hh = landing(cx, cz) + Math.hypot(cx, cz) * 0.55; // a slight pull to the middle keeps it a heap
      if (hh < best) { best = hh; x = cx; z = cz; }
    }
    // the middle is full: roll out toward the sides instead
    for (let t = 0; t < 24 && !roomy(x, z); t++) {
      x = (rnd() - 0.5) * 2 * WIDE;
      z = (rnd() - 0.5) * 2 * WIDE;
    }
    if (!roomy(x, z)) continue;
    const top = landing(x, z);
    const y = top + s * (0.5 - 0.15 * rnd());
    for (let dx = G / 2 - s / 2; dx < s / 2; dx += G) for (let dz = G / 2 - s / 2; dz < s / 2; dz += G) heights.set(key(x + dx, z + dz), y + s / 2);
    out.push({ c: picks[i], x, y: FLOOR + y, z, rx: (rnd() - 0.5) * 0.6, ry: rnd() * Math.PI, rz: (rnd() - 0.5) * 0.6 });
  }
  return out;
}

// Fill the 3D pile group (used for pictures and the opening).
export function fillPile(m) {
  const { pile, cube, mats } = setup();
  pile.clear();
  if (!m) return [];
  return pileOf(m).map((p) => {
    const mesh = new THREE.Mesh(cube, (mats[p.c] = mats[p.c] || new THREE.MeshStandardMaterial({ color: COLORS[p.c].hex, roughness: 0.7 })));
    mesh.scale.setScalar(CUBE * 0.96);
    mesh.position.set(p.x, p.y, p.z);
    mesh.rotation.set(p.rx, p.ry, p.rz);
    pile.add(mesh);
    return mesh;
  });
}

function draw(size, { color, base = true, lid = true, pile = null }) {
  const r = setup();
  r.renderer.setSize(size, size, false);
  if (color) r.base.material.color.set(color);
  r.base.visible = base;
  r.lid.visible = lid;
  fillPile(pile);
  r.renderer.render(r.scene, r.cam);
  r.pile.clear();
  return r.renderer.domElement;
}
const once = (k, make) => {
  if (!cache.has(k)) cache.set(k, make());
  return cache.get(k);
};

// the clear lid (the same for every capsule) and a base with or without the model's pile
export const lidSrc = (size = BIG) => once(`lid|${size}`, () => draw(size, { lid: true, base: false }).toDataURL());
export const baseSrc = (color, m = null, size = BIG) =>
  once(`base|${color}|${m ? m.id : ''}|${size}`, () => draw(size, { color, lid: false, pile: m }).toDataURL());

// A small capsule for inside a machine: plain base + the pile painted flat in 2D + the lid.
export function ballSrc(color, m) {
  return once(`ball|${color}|${m.id}`, () => {
    const cv = document.createElement('canvas');
    cv.width = cv.height = SMALL;
    const g = cv.getContext('2d');
    // the base and lid pictures are drawn straight from the renderer's canvas, no waiting for images
    g.drawImage(draw(SMALL, { color, lid: false }), 0, 0);
    const { cam } = setup();
    const at = (x, y, z) => {
      const v = new THREE.Vector3(x, y, z).project(cam);
      return [(v.x + 1) / 2 * SMALL, (1 - v.y) / 2 * SMALL, v.z];
    };
    // only above the base's front rim (the pile sits inside the cup)
    const rim = 0.4, e = 0.47;
    const L = at(-e, rim, e), F = at(e, rim, e), Rt = at(e, rim, -e), B = at(-e, rim, -e);
    g.save();
    g.beginPath();
    g.moveTo(B[0], 0); g.lineTo(B[0], B[1]); g.lineTo(L[0], L[1]); g.lineTo(F[0], F[1]); g.lineTo(Rt[0], Rt[1]); g.lineTo(Rt[0], 0);
    g.closePath();
    g.clip();
    const size = (at(CUBE / 2, 0.45, 0)[0] - at(-CUBE / 2, 0.45, 0)[0]) * 1.15;
    const cubes = pileOf(m).map((p) => ({ p, s: at(p.x, p.y, p.z) })).sort((a, b) => b.s[2] - a.s[2]); // far ones first
    for (const { p, s: [x, y] } of cubes) {
      const c = '#' + COLORS[p.c].hex.toString(16).padStart(6, '0'), q = size / 2;
      const face = (pts, shade) => {
        g.beginPath();
        pts.forEach(([px, py], i) => (i ? g.lineTo(x + px, y + py) : g.moveTo(x + px, y + py)));
        g.closePath();
        g.fillStyle = c;
        g.fill();
        if (shade) { g.fillStyle = shade; g.fill(); }
      };
      face([[0, -q], [q, -q / 2], [0, 0], [-q, -q / 2]], 'rgba(255,255,255,0.18)'); // top
      face([[-q, -q / 2], [0, 0], [0, q], [-q, q / 2]], null); // left
      face([[0, 0], [q, -q / 2], [q, q / 2], [0, q]], 'rgba(20,30,60,0.22)'); // right
    }
    g.restore();
    g.drawImage(draw(SMALL, { lid: true, base: false }), 0, 0);
    return cv.toDataURL();
  });
}

// A capsule element made of its two pieces (so it can open). cls e.g. '.big'. With a model, the model's
// colors are piled inside.
export function capsuleEl(color, cls = '', m = null) {
  return h(`div.gcap${cls}`,
    h('i.gcap-shadow'),
    h('img.gcap-bottom', { src: baseSrc(color, m), alt: '', draggable: 'false' }),
    h('img.gcap-top', { src: lidSrc(), alt: '', draggable: 'false' }));
}

// The big capsule you look at before choosing. You can drag it to turn it, and the cubes tumble inside
// (simple ball physics, only while something moves). play() is the opening, the one big live moment: it
// rattles, then the lid pops off and the cubes burst out. Draws into a plain 2D canvas; the shared 3D scene
// is put back after every use, so nothing is kept while it sits still.
const MID = new THREE.Vector3(0, 0.46, 0); // turn around the capsule's middle
const IN = { x: 0.43, lo: FLOOR, hi: 0.86 }; // the inside: half width, floor, under the lid's top
const BALL = CUBE * 0.48;
export function openingStage(color, m) {
  const px = Math.round(500 * Math.min(2, devicePixelRatio || 1));
  const cv = h('canvas.gcap-live', { width: px, height: px });
  const g = cv.getContext('2d');
  const r = setup();
  const cubes = pileOf(m).map((p) => ({
    p: new THREE.Vector3(p.x, p.y, p.z),
    v: new THREE.Vector3(),
    q: new THREE.Quaternion().setFromEuler(new THREE.Euler(p.rx, p.ry, p.rz)),
  }));
  const turn = new THREE.Quaternion(); // how the capsule is turned
  let meshes = [], raf = 0, live = false;
  const SHAKE = 1000, END = 1700;
  // a wider view than the still pictures, so the cubes have room to fly (the CSS lets it spill over)
  const prep = () => {
    r.cam.zoom = 0.5;
    r.cam.updateProjectionMatrix();
    r.base.material.color.set(color);
    r.base.visible = r.lid.visible = true;
    meshes = fillPile(m);
  };
  const place = () => {
    r.capsule.quaternion.copy(turn);
    r.capsule.position.copy(MID).sub(MID.clone().applyQuaternion(turn));
    cubes.forEach((c, i) => { meshes[i].position.copy(c.p); meshes[i].quaternion.copy(c.q); });
  };
  const show = () => {
    r.renderer.setSize(px, px, false);
    r.renderer.render(r.scene, r.cam);
    g.clearRect(0, 0, px, px);
    g.drawImage(r.renderer.domElement, 0, 0);
  };
  const reset = () => {
    cancelAnimationFrame(raf);
    live = false;
    r.pile.clear();
    r.lid.position.set(0, 0, 0);
    r.lid.rotation.set(0, 0, 0);
    r.lid.material.opacity = 0.3;
    r.capsule.rotation.set(0, 0, 0);
    r.capsule.position.set(0, 0, 0);
    r.cam.zoom = 1;
    r.cam.updateProjectionMatrix();
    r.renderer.setSize(BIG, BIG, false); // don't keep a big drawing buffer around
  };
  prep(); place(); show(); reset();

  // ---- turning it by hand ----
  const tmp = new THREE.Vector3(), w = new THREE.Vector3(), wOld = new THREE.Vector3(), acc = new THREE.Vector3();
  const lastTurn = new THREE.Quaternion();
  let held = false, spin = { x: 0, y: 0 }, calm = 0;
  const step = (dt) => {
    // the capsule's spin, seen from inside it, pushes the cubes around (they lag behind and fly outward)
    const d = turn.clone().multiply(lastTurn.clone().invert());
    const ang = 2 * Math.acos(Math.min(1, Math.abs(d.w)));
    w.set(d.x, d.y, d.z);
    if (w.lengthSq() > 1e-12) w.normalize().multiplyScalar((d.w < 0 ? -ang : ang) / dt);
    else w.set(0, 0, 0);
    w.applyQuaternion(turn.clone().invert());
    acc.copy(w).sub(wOld).divideScalar(dt);
    wOld.copy(w);
    lastTurn.copy(turn);
    const down = new THREE.Vector3(0, -9, 0).applyQuaternion(turn.clone().invert());
    const n = 3, hh = dt / n;
    let fast = 0;
    for (let k = 0; k < n; k++) {
      for (const c of cubes) {
        const rp = tmp.copy(c.p).sub(MID);
        const a = down.clone()
          .sub(new THREE.Vector3().crossVectors(acc, rp))
          .sub(new THREE.Vector3().crossVectors(w, new THREE.Vector3().crossVectors(w, rp)))
          .sub(new THREE.Vector3().crossVectors(w, c.v).multiplyScalar(2));
        c.v.addScaledVector(a, hh).multiplyScalar(0.992);
        c.p.addScaledVector(c.v, hh);
        // the walls, floor and lid
        for (const ax of ['x', 'y', 'z']) {
          const lo = ax === 'y' ? IN.lo + BALL : -IN.x + BALL, hi = ax === 'y' ? IN.hi - BALL : IN.x - BALL;
          if (c.p[ax] < lo || c.p[ax] > hi) {
            c.p[ax] = Math.min(hi, Math.max(lo, c.p[ax]));
            c.v[ax] *= -0.25;
            for (const o of ['x', 'y', 'z']) if (o !== ax) c.v[o] *= 0.9; // a little friction
          }
        }
      }
      // cubes push each other apart (as balls, close enough at this size), a few passes so stacks hold up
      for (let pass = 0; pass < 3; pass++) for (let i = 0; i < cubes.length; i++) for (let j = i + 1; j < cubes.length; j++) {
        const A = cubes[i], B = cubes[j];
        tmp.copy(A.p).sub(B.p);
        const dist = tmp.length();
        if (dist >= 2 * BALL || dist < 1e-6) continue;
        tmp.divideScalar(dist);
        const push = (2 * BALL - dist) / 2;
        A.p.addScaledVector(tmp, push);
        B.p.addScaledVector(tmp, -push);
        const vn = new THREE.Vector3().subVectors(A.v, B.v).dot(tmp);
        if (vn < 0) { A.v.addScaledVector(tmp, -vn * 0.6); B.v.addScaledVector(tmp, vn * 0.6); }
        // grip: touching cubes slide less against each other, so they heap instead of rolling flat
        const rel = new THREE.Vector3().subVectors(A.v, B.v).multiplyScalar(0.04);
        A.v.sub(rel); B.v.add(rel);
      }
    }
    for (const c of cubes) {
      const sp = c.v.length();
      fast = Math.max(fast, sp);
      if (sp > 0.05) c.q.premultiply(new THREE.Quaternion().setFromAxisAngle(tmp.set(c.v.z, 0, -c.v.x).normalize(), (sp * dt) / BALL));
    }
    return fast;
  };
  const tick = () => {
    const dt = 1 / 60;
    if (held) {
      turn.premultiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(spin.y, spin.x, 0)));
      spin.x = spin.y = 0;
    } else {
      turn.slerp(new THREE.Quaternion(), 0.06); // settles back upright when you let go
    }
    const fast = step(dt);
    place();
    show();
    const upright = 1 - Math.abs(turn.w) < 1e-5;
    calm = !held && upright && fast < 0.08 ? calm + 1 : 0;
    if (calm > 20) {
      turn.identity();
      for (const c of cubes) c.v.set(0, 0, 0);
      place(); show(); reset();
      return;
    }
    raf = requestAnimationFrame(tick);
  };
  const wake = () => {
    if (live) return;
    live = true;
    prep();
    lastTurn.copy(turn);
    wOld.set(0, 0, 0);
    raf = requestAnimationFrame(tick);
  };
  const grab = (el) => {
    el.style.touchAction = 'none';
    let x0 = 0, y0 = 0;
    el.addEventListener('pointerdown', (e) => {
      held = true;
      x0 = e.clientX; y0 = e.clientY;
      el.setPointerCapture(e.pointerId);
      wake();
    });
    el.addEventListener('pointermove', (e) => {
      if (!held) return;
      spin.x += (e.clientX - x0) * 0.012;
      spin.y += (e.clientY - y0) * 0.012;
      x0 = e.clientX; y0 = e.clientY;
    });
    const up = () => { held = false; };
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
  };

  // ---- the opening ----
  const play = () => {
    held = false;
    cancelAnimationFrame(raf);
    turn.identity();
    if (!live) prep();
    live = true;
    place();
    const homes = cubes.map((c) => c.p.clone());
    const t0 = performance.now();
    let popped = false;
    const frame = (now) => {
      const t = now - t0;
      if (t < SHAKE) {
        const k = Math.sin((t / SHAKE) * Math.PI); // rattle builds and settles
        r.capsule.rotation.z = Math.sin(t / 28) * 0.12 * k;
        r.capsule.position.x = Math.sin(t / 37) * 0.04 * k;
        meshes.forEach((mesh, i) => { const o = homes[i]; mesh.position.set(o.x + (Math.random() - 0.5) * 0.03 * k, o.y + Math.abs(Math.sin(t / 45 + o.x * 9)) * 0.06 * k, o.z + (Math.random() - 0.5) * 0.03 * k); });
      } else {
        if (!popped) {
          popped = true;
          r.capsule.rotation.z = 0;
          r.capsule.position.x = 0;
          cubes.forEach((c, i) => c.v.set((homes[i].x + (Math.random() - 0.5) * 0.2) * 5, 2.2 + Math.random() * 2.2, (homes[i].z + (Math.random() - 0.5) * 0.2) * 5));
        }
        const dt = 1 / 60, u = (t - SHAKE) / (END - SHAKE);
        r.lid.position.y += 0.05;
        r.lid.rotation.z -= 0.04;
        r.lid.material.opacity = 0.3 * Math.max(0, 1 - u * 2);
        cubes.forEach((c, i) => {
          c.v.y -= 9 * dt;
          meshes[i].position.addScaledVector(c.v, dt);
          meshes[i].rotation.x += 0.15;
          meshes[i].rotation.z += 0.1;
        });
      }
      show();
      if (t < END && cv.isConnected) raf = requestAnimationFrame(frame);
      else reset();
    };
    raf = requestAnimationFrame(frame);
  };
  return { el: cv, grab, play, stop: reset, popAt: SHAKE, endAt: END };
}
