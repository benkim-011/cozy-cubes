// The 3D build view: draws the model, the target squares and the palette cubes,
// and turns touches into "turn the model", "zoom" and "place a cube".
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { COLORS } from '../colors.js';
import { key, unkey } from '../models/voxel.js';
import { DIRS } from './board.js';
import * as fx from './fx.js';

const TAP_SLOP = 9; // pixels a finger may wander and still count as a tap
const THROW_MS = 340;
const SPREAD_MS = 200;
const HIDDEN_GROW_MS = 520;

const easeOutBack = (t) => 1 + 2.2 * (t - 1) ** 3 + 1.2 * (t - 1) ** 2;
const easeOut = (t) => 1 - (1 - t) ** 3;

function roundedRect(size, r) {
  const s = new THREE.Shape();
  const h = size / 2;
  s.moveTo(-h + r, -h);
  s.lineTo(h - r, -h);
  s.quadraticCurveTo(h, -h, h, -h + r);
  s.lineTo(h, h - r);
  s.quadraticCurveTo(h, h, h - r, h);
  s.lineTo(-h + r, h);
  s.quadraticCurveTo(-h, h, -h, h - r);
  s.lineTo(-h, -h + r);
  s.quadraticCurveTo(-h, -h, -h + r, -h);
  return new THREE.ShapeGeometry(s, 4);
}

export class BuildView {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.scene = new THREE.Scene();
    this.baseFov = 32;
    this.camera = new THREE.PerspectiveCamera(this.baseFov, 1, 0.1, 500);
    this.addLights(this.scene);
    this.pivot = new THREE.Group(); // the thing the player turns
    this.content = new THREE.Group(); // the model, offset so its middle sits on the pivot
    this.pivot.add(this.content);
    this.scene.add(this.pivot);

    // Palette cubes live in their own flat scene drawn on top.
    this.hudScene = new THREE.Scene();
    this.hudCam = new THREE.OrthographicCamera(0, 1, 0, -1, -500, 500);
    this.addLights(this.hudScene, true);
    this.hudCubes = new Map();

    this.cubeGeo = new RoundedBoxGeometry(1, 1, 1, 3, 0.13);
    this.mats = {};
    this.markGeo = roundedRect(0.5, 0.1);
    this.frameGeo = roundedRect(0.74, 0.16);
    this.frameMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.92 });
    this.markMats = {};
    this.ghostMat = new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0.5, roughness: 0.4, depthWrite: false });
    this.ghost = new THREE.Mesh(this.cubeGeo, this.ghostMat);
    this.ghost.visible = false;
    this.content.add(this.ghost);
    this.eraseMat = new THREE.MeshBasicMaterial({ color: 0xff5a6e, transparent: true, opacity: 0.35, depthWrite: false });
    this.eraseBox = new THREE.Mesh(new THREE.BoxGeometry(1.06, 1.06, 1.06), this.eraseMat);
    this.eraseBox.visible = false;
    this.content.add(this.eraseBox);

    this.meshes = new Map(); // cube key -> mesh
    this.markers = []; // { obj, hit, t }
    this.anims = [];
    this.zoom = 1;
    this.spin = new THREE.Vector3(); // momentum: axis * radians per ms
    this.brush = null;
    this.tool = 'add';
    this.insets = { top: 90, bottom: 170 };
    this.raycaster = new THREE.Raycaster();
    this.pointers = new Map();
    this.active = false;
    this.celebrating = false;
    this.handlers = {};

    this.bindInput();
    this.loop = this.loop.bind(this);
    addEventListener('resize', () => this.resize());
  }

  on(name, fn) {
    this.handlers[name] = fn;
  }
  emit(name, ...a) {
    this.handlers[name] && this.handlers[name](...a);
  }

  addLights(scene, hud = false) {
    scene.add(new THREE.HemisphereLight(0xeaf6ff, 0xffe6d6, hud ? 1.6 : 1.45));
    const sun = new THREE.DirectionalLight(0xffffff, hud ? 1.5 : 1.7);
    sun.position.set(-3, 6, 5);
    scene.add(sun);
    const fill = new THREE.DirectionalLight(0xcfe8ff, 0.5);
    fill.position.set(4, -2, 3);
    scene.add(fill);
  }

  mat(color) {
    if (!this.mats[color]) this.mats[color] = new THREE.MeshStandardMaterial({ color: COLORS[color].hex, roughness: 0.55, metalness: 0 });
    return this.mats[color];
  }
  markMat(color) {
    if (!this.markMats[color]) this.markMats[color] = new THREE.MeshBasicMaterial({ color: COLORS[color].hex });
    return this.markMats[color];
  }

  // ---------- loading ----------

  // mode 'puzzle': board is a PuzzleBoard. mode 'free': board is a FreeBoard.
  load(board, mode) {
    this.board = board;
    this.mode = mode;
    this.celebrating = false;
    this.showOff = false;
    for (const m of this.meshes.values()) this.content.remove(m);
    this.meshes.clear();
    this.clearMarkers();
    this.anims = [];
    this.spin.set(0, 0, 0);
    const shown = mode === 'puzzle' ? board.placed : board.cubes.keys();
    for (const k of shown) this.addCube(k, mode === 'puzzle' ? board.cubes.get(k) : board.cubes.get(k));
    this.frame(mode === 'puzzle' ? [...board.cubes.keys()] : [...board.cubes.keys()], true);
    this.pivot.quaternion.setFromEuler(new THREE.Euler(0.42, -0.62, 0, 'XYZ'));
    this.zoom = 1;
    this.refreshMarkers();
    this.resize();
  }

  // Centre and fit the camera on a set of cube keys.
  frame(keys, instant) {
    const pts = keys.map(unkey);
    const lo = [0, 1, 2].map((i) => Math.min(...pts.map((p) => p[i])));
    const hi = [0, 1, 2].map((i) => Math.max(...pts.map((p) => p[i])));
    const centre = new THREE.Vector3((lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2);
    let r = 0;
    for (const p of pts) r = Math.max(r, centre.distanceTo(new THREE.Vector3(...p)));
    const radius = Math.max(r + 0.9, this.mode === 'free' ? 4.5 : 2.2);
    if (instant) {
      this.radius = radius;
      this.content.position.copy(centre).multiplyScalar(-1);
    } else {
      this.tween(this.content.position, centre.clone().multiplyScalar(-1), 350);
      this.tweenRadius(radius);
    }
  }

  tweenRadius(to) {
    const from = this.radius;
    const t0 = performance.now();
    this.anims.push((now) => {
      const t = Math.min(1, (now - t0) / 400);
      this.radius = from + (to - from) * easeOut(t);
      return t < 1;
    });
  }

  // Free build: when the build grows past the view, widen the view a little (never re-centre by itself).
  growView(k) {
    const p = new THREE.Vector3(...unkey(k)).add(this.content.position);
    const need = p.length() + 1.2;
    if (need > this.radius) this.tweenRadius(need);
  }

  tween(vec, to, ms) {
    const from = vec.clone();
    const t0 = performance.now();
    this.anims.push((now) => {
      const t = Math.min(1, (now - t0) / ms);
      vec.lerpVectors(from, to, easeOut(t));
      return t < 1;
    });
  }

  addCube(k, color) {
    const m = new THREE.Mesh(this.cubeGeo, this.mat(color));
    m.position.set(...unkey(k));
    m.userData.key = k;
    this.content.add(m);
    this.meshes.set(k, m);
    return m;
  }

  // ---------- target squares ----------

  clearMarkers() {
    for (const mk of this.markers) this.content.remove(mk.obj);
    this.markers = [];
  }

  makeMarker(t) {
    const g = new THREE.Group();
    const frame = new THREE.Mesh(this.frameGeo, this.frameMat);
    const mark = new THREE.Mesh(this.markGeo, this.markMat(t.color));
    mark.position.z = 0.004;
    g.add(frame, mark);
    const [x, y, z] = unkey(t.from);
    const [dx, dy, dz] = t.dir;
    g.position.set(x + dx * 0.505, y + dy * 0.505, z + dz * 0.505);
    g.lookAt(g.position.clone().add(new THREE.Vector3(dx, dy, dz)));
    frame.userData.target = t;
    mark.userData.target = t;
    this.content.add(g);
    return { obj: g, target: t, pulse: Math.random() * 6 };
  }

  refreshMarkers() {
    this.clearMarkers();
    if (this.mode !== 'puzzle') return;
    for (const t of this.board.targets()) this.markers.push(this.makeMarker(t));
  }

  // After a placement: drop markers that point at filled cubes, spread new ones from the new cubes.
  updateMarkersAfter(newKeys, delayMs) {
    const keep = [];
    for (const mk of this.markers) {
      if (this.board.placed.has(mk.target.to)) this.content.remove(mk.obj);
      else keep.push(mk);
    }
    this.markers = keep;
    const t0 = performance.now() + delayMs;
    for (const k of newKeys) {
      for (const t of this.board.targetsFrom(k)) {
        const mk = this.makeMarker(t);
        mk.obj.scale.setScalar(0.001);
        this.markers.push(mk);
        this.anims.push((now) => {
          const p = Math.max(0, Math.min(1, (now - t0) / SPREAD_MS));
          mk.obj.scale.setScalar(Math.max(0.001, easeOutBack(p)));
          return p < 1;
        });
      }
    }
  }

  // ---------- palette (3D cubes drawn over the HTML palette strip) ----------

  setPalette(items, stripEl) {
    for (const m of this.hudCubes.values()) this.hudScene.remove(m);
    this.hudCubes.clear();
    this.stripEl = stripEl;
    for (const it of items) {
      if (!it.color) continue;
      const m = new THREE.Mesh(this.cubeGeo, this.mat(it.color));
      m.userData = { el: it.el, color: it.color, lift: 0, spin: 0, wiggle: 0 };
      this.hudScene.add(m);
      this.hudCubes.set(it.color, m);
    }
  }
  setBrush(color) {
    this.brush = color;
    this.tool = 'add';
  }
  setTool(tool) {
    this.tool = tool;
    if (tool === 'erase') this.brush = null;
  }
  wiggle(color) {
    const m = this.hudCubes.get(color);
    if (m) m.userData.wiggle = 1;
  }
  setDimmed(color, dim) {
    const m = this.hudCubes.get(color);
    if (m) m.visible = !dim;
  }

  // ---------- input ----------

  bindInput() {
    const c = this.canvas;
    c.addEventListener('contextmenu', (e) => e.preventDefault());
    c.addEventListener('wheel', (e) => {
      e.preventDefault();
      this.setZoom(this.zoom * Math.exp(e.deltaY * 0.0012));
    }, { passive: false });
    c.addEventListener('pointerdown', (e) => this.down(e));
    c.addEventListener('pointermove', (e) => this.move(e));
    c.addEventListener('pointerup', (e) => this.up(e));
    c.addEventListener('pointercancel', (e) => this.up(e, true));
  }

  setZoom(z) {
    this.zoom = Math.min(2.4, Math.max(0.3, z));
  }

  down(e) {
    if (!this.active) return;
    try {
      this.canvas.setPointerCapture(e.pointerId);
    } catch {}
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    this.spin.set(0, 0, 0);
    if (this.pointers.size === 2) {
      this.cancelPress();
      const [a, b] = [...this.pointers.values()];
      this.pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), zoom: this.zoom };
      return;
    }
    if (this.pointers.size > 2) return;
    this.press = { x: e.clientX, y: e.clientY, lastX: e.clientX, lastY: e.clientY, lastT: performance.now(), dragging: false, pick: this.pick(e.clientX, e.clientY) };
    this.showPress(this.press.pick);
  }

  move(e) {
    if (!this.pointers.has(e.pointerId)) return;
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (this.pinch && this.pointers.size === 2) {
      const [a, b] = [...this.pointers.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      this.setZoom(this.pinch.zoom * (this.pinch.d / Math.max(d, 1)));
      return;
    }
    const p = this.press;
    if (!p) return;
    if (!p.dragging && Math.hypot(e.clientX - p.x, e.clientY - p.y) > TAP_SLOP) {
      p.dragging = true;
      this.hideGhost();
      p.lastX = p.x; // count the slop as part of the turn so it doesn't jump
      p.lastY = p.y;
    }
    if (p.dragging) {
      const now = performance.now();
      const dx = e.clientX - p.lastX, dy = e.clientY - p.lastY;
      const dt = Math.max(1, now - p.lastT);
      const angle = this.turn(dx, dy);
      if (angle) {
        const v = this.lastAxis.clone().multiplyScalar(angle / dt);
        p.vel = p.vel ? p.vel.lerp(v, 0.5) : v;
      }
      p.lastX = e.clientX;
      p.lastY = e.clientY;
      p.lastT = now;
    }
  }

  up(e, cancelled) {
    if (!this.pointers.has(e.pointerId)) return;
    this.pointers.delete(e.pointerId);
    if (this.pinch) {
      if (this.pointers.size < 2) this.pinch = null;
      this.press = null;
      return;
    }
    const p = this.press;
    this.press = null;
    this.hideGhost();
    if (!p || cancelled) return;
    if (p.dragging) {
      // Keep turning a little after letting go, unless the finger stopped first.
      if (p.vel && performance.now() - p.lastT < 80) this.spin.copy(p.vel).clampLength(0, 0.006);
      return;
    }
    this.tap(p.pick);
  }

  // Turn the model like an object in your hand: the drag direction rolls it around
  // the axis at right angles to the drag, in screen space.
  turn(dx, dy) {
    const len = Math.hypot(dx, dy);
    if (!len) return 0;
    const axis = new THREE.Vector3(dy, dx, 0).normalize();
    const angle = len * 0.0085;
    this.lastAxis = axis;
    this.pivot.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(axis, angle));
    return angle;
  }

  // What is under the finger?
  pick(x, y) {
    const r = this.canvas.getBoundingClientRect();
    const ndc = new THREE.Vector2(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1);
    this.raycaster.setFromCamera(ndc, this.camera);
    const objs = [...this.meshes.values()];
    if (this.mode === 'puzzle') for (const mk of this.markers) objs.push(...mk.obj.children);
    const hits = this.raycaster.intersectObjects(objs, false);
    if (!hits.length) return null;
    const h = hits[0];
    if (this.mode === 'puzzle') {
      const t = h.object.userData.target;
      return t ? { kind: 'target', target: t } : null;
    }
    const k = h.object.userData.key;
    if (!k) return null;
    if (this.tool === 'erase') return { kind: 'erase', key: k };
    const n = h.face.normal; // box faces are axis aligned in the cube's own space
    const [x0, y0, z0] = unkey(k);
    const to = key(x0 + Math.round(n.x), y0 + Math.round(n.y), z0 + Math.round(n.z));
    return { kind: 'face', from: k, to, dir: [Math.round(n.x), Math.round(n.y), Math.round(n.z)] };
  }

  showPress(pick) {
    if (!pick) return;
    if (pick.kind === 'target' && pick.target.color === this.brush) this.showGhost(pick.target.to, this.brush);
    if (pick.kind === 'face' && this.brush && this.board.canPlace(pick.to)) this.showGhost(pick.to, this.brush);
    if (pick.kind === 'erase' && this.board.cubes.size > 1) {
      this.eraseBox.position.set(...unkey(pick.key));
      this.eraseBox.visible = true;
    }
  }
  showGhost(k, color) {
    this.ghost.position.set(...unkey(k));
    this.ghostMat.color.setHex(COLORS[color].hex);
    this.ghost.visible = true;
  }
  hideGhost() {
    this.ghost.visible = false;
    this.eraseBox.visible = false;
  }
  cancelPress() {
    this.press = null;
    this.hideGhost();
  }

  tap(pick) {
    if (!pick) return;
    if (pick.kind === 'target') {
      if (pick.target.color !== this.brush) {
        // Wrong colour never places anything: the colour this square wants gives a little hop.
        this.wiggle(pick.target.color);
        this.emit('hint', pick.target.color);
        return;
      }
      const res = this.board.place(pick.target.to, this.brush);
      if (res) this.afterPlace(pick.target.to, this.brush, res);
    } else if (pick.kind === 'face') {
      if (!this.brush) return;
      const res = this.board.place(pick.to, this.brush);
      if (res) this.afterPlace(pick.to, this.brush, res);
    } else if (pick.kind === 'erase') {
      if (this.board.remove(pick.key)) {
        const m = this.meshes.get(pick.key);
        this.meshes.delete(pick.key);
        const t0 = performance.now();
        this.anims.push((now) => {
          const t = Math.min(1, (now - t0) / 160);
          m.scale.setScalar(1 - t);
          if (t >= 1) this.content.remove(m);
          return t < 1;
        });
        fx.snap(0.7);
        fx.buzz(6);
        this.emit('change');
      }
    }
  }

  afterPlace(k, color, res) {
    this.throwCube(k, color);
    if (this.mode === 'free') this.growView(k);
    this.growHidden(res.hidden);
    this.updateMarkersAfter([k, ...res.hidden], THROW_MS);
    this.emit('placed', { key: k, color, hidden: res.hidden, done: res.done });
    this.emit('change');
    if (res.done) setTimeout(() => this.celebrate(), THROW_MS + 150);
  }

  // The cube flies in from the palette with a little arc and tumble, then lands with a squash.
  throwCube(k, color) {
    const m = this.addCube(k, color);
    const end = m.position.clone();
    const hud = this.hudCubes.get(color);
    let sx = innerWidth / 2, sy = innerHeight - 80;
    if (hud) {
      const r = hud.userData.el.getBoundingClientRect();
      sx = r.left + r.width / 2;
      sy = r.top + r.height / 2;
    }
    const rect = this.canvas.getBoundingClientRect();
    const ndc = new THREE.Vector3(((sx - rect.left) / rect.width) * 2 - 1, -((sy - rect.top) / rect.height) * 2 + 1, 0.5);
    ndc.unproject(this.camera);
    const dir = ndc.sub(this.camera.position).normalize();
    const startWorld = this.camera.position.clone().add(dir.multiplyScalar(this.camera.position.length() * 0.45));
    const spinAxis = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize();
    const t0 = performance.now();
    m.scale.setScalar(0.55);
    const tmp = new THREE.Vector3();
    this.anims.push((now) => {
      const t = Math.min(1, (now - t0) / THROW_MS);
      // start point is fixed in screen space, end point turns with the model
      const endWorld = this.content.localToWorld(end.clone());
      const e = easeOut(t);
      tmp.lerpVectors(startWorld, endWorld, e);
      tmp.y += Math.sin(Math.PI * t) * this.radius * 0.35; // the arc
      m.position.copy(this.content.worldToLocal(tmp.clone()));
      m.quaternion.setFromAxisAngle(spinAxis, (1 - e) * Math.PI * 1.6); // the tumble
      if (t < 1) m.scale.setScalar(0.55 + 0.45 * e);
      else {
        m.position.copy(end);
        m.quaternion.identity();
        m.scale.setScalar(1);
        this.land(m);
      }
      return t < 1;
    });
    fx.buzz(4);
  }

  land(m) {
    fx.snap(1 + (Math.random() - 0.5) * 0.15);
    fx.buzz(10);
    const t0 = performance.now();
    this.anims.push((now) => {
      const t = Math.min(1, (now - t0) / 160);
      const s = 1 + Math.sin(Math.PI * t) * 0.14;
      m.scale.set(s, 2 - s, s);
      if (t >= 1) m.scale.setScalar(1);
      return t < 1;
    });
  }

  // Hidden inside cubes grow in where you can see them, with a label, so nothing appears unexplained.
  growHidden(keys) {
    if (!keys.length) return;
    const t0 = performance.now() + THROW_MS * 0.6;
    const glow = new THREE.Color(0xffffff);
    for (const k of keys) {
      const color = this.board.cubes.get(k);
      const m = this.addCube(k, color);
      const mat = this.mat(color).clone();
      m.material = mat;
      m.scale.setScalar(0.001);
      this.anims.push((now) => {
        const t = Math.max(0, Math.min(1, (now - t0) / HIDDEN_GROW_MS));
        m.scale.setScalar(Math.max(0.001, easeOutBack(t)));
        mat.emissive.copy(glow).multiplyScalar(0.55 * (1 - t));
        if (t >= 1) {
          m.material = this.mat(color);
          mat.dispose();
        }
        return t < 1;
      });
    }
    // label at the middle of the new cubes
    const mid = new THREE.Vector3();
    keys.forEach((k) => mid.add(new THREE.Vector3(...unkey(k))));
    mid.divideScalar(keys.length);
    this.emit('hiddenLabel', { local: mid, count: keys.length, delay: THROW_MS * 0.6 });
  }

  // Screen position of a point in model space (for HTML labels).
  toScreen(local) {
    const p = this.content.localToWorld(local.clone()).project(this.camera);
    const r = this.canvas.getBoundingClientRect();
    return { x: r.left + ((p.x + 1) / 2) * r.width, y: r.top + ((1 - p.y) / 2) * r.height };
  }

  // Finished: swing the model upright to a nice display angle, then slowly turn it.
  celebrate() {
    this.celebrating = true;
    this.clearMarkers();
    this.spin.set(0, 0, 0);
    const from = this.pivot.quaternion.clone();
    const to = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.38, -0.62, 0, 'XYZ'));
    const t0 = performance.now();
    this.showOff = true;
    this.anims.push((now) => {
      const t = Math.min(1, (now - t0) / 900);
      this.pivot.quaternion.slerpQuaternions(from, to, easeOut(t));
      if (t >= 1) this.showOff = false;
      return t < 1;
    });
    const z0 = this.zoom;
    this.anims.push((now) => {
      const t = Math.min(1, (now - t0) / 900);
      this.zoom = z0 + (1 - z0) * easeOut(t);
      return t < 1;
    });
    this.emit('done');
  }

  recentre() {
    const keys = this.mode === 'puzzle' ? [...this.board.cubes.keys()] : [...this.board.cubes.keys()];
    this.frame(keys, false);
    const from = this.zoom;
    const t0 = performance.now();
    this.anims.push((now) => {
      const t = Math.min(1, (now - t0) / 350);
      this.zoom = from + (1 - from) * easeOut(t);
      return t < 1;
    });
  }

  // ---------- frame loop ----------

  // Space taken by the top bar and the palette. Changes glide so the model moves smoothly.
  setInsets(top, bottom) {
    this.insetsTarget = { top, bottom };
    if (!this.running) {
      this.insets = { top, bottom };
      this.resize();
    }
  }

  resize() {
    const w = this.canvas.clientWidth || innerWidth, h = this.canvas.clientHeight || innerHeight;
    this.renderer.setSize(w, h, false);
    this.w = w;
    this.h = h;
    // Shift the picture so the model sits in the middle of the space between the top bar and the palette.
    const s = (this.insets.bottom - this.insets.top) / 2;
    // Shifting is done by drawing a window out of a taller picture; widen the lens to match
    // so the shift doesn't also zoom in.
    const full = h + 2 * Math.abs(s);
    this.camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(this.baseFov / 2)) * (full / h)));
    this.camera.aspect = w / h;
    this.camera.setViewOffset(w, full, 0, s > 0 ? 2 * s : 0, w, h);
    this.camera.updateProjectionMatrix();
    this.hudCam.right = w;
    this.hudCam.bottom = -h;
    this.hudCam.updateProjectionMatrix();
  }

  start() {
    this.active = true;
    if (!this.running) {
      this.running = true;
      this.last = performance.now();
      requestAnimationFrame(this.loop);
    }
  }
  stop() {
    this.active = false;
  }

  loop(now) {
    if (!this.active) {
      this.running = false;
      return;
    }
    requestAnimationFrame(this.loop);
    const dt = Math.min(50, now - this.last);
    this.last = now;

    if (this.insetsTarget) {
      const a = this.insets, b = this.insetsTarget, k = Math.min(1, dt / 120);
      if (Math.abs(a.top - b.top) + Math.abs(a.bottom - b.bottom) > 0.5) {
        this.insets = { top: a.top + (b.top - a.top) * k, bottom: a.bottom + (b.bottom - a.bottom) * k };
        this.resize();
      } else if (a !== b) {
        this.insets = b;
        this.resize();
      }
    }

    // camera distance from zoom and model size
    const usable = Math.max(0.3, (this.h - this.insets.top - this.insets.bottom) / this.h);
    const tanH = Math.tan(THREE.MathUtils.degToRad(this.baseFov / 2));
    const fit = Math.min(usable, (this.w / this.h) * 0.88);
    const dist = (this.radius / (tanH * fit)) * this.zoom;
    this.camera.position.set(0, 0, dist);
    this.camera.lookAt(0, 0, 0);

    // momentum after a flick
    if (this.spin.lengthSq() > 1e-10) {
      const a = this.spin.length() * dt;
      this.pivot.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(this.spin.clone().normalize(), a));
      this.spin.multiplyScalar(Math.pow(0.86, dt / 16));
      if (this.spin.length() < 0.00002) this.spin.set(0, 0, 0);
    }
    if (this.celebrating && !this.press && !this.showOff && this.spin.lengthSq() < 1e-10) {
      // turn around the model's own up axis so it stays upright on display
      const up = new THREE.Vector3(0, 1, 0).applyQuaternion(this.pivot.quaternion);
      this.pivot.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(up, dt * 0.0009));
    }

    // run animations; ones added while running (e.g. a landing squash) are kept for next frame
    const running = this.anims;
    this.anims = [];
    const keep = running.filter((f) => f(now));
    this.anims = keep.concat(this.anims);

    // matching squares breathe gently
    for (const mk of this.markers) {
      if (mk.obj.scale.x < 0.99 && mk.obj.scale.x > 0.002) continue; // still spreading in
      const match = mk.target.color === this.brush;
      mk.obj.scale.setScalar(match ? 1 + Math.sin(now / 260 + mk.pulse) * 0.07 : 0.86);
    }
    if (this.ghost.visible) this.ghostMat.opacity = 0.45 + Math.sin(now / 120) * 0.12;

    this.renderer.autoClear = true;
    this.renderer.setScissorTest(false);
    this.renderer.render(this.scene, this.camera);
    this.renderHud(now, dt);
  }

  renderHud(now, dt) {
    if (!this.stripEl || !this.hudCubes.size) return;
    const strip = this.stripEl.getBoundingClientRect();
    const cr = this.canvas.getBoundingClientRect();
    for (const m of this.hudCubes.values()) {
      const u = m.userData;
      const r = u.el.getBoundingClientRect();
      const sel = this.brush === u.color;
      u.lift += ((sel ? 1 : 0) - u.lift) * Math.min(1, dt / 90);
      u.spin += dt * (sel ? 0.0012 : 0);
      u.wiggle = Math.max(0, u.wiggle - dt / 450);
      const size = Math.min(r.width, 54) * 0.5 * (1 + u.lift * 0.22);
      const hop = Math.sin(u.wiggle * Math.PI * 3) * u.wiggle * 10;
      m.scale.setScalar(size);
      m.position.set(r.left - cr.left + r.width / 2, -(r.top - cr.top + r.height * 0.42 - u.lift * 12 - Math.abs(hop)), 0);
      m.rotation.set(0.5 + Math.sin(now / 900) * 0.04 * u.lift, -0.75 + u.spin, 0);
    }
    const dpr = this.renderer.getPixelRatio();
    this.renderer.autoClear = false;
    this.renderer.clearDepth();
    this.renderer.setScissorTest(true);
    const y = this.h - (strip.bottom - cr.top);
    this.renderer.setScissor(strip.left - cr.left, y, strip.width, strip.height + 30);
    this.renderer.render(this.hudScene, this.hudCam);
    this.renderer.setScissorTest(false);
    void dpr;
  }
}
