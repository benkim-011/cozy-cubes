# Cozy Cubes v2 (Game Factory 009, rebuild)

Rebuild secret cube models by picking a colour and tapping matching squares. Coins from building buy capsules with new secret models; finishing a series unlocks its colour set for free build. See `BRIEF.md` for the full brief.

## Play it
- **The finished game is one file:** `dist/index.html` (also copied to the vault as `builds/009-cozy-cubes-v2.html`). Open it in any browser, on a phone or a computer. Progress is saved in that browser.
- To work on it: `npm install`, then `npm run dev` and open the link it prints.
- To make a new single file: `npm run build` → `dist/index.html`.

## Design Studio (Ben approves designs)
- Open it from the small **Design Studio** link at the bottom of the home screen, or add `?studio=1` to the address.
- Every design starts as **Draft**. **Edit** opens it in the editor (Add / Paint / eraser, all colours). **Approve** marks it ready. Only approved designs appear in capsules and on the shelf; the rest show "Coming soon".
- Groups: rename (pencil), **New group**, **Move** a design, and delete a group (trash). A deleted group goes to the Discarded folder with Restore; its designs are moved or discarded with it first. All of these are kept in Export all and the bake.
- In the editor, **Save** keeps the design in the game (this browser); Undo, "Saved" / "Unsaved changes", and a "Save changes?" question on leaving.
- Edits live in that browser until baked in: Ben taps **Export all** and puts the file in `Game Factory\designs\`. Then `node tools/bake-designs.mjs "<that file>"` checks every design and writes `src/models/designs.json`; rebuild and the edits are part of the game.
- Testing: add `?mute=1` to the address for silence (no audio at all).

## Checks
- `node tools/check-solvable.mjs` plays every model to the end in many orders (first square, bottom up, top down, shuffled), in the game and the blocky app, tapping only squares that can be seen from some angle. It fails if one can get stuck. Takes a few minutes; `node tools/check-solvable.mjs sundae 4` checks one model quickly.
- `node tools/bake-designs.mjs <export.json>` checks a Studio export (connected, buildable, real colours) and bakes it in.
- In the dev server, `__cc.checkShelf()` checks every shelf picture against its model.
- `node tools/inspect-models.mjs all` prints piece counts, sizes and letter pictures of each model.

## Where things are
| Folder / file | What it does |
|---|---|
| `src/models/catalog.js` | The placeholder models, series, sizes and colour sets |
| `src/models/designs.js` / `designs.json` | Design Studio data: baked official designs, local edits, Draft/Approved |
| `src/ui/studio.js` | The Design Studio screen, export / import |
| `src/game/look.js` | The glossy cube look (one place to tune it) |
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

Placeholder designs until Ben edits and approves them in the Design Studio.
