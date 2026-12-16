// The building screen: top bar, the 3D view and the floating cube palette.
// Used both for secret models (puzzle) and for free build.
import { h, iconBtn } from './dom.js';
import { icons } from './icons.js';
import { COLORS } from '../colors.js';
import { PuzzleBoard, FreeBoard } from '../game/board.js';
import { PaletteScroller } from './palette-scroll.js';

const UNDO_STEPS = 200; // how many steps back Undo can go

export class BuildScreen {
  constructor(view) {
    this.view = view;
    this.root = h('div.screen.build-screen');
    this.paletteBg = h('div.palette-bg');
    this.title = h('div.build-title-name');
    this.count = h('div.build-title-count');
    this.bar = h('i');
    this.coinPill = h('div.pill.coin-pill');
    // Design Studio only: a clear Save button (Ben: "how do i save the design that i edited?").
    this.saveBtn = h('button.btn-main.small.save-btn', { onClick: () => this.hooks && this.hooks.onSave && this.hooks.onSave() }, h('span.ico', { html: icons.check }), 'Save');
    this.top = h('div.build-top',
      iconBtn(icons.back, 'Back', () => this.exit()),
      h('div.build-title.card', this.title, h('div.progress', this.bar), this.count),
      this.saveBtn,
      iconBtn(icons.centre, 'Re-centre', () => view.recentreView()));
    this.strip = h('div.palette-strip');
    // The colour cubes slide sideways (drag, wheel, trackpad); the eraser stays pinned on the left.
    this.palTrack = h('div.pal-track');
    this.palWrap = h('div.pal-scroll', this.palTrack);
    this.scroller = new PaletteScroller(this.palWrap, this.palTrack, {
      onDragStart: () => (this.view.bucket = null), // a sideways drag on a secret model scrolls instead of carrying a cube
    });
    this.hint = h('div.hint');
    this.extra = h('div.build-extra');
    this.root.append(this.top, this.coinPill, this.extra, this.hint, this.strip);
    view.on('placed', (e) => this.onPlaced(e));
    view.on('change', () => this.onChange());
    view.on('done', () => this.onDone());
    view.on('hint', (text) => this.say(text));
    view.on('choose', (c) => this.choose(c));
    view.on('carry', () => this.say('')); // original pickUp() clears the message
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
    this.paintMode = false;
    this.root.classList.remove('studio');
    this.model = model;
    this.hooks = hooks;
    this.board = new PuzzleBoard(model.cubes, savedKeys);
    this.view.load(this.board, 'puzzle');
    this.title.textContent = model.secretName;
    this.extra.replaceChildren();
    this.buildPalette(this.board.colors(), false);
    this.select(null); // like the original, no colour is picked at the start
    this.refresh();
    this.say(savedKeys.length ? 'Welcome back: carry on building' : 'Tap a colour, then tap matching squares', 2600);
    if (this.board.isDone()) setTimeout(() => this.view.celebrate(), 300);
  }

  // ---------- free build ----------

  openFree(project, colors, hooks) {
    this.mode = 'free';
    this.project = project;
    this.hooks = hooks;
    this.board = new FreeBoard(project.cubes);
    this.history = []; // earlier versions of the build, newest last, for Undo
    this.lastState = new Map(this.board.cubes);
    this.view.load(this.board, 'free');
    this.title.textContent = project.name;
    this.buildPalette(colors, true);
    this.updateUndo();
    this.select(colors.includes('blue') ? 'blue' : colors[0]);
    this.paintMode = false;
    this.root.classList.toggle('studio', !!hooks.studio);
    if (hooks.studio) {
      // Design Studio editor: add / erase like free build, plus Paint to recolour a cube.
      const add = h('button.chip.on', { onClick: () => setMode(false) }, h('span.ico', { html: icons.plus }), 'Add');
      // Tapping Paint again turns it off (back to Add). Ben: "i need to be able to toggle the paint off by clicking on it"
      const paint = h('button.chip', { onClick: () => setMode(!this.paintMode) }, h('span.ico', { html: icons.paint }), 'Paint');
      const setMode = (on) => {
        this.paintMode = on;
        add.classList.toggle('on', !on);
        paint.classList.toggle('on', on);
        if (this.selected === 'erase' || !this.selected) this.select(colors[0]);
        else this.select(this.selected);
        this.say(on ? 'Tap a cube to give it the picked colour' : 'Tap any side to add a cube', 2200);
      };
      this.saveState = h('span.chip.save-state');
      this.extra.replaceChildren(add, paint, this.saveState);
      this.setSaved(true);
      this.refresh();
      this.say('Editing the design. Tap Save when you are happy.', 2600);
      return;
    }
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
    this.palTrack.replaceChildren();
    // Secret models: palette cubes work like the original buckets (tap = pick colour,
    // drag out = carry a cube onto a square), so the strip fits without scrolling.
    // Free build: plain taps, and the strip scrolls sideways for the bigger colour list.
    const buckets = !withEraser;
    this.strip.classList.toggle('buckets', buckets);
    if (withEraser) {
      const el = h('button.pal-slot.erase-slot', { onClick: () => this.select('erase'), 'aria-label': 'Eraser', html: icons.erase });
      this.strip.append(el);
      this.slots.set('erase', { el });
    }
    for (const c of colors) {
      const cnt = h('span.pal-count');
      const el = buckets
        ? h('button.pal-slot', { onPointerdown: (e) => this.view.bucketDown(e, c), 'aria-label': COLORS[c].name }, cnt)
        : h('button.pal-slot', { onClick: () => this.select(c), 'aria-label': COLORS[c].name }, cnt);
      this.palTrack.append(el);
      this.slots.set(c, { el, cnt });
      items.push({ color: c, el });
    }
    this.strip.append(this.palWrap);
    // Free build and Studio: Undo, pinned on the right (Ben: "i need an undo button as well").
    if (withEraser) {
      this.undoBtn = h('button.pal-slot.undo-slot', { onClick: () => this.undo(), 'aria-label': 'Undo', title: 'Undo', html: icons.undo });
      this.strip.append(this.undoBtn);
    } else this.undoBtn = null;
    this.scroller.set(0);
    requestAnimationFrame(() => this.scroller.refresh());
    this.view.setPalette(items, this.palWrap);
  }

  // Original choose(): tapping the picked colour again puts it down; a used-up colour can't be picked.
  choose(c) {
    if (this.selected === c) {
      this.select(null);
      this.say('');
    } else if (this.board.remaining()[c]) {
      this.select(c);
      this.say(`Tap ${COLORS[c].name} squares`);
    } else this.say(`No ${COLORS[c].name} cubes left to place`);
  }

  select(c) {
    this.selected = c;
    if (c === 'erase') this.view.setTool('erase');
    else if (this.paintMode && c) this.view.setPaint(c);
    else this.view.setBrush(c);
    for (const [k, s] of this.slots) s.el.classList.toggle('sel', k === c);
    const s = c && this.slots.get(c);
    if (s && c !== 'erase') this.scroller.reveal(s.el);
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
      // Original letGo(): when the picked colour runs out it is put down, with a message.
      if (this.selected && !this.board.remaining()[this.selected] && !e.done) {
        this.say(`All the ${COLORS[this.selected].name} cubes are on`);
        this.select(null);
      } else if (e.hidden.length) {
        this.say(e.hidden.length === 1 ? '+1 hidden inside cube filled in' : `+${e.hidden.length} hidden inside cubes filled in`);
      } else this.say(''); // original clears the message after a tap placement
    }
  }
  onChange() {
    if (this.mode === 'free') {
      if (!this.undoing) {
        this.history.push(this.lastState);
        if (this.history.length > UNDO_STEPS) this.history.shift();
      }
      this.lastState = new Map(this.board.cubes);
      this.updateUndo();
    }
    this.refresh();
    if (this.mode === 'puzzle') this.hooks.onProgress && this.hooks.onProgress(this.board.savedKeys());
    else this.hooks.onChange && this.hooks.onChange(this.board.cubes);
  }
  onDone() {
    if (this.mode !== 'puzzle') return;
    this.hooks.onDone && this.hooks.onDone(this);
  }

  say(text, ms = 1800) {
    if (!text) {
      this.hint.classList.remove('show');
      return;
    }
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

  // Undo the last add, erase or paint (free build and Studio editor).
  undo() {
    if (this.mode !== 'free' || !this.history.length) return;
    const prev = this.history.pop();
    this.board.cubes.clear();
    for (const [k, c] of prev) this.board.cubes.set(k, c);
    this.view.syncCubes();
    this.undoing = true;
    this.onChange();
    this.undoing = false;
  }
  updateUndo() {
    if (this.undoBtn) this.undoBtn.disabled = !this.history.length;
  }

  // "Unsaved changes" in the Studio editor (hidden once saved).
  setSaved(saved) {
    if (!this.saveState) return;
    // Ben: "i don't need to have the saved icon with the check": only unsaved changes are shown.
    this.saveState.className = `chip save-state ${saved ? 'saved' : 'unsaved'}`;
    this.saveState.replaceChildren(h('i.dot'), 'Unsaved changes');
  }

  exit() {
    this.hooks && this.hooks.onExit && this.hooks.onExit();
  }
}
