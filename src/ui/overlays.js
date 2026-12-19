// Pop-up sheets: capsule opening, the reveal, confirm and rename.
import { h } from './dom.js';
import { PLAY } from '../game/look.js';
import { coinTag, swatches } from './common.js';
import * as fx from '../game/fx.js';

export function overlay(cls = '') {
  const o = h(`div.overlay${cls}`);
  document.body.append(o);
  return o;
}

export function confirmSheet(title, text, okLabel, onOk) {
  const o = overlay();
  o.append(h('div.card.sheet',
    h('h2', title),
    text && h('p', text), // (a question alone needs no text under it)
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

// Finished a secret model: show its real name, then any set reward.
export function revealSheet(model, earned, { onShelf, onHome, onNext }) {
  const o = overlay('.clear');
  const step2 = () => {
    o.replaceChildren();
    if (earned.setComplete) {
      const s = earned.setComplete;
      fx.confetti(innerWidth / 2, innerHeight * 0.3, 120);
      fx.done(true);
      o.append(h('div.card.sheet',
        h('div.kicker', 'Set complete!'),
        h('h2', `${s.name} set`),
        h('p', `You built every ${s.name} model. ${s.colorSet.name} are now yours to use in Free build.`),
        swatches(s.colorSet.colors),
        h('div.rewards', coinTag(earned.setBonus)),
        h('div.row', h('button.btn-soft', { onClick: () => { o.remove(); onShelf(); } }, PLAY ? 'See it' : 'Shelf'), h('button.btn-main', { onClick: () => { o.remove(); onHome(); } }, 'Yay!'))));
    } else {
      o.remove();
    }
  };
  o.append(h('div.card.sheet.reveal',
    h('div.kicker', `${model.secretName} is…`),
    h('h2.reveal-name', model.name),
    h('p', `${model.pieces} cubes, built by you.`),
    earned.bonus ? h('div.rewards', h('span.reward-label', 'Coins earned'), coinTag(earned.bonus)) : null,
    earned.xp ? h('div.reveal-xp', h('span.xp-tag', `+${earned.xp} XP`), earned.levelUp ? h('b.level-up', `Level ${earned.levelUp}!`) : null) : null,
    earned.unlocked && earned.unlocked.length ? h('div.reveal-unlock', `New machine unlocked: ${earned.unlocked.join(', ')}`) : null,
    h('div.row',
      h('button.btn-soft', { onClick: () => { if (earned.setComplete) step2(); else { o.remove(); onShelf(); } } }, PLAY ? 'See it' : 'Shelf'),
      h('button.btn-main', { onClick: () => { if (earned.setComplete) step2(); else { o.remove(); onNext(); } } }, 'Next'))));
  return o;
}
