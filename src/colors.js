// Every colour the game knows about, by short id.
// Models and free-build colour sets refer to these ids.
export const COLORS = {
  white: { name: 'White', hex: 0xfdfbf7 },
  black: { name: 'Black', hex: 0x2b2d3a },
  red: { name: 'Red', hex: 0xef4b4b },
  orange: { name: 'Orange', hex: 0xff9a3c },
  yellow: { name: 'Yellow', hex: 0xffd23f },
  green: { name: 'Green', hex: 0x5cc85a },
  blue: { name: 'Blue', hex: 0x4aa3ff },
  brown: { name: 'Brown', hex: 0x8a5a3c },
  // Critter colour set
  pink: { name: 'Pink', hex: 0xffa3c0 },
  rose: { name: 'Rose', hex: 0xe86a92 },
  lime: { name: 'Lime', hex: 0xa8e063 },
  forest: { name: 'Forest', hex: 0x2f8f4e },
  grey: { name: 'Grey', hex: 0x9aa3b5 },
  cream: { name: 'Cream', hex: 0xfff0c9 },
  // Sweet colour set
  tan: { name: 'Tan', hex: 0xe0a96d },
  choco: { name: 'Choco', hex: 0x5e3a2a },
  mint: { name: 'Mint', hex: 0x8fe3c8 },
  lilac: { name: 'Lilac', hex: 0xb79cff },
  cherry: { name: 'Cherry', hex: 0xc8233c },
  sky: { name: 'Sky', hex: 0x9fdcff },
  // Space colour set (solar system series)
  rust: { name: 'Rust', hex: 0xd45a32 },
  navy: { name: 'Navy', hex: 0x2b4fa8 },
  slate: { name: 'Slate', hex: 0x6b7385 },
  // Farm Life colour set
  peach: { name: 'Peach', hex: 0xffc79e },
  straw: { name: 'Straw', hex: 0xe8c35a },
  denim: { name: 'Denim', hex: 0x4467c4 },
  barn: { name: 'Barn red', hex: 0xa8322d },
};

export const hexCss = (id) => '#' + COLORS[id].hex.toString(16).padStart(6, '0');
