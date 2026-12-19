// The cube look (v2, Ben: cubes felt "a little too dry and chalky", wanted "a bit of gloss").
// Glossy toy-plastic: a physical material with fairly low roughness and a light clearcoat, lit by
// the original lights plus a soft studio reflection (RoomEnvironment through PMREM). Neutral tone
// mapping keeps the palette colors true. Used by the build view, the palette cubes and the shelf
// pictures so they all match. The interaction code does not depend on any of this.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

// Which look: 'gloss' (the game) or 'blocky' (the style test app, blocky.html, which sets
// window.COZY_STYLE before anything loads). Ben: "try the hipster whale aesthetic… similar style blocks
// with light coming from one side. flat colors and no space between blocks."
export const STYLE = (typeof window !== 'undefined' && window.COZY_STYLE) || 'gloss';
// The playable version (play.html): no Design Studio links; only approved designs, as players see them.
export const PLAY = typeof window !== 'undefined' && !!window.COZY_PLAY;
const BLOCKY = STYLE === 'blocky';
// Blocky look: matte flat color, sharp cubes that touch, one strong sun from the side and crisp shadows.
// Light amounts are shares of the true color: a face facing the sun gets ambient + sun = 1, so the
// top shows the exact palette color and the sides step down to darker tones of it.
export const BLOCKY_LOOK = {
  ambient: 0.66, // the side away from the sun: 66% of the color (never black)
  sun: 0.42, // the one-sided light (top face ~1.0: the true color)
  saturation: 1.22, // Ben: "now can the colors be brighter?" — colors a bit richer...
  lift: 0.06, // ...and a touch lighter (blacks and whites stay as they are)
  sunFrom: [-5, 8, 3.3], // up and to the left, a little in front
  shadowDark: 0.45, // how dark the cast shadows are (shadow.intensity)
};
// Test knobs in the address bar, e.g. blocky.html?amb=0.6&sun=0.5&shadow=0 (for tuning the look).
if (BLOCKY && typeof location !== 'undefined') {
  const q = new URLSearchParams(location.search);
  if (q.has('amb')) BLOCKY_LOOK.ambient = +q.get('amb');
  if (q.has('sun')) BLOCKY_LOOK.sun = +q.get('sun');
  if (q.has('shadow')) BLOCKY_LOOK.shadowDark = +q.get('shadow');
  if (q.has('sat')) BLOCKY_LOOK.saturation = +q.get('sat');
  if (q.has('lift')) BLOCKY_LOOK.lift = +q.get('lift');
  if (q.has('from')) BLOCKY_LOOK.sunFrom = q.get('from').split(',').map(Number);
}
export const SHADOWS = BLOCKY && BLOCKY_LOOK.shadowDark > 0;
// Ben: "make it more flat so that i don't see the cracks between the cubes." Faces where two cubes
// touch are not drawn, so a flat side of the model is one smooth surface with no lines.
export const JOIN_FACES = BLOCKY;

export const PLASTIC = {
  roughness: 0.28, // soft highlight, not a mirror
  metalness: 0,
  clearcoat: 1, // the thin shiny "lacquer" layer of a toy brick
  clearcoatRoughness: 0.08,
};
export const ENV_STRENGTH = 0.5; // how much of the soft room light/reflection shows (scene.environmentIntensity)
export const EXPOSURE = 1.0;
const PALETTE_ENV = 0.12; // blocky look: the palette cubes' faint glossy reflection
export const BEVEL = 0.05; // tiny rounded edge that catches a highlight line, like a moulded brick

const envs = new WeakMap(); // renderer -> environment texture (each GL context needs its own)

// Turn on tone mapping and the soft room reflection for a renderer and its scenes.
export function applyLook(renderer, ...scenes) {
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  // Blocky: the model cubes are matte and skip tone mapping (plastic() below), while the palette
  // cubes keep the game's glossy look (Ben: "keep the light blue background and cube selection").
  if (BLOCKY) {
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  }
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
    // Blocky: the shiny room light is only for the glossy palette cubes. On the matte model cubes it
    // washed the colors out (whites went pure white with no shading).
    if (BLOCKY && !s.userData.hud) continue;
    s.environment = env;
    // Blocky palette cubes: lit like the model (addLookLights), with only a faint reflection for the gloss
    s.environmentIntensity = BLOCKY ? PALETTE_ENV : ENV_STRENGTH;
  }
}

// Lights to pair with the reflection: the original hemisphere + sun, toned down because the
// room reflection now adds light too.
export function addLookLights(scene, { hud = false } = {}) {
  if (BLOCKY) {
    scene.add(new THREE.AmbientLight(0xffffff, BLOCKY_LOOK.ambient * Math.PI));
    const sun = new THREE.DirectionalLight(0xffffff, BLOCKY_LOOK.sun * Math.PI) // three.js matte light is 1/pi of its strength;
    sun.position.set(...BLOCKY_LOOK.sunFrom);
    if (BLOCKY_LOOK.shadowDark > 0 && !hud) {
      sun.castShadow = true;
      sun.shadow.mapSize.set(2048, 2048);
      sun.shadow.intensity = BLOCKY_LOOK.shadowDark;
      sun.shadow.bias = -0.0004;
      sun.shadow.normalBias = 0.02;
      const c = sun.shadow.camera;
      c.left = c.bottom = -18;
      c.right = c.top = 18;
      c.near = 0.5;
      c.far = 60;
    }
    scene.add(sun);
    return;
  }
  scene.add(new THREE.HemisphereLight(0xffffff, 0x7a7a7a, 1.0));
  const sun = new THREE.DirectionalLight(0xffffff, 1.4);
  sun.position.set(4, 8, 6); // original position
  scene.add(sun);
}

// Blocky look: richer, slightly lighter version of a palette color (greys, black and white unchanged).
export function brighter(hex) {
  const c = new THREE.Color(hex);
  const hsl = {};
  c.getHSL(hsl);
  if (hsl.s < 0.12 || hsl.l < 0.12 || hsl.l > 0.94) return c;
  c.setHSL(hsl.h, Math.min(1, hsl.s * BLOCKY_LOOK.saturation), hsl.l + (1 - hsl.l) * BLOCKY_LOOK.lift);
  return c;
}

export function plastic(hex, extra = {}, style = STYLE) {
  if (style === 'blocky') {
    const { transparent, opacity, depthWrite } = extra; // keep only see-through settings (ghost cube)
    const m = new THREE.MeshLambertMaterial({ color: brighter(hex), flatShading: true, toneMapped: false });
    if (transparent) Object.assign(m, { transparent, opacity, depthWrite });
    return m;
  }
  return new THREE.MeshPhysicalMaterial({ color: hex, ...PLASTIC, ...extra });
}

// The palette cubes (the colors to pick). They keep the glossy look (Ben: "keep the light blue background and
// cube selection"), but in the blocky look they use the model's own richer color and skip tone mapping, so
// a color in the palette looks like the same color on the model (Ben: "the colors on the model look a
// little different than the pallete").
export function paletteMaterial(hex) {
  if (!BLOCKY) return plastic(hex, {}, 'gloss');
  return new THREE.MeshPhysicalMaterial({ color: brighter(hex), ...PLASTIC, toneMapped: false });
}

// Ben: "i like the slightly rounded edges of the cubes but there is too much space between the cubes."
// Cubes now fill 0.985 of the grid (the original drew 0.96), so neighbours nearly touch like snapped
// toy bricks, with only a hairline seam where the rounded edges meet.
export const CUBE_SIZE = BLOCKY ? 1.004 : 0.985; // blocky: cubes overlap a hair, so no seam lines show at all
// The original's 0.96 box: still used for tap hit-testing and hiding checks, so aiming feels the same.
export const HIT_BOX = 0.96;

// Blocky look: one geometry holding only the outside faces of a set of cubes (faces where two cubes
// touch are left out), for still pictures such as the shelf/list pictures. points = [[x, y, z], ...];
// solid = Set of "x,y,z" keys of every cube in the model.
export function outerFacesGeometry(points, solid) {
  const FACES = [
    [[1, 0, 0], [[1, -1, -1], [1, 1, -1], [1, 1, 1], [1, -1, 1]]],
    [[-1, 0, 0], [[-1, -1, 1], [-1, 1, 1], [-1, 1, -1], [-1, -1, -1]]],
    [[0, 1, 0], [[-1, 1, -1], [-1, 1, 1], [1, 1, 1], [1, 1, -1]]],
    [[0, -1, 0], [[-1, -1, 1], [-1, -1, -1], [1, -1, -1], [1, -1, 1]]],
    [[0, 0, 1], [[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]]],
    [[0, 0, -1], [[1, -1, -1], [-1, -1, -1], [-1, 1, -1], [1, 1, -1]]],
  ];
  const pos = [], nor = [], idx = [];
  for (const [x, y, z] of points) {
    for (const [n, corners] of FACES) {
      if (solid.has(`${x + n[0]},${y + n[1]},${z + n[2]}`)) continue;
      const base = pos.length / 3;
      for (const c of corners) {
        pos.push(x + c[0] * 0.5, y + c[1] * 0.5, z + c[2] * 0.5);
        nor.push(...n);
      }
      idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setIndex(idx);
  return g;
}

// A paint drop for the palette's Paint mode: round at the bottom, coming to a soft point at the top,
// about the size of a palette cube.
export function dropGeometry() {
  const pts = [];
  const N = 40;
  for (let i = 0; i <= N; i++) {
    const t = (i / N) * Math.PI; // 0 = tip, pi = bottom
    const r = Math.sin(t) * Math.pow((1 - Math.cos(t)) / 2, 1.1) * 0.78;
    pts.push(new THREE.Vector2(Math.max(r, 1e-4), Math.cos(t) * 0.68 + 0.08));
  }
  const g = new THREE.LatheGeometry(pts, 40);
  g.computeVertexNormals();
  return g;
}

// The visible cube shape: a box with a tiny bevel.
export function cubeGeometry(size, style = STYLE) {
  if (style === 'blocky') return new THREE.BoxGeometry(size, size, size); // sharp edges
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
