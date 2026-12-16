// The building screen: top bar, the 3D view and the floating cube palette.
// Used both for secret models (puzzle) and for free build.
import { h, iconBtn } from './dom.js';
import { icons } from './icons.js';
import { COLORS } from '../colors.js';
import { PuzzleBoard, FreeBoard } from '../game/board.js';
import * as fx from '../game/fx.js';

export class BuildScreen {
  constructor(view) {
    this.view = view;
    this.root = h('div.screen.build-screen');
    this.paletteBg = h('div.palette-bg');
    this.title = h('div.build-title-name');
    this.count = h('div.build-title-count');
    this.bar = h('i');
    this.coinPill = h('div.pill.coin-pill');
    this.top = h('div.build-top',
      iconBtn(icons.back, 'Back', () => this.exit()),
      h('div.build-title.card', this.title, h('div.progress', this.bar), this.count),
      iconBtn(icons.centre, 'Re-centre', () => view.recentre()));
    this.strip = h('div.palette-strip');
    this.hint = h('div.hint');
    this.extra = h('div.build-extra');
    this.root.append(this.top, this.coinPill, this.extra, this.hint, this.strip);
    view.on('placed', (e) => this.onPlaced(e));
    view.on('change', () => this.onChange());
    view.on('done', () => this.onDone());
    view.on('hint', (c) => this.say(`That square needs ${COLORS[c].name}`));
    view.on('hiddenLabel', (e) => this.hiddenLabel(e));
  }

  mount(parent) {
    parent.append(this.paletteBg, this.root);
    requestAnimationFrame(() => this.layout());
    this.view.canvas.classList.add('on');
    this.view.start();
  }
  unmount() {
    this.paletteBg.remove();
    this.root.remove();
    this.view.canvas.classList.remove('on');
    this.view.stop();
  }
  layout() {
    const top = this.top.getBoundingClientRect().bottom + 8;
    const bottom = this.revealing ? Math.min(330, innerHeight * 0.42) : innerHeight - this.strip.getBoundingClientRect().top + 10;
    this.view.setInsets(top, bottom);
  }
  // During the reveal the palette slides away and the model moves up above the reveal card.
  setRevealing(on) {
    this.revealing = on;
    this.root.classList.toggle('revealing', on);
    this.paletteBg.classList.toggle('away', on);
    if (on) this.hint.classList.remove('show');
    this.layout();
  }

  // ---------- secret model ----------

  openPuzzle(model, savedKeys, hooks) {
    this.mode = 'puzzle';
    this.model = model;
    this.hooks = hooks;
    this.board = new PuzzleBoard(model.cubes, savedKeys);
    this.view.load(this.board, 'puzzle');
    this.title.textContent = model.secretName;
    this.extra.replaceChildren();
    this.buildPalette(this.board.colors(), false);
    const firstLeft = this.board.colors().find((c) => this.board.remaining()[c]);
    this.select(firstLeft || this.board.colors()[0]);
    this.refresh();
    this.say(savedKeys.length ? 'Welcome back! Carry on building' : 'Pick a colour, then tap its squares', 2600);
    if (this.board.isDone()) setTimeout(() => this.view.celebrate(), 300);
  }

  // ---------- free build ----------

  openFree(project, colors, hooks) {
    this.mode = 'free';
    this.project = project;
    this.hooks = hooks;
    this.board = new FreeBoard(project.cubes);
    this.view.load(this.board, 'free');
    this.title.textContent = project.name;
    this.buildPalette(colors, true);
    this.select(colors.includes('blue') ? 'blue' : colors[0]);
    this.extra.replaceChildren(
      h('button.chip', { onClick: () => hooks.rename && hooks.rename(this) }, h('span.ico', { html: icons.edit }), 'Rename'),
      h(`button.chip${project.onShelf ? '.on' : ''}`, { onClick: (e) => hooks.toggleShelf && hooks.toggleShelf(this, e.currentTarget) }, h('span.ico', { html: icons.star }), project.onShelf ? 'On shelf' : 'Put on shelf'),
    );
    this.refresh();
    this.say('Tap any side to add a cube. Drag to turn.', 2600);
  }

  buildPalette(colors, withEraser) {
    this.slots = new Map();
    const items = [];
    this.strip.replaceChildren();
    if (withEraser) {
      const el = h('button.pal-slot.erase-slot', { onClick: () => this.select('erase'), 'aria-label': 'Eraser', html: icons.erase });
      this.strip.append(el);
      this.slots.set('erase', { el });
    }
    for (const c of colors) {
      const cnt = h('span.pal-count');
      const el = h('button.pal-slot', { onClick: () => this.select(c), 'aria-label': COLORS[c].name }, cnt);
      this.strip.append(el);
      this.slots.set(c, { el, cnt });
      items.push({ color: c, el });
    }
    this.view.setPalette(items, this.strip);
  }

  select(c) {
    if (this.mode === 'puzzle' && !this.board.remaining()[c]) return;
    this.selected = c;
    if (c === 'erase') this.view.setTool('erase');
    else this.view.setBrush(c);
    for (const [k, s] of this.slots) s.el.classList.toggle('sel', k === c);
    if (c !== 'erase') fx.snap(1.5);
    const s = this.slots.get(c);
    s && s.el.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
  }

  refresh() {
    if (this.mode === 'puzzle') {
      const left = this.board.remaining();
      for (const [c, s] of this.slots) {
        const n = left[c] || 0;
        s.cnt.textContent = n ? n : '';
        s.el.classList.toggle('empty', !n);
        if (!n) s.cnt.innerHTML = icons.check;
        this.view.setDimmed(c, !n);
      }
      const done = this.board.placed.size, total = this.board.cubes.size;
      this.count.textContent = `${done} / ${total}`;
      this.bar.style.width = `${(100 * done) / total}%`;
    } else {
      this.count.textContent = `${this.board.cubes.size} cubes`;
      this.bar.style.width = '100%';
    }
  }

  onPlaced(e) {
    this.refresh();
    if (this.mode === 'puzzle') {
      this.hooks.onPlaced && this.hooks.onPlaced(1 + e.hidden.length);
      // When a colour runs out, hop to the next colour that still has squares.
      if (!this.board.remaining()[e.color] && !e.done) {
        const next = this.board.colors().find((c) => this.board.remaining()[c]);
        if (next) setTimeout(() => this.select(next), 250);
      }
    }
  }
  onChange() {
    this.refresh();
    if (this.mode === 'puzzle') this.hooks.onProgress && this.hooks.onProgress(this.board.savedKeys());
    else this.hooks.onChange && this.hooks.onChange(this.board.cubes);
  }
  onDone() {
    if (this.mode !== 'puzzle') return;
    this.hooks.onDone && this.hooks.onDone(this);
  }

  say(text, ms = 1800) {
    this.hint.textContent = text;
    this.hint.classList.add('show');
    clearTimeout(this.hintT);
    this.hintT = setTimeout(() => this.hint.classList.remove('show'), ms);
  }

  hiddenLabel({ local, count, delay }) {
    const el = h('div.hidden-label', {}, count === 1 ? '+1 hidden cube' : `+${count} hidden cubes`);
    this.root.append(el);
    const t0 = performance.now() + delay;
    const step = (now) => {
      const p = this.view.toScreen(local);
      el.style.transform = `translate(${p.x}px, ${p.y - 20 - Math.max(0, now - t0) * 0.02}px) translate(-50%, -50%)`;
      el.style.opacity = now < t0 ? 0 : Math.max(0, 1 - (now - t0 - 900) / 500);
      if (now - t0 < 1400) requestAnimationFrame(step);
      else el.remove();
    };
    requestAnimationFrame(step);
  }

  exit() {
    this.hooks && this.hooks.onExit && this.hooks.onExit();
  }
}
