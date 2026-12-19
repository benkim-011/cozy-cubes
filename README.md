# Cozy Cubes v2 (Game Factory 009, rebuild)

Rebuild secret cube models by picking a colour and tapping matching squares. Coins from building buy capsules with new secret models; finishing a series unlocks its colour set for free build. See `BRIEF.md` for the full brief.

Every cube is placed by the player, so the piece count on the card is the number of cubes placed. A spot that gets covered or hidden before it is filled is marked as a hole (a dashed outline of the missing cube, shown through the cubes in front); erase down to it.

## Play it
- **The finished game is one file:** `dist/index.html` (also copied to the vault as `builds/009-cozy-cubes-v2.html`). Open it in any browser, on a phone or a computer. Progress is saved in that browser.
- To work on it: `npm install`, then `npm run dev` and open the link it prints.
- To make a new single file: `npm run build` → `dist/index.html`.

## Design Studio (Ben approves designs)
- Open it from the small **Design Studio** link at the bottom of the home screen (or the blocky app's button), or add `?studio=1` to the address.
- **Where changes are saved:** on the computer's dev server (`npm run dev`, any localhost port, or the office link) every Studio change saves straight into the project file `src/models/designs.json`. That file holds everything: design edits, Draft/Approved/Discarded, renames, moves, new and deleted groups, sketches. Every port shows the same, and a commit + push puts it on the phone link.
- **Anywhere else** (the GitHub Pages phone link, a `dist` file opened from disk) the Studio shows the project version. Changes made there stay in that browser only (the Studio says so); use Export all to send them.
- Older changes a browser saved before this (on a localhost port) show once as a card: **Move them into the project** or **Not needed**. A copy stays in that browser either way.
- Every design starts as **Draft**. **Edit** opens it in the editor (Add / Paint / eraser, all colours). **Approve** marks it ready. Only approved designs appear in capsules and on the shelf; the rest show "Coming soon". **Revert** throws away changes since the last commit.
- Groups: rename (pencil), **New group**, **Move** a design, and delete a group (trash). A deleted group goes to the Discarded folder with Restore; its designs are moved or discarded with it first.
- **Approved models live as plain data** (Ben: "i only want to move them to desings.json if i approve them."). Every approved model's full cube list is written into `designs.json` (`"x,y,z": "color"`), so a later move to another engine (e.g. Unity) can read the models straight from that file instead of from the shape code in `catalog.js`. When committing Ben's approvals, add each newly approved model's cubes if they aren't there yet: exactly the same as the code version, then `node tools/check-solvable.mjs` must still pass. Drafts and discarded models are not moved; they stay as they are. A Studio tab that was open during such a move should be reloaded, or its next save writes back its older copy without those cubes.
- In the editor, **Save** keeps the design; Undo, "Saved" / "Unsaved changes", and a "Save changes?" question on leaving.
- An **Export all** file can still be merged in: `node tools/bake-designs.mjs "<that file>"` checks every design and merges it into `src/models/designs.json` (nothing else in the file is lost).
- Testing: add `?mute=1` to the address for silence (no audio at all). Test Studio changes on a scratch copy: on the dev server they write the real file.

## Checks
- `node tools/check-solvable.mjs` plays every model to the end in many orders, in the game and the blocky app, tapping only squares that can be seen and erasing down to holes when needed. Building layer by layer from the bottom must never make a hole. Takes a few minutes; `node tools/check-solvable.mjs sundae 2` checks one model quickly.
- `node tools/bake-designs.mjs <export.json>` checks a Studio export (connected, buildable, real colours) and bakes it in.
- In the dev server, `__cc.checkShelf()` checks every shelf picture against its model.
- `node tools/inspect-models.mjs all` prints piece counts, sizes and letter pictures of each model.

## Where things are
| Folder / file | What it does |
|---|---|
| `src/models/catalog.js` | The placeholder models, series, sizes and colour sets |
| `src/models/designs.js` / `designs.json` | Design Studio state (the one source of truth): designs, statuses, names, groups, sketches |
| `tools/studio-save-plugin.mjs` | Dev server endpoint that saves Studio changes into `designs.json` |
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
