// A tiny helper for drawing cube models in code.
// A model is a map of "x,y,z" -> colour id. y is up, z points at the player.

export const key = (x, y, z) => `${x},${y},${z}`;
export const unkey = (k) => k.split(',').map(Number);

export class Voxels {
  constructor() {
    this.map = new Map();
  }
  set(x, y, z, c) {
    this.map.set(key(x, y, z), c);
  }
  get(x, y, z) {
    return this.map.get(key(x, y, z));
  }
  has(x, y, z) {
    return this.map.has(key(x, y, z));
  }
  del(x, y, z) {
    this.map.delete(key(x, y, z));
  }
  each(fn) {
    for (const [k, c] of [...this.map]) {
      const [x, y, z] = unkey(k);
      fn(x, y, z, c);
    }
  }
  box(x0, y0, z0, x1, y1, z1, c) {
    for (let x = x0; x <= x1; x++)
      for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) this.set(x, y, z, c);
  }
  ellipsoid(cx, cy, cz, rx, ry, rz, c) {
    for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++)
      for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++)
        for (let z = Math.floor(cz - rz); z <= Math.ceil(cz + rz); z++) {
          const d = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 + ((z - cz) / rz) ** 2;
          if (d <= 1) this.set(x, y, z, c);
        }
  }
  // Upright cylinder; r may be a function of y for tapered shapes.
  cylinder(cx, cz, r, y0, y1, c) {
    for (let y = y0; y <= y1; y++) {
      const rr = typeof r === 'function' ? r(y) : r;
      for (let x = Math.floor(cx - rr); x <= Math.ceil(cx + rr); x++)
        for (let z = Math.floor(cz - rr); z <= Math.ceil(cz + rr); z++)
          if ((x - cx) ** 2 + (z - cz) ** 2 <= rr * rr) this.set(x, y, z, c);
    }
  }
  // Recolour existing cubes that pass a test.
  paint(test, c) {
    this.each((x, y, z, old) => {
      if (test(x, y, z, old)) this.set(x, y, z, c);
    });
  }
  // Is this cube on the outside surface in the given direction (no neighbour there)?
  exposed(x, y, z, dx, dy, dz) {
    return this.has(x, y, z) && !this.has(x + dx, y + dy, z + dz);
  }
  // Shift so the model sits on y=0 and is centred in x and z.
  normalised() {
    let mins = [Infinity, Infinity, Infinity], maxs = [-Infinity, -Infinity, -Infinity];
    this.each((x, y, z) => {
      [x, y, z].forEach((v, i) => {
        mins[i] = Math.min(mins[i], v);
        maxs[i] = Math.max(maxs[i], v);
      });
    });
    const off = [Math.round((mins[0] + maxs[0]) / 2), mins[1], Math.round((mins[2] + maxs[2]) / 2)];
    const out = new Map();
    this.each((x, y, z, c) => out.set(key(x - off[0], y - off[1], z - off[2]), c));
    return out;
  }
}
