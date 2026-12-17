// Pop-up sheets: capsule opening, the reveal, confirm and rename.
import { h } from './dom.js';
import { icons } from './icons.js';
import { capsuleArt, coinTag, dustTag, swatches } from './common.js';
import { SIZES } from '../models/catalog.js';
import * as fx from '../game/fx.js';

function overlay(cls = '') {
  const o = h(`div.overlay${cls}`);
  document.body.append(o);
  return o;
}

export function confirmSheet(title, text, okLabel, onOk) {
  const o = overlay();
  o.append(h('div.card.sheet',
    h('h2', title),
    h('p', text),
    h('div.row',
      h('button.btn-soft', { onClick: () => o.remove() }, 'Cancel'),
      h('button.btn-main', { onClick: () => { o.remove(); onOk(); } }, okLabel))));
}

// A sheet with several answers: buttons = [{ label, main?, onClick }]. The last one is the primary.
export function choiceSheet(title, text, buttons) {
  const o = overlay();
  o.append(h('div.card.sheet',
    h('h2', title),
    h('p', text),
    h('div.row.choices', buttons.map((b) => h(b.main ? 'button.btn-main' : 'button.btn-soft', { onClick: () => { o.remove(); b.onClick && b.onClick(); } }, b.label)))));
}

export function renameSheet(current, onSave, title = 'Name your build') {
  const o = overlay();
  const input = h('input.text-input', { value: current, maxlength: 28, 'aria-label': 'Name' });
  const done = () => {
    const v = input.value.trim();
    o.remove();
    if (v) onSave(v);
  };
  input.addEventListener('keydown', (e) => e.key === 'Enter' && done());
  o.append(h('div.card.sheet', h('h2', title), input, h('div.row', h('button.btn-soft', { onClick: () => o.remove() }, 'Cancel'), h('button.btn-main', { onClick: done }, 'Save'))));
  setTimeout(() => input.focus(), 50);
}

// The capsule shakes, pops open, and shows what was inside.
export function openCapsuleOverlay(size, res, { build, close }) {
  const o = overlay();
  const cap = capsuleArt(size, true);
  const stageEl = h('div.capsule-stage', cap, h('div.tap-hint', 'Opening…'));
  o.append(stageEl);
  setTimeout(() => cap.classList.add('shake'), 50);
  setTimeout(() => {
    cap.classList.add('open');
    fx.landSnap(); // the capsule pops open with an original snap (no code-made sounds)
    fx.confetti(innerWidth / 2, innerHeight * 0.4, res.duplicate ? 25 : 70);
  }, 1100);
  setTimeout(() => {
    stageEl.remove();
    const m = res.model;
    const sheet = res.duplicate
      ? h('div.card.sheet',
          h('div.kicker', 'Duplicate'),
          h('h2', m.secretName),
          h('p', 'You already have this one, so it turned into dust.'),
          h('div.rewards', dustTag(res.dust)),
          h('button.btn-main', { onClick: () => { o.remove(); close(); } }, 'Nice'))
      : h('div.card.sheet',
          h('div.kicker', 'New secret model!'),
          h('div.reveal-capsule', h('div.q.owned-q', { html: icons.cube })),
          h('h2', m.secretName),
          h('p', `${m.pieces} pieces · ${SIZES[m.size].name}. Build it to find out what it is.`),
          h('div.row',
            h('button.btn-soft', { onClick: () => { o.remove(); close(); } }, 'Later'),
            h('button.btn-main', { onClick: () => { o.remove(); build(); } }, 'Build now')));
    o.append(sheet);
  }, 1600);
}

// Finished a secret model: show its real name, then any set reward.
export function revealSheet(model, earned, { onShelf, onHome, onNext }) {
  const o = overlay('.clear');
  const step2 = () => {
    o.replaceChildren();
    if (earned.setComplete) {
      const s = earned.setComplete;
      fx.confetti(innerWidth / 2, innerHeight * 0.3, 120);
      o.append(h('div.card.sheet',
        h('div.kicker', 'Set complete!'),
        h('h2', `${s.name} set`),
        h('p', `You built every ${s.name} model. ${s.colorSet.name} are now yours to use in Free build.`),
        swatches(s.colorSet.colors),
        h('div.rewards', coinTag(earned.setBonus)),
        h('div.row', h('button.btn-soft', { onClick: () => { o.remove(); onShelf(); } }, 'Shelf'), h('button.btn-main', { onClick: () => { o.remove(); onHome(); } }, 'Yay!'))));
    } else {
      o.remove();
    }
  };
  o.append(h('div.card.sheet.reveal',
    h('div.kicker', `${model.secretName} is…`),
    h('h2.reveal-name', model.name),
    h('p', `${model.pieces} cubes, built by you.`),
    earned.bonus ? h('div.rewards', h('span.reward-label', 'Finish bonus'), coinTag(earned.bonus)) : null,
    h('div.row',
      h('button.btn-soft', { onClick: () => { if (earned.setComplete) step2(); else { o.remove(); onShelf(); } } }, 'Shelf'),
      h('button.btn-main', { onClick: () => { if (earned.setComplete) step2(); else { o.remove(); onNext(); } } }, 'Next'))));
  return o;
}
