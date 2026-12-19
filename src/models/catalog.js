// Placeholder models: 2 series x 4 models, across small / medium / large.
// These are stand-ins until Ben approves real designs through the design agent.
// Each model is built in code so it is easy to tweak.
import { Voxels } from './voxel.js';
import { designOf, onDesignsChange, APPROVED, nameOf, customDesigns, groupOf, newGroups, groupDeleted } from './designs.js';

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

// Ben: "ice cream sundae ... neapolitan scoops so one vanilla one strawberry and one chocolate scoop with
// bananas on the side and sprinkles and a cherry on top. classic sundae". Rebuilt from Ben's reference photo
// (a clay banana split): "one red square to represent the cherry ... make that the reference point for the
// size of the other items" and sprinkles one cube each, like the donut.
function sundae() {
  const v = new Voxels();
  // light blue boat dish, rounded at the ends, wider at the top
  for (let y = 0; y <= 2; y++)
    for (let x = -9; x <= 9; x++)
      for (let z = -5; z <= 5; z++)
        if ((x / (6.6 + y)) ** 2 + (z / (3 + y * 0.7)) ** 2 <= 1) v.set(x, y, z, 'sky');
  // a banana half along the front and the back, with a chocolate zigzag on top
  for (const [z0, z1] of [[3, 4], [-4, -3]]) {
    const out = z0 < 0 ? z0 : z1;
    v.box(-6, 3, z0, 6, 4, z1, 'yellow');
    for (const x of [-6, 6]) { v.del(x, 4, z0); v.del(x, 4, z1); v.del(x, 3, out); } // rounded tips
    for (let x = -5; x <= 5; x++) v.set(x, 4, (x + 8) % 2 ? z0 : z1, 'choco'); // zigzag
  }
  v.del(0, 0, -3); v.del(0, 0, 3); // Ben's Studio edit: no whipped cream at the ends, two dish cubes out
  // three round scoops (about five cherries wide): vanilla with fudge, strawberry, chocolate with fudge
  for (const [x, c, fudge] of [[-5, 'cream', true], [0, 'pink', false], [5, 'brown', true]]) {
    v.ellipsoid(x, 5, 0, 2.45, 2.45, 2.45, c);
    if (fudge) v.paint((px, py, pz, pc) => pc === c && Math.abs(px - x) <= 3 && (py >= 7 || (py === 6 && (px + pz) % 2 === 0)), 'choco'); // a cap of fudge with drips
    v.box(x - 1, 8, 0, x + 1, 8, 0, 'white'); // a flat swirl of whipped cream
    v.box(x, 8, -1, x, 8, 1, 'white');
    v.set(x, 9, 0, 'red'); // the cherry: one cube
  }
  // sprinkles, one cube each, like the donut
  const sprinkle = ['yellow', 'blue', 'white', 'mint', 'lilac'];
  let i = 0;
  v.each((x, y, z, c) => {
    if (['choco', 'pink'].includes(c) && y >= 5 && Math.abs(z) <= 3 && spot(x, y, z, 21) > 0.68 && DIRS6.some(([a, b, d]) => !v.has(x + a, y + b, z + d)) && !DIRS6.some(([a, b, d]) => sprinkle.includes(v.get(x + a, y + b, z + d)) && v.get(x + a, y + b, z + d) !== 'white'))
      v.set(x, y, z, sprinkle[i++ % sprinkle.length]);
  });
  // Ben: "the ice cream looks like it has one layer too many on the bottom creating a tube. i think we can
  // get rid of the bottom layer and bring all of the icecream down one." Everything between the bananas
  // above the dish (scoops and their toppings) drops one; the scoops' narrow bottom row goes.
  const scoops = [];
  v.each((x, y, z, c) => y >= 3 && Math.abs(z) <= 2 && (scoops.push([x, y, z, c]), v.del(x, y, z)));
  for (const [x, y, z, c] of scoops) if (y > 3) v.set(x, y - 1, z, c);
  return v;
}
const DIRS6 = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];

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

// Ben: "I need 3 more dessert items" (2026-12-19). Drafts for the Studio, made to the rules learned so far:
// the smallest detail (a sprinkle, a cherry, a strawberry) is 1 cube and sets the scale; details stay single
// cubes; toppings are caps and drips; no big flat one-color areas (the white sheep was "very boring to
// make"); and the insides have something to find, since every cube is placed by hand.

// A cupcake: a pleated paper case (sky and white), a muffin top, a pink swirl with a rose seam spiralling up,
// one-cube sprinkles and a cherry. Inside: tan cake with chocolate chips.
function cupcake() {
  const v = new Voxels();
  const caseR = (y) => 2.5 + y * 0.25;
  v.cylinder(0, 0, caseR, 0, 4, 'white');
  const pleat = (x, z) => Math.floor((Math.atan2(z, x) + Math.PI) / (Math.PI / 6)) % 2 === 0;
  v.paint((x, y, z) => pleat(x, z), 'sky');
  // the cake inside the paper, with chocolate chips
  v.paint((x, y, z) => y >= 1 && Math.hypot(x, z) < caseR(y) - 0.9, 'tan');
  v.paint((x, y, z, c) => c === 'tan' && spot(x, y, z, 5) > 0.8, 'choco');
  v.cylinder(0, 0, 3.6, 5, 5, 'tan'); // the muffin top peeking out over the paper
  // frosting swirl, narrower each turn
  [3.1, 2.6, 2.0, 1.3].forEach((r, i) => v.cylinder(0, 0, r, 6 + i, 6 + i, 'pink'));
  // a rose seam on the outside of each turn, a quarter further round each time: reads as a swirl
  v.paint((x, y, z, c) => {
    if (c !== 'pink' || !DIRS6.slice(0, 2).concat(DIRS6.slice(4)).some(([a, , d]) => !v.has(x + a, y, z + d))) return false;
    const a = (Math.atan2(z, x) + Math.PI * 2 - (y - 6) * (Math.PI / 2)) % (Math.PI * 2);
    return a < 0.9;
  }, 'rose');
  // sprinkles, one cube each, never touching each other
  const sprinkle = ['yellow', 'mint', 'lilac', 'sky', 'white'];
  let i = 0;
  v.each((x, y, z, c) => {
    if (c === 'pink' && v.exposed(x, y, z, 0, 1, 0) && spot(x, y, z, 9) > 0.35
      && !DIRS6.some(([a, b, d]) => sprinkle.includes(v.get(x + a, y + b, z + d))))
      v.set(x, y, z, sprinkle[i++ % sprinkle.length]);
  });
  v.set(0, 10, 0, 'cherry');
  return v;
}

// Three macarons stacked up: pink with a jam middle, mint with chocolate ganache, lilac with cream and a
// chocolate drizzle on top. Each has a frilly foot (the ruffled edge) and a filling set in from the shells.
function macarons() {
  const v = new Voxels();
  const stack = [
    { shell: 'pink', frill: 'rose', fill: 'cream', core: 'cherry' },
    { shell: 'mint', frill: 'white', fill: 'choco', core: 'brown' },
    { shell: 'lilac', frill: 'white', fill: 'cream', core: 'yellow' },
  ];
  stack.forEach((m, n) => {
    const y = n * 6;
    v.cylinder(0, 0, 2.3, y, y, m.shell); // rounded bottom
    v.cylinder(0, 0, 3.2, y + 1, y + 1, m.shell); // bottom shell's foot
    v.cylinder(0, 0, 2.7, y + 2, y + 2, m.fill); // the filling, set in
    v.cylinder(0, 0, 1.2, y + 2, y + 2, m.core); // a surprise in the middle
    v.cylinder(0, 0, 3.2, y + 3, y + 3, m.shell); // top shell's foot
    v.cylinder(0, 0, 3.0, y + 4, y + 4, m.shell);
    v.cylinder(0, 0, 2.3, y + 5, y + 5, m.shell); // dome
    // frilly feet: every other cube round the outside edge
    v.paint((x, py, z) => (py === y + 1 || py === y + 3) && Math.hypot(x, z) > 2.5 && (x + z + py) % 2 === 0, m.frill);
    // inside each shell it's softer and paler: a surprise while building
    v.paint((x, py, z, c) => c === m.shell && (py === y + 1 || py === y + 4) && Math.hypot(x, z) < 1.5, 'white');
  });
  // chocolate drizzle over the top macaron: thin lines, a cap that runs off the edge
  v.paint((x, y, z, c) => c === 'lilac' && y >= 16 && v.exposed(x, y, z, 0, 1, 0) && (x + 2 * z + 30) % 4 === 0, 'choco');
  return v;
}

// A slice of strawberry shortcake: sponge, a cream filling with strawberries showing on the cut sides (and
// more hidden inside), sponge again, a cream top with two whipped dollops and a strawberry on each.
// The outside of the sponge is browned.
function shortcake() {
  const v = new Voxels();
  const R = 10.5, half = 0.62;
  for (let x = -8; x <= 8; x++)
    for (let z = 0; z <= 11; z++) {
      const r = Math.hypot(x, z);
      if (r > R || r < 1.5 || Math.abs(Math.atan2(x, z)) > half) continue;
      for (let y = 0; y <= 5; y++) v.set(x, y, -z, y === 2 || y === 5 ? 'white' : 'cream'); // tip towards the player, cut sides showing
    }
  // browned crust round the outside edge of the sponge
  v.paint((x, y, z, c) => c === 'cream' && Math.hypot(x, z) > R - 1.1, 'tan');
  v.paint((x, y, z, c) => c === 'cream' && spot(x, y, z, 7) > 0.93, 'straw'); // little crumbs in the sponge
  // strawberries in the filling: every other cube along the cut sides, some hidden inside
  const side = (x, z) => !v.has(x + 1, 2, z) || !v.has(x - 1, 2, z);
  v.paint((x, y, z) => y === 2 && ((side(x, z) && z % 2 === 0) || (!side(x, z) && spot(x, y, z, 3) > 0.7)), 'red');
  // two whipped dollops (a little plus of cream) with a strawberry on each
  for (const [x, z] of [[-2, -8], [2, -8]]) {
    v.box(x - 1, 6, z, x + 1, 6, z, 'white');
    v.box(x, 6, z - 1, x, 6, z + 1, 'white');
    v.set(x, 7, z, 'red');
  }
  v.set(0, 6, -5, 'red'); // and one more strawberry nearer the tip
  // a piped cream edge along the back, with a strawberry every third cube
  v.each((x, y, z) => {
    if (y === 5 && Math.hypot(x, z) > R - 1.1 && !v.has(x, 6, z)) v.set(x, 6, z, (x + 21) % 3 === 0 ? 'red' : 'white');
  });
  return v;
}

// Ben: "I want a tiramisu model in the desserts" (2026-12-19). A square of tiramisu with its layers on the
// cut sides: two layers of coffee-soaked ladyfingers (on the front and back each finger's end shows tan over
// a soaked brown bottom row, with a brown gap between fingers; the sides show the soaked bottom row and
// speckled tops), two thick pale cream layers, then a cap of cocoa with darker specks and the odd speck run
// down the edge. On top: two cream dollops, one with a chocolate curl, one with a mint leaf. Inside the
// ladyfingers: tan with soaked brown spots; inside the cream: the odd paler fleck.
function tiramisu() {
  const v = new Voxels();
  const X = 3, Z0 = -3, Z1 = 2;
  for (let x = -X; x <= X; x++)
    for (let z = Z0; z <= Z1; z++)
      for (let y = 0; y <= 8; y++) {
        const finger = y <= 1 || y === 4 || y === 5;
        const lo = y === 0 || y === 4; // the bottom row of each ladyfinger layer soaks up the most coffee
        let c;
        if (finger) {
          const front = z === Z0 || z === Z1, side = Math.abs(x) === X;
          if (front) c = lo || (x + 9) % 3 === 0 ? 'brown' : 'tan'; // finger ends, a gap between each
          else if (side) c = lo || spot(x, y, z, 4) > 0.75 ? 'brown' : 'tan';
          else c = spot(x, y, z, 2) > 0.6 ? 'brown' : 'tan'; // inside: soaked spots
        } else if (y === 8) c = spot(x, y, z, 6) > 0.7 ? 'choco' : 'brown'; // cocoa dusting
        else c = spot(x, y, z, 8) > 0.85 ? 'white' : 'cream'; // mascarpone, with a few paler flecks
        v.set(x, y, z, c);
      }
  // the odd speck of cocoa run down over the top edge
  v.paint((x, y, z, c) => y === 7 && c === 'cream' && (Math.abs(x) === X || z === Z0 || z === Z1) && spot(x, y, z, 11) > 0.8, 'brown');
  // two cream dollops (a plus with a cube on top): a chocolate curl on one, a mint leaf on the other
  const dollop = (x, z, top) => {
    v.box(x - 1, 9, z, x + 1, 9, z, 'white');
    v.box(x, 9, z - 1, x, 9, z + 1, 'white');
    v.set(x, 10, z, top);
  };
  dollop(1, -1, 'choco');
  v.set(2, 10, -1, 'choco'); // the curl rolls over the side of its dollop
  v.set(2, 9, -1, 'choco');
  dollop(-2, 1, 'mint');
  v.set(-2, 11, 1, 'green'); // the leaf's stem
  return v;
}

// Ben: "i need one more dessert" (2026-12-19). A stack of pancakes on a plate, picked to read from its
// shape alone: four round pancakes with a darker golden seam set in between each (so the stack shows as
// lines), syrup in a cap on top running down the sides in drips, a butter pat, and blueberries. Inside each
// pancake it's fluffy and pale; the plate has a blue rim.
function pancakes() {
  const v = new Voxels();
  const R = 4.1, ang = (x, z) => (Math.atan2(z, x) + Math.PI * 2) % (Math.PI * 2);
  v.cylinder(0, 0, 5.4, 0, 0, 'white'); // plate
  v.paint((x, y, z) => y === 0 && Math.hypot(x, z) > 4.6, 'sky'); // its rim
  for (let i = 0; i < 4; i++) {
    const y = 1 + i * 2;
    v.cylinder(0, 0, R, y, y, 'tan'); // a pancake
    v.paint((x, py, z) => py === y && Math.hypot(x, z) < R - 1.2, 'cream'); // fluffy inside
    if (i < 3) v.cylinder(0, 0, R - 0.9, y + 1, y + 1, 'brown'); // golden seam, set in
  }
  // syrup: a cap on the top pancake, and drips running down the sides at a few places
  v.paint((x, y, z) => y === 7 && v.exposed(x, y, z, 0, 1, 0) && Math.hypot(x, z) < 3.3, 'orange');
  const drips = [[0.3, 3], [1.9, 2], [3.4, 4], [4.7, 2], [5.6, 3]]; // [angle, pancakes down]
  v.each((x, y, z, c) => {
    if (c !== 'tan' || Math.hypot(x, z) < R - 1.2) return;
    for (const [a, n] of drips) {
      const d = Math.abs(ang(x, z) - a);
      if (Math.min(d, Math.PI * 2 - d) < 0.28 && y >= 9 - n * 2) v.set(x, y, z, 'orange');
    }
  });
  v.box(-1, 8, -1, 0, 8, 0, 'yellow'); // butter pat
  v.set(0, 9, -1, 'yellow');
  for (const [x, z] of [[2, 1], [-2, 2], [1, -2], [-1, 2]]) v.set(x, 8, z, 'navy'); // blueberries
  return v;
}

// Ben: "why don't we keep it simple and do chocolate chip cookie" (2026-12-19). A round cookie standing on
// its edge so the round face shows on the shelf, three cubes thick, with a bite out of the top corner. Golden
// edge, single-cube chocolate chips on both faces (never touching), softer pale dough in the middle with
// hidden chips, and the bite shows the soft inside.
function cookie() {
  const v = new Voxels();
  const R = 5.6;
  // the bite: two round tooth marks side by side, so its edge is scalloped, not a straight cut
  const bites = [[2.6, 5.3, 2.0], [5.3, 2.6, 2.0]];
  const inBite = (x, y, grow = 0) => bites.some(([bx, by, br]) => Math.hypot(x - bx, y - by) < br + grow);
  for (let x = -6; x <= 6; x++)
    for (let y = -6; y <= 6; y++) {
      const r = Math.hypot(x, y);
      if (r > R || inBite(x, y)) continue;
      for (let z = -1; z <= 1; z++) v.set(x, y, z, r > R - 1.1 ? 'brown' : z === 0 ? 'cream' : 'tan');
    }
  // the bite shows the soft inside
  v.paint((x, y, z) => inBite(x, y, 1.1) && Math.hypot(x, y) <= R - 1.1, 'cream');
  // chips: single cubes on both faces, none touching another; a few hidden in the middle
  const chip = (x, y, z) => [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [1, 1, 0], [-1, -1, 0], [1, -1, 0], [-1, 1, 0]].some(([a, b]) => v.get(x + a, y + b, z) === 'choco');
  v.each((x, y, z, c) => {
    if ((c === 'tan' || (c === 'cream' && z === 0)) && spot(x, y, z, 13) > (z === 0 ? 0.8 : 0.62) && !chip(x, y, z)) v.set(x, y, z, 'choco');
  });
  return v;
}

// ---------- Space series (Ben: "I want to do a solar system series") ----------
// Planets are solid blocky balls. Ben: "If it was a human i think they would just go layer by layer" and
// "have the insides be a different color like expressing the core of it". The surface patterns are painted
// first, then layers() recolors the cubes inside (not on the surface) by how deep they are.

function shell(r, color) {
  const v = new Voxels();
  const R = Math.ceil(r);
  for (let x = -R; x <= R; x++)
    for (let y = -R; y <= R; y++)
      for (let z = -R; z <= R; z++) {
        const d = Math.hypot(x, y, z);
        if (d <= r + 0.05) v.set(x, y, z, color);
      }
  // Ben dislikes single cubes sticking out ("pointy and jagged"): drop any cube with only one neighbour.
  v.each((x, y, z) => {
    const n = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]].filter(([a, b, c]) => v.has(x + a, y + b, z + c)).length;
    if (n <= 1) v.del(x, y, z);
  });
  return v;
}
// The inside of a planet, roughly how it is really built: [[fraction of the radius, color], ...] from the
// centre out. Only cubes with no open side are recolored, so the surface keeps its look.
const SIDES = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
function layers(v, r, list) {
  const inner = [];
  v.each((x, y, z) => SIDES.every(([a, b, c]) => v.has(x + a, y + b, z + c)) && inner.push([x, y, z]));
  for (const [x, y, z] of inner) {
    const f = Math.hypot(x, y, z) / r;
    const hit = list.find(([upTo]) => f <= upTo);
    if (hit) v.set(x, y, z, hit[1]);
  }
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
  const v = shell(8, 'yellow');
  v.paint((x, y, z) => blob(x, y, z, 2) > 1.6, 'orange');
  v.paint((x, y, z) => spot(x, y, z, 3) > 0.93, 'red');
  return layers(v, 8, [[0.3, 'white'], [0.7, 'orange'], [1, 'red']]); // core, radiative zone, convection zone
}
function mercury() {
  const v = shell(2.5, 'grey');
  v.paint((x, y, z) => spot(x, y, z, 5) > 0.78, 'slate'); // craters
  return layers(v, 2.5, [[0.85, 'orange'], [1, 'slate']]); // a huge iron core
}
function venus() {
  const v = shell(3.5, 'cream');
  v.paint((x, y, z) => Math.sin(y * 1.3 + Math.sin(x * 0.7) * 1.5) > 0.35, 'tan'); // swirly clouds
  return layers(v, 3.5, [[0.5, 'yellow'], [1, 'orange']]); // core, mantle
}
function earth() {
  const v = shell(3.5, 'blue');
  v.paint((x, y, z) => Math.abs(y) < 3 && blob(x, y, z, 7) > 1.1, 'green'); // land
  v.paint((x, y, z) => blob(x, y, z, 7) > 2.3 && Math.abs(y) < 2, 'tan'); // deserts
  v.paint((x, y, z) => Math.abs(y) >= 3, 'white'); // ice caps
  v.paint((x, y, z) => Math.abs(y) < 3 && spot(x, y, z, 9) > 0.9, 'white'); // a few clouds
  return layers(v, 3.5, [[0.55, 'yellow'], [1, 'orange']]); // core, mantle
}
function mars() {
  const v = shell(3.1, 'rust');
  v.paint((x, y, z) => blob(x, y, z, 4) > 1.4, 'brown');
  v.paint((x, y, z) => y >= 3 || (y === 2 && Math.abs(x) + Math.abs(z) <= 1), 'white'); // north polar cap
  return layers(v, 3.1, [[0.5, 'yellow'], [1, 'orange']]); // core, mantle
}
function jupiter() {
  const v = shell(6.5, 'cream');
  const bands = ['cream', 'tan', 'cream', 'brown', 'tan', 'cream', 'tan', 'brown', 'cream', 'tan'];
  v.paint(() => true, 'cream');
  v.each((x, y, z) => v.set(x, y, z, bands[Math.min(bands.length - 1, Math.floor((y + 7) * bands.length / 14))]));
  // the Great Red Spot, on the front
  v.paint((x, y, z) => z > 3.5 && Math.hypot((x - 2) / 2.2, (y + 2) / 1.2) <= 1, 'rust');
  return layers(v, 6.5, [[0.2, 'brown'], [0.75, 'slate'], [1, 'grey']]); // rocky core, metallic hydrogen, hydrogen
}
function saturn() {
  const v = shell(5.5, 'cream');
  v.paint((x, y, z) => Math.abs(y) % 3 === 1, 'yellow');
  v.paint((x, y, z) => Math.abs(y) >= 4.5, 'tan');
  layers(v, 5.5, [[0.25, 'brown'], [0.5, 'slate'], [1, 'grey']]); // rocky core, metallic hydrogen, hydrogen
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
  return layers(v, 4.5, [[0.3, 'brown'], [1, 'white']]); // rocky core, icy mantle
}
function neptune() {
  const v = shell(4.4, 'blue');
  v.paint((x, y, z) => Math.abs(y) % 3 === 2, 'navy');
  v.paint((x, y, z) => y === -1 && z > 2 && x > 0 && x < 4, 'white'); // a bright storm streak
  return layers(v, 4.4, [[0.3, 'brown'], [1, 'white']]); // rocky core, icy mantle
}

// ---------- Farm Life series ----------
// Ben: "I want some farm animals under the Farm Life Category. a windmill and a barn would be cute too.
// a farmer would be cute too." Chunky box shapes and flat colors (the blocky look).

function cow() {
  const v = new Voxels();
  for (const x of [-3, 2]) for (const z of [-5, 3]) {
    v.box(x, 0, z, x + 1, 2, z + 1, 'white'); // legs
    v.box(x, 0, z, x + 1, 0, z + 1, 'black'); // hooves
  }
  v.box(-3, 3, -5, 3, 7, 4, 'white'); // body
  v.paint((x, y, z) => x === 3 && y >= 5 && z >= -3 && z <= 0, 'black'); // patches
  v.paint((x, y, z) => x === -3 && y >= 3 && y <= 5 && z >= 0 && z <= 3, 'black');
  v.paint((x, y, z) => y === 7 && x >= -2 && x <= 0 && z >= -4 && z <= -2, 'black');
  v.box(-1, 2, 0, 1, 2, 1, 'pink'); // udder
  v.box(-2, 5, 5, 2, 9, 8, 'white'); // head
  v.box(-2, 4, 9, 2, 6, 9, 'pink'); // muzzle
  v.set(-1, 5, 9, 'black');
  v.set(1, 5, 9, 'black');
  v.set(-2, 8, 8, 'black'); // eyes
  v.set(2, 8, 8, 'black');
  for (const s of [-1, 1]) {
    v.set(s * 3, 8, 6, 'black'); // ears
    v.set(s * 2, 10, 6, 'cream'); // horns
    v.set(s * 3, 10, 6, 'cream');
  }
  v.box(0, 4, -6, 0, 7, -6, 'white'); // tail
  v.set(0, 4, -6, 'black');
  return v;
}

function sheep() {
  const v = new Voxels();
  for (const x of [-2, 2]) for (const z of [-3, 2]) v.box(x, 0, z, x, 1, z, 'black'); // legs
  v.box(-3, 2, -4, 3, 6, 3, 'white'); // woolly body
  for (let x = -2; x <= 2; x++) for (let z = -3; z <= 2; z++) if ((x + z) % 2 === 0) v.set(x, 7, z, 'white'); // fluff
  v.box(-1, 4, 4, 1, 7, 6, 'black'); // face
  v.set(-1, 6, 6, 'white'); // eyes
  v.set(1, 6, 6, 'white');
  v.box(-1, 8, 4, 1, 8, 5, 'white'); // wool tuft
  v.set(-2, 6, 4, 'black'); // ears
  v.set(2, 6, 4, 'black');
  return v;
}

function chicken() {
  const v = new Voxels();
  v.box(-1, 0, 0, -1, 1, 0, 'orange'); // legs
  v.box(1, 0, 0, 1, 1, 0, 'orange');
  v.box(-2, 2, -2, 2, 5, 2, 'white'); // body
  for (const s of [-1, 1]) v.box(s * 3, 3, -1, s * 3, 4, 1, 'cream'); // wings
  v.box(-1, 5, -3, 1, 7, -3, 'white'); // tail
  v.box(-1, 6, 0, 1, 8, 2, 'white'); // head
  v.box(0, 9, 0, 0, 9, 2, 'red'); // comb
  v.set(0, 7, 3, 'orange'); // beak
  v.set(0, 6, 3, 'red'); // wattle
  v.set(-1, 8, 2, 'black'); // eyes
  v.set(1, 8, 2, 'black');
  return v;
}

function horse() {
  const v = new Voxels();
  for (const x of [-2, 2]) for (const z of [-4, 3]) {
    v.box(x, 0, z, x, 3, z, 'brown'); // legs
    v.set(x, 0, z, 'choco'); // hooves
  }
  v.box(-2, 4, -5, 2, 7, 4, 'brown'); // body
  v.box(-1, 7, 3, 1, 10, 5, 'brown'); // neck
  v.box(-1, 9, 5, 1, 11, 8, 'brown'); // head
  v.box(-1, 9, 9, 1, 10, 9, 'tan'); // muzzle
  v.set(-1, 11, 7, 'black'); // eyes
  v.set(1, 11, 7, 'black');
  v.set(-1, 12, 5, 'brown'); // ears
  v.set(1, 12, 5, 'brown');
  v.box(0, 7, 2, 0, 11, 2, 'choco'); // mane
  v.box(0, 12, 3, 0, 12, 5, 'choco');
  v.box(0, 4, -7, 0, 7, -6, 'choco'); // tail
  return v;
}

function windmill() {
  const v = new Voxels();
  v.box(-3, 0, -3, 3, 4, 3, 'cream'); // tower, narrowing upwards
  v.box(-2, 5, -2, 2, 13, 2, 'cream');
  v.box(-3, 0, -3, 3, 0, 3, 'brown'); // stone footing
  v.box(-1, 0, 3, 1, 2, 3, 'brown'); // door
  v.set(0, 8, 2, 'sky'); // window
  v.box(-2, 14, -2, 2, 14, 2, 'barn'); // roof
  v.box(-1, 15, -1, 1, 15, 1, 'barn');
  v.set(0, 16, 0, 'barn');
  v.box(0, 11, 3, 0, 11, 4, 'brown'); // axle
  // four blades in a plus, each with a white sail on one side so they look like they turn
  v.box(0, 4, 5, 0, 18, 5, 'brown');
  v.box(-7, 11, 5, 7, 11, 5, 'brown');
  v.box(1, 13, 5, 2, 18, 5, 'white');
  v.box(2, 9, 5, 7, 10, 5, 'white');
  v.box(-2, 4, 5, -1, 9, 5, 'white');
  v.box(-7, 12, 5, -2, 13, 5, 'white');
  return v;
}

function barn() {
  const v = new Voxels();
  v.box(-4, 0, -5, 4, 5, 5, 'barn'); // walls
  for (let i = 0; i <= 4; i++) v.box(-4 + i, 6 + i, -5, 4 - i, 6 + i, 5, 'barn'); // gable
  v.paint((x, y, z) => y >= 6 && v.exposed(x, y, z, 0, 1, 0), 'grey'); // stepped roof
  v.paint((x, y, z) => y <= 5 && Math.abs(x) === 4 && Math.abs(z) === 5, 'white'); // corner trim
  // big front door: white frame with a white cross
  v.paint((x, y, z) => z === 5 && Math.abs(x) <= 2 && y <= 4 && (Math.abs(x) === 2 || y === 4 || x === y - 2 || -x === y - 2), 'white');
  v.set(0, 7, 5, 'choco'); // hay loft
  v.set(-1, 7, 5, 'white');
  v.set(1, 7, 5, 'white');
  v.set(0, 8, 5, 'white');
  return v;
}

function farmer() {
  const v = new Voxels();
  for (const s of [-1, 1]) {
    const x0 = s < 0 ? -2 : 1;
    v.box(x0, 0, -1, x0 + 1, 4, 1, 'denim'); // legs
    v.box(x0, 0, -1, x0 + 1, 1, 1, 'choco'); // boots
    v.box(s * 4, 6, -1, s * 4, 9, 1, 'red'); // arms
    v.box(s * 4, 5, -1, s * 4, 5, 1, 'peach'); // hands
  }
  v.box(-3, 5, -1, 3, 9, 1, 'red'); // shirt
  v.paint((x, y, z) => y >= 5 && y <= 9 && z === 1 && Math.abs(x) <= 2 && (y <= 8 || Math.abs(x) === 2), 'denim'); // overalls bib + straps
  v.paint((x, y, z) => y >= 5 && y <= 6 && Math.abs(x) <= 3, 'denim');
  v.box(-2, 10, -2, 2, 14, 2, 'peach'); // head
  v.set(-1, 13, 2, 'black'); // eyes
  v.set(1, 13, 2, 'black');
  v.box(-1, 11, 2, 1, 11, 2, 'choco'); // moustache
  v.box(-4, 15, -4, 4, 15, 4, 'straw'); // hat brim
  v.box(-2, 16, -2, 2, 17, 2, 'straw'); // hat crown
  v.paint((x, y, z) => y === 16, 'barn'); // hat band
  return v;
}

// ---------- Shapes series ----------
// Ben (friends' playtests): "easy and small one color models that are just fun shapes like a yellow star, a
// pink heart … something very basic like that." Quick, easy builds: one color each, a flat shape made puffy
// (two cubes thick, four in the middle) so it reads as a chunky toy from any side.
const inPoly = (pts, x, y) => {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i], [xj, yj] = pts[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
};
function puffy(inside, color, reach = 9, bulge = false) {
  const v = new Voxels();
  // the flat outline as cells; tips one cube thin are trimmed (Ben: no "pointy and jagged" single cubes),
  // and only the biggest connected piece is kept
  let cells = new Set();
  for (let x = -reach; x <= reach; x++) for (let y = -reach; y <= reach; y++) if (inside(x + 0.5, y + 0.5)) cells.add(`${x},${y}`);
  const n4 = (x, y) => [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([a, b]) => `${x + a},${y + b}`);
  for (let changed = true; changed; ) {
    changed = false;
    for (const c of [...cells]) {
      const [x, y] = c.split(',').map(Number);
      if (n4(x, y).filter((k) => cells.has(k)).length < 2) (cells.delete(c), (changed = true));
    }
  }
  let best = new Set();
  const seen = new Set();
  for (const c of cells) {
    if (seen.has(c)) continue;
    const part = new Set([c]), todo = [c];
    seen.add(c);
    while (todo.length) for (const k of n4(...todo.pop().split(',').map(Number))) if (cells.has(k) && !seen.has(k)) (seen.add(k), part.add(k), todo.push(k));
    if (part.size > best.size) best = part;
  }
  cells = best;
  const at = (x, y) => cells.has(`${x},${y}`);
  for (let x = -reach; x <= reach; x++)
    for (let y = -reach; y <= reach; y++) {
      if (!at(x, y)) continue;
      v.set(x, y, 0, color);
      v.set(x, y, 1, color);
      // well inside the outline: one more cube front and back, so the middle bulges
      if (bulge && [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1], [2, 0], [-2, 0], [0, 2], [0, -2]].every(([a, b]) => at(x + a, y + b))) {
        v.set(x, y, -1, color);
        v.set(x, y, 2, color);
      }
    }
  // a lone bulge cube would stick out: take it off
  v.each((x, y, z) => (z === -1 || z === 2) && ![[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => v.has(x + a, y + b, z)) && v.del(x, y, z));
  return v;
}
const starPts = (R, r) => Array.from({ length: 10 }, (_, i) => {
  const a = Math.PI / 2 + (i * Math.PI) / 5, d = i % 2 ? r : R;
  return [Math.cos(a) * d, Math.sin(a) * d];
});
function star() {
  const pts = starPts(6.9, 3.0);
  return puffy((x, y) => inPoly(pts, x, y), 'yellow');
}
function heart() {
  // two round tops with a dip between them, and a point at the bottom
  const tri = [[-4.6, 0.6], [4.6, 0.6], [0, -5.2]];
  return puffy((x, y) => Math.hypot(x - 2.2, y - 1.2) <= 2.5 || Math.hypot(x + 2.2, y - 1.2) <= 2.5 || inPoly(tri, x, y), 'pink');
}
function moon() {
  return puffy((x, y) => Math.hypot(x, y) <= 6.2 && Math.hypot(x - 3.1, y - 1.5) > 5.0, 'lilac');
}
// drawn cube by cube, top row first ('#' = a cube): thin zigzags and bumps need exact cubes
const pixels = (rows) => {
  const h = rows.length, w = Math.max(...rows.map((r) => r.length));
  return (x, y) => {
    const c = Math.floor(x) + Math.floor(w / 2), r = Math.floor(h / 2) - Math.floor(y);
    return r >= 0 && r < h && rows[r][c] === '#';
  };
};
function bolt() {
  return puffy(pixels([
    '    ####',
    '   #### ',
    '  ####  ',
    ' ####   ',
    '########',
    '   #### ',
    '  ####  ',
    ' ####   ',
    ' ###    ',
    '###     ',
    '##      ',
  ]), 'orange');
}
function cloud() {
  return puffy(pixels([
    '     ###    ',
    ' ## ##### ##',
    '############',
    '############',
    ' ########## ',
  ]), 'white');
}
function diamond() {
  const pts = [[-2.9, 3.6], [2.9, 3.6], [5.5, 1.0], [0, -5.8], [-5.5, 1.0]];
  return puffy((x, y) => inPoly(pts, x, y), 'mint');
}
// Ben: "make a clover shape for the simple shapes series". A four-leaf clover: four round leaves on the
// diagonals, each pointing in to the middle, with a plus-shaped gap between them so the four leaves read
// from the outline alone, and a short stem down the bottom gap with a little kick at the end. Drawn cube by
// cube (not puffy(): its tidy-up would eat the one-cube-wide stem), two cubes thick like the other Shapes.
function clover() {
  const v = new Voxels();
  const draw = pixels([
    '..##.....##..',
    '#####...#####',
    '#####...#####',
    '.#####.#####.',
    '.....###.....',
    '.###########.',
    '#####.#.#####',
    '#####.#.#####',
    '..##..#..##..',
    '......#......',
    '......##.....',
  ]);
  for (let x = -7; x <= 7; x++)
    for (let y = -7; y <= 7; y++)
      if (draw(x + 0.5, y + 0.5)) (v.set(x, y, 0, 'green'), v.set(x, y, 1, 'green'));
  return v;
}

// ---------- Dinosaurs series ----------
// Ben (friends' playtests): cute chunky dinosaurs, nanoblock style. The face points to +z. Eyes are one cube
// and set the scale; each one has a lighter belly and a pattern on its back so no side is one flat colour.
const hash3 = (x, y, z) => ((x * 73856093) ^ (y * 19349663) ^ (z * 83492791)) >>> 0;
// the highest cube in a column (for things that sit on the back)
const topAt = (v, x, z) => {
  let top = -99;
  v.each((a, y, c) => a === x && c === z && y > top && (top = y));
  return top;
};
// round bodies leave single cubes poking out at their poles: take off the ones in these colours
// (horns, spikes and claws are other colours and stay)
const noNubs = (v, colors) => {
  const lone = [];
  v.each((x, y, z, c) => colors.includes(c) && [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]].filter(([a, b, d]) => v.has(x + a, y + b, z + d)).length <= 1 && lone.push([x, y, z]));
  for (const [x, y, z] of lone) v.del(x, y, z);
  return v;
};
function trex() {
  const v = new Voxels();
  for (const [x0, x1] of [[-3, -2], [2, 3]]) {
    v.box(x0, 1, -1, x1, 4, 1, 'green'); // thick legs
    v.box(x0, 0, -1, x1, 0, 2, 'forest'); // feet, toes forward
  }
  v.ellipsoid(0, 7, 0, 3, 3, 4, 'green'); // body, leaning forward
  noNubs(v, ['green']);
  v.box(-2, 9, 2, 2, 11, 4, 'green'); // neck
  v.box(-2, 11, 3, 2, 14, 8, 'green'); // big head
  v.box(-2, 10, 4, 2, 10, 7, 'lime'); // lower jaw
  for (let z = 4; z <= 8; z++) for (const x of [-2, 2]) if (z % 2 === 0) v.set(x, 11, z, 'white'); // teeth
  for (const x of [-1, 0, 1]) v.set(x, 11, 8, x === 0 ? 'red' : 'white');
  v.set(-2, 13, 6, 'black'); // eyes
  v.set(2, 13, 6, 'black');
  v.set(-1, 14, 8, 'forest'); // nostrils
  v.set(1, 14, 8, 'forest');
  for (const x of [-2, 2]) {
    v.set(x, 8, 4, 'green'); // tiny arms
    v.set(x, 8, 5, 'forest');
  }
  v.box(-2, 6, -7, 2, 8, -4, 'green'); // tail, thinning out
  v.box(-1, 6, -10, 1, 7, -8, 'green');
  v.box(0, 6, -12, 0, 7, -11, 'green');
  v.paint((x, y, z) => y <= 9 && y >= 4 && v.exposed(x, y, z, 0, 0, 1) && Math.abs(x) <= 1, 'lime'); // belly
  v.paint((x, y, z) => x === 0 && v.exposed(x, y, z, 0, 1, 0) && z < 3 && y >= 7, 'forest'); // ridge on the back
  v.paint((x, y, z) => v.get(x, y, z) === 'green' && hash3(x, y, z) % 9 === 0, 'forest'); // spots
  noNubs(v, ['lime']);
  return v;
}
function triceratops() {
  const v = new Voxels();
  for (const x of [-3, 2]) for (const z of [-3, 2]) v.box(x, 0, z, x + 1, 2, z + 1, 'rust'); // stubby legs
  v.ellipsoid(0, 4, 0, 3, 2.5, 4, 'rust'); // body
  v.box(-2, 3, 4, 2, 6, 7, 'rust'); // head
  v.box(-1, 3, 8, 1, 4, 9, 'tan'); // beak
  v.set(0, 3, 10, 'tan');
  v.box(0, 5, 8, 0, 6, 8, 'cream'); // nose horn
  for (const x of [-1, 1]) {
    v.set(x, 7, 6, 'cream'); // brow horns, pointing up and forward
    v.set(x, 8, 7, 'cream');
    v.set(x, 7, 7, 'cream');
  }
  v.set(-2, 5, 6, 'black'); // eyes
  v.set(2, 5, 6, 'black');
  v.box(-4, 4, 3, 4, 9, 3, 'orange'); // the big frill behind the head
  for (const [x, y] of [[-4, 9], [4, 9], [-4, 4], [4, 4]]) v.del(x, y, 3);
  v.paint((x, y, z) => z === 3 && y >= 5 && (Math.abs(x) === 4 || y === 9) && (x + y) % 2 === 0, 'yellow'); // frill spots
  v.box(-1, 3, -6, 1, 4, -4, 'rust'); // tail
  v.box(0, 3, -8, 0, 4, -7, 'rust');
  v.paint((x, y, z) => v.get(x, y, z) === 'rust' && v.exposed(x, y, z, 0, -1, 0) && y >= 2, 'tan'); // belly
  v.paint((x, y, z) => v.get(x, y, z) === 'rust' && v.exposed(x, y, z, 0, 1, 0) && z < 3 && ((z % 3) + 3) % 3 === 0, 'brown'); // stripes
  noNubs(v, ['rust', 'tan', 'brown']);
  return v;
}
function brontosaurus() {
  const v = new Voxels();
  for (const x of [-3, 2]) for (const z of [-4, 2]) {
    v.box(x, 0, z, x + 1, 4, z + 1, 'lilac'); // legs like tree trunks
    v.box(x, 0, z + 1, x + 1, 0, z + 1, 'cream'); // toes
  }
  v.ellipsoid(0, 6, 0, 3, 3, 5, 'lilac'); // round body
  for (let i = 0; i <= 7; i++) { // the long neck, curving up and forward
    const z = 4 + Math.floor(i * 0.6);
    v.box(-1, 7 + i, z, 1, 8 + i, z + 1, 'lilac');
  }
  v.box(-1, 15, 8, 1, 17, 11, 'lilac'); // little head
  v.set(-1, 16, 10, 'black'); // eyes
  v.set(1, 16, 10, 'black');
  v.set(-1, 15, 10, 'pink'); // cheeks
  v.set(1, 15, 10, 'pink');
  v.box(-2, 5, -8, 2, 7, -5, 'lilac'); // long tail
  v.box(-1, 5, -11, 1, 6, -9, 'lilac');
  v.box(0, 5, -14, 0, 6, -12, 'lilac');
  v.paint((x, y, z) => v.get(x, y, z) === 'lilac' && (v.exposed(x, y, z, 0, -1, 0) || (z >= 4 && v.exposed(x, y, z, 0, 0, 1) && y < 15)) && y >= 3, 'cream'); // belly and throat
  v.paint((x, y, z) => v.get(x, y, z) === 'lilac' && v.exposed(x, y, z, 0, 1, 0) && hash3(x, y, z) % 4 === 0, 'sky'); // spots on the back
  noNubs(v, ['lilac', 'cream', 'sky']);
  return v;
}
function stegosaurus() {
  const v = new Voxels();
  for (const x of [-3, 2]) for (const z of [-4, 2]) v.box(x, 0, z, x + 1, 3, z + 1, 'straw'); // legs
  v.ellipsoid(0, 5, 0, 3, 3, 5, 'straw'); // arched body
  v.box(-1, 3, 5, 1, 5, 8, 'straw'); // small low head
  v.set(-1, 5, 7, 'black'); // eyes
  v.set(1, 5, 7, 'black');
  v.box(-1, 3, 8, 1, 3, 8, 'tan'); // beak
  // two staggered rows of plates down the back, orange with red tips
  [[-4, 2], [-2, 3], [0, 3], [2, 3], [4, 2]].forEach(([z, h], i) => {
    const x = i % 2 ? 1 : -1;
    const top = Math.max(topAt(v, x, z), topAt(v, x, z + 1));
    if (top < 0) return;
    v.box(x, top + 1, z, x, top + h, z + 1, 'orange');
    v.box(x, top + h, z, x, top + h, z + 1, 'red');
  });
  v.box(-1, 4, -8, 1, 5, -5, 'straw'); // tail
  v.box(0, 4, -11, 0, 5, -9, 'straw');
  for (const x of [-1, 1]) {
    v.set(x, 5, -10, 'white'); // tail spikes
    v.set(x, 6, -10, 'white');
    v.set(x, 5, -9, 'white');
  }
  v.paint((x, y, z) => v.get(x, y, z) === 'straw' && v.exposed(x, y, z, 0, -1, 0) && y >= 2, 'tan'); // belly
  v.paint((x, y, z) => v.get(x, y, z) === 'straw' && v.exposed(x, y, z, 0, 1, 0) && hash3(x, y, z) % 4 === 0, 'peach'); // freckles
  noNubs(v, ['straw', 'tan', 'peach']);
  return v;
}
function pterodactyl() {
  const v = new Voxels();
  v.ellipsoid(0, 5, 0, 1.5, 1.5, 3, 'rust'); // body
  v.box(-1, 6, 3, 1, 8, 5, 'rust'); // head
  v.box(0, 6, 6, 0, 7, 8, 'yellow'); // long beak
  v.set(0, 6, 9, 'yellow');
  v.box(0, 8, 0, 0, 9, 2, 'red'); // crest pointing back
  v.set(-1, 7, 4, 'black'); // eyes
  v.set(1, 7, 4, 'black');
  for (const s of [-1, 1]) { // big wings: a rust bone along the front, peach skin behind it
    for (let a = 2; a <= 10; a++) {
      const zLo = -3 + Math.floor((a - 2) * 0.45), y = 5;
      for (let z = zLo; z <= 2; z++) v.set(s * a, y, z, z === 2 ? 'rust' : 'peach');
      if (a >= 8) v.set(s * a, 6, 2, 'rust'); // the bone lifts at the tips
      if (a <= 4) for (let z = zLo; z <= 2; z++) v.set(s * a, y - 1, z, 'peach'); // thicker by the body
    }
    v.set(s * 11, 6, 2, 'rust'); // wing tip claw
    v.box(s, 3, -1, s, 3, 0, 'tan'); // feet tucked up
  }
  v.box(0, 5, -4, 0, 5, -5, 'rust'); // short tail
  v.paint((x, y, z) => v.get(x, y, z) === 'peach' && hash3(x, y, z) % 7 === 0, 'orange'); // wing pattern
  return v;
}
function ankylosaurus() {
  const v = new Voxels();
  for (const x of [-3, 2]) for (const z of [-3, 2]) v.box(x, 0, z, x + 1, 1, z + 1, 'tan'); // short legs
  v.ellipsoid(0, 3, 0, 4, 2.5, 5, 'tan'); // wide low body
  v.paint((x, y, z) => v.exposed(x, y, z, 0, 1, 0) && y >= 3, 'brown'); // armour on top
  for (const x of [-2, 0, 2]) for (const z of [-3, 0, 3]) v.set(x, topAt(v, x, z) + 1, z, 'choco'); // bumps
  for (const z of [-3, -1, 1, 3]) for (const s of [-1, 1]) { // side spikes, on the edge of the shell
    let x = 0;
    while (v.has(s * (x + 1), 3, z)) x++;
    v.set(s * (x + 1), 3, z, 'cream');
  }
  v.box(-2, 2, 5, 2, 4, 7, 'tan'); // head
  v.box(-2, 4, 5, 2, 4, 7, 'brown');
  v.set(-3, 4, 5, 'cream'); // head horns
  v.set(3, 4, 5, 'cream');
  v.set(-2, 3, 7, 'black'); // eyes
  v.set(2, 3, 7, 'black');
  v.box(-1, 2, 8, 1, 2, 8, 'cream'); // beak
  v.box(-1, 3, -8, 1, 3, -5, 'tan'); // tail
  v.box(-2, 2, -11, 2, 4, -9, 'choco'); // club
  v.paint((x, y, z) => v.get(x, y, z) === 'choco' && z <= -9 && hash3(x, y, z) % 3 === 0, 'brown');
  return v;
}

// ---------- Little Dinos series ----------
// Ben: "i want a new set of 6 that is simpler" (the Dinosaurs stay as they are): "you dont need to express
// eyes. just the shape and characteristics." Chunky boxes, no face at all, two colours each: a body colour
// and one for the feature that makes each one itself. The face points to +z.
const legs4 = (v, xs, zs, h, c) => { for (const x of xs) for (const z of zs) v.box(x, 0, z, x + 1, h, z + 1, c); };
function littleTrex() {
  const v = new Voxels();
  for (const x of [-2, 1]) v.box(x, 0, -1, x + 1, 2, 0, 'green'); // two thick legs
  v.box(-2, 3, -2, 2, 6, 1, 'green'); // body
  v.box(-1, 3, 1, 1, 5, 1, 'lime'); // belly
  v.box(-2, 7, 0, 2, 9, 4, 'green'); // the big head
  v.box(-1, 6, 2, 1, 6, 4, 'lime'); // lower jaw
  for (const x of [-2, 2]) v.set(x, 5, 2, 'green'); // tiny arms
  v.box(-1, 4, -5, 1, 5, -3, 'green'); // tail
  v.box(0, 4, -7, 0, 5, -6, 'green');
  return v;
}
function littleTriceratops() {
  const v = new Voxels();
  legs4(v, [-2, 1], [-3, 1], 1, 'rust');
  v.box(-2, 2, -3, 2, 4, 2, 'rust'); // body
  v.box(-2, 2, 3, 2, 4, 5, 'rust'); // head
  v.box(-3, 3, 3, 3, 7, 3, 'orange'); // the big frill
  v.del(-3, 7, 3); v.del(3, 7, 3);
  for (const x of [-1, 1]) v.box(x, 5, 5, x, 5, 6, 'orange'); // two brow horns pointing forward
  v.set(0, 4, 6, 'orange'); // nose horn
  v.box(0, 2, -5, 0, 3, -4, 'rust'); // tail
  return v;
}
function littleStegosaurus() {
  const v = new Voxels();
  legs4(v, [-2, 1], [-4, 2], 1, 'straw');
  v.box(-2, 2, -4, 2, 4, 3, 'straw'); // body
  v.box(-1, 1, 4, 1, 3, 5, 'straw'); // small low head
  [[-3, 2], [-1, 3], [1, 3]].forEach(([z, h]) => v.box(0, 5, z, 0, 4 + h, z + 1, 'orange')); // plates down the back
  v.box(0, 3, -7, 0, 4, -5, 'straw'); // tail
  for (const x of [-1, 1]) v.set(x, 4, -7, 'orange'); // tail spikes
  return v;
}
function littleAnkylosaurus() {
  const v = new Voxels();
  legs4(v, [-3, 2], [-3, 2], 0, 'tan');
  v.box(-3, 1, -3, 3, 2, 3, 'tan'); // wide low body
  v.box(-3, 3, -3, 3, 3, 3, 'brown'); // armour shell
  v.box(-2, 4, -2, 2, 4, 2, 'brown');
  v.box(-1, 1, 4, 1, 2, 5, 'tan'); // head
  v.box(0, 2, -6, 0, 2, -4, 'tan'); // tail
  v.box(-1, 1, -8, 1, 3, -7, 'brown'); // the club
  return v;
}
function littleBrontosaurus() {
  const v = new Voxels();
  legs4(v, [-2, 0], [-3, 1], 2, 'lilac');
  v.box(-2, 3, -3, 1, 6, 2, 'lilac'); // body
  v.box(-2, 3, -3, 1, 3, 2, 'cream'); // belly
  v.box(-1, 7, 1, 0, 12, 2, 'lilac'); // the long neck
  v.box(-1, 12, 3, 0, 13, 5, 'lilac'); // small head
  v.box(-1, 4, -6, 0, 5, -4, 'lilac'); // the long tail
  v.box(-1, 4, -9, 0, 4, -7, 'lilac');
  return v;
}
function littlePterodactyl() {
  const v = new Voxels();
  v.box(-1, 2, -1, 1, 3, 2, 'rust'); // body
  v.box(-1, 4, 1, 1, 5, 3, 'rust'); // head
  v.box(0, 4, 4, 0, 4, 6, 'rust'); // long beak
  v.box(0, 6, 0, 0, 6, 2, 'rust'); // crest pointing back
  v.set(0, 5, 0, 'rust');
  for (const s of [-1, 1]) { // big flat wings
    v.box(Math.min(s * 2, s * 4), 3, -1, Math.max(s * 2, s * 4), 3, 2, 'peach');
    v.box(Math.min(s * 5, s * 7), 3, 0, Math.max(s * 5, s * 7), 3, 2, 'peach');
    v.set(s * 8, 3, 2, 'peach');
  }
  for (const x of [-1, 1]) v.set(x, 1, 0, 'rust'); // feet tucked under
  return v;
}

// ---------- Cars series (Ben: "can you make a cars series?") ----------
// Chunky toy vehicles, no real brands. The front points to +z. A headlight is 1 cube and sets the scale;
// wheels are 3x3 rounds (corners cut) with a grey hub, 2 cubes thick.

function wheels(v, w, zs) {
  for (const s of [-1, 1]) for (const z of zs) for (const x of [s * w, s * (w - 1)])
    for (let y = 0; y <= 2; y++) for (let dz = -1; dz <= 1; dz++) {
      if (y !== 1 && dz !== 0) continue; // round off the corners
      v.set(x, y, z + dz, x === s * w && y === 1 && dz === 0 ? 'grey' : 'black');
    }
}
// glass on the sides, front and back of a cabin, leaving pillars at the corners
function windows(v, x0, x1, y0, y1, z0, z1, pillars = []) {
  v.paint((x, y, z) => y >= y0 && y <= y1 && z >= z0 && z <= z1 && x >= x0 && x <= x1 &&
    (((x === x0 || x === x1) && z > z0 && z < z1 && !pillars.includes(z)) || ((z === z0 || z === z1) && x > x0 && x < x1)), 'sky');
}
function lights(v, w, y, zf, zb, front = 'white') {
  for (const s of [-1, 1]) {
    v.set(s * (w - 1), y, zf, front);
    v.set(s * (w - 1), y, zb, 'red');
  }
}

function taxi() {
  const v = new Voxels();
  v.box(-2, 1, -4, 2, 2, 4, 'yellow'); // body
  v.box(-2, 3, -2, 2, 3, 2, 'yellow'); // cabin
  windows(v, -2, 2, 3, 3, -2, 2, [0]);
  v.box(-2, 4, -2, 2, 4, 2, 'yellow'); // roof
  v.box(-1, 5, 0, 1, 5, 0, 'white'); // roof sign
  v.set(0, 5, 0, 'black');
  lights(v, 2, 2, 4, -4);
  v.box(-1, 1, 5, 1, 1, 5, 'grey'); // bumpers
  v.box(-1, 1, -5, 1, 1, -5, 'grey');
  wheels(v, 2, [-2, 2]);
  return v;
}

function policeCar() {
  const v = new Voxels();
  v.box(-2, 1, -4, 2, 2, 4, 'white');
  v.paint((x, y, z) => y === 1 || z >= 3 || z <= -3, 'black'); // black nose, tail and sills
  v.box(-2, 3, -2, 2, 3, 2, 'white');
  windows(v, -2, 2, 3, 3, -2, 2, [0]);
  v.box(-2, 4, -2, 2, 4, 2, 'white');
  v.set(-1, 5, 0, 'red'); // light bar
  v.set(0, 5, 0, 'grey');
  v.set(1, 5, 0, 'blue');
  v.paint((x, y, z) => y === 2 && (x === -2 || x === 2) && z >= -1 && z <= 1, 'blue'); // side stripe
  lights(v, 2, 2, 4, -4, 'yellow');
  v.box(-1, 1, 5, 1, 1, 5, 'grey');
  v.box(-1, 1, -5, 1, 1, -5, 'grey');
  wheels(v, 2, [-2, 2]);
  return v;
}

function raceCar() {
  const v = new Voxels();
  v.box(-2, 1, -4, 2, 1, 3, 'red'); // low body
  v.box(0, 1, 4, 0, 1, 5, 'red'); // nose
  v.box(-2, 1, 6, 2, 1, 6, 'black'); // front wing
  v.box(-1, 2, -4, 1, 2, -1, 'red'); // engine cover
  v.box(0, 2, 0, 0, 2, 1, 'black'); // cockpit
  v.set(0, 3, 0, 'white'); // helmet
  v.set(0, 3, 1, 'sky'); // visor
  v.box(0, 2, -5, 0, 3, -5, 'black'); // rear wing post
  v.box(-2, 4, -5, 2, 4, -5, 'black'); // rear wing
  for (const s of [-1, 1]) v.set(s * 1, 2, 0, 'white'); // number panels
  lights(v, 2, 1, 3, -4);
  wheels(v, 3, [-3, 3]);
  return v;
}

function pickup() {
  const v = new Voxels();
  v.box(-2, 1, -6, 2, 2, 4, 'blue'); // body and bed floor
  v.box(-2, 3, 0, 2, 5, 2, 'blue'); // cab
  windows(v, -2, 2, 4, 5, 0, 2);
  v.box(-2, 3, -6, -2, 3, -1, 'blue'); // bed sides
  v.box(2, 3, -6, 2, 3, -1, 'blue');
  v.box(-1, 3, -6, 1, 3, -6, 'blue'); // tailgate
  v.box(-1, 3, -4, 0, 4, -3, 'brown'); // a crate in the back
  v.set(-1, 4, -4, 'tan');
  v.set(0, 4, -3, 'tan');
  v.box(-2, 1, 5, 2, 2, 5, 'grey'); // grille and bumper
  v.box(-1, 2, 5, 1, 2, 5, 'black');
  v.set(-2, 2, 5, 'white'); // headlights
  v.set(2, 2, 5, 'white');
  v.set(-1, 2, -6, 'red'); // tail lights
  v.set(1, 2, -6, 'red');
  wheels(v, 2, [-4, 2]);
  return v;
}

function fireTruck() {
  const v = new Voxels();
  v.box(-2, 1, -8, 2, 3, 4, 'red'); // body
  v.box(-2, 4, 1, 2, 5, 4, 'red'); // cab
  windows(v, -2, 2, 5, 5, 1, 4);
  v.paint((x, y, z) => y === 3 && (x === -2 || x === 2) && z <= 0, 'white'); // stripe
  v.box(-1, 4, -8, -1, 4, 0, 'grey'); // ladder rails
  v.box(1, 4, -8, 1, 4, 0, 'grey');
  for (let z = -7; z <= -1; z += 2) v.set(0, 4, z, 'grey'); // rungs
  v.set(-1, 6, 3, 'red'); // siren lights
  v.set(1, 6, 3, 'blue');
  lights(v, 2, 2, 4, -8);
  v.box(-2, 1, 5, 2, 1, 5, 'grey'); // bumper
  wheels(v, 2, [-6, -3, 2]);
  return v;
}

function schoolBus() {
  const v = new Voxels();
  v.box(-2, 1, -9, 2, 5, 5, 'yellow'); // body
  v.box(-2, 1, 6, 2, 3, 7, 'yellow'); // bonnet
  v.paint((x, y, z) => y === 3 && (x === -2 || x === 2) && z <= 5, 'black'); // side stripe
  v.paint((x, y, z) => y === 4 && (x === -2 || x === 2) && z >= -8 && z <= 4 && (z + 9) % 3 !== 0, 'sky'); // windows
  v.paint((x, y, z) => y >= 4 && y <= 5 && z === 5 && x > -2 && x < 2, 'sky'); // windscreen
  v.paint((x, y, z) => y === 4 && z === -9 && x > -2 && x < 2, 'sky'); // back window
  v.box(-1, 6, -8, 1, 6, 4, 'white'); // roof
  v.set(-2, 5, 5, 'red'); // warning lights
  v.set(2, 5, 5, 'red');
  lights(v, 2, 2, 7, -9);
  v.set(0, 2, 8, 'black'); // grille
  v.box(-2, 1, 8, 2, 1, 8, 'black'); // bumper
  wheels(v, 2, [-6, 3]);
  return v;
}

export const SIZES = {
  S: { name: 'Small', min: 50, max: 150 },
  M: { name: 'Medium', min: 200, max: 350 },
  L: { name: 'Large', min: 400, max: 600 },
};

// Every group, deleted ones too (their designs still exist). SERIES (below) is the groups in use.
const ALL_SERIES = [
  {
    id: 'critter',
    name: 'Critter',
    colorSet: { name: 'Critter colors', colors: ['pink', 'rose', 'lime', 'forest', 'grey', 'cream'] },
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
    colorSet: { name: 'Sweet colors', colors: ['tan', 'choco', 'mint', 'lilac', 'cherry', 'sky'] },
    models: [
      { id: 'icecream', name: 'Ice Cream', build: iceCream },
      { id: 'strawberry', name: 'Strawberry', build: strawberry },
      { id: 'donut', name: 'Donut', build: donut },
      { id: 'cake', name: 'Birthday Cake', build: cake },
      { id: 'sundae', name: 'Banana Split Sundae', build: sundae },
      { id: 'cupcake', name: 'Cupcake', build: cupcake },
      { id: 'macarons', name: 'Macaron Tower', build: macarons },
      { id: 'shortcake', name: 'Strawberry Shortcake', build: shortcake },
      { id: 'tiramisu', name: 'Tiramisu', build: tiramisu },
      { id: 'pancakes', name: 'Pancake Stack', build: pancakes },
      { id: 'cookie', name: 'Chocolate Chip Cookie', build: cookie },
    ],
  },
  {
    id: 'space',
    name: 'Space',
    colorSet: { name: 'Space colors', colors: ['rust', 'navy', 'slate', 'mint', 'sky', 'tan'] },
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
  {
    id: 'farm',
    name: 'Farm Life',
    colorSet: { name: 'Farm Life colors', colors: ['peach', 'straw', 'denim', 'barn', 'cream', 'brown'] },
    models: [
      { id: 'cow', name: 'Cow', build: cow },
      { id: 'sheep', name: 'Sheep', build: sheep },
      { id: 'chicken', name: 'Chicken', build: chicken },
      { id: 'horse', name: 'Horse', build: horse },
      { id: 'windmill', name: 'Windmill', build: windmill },
      { id: 'barn', name: 'Barn', build: barn },
      { id: 'farmer', name: 'Farmer', build: farmer },
    ],
  },
  {
    id: 'cars',
    name: 'Cars',
    colorSet: { name: 'Cars colors', colors: ['grey', 'sky', 'navy', 'cherry', 'orange', 'slate'] },
    models: [
      { id: 'taxi', name: 'Taxi', build: taxi },
      { id: 'police', name: 'Police Car', build: policeCar },
      { id: 'racecar', name: 'Race Car', build: raceCar },
      { id: 'pickup', name: 'Pickup Truck', build: pickup },
      { id: 'firetruck', name: 'Fire Truck', build: fireTruck },
      { id: 'bus', name: 'School Bus', build: schoolBus },
    ],
  },
  {
    id: 'shapes',
    name: 'Shapes',
    colorSet: { name: 'Shapes colors', colors: ['yellow', 'pink', 'lilac', 'orange', 'white', 'mint'] },
    models: [
      { id: 'star', name: 'Star', build: star },
      { id: 'heart', name: 'Heart', build: heart },
      { id: 'moon', name: 'Moon', build: moon },
      { id: 'bolt', name: 'Lightning Bolt', build: bolt },
      { id: 'cloud', name: 'Cloud', build: cloud },
      { id: 'diamond', name: 'Diamond', build: diamond },
      { id: 'clover', name: 'Clover', build: clover },
    ],
  },
  {
    id: 'dinos',
    name: 'Dinosaurs',
    colorSet: { name: 'Dinosaurs colors', colors: ['lime', 'forest', 'rust', 'lilac', 'straw', 'peach'] },
    models: [
      { id: 'trex', name: 'T-Rex', build: trex },
      { id: 'triceratops', name: 'Triceratops', build: triceratops },
      { id: 'brontosaurus', name: 'Brontosaurus', build: brontosaurus },
      { id: 'stegosaurus', name: 'Stegosaurus', build: stegosaurus },
      { id: 'pterodactyl', name: 'Pterodactyl', build: pterodactyl },
      { id: 'ankylosaurus', name: 'Ankylosaurus', build: ankylosaurus },
    ],
  },
  {
    id: 'littledinos',
    name: 'Little Dinos',
    colorSet: { name: 'Little Dinos colors', colors: ['green', 'rust', 'straw', 'tan', 'lilac', 'orange'] },
    models: [
      { id: 'littletrex', name: 'Little T-Rex', build: littleTrex },
      { id: 'littletriceratops', name: 'Little Triceratops', build: littleTriceratops },
      { id: 'littlestegosaurus', name: 'Little Stegosaurus', build: littleStegosaurus },
      { id: 'littleankylosaurus', name: 'Little Ankylosaurus', build: littleAnkylosaurus },
      { id: 'littlebrontosaurus', name: 'Little Brontosaurus', build: littleBrontosaurus },
      { id: 'littlepterodactyl', name: 'Little Pterodactyl', build: littlePterodactyl },
    ],
  },
];

// The groups in use: ALL_SERIES minus the ones Ben deleted in the Studio (kept up to date in place).
export const SERIES = [];
export const allSeries = () => ALL_SERIES;

export const STARTER_COLORS = { name: 'Starter colors', colors: ['white', 'black', 'red', 'orange', 'yellow', 'green', 'blue', 'brown'] };

// Build every model once and attach its cube map, piece count, size and secret number.
// The cubes come from the Design Studio data when there is any (designs.js), else the placeholder code.
const cache = new Map();

// Ben's Studio renames: series (group) names and their color-set names follow them everywhere.
// New groups made in the Studio join SERIES after the built-in ones. Their color set is the colors
// their designs use (filled in by allModels).
function addNewGroups() {
  for (const g of newGroups()) {
    if (ALL_SERIES.some((s) => s.id === g.id)) continue;
    ALL_SERIES.push({ id: g.id, name: g.name, made: true, colorSet: { name: `${g.name} colors`, colors: [] }, models: [] });
  }
  SERIES.splice(0, SERIES.length, ...ALL_SERIES.filter((s) => !groupDeleted(s.id)));
}
function applyNames() {
  addNewGroups();
  for (const s of ALL_SERIES) {
    s.baseName = s.baseName || s.name;
    s.colorSet.baseName = s.colorSet.baseName || s.colorSet.name;
    s.name = nameOf('series', s.id, s.baseName);
    s.colorSet.name = s.name === s.baseName ? s.colorSet.baseName : `${s.name} colors`;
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
  for (const s of ALL_SERIES) for (const m of s.models) if (m.id === id) return m.build().normalised();
  return null;
}

export function allModels() {
  if (cache.size) return [...cache.values()];
  // Every design with the group it is in now (Studio moves: groupOf), in code order, then sketch designs.
  // Designs left in a deleted group (discarded with it) keep that group, so restoring it brings them back.
  const known = new Set(ALL_SERIES.map((s) => s.id));
  const every = [
    ...ALL_SERIES.flatMap((s) => s.models.map((m) => ({ m, home: s.id }))),
    ...customDesigns().map((c) => ({ m: { id: c.id, name: c.name, custom: true, build: () => new Voxels() }, home: c.series })),
  ].map((e) => ({ ...e, group: known.has(groupOf(e.m.id, e.home)) ? groupOf(e.m.id, e.home) : e.home }));
  for (const s of ALL_SERIES) {
    const mine = every.filter((e) => e.group === s.id);
    const ordered = [...mine.filter((e) => e.group === e.home), ...mine.filter((e) => e.group !== e.home)].map((e) => e.m);
    if (s.made) {
      const counts = {};
      for (const m of ordered) for (const c of (designOf(m.id).cubes || m.build().normalised()).values()) counts[c] = (counts[c] || 0) + 1;
      s.colorSet.colors = Object.keys(counts).sort((a, b) => counts[b] - counts[a]).slice(0, 6);
    }
    // Ben: "maybe the quantity of the pieces should be the number order of the series": smallest first.
    const built = ordered.map((m) => {
      const d = designOf(m.id);
      return { m, d, cubes: d.cubes || m.build().normalised() };
    }).sort((a, b) => a.cubes.size - b.cubes.size);
    built.forEach(({ m, d, cubes }, i) => {
      const n = cubes.size;
      cache.set(m.id, {
        ...m, name: nameOf('models', m.id, m.name), series: s.id, seriesName: s.name, groupGone: groupDeleted(s.id), number: i + 1, secretName: `${s.name} ${i + 1}`,
        cubes, pieces: n, size: sizeFor(n), status: d.status, approved: d.status === APPROVED, edited: d.edited,
      });
    });
  }
  return [...cache.values()];
}
export const getModel = (id) => (allModels(), cache.get(id));
export const getSeries = (id) => ALL_SERIES.find((s) => s.id === id);
// What players get: only designs Ben has approved in the Design Studio.
export const liveModels = () => allModels().filter((m) => m.approved && !m.groupGone);
