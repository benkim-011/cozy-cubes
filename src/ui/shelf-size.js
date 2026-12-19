// How big a figure stands on the shelf. Ben: "I want the size of the models to roughly express their size on
// the shelf up to a certain point. i dont want it too small, but i dont want small models to be zoomed up to be
// too big. i still want the bigger models to look a little bigger. ... it needs a cap of how big the models can get."
//
// A model's size is the average side of its bounding box in cubes (cube root of width x height x depth), so a
// long thin bus doesn't count as bigger than a round sun. Its figure is drawn at
//   (size / FULL_AT) ^ CURVE   of the shelf spot, never under MIN and never over MAX.
// CURVE 0.5 (square root) squeezes the range: a model half as big as FULL_AT stands at about 0.7, not 0.5.
// Tune these four numbers:
export const SHELF_FIGURE = {
  MIN: 0.55,   // the smallest a figure gets (Mercury, 5 cubes a side)
  MAX: 1,      // the largest (the full shelf spot)
  FULL_AT: 15, // a model this many cubes a side or bigger is drawn at MAX (the Sun, Saturn)
  CURVE: 0.5,  // 1 = in true proportion, 0.5 = square root, smaller = closer to all the same size
};

const sizes = new WeakMap();
export function modelSize(cubes) {
  if (sizes.has(cubes)) return sizes.get(cubes);
  const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
  for (const k of cubes.keys()) {
    const p = k.split(',');
    for (let i = 0; i < 3; i++) { const v = +p[i]; if (v < mn[i]) mn[i] = v; if (v > mx[i]) mx[i] = v; }
  }
  const s = cubes.size ? Math.cbrt((mx[0] - mn[0] + 1) * (mx[1] - mn[1] + 1) * (mx[2] - mn[2] + 1)) : 1;
  sizes.set(cubes, s);
  return s;
}
export function figureScale(cubes) {
  const { MIN, MAX, FULL_AT, CURVE } = SHELF_FIGURE;
  return Math.min(MAX, Math.max(MIN, (modelSize(cubes) / FULL_AT) ** CURVE));
}
