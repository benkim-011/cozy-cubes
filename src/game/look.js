// The cube look (v2, Ben: cubes felt "a little too dry and chalky", wanted "a bit of gloss").
// Glossy toy-plastic: a physical material with fairly low roughness and a light clearcoat, lit by
// the original lights plus a soft studio reflection (RoomEnvironment through PMREM). Neutral tone
// mapping keeps the palette colours true. Used by the build view, the palette cubes and the shelf
// pictures so they all match. The interaction code does not depend on any of this.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

export const PLASTIC = {
  roughness: 0.28, // soft highlight, not a mirror
  metalness: 0,
  clearcoat: 1, // the thin shiny "lacquer" layer of a toy brick
  clearcoatRoughness: 0.08,
};
export const ENV_STRENGTH = 0.5; // how much of the soft room light/reflection shows (scene.environmentIntensity)
export const EXPOSURE = 1.0;
export const BEVEL = 0.05; // tiny rounded edge that catches a highlight line, like a moulded brick

const envs = new WeakMap(); // renderer -> environment texture (each GL context needs its own)

// Turn on tone mapping and the soft room reflection for a renderer and its scenes.
export function applyLook(renderer, ...scenes) {
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = EXPOSURE;
  let env = envs.get(renderer);
  if (!env) {
    const pmrem = new THREE.PMREMGenerator(renderer);
    const room = new RoomEnvironment();
    env = pmrem.fromScene(room, 0.04).texture;
    room.traverse((o) => o.isMesh && (o.geometry.dispose(), o.material.dispose()));
    pmrem.dispose();
    envs.set(renderer, env);
  }
  for (const s of scenes) {
    s.environment = env;
    s.environmentIntensity = ENV_STRENGTH;
  }
}

// Lights to pair with the reflection: the original hemisphere + sun, toned down because the
// room reflection now adds light too.
export function addLookLights(scene) {
  scene.add(new THREE.HemisphereLight(0xffffff, 0x7a7a7a, 1.0));
  const sun = new THREE.DirectionalLight(0xffffff, 1.4);
  sun.position.set(4, 8, 6); // original position
  scene.add(sun);
}

export function plastic(hex, extra = {}) {
  return new THREE.MeshPhysicalMaterial({ color: hex, ...PLASTIC, ...extra });
}

// Ben: "i like the slightly rounded edges of the cubes but there is too much space between the cubes."
// Cubes now fill 0.985 of the grid (the original drew 0.96), so neighbours nearly touch like snapped
// toy bricks, with only a hairline seam where the rounded edges meet.
export const CUBE_SIZE = 0.985;
// The original's 0.96 box: still used for tap hit-testing and hiding checks, so aiming feels the same.
export const HIT_BOX = 0.96;

// The visible cube shape: a box with a tiny bevel.
export function cubeGeometry(size) {
  return new RoundedBoxGeometry(size, size, size, 2, BEVEL);
}

// Taps and hiding checks keep hitting the exact sharp box (the original cubeGeo), so a rounded edge can
// never change which face a tap lands on. Give a bevelled cube mesh this raycast.
export function boxRaycaster(size) {
  const proxy = new THREE.Mesh(new THREE.BoxGeometry(size, size, size));
  return function raycast(raycaster, hits) {
    proxy.matrixWorld.copy(this.matrixWorld);
    const from = hits.length;
    THREE.Mesh.prototype.raycast.call(proxy, raycaster, hits);
    for (let i = from; i < hits.length; i++) hits[i].object = this;
  };
}
