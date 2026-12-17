// Placeholder models: 2 series x 4 models, across small / medium / large.
// These are stand-ins until Ben approves real designs through the design agent.
// Each model is built in code so it is easy to tweak.
import { Voxels } from './voxel.js';
import { hollow } from './hollow.js';
import { designOf, onDesignsChange, APPROVED, nameOf, customDesigns, groupOf, newGroups } from './designs.js';

// ---------- Critter series ----------

function duck() {
  const v = new Voxels();
  v.ellipsoid(0, 2, 0, 2.6, 1.8, 3.1, 'yellow'); // body
  v.ellipsoid(0, 3.2, -2.6, 1.2, 1.2, 1.2, 'yellow'); // tail
  v.ellipsoid(0, 5, 1.2, 1.7, 1.7, 1.7, 'yellow'); // head
  v.box(-1, 4, 3, 1, 4, 4, 'orange'); // beak
  v.set(0, 5, 4, 'orange');
  v.paint((x, y, z) => y === 5 && Math.abs(x) === 1 && v.exposed(x, y, z, 0, 0, 1), 'black'); // eyes
  // wings: a slightly orange edge on each side
  v.paint((x, y, z) => y === 2 && Math.abs(x) === 3 && z <= 1 && z >= -2, 'orange');
  return v;
}

function frog() {
  const v = new Voxels();
  v.ellipsoid(0, 1.6, 0, 3.1, 1.7, 2.6, 'green'); // body
  v.paint((x, y, z) => z >= 2 && y <= 1, 'lime'); // belly
  // big eyes on top
  for (const s of [-1, 1]) {
    v.box(s * 2 - 1, 3, 0, s * 2, 4, 1, 'white');
    v.set(s === -1 ? -2 : 2, 4, 1, 'black');
    v.set(s === -1 ? -2 : 2, 3, 1, 'black');
  }
  // mouth line
  v.paint((x, y, z) => y === 2 && Math.abs(x) <= 2 && v.exposed(x, y, z, 0, 0, 1), 'rose');
  // feet
  for (const s of [-1, 1]) v.box(s * 3 - 1, 0, 1, s * 3 + 1, 0, 3, 'forest');
  return v;
}

function pig() {
  const v = new Voxels();
  v.ellipsoid(0, 3, -1, 3.3, 2.9, 4.3, 'pink'); // body
  v.ellipsoid(0, 4, 3.6, 2.7, 2.6, 2.4, 'pink'); // head
  v.box(-1, 2, 6, 1, 4, 6, 'rose'); // snout
  v.set(-1, 3, 6, 'black');
  v.set(1, 3, 6, 'black');
  v.paint((x, y, z) => y === 5 && Math.abs(x) === 2 && v.exposed(x, y, z, 0, 0, 1), 'black'); // eyes
  // ears
  for (const s of [-1, 1]) {
    v.box(s * 2 - (s > 0 ? 0 : 1), 6, 3, s * 2 + (s > 0 ? 1 : 0), 6, 4, 'rose');
    v.set(s * 2, 7, 3, 'rose');
  }
  // legs
  for (const x of [-2, 2]) for (const z of [-4, 1]) v.box(x, -1, z, x, 1, z + 1, 'rose');
  // curly tail
  v.set(0, 4, -6, 'rose');
  v.set(0, 5, -6, 'rose');
  v.set(1, 5, -6, 'rose');
  return v;
}

function panda() {
  const v = new Voxels();
  v.ellipsoid(0, 3.4, 0, 4.0, 3.6, 3.4, 'white'); // body
  v.ellipsoid(0, 8.6, 0.6, 3.6, 3.1, 3.2, 'white'); // head
  // ears
  for (const s of [-1, 1]) v.ellipsoid(s * 3, 11.4, 0, 1.2, 1.2, 1, 'black');
  // eye patches + eyes
  for (const s of [-1, 1]) {
    v.paint((x, y, z) => (y === 9 || y === 8) && (x === s * 1 || x === s * 2) && v.exposed(x, y, z, 0, 0, 1), 'black');
    v.paint((x, y, z) => y === 9 && x === s * 1 && v.exposed(x, y, z, 0, 0, 1), 'white');
  }
  v.paint((x, y, z) => y === 7 && x === 0 && v.exposed(x, y, z, 0, 0, 1), 'black'); // nose
  // black arms (a band around the shoulders) and legs
  v.paint((x, y, z) => y >= 4 && y <= 5, 'black');
  for (const s of [-1, 1]) {
    v.ellipsoid(s * 3.4, 3.6, 2.2, 1.2, 1.6, 1.4, 'black'); // arms
    v.ellipsoid(s * 2.3, 1, 3, 1.4, 1.3, 1.6, 'black'); // legs
  }
  // pink paw pads
  for (const s of [-1, 1]) v.paint((x, y, z) => y === 1 && x === s * 2 && v.exposed(x, y, z, 0, 0, 1), 'pink');
  // bamboo in hand
  v.box(-5, 2, 3, -5, 8, 3, 'lime');
  v.set(-5, 5, 3, 'forest');
  v.set(-6, 8, 3, 'forest');
  return v;
}

// ---------- Sweet series ----------

function iceCream() {
  const v = new Voxels();
  v.cylinder(0, 0, (y) => 0.3 + y * 0.32, 0, 6, 'tan'); // cone
  v.paint((x, y, z) => (x + y + z) % 3 === 0 && y < 6, 'brown'); // waffle
  v.ellipsoid(0, 8, 0, 2.7, 2.4, 2.7, 'pink'); // scoop
  v.paint((x, y, z, c) => c === 'pink' && y === 7 && (x + z) % 2 === 0, 'rose'); // drip edge
  v.set(0, 11, 0, 'cherry');
  v.set(0, 12, 0, 'forest');
  return v;
}

function strawberry() {
  const v = new Voxels();
  v.cylinder(0, 0, (y) => [0.8, 1.6, 2.2, 2.6, 2.8, 2.8, 2.4][y], 0, 6, 'red');
  v.paint((x, y, z) => (x * 3 + y * 5 + z * 7) % 6 === 0 && y < 6, 'yellow'); // seeds
  v.cylinder(0, 0, 2.2, 7, 7, 'green'); // leaves
  v.del(-2, 7, 0); v.del(2, 7, 0); v.del(0, 7, 2); v.del(0, 7, -2);
  v.set(0, 8, 0, 'forest');
  v.set(0, 9, 0, 'forest');
  return v;
}

function donut() {
  const v = new Voxels();
  const R = 4.2, r = 1.9;
  for (let x = -7; x <= 7; x++)
    for (let y = -3; y <= 3; y++)
      for (let z = -7; z <= 7; z++) {
        const q = Math.hypot(x, z) - R;
        if (q * q + (y * 1.15) ** 2 <= r * r) v.set(x, y, z, y >= 1 ? 'pink' : 'tan');
      }
  // icing drips on the outer edge
  v.paint((x, y, z) => y === 0 && Math.hypot(x, z) > 5 && (x * 7 + z * 3) % 4 === 0, 'pink');
  // sprinkles
  const sprinkle = ['yellow', 'blue', 'white', 'mint', 'lilac'];
  let i = 0;
  v.paint((x, y, z, c) => c === 'pink' && v.exposed(x, y, z, 0, 1, 0) && (x * 5 + z * 11) % 7 === 0, 'yellow');
  v.each((x, y, z, c) => {
    if (c === 'yellow') v.set(x, y, z, sprinkle[i++ % sprinkle.length]);
  });
  return v;
}

function cake() {
  const v = new Voxels();
  v.cylinder(0, 0, 4.7, 0, 1, 'choco'); // sponge
  v.cylinder(0, 0, 4.7, 2, 2, 'cream'); // cream layer
  v.cylinder(0, 0, 4.7, 3, 4, 'choco'); // sponge
  v.cylinder(0, 0, 4.7, 5, 5, 'pink'); // icing
  // drips down the side
  v.paint((x, y, z) => y === 4 && Math.hypot(x, z) > 3.8 && (x * 3 + z * 5) % 3 === 0, 'pink');
  // cherries on top
  for (const [x, z] of [[3, 0], [-3, 0], [0, 3], [0, -3]]) v.set(x, 6, z, 'cherry');
  // candle with flame
  v.box(0, 6, 0, 0, 8, 0, 'sky');
  v.set(0, 9, 0, 'yellow');
  v.set(0, 10, 0, 'orange');
  // plate
  v.cylinder(0, 0, 5.6, -1, -1, 'white');
  return v;
}

// ---------- Space series (Ben: "I want to do a solar system series") ----------
// Planets are hollow blocky balls (a shell about 2 cubes thick), so every cube is one the player can see
// and the tap counts stay sensible now that every cube is placed by hand (blocky app).

// t = how thick the shell is; the biggest ones use a thinner shell so they stay buildable by hand.
function shell(r, colour, t = 1.7) {
  const v = new Voxels();
  const R = Math.ceil(r);
  for (let x = -R; x <= R; x++)
    for (let y = -R; y <= R; y++)
      for (let z = -R; z <= R; z++) {
        const d = Math.hypot(x, y, z);
        if (d <= r + 0.05 && d > r - t) v.set(x, y, z, colour);
      }
  // Ben dislikes single cubes sticking out ("pointy and jagged"): drop any cube with only one neighbour.
  v.each((x, y, z) => {
    const n = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]].filter(([a, b, c]) => v.has(x + a, y + b, z + c)).length;
    if (n <= 1) v.del(x, y, z);
  });
  return v;
}
// A steady pseudo-random number for a spot, so patterns look natural but never change.
const spot = (x, y, z, seed = 1) => {
  const s = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719 + seed * 4.1) * 43758.5453;
  return s - Math.floor(s);
};
// Smooth blobs (continents, patches): a few overlapping waves.
const blob = (x, y, z, seed) =>
  Math.sin(x * 0.9 + seed) + Math.sin(z * 0.8 + seed * 2) + Math.sin(y * 1.1 + x * 0.5 + seed * 3) + Math.sin((x + z) * 0.6 + seed);

function sun() {
  const v = shell(8, 'yellow', 1.1);
  v.paint((x, y, z) => blob(x, y, z, 2) > 1.6, 'orange');
  v.paint((x, y, z) => spot(x, y, z, 3) > 0.93, 'red');
  return v;
}
function mercury() {
  const v = shell(2.5, 'grey');
  v.paint((x, y, z) => spot(x, y, z, 5) > 0.78, 'slate'); // craters
  return v;
}
function venus() {
  const v = shell(3.5, 'cream');
  v.paint((x, y, z) => Math.sin(y * 1.3 + Math.sin(x * 0.7) * 1.5) > 0.35, 'tan'); // swirly clouds
  return v;
}
function earth() {
  const v = shell(3.5, 'blue');
  v.paint((x, y, z) => Math.abs(y) < 3 && blob(x, y, z, 7) > 1.1, 'green'); // land
  v.paint((x, y, z) => blob(x, y, z, 7) > 2.3 && Math.abs(y) < 2, 'tan'); // deserts
  v.paint((x, y, z) => Math.abs(y) >= 3, 'white'); // ice caps
  v.paint((x, y, z) => Math.abs(y) < 3 && spot(x, y, z, 9) > 0.9, 'white'); // a few clouds
  return v;
}
function mars() {
  const v = shell(3.1, 'rust');
  v.paint((x, y, z) => blob(x, y, z, 4) > 1.4, 'brown');
  v.paint((x, y, z) => y >= 3 || (y === 2 && Math.abs(x) + Math.abs(z) <= 1), 'white'); // north polar cap
  return v;
}
function jupiter() {
  const v = shell(6.5, 'cream', 1.3);
  const bands = ['cream', 'tan', 'cream', 'brown', 'tan', 'cream', 'tan', 'brown', 'cream', 'tan'];
  v.paint(() => true, 'cream');
  v.each((x, y, z) => v.set(x, y, z, bands[Math.min(bands.length - 1, Math.floor((y + 7) * bands.length / 14))]));
  // the Great Red Spot, on the front
  v.paint((x, y, z) => z > 3.5 && Math.hypot((x - 2) / 2.2, (y + 2) / 1.2) <= 1, 'rust');
  return v;
}
function saturn() {
  const v = shell(5.5, 'cream', 1.3);
  v.paint((x, y, z) => Math.abs(y) % 3 === 1, 'yellow');
  v.paint((x, y, z) => Math.abs(y) >= 4.5, 'tan');
  // the rings: a flat disc around the middle, touching the planet
  for (let x = -10; x <= 10; x++)
    for (let z = -10; z <= 10; z++) {
      const d = Math.hypot(x, z);
      if (d > 5.0 && d <= 9.3) v.set(x, 0, z, d > 8.2 ? 'grey' : d > 7 ? 'tan' : 'cream');
    }
  return v;
}
function uranus() {
  const v = shell(4.5, 'mint');
  v.paint((x, y, z) => y >= 3, 'sky');
  return v;
}
function neptune() {
  const v = shell(4.4, 'blue');
  v.paint((x, y, z) => Math.abs(y) % 3 === 2, 'navy');
  v.paint((x, y, z) => y === -1 && z > 2 && x > 0 && x < 4, 'white'); // a bright storm streak
  return v;
}

export const SIZES = {
  S: { name: 'Small', min: 50, max: 150 },
  M: { name: 'Medium', min: 200, max: 350 },
  L: { name: 'Large', min: 400, max: 600 },
};

export const SERIES = [
  {
    id: 'critter',
    name: 'Critter',
    colorSet: { name: 'Critter colours', colors: ['pink', 'rose', 'lime', 'forest', 'grey', 'cream'] },
    models: [
      { id: 'duck', name: 'Rubber Duck', build: duck },
      { id: 'frog', name: 'Frog', build: frog },
      { id: 'pig', name: 'Piglet', build: pig },
      { id: 'panda', name: 'Panda', build: panda },
    ],
  },
  {
    id: 'sweet',
    name: 'Sweet',
    colorSet: { name: 'Sweet colours', colors: ['tan', 'choco', 'mint', 'lilac', 'cherry', 'sky'] },
    models: [
      { id: 'icecream', name: 'Ice Cream', build: iceCream },
      { id: 'strawberry', name: 'Strawberry', build: strawberry },
      { id: 'donut', name: 'Donut', build: donut },
      { id: 'cake', name: 'Birthday Cake', build: cake },
    ],
  },
  {
    id: 'space',
    name: 'Space',
    colorSet: { name: 'Space colours', colors: ['rust', 'navy', 'slate', 'mint', 'sky', 'tan'] },
    models: [
      { id: 'sun', name: 'Sun', build: sun },
      { id: 'mercury', name: 'Mercury', build: mercury },
      { id: 'venus', name: 'Venus', build: venus },
      { id: 'earth', name: 'Earth', build: earth },
      { id: 'mars', name: 'Mars', build: mars },
      { id: 'jupiter', name: 'Jupiter', build: jupiter },
      { id: 'saturn', name: 'Saturn', build: saturn },
      { id: 'uranus', name: 'Uranus', build: uranus },
      { id: 'neptune', name: 'Neptune', build: neptune },
    ],
  },
];

export const STARTER_COLORS = { name: 'Starter colours', colors: ['white', 'black', 'red', 'orange', 'yellow', 'green', 'blue', 'brown'] };

// Build every model once and attach its cube map, piece count, size and secret number.
// The cubes come from the Design Studio data when there is any (designs.js), else the placeholder code.
const cache = new Map();

// Ben's Studio renames: series (group) names and their colour-set names follow them everywhere.
// New groups made in the Studio join SERIES after the built-in ones. Their colour set is the colours
// their designs use (filled in by allModels).
function addNewGroups() {
  for (const g of newGroups()) {
    if (SERIES.some((s) => s.id === g.id)) continue;
    SERIES.push({ id: g.id, name: g.name, made: true, colorSet: { name: `${g.name} colours`, colors: [] }, models: [] });
  }
}
function applyNames() {
  addNewGroups();
  for (const s of SERIES) {
    s.baseName = s.baseName || s.name;
    s.colorSet.baseName = s.colorSet.baseName || s.colorSet.name;
    s.name = nameOf('series', s.id, s.baseName);
    s.colorSet.name = s.name === s.baseName ? s.colorSet.baseName : `${s.name} colours`;
  }
}
applyNames();
onDesignsChange(() => (cache.clear(), applyNames()));

// Size tier from the piece count; a count between tiers goes to the nearest one.
export function sizeFor(n) {
  let best = 'S', bestD = Infinity;
  for (const [k, r] of Object.entries(SIZES)) {
    const d = n < r.min ? r.min - n : n > r.max ? n - r.max : 0;
    if (d < bestD) (best = k), (bestD = d);
  }
  return best;
}

export function placeholderCubes(id) {
  for (const s of SERIES) for (const m of s.models) if (m.id === id) return m.build().normalised();
  return null;
}

export function allModels() {
  if (cache.size) return [...cache.values()];
  // Every design with the group it is in now (Studio moves: groupOf), in code order, then sketch designs.
  const known = new Set(SERIES.map((s) => s.id));
  const every = [
    ...SERIES.flatMap((s) => s.models.map((m) => ({ m, home: s.id }))),
    ...customDesigns().map((c) => ({ m: { id: c.id, name: c.name, custom: true, build: () => new Voxels() }, home: c.series })),
  ].map((e) => ({ ...e, group: known.has(groupOf(e.m.id, e.home)) ? groupOf(e.m.id, e.home) : e.home }));
  for (const s of SERIES) {
    // Designs moved in go after the group's own ones, so the others keep their numbers.
    const mine = every.filter((e) => e.group === s.id);
    const ordered = [...mine.filter((e) => e.group === e.home), ...mine.filter((e) => e.group !== e.home)].map((e) => e.m);
    if (s.made) {
      const counts = {};
      for (const m of ordered) for (const c of (designOf(m.id).cubes || m.build().normalised()).values()) counts[c] = (counts[c] || 0) + 1;
      s.colorSet.colors = Object.keys(counts).sort((a, b) => counts[b] - counts[a]).slice(0, 6);
    }
    ordered.forEach((m, i) => {
      const d = designOf(m.id);
      const cubes = hollow(d.cubes || m.build().normalised()); // every model is hollow (hollow.js)
      const n = cubes.size;
      cache.set(m.id, {
        ...m, name: nameOf('models', m.id, m.name), series: s.id, seriesName: s.name, number: i + 1, secretName: `${s.name} ${i + 1}`,
        cubes, pieces: n, size: sizeFor(n), status: d.status, approved: d.status === APPROVED, edited: d.edited,
      });
    });
  }
  return [...cache.values()];
}
export const getModel = (id) => (allModels(), cache.get(id));
export const getSeries = (id) => SERIES.find((s) => s.id === id);
// What players get: only designs Ben has approved in the Design Studio.
export const liveModels = () => allModels().filter((m) => m.approved);
