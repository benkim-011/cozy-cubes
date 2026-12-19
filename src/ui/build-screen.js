// The building screen: top bar, the 3D view and the floating cube palette.
// Used both for secret models (puzzle) and for free build.
import { h, iconBtn } from './dom.js';
import { icons } from './icons.js';
import { COLORS } from '../colors.js';
import { PuzzleBoard, FreeBoard } from '../game/board.js';
import { PaletteScroller } from './palette-scroll.js';
import { STYLE } from '../game/look.js';
import * as fx from '../game/fx.js';
import * as coach from './coach.js';
import { ownedBrushes } from '../meta/economy.js';
import { thumb } from '../game/thumbs.js';
import { key } from '../models/voxel.js';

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
    // The color cubes slide sideways (drag, wheel, trackpad); the eraser stays pinned on the left.
    this.palTrack = h('div.pal-track');
    this.palWrap = h('div.pal-scroll', this.palTrack);
    this.scroller = new PaletteScroller(this.palWrap, this.palTrack, {
      onDragStart: () => (this.view.bucket = null), // a sideways drag on a secret model scrolls instead of carrying a cube
    });
    this.hint = h('div.hint');
    this.extra = h('div.build-extra');
    // Free build and Studio editor: the tools sit together just above the colors.
    // Ben: "The tools like paint, undu and erase, need to be together."
    this.tools = h('div.tool-bar');
    this.root.append(this.top, this.coinPill, this.extra, this.hint, this.tools, this.strip);
    view.on('placed', (e) => this.onPlaced(e));
    view.on('change', () => this.onChange());
    view.on('done', () => this.onDone());
    view.on('hint', (text) => this.say(text));
    view.on('choose', (c) => this.choose(c));
    view.on('carry', () => this.say('')); // original pickUp() clears the message
  }

  mount(parent) {
    parent.append(this.paletteBg, this.root);
    requestAnimationFrame(() => this.layout());
    this.view.canvas.classList.add('on');
    this.view.start();
  }
  unmount() {
    coach.hide();
    this.paletteBg.remove();
    this.root.remove();
    this.view.canvas.classList.remove('on');
    this.view.stop();
  }
  layout() {
    const top = this.top.getBoundingClientRect().bottom + 8;
    const above = this.root.classList.contains('has-tools') ? this.tools : this.strip;
    const bottom = this.revealing ? Math.min(330, innerHeight * 0.42) : innerHeight - above.getBoundingClientRect().top + 10;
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
    this.tool = 'add';
    this.root.classList.remove('studio', 'has-tools');
    this.tools.replaceChildren();
    this.view.setPaletteShape('cube');
    this.model = model;
    this.hooks = hooks;
    // Blocky app: loose building (no automatic cubes, wrong colors allowed) and an Erase button.
    const blocky = STYLE === 'blocky';
    this.board = new PuzzleBoard(model.cubes, savedKeys, { loose: hooks.loose ?? blocky });
    this.history = []; // Undo while building (blocky app): earlier { placed, wrong } states, newest last
    this.lastState = this.puzzleState();
    this.undoBtn = null;
    // Erase (and Undo) in the game too now: holes are reached by erasing. Coins can't be farmed by
    // erasing and placing again (main.js pays at most one coin per piece).
    hooks.allowErase = hooks.allowErase ?? true;
    this.holesSeen = this.board.holes().length;
    this.view.load(this.board, 'puzzle');
    this.title.textContent = model.secretName;
    this.extra.replaceChildren();
    this.buildPalette(this.board.colors(), false);
    // An Erase button while building (hooks.allowErase).
    if (hooks.allowErase) {
      this.root.classList.add('has-tools');
      this.toolBtns = { erase: h('button.tool-btn.tool-erase', { onClick: () => this.setPuzzleErase(this.tool !== 'erase'), 'aria-label': 'Erase' }, h('span.ico', { html: icons.erase }), h('span', 'Erase')) };
      // Ben: "add an undo button in the model as well": Undo next to Erase while building.
      this.undoBtn = h('button.tool-btn.tool-undo', { onClick: () => this.undo(), 'aria-label': 'Undo', title: 'Undo' }, h('span.ico', { html: icons.undo }), h('span', 'Undo'));
      this.tools.replaceChildren(h('div.tool-group', this.toolBtns.erase), this.shapeTool(), this.undoBtn);
      this.updateUndo();
    }
    this.select(null); // like the original, no color is picked at the start
    this.refresh();
    this.say(savedKeys.length ? 'Welcome back: carry on building' : 'Tap a color, then tap matching squares', 2600);
    coach.next('build');
    setTimeout(() => this.showCoach(), 500);
    if (this.board.isDone()) setTimeout(() => this.view.celebrate(), 300);
  }

  // The walkthrough's pointer for this screen (also brought back after a one-time tip).
  showCoach() {
    const first = [...this.slots.values()][0];
    if (coach.is('color') && first) coach.show('color', first.el, 'Pick a color');
    else if (coach.is('place')) coach.show('place', null, 'Now tap a square of the same color on the model');
    else if (coach.is('turn')) coach.show('turn', null, 'Drag to turn the model and find more squares');
  }
  // One-time tips the first time a wrong cube or a covered hole shows (coach.tip saves that it was seen).
  // Ben: "If there is an X cube or a missing space indicator. when it shows the first time, the tutorial
  // should guide on what to do."
  firstTimeTip(kind, k) {
    const erase = this.toolBtns && this.toolBtns.erase;
    const spot = () => this.view.cubeRect(k);
    const steps = kind === 'wrong'
      ? [{ at: spot, text: 'Oops! The red X means wrong color' }, { at: erase, text: 'Tap Erase, tap the X cube to take it off, then add the right color' }]
      : [{ at: spot, text: 'This dashed spot got covered up' }, { at: erase, text: 'Erase the cubes in front of it, then fill the spot' }];
    return coach.tip(kind, steps.filter((s) => s.at), () => this.showCoach());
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
    this.paintMode = false;
    this.tool = 'add';
    this.root.classList.toggle('studio', !!hooks.studio);
    this.root.classList.add('has-tools');
    this.buildPalette(colors, true);
    this.buildTools(!!hooks.studio);
    this.updateUndo();
    this.select(colors.includes('blue') ? 'blue' : colors[0]);
    if (hooks.studio) {
      this.saveState = h('span.chip.save-state');
      this.extra.replaceChildren(this.saveState);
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
    // Secret models: palette cubes work like the original buckets (tap = pick color,
    // drag out = carry a cube onto a square), so the strip fits without scrolling.
    // Free build: plain taps, and the strip scrolls sideways for the bigger color list.
    const buckets = !withEraser;
    this.strip.classList.toggle('buckets', buckets);
    for (const c of colors) {
      const cnt = h('span.pal-count');
      const el = buckets
        ? h('button.pal-slot', { onPointerdown: (e) => this.view.bucketDown(e, c), 'aria-label': COLORS[c].name }, cnt)
        : h('button.pal-slot', { onClick: () => this.pickColor(c), 'aria-label': COLORS[c].name }, cnt);
      this.palTrack.append(el);
      this.slots.set(c, { el, cnt });
      items.push({ color: c, el });
    }
    this.strip.append(this.palWrap);
    this.undoBtn = null; // free build and Studio: Undo lives in the tool bar (buildTools)
    this.scroller.set(0);
    requestAnimationFrame(() => this.scroller.refresh());
    this.view.setPalette(items, this.palWrap);
  }

  // Shape brushes you own (from the brush machine): a button that opens a little row of shapes. Picking one
  // makes every add place that whole shape; "1 cube" goes back to normal. Not in the Studio editor.
  shapeTool() {
    this.view.setShape(null);
    this.refreshShapePic = null;
    // Not in the Studio editor. Elsewhere the button always shows, as one cube until you own a shape
    // (Ben: "this shouldn't say null. it should show one cube representing the brush").
    if (this.hooks.studio) return document.createDocumentFragment();
    const owned = ownedBrushes();
    // Ben: "I want the cube/brush to match the color that it is currently on": the button and the shape
    // menu draw each shape in the color that is picked (white before one is picked).
    const inColor = (b) => {
      const c = this.selected && COLORS[this.selected] ? this.selected : 'white';
      const cells = b ? b.cells : [[0, 0, 0]];
      return thumb(new Map(cells.map((p) => [key(...p), c])), b ? b.model.id : 'one-cube');
    };
    let cur = null;
    const pic = h('img', { alt: '' });
    const btn = h('button.tool-btn.tool-shape', { onClick: () => pop.classList.toggle('show'), 'aria-label': 'Shape brush', title: 'Shape brush' }, pic);
    const opts = [];
    this.refreshShapePic = () => {
      pic.src = inColor(cur);
      for (const [img, b] of opts) img.src = inColor(b);
    };
    const pick = (b) => {
      cur = b;
      this.view.setShape(b ? b.cells : null);
      this.refreshShapePic();
      btn.classList.toggle('on', !!b);
      pop.classList.remove('show');
      if (b) this.say(`${b.name}: tap a square to place ${b.cells.length} cubes at once`, 2400);
    };
    const opt = (b) => {
      const img = h('img', { alt: '' });
      opts.push([img, b]);
      return h('button.shape-opt', { onClick: () => pick(b) }, img, h('span', b ? b.name : '1 cube'));
    };
    const pop = h('div.shape-pop', opt(null), owned.map(opt),
      owned.length ? null : h('div.shape-none', 'Get more shapes from the brush machine'));
    pick(null);
    return h('div.shape-wrap', pop, btn);
  }

  // Puzzle Erase on/off. Picking a color turns it off again.
  setPuzzleErase(on) {
    this.tool = on ? 'erase' : 'add';
    this.toolBtns.erase.classList.toggle('on', on);
    if (on) {
      this.view.setTool('erase');
      for (const s of this.slots.values()) s.el.classList.remove('sel');
      this.selected = null;
      this.say('Tap a cube to take it out', 2000);
    } else this.select(null);
  }

  // Original choose(): tapping the picked color again puts it down; a used-up color can't be picked.
  choose(c) {
    if (this.tool === 'erase') this.setPuzzleErase(false);
    if (this.selected === c) {
      this.select(null);
      this.say('');
    } else if (this.board.remaining()[c]) {
      this.select(c);
      this.say(`Tap ${COLORS[c].name} squares`);
      if (coach.is('color')) {
        coach.next('color');
        coach.show('place', null, 'Now tap a square of the same color on the model');
      }
    } else this.say(`No ${COLORS[c].name} cubes left to place`);
  }

  select(c) {
    this.selected = c;
    this.refreshShapePic?.();
    if (this.tool === 'erase') this.view.setTool('erase');
    else if (this.paintMode && c) this.view.setPaint(c);
    else this.view.setBrush(c);
    for (const [k, s] of this.slots) s.el.classList.toggle('sel', k === c && this.tool !== 'erase');
    const s = c && this.slots.get(c);
    if (s) this.scroller.reveal(s.el);
  }

  // Free build / Studio: tapping a color while erasing goes back to adding (or painting).
  pickColor(c) {
    if (this.tool === 'erase') this.setTool(this.paintMode ? 'paint' : 'add', true);
    this.select(c);
  }

  // The tool bar: Add, Paint (Studio editor only), Erase, then Undo, side by side above the colors.
  buildTools(withPaint) {
    const btn = (id, icon, label) => h(`button.tool-btn.tool-${id}`, { onClick: () => this.setTool(id === 'paint' && this.tool === 'paint' ? 'add' : id), 'aria-label': label }, h('span.ico', { html: icon }), h('span', label));
    this.toolBtns = { add: btn('add', icons.plus, 'Add') };
    // Tapping Paint again turns it off (back to Add). Ben: "i need to be able to toggle the paint off by clicking on it"
    if (withPaint) this.toolBtns.paint = btn('paint', icons.paint, 'Paint');
    this.toolBtns.erase = btn('erase', icons.erase, 'Erase');
    this.undoBtn = h('button.tool-btn.tool-undo', { onClick: () => this.undo(), 'aria-label': 'Undo', title: 'Undo' }, h('span.ico', { html: icons.undo }), h('span', 'Undo'));
    this.tools.replaceChildren(h('div.tool-group', ...Object.values(this.toolBtns)), this.shapeTool(), this.undoBtn);
    this.setTool('add', true);
  }
  setTool(tool, quiet = false) {
    this.tool = tool;
    this.paintMode = tool === 'paint';
    for (const [k, b] of Object.entries(this.toolBtns || {})) b.classList.toggle('on', k === tool);
    // Ben: "when you click paint i want the cubes to turn into waterdroplets."
    this.view.setPaletteShape(tool === 'paint' ? 'drop' : 'cube');
    this.select(this.selected);
    if (!quiet) this.say(tool === 'paint' ? 'Tap a cube to give it the picked color' : tool === 'erase' ? 'Tap a cube to remove it' : 'Tap any side to add a cube', 2200);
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
      const { done, total } = this.board.progress();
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
      const n = this.board.placed.size;
      if (coach.is('place') && n >= coach.TOTAL_PLACE) {
        coach.next('place');
        coach.show('turn', null, 'Drag to turn the model and find more squares');
      } else if (coach.is('turn') && n >= coach.TOTAL_TURN) coach.next('turn');
      this.hooks.onPlaced && this.hooks.onPlaced(e.count || 1);
      // Ben: "the holes marked will be obvious enough that you dont complete the model before having to
      // go back." Say so the moment a hole gets covered.
      const holes = this.board.holes().length;
      if (holes > (this.holesSeen || 0)) {
        this.holesSeen = holes;
        fx.buzz && fx.buzz([20, 60, 20]);
        if (this.firstTimeTip('hole', this.board.holes()[0])) return this.say('');
        this.say(holes === 1 ? 'A hole is covered. Erase down to it' : `${holes} holes are covered. Erase down to them`, 3600);
        return;
      }
      this.holesSeen = holes;
      const trapped = this.board.trappedWrong ? this.board.trappedWrong().length : 0;
      if (trapped > (this.trappedSeen || 0)) {
        this.trappedSeen = trapped;
        this.say('A wrong cube is covered. Erase down to it', 3200);
        return;
      }
      this.trappedSeen = trapped;
      if (e.wrong) {
        if (this.firstTimeTip('wrong', e.key)) return this.say('');
        this.say(`That's not the right color. Erase it and try again`, 2200);
        return;
      }
      // Original letGo(): when the picked color runs out it is put down, with a message.
      if (this.selected && !this.board.remaining()[this.selected] && !e.done) {
        this.say(`All the ${COLORS[this.selected].name} cubes are on`);
        this.select(null);
      } else this.say(''); // original clears the message after a tap placement
    }
  }
  puzzleState() {
    return { placed: new Set(this.board.placed), wrong: new Map(this.board.wrong) };
  }
  onChange() {
    if (this.mode === 'puzzle') this.holesSeen = Math.min(this.holesSeen || 0, this.board.holes().length); // erased down to one
    if (this.mode === 'puzzle' && this.undoBtn) {
      if (!this.undoing) {
        this.history.push(this.lastState);
        if (this.history.length > UNDO_STEPS) this.history.shift();
      }
      this.lastState = this.puzzleState();
      this.updateUndo();
    }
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
    if (text && ['color', 'place', 'turn'].includes(coach.current())) return; // the tutorial bubble is talking
    if (!text) {
      this.hint.classList.remove('show');
      return;
    }
    this.hint.textContent = text;
    this.hint.classList.add('show');
    clearTimeout(this.hintT);
    this.hintT = setTimeout(() => this.hint.classList.remove('show'), ms);
  }

  // Undo the last add, erase or paint (free build, Studio editor, and building a model in the blocky app).
  undo() {
    if (!this.history.length) return;
    if (this.mode === 'puzzle') {
      if (this.board.isDone()) return; // finished models stay finished
      const prev = this.history.pop();
      this.board.placed = new Set(prev.placed);
      this.board.wrong = new Map(prev.wrong);
      this.view.syncCubes();
      this.undoing = true;
      this.onChange();
      this.undoing = false;
      return;
    }
    if (this.mode !== 'free') return;
    const prev = this.history.pop();
    this.board.cubes.clear();
    for (const [k, c] of prev) this.board.cubes.set(k, c);
    this.view.syncCubes();
    this.undoing = true;
    this.onChange();
    this.undoing = false;
  }
  updateUndo() {
    if (this.undoBtn) this.undoBtn.disabled = !this.history.length || (this.mode === 'puzzle' && this.board.isDone());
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
