# Cozy Cubes — Brief

## What it is
A cozy 3D cube-building game for phones. You rebuild a secret model cube by cube. You pick a colour, tap the matching squares, and the cubes fly in and snap on. You turn the model by dragging. Finishing reveals what you built. Coins from building buy capsules that hold new secret models, and completing a series earns its colour set.

This is a **fresh rebuild** on Ben's home PC. The original (Game Factory game 009) lives on Ben's work PC, which isn't reachable from here. Only the **core mechanic** was approved. Everything else (art, models, menus, look) may be thrown away and redone.

## Who uses it and where
Phones (mobile web, portrait, touch). It must also work on a desktop browser with mouse and wheel. Phase 1 is a showcase for Ben and leadership, not a public release.

## Read these first
- **Spec (what Ben approved):** `H:\My Drive\Obsidian Vault\AI Brain\Game Factory\research\009-cozy-cubes-v2-spec.md`
- **Ben's feedback history, in his words:** `H:\My Drive\Obsidian Vault\AI Brain\Game Factory\taste\feedback-log\009-cozy-cubes.md`
- **Ben's general taste:** `H:\My Drive\Obsidian Vault\AI Brain\Game Factory\taste\ben-taste.md`
- **Game Factory rules:** `H:\My Drive\Obsidian Vault\AI Brain\Game Factory\RULES.md`
- **Original build, for reference only:** `H:\My Drive\Obsidian Vault\AI Brain\Game Factory\builds\009-cozy-cubes.html`. It's a minified single file with three.js bundled in. The game's own code is in the last ~70 KB: model data near the strings "Figures" and "Paintings", where models are layers of letter grids with one letter per colour, and the UI near "Tap a bucket, then tap matching squares". Open it in a browser to feel the mechanic. Do not copy its look.

## Must-haves (v1 of the rebuild)
1. **The approved core mechanic**, rebuilt faithfully:
   - **Tap mode:** pick a colour, press to see a ghost cube, tap to place. Placement is exact, with no autopilot and no wrong taps. Only matching squares accept the colour.
   - **Drag turns the model itself**, not a camera orbit and not a fixed-axis spin. Ben complained when it felt like turning a camera or spinning on one axis. It should feel like holding and turning an object, with a little momentum.
   - **Wheel and pinch zoom.**
   - Cubes are **thrown in** and land with a small arc and tumble. Target **squares spread** across the faces. Squares show on cube sides, with an angled 3D view even for flat models.
   - Hidden inside cubes: they grow in visibly with a label. Never let cubes appear without the player seeing why, because Ben reads that as a bug.
2. **Secret models:** show only series name plus number ("Critter 1", "Jungle 2"). Completion plays a reveal with the real name.
3. **Economy (soft currency only, never real money for random pulls):** coins per cube plus a completion bonus. Capsules: Small 100 (50–150 pieces), Medium 300 (200–350), Large 800 (400–600). A daily free capsule. Duplicates become dust, and dust buys a missing model in that series. A completed set pays a big bonus and unlocks its colour set. Save progress in localStorage.
4. **Free build mode:** an open canvas using the colour sets you own. Save several projects, resume them, and show them on a shelf.
5. **Shelf / gallery** for finished models (owned: name; unowned: "?").
6. **New look: light, lively and positive.** It must not look like the old dark grey box.
   - Reference: Tinder's clean, positive style with classy thin line icons on round buttons.
   - Background: a **very light sky blue** with a soft gradient, playful and toy-box-like. Not pure white, which Ben finds too bright.
   - White rounded cards with soft shadows, one warm gradient accent for main buttons (coral to pink), and a rounded friendly font (embedded or system, nothing loaded from the internet at runtime).
   - **Palette = small cubes instead of buckets.** The selected cube floats up and turns slowly.
7. **Placeholder models:** a starter set of 2 series × 3–4 models across all three sizes, simple and clearly recognisable. Ben will approve real designs later through a separate design agent. The old test "cat" didn't look like a cat, so make each placeholder obviously what it is.

## Nice-to-haves
- Haptic tick on placement (`navigator.vibrate`) where supported.
- Soft snap sounds generated in code.

## Out of scope for now
- Real-money purchases, ads, accounts, online features.
- The design-suggestion agent (a separate project).
- Detail tiers (the same subject blocky vs detailed): an open question in the spec. Don't build it.
- Copyrighted art. Public-domain paintings only, and none for now.

## Tech
- Prefer one self-contained HTML file as the build output (Vite + `vite-plugin-singlefile` is fine) with three.js. Ben shares builds as a single file.
- Keep the code readable and split into modules. Ben will later merge this into the Game Factory workshop on his work PC.

## Working rules for the builder
- Ben is a non-coder. Explain things plainly and keep questions few.
- Build the smallest working version first (core mechanic plus the new look), show it, then add the economy, free mode and shelf.
- Test in the browser yourself before calling anything done, including a phone-sized viewport.
- **Never push to GitHub unless Ben asks.** His public demo repo `benkim-011/cozy-cubes-demo` only gets updated on his say-so.
- Ask Ben before anything hard to undo.
- When Ben gives feedback, append it to the feedback log above in his words.
