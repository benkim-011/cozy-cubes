// Pieces shared by several screens.
import { h, iconBtn } from './dom.js';
import { icons } from './icons.js';
import * as eco from '../meta/economy.js';
import { thumb } from '../game/thumbs.js';
import { hexCss } from '../colors.js';
import { modelDifficulty } from '../meta/difficulty.js';

export const coinPill = (n = eco.coins()) => h('div.pill', { title: 'Coins' }, h('span.ico.coin-ico', { html: icons.coin }), h('span.num', n.toLocaleString()));

export function topBar(title, onBack, ...right) {
  return h('div.top-bar', iconBtn(icons.back, 'Back', onBack), h('div.top-title', title), h('div.top-right', ...right));
}

export const coinTag = (n) => h('span.tag', h('span.ico.coin-ico', { html: icons.coin }), n.toLocaleString());

// A model card in its three states: built (picture + real name), owned (secret name), not owned ("?").
export function modelCard(m, onClick) {
  const built = eco.hasBuilt(m.id), owned = eco.owns(m.id);
  const st = built ? 'built' : owned ? 'owned' : 'locked';
  const pic = built
    ? h('img', { src: thumb(m.cubes, m.id), alt: m.name })
    : owned
      ? h('div.q.owned-q', { html: icons.cube })
      : h('div.q', '?');
  return h(`button.card.model-card.${st}`, { onClick },
    h('div.thumb', pic),
    h('div.name', built ? m.name : owned ? m.secretName : '?'),
    h('div.meta', built ? m.secretName : owned ? `${m.pieces} pieces · ready to build` : `${m.secretName.split(' ')[0]} #${m.number}`));
}

export function swatches(colors, locked) {
  return h(`div.swatches${locked ? '.locked' : ''}`, colors.map((c) => h('i', { style: { background: hexCss(c) } })));
}

// A simple capsule drawing: colored top, white bottom, by size.
const CAPSULE_COLORS = { S: ['#7cc6ff', '#4aa3ff'], M: ['#ffb36b', '#ff8a5c'], L: ['#ff8fb8', '#ff5c8a'] };
export function capsuleArt(size, big = false) {
  const [a, b] = CAPSULE_COLORS[size];
  return h(`div.capsule.size-${size}${big ? '.big' : ''}`,
    h('div.cap-top', { style: { background: `linear-gradient(160deg, ${a}, ${b})` } }),
    h('div.cap-bottom'),
    h('div.cap-band'));
}

// A model's difficulty: five little blocks (as many filled as its level), the word, and what it's based on.
// short: the blocks and the word only (for a row on a card that already shows the pieces)
export function difficultyEl(m, short = false) {
  const d = modelDifficulty(m);
  return h(`div.difficulty.lv${d.level}`, { title: `Difficulty ${d.level} of 5` },
    h('span.diff-blocks', Array.from({ length: 5 }, (_, i) => h(i < d.level ? 'i.on' : 'i'))),
    h('b', d.word),
    !short && h('span.diff-facts', `${d.pieces} pieces · ${d.colours} color${d.colours === 1 ? '' : 's'}`));
}
