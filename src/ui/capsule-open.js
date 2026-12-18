// Opening a capsule (from the machine's tray or from the shelf): it wobbles, the clear top pops off, and
// you see what was inside. A new model is yours to build; a repeat can be built again for coins or
// recycled for some coins back.
import { h, toast } from './dom.js';
import { icons } from './icons.js';
import { coinTag } from './common.js';
import { overlay } from './overlays.js';
import { openingStage } from './capsule3d.js';
import { hexCss } from '../colors.js';
import * as eco from '../meta/economy.js';
import { SIZES } from '../models/catalog.js';
import { thumb } from '../game/thumbs.js';
import * as fx from '../game/fx.js';
import * as coach from './coach.js';

export function openCapsuleFlow(ctx, capId, back) {
  const res = eco.openStored(capId);
  if (!res) return back();
  const { model: m, repeat } = res;
  const color = eco.capsuleColor(m).c;
  const o = overlay();
  // the one live 3D moment: it rattles with the pile bouncing inside, then the lid pops and the cubes burst
  const live = openingStage(color, m);
  const stage = h('div.gcap-stage', live.el, h('div.tap-hint', 'Opening…'));
  o.append(stage);
  fx.turn();
  fx.buzz(6);
  const counts = {};
  for (const c of m.cubes.values()) counts[c] = (counts[c] || 0) + 1;
  const mine = Object.keys(counts).sort((a, b) => counts[b] - counts[a]).slice(0, 4).map(hexCss);
  setTimeout(() => {
    fx.pop();
    if (!repeat) fx.done();
    fx.buzz(18);
    fx.confetti(innerWidth / 2, innerHeight * 0.42, repeat ? 30 : 80, [...mine, color]);
  }, live.popAt);
  setTimeout(() => {
    live.stop();
    stage.remove();
    const built = eco.hasBuilt(m.id);
    const pic = built
      ? h('div.reveal-capsule.has-pic', h('img', { src: thumb(m.cubes, m.id), alt: m.name }))
      : h('div.reveal-capsule', h('div.q.owned-q', { html: icons.cube }));
    const close = () => { o.remove(); back(); };
    if (!repeat) {
      const buildNow = h('button.btn-main', { onClick: () => { coach.next('build'); o.remove(); ctx.openModel(m); } }, 'Build now');
      o.append(h('div.card.sheet',
        h('div.kicker', 'New secret model!'),
        pic,
        h('h2', m.secretName),
        h('p', `${m.pieces} pieces · ${SIZES[m.size].name}. Build it to find out what it is.`),
        h('div.row', h('button.btn-soft', { onClick: close }, 'Later'), buildNow)));
      setTimeout(() => coach.show('build', buildNow, "Let's build it!"), 400);
      return;
    }
    const earn = eco.completionBonus(m);
    const back5 = eco.recycleValue(m.id);
    o.append(h('div.card.sheet',
      h('div.kicker', 'A repeat!'),
      pic,
      h('h2', built ? m.name : m.secretName),
      h('p', `You have this one already. Build it again to earn ${earn} coin${earn === 1 ? '' : 's'}, or recycle it for ${back5} coin${back5 === 1 ? '' : 's'} now.`),
      h('div.row.choices',
        h('button.btn-soft', { onClick: close }, 'Decide later'),
        h('button.btn-soft', { onClick: () => {
          const v = eco.recycle(capId);
          fx.coin();
          toast(`Recycled: +${v} coins`);
          close();
        } }, 'Recycle ', coinTag(back5)),
        h('button.btn-main', { onClick: () => { eco.keepRepeat(capId); o.remove(); ctx.openModel(m); } }, 'Build again'))));
  }, 1600);
}
