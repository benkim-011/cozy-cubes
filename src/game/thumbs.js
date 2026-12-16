// Draws small pictures of models for the shelf and cards, using one hidden renderer.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { COLORS } from '../colors.js';
import { unkey } from '../models/voxel.js';

const SIZE = 256;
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
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xeaf6ff, 0xffe6d6, 1.45));
  const sun = new THREE.DirectionalLight(0xffffff, 1.7);
  sun.position.set(-3, 6, 5);
  scene.add(sun);
  camera = new THREE.PerspectiveCamera(30, 1, 0.1, 500);
  geo = new RoundedBoxGeometry(1, 1, 1, 2, 0.13);
}

// cubes: Map "x,y,z" -> colour id. Returns a data URL (cached by cacheKey).
export function thumb(cubes, cacheKey) {
  if (cacheKey && cache.has(cacheKey)) return cache.get(cacheKey);
  setup();
  const group = new THREE.Group();
  const byColor = {};
  for (const [k, c] of cubes) (byColor[c] = byColor[c] || []).push(unkey(k));
  const box = new THREE.Box3();
  for (const [c, pts] of Object.entries(byColor)) {
    mats[c] = mats[c] || new THREE.MeshStandardMaterial({ color: COLORS[c].hex, roughness: 0.55 });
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
  inner.rotation.set(0.42, -0.62, 0, 'XYZ');
  scene.add(inner);
  const r = box.getSize(new THREE.Vector3()).length() / 2 + 0.9;
  camera.position.set(0, 0, r / Math.tan(THREE.MathUtils.degToRad(15)) * 1.02);
  camera.lookAt(0, 0, 0);
  renderer.render(scene, camera);
  const url = renderer.domElement.toDataURL('image/png');
  scene.remove(inner);
  inner.traverse((o) => o.isInstancedMesh && o.dispose());
  if (cacheKey) cache.set(cacheKey, url);
  return url;
}
