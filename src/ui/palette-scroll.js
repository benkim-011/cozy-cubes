// Ben: "i want to drag through the color cubes."
// The colour cubes slide sideways under a finger, a mouse drag, the wheel or a trackpad, with momentum
// and a soft stop at the ends. Only a short tap picks a colour; a drag never picks one, never turns the
// model and never places a cube. Soft fades show where more cubes are hidden.
const SLOP = 6; // px of movement before a press counts as a drag
const FRICTION_MS = 325; // momentum fades with this time constant
const MAX_FLING = 3; // px per ms: the fastest a flick can send the strip
const EDGE_GIVE = 0.35; // past an end the strip follows the finger at this fraction (soft stop)

export class PaletteScroller {
  // wrap: the clipping box, track: the row of slots inside it. onScroll runs after every move.
  constructor(wrap, track, { canDrag = () => true, onDragStart = () => {}, onScroll = () => {} } = {}) {
    Object.assign(this, { wrap, track, canDrag, onDragStart, onScroll });
    this.pos = 0; // how far the track is slid left, px
    this.vel = 0;
    this.press = null;
    this.raf = 0;
    this.dragged = false;
    wrap.addEventListener('pointerdown', (e) => this.down(e));
    wrap.addEventListener('pointermove', (e) => this.move(e));
    wrap.addEventListener('pointerup', (e) => this.up(e));
    wrap.addEventListener('pointercancel', (e) => this.up(e));
    // A drag ends with a click on the slot under the finger: swallow it so it doesn't pick a colour.
    wrap.addEventListener('click', (e) => {
      if (this.dragged) {
        e.preventDefault();
        e.stopPropagation();
        this.dragged = false;
      }
    }, true);
    wrap.addEventListener('wheel', (e) => this.wheel(e), { passive: false });
    addEventListener('resize', () => this.refresh());
  }

  get max() {
    return Math.max(0, this.track.scrollWidth - this.wrap.clientWidth);
  }
  // Call after the slots change.
  refresh() {
    this.wrap.classList.toggle('fits', this.max <= 0);
    this.set(Math.min(Math.max(this.pos, 0), this.max));
  }
  set(p) {
    this.pos = p;
    this.track.style.transform = `translateX(${-p}px)`;
    this.wrap.classList.toggle('more-left', p > 2);
    this.wrap.classList.toggle('more-right', p < this.max - 2);
    this.onScroll();
  }

  down(e) {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    this.stop();
    this.dragged = false;
    this.press = { id: e.pointerId, x: e.clientX, y: e.clientY, pos: this.pos, drag: false, samples: [{ x: e.clientX, t: e.timeStamp }] };
  }
  move(e) {
    const p = this.press;
    if (!p || p.id !== e.pointerId) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    if (!p.drag) {
      if (Math.hypot(dx, dy) < SLOP) return;
      // Sideways and there is something to scroll: it's a strip drag. Otherwise leave the press alone
      // (on a secret model, dragging a cube up out of the strip still carries it onto a square).
      if (this.max <= 0 || Math.abs(dx) < Math.abs(dy) || !this.canDrag(e)) {
        this.press = null;
        return;
      }
      p.drag = true;
      this.dragged = true;
      this.wrap.setPointerCapture(e.pointerId);
      this.onDragStart(e);
    }
    let want = p.pos - dx;
    if (want < 0) want *= EDGE_GIVE;
    else if (want > this.max) want = this.max + (want - this.max) * EDGE_GIVE;
    this.set(want);
    p.samples.push({ x: e.clientX, t: e.timeStamp });
    if (p.samples.length > 6) p.samples.shift();
    e.preventDefault();
  }
  up(e) {
    const p = this.press;
    if (!p || p.id !== e.pointerId) return;
    this.press = null;
    if (!p.drag) return;
    const a = p.samples[0], b = p.samples[p.samples.length - 1];
    const dt = Math.max(1, b.t - a.t);
    const v = e.timeStamp - b.t > 80 ? 0 : -(b.x - a.x) / dt; // px per ms, in scroll direction
    this.vel = Math.max(-MAX_FLING, Math.min(MAX_FLING, v));
    this.glide();
  }
  wheel(e) {
    if (this.max <= 0) return;
    const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
    const px = e.deltaMode === 1 ? d * 32 : d;
    e.preventDefault();
    this.stop();
    this.set(Math.min(this.max, Math.max(0, this.pos + px)));
  }

  // Momentum after a flick, easing back softly if it ran past an end.
  glide() {
    let last = performance.now();
    const step = (now) => {
      const dt = Math.min(40, now - last);
      last = now;
      let p = this.pos + this.vel * dt;
      this.vel *= Math.exp(-dt / FRICTION_MS);
      const max = this.max;
      if (p < 0 || p > max) {
        const edge = p < 0 ? 0 : max;
        this.vel *= Math.exp(-dt / 40); // brake hard past the end...
        p = edge + (p - edge) * Math.exp(-dt / 90); // ...and spring back to it
        if (Math.abs(p - edge) < 0.5 && Math.abs(this.vel) < 0.05) p = edge, this.vel = 0;
      }
      this.set(p);
      if (Math.abs(this.vel) > 0.01 || p < 0 || p > max) this.raf = requestAnimationFrame(step);
      else this.raf = 0;
    };
    this.raf = requestAnimationFrame(step);
  }
  stop() {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.vel = 0;
  }

  // Slide so a slot is fully in view (e.g. a colour picked while it was hidden).
  reveal(el, smooth = true) {
    const max = this.max;
    if (max <= 0) return;
    const pad = 18;
    const left = el.offsetLeft, right = left + el.offsetWidth, w = this.wrap.clientWidth;
    let to = this.pos;
    if (left - pad < this.pos) to = left - pad;
    else if (right + pad > this.pos + w) to = right + pad - w;
    to = Math.min(max, Math.max(0, to));
    if (Math.abs(to - this.pos) < 1) return;
    this.stop();
    if (!smooth) return this.set(to);
    const from = this.pos, t0 = performance.now();
    const step = (now) => {
      const k = Math.min(1, (now - t0) / 260);
      this.set(from + (to - from) * (1 - Math.pow(1 - k, 3)));
      if (k < 1) this.raf = requestAnimationFrame(step);
    };
    this.raf = requestAnimationFrame(step);
  }
}
