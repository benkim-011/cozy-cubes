// The 3D build view. The interaction is ported 1:1 from the original 009 build
// (builds/009-cozy-cubes.html, game object "i7"): same camera, lights, cube size, target squares,
// tap/drag handling, trackball turning, thrown cubes, growing inside cubes and spreading squares.
// Each constant names the original minified constant it came from.
// New in v2: the sky-blue look, the floating palette cubes, free build and the menus around it.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
let HOLE_COLOR = 0x6c3cf5; // hole outline dashes: a friendly violet (read better than coral on pink and cream)
import { applyLook, addLookLights, plastic, paletteMaterial, cubeGeometry, dropGeometry, boxRaycaster, CUBE_SIZE, HIT_BOX, SHADOWS, JOIN_FACES } from './look.js';
import { COLORS } from '../colors.js';
import { key, unkey } from '../models/voxel.js';
import { DIRS, FREE_MAX_CUBES } from './board.js';
import * as fx from './fx.js';
import { fitShape } from '../models/brushes.js';

// ---- constants from the original ----
const CAM_POS = new THREE.Vector3(0, 2.2, 20); // n7: camera position at zoom 1
const CAM_LOOK = new THREE.Vector3(0, -1.2, 0); // r7: camera look-at point at zoom 1
const CAM_FOV = 38; // camera = new PerspectiveCamera(38, ...)
const ZOOM_MIN = 0.45; // t7
const ZOOM_MAX = 1.7 * 2.5; // e7 = 1.7 in the original, times the model's fit. v2: Ben wants to "zoom out a lot more", so 2.5x further out
const FIT_SIZE = 4.8; // fit = max(1, biggest side / 4.8)
const WHEEL_ZOOM = 0.0012; // wheel: zoom *= exp(deltaY * 0.0012)
const DRAG_SLOP = 14; // Wf: pixels before a press becomes a drag
const TAP_SNAP_PX = 70; // VP: a tap snaps to a matching square within 70px
const CARRY_SNAP_PX = 40; // ZP: a carried cube snaps to a matching square within 40px
const CARRY_LIFT_PX = 70; // Zf: a carried cube floats 70px above the finger
const GRAB_RADIUS_PX = 300; // Ad: trackball radius for turning
const TURN_SPEED = 1.3; // Ben: "i want the turn model speed a bit higher" (original 1)
const FLICK_DECAY = 0.0035; // $P: momentum decay in the "flick" turning style
const FLICK_STALE_MS = 80; // no momentum if the finger stopped 80ms before letting go
const SPREAD_MS = 170; // Vf: new squares grow in over 170ms...
const SPREAD_OVERSHOOT = 2.2; // ...with a back-out overshoot of 2.2
const GROW_MS = 220; // Ga: inside cubes grow in over 220ms...
const GROW_DELAY_MS = 180; // ...after waiting 180ms (t starts at -180)
const THROW_MS = 230; // Oa: a thrown cube flies for 230ms
const THROW_DIST = 0.45; // jP: it starts 45% of the way from the camera to its spot
const THROW_ARC = 1.1; // QP: arc height in world units
const THROW_TUMBLE = 1.4; // Sa: starting tumble angles
const SHAPE_GAP_MS = 45; // v2 shape brushes: each cube of the shape is thrown this long after the one before
const THROW_FROM_Y = -0.95; // it starts near the bottom of the screen, under the finger
const CUBE = CUBE_SIZE; // original cubeGeo = BoxGeometry(0.96, ...); v2: 0.985 so cubes nearly touch (look.js)
const MARK = 0.44; // markGeo = PlaneGeometry(0.44, 0.44)
const FRAME = 0.6; // frameGeo = PlaneGeometry(0.6, 0.6)
const FRAME_COLOR = 0xf4f4f4; // frameMat color 16053492
const FACE_OFF = CUBE / 2 + 0.005; // squares sit just above the face (original: 0.485 on a 0.96 cube)
const GHOST_OPACITY = 0.45; // original ghostMats opacity 0.85; v2: Ben wants the preview cube "more translucent"
const GHOST_LERP_TAP = 0.05; // tap ghost glides to its square: 1 - exp(-dt * 0.05)
const CARRY_LERP_FREE = 0.04; // carried cube follows the finger
const CARRY_LERP_SNAP = 0.025; // carried cube glides onto a square
const RECENTRE_LERP = 0.012; // the model glides back to the middle: 1 - exp(-dt * 0.012)
const OCCLUDE_SLACK = 0.45; // a square counts as hidden if a cube is 0.45 nearer than it
const START_EULER = [0.35, -0.6, 0]; // starting angle of the model
const SHOW_TILT = 0.3; // finished: display tilt...
const SHOW_ANGLE = -0.6; // ...and starting turn
const SHOW_LERP = 0.004; // finished: swing to the display angle
const SHOW_SPIN = 7e-4; // finished: slow turn, radians per ms
const START_GUARD_MS = 250; // input ignored for 250ms after a build opens
// Turning style. The original default ("grab") has no momentum; "?turn=flick" adds the original flick momentum.
const TURN_STYLE = new URLSearchParams(location.search).get('turn') === 'flick' ? 'flick' : 'grab';

// Faster drawing (Ben: "do this"): every cube used to be its own mesh, so a big model meant thousands of
// draw requests a frame. Now each cube is an invisible stand-in (CubeSpot) that keeps its spot, color,
// taps and animations exactly as before, and the picture is drawn in batches: all cubes of one color in
// one go (InstancedMesh). In the blocky look each side of a cube is batched separately, so the sides where
// two settled cubes touch are simply left out, as before.
const TMP_M4 = new THREE.Matrix4();
class CubeSpot extends THREE.Object3D {
  constructor(view, material) {
    super();
    this.view = view;
    this.mat = material;
    this.slots = []; // [instanced mesh, index, ...] where this cube is drawn
  }
  get material() {
    return this.mat;
  }
  set material(m) {
    if (m === this.mat) return;
    this.mat = m;
    this.view.cubesDirty = true;
  }
}
// One side of a cube of the given size, facing DIRS[i] (+x, -x, +y, -y, +z, -z).
function sideGeometry(i, size) {
  const n = DIRS[i];
  const a = n.findIndex((v) => v !== 0);
  const [u, v] = [0, 1, 2].filter((j) => j !== a);
  const s = size / 2;
  const corner = (cu, cv) => {
    const p = [0, 0, 0];
    p[a] = n[a] * s;
    p[u] = cu * s;
    p[v] = cv * s;
    return p;
  };
  const quad = [corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1)];
  // wind it so the front faces outwards
  const e1 = new THREE.Vector3().subVectors(new THREE.Vector3(...quad[1]), new THREE.Vector3(...quad[0]));
  const e2 = new THREE.Vector3().subVectors(new THREE.Vector3(...quad[2]), new THREE.Vector3(...quad[0]));
  if (e1.cross(e2).dot(new THREE.Vector3(...n)) < 0) quad.reverse();
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(quad.flat(), 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute([n, n, n, n].flat(), 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  return g;
}

export class BuildView {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
    this.renderer.setClearColor(0x000000, 0); // v2: transparent so the sky-blue page shows through

    this.scene = new THREE.Scene();
    this.addLights(this.scene);
    this.camera = new THREE.PerspectiveCamera(CAM_FOV, innerWidth / innerHeight, 0.1, 1000);
    this.pivot = new THREE.Group(); // the thing the player turns
    this.root = new THREE.Group(); // the model, offset so the built part is centred on the pivot
    this.pivot.add(this.root);
    this.scene.add(this.pivot);

    // v2: palette cubes live in their own flat scene drawn on top.
    // Ben: "theres a bug where the model goes in front of the pallet background when zoomed in. the
    // color palets should always be in front". The palette now has its own see-through canvas, layered
    // above the palette's white card, which itself sits above the model's canvas.
    this.hudCanvas = document.createElement('canvas');
    this.hudCanvas.id = 'hud-stage';
    canvas.after(this.hudCanvas);
    this.hudRenderer = new THREE.WebGLRenderer({ canvas: this.hudCanvas, antialias: true, alpha: true });
    this.hudRenderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
    this.hudRenderer.setClearColor(0x000000, 0);
    this.hudScene = new THREE.Scene();
    this.hudScene.userData.hud = true;
    this.hudCam = new THREE.OrthographicCamera(0, 1, 0, -1, -500, 500);
    addLookLights(this.hudScene, { hud: true });
    applyLook(this.renderer, this.scene); // v2 glossy plastic look (look.js)
    applyLook(this.hudRenderer, this.hudScene);
    this.hudCubes = new Map();

    this.cubeGeo = cubeGeometry(CUBE); // v2: the original box with a tiny glossy bevel (look.js)
    this.hudGeo = cubeGeometry(0.985, 'gloss'); // palette cubes always keep the glossy game look
    this.dropGeo = dropGeometry(); // Paint tool: the palette cubes turn into paint drops
    this.paletteShape = 'cube';
    this.hudMats = {};
    this.boxRaycast = boxRaycaster(HIT_BOX); // ...but taps still hit the exact original 0.96 box
    this.markGeo = new THREE.PlaneGeometry(MARK, MARK);
    this.frameGeo = new THREE.PlaneGeometry(FRAME, FRAME);
    this.frameMat = new THREE.MeshBasicMaterial({ color: FRAME_COLOR, side: THREE.DoubleSide, toneMapped: false });
    this.xGeo = new THREE.PlaneGeometry(0.62, 0.12); // one bar of the red X on a wrong cube
    this.xMat = new THREE.MeshBasicMaterial({ color: 0xe8333f, side: THREE.DoubleSide, toneMapped: false });
    // A trapped wrong cube: a red X in a white ring that shows through the cubes in front of it.
    const xc = document.createElement('canvas');
    xc.width = xc.height = 128;
    const g2 = xc.getContext('2d');
    g2.lineCap = 'round';
    g2.fillStyle = 'rgba(255,255,255,0.92)';
    g2.beginPath(); g2.arc(64, 64, 58, 0, Math.PI * 2); g2.fill();
    g2.strokeStyle = '#e8333f'; g2.lineWidth = 9;
    g2.beginPath(); g2.arc(64, 64, 52, 0, Math.PI * 2); g2.stroke();
    g2.lineWidth = 16;
    g2.beginPath(); g2.moveTo(40, 40); g2.lineTo(88, 88); g2.moveTo(88, 40); g2.lineTo(40, 88); g2.stroke();
    const xTex = new THREE.CanvasTexture(xc);
    xTex.colorSpace = THREE.SRGBColorSpace;
    this.xRayMat = new THREE.SpriteMaterial({ map: xTex, depthTest: false, depthWrite: false, transparent: true, toneMapped: false });
    // A hole (an empty spot of the model that got covered or can't be seen any more). Ben: "can you maybe
    // make a dotted outline of the missing cubes instead?" ... "not dotted, can you make it more line
    // dotted?" A dashed outline of the missing cube (each of its 12 edges as 4 short dashes), shown
    // through the cubes in front, still (no animation). Dark dashes on slightly wider light ones, so they
    // read on every color. Dashes are thin bars, because WebGL lines are only one pixel wide.
    const dashes = (w, pad = 0) => {
      const parts = [];
      const E = 0.5, len = 0.15;
      for (const a of [-E, E]) for (const b of [-E, E]) for (const c of [-0.375, -0.125, 0.125, 0.375]) {
        for (const [pos, size] of [[[c, a, b], [len, w, w]], [[a, c, b], [w, len, w]], [[a, b, c], [w, w, len]]]) {
          const g = new THREE.BoxGeometry(size[0] + pad, size[1] + pad, size[2] + pad);
          g.translate(...pos);
          parts.push(g);
        }
      }
      return mergeGeometries(parts);
    };
    // Ben: "its too thick ... the white outlines around the dashes are too thick. and the black color
    // doesn't match the playful atmosphere": thin violet dashes with a hairline light rim.
    this.holeDark = { geo: dashes(0.034), mat: new THREE.MeshBasicMaterial({ color: HOLE_COLOR, depthTest: false, depthWrite: false, transparent: true, toneMapped: false }) };
    this.holeLight = { geo: dashes(0.034, 0.018), mat: new THREE.MeshBasicMaterial({ color: 0xffffff, depthTest: false, depthWrite: false, transparent: true, opacity: 0.95, toneMapped: false }) };
    this.mats = {};
    this.markMats = {};
    this.ghostMats = {};
    this.eraseGeo = new THREE.BoxGeometry(1.06, 1.06, 1.06);
    this.eraseMat = new THREE.MeshBasicMaterial({ color: 0xff5a6e, transparent: true, opacity: 0.35, depthWrite: false });

    this.meshes = new Map(); // key -> CubeSpot
    // what a batch draws: a whole cube (glossy look) or one side of a cube (blocky look, sides join up)
    this.cubeParts = JOIN_FACES ? DIRS.map((dir, i) => ({ geo: sideGeometry(i, CUBE), dir })) : [{ geo: this.cubeGeo, dir: null }];
    this.batches = new Map(); // material -> [InstancedMesh per part]
    this.batchGroup = new THREE.Group();
    this.cubesDirty = true;
    this.cubesSig = '';
    this.markers = [];
    this.spreading = [];
    this.pressing = [];
    this.growing = [];
    this.fades = [];
    this.held = null;
    this.zoom = 1;
    this.fit = 1;
    this.pan = new THREE.Vector3();
    this.spinVel = null;
    this.showing = null;
    this.brush = null;
    this.shape = null; // a shape brush's cubes (brushes.js), or null for one cube at a time
    this.tool = 'add';
    this.raycaster = new THREE.Raycaster();
    this.active = false;
    this.handlers = {};

    this.bindInput();
    this.loop = this.loop.bind(this);
    addEventListener('resize', () => this.resize());
    this.resize();
  }

  on(name, fn) {
    this.handlers[name] = fn;
  }
  emit(name, ...a) {
    this.handlers[name] && this.handlers[name](...a);
  }

  // Original: HemisphereLight(0xffffff, 0x8a8a8a, 1.6) + DirectionalLight(0xffffff, 1.4) at (4, 8, 6).
  // v2: same lights, toned down to sit with the glossy room reflection (look.js).
  addLights(scene) {
    addLookLights(scene);
  }

  // Original materials: MeshLambertMaterial cubes, MeshBasicMaterial double-sided squares, 85% ghost.
  // v2: cubes are glossy plastic (Ben: "a bit of gloss"); squares stay flat and untoned so their colors match.
  mat(c) {
    return this.mats[c] || (this.mats[c] = plastic(COLORS[c].hex));
  }
  hudMat(c) {
    return this.hudMats[c] || (this.hudMats[c] = paletteMaterial(COLORS[c].hex));
  }
  markMat(c) {
    return this.markMats[c] || (this.markMats[c] = new THREE.MeshBasicMaterial({ color: COLORS[c].hex, side: THREE.DoubleSide, toneMapped: false }));
  }
  // The see-through preview cube, with a thin soft outline in its own color so it reads as a preview.
  ghostMesh(c) {
    const mesh = new THREE.Mesh(this.cubeGeo, this.ghostMat(c));
    this.ghostEdges = this.ghostEdges || new THREE.EdgesGeometry(new THREE.BoxGeometry(CUBE, CUBE, CUBE));
    this.ghostLineMats = this.ghostLineMats || {};
    const lm = this.ghostLineMats[c] || (this.ghostLineMats[c] = new THREE.LineBasicMaterial({
      color: new THREE.Color(COLORS[c].hex).multiplyScalar(0.8), transparent: true, opacity: 0.7, depthWrite: false }));
    mesh.add(new THREE.LineSegments(this.ghostEdges, lm));
    return mesh;
  }
  // The add preview: one see-through cube, or a shape brush's whole shape (shapeGhost fills it in).
  ghostGroup(c) {
    const g = new THREE.Group();
    g.userData.ghost = '';
    g.add(this.ghostMesh(c));
    return g;
  }
  shapeGhost(h) {
    const g = h.mesh;
    const sig = h.cells.join(' ');
    if (!g.userData || g.userData.ghost === undefined || g.userData.ghost === sig || !h.cells.length) return;
    g.userData.ghost = sig;
    g.clear();
    const [x0, y0, z0] = unkey(h.snap.to);
    for (const k of h.cells) {
      const [x, y, z] = unkey(k);
      const m = this.ghostMesh(h.color);
      m.position.set(x - x0, y - y0, z - z0);
      g.add(m);
    }
  }
  paintMat(c) {
    this.paintMats = this.paintMats || {};
    return this.paintMats[c] || (this.paintMats[c] = new THREE.MeshBasicMaterial({ color: COLORS[c].hex, transparent: true, opacity: 0.5, depthWrite: false, toneMapped: false }));
  }
  ghostMat(c) {
    return this.ghostMats[c] || (this.ghostMats[c] = plastic(COLORS[c].hex, { transparent: true, opacity: GHOST_OPACITY, depthWrite: false, clearcoat: 0.25, roughness: 0.5 }));
  }

  // ---------- loading (original startBuild) ----------

  load(board, mode) {
    this.board = board;
    this.mode = mode;
    this.root.clear();
    this.dropHeld();
    this.clearBatches();
    this.meshes = new Map();
    this.markers = [];
    this.spreading = [];
    this.pressing = [];
    this.growing = [];
    this.fades = [];
    this.ended = false;
    this.showing = null;
    this.showFrame = null;
    this.spinVel = null;
    this.startedAt = performance.now();
    this.measureFit();
    this.pan = new THREE.Vector3();
    this.setZoom(1);
    this.pivot.position.set(0, 0, 0);
    this.pivot.quaternion.setFromEuler(new THREE.Euler(...START_EULER, 'XYZ'));
    this.recentre(this.builtKeys(), false);
    for (const k of this.builtKeys()) this.addCube(k);
    this.refreshMarkers();
    this.resize();
  }

  // Cubes that are on the model right now.
  builtKeys() {
    return this.mode === 'puzzle' ? [...this.board.placed, ...this.board.wrong.keys()] : [...this.board.cubes.keys()];
  }

  addCube(k) {
    const m = new CubeSpot(this, this.mat(this.board.colorAt(k)));
    m.position.set(...unkey(k));
    m.userData.key = k;
    m.raycast = this.boxRaycast; // taps hit the stand-in's exact box, as before
    this.root.add(m);
    this.meshes.set(k, m);
    this.cubesDirty = true;
    return m;
  }

  // ---------- batched drawing ----------

  clearBatches() {
    for (const list of this.batches.values()) for (const im of list) if (im) im.dispose();
    this.batches = new Map();
    this.batchGroup = new THREE.Group();
    this.root.add(this.batchGroup);
    this.cubesDirty = true;
  }

  // The batch for one material and part, with room for at least n cubes.
  batch(mat, pi, n) {
    let list = this.batches.get(mat);
    if (!list) this.batches.set(mat, (list = []));
    let im = list[pi];
    if (im && im.instanceMatrix.count >= n) return im;
    let cap = 16;
    while (cap < n) cap *= 2;
    if (im) {
      this.batchGroup.remove(im);
      im.dispose();
    }
    im = new THREE.InstancedMesh(this.cubeParts[pi].geo, mat, cap);
    im.frustumCulled = false;
    im.raycast = () => {}; // taps go to the stand-ins
    if (SHADOWS) im.castShadow = im.receiveShadow = true; // blocky look: cubes shade each other
    this.batchGroup.add(im);
    list[pi] = im;
    return im;
  }

  // A cube counts as settled when it sits still at its own spot, full size.
  settled(m, k) {
    if (!m || m.scale.x < 0.999) return false;
    const [x, y, z] = unkey(k);
    return Math.abs(m.position.x - x) + Math.abs(m.position.y - y) + Math.abs(m.position.z - z) < 1e-3 && m.quaternion.w > 0.99999;
  }

  // Once a frame, after the animations moved: rebuild the batches when cubes came, went, changed color or
  // stopped moving; otherwise only update the cubes that are flying in, growing or fading out.
  drawCubes() {
    const sig = `${this.meshes.size}:${this.pressing.length}:${this.growing.length}:${this.fades.length}`;
    if (sig !== this.cubesSig) (this.cubesSig = sig), (this.cubesDirty = true);
    if (!this.cubesDirty) {
      const moved = new Set();
      for (const list of [this.pressing, this.growing, this.fades]) for (const o of list) {
        const m = o.m;
        if (!m.slots) continue;
        m.updateMatrix();
        for (let i = 0; i < m.slots.length; i += 2) {
          m.slots[i].setMatrixAt(m.slots[i + 1], m.matrix);
          moved.add(m.slots[i]);
        }
      }
      for (const im of moved) im.instanceMatrix.needsUpdate = true;
      return;
    }
    this.cubesDirty = false;
    const still = new Set();
    for (const [k, m] of this.meshes) if (this.settled(m, k)) still.add(k);
    const lists = new Map(); // material -> [cubes per part]
    const draw = (m, k) => {
      m.updateMatrix();
      m.slots = [];
      let per = lists.get(m.mat);
      if (!per) lists.set(m.mat, (per = this.cubeParts.map(() => [])));
      const sits = still.has(k) && this.meshes.get(k) === m;
      const [x, y, z] = unkey(k);
      this.cubeParts.forEach((p, pi) => {
        if (p.dir && sits && still.has(key(x + p.dir[0], y + p.dir[1], z + p.dir[2]))) return; // touching side: not drawn
        per[pi].push(m);
      });
    };
    for (const [k, m] of this.meshes) draw(m, k);
    for (const o of this.fades) draw(o.m, o.m.userData.key);
    for (const mat of new Set([...this.batches.keys(), ...lists.keys()])) {
      const per = lists.get(mat);
      this.cubeParts.forEach((_, pi) => {
        const cubes = per ? per[pi] : [];
        if (!cubes.length && !(this.batches.get(mat) || [])[pi]) return;
        const im = this.batch(mat, pi, cubes.length);
        im.count = cubes.length;
        cubes.forEach((m, i) => {
          im.setMatrixAt(i, m.matrix);
          m.slots.push(im, i);
        });
        im.instanceMatrix.needsUpdate = true;
      });
    }
  }

  // Undo (v2): make the cube meshes match the board again, without moving the camera.
  syncCubes() {
    this.cancelAim();
    this.dropHeld();
    // What should be on screen: every built cube and its shown color (puzzle: placed and wrong cubes).
    const want = new Map(this.builtKeys().map((k) => [k, this.board.colorAt ? this.board.colorAt(k) : this.board.cubes.get(k)]));
    for (const [k, m] of this.meshes) {
      if (!want.has(k)) {
        this.meshes.delete(k);
        this.fades.push({ m, t: 0 });
      }
    }
    for (const [k, c] of want) {
      const m = this.meshes.get(k);
      if (!m) this.growing.push({ m: this.addCube(k), t: GROW_MS * 0.8 });
      else if ((Array.isArray(m.material) ? m.userData.baseMat : m.material) !== this.mat(c)) {
        m.material = this.mat(c);
        this.growing.push({ m, t: GROW_MS * 0.8 });
      }
    }
    if (this.mode === 'free') this.measureFit();
    else this.recentre(this.builtKeys());
    this.refreshMarkers();
  }

  // Original recentre(): centre the built cubes on the pivot; when animated, move the pivot the other way
  // so nothing jumps, then the frame loop glides the pivot back to the middle.
  recentre(keys, animate = true) {
    if (!keys.length) return;
    const pts = keys.map(unkey);
    const mid = (i) => (Math.min(...pts.map((p) => p[i])) + Math.max(...pts.map((p) => p[i]))) / 2;
    const e = new THREE.Vector3(-mid(0), -mid(1), -mid(2));
    if (animate) this.pivot.position.add(this.root.position.clone().sub(e).applyQuaternion(this.pivot.quaternion));
    this.root.position.copy(e);
  }

  // ---------- camera (original placeCamera / panBy / setZoom / resetView) ----------

  // original: fit = max(1, biggest side / 4.8), measured once at the start.
  // v2: free build re-measures as the build grows, so the zoom-out limit grows with it.
  measureFit() {
    const pts = [...this.board.cubes.keys()].map(unkey);
    const span = (i) => Math.max(...pts.map((p) => p[i])) - Math.min(...pts.map((p) => p[i])) + 1;
    this.fit = Math.max(1, Math.max(span(0), span(1), span(2)) / FIT_SIZE);
  }

  placeCamera() {
    this.camera.position.copy(CAM_POS).multiplyScalar(this.zoom).add(this.pan);
    this.camera.lookAt(CAM_LOOK.clone().multiplyScalar(this.zoom).add(this.pan));
  }
  panBy(dx, dy) {
    const perPx = (2 * this.camera.position.distanceTo(this.pivot.getWorldPosition(new THREE.Vector3())) * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2))) / innerHeight;
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(this.camera.quaternion);
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(this.camera.quaternion);
    this.pan.addScaledVector(right, -dx * perPx).addScaledVector(up, dy * perPx);
    this.placeCamera();
  }
  setZoom(z) {
    this.zoom = Math.max(ZOOM_MIN, Math.min(ZOOM_MAX * (this.fit || 1), z));
    this.placeCamera();
  }
  // Ben: "when the model is completed the card that comes out covers the model a bit ... i can see the whole
  // model without having to shrink or move it up." The finished model is framed in the screen space between
  // `top` and `bottom` (the top bar and the reveal card): far enough back that it fits there whichever way it
  // turns, and moved up so its middle sits in the middle of that space. Pass nothing to go back to normal.
  frameAbove(top, bottom) {
    this.showFrame = null;
    if (!(bottom - top > 80)) return;
    const pts = [...this.board.cubes.keys()].map(unkey);
    const span = (i) => Math.max(...pts.map((p) => p[i])) - Math.min(...pts.map((p) => p[i])) + 1;
    // it turns round the upright axis, tilted a little: how far it can reach sideways and up/down
    const side = 0.5 * Math.hypot(span(0), span(2));
    const tall = 0.5 * span(1) * Math.cos(SHOW_TILT) + side * Math.sin(SHOW_TILT);
    const half = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)); // up/down; sideways is half * aspect
    const share = (bottom - top) / innerHeight; // the part of the screen height it may fill
    const dist = 1.1 * Math.max(side / (half * this.camera.aspect * 0.9), tall / (half * share)); // a little margin for perspective
    const zoom = Math.min(ZOOM_MAX * (this.fit || 1), Math.max(ZOOM_MIN, dist / CAM_POS.length()));
    // where the middle of the model lands at that zoom with no pan, then the pan that moves it to the middle of the space
    const saved = { zoom: this.zoom, pan: this.pan.clone() };
    this.zoom = zoom;
    this.pan.set(0, 0, 0);
    this.placeCamera();
    this.camera.updateMatrixWorld();
    const y0 = ((1 - new THREE.Vector3().project(this.camera).y) / 2) * innerHeight;
    const perPx = (2 * this.camera.position.length() * half) / innerHeight;
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(this.camera.quaternion);
    this.showFrame = { zoom, pan: up.multiplyScalar(((top + bottom) / 2 - y0) * perPx) };
    this.zoom = saved.zoom;
    this.pan.copy(saved.pan);
    this.placeCamera();
  }

  // The Centre button (original "Centre"): before the end it resets the view, after the end it restarts the display turn.
  recentreView() {
    if (this.ended) this.showing = { angle: SHOW_ANGLE, settled: false };
    else {
      this.pan = new THREE.Vector3();
      this.setZoom(this.fit || 1);
    }
  }

  // ---------- target squares (original refreshMarkers) ----------

  refreshMarkers() {
    this.makeMarkers();
    this.batchMarkers();
  }

  // The squares, X's and hole outlines stay as small invisible groups (they keep their spots, faces and
  // spread-in animation), and are drawn in batches like the cubes: one draw per kind and color.
  batchMarkers() {
    for (const im of this.markerBatches || []) {
      this.root.remove(im);
      im.dispose();
    }
    this.markerBatches = [];
    const groups = new Map(); // geometry+material+order -> [{ g, o }]
    for (const mk of this.markers) {
      mk.obj.userData.slots = [];
      mk.obj.traverse((o) => {
        if (!o.isMesh) return;
        o.visible = false; // the batch draws it
        const id = `${o.geometry.uuid}|${o.material.uuid}|${o.renderOrder}`;
        if (!groups.has(id)) groups.set(id, []);
        groups.get(id).push({ g: mk.obj, o });
      });
    }
    for (const parts of groups.values()) {
      const { o: first } = parts[0];
      const im = new THREE.InstancedMesh(first.geometry, first.material, parts.length);
      im.renderOrder = first.renderOrder;
      im.frustumCulled = false;
      im.raycast = () => {};
      parts.forEach(({ g, o }, i) => {
        g.userData.slots.push(im, i, o);
        this.placeMarkerPart(im, i, g, o);
      });
      im.instanceMatrix.needsUpdate = true;
      this.root.add(im);
      this.markerBatches.push(im);
    }
  }

  // A marker part's spot in the model: its group's place and turn, then its own small offset.
  placeMarkerPart(im, i, g, o) {
    g.updateMatrix();
    let m = g.matrix;
    if (o.parent !== g) {
      o.parent.updateMatrix();
      m = m.clone().multiply(o.parent.matrix);
    }
    o.updateMatrix();
    im.setMatrixAt(i, TMP_M4.multiplyMatrices(m, o.matrix));
  }

  makeMarkers() {
    for (const mk of this.markers) this.root.remove(mk.obj);
    this.spreading = [];
    this.markers = [];
    if (this.mode !== 'puzzle') return;
    for (const f of this.board.targets()) {
      const g = new THREE.Group();
      const mark = new THREE.Mesh(this.markGeo, this.markMat(f.color));
      mark.position.z = 0.004;
      g.add(new THREE.Mesh(this.frameGeo, this.frameMat), mark);
      const [x, y, z] = unkey(f.from);
      const [u, v, w] = f.dir;
      g.position.set(x + u * FACE_OFF, y + v * FACE_OFF, z + w * FACE_OFF);
      g.lookAt(g.position.x + u, g.position.y + v, g.position.z + w);
      this.root.add(g);
      // squares on a cube that is still flying in or growing spread in when it lands
      const fromMesh = this.meshes.get(f.from);
      const p = this.pressing.find((q) => q.m === fromMesh);
      const gr = this.growing.find((q) => q.m === fromMesh);
      const wait = p ? THROW_MS - p.t : gr ? GROW_MS - gr.t : null;
      if (wait !== null) {
        g.scale.setScalar(0.001);
        this.spreading.push({ obj: g, t: -Math.max(0, wait) });
      }
      this.markers.push({ obj: g, face: f });
    }
    // Loose building: a wrong cube shows a red X on each open side instead of color squares.
    // Ben: "when a wrong cube is placed, make a red x appear on the facet instead of color indicators."
    for (const k of this.board.trappedWrong ? this.board.trappedWrong() : []) {
      const s = new THREE.Sprite(this.xRayMat);
      s.position.set(...unkey(k));
      s.scale.setScalar(0.8);
      s.renderOrder = 10; // drawn last, on top of the cubes in front of it
      s.raycast = () => {}; // never catches a tap
      this.root.add(s);
      this.markers.push({ obj: s, face: null });
    }
    for (const k of this.board.holes ? this.board.holes() : []) {
      const outline = new THREE.Group();
      for (const [part, order] of [[this.holeLight, 11], [this.holeDark, 12]]) {
        const m = new THREE.Mesh(part.geo, part.mat);
        m.renderOrder = order; // on top of everything, like the red X
        m.raycast = () => {};
        outline.add(m);
      }
      outline.position.set(...unkey(k));
      this.root.add(outline);
      this.markers.push({ obj: outline, face: null });
    }
    for (const k of this.board.wrong ? this.board.wrong.keys() : []) {
      const [x, y, z] = unkey(k);
      for (const [u, v, w] of DIRS) {
        const n = key(x + u, y + v, z + w);
        if (this.board.placed.has(n) || this.board.wrong.has(n)) continue;
        const g = new THREE.Group();
        g.add(new THREE.Mesh(this.frameGeo, this.frameMat));
        for (const a of [Math.PI / 4, -Math.PI / 4]) {
          const bar = new THREE.Mesh(this.xGeo, this.xMat);
          bar.rotation.z = a;
          bar.position.z = 0.004;
          g.add(bar);
        }
        g.position.set(x + u * FACE_OFF, y + v * FACE_OFF, z + w * FACE_OFF);
        g.lookAt(g.position.x + u, g.position.y + v, g.position.z + w);
        this.root.add(g);
        const m = this.meshes.get(k);
        const p = this.pressing.find((q) => q.m === m);
        if (p) {
          g.scale.setScalar(0.001);
          this.spreading.push({ obj: g, t: -Math.max(0, THROW_MS - p.t) });
        }
        this.markers.push({ obj: g, face: null });
      }
    }
  }

  // ---------- palette (v2) ----------

  setPalette(items, stripEl) {
    for (const m of this.hudCubes.values()) this.hudScene.remove(m);
    this.hudCubes.clear();
    this.stripEl = stripEl;
    for (const it of items) {
      if (!it.color) continue;
      const m = new THREE.Mesh(this.paletteShape === 'drop' ? this.dropGeo : this.hudGeo, this.hudMat(it.color));
      m.userData = { el: it.el, color: it.color, lift: 0, spin: 0 };
      this.hudScene.add(m);
      this.hudCubes.set(it.color, m);
    }
  }
  // 'cube' or 'drop' (Ben: "when you click paint i want the cubes to turn into waterdroplets").
  setPaletteShape(shape) {
    if (shape === this.paletteShape) return;
    this.paletteShape = shape;
    for (const m of this.hudCubes.values()) {
      m.geometry = shape === 'drop' ? this.dropGeo : this.hudGeo;
      m.userData.morph = 0; // a quick pop as the shape changes
    }
  }
  setBrush(color) {
    this.brush = color;
    this.tool = 'add';
  }
  setShape(cells) {
    this.shape = cells || null;
  }
  setTool(tool) {
    this.tool = tool;
    if (tool === 'erase') this.brush = null;
  }
  // Design Studio: paint = tap a cube to give it the current color (keeps the brush).
  setPaint(color) {
    this.brush = color;
    this.tool = 'paint';
  }
  setDimmed(color, dim) {
    const m = this.hudCubes.get(color);
    if (m) m.visible = !dim;
  }

  // ---------- input (original listen) ----------

  bindInput() {
    this.pointers = new Map(); // original t
    this.pinch = null; // original e
    this.mousePan = null; // original r
    this.bucket = null; // original i
    this.aim = null; // original s
    this.drag = null; // original A
    const c = this.canvas;
    c.addEventListener('contextmenu', (e) => e.preventDefault());
    c.addEventListener('wheel', (e) => {
      if (!this.active) return;
      e.preventDefault();
      this.showing = null;
      this.setZoom(this.zoom * Math.exp(e.deltaY * WHEEL_ZOOM));
    }, { passive: false });
    c.addEventListener('pointerdown', (e) => this.down(e));
    addEventListener('pointermove', (e) => this.move(e));
    addEventListener('pointerup', (e) => this.up(e));
    addEventListener('pointercancel', (e) => this.up(e));
  }

  pinchDist() {
    const [a, b] = [...this.pointers.values()];
    return Math.hypot(a.x - b.x, a.y - b.y);
  }
  pinchMid() {
    const [a, b] = [...this.pointers.values()];
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  }
  cancelAim() {
    if (this.aim) {
      this.aim = null;
      this.dropHeld();
    }
  }

  // Pressing a palette cube (original: pressing a bucket). A tap picks the color; dragging it
  // more than 14px picks up a cube you carry onto a square (the original magnet mode).
  bucketDown(e, color) {
    if (!this.active || this.ended) return;
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (this.pointers.size > 1) return;
    this.bucket = { color, x: e.clientX, y: e.clientY };
  }

  down(e) {
    if (!this.active) return;
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (this.pointers.size === 2 && this.aim) this.cancelAim();
    if (this.pointers.size === 2) this.bucket = null;
    if (this.pointers.size === 2 && !this.held) {
      this.showing = null;
      this.drag = null;
      this.spinVel = null;
      this.pinch = { d: this.pinchDist(), zoom: this.zoom, mid: this.pinchMid() };
      this.mousePan = null;
      return;
    }
    if (this.pointers.size > 1 || performance.now() - this.startedAt < START_GUARD_MS) return;
    if (this.ended) this.showing = null;
    if ((this.brush || this.tool === 'erase') && !this.ended && (e.pointerType !== 'mouse' || e.button === 0)) {
      this.aim = { x0: e.clientX, y0: e.clientY };
      this.aimAt(e.clientX, e.clientY);
    }
    if (e.pointerType === 'mouse') {
      if (e.button === 0) {
        this.mousePan = { x: e.clientX, y: e.clientY }; // left mouse drag pans
        return;
      }
      if (e.button !== 2) return; // right mouse drag turns
    }
    this.drag = { x: e.clientX, y: e.clientY, t: performance.now() };
    this.spinVel = null;
  }

  move(e) {
    if (this.pointers.has(e.pointerId)) this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (this.pinch) {
      if (this.pointers.size === 2) {
        this.setZoom((this.pinch.zoom * this.pinch.d) / Math.max(1, this.pinchDist()));
        const mid = this.pinchMid();
        this.panBy(mid.x - this.pinch.mid.x, mid.y - this.pinch.mid.y);
        this.pinch.mid = mid;
      }
      return;
    }
    if (this.bucket) {
      if (Math.hypot(e.clientX - this.bucket.x, e.clientY - this.bucket.y) < DRAG_SLOP) return;
      this.pickUp(this.bucket.color, e.clientX, e.clientY);
      this.bucket = null;
    }
    if (this.aim) {
      if (Math.hypot(e.clientX - this.aim.x0, e.clientY - this.aim.y0) < DRAG_SLOP) {
        if (this.held) {
          this.held.sx = e.clientX;
          this.held.sy = e.clientY;
          this.findSnap();
        }
        return;
      }
      this.cancelAim();
    }
    if (this.mousePan) {
      this.panBy(e.clientX - this.mousePan.x, e.clientY - this.mousePan.y);
      this.mousePan = { x: e.clientX, y: e.clientY };
      return;
    }
    if (this.held) {
      this.held.sx = e.clientX;
      this.held.sy = e.clientY;
      this.findSnap();
      return;
    }
    const d = this.drag;
    if (!d) return;
    const now = performance.now();
    const dt = Math.max(1, now - d.t);
    const q = this.grabTurn(d.x, d.y, e.clientX, e.clientY);
    this.pivot.quaternion.premultiply(q);
    if (TURN_STYLE === 'flick') this.spinVel = { q, dt, at: now, live: true };
    d.x = e.clientX;
    d.y = e.clientY;
    d.t = now;
  }

  up(e) {
    if (!this.pointers.has(e.pointerId)) return;
    this.pointers.delete(e.pointerId);
    if (this.bucket) {
      this.emit('choose', this.bucket.color);
      this.bucket = null;
      return;
    }
    if (this.aim) {
      this.aim = null;
      this.mousePan = null;
      this.drag = null;
      this.spinVel = null;
      this.letGo();
      return;
    }
    if (this.mousePan) {
      this.mousePan = null;
      return;
    }
    if (this.pinch) {
      if (this.pointers.size < 2) this.pinch = null;
      this.drag = null;
      return;
    }
    if (this.spinVel && performance.now() - this.spinVel.at > FLICK_STALE_MS) this.spinVel = null;
    if (this.spinVel) this.spinVel.live = false;
    this.drag = null;
    if (this.held) this.letGo();
  }

  // Original grabTurn(): a virtual trackball centred on the model, 300px radius, turned in camera space.
  grabTurn(x0, y0, x1, y1) {
    const c = this.pivot.getWorldPosition(new THREE.Vector3()).project(this.camera);
    const cx = ((c.x + 1) / 2) * innerWidth, cy = ((1 - c.y) / 2) * innerHeight;
    const ball = (x, y) => {
      const v = new THREE.Vector3((x - cx) / GRAB_RADIUS_PX, -(y - cy) / GRAB_RADIUS_PX, 0);
      const l = v.lengthSq();
      if (l < 1) v.z = Math.sqrt(1 - l);
      else v.normalize();
      return v;
    };
    const a = ball(x0, y0), b = ball(x1, y1);
    const axis = new THREE.Vector3().crossVectors(a, b);
    const q = new THREE.Quaternion();
    if (axis.lengthSq() > 1e-12) q.setFromAxisAngle(axis.normalize(), a.angleTo(b) * TURN_SPEED);
    const cq = this.camera.quaternion;
    return cq.clone().multiply(q).multiply(cq.clone().invert());
  }

  ndc(x, y) {
    return new THREE.Vector2((x / innerWidth) * 2 - 1, -(y / innerHeight) * 2 + 1);
  }

  // ---------- placing (original pickUp / aimAt / findSnap / letGo) ----------

  pickUp(color, x, y) {
    if (this.held) return;
    if (this.mode === 'puzzle' && !this.board.remaining()[color]) {
      this.emit('hint', `No ${COLORS[color].name} cubes left to place`);
      return;
    }
    const mesh = this.ghostGroup(color);
    this.scene.add(mesh);
    this.held = { color, mesh, sx: x, sy: y, snap: null, tap: false, cells: [] };
    mesh.position.copy(this.freePoint());
    this.emit('carry', color);
  }

  aimAt(x, y) {
    const erase = this.tool === 'erase';
    const paint = this.tool === 'paint';
    const mesh = erase ? new THREE.Mesh(this.eraseGeo, this.eraseMat)
      : paint ? new THREE.Mesh(this.eraseGeo, this.paintMat(this.brush))
      : this.ghostGroup(this.brush);
    this.scene.add(mesh);
    this.held = { color: this.brush, erase, paint, mesh, sx: x, sy: y, snap: null, tap: true, cells: [] };
    this.findSnap();
    mesh.visible = !!this.held.snap;
    if (this.held.snap) mesh.position.copy(this.snapPoint(this.held.snap));
    mesh.quaternion.copy(this.pivot.quaternion);
  }

  snapPoint(snap) {
    return this.root.localToWorld(new THREE.Vector3(...unkey(snap.to)));
  }

  freePoint() {
    const h = this.held;
    this.raycaster.setFromCamera(this.ndc(h.sx, h.sy - CARRY_LIFT_PX), this.camera);
    return this.raycaster.ray.at(this.camera.position.distanceTo(this.pivot.getWorldPosition(new THREE.Vector3())), new THREE.Vector3());
  }

  // Find the square under the finger, then (with a shape brush) how the whole shape fits there.
  findSnap() {
    this.findSpot();
    const h = this.held;
    if (!h || h.erase || h.paint) return;
    let cells = h.snap ? [h.snap.to] : [];
    if (h.snap && this.shape) {
      // a model: only its own empty spots of this color; Free build: anywhere there's room
      const fits = this.mode === 'puzzle'
        ? (k) => this.board.cubes.get(k) === h.color && !this.board.blocks(k)
        : (k) => this.board.canPlace(k);
      cells = fitShape(this.shape, h.snap.to, h.snap.dir, fits) || cells; // doesn't fit: just the one cube
    }
    h.cells = cells;
    this.shapeGhost(h);
  }

  findSpot() {
    const h = this.held;
    const meshes = [...this.meshes.values()];
    if (h.tap) {
      this.raycaster.setFromCamera(this.ndc(h.sx, h.sy), this.camera);
      const hit = this.raycaster.intersectObjects(meshes, false)[0];
      if (hit && hit.face) {
        const from = hit.object.userData.key;
        const n = hit.face.normal;
        const dir = [Math.round(n.x), Math.round(n.y), Math.round(n.z)];
        if (h.erase) {
          const ok = this.mode === 'puzzle' ? this.board.canRemove(from) : this.board.cubes.size > 1;
          h.snap = ok ? { to: from } : null;
          return;
        }
        if (h.paint) {
          h.snap = this.board.cubes.get(from) !== h.color ? { to: from } : null;
          return;
        }
        if (this.mode === 'free') {
          const [x, y, z] = unkey(from);
          const to = key(x + dir[0], y + dir[1], z + dir[2]);
          h.snap = this.board.canPlace(to) ? { to, from, dir } : null;
          return;
        }
        const mk = this.markers.find((m) => m.face && m.face.from === from && (this.board.loose || m.face.color === h.color) && m.face.dir.every((v, i) => v === dir[i]));
        if (mk) {
          h.snap = mk.face;
          return;
        }
      }
      if (this.mode === 'free' || h.erase || h.paint) {
        h.snap = null;
        return;
      }
    }
    // Nearest matching square on screen that isn't hidden behind other cubes.
    const lift = h.tap ? 0 : CARRY_LIFT_PX;
    let best = null, bestD = h.tap ? TAP_SNAP_PX : CARRY_SNAP_PX;
    const cam = this.camera.position;
    const seen = new Set();
    for (const mk of this.markers) {
      const f = mk.face;
      if (!f || (!this.board.loose && f.color !== h.color) || seen.has(f.to)) continue;
      seen.add(f.to);
      const w = this.root.localToWorld(new THREE.Vector3(...unkey(f.to)));
      const p = w.clone().project(this.camera);
      const d = Math.hypot(((p.x + 1) / 2) * innerWidth - h.sx, ((1 - p.y) / 2) * innerHeight - (h.sy - lift));
      if (d >= bestD) continue;
      const dist = cam.distanceTo(w);
      this.raycaster.set(cam, w.clone().sub(cam).normalize());
      this.raycaster.far = dist;
      const block = this.raycaster.intersectObjects(meshes, false)[0];
      this.raycaster.far = Infinity;
      if (!(block && block.distance < dist - OCCLUDE_SLACK)) {
        best = f;
        bestD = d;
      }
    }
    h.snap = best;
  }

  letGo() {
    const h = this.held;
    if (!h) return;
    if (h.paint) {
      if (h.snap && this.board.recolor(h.snap.to, h.color)) {
        const m = this.meshes.get(h.snap.to);
        m.material = this.mat(h.color);
        this.growing.push({ m, t: GROW_MS * 0.8 }); // a quick little pop so the change is noticed
        fx.place();
        fx.snap();
        this.emit('change');
      }
      this.dropHeld();
      return;
    }
    if (h.erase) {
      const gone = h.snap && this.board.remove(h.snap.to);
      if (gone) {
        for (const k of Array.isArray(gone) ? gone : [h.snap.to]) {
          const m = this.meshes.get(k);
          if (!m) continue;
          this.meshes.delete(k);
          this.fades.push({ m, t: 0 });
        }
        fx.erase();
        if (this.mode === 'free') this.measureFit();
        this.recentre(this.builtKeys());
        if (this.mode === 'puzzle') this.refreshMarkers();
        this.emit('change');
      }
      this.dropHeld();
      return;
    }
    if (h.snap) {
      // one cube, or every cube of a shape brush, each thrown in a moment after the one before
      const cells = h.cells && h.cells.length ? h.cells : [h.snap.to];
      let res = null, n = 0;
      for (const to of cells) {
        const r = this.board.place(to, h.color);
        if (!r) continue;
        res = r;
        const m = this.addCube(to);
        const home = new THREE.Vector3(...unkey(to));
        const target = this.root.localToWorld(home.clone());
        this.raycaster.setFromCamera(new THREE.Vector2((h.sx / innerWidth) * 2 - 1, THROW_FROM_Y), this.camera);
        const from = this.raycaster.ray.at(this.camera.position.distanceTo(target) * THROW_DIST, new THREE.Vector3());
        const tumble = new THREE.Quaternion().setFromEuler(new THREE.Euler(THROW_TUMBLE, (Math.random() - 0.5) * THROW_TUMBLE, (Math.random() - 0.5) * THROW_TUMBLE));
        m.position.copy(this.root.worldToLocal(from.clone()));
        m.quaternion.copy(tumble);
        const pitch = fx.pickPitch(); // picked at throw time, played when it lands
        const first = n === 0;
        this.pressing.push({ m, home, from, tumble, t: -n * SHAPE_GAP_MS, land: () => { fx.place(pitch); fx.snap(); } });
        for (const k of r.hidden) {
          const g = this.addCube(k);
          g.scale.setScalar(0.01);
          this.growing.push({ m: g, t: -GROW_DELAY_MS });
        }
        n++;
      }
      if (res) {
        this.refreshMarkers();
        if (this.mode === 'free') this.measureFit();
        this.recentre(this.builtKeys());
        this.dropHeld();
        this.emit('placed', { key: cells[0], color: h.color, hidden: res.hidden, done: res.done, wrong: !!res.wrong, count: n });
        this.emit('change');
        if (res.done) this.finish();
        return;
      }
    }
    this.dropHeld();
    if (this.mode === 'free' && h.tap && !h.erase && !h.paint && this.board.full && this.board.full()) {
      this.emit('hint', `This build is full: ${FREE_MAX_CUBES.toLocaleString('en-US')} cubes is the most. Erase some to add more`);
    } else if (this.mode === 'puzzle') {
      const c = COLORS[h.color].name;
      this.emit('hint', h.tap ? `Tap nearer a ${c} square` : `Bring the ${c} cube close to a ${c} square`);
    }
  }

  dropHeld() {
    if (this.held) this.scene.remove(this.held.mesh);
    this.held = null;
  }

  // Original finish(): swing to the display angle and slowly turn.
  finish() {
    this.ended = true;
    this.brush = null;
    this.dropHeld();
    this.spinVel = null;
    this.showing = { angle: SHOW_ANGLE, settled: false };
    this.emit('done');
  }
  celebrate() {
    this.finish();
  }

  // Screen position of a point in model space (for HTML labels).
  toScreen(local) {
    const p = this.root.localToWorld(local.clone()).project(this.camera);
    return { x: ((p.x + 1) / 2) * innerWidth, y: ((1 - p.y) / 2) * innerHeight };
  }

  // Screen box around one cube of the model (for the tutorial ring), at least finger-sized.
  cubeRect(k) {
    const [x, y, z] = unkey(k);
    const c = this.toScreen(new THREE.Vector3(x, y, z)), e = this.toScreen(new THREE.Vector3(x + 1, y, z));
    const size = Math.max(52, Math.hypot(e.x - c.x, e.y - c.y) * 1.6);
    return { left: c.x - size / 2, top: c.y - size / 2, width: size, height: size, right: c.x + size / 2, bottom: c.y + size / 2 };
  }

  // ---------- frame loop (original render) ----------

  setInsets() {
    // The original camera framing ignores the UI, so there is nothing to shift.
  }

  resize() {
    const w = innerWidth, h = innerHeight;
    this.renderer.setSize(w, h, false);
    this.hudRenderer.setSize(w, h, false);
    this.w = w;
    this.h = h;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.hudCam.right = w;
    this.hudCam.bottom = -h;
    this.hudCam.updateProjectionMatrix();
  }

  start() {
    this.active = true;
    this.hudCanvas.classList.add('on');
    if (!this.running) {
      this.running = true;
      this.last = performance.now();
      requestAnimationFrame(this.loop);
    }
  }
  stop() {
    this.active = false;
    this.hudCanvas.classList.remove('on');
    this.pointers.clear();
    this.pinch = this.mousePan = this.bucket = this.aim = this.drag = null;
    this.dropHeld();
  }

  loop(now) {
    if (!this.active) {
      this.running = false;
      return;
    }
    requestAnimationFrame(this.loop);
    const n = Math.min(50, now - this.last); // original: Math.min(deltaMS, 50)
    this.last = now;

    this.step(n);
    this.drawCubes();
    this.renderer.autoClear = true;
    this.renderer.render(this.scene, this.camera);
    this.renderHud(now, n);
  }

  // One frame of movement, n = milliseconds since the last frame (original render(n)).
  step(n) {
    this.pivot.position.lerp(new THREE.Vector3(), 1 - Math.exp(-n * RECENTRE_LERP));

    if (this.showing) {
      const o = this.showing;
      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(SHOW_TILT, o.angle, 0, 'XYZ'));
      const k = 1 - Math.exp(-n * SHOW_LERP);
      if (o.settled) {
        o.angle += n * SHOW_SPIN;
        this.pivot.quaternion.copy(q);
      } else {
        this.pivot.quaternion.slerp(q, k);
        if (this.pivot.quaternion.angleTo(q) < 0.01) o.settled = true;
      }
      // glide to the display framing (the space above the reveal card, once it's up)
      const f = this.showFrame;
      this.pan.lerp(f ? f.pan : new THREE.Vector3(), k);
      this.setZoom(this.zoom + ((f ? f.zoom : this.fit) - this.zoom) * k);
    }

    if (this.spinVel && !this.spinVel.live) {
      const { q, dt } = this.spinVel;
      this.pivot.quaternion.premultiply(new THREE.Quaternion().slerp(q, n / dt));
      this.spinVel.q = new THREE.Quaternion().slerp(q, Math.exp(-n * FLICK_DECAY));
      if ((2 * Math.acos(Math.min(1, Math.abs(this.spinVel.q.w)))) / dt < 5e-5) this.spinVel = null;
    }

    if (this.spreading.length) {
      for (const o of this.spreading) {
        o.t += n;
        const a = Math.min(1, Math.max(0, o.t / SPREAD_MS));
        const c = SPREAD_OVERSHOOT;
        o.obj.scale.setScalar(Math.max(0.001, 1 + (c + 1) * (a - 1) ** 3 + c * (a - 1) ** 2));
        const slots = o.obj.userData.slots || [];
        for (let i = 0; i < slots.length; i += 3) {
          this.placeMarkerPart(slots[i], slots[i + 1], o.obj, slots[i + 2]);
          slots[i].instanceMatrix.needsUpdate = true;
        }
      }
      this.spreading = this.spreading.filter((o) => o.t < SPREAD_MS);
    }

    if (this.pressing.length) {
      for (const o of this.pressing) {
        o.t += n;
        const a = Math.max(0, Math.min(1, o.t / THROW_MS));
        const c = 1 - (1 - a) * (1 - a);
        const homeW = this.root.localToWorld(o.home.clone());
        const p = o.from.clone().lerp(homeW, c).add(new THREE.Vector3(0, Math.sin(a * Math.PI) * THROW_ARC, 0));
        o.m.position.copy(this.root.worldToLocal(p));
        o.m.quaternion.copy(o.tumble).slerp(new THREE.Quaternion(), c);
        if (a >= 1) {
          o.m.position.copy(o.home);
          o.m.quaternion.identity();
          if (o.land) {
            o.land();
            o.land = null;
          }
        }
      }
      this.pressing = this.pressing.filter((o) => o.t < THROW_MS);
    }

    if (this.growing.length) {
      for (const o of this.growing) {
        o.t += n;
        o.m.scale.setScalar(Math.min(1, Math.max(0.01, o.t / GROW_MS)));
      }
      this.growing = this.growing.filter((o) => o.t < GROW_MS);
    }

    if (this.fades.length) {
      for (const o of this.fades) {
        o.t += n;
        o.m.scale.setScalar(Math.max(0.001, 1 - o.t / 160));
        if (o.t >= 160) this.root.remove(o.m);
      }
      this.fades = this.fades.filter((o) => o.t < 160);
    }

    const h = this.held;
    if (h && h.tap) {
      h.mesh.visible = !!h.snap;
      if (h.snap) h.mesh.position.lerp(this.snapPoint(h.snap), 1 - Math.exp(-n * GHOST_LERP_TAP));
      h.mesh.quaternion.copy(this.pivot.quaternion);
    } else if (h) {
      const target = h.snap ? this.snapPoint(h.snap) : this.freePoint();
      h.mesh.position.lerp(target, 1 - Math.exp(-n * (h.snap ? CARRY_LERP_SNAP : CARRY_LERP_FREE)));
      h.mesh.quaternion.copy(this.pivot.quaternion);
    }

    this.placeCamera();
  }

  // v2 palette: the selected (or carried) color's cube floats up and turns slowly.
  renderHud(now, dt) {
    if (!this.stripEl || !this.hudCubes.size) return this.hudRenderer.clear();
    const strip = this.stripEl.getBoundingClientRect();
    // The palette fades away with its strip (reveal); its canvas follows.
    const box = this.stripEl.closest('.palette-strip');
    if (box) this.hudCanvas.style.opacity = getComputedStyle(box).opacity;
    const sel = this.held && !this.held.tap ? this.held.color : this.brush;
    for (const m of this.hudCubes.values()) {
      const u = m.userData;
      const r = u.el.getBoundingClientRect();
      const on = sel === u.color;
      u.lift += ((on ? 1 : 0) - u.lift) * Math.min(1, dt / 90);
      u.spin += dt * (on ? 0.0012 : 0);
      u.morph = Math.min(1, (u.morph ?? 1) + dt / 180);
      const pop = 1 + Math.sin(u.morph * Math.PI) * 0.18;
      const size = Math.min(r.width, 54) * 0.5 * (1 + u.lift * 0.22) * pop;
      m.scale.setScalar(size);
      m.position.set(r.left + r.width / 2, -(r.top + r.height * 0.42 - u.lift * 12), 0);
      if (this.paletteShape === 'drop') m.rotation.set(0.12, u.spin, 0); // drops stand upright
      else m.rotation.set(0.5, -0.75 + u.spin, 0);
    }
    // Only the palette's own area is drawn (the slots' fade edges cover the rest of the strip).
    this.hudRenderer.setScissorTest(false);
    this.hudRenderer.clear();
    this.hudRenderer.setScissorTest(true);
    this.hudRenderer.setScissor(strip.left, this.h - strip.bottom, strip.width, strip.height + 30);
    this.hudRenderer.render(this.hudScene, this.hudCam);
    this.hudRenderer.setScissorTest(false);
  }
}
