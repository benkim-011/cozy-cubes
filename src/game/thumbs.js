// Draws models as see-through pictures for the shelf, with one hidden renderer and the same glossy
// plastic look as the game (look.js). The picture is trimmed to the model, so its bottom edge is
// where the model touches the ground: the shelf stands it straight on a plank.
import * as THREE from 'three';
import { COLORS } from '../colors.js';
import { unkey } from '../models/voxel.js';
import { applyLook, addLookLights, plastic, cubeGeometry, CUBE_SIZE, JOIN_FACES, outerFacesGeometry } from './look.js';

const SIZE = 512; // render size before trimming (large, so the shelf scales it down smoothly)
let renderer, scene, camera, geo;
const cache = new Map();
const mats = {};

function setup() {
  if (renderer) return;
  const canvas = document.createElement('canvas');
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1);
  renderer.setSize(SIZE, SIZE, false);
  renderer.setClearColor(0x000000, 0);
  scene = new THREE.Scene();
  addLookLights(scene);
  applyLook(renderer, scene);
  camera = new THREE.PerspectiveCamera(26, 1, 0.1, 500);
  geo = cubeGeometry(CUBE_SIZE);
}

// Crop a canvas to its non-transparent pixels (plus a little padding).
function trimmed(src) {
  const w = src.width, hgt = src.height;
  const c2 = document.createElement('canvas');
  c2.width = w;
  c2.height = hgt;
  const g = c2.getContext('2d');
  g.drawImage(src, 0, 0);
  const px = g.getImageData(0, 0, w, hgt).data;
  let x0 = w, y0 = hgt, x1 = -1, y1 = -1;
  for (let y = 0; y < hgt; y++)
    for (let x = 0; x < w; x++)
      if (px[(y * w + x) * 4 + 3] > 8) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
  if (x1 < 0) return c2;
  const pad = 2;
  x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad);
  x1 = Math.min(w - 1, x1 + pad); y1 = Math.min(hgt - 1, y1); // no padding below: the bottom is the ground line
  const out = document.createElement('canvas');
  out.width = x1 - x0 + 1;
  out.height = y1 - y0 + 1;
  out.getContext('2d').drawImage(c2, x0, y0, out.width, out.height, 0, 0, out.width, out.height);
  return out;
}

// A fingerprint of exactly which cubes (positions + colours) a picture shows.
export function cubesHash(cubes) {
  const parts = [...cubes].map(([k, c]) => `${k}=${c}`).sort();
  let h = 2166136261;
  for (const ch of parts.join(';')) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  return `${cubes.size}:${h.toString(36)}`;
}
// label -> fingerprint of the cubes its latest picture was drawn from (for checkShelf).
export const drawnFrom = new Map();

// cubes: Map "x,y,z" -> colour id. Returns a PNG data URL. The cache is keyed by the cubes
// themselves, so a picture can never be reused for a different or changed model.
export function thumb(cubes, label = '') {
  const fp = cubesHash(cubes);
  drawnFrom.set(label, fp);
  const cacheKey = fp;
  if (cache.has(cacheKey)) return cache.get(cacheKey);
  setup();
  const group = new THREE.Group();
  const byColor = {};
  for (const [k, c] of cubes) (byColor[c] = byColor[c] || []).push(unkey(k));
  const box = new THREE.Box3();
  for (const [c, pts] of Object.entries(byColor)) {
    mats[c] = mats[c] || plastic(COLORS[c].hex);
    if (JOIN_FACES) {
      // Blocky look: one seamless shape per colour, outside faces only.
      group.add(new THREE.Mesh(outerFacesGeometry(pts, new Set(cubes.keys())), mats[c]));
      pts.forEach((p) => box.expandByPoint(new THREE.Vector3(...p)));
      continue;
    }
    const im = new THREE.InstancedMesh(geo, mats[c], pts.length);
    const m4 = new THREE.Matrix4();
    pts.forEach((p, i) => {
      m4.makeTranslation(p[0], p[1], p[2]);
      im.setMatrixAt(i, m4);
      box.expandByPoint(new THREE.Vector3(...p));
    });
    group.add(im);
  }
  const centre = box.getCenter(new THREE.Vector3());
  const inner = new THREE.Group();
  group.position.copy(centre).multiplyScalar(-1);
  inner.add(group);
  inner.rotation.set(0.28, -0.6, 0, 'XYZ'); // a little from above, three-quarter turn: sitting on a shelf
  scene.add(inner);
  const r = box.getSize(new THREE.Vector3()).length() / 2 + 0.7;
  camera.position.set(0, 0, (r / Math.tan(THREE.MathUtils.degToRad(13))) * 1.02);
  camera.lookAt(0, 0, 0);
  renderer.render(scene, camera);
  const url = trimmed(renderer.domElement).toDataURL('image/png');
  scene.remove(inner);
  inner.traverse((o) => (o.isInstancedMesh ? o.dispose() : o.isMesh && JOIN_FACES && o.geometry.dispose()));
  cache.set(cacheKey, url);
  return url;
}
