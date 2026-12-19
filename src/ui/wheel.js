// Economy test (friends' playtests): the hourly free spin wheel, the placeholder "watch an ad" spin and the
// placeholder coin shop. All the numbers live at the top of meta/economy.js. No real ads and no real money.
import { h } from './dom.js';
import { icons } from './icons.js';
import { overlay } from './overlays.js';
import * as eco from '../meta/economy.js';
import * as fx from '../game/fx.js';

const SLICE_COLORS = ['#ffd166', '#ff8fab', '#8ecae6', '#b5e48c', '#ffb36b', '#cdb4db', '#90e0c8', '#ff6f91'];

// "12:34" until the next free spin
export function spinCountdown() {
  const ms = Math.max(0, eco.spinReadyAt() - Date.now());
  const m = Math.floor(ms / 60000), sec = Math.floor((ms % 60000) / 1000);
  return `${m}:${String(sec).padStart(2, '0')}`;
}

// The lobby button: "Spin!" when ready, else the time left (kept ticking while it's on screen).
export function spinButton(onDone) {
  const label = h('span');
  const btn = h('button.tray-get.spin-get', { 'aria-label': 'Free spin', onClick: () => wheelSheet(onDone) },
    h('span.ico.spin-ico'), label);
  const tick = () => {
    if (!btn.isConnected && tick.started) return clearInterval(tick.id);
    tick.started = true;
    const ready = eco.spinReady() || eco.adSpinsLeft() > 0;
    btn.classList.toggle('free', ready);
    label.textContent = eco.spinReady() ? 'Spin!' : eco.adSpinsLeft() > 0 ? 'Spin again' : spinCountdown();
  };
  tick();
  tick.id = setInterval(tick, 1000);
  return btn;
}

export function wheelSheet(onDone) {
  const o = overlay();
  const n = eco.WHEEL.length, step = 360 / n;
  const disc = h('div.wheel-disc', {
    style: { background: `conic-gradient(${eco.WHEEL.map((_, i) => `${SLICE_COLORS[i % SLICE_COLORS.length]} ${i * step}deg ${(i + 1) * step}deg`).join(', ')})` },
  }, eco.WHEEL.map((w, i) => h('div.wheel-label', { style: { transform: `rotate(${(i + 0.5) * step}deg)` } }, h('b', `${w.coins}`))));
  const result = h('div.wheel-result', ' ');
  const buttons = h('div.row.choices');
  let turned = 0;
  const close = () => { o.remove(); onDone && onDone(); };

  function spin(ad) {
    const got = eco.spinWheel(ad);
    if (!got) return refresh();
    buttons.replaceChildren();
    result.textContent = ' ';
    // land the middle of the slice under the pointer at the top, after a few whole turns
    const want = 360 - (got.index + 0.5) * step + (Math.random() - 0.5) * step * 0.6;
    turned += 360 * 5 + ((want - (turned % 360)) + 360) % 360;
    disc.style.transform = `rotate(${turned}deg)`;
    setTimeout(() => {
      result.replaceChildren(h('span.ico.coin-ico', { html: icons.coin }), `+${got.coins} coins!`);
      fx.coin();
      fx.confetti(innerWidth / 2, innerHeight * 0.4, 40);
      refresh();
    }, 3300);
  }

  function refresh() {
    const list = [];
    if (eco.spinReady()) list.push(h('button.btn-main', { onClick: () => spin(false) }, 'Spin'));
    else if (eco.adSpinsLeft() > 0) list.push(h('button.btn-main.ad-btn', { onClick: () => fakeAd(() => spin(true)) }, h('span.ico', { html: icons.play }), 'Watch an ad to spin again'));
    list.push(h('button.btn-soft', { onClick: close }, eco.spinReady() ? 'Later' : 'Close'));
    buttons.replaceChildren(...list);
    if (!eco.spinReady() && !eco.adSpinsLeft()) note.textContent = `Next free spin in ${spinCountdown()}`;
    else note.textContent = eco.spinReady() ? 'A free spin every hour' : ' ';
  }
  const note = h('p.wheel-note', ' ');

  o.append(h('div.card.sheet.wheel-sheet',
    h('div.kicker', 'Free spin'),
    h('div.wheel', h('i.wheel-pointer'), disc, h('i.wheel-hub')),
    result, note, buttons));
  refresh();
  return o;
}

// The placeholder ad: a 3-second countdown, then the reward. No ad network is involved.
export function fakeAd(then) {
  const o = overlay('.fake-ad');
  const count = h('b.fake-ad-count', `${eco.AD_SECONDS}`);
  o.append(h('div.fake-ad-box', h('div.fake-ad-tag', 'Ad'), h('div.fake-ad-title', 'Your ad here'), h('p', 'A placeholder: this test build shows no real ads.'), count));
  let left = eco.AD_SECONDS;
  const id = setInterval(() => {
    left -= 1;
    count.textContent = `${Math.max(0, left)}`;
    if (left <= 0) {
      clearInterval(id);
      o.remove();
      then();
    }
  }, 1000);
}

// The coin shop: placeholder packs, nothing to buy yet.
export function shopSheet() {
  const o = overlay();
  o.append(h('div.card.sheet.shop-sheet',
    h('div.kicker', 'Coin shop'),
    h('h2', 'Get more coins'),
    h('div.shop-packs', eco.COIN_PACKS.map((p) => h('div.shop-pack',
      p.tag && h('span.shop-tag', p.tag),
      h('span.ico.coin-ico', { html: icons.coin }),
      h('b.shop-coins', `${p.coins}`),
      h('span.shop-label', p.label),
      h('button.btn-soft.shop-buy', { disabled: true }, 'Coming soon')))),
    h('p', eco.wheelOn() ? 'Shop packs are coming soon. For now, coins come from the free spin every hour.' : 'Shop packs are coming soon. For now, finish models to earn coins.'),
    h('div.row', h('button.btn-main', { onClick: () => o.remove() }, 'OK'))));
  return o;
}
