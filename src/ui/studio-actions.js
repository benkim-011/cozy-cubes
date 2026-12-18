// Design Studio actions shared by the game (main.js) and the blocky style test app (blocky/main.js):
// Test a design like a player, and Edit it (Save, autosave safety net, "Save changes?" on leaving).
import { h } from './dom.js';
import { choiceSheet } from './overlays.js';
import { saveDraft, snapshot, restore, saveSketch } from '../models/designs.js';
import { COLORS } from '../colors.js';
import { cubesHash } from '../game/thumbs.js';
import * as fx from '../game/fx.js';

export function studioActions({ ctx, build, show }) {
  // Ben: "i also want to try to test the build." Play a design exactly as a player would, from the
  // first cube, without touching coins, capsules, the shelf or saved progress.
  function testDesign(m) {
    show(build);
    build.coinPill.replaceChildren();
    build.setRevealing(false);
    const run = () => {
      build.openPuzzle(m, [], {
        onDone: () => {
          build.setRevealing(true);
          fx.confetti();
          fx.done();
          const o = h('div.overlay.clear', h('div.card.sheet',
            h('div.kicker', 'Test build finished'),
            h('h2', m.name),
            h('p', `${m.pieces} cubes · drag to turn it`),
            h('div.row',
              h('button.btn-soft', { onClick: () => ctx.go('studio') }, 'Back to Studio'),
              h('button.btn-main', { onClick: () => { o.remove(); build.setRevealing(false); run(); } }, 'Test again'))));
          document.body.append(o);
        },
        onExit: () => ctx.go('studio'),
      });
      build.title.textContent = `Test: ${m.secretName}`;
    };
    run();
  }

  // Ben: "how do i save the design that i edited?" ... "i meant a save button inside the game. not to
  // download to my computer". Save keeps the design in the game (this browser); no files involved.
  // Autosave stays as a safety net, so nothing is lost if the page closes; leaving with unsaved
  // changes asks "Save changes?", and "Don't save" puts the design back as it was at the last Save.
  function editDesign(m) {
    show(build);
    build.coinPill.replaceChildren();
    build.setRevealing(false);
    let t = null, latest = null;
    let savedHash = cubesHash(m.cubes);
    let savedSnap = snapshot(m.id); // this device's version as of the last Save (or opening)
    const dirty = () => !!latest && cubesHash(latest) !== savedHash;
    // Safety net: the device copy always follows the editor (back to the saved version if Undo got there).
    const autosave = () => (dirty() ? saveDraft(m.id, latest) : restore(m.id, savedSnap));
    const doSave = () => {
      clearTimeout(t);
      if (dirty()) saveDraft(m.id, latest);
      if (latest) savedHash = cubesHash(latest);
      savedSnap = snapshot(m.id);
      build.setSaved(true);
    };
    const leave = () => {
      clearTimeout(t);
      ctx.go('studio');
    };
    build.openFree({ id: m.id, name: m.name, cubes: new Map(m.cubes) }, Object.keys(COLORS), {
      studio: true,
      onSave: doSave,
      onChange: (cubes) => {
        latest = new Map(cubes);
        build.setSaved(!dirty());
        clearTimeout(t);
        t = setTimeout(autosave, 300);
      },
      onExit: () => {
        if (!dirty()) return leave();
        choiceSheet('Save changes?', `You changed ${m.name}. Save it before you leave?`, [
          { label: 'Keep editing' },
          { label: "Don't save", onClick: () => { clearTimeout(t); restore(m.id, savedSnap); leave(); } },
          { label: 'Save', main: true, onClick: () => { doSave(); leave(); } },
        ]);
      },
    });
    if (import.meta.env.DEV && window.__cc) window.__cc.studio = { doSave, dirty };
  }

  // Free mode: build anything with every colour and every tool. Saves itself as you go.
  function openSketch(s) {
    show(build);
    build.coinPill.replaceChildren();
    build.setRevealing(false);
    let t = null;
    const cubes = new Map(Object.entries(s.cubes || {}));
    build.openFree({ id: s.id, name: s.name, cubes }, Object.keys(COLORS), {
      studio: true,
      onSave: () => {
        clearTimeout(t);
        saveSketch(s.id, build.board.cubes);
        build.setSaved(true);
      },
      onChange: (c) => {
        build.setSaved(false);
        clearTimeout(t);
        t = setTimeout(() => {
          saveSketch(s.id, c);
          build.setSaved(true);
        }, 400);
      },
      onExit: () => {
        clearTimeout(t);
        saveSketch(s.id, build.board.cubes);
        ctx.go('studio');
      },
    });
    build.say('Free mode: try anything. It saves itself.', 2600);
  }

  return { testDesign, editDesign, openSketch };
}
