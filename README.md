# Cozy Cubes v2 (Game Factory 009, rebuild)

Rebuild secret cube models by picking a colour and tapping matching squares. Coins from building buy capsules with new secret models; finishing a series unlocks its colour set for free build. See `BRIEF.md` for the full brief.

## Play it
- **The finished game is one file:** `dist/index.html` (also copied to the vault as `builds/009-cozy-cubes-v2.html`). Open it in any browser, on a phone or a computer. Progress is saved in that browser.
- To work on it: `npm install`, then `npm run dev` and open the link it prints.
- To make a new single file: `npm run build` → `dist/index.html`.

## Checks
- `node tools/check-solvable.mjs` plays every model to the end and fails if one can get stuck.
- `node tools/inspect-models.mjs all` prints piece counts, sizes and letter pictures of each model.

## Where things are
| Folder / file | What it does |
|---|---|
| `src/models/catalog.js` | The placeholder models, series, sizes and colour sets |
| `src/models/voxel.js` | Small helper for drawing models in code |
| `src/colors.js` | Every colour, by id |
| `src/game/board.js` | Building rules: target squares, hidden cubes, free build |
| `src/game/view.js` | 3D view: turning, zoom, thrown cubes, spreading squares, palette cubes |
| `src/game/fx.js` | Snap sounds, haptics, confetti |
| `src/game/thumbs.js` | Little pictures for the shelf |
| `src/meta/economy.js` | Coins, capsules, dust, daily capsule, sets (all numbers to tune are at the top) |
| `src/meta/save.js` | localStorage save |
| `src/ui/` | Screens, pop-ups, icons, styles helpers |
| `src/style.css` | The light sky-blue look |

Placeholder designs only: real models come later through the design-approval agent.
