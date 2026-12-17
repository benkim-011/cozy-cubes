// Design Studio (for Ben): check every built-in design, edit it, approve it.
// Only approved designs reach players. Export / import moves designs between devices and to the builder,
// who bakes an export into the game (tools/bake-designs.mjs) so the edits become permanent.
import { h, toast } from './dom.js';
import { icons } from './icons.js';
import { topBar } from './common.js';
import { confirmSheet, renameSheet } from './overlays.js';
import { allModels, SERIES, SIZES } from '../models/catalog.js';
import { sketches, newSketch, updateSketch, makeDesign, moveDesign, addGroup } from '../models/designs.js';
import { choiceSheet } from './overlays.js';
import { APPROVED, DRAFT, DISCARDED, setName, setStatus, revert, importDesigns, designOf } from '../models/designs.js';
import { checkDesign } from '../game/board.js';
import { downloadDesigns } from '../models/designs-file.js';
import { thumb } from '../game/thumbs.js';

// The Discarded folder stays open or closed while the Studio is in use.
let binOpen = false;

export function studioScreen(ctx) {
  const fileIn = h('input', { type: 'file', accept: '.json,application/json', style: { display: 'none' } });
  fileIn.addEventListener('change', async () => {
    const f = fileIn.files[0];
    if (!f) return;
    try {
      importDesigns(JSON.parse(await f.text()));
      toast('Designs loaded');
    } catch (e) {
      toast(`Could not load that file: ${e.message}`, 3000);
    }
    ctx.go('studio');
  });

  const models = allModels();
  const binned = models.filter((m) => m.status === DISCARDED);
  const live = models.filter((m) => m.status !== DISCARDED);
  const approved = models.filter((m) => m.approved).length;
  const tools = h('div.studio-tools',
    h('button.btn-soft.small', { onClick: () => exportDesigns() }, h('span.ico', { html: icons.download }), 'Export all'),
    h('button.btn-soft.small', { onClick: () => fileIn.click() }, h('span.ico', { html: icons.upload }), 'Import'),
    fileIn);

  // Ben: "i want to be able to create a new category too".
  const newGroupBtn = h('button.btn-soft.small.new-group', {
    onClick: () => renameSheet('', (name) => { addGroup(name); toast(`${name} group made. Move designs into it or make one from a sketch.`, 3000); ctx.go('studio'); }, 'New group'),
  }, h('span.ico', { html: icons.plus }), 'New group');
  const sections = SERIES.map((s) => h('div.studio-series',
    h('div.section-title', h('span', s.name, renameBtn(ctx, 'series', s.id, s.name, 'Rename group'), h('span.count', ` ${models.filter((m) => m.series === s.id && m.approved).length}/${models.filter((m) => m.series === s.id).length} approved`))),
    live.filter((m) => m.series === s.id).map((m) => designRow(ctx, m)),
    s.made && !live.some((m) => m.series === s.id) && h('div.card.sketch-empty', 'Empty group. Use Move on a design, or Make this a design on a sketch, to fill it.')));

  // Free mode: sketches with every colour and tool, no rules.
  const allSketches = sketches();
  const liveSketches = allSketches.filter((s) => !s.discarded);
  const binSketches = allSketches.filter((s) => s.discarded);
  const free = h('div.studio-series.studio-free',
    h('div.section-title', h('span', 'Free mode', h('span.count', ' try anything, saved on this device')),
      h('button.btn-main.small.new-sketch', { onClick: () => ctx.openSketch(newSketch()) }, h('span.ico', { html: icons.plus }), 'New sketch')),
    liveSketches.length
      ? liveSketches.map((s) => sketchRow(ctx, s))
      : h('div.card.sketch-empty', 'Tap New sketch to build anything you like, with every colour.'));

  // Discarded designs are kept, out of the way, in a folder that opens and closes.
  const binCount = binned.length + binSketches.length;
  const bin = binCount > 0 && h(`div.studio-bin${binOpen ? '.open' : ''}`,
    h('button.bin-head', { onClick: () => { binOpen = !binOpen; ctx.go('studio'); } },
      h('span.ico', { html: icons.folder }),
      h('span.bin-title', 'Discarded'),
      h('span.bin-count', String(binCount)),
      h('span.bin-hint', binOpen ? 'Close' : 'Open')),
    binOpen && binned.map((m) => designRow(ctx, m)),
    binOpen && binSketches.map((s) => sketchRow(ctx, s)));

  return h('div.screen.scroll-screen.studio',
    h('div.wrap',
      topBar('Design Studio', () => ctx.go('home')),
      h('div.card.studio-intro',
        h('p', h('b', `${approved} of ${models.length} designs approved. `), 'Edit a design, then approve it. Only approved designs go into capsules and onto the shelf.'),
        h('p.fine', 'Edits and approvals are saved in the game on this device. To send them to Claude for the official build: tap Export all, put the file in Game Factory \\ designs and tell Claude.'),
        tools),
      free,
      sections,
      h('div.new-group-row', newGroupBtn),
      bin));
}

function designRow(ctx, m) {
  const d = designOf(m.id);
  const sizeOk = m.pieces >= SIZES[m.size].min && m.pieces <= SIZES[m.size].max;
  const approve = () => {
    const res = checkDesign(m.cubes);
    if (!res.ok) return toast(`Can't approve yet: ${res.problems.join('; ')}`, 3600);
    setStatus(m.id, APPROVED);
    toast(`${m.name} approved`);
    ctx.go('studio');
  };
  if (m.status === DISCARDED) {
    return h('div.card.design-row.discarded',
      h('div.design-pic', h('img', { src: thumb(m.cubes, `studio:${m.id}`), alt: m.name })),
      h('div.design-info',
        h('div.design-name', m.name, renameBtn(ctx, 'models', m.id, m.name, 'Rename design'), h('span.status-badge.gone', 'Discarded')),
        h('div.design-meta', `${SERIES.find((s) => s.id === m.series)?.name || ''} · ${m.secretName} · ${m.pieces} pieces`),
        h('div.design-actions',
          h('button.btn-soft.small', { onClick: () => ctx.editDesign(m) }, h('span.ico', { html: icons.edit }), 'Open'),
          h('button.btn-main.small', { onClick: () => { setStatus(m.id, DRAFT); toast(`${m.name} is back as a draft`); ctx.go('studio'); } }, 'Restore'))));
  }
  const discard = () => {
    setStatus(m.id, DISCARDED);
    toast(`${m.name} moved to Discarded`);
    ctx.go('studio');
  };
  return h(`div.card.design-row.${m.approved ? 'approved' : 'draft'}`,
    h('div.design-pic', h('img', { src: thumb(m.cubes, `studio:${m.id}`), alt: m.name })),
    h('div.design-info',
      h('div.design-name', m.name, renameBtn(ctx, 'models', m.id, m.name, 'Rename design'), h(`span.status-badge.${m.approved ? 'ok' : 'draft'}`, m.approved ? 'Approved' : 'Draft')),
      h('div.design-meta', `${m.secretName} · ${m.pieces} pieces · ${SIZES[m.size].name}`),
      !sizeOk && h('div.design-warn', `Between sizes (${SIZES[m.size].name} is ${SIZES[m.size].min}–${SIZES[m.size].max} pieces)`),
      d.edited && h('div.design-meta.edited', 'Edited on this device'),
      h('div.design-actions',
        h('button.btn-soft.small', { onClick: () => ctx.editDesign(m) }, h('span.ico', { html: icons.edit }), 'Edit'),
        h('button.btn-soft.small', { onClick: () => ctx.testDesign(m), title: 'Build it like a player, from the first cube' }, h('span.ico', { html: icons.play }), 'Test'),
        m.approved
          ? h('button.btn-soft.small', { onClick: () => { setStatus(m.id, DRAFT); ctx.go('studio'); } }, 'Back to draft')
          : h('button.btn-main.small', { onClick: approve }, h('span.ico', { html: icons.check }), 'Approve'),
        d.edited && !m.custom && h('button.chip.small', {
          onClick: () => confirmSheet('Revert to original?', `Throw away this device's changes to ${m.name} and go back to the original design.`, 'Revert', () => {
            revert(m.id);
            ctx.go('studio');
          }),
        }, 'Revert'),
        h('button.chip.small', { onClick: () => moveTo(ctx, m), title: 'Move to another group' }, h('span.ico', { html: icons.move }), 'Move'),
        h('button.chip.small.discard-btn', { onClick: discard, title: 'Move to the Discarded folder (nothing is deleted)' }, h('span.ico', { html: icons.folder }), 'Discard'))));
}

// A free mode sketch: picture, name (rename pencil), Open, Discard / Restore.
function sketchRow(ctx, s) {
  const cubes = new Map(Object.entries(s.cubes || {}));
  const n = cubes.size || 1;
  const rename = h('button.rename-btn', {
    title: 'Rename sketch', 'aria-label': 'Rename sketch',
    onClick: () => renameSheet(s.name, (name) => { updateSketch(s.id, { name }); ctx.go('studio'); }, 'Rename sketch'),
  }, h('span.ico', { html: icons.edit }));
  const pic = cubes.size ? h('img', { src: thumb(cubes, `sketch:${s.id}`), alt: s.name }) : h('div.sketch-blank', { html: icons.cube });
  return h(`div.card.design-row.sketch${s.discarded ? '.discarded' : ''}`,
    h('div.design-pic', pic),
    h('div.design-info',
      h('div.design-name', s.name, rename, s.discarded && h('span.status-badge.gone', 'Discarded')),
      h('div.design-meta', `Sketch · ${n} ${n === 1 ? 'cube' : 'cubes'}`),
      h('div.design-actions',
        h('button.btn-soft.small', { onClick: () => ctx.openSketch(s) }, h('span.ico', { html: icons.edit }), 'Open'),
        !s.discarded && h('button.btn-main.small', { onClick: () => toDesign(ctx, s) }, h('span.ico', { html: icons.star }), 'Make this a design'),
        s.discarded
          ? h('button.btn-main.small', { onClick: () => { updateSketch(s.id, { discarded: false }); toast(`${s.name} is back`); ctx.go('studio'); } }, 'Restore')
          : h('button.chip.small.discard-btn', { onClick: () => { updateSketch(s.id, { discarded: true }); toast(`${s.name} moved to Discarded`); ctx.go('studio'); } }, h('span.ico', { html: icons.folder }), 'Discard'))));
}

// Turn a sketch into a new Draft design: it must be one connected piece that can be built tap by tap.
function toDesign(ctx, s) {
  const cubes = new Map(Object.entries(s.cubes || {}));
  const res = checkDesign(cubes);
  if (!res.ok) return toast(`Can't make it a design yet: ${res.problems.join('; ')}`, 3600);
  choiceSheet('Make this a design', `Which group should ${s.name} go in? It starts as a Draft you can edit, test and approve.`,
    [...SERIES.map((x) => ({ label: x.name, main: true, onClick: () => {
      makeDesign(s, x.id);
      toast(`${s.name} is now a ${x.name} design`);
      ctx.go('studio');
    } })), { label: 'Cancel' }]);
}

// Ben: "i want to move a design to a different category": pick the group it should go in.
function moveTo(ctx, m) {
  const others = SERIES.filter((x) => x.id !== m.series);
  choiceSheet(`Move ${m.name}`, 'Which group should it go in? It keeps its status and edits.',
    [...others.map((x) => ({ label: x.name, main: true, onClick: () => {
      moveDesign(m.id, x.id);
      toast(`${m.name} moved to ${x.name}`);
      ctx.go('studio');
    } })), { label: 'Cancel' }]);
}

// Small pencil next to a title or group name: opens a pop-up to rename it.
function renameBtn(ctx, kind, id, current, title) {
  return h('button.rename-btn', {
    title, 'aria-label': title,
    onClick: () => renameSheet(current, (name) => {
      if (name === current) return;
      setName(kind, id, name);
      toast(`Renamed to ${name}`);
      ctx.go('studio');
    }, title),
  }, h('span.ico', { html: icons.edit }));
}

// Every design with its status, as a file Ben can send to the builder.
function exportDesigns() {
  downloadDesigns(`cozy-cubes-designs-${new Date().toISOString().slice(0, 10)}.json`);
  toast('Exported: put the file in Game Factory \\ designs');
}
