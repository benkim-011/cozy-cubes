// Looking at a capsule (from the machine's chute, the tray or the shelf): it sits big in the middle, and you
// can see the model's colors through the clear lid, and drag it to turn it and watch them tumble. Then:
// keep it for later, discard it for some coins (repeats only), or build it, which rattles it open (the lid
// pops, the cubes burst out) and goes straight to building.
import { h, toast } from './dom.js';
import { coinTag } from './common.js';
import { overlay } from './overlays.js';
import { openingStage } from './capsule3d.js';
import { hexCss } from '../colors.js';
import * as eco from '../meta/economy.js';
import { SIZES } from '../models/catalog.js';
import * as fx from '../game/fx.js';
import * as coach from './coach.js';

export function openCapsuleFlow(ctx, capId, back) {
  const got = eco.peekCapsule(capId);
  if (!got) return back();
  const { model: m, repeat } = got;
  const color = eco.capsuleColor(m).c;
  const built = eco.hasBuilt(m.id);
  const o = overlay('.inspect');
  const live = openingStage(color, m);
  const close = () => { live.stop(); o.remove(); back(); };
  const earn = eco.completionBonus(m);
  const worth = eco.recycleValue(m.id);

  let busy = false;
  const build = () => {
    if (busy) return;
    busy = true;
    coach.next('build');
    // it's yours the moment you choose, even if the opening is cut short
    if (repeat) eco.keepRepeat(capId);
    else eco.openStored(capId);
    o.classList.add('opening');
    live.play();
    fx.turn();
    fx.buzz(6);
    const counts = {};
    for (const c of m.cubes.values()) counts[c] = (counts[c] || 0) + 1;
    const mine = Object.keys(counts).sort((a, b) => counts[b] - counts[a]).slice(0, 4).map(hexCss);
    setTimeout(() => {
      fx.pop();
      if (!repeat) fx.done();
      fx.buzz(18);
      fx.confetti(innerWidth / 2, innerHeight * 0.4, repeat ? 30 : 80, [...mine, color]);
    }, live.popAt);
    setTimeout(() => { live.stop(); o.remove(); ctx.openModel(m); }, live.endAt + 250);
  };

  // two taps, so nothing is thrown away by accident
  let sure = false;
  const discard = h('button.btn-soft', { onClick: () => {
    if (busy) return;
    if (!sure) {
      sure = true;
      discard.replaceChildren('Sure? ', coinTag(worth));
      return;
    }
    busy = true;
    const v = eco.recycle(capId);
    fx.coin();
    toast(`Discarded: +${v} coin${v === 1 ? '' : 's'}`);
    close();
  } }, 'Discard ', coinTag(worth));

  const buildBtn = h('button.btn-main', { onClick: build }, repeat ? 'Build again' : 'Build now');
  const holder = h('div.inspect-cap', live.el);
  live.grab(holder); // drag it to turn it; the cubes tumble inside
  o.append(h('div.inspect-view',
    holder,
    h('div.inspect-info',
      h('div.kicker', repeat ? 'A repeat!' : 'New capsule!'), // Ben: "just 'new capsule'"
      h('h2', built ? m.name : m.secretName),
      h('p', repeat
        ? `You have this one. Build it again to earn ${earn} coin${earn === 1 ? '' : 's'}.`
        : `${m.pieces} pieces · ${SIZES[m.size].name}`)),
    h('div.inspect-actions',
      h('button.btn-soft', { onClick: () => { if (!busy) close(); } }, 'Later'),
      repeat ? discard : null, // only a repeat can be thrown away
      buildBtn)));
  setTimeout(() => coach.show('build', buildBtn, "Let's build it!"), 400);
}
