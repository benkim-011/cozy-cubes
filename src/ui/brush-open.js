// Opening a brush capsule: a quick pop and the shape you got. A new brush is ready to use while building
// (the shape button in the tool bar); a repeat has already paid some coins back.
import { h } from './dom.js';
import { overlay } from './overlays.js';
import { thumb } from '../game/thumbs.js';
import { BRUSH_REFUND } from '../meta/economy.js';
import * as fx from '../game/fx.js';

export function openBrushFlow({ brush, repeat }, color, back) {
  const o = overlay();
  fx.pop();
  fx.buzz(18);
  if (!repeat) fx.confetti(innerWidth / 2, innerHeight * 0.4, 60, [color, '#ffd23f', '#4aa3ff', '#ff8fb1']);
  else fx.coin();
  o.append(h('div.card.sheet',
    h('div.kicker', repeat ? 'A repeat!' : 'New brush!'),
    h('img.brush-pic', { src: thumb(brush.model.cubes, brush.model.id), alt: brush.name }),
    h('h2', brush.name),
    h('p', repeat
      ? `You have this brush already, so here are ${BRUSH_REFUND} coins back.`
      : `${brush.cells.length} cubes in one tap. Pick it with the shape button while building.`),
    h('button.btn-main', { onClick: () => { o.remove(); back(); } }, 'Nice!')));
}
