// How hard a model is to build. Ben: "I think there should be some difficulty information when you tap on the
// capsule. with the info have a difficulty rating based on how many colors there are and how many pieces".
// One small function, easy to tune and to port: score = log2(pieces) + COLOUR_WEIGHT * colours, then 5 levels.
export const COLOUR_WEIGHT = 0.6;
// tuned so the 45 models spread over all five (2026-12-19): the shapes and the smallest at Easy, the Little Dinos
// at Easy or Medium, everyday models in the middle, Saturn, Jupiter, the Sun and the big desserts at Expert
export const LEVELS = [
  { word: 'Easy', below: 8.5 },
  { word: 'Medium', below: 10 },
  { word: 'Tricky', below: 11.5 },
  { word: 'Hard', below: 13 },
  { word: 'Expert', below: Infinity },
];
export function difficulty(pieces, colours) {
  const score = Math.log2(Math.max(1, pieces)) + COLOUR_WEIGHT * colours;
  const i = LEVELS.findIndex((l) => score < l.below);
  return { score, level: i + 1, word: LEVELS[i].word, pieces, colours };
}
// a model's difficulty (colours = how many different colours its cubes use)
export const modelDifficulty = (m) => difficulty(m.pieces, new Set(m.cubes.values()).size);
