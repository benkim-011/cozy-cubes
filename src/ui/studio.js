// Design Studio (for Ben): check every built-in design, edit it, approve it.
// Only approved designs reach players. Export / import moves designs between devices and to the builder,
// who bakes an export into the game (tools/bake-designs.mjs) so the edits become permanent.
import { h, toast } from './dom.js';
import { icons } from './icons.js';
import { topBar } from './common.js';
import { confirmSheet, renameSheet } from './overlays.js';
import { allModels, allSeries, SERIES, SIZES } from '../models/catalog.js';
import { sketches, newSketch, updateSketch, makeDesign, moveDesign, addGroup, deleteGroup, restoreGroup, groupDeleted } from '../models/designs.js';
import { choiceSheet } from './overlays.js';
import { APPROVED, DRAFT, DISCARDED, setName, setStatus, revert, importDesigns, designOf, savesToProject, oldLocalEdits, moveOldEdits, ignoreOldEdits } from '../models/designs.js';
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
  const sections = SERIES.map((s) => h('div.studio-series', { 'data-key': `group:${s.id}` },
    h('div.section-title', h('span', s.name, renameBtn(ctx, 'series', s.id, s.name, 'Rename group'), SERIES.length > 1 && deleteGroupBtn(ctx, s, models), h('span.count', ` ${models.filter((m) => m.series === s.id && m.approved).length}/${models.filter((m) => m.series === s.id).length} approved`))),
    live.filter((m) => m.series === s.id).map((m) => designRow(ctx, m)),
    s.made && !live.some((m) => m.series === s.id) && h('div.card.sketch-empty', 'Empty group. Use Move on a design, or Make this a design on a sketch, to fill it.')));

  // Free mode: sketches with every colour and tool, no rules.
  const allSketches = sketches();
  const liveSketches = allSketches.filter((s) => !s.discarded);
  const binSketches = allSketches.filter((s) => s.discarded);
  const free = h('div.studio-series.studio-free', { 'data-key': 'free' },
    h('div.section-title', h('span', 'Free mode', h('span.count', ' try anything, saved on this device')),
      h('button.btn-main.small.new-sketch', { onClick: () => ctx.openSketch(newSketch()) }, h('span.ico', { html: icons.plus }), 'New sketch')),
    liveSketches.length
      ? liveSketches.map((s) => sketchRow(ctx, s))
      : h('div.card.sketch-empty', 'Tap New sketch to build anything you like, with every colour.'));

  // Discarded designs are kept, out of the way, in a folder that opens and closes.
  const goneGroups = allSeries().filter((g) => groupDeleted(g.id));
  const binCount = binned.length + binSketches.length + goneGroups.length;
  const bin = binCount > 0 && h(`div.studio-bin${binOpen ? '.open' : ''}`, { 'data-key': 'bin' },
    h('button.bin-head', { onClick: () => { binOpen = !binOpen; ctx.go('studio'); } },
      h('span.ico', { html: icons.folder }),
      h('span.bin-title', 'Discarded'),
      h('span.bin-count', String(binCount)),
      h('span.bin-hint', binOpen ? 'Close' : 'Open')),
    binOpen && goneGroups.map((g) => goneGroupRow(ctx, g, models)),
    binOpen && binned.map((m) => designRow(ctx, m)),
    binOpen && binSketches.map((s) => sketchRow(ctx, s)));

  const screen = h('div.screen.scroll-screen.studio',
    h('div.wrap',
      topBar('Design Studio', () => ctx.go('home')),
      h('div.card.studio-intro',
        h('p', h('b', `${approved} of ${models.length} designs approved. `), 'Edit a design, then approve it. Only approved designs go into capsules and onto the shelf.'),
        savesToProject
          ? h('p.fine.studio-where', 'Every change saves straight into the project on this computer, so every address here shows the same. Ask Claude to push to put it on the phone link.')
          : h('p.fine.studio-where.local', 'Viewing the project version. Changes made here stay in this browser only. To change the game for everyone, use the Studio on the computer (localhost), or tap Export all and send the file to Claude.'),
        tools),
      oldEditsCard(ctx),
      free,
      sections,
      h('div.new-group-row', newGroupBtn),
      bin));
  screen.addEventListener('click', (e) => notePlace(screen, e.target), true);
  keepPlace(screen);
  return screen;
}

// Ben: "if click approve it scrolls to the top of the page everytime. this is frustrating". Every Studio
// action rebuilds the list, so remember the card that was tapped and where it sat on screen, and put
// it back in the same spot after the rebuild (else its group, else the same scroll position). The same
// brings Ben back to the design after Edit or Test.
let place = null;
function notePlace(screen, target) {
  const keys = [];
  for (let el = target.closest && target.closest('[data-key]'); el && screen.contains(el); el = el.parentElement && el.parentElement.closest('[data-key]')) {
    keys.push({ key: el.dataset.key, top: el.getBoundingClientRect().top });
  }
  place = { scroll: screen.scrollTop, keys };
}
function keepPlace(screen) {
  const p = place;
  if (!p) return;
  const put = () => {
    if (!screen.isConnected) return;
    for (const { key, top } of p.keys) {
      const el = screen.querySelector(`[data-key="${CSS.escape(key)}"]`);
      if (el) return void (screen.scrollTop += el.getBoundingClientRect().top - top);
    }
    screen.scrollTop = p.scroll;
  };
  // The screen is attached right after this returns; place it before the first paint.
  queueMicrotask(put);
  requestAnimationFrame(put);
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
    return h('div.card.design-row.discarded', { 'data-key': `design:${m.id}` },
      h('div.design-pic', h('img', { src: thumb(m.cubes, `studio:${m.id}`), alt: m.name })),
      h('div.design-info',
        h('div.design-name', m.name, renameBtn(ctx, 'models', m.id, m.name, 'Rename design'), h('span.status-badge.gone', 'Discarded')),
        h('div.design-meta', `${m.seriesName}${m.groupGone ? ' (deleted group)' : ''} · ${m.secretName} · ${m.pieces} pieces`),
        h('div.design-actions',
          h('button.btn-soft.small', { onClick: () => ctx.editDesign(m) }, h('span.ico', { html: icons.edit }), 'Open'),
          h('button.btn-main.small', { onClick: () => restoreDesign(ctx, m) }, 'Restore'))));
  }
  const discard = () => {
    setStatus(m.id, DISCARDED);
    toast(`${m.name} moved to Discarded`);
    ctx.go('studio');
  };
  return h(`div.card.design-row.${m.approved ? 'approved' : 'draft'}`, { 'data-key': `design:${m.id}` },
    h('div.design-pic', h('img', { src: thumb(m.cubes, `studio:${m.id}`), alt: m.name })),
    h('div.design-info',
      h('div.design-name', m.name, renameBtn(ctx, 'models', m.id, m.name, 'Rename design'), h(`span.status-badge.${m.approved ? 'ok' : 'draft'}`, m.approved ? 'Approved' : 'Draft')),
      h('div.design-meta', `${m.secretName} · ${m.pieces} pieces · ${SIZES[m.size].name}`),
      !sizeOk && h('div.design-warn', `Between sizes (${SIZES[m.size].name} is ${SIZES[m.size].min}–${SIZES[m.size].max} pieces)`),
      d.edited && h('div.design-meta.edited', savesToProject ? 'Changed, not committed yet' : 'Changed in this browser only'),
      h('div.design-actions',
        h('button.btn-soft.small', { onClick: () => ctx.editDesign(m) }, h('span.ico', { html: icons.edit }), 'Edit'),
        h('button.btn-soft.small', { onClick: () => ctx.testDesign(m), title: 'Build it like a player, from the first cube' }, h('span.ico', { html: icons.play }), 'Test'),
        m.approved
          ? h('button.btn-soft.small', { onClick: () => { setStatus(m.id, DRAFT); ctx.go('studio'); } }, 'Back to draft')
          : h('button.btn-main.small', { onClick: approve }, h('span.ico', { html: icons.check }), 'Approve'),
        d.edited && !m.custom && h('button.chip.small', {
          onClick: () => confirmSheet('Revert?', savesToProject ? `Throw away the changes to ${m.name} since the last commit.` : `Throw away this browser's changes to ${m.name} and go back to the project version.`, 'Revert', () => {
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
  return h(`div.card.design-row.sketch${s.discarded ? '.discarded' : ''}`, { 'data-key': `sketch:${s.id}` },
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

// Edits this browser saved before the Studio saved into the project: offered once (dev server only).
function oldEditsCard(ctx) {
  const n = oldLocalEdits();
  if (!n) return null;
  const parts = [['designs', 'design'], ['renames', 'rename'], ['moves', 'move'], ['groups', 'new group'], ['sketches', 'sketch'], ['deleted', 'deleted group']]
    .filter(([k]) => n[k]).map(([k, w]) => `${n[k]} ${w}${n[k] === 1 ? '' : k === 'sketches' ? 'es' : 's'}`);
  return h('div.card.studio-intro.old-edits',
    h('p', h('b', 'This browser has older Studio changes: '), `${parts.join(', ')}. They were saved only here, before changes saved into the project.`),
    h('p.fine', 'Move them in only if they are newer than what you see in the project. Either way a copy stays in this browser.'),
    h('div.studio-tools',
      h('button.btn-main.small', { onClick: () => { moveOldEdits(); toast('Moved into the project'); ctx.go('studio'); } }, 'Move them into the project'),
      h('button.btn-soft.small', { onClick: () => { ignoreOldEdits(); toast('Set aside'); ctx.go('studio'); } }, 'Not needed')));
}

// Ben: "i want to be able to delete categories". Nothing is lost: the group goes to the Discarded folder
// (Restore brings it back) and its designs are either moved to another group or discarded with it.
function deleteGroupBtn(ctx, s, models) {
  return h('button.rename-btn.delete-group-btn', { title: 'Delete group', 'aria-label': 'Delete group', onClick: () => deleteCategory(ctx, s, models) },
    h('span.ico', { html: icons.trash }));
}
function deleteCategory(ctx, s, models) {
  const mine = models.filter((m) => m.series === s.id);
  const done = (text, discard = []) => { deleteGroup(s.id, discard); toast(text, 3200); ctx.go('studio'); };
  if (!mine.length) {
    return confirmSheet('Delete this category?', `${s.name} is empty. It goes to the Discarded folder, where Restore brings it back.`, 'Delete',
      () => done(`${s.name} deleted. It's in the Discarded folder.`));
  }
  const n = mine.length === 1 ? '1 design' : `${mine.length} designs`;
  const others = SERIES.filter((x) => x.id !== s.id);
  choiceSheet('Delete this category?', `${s.name} has ${n}. Move them to another group, or discard them with it? Either way nothing is lost: the category waits in the Discarded folder, and Restore brings it back with its designs.`, [
    { label: 'Cancel' },
    { label: 'Discard them with it', onClick: () => {
      done(`${s.name} and its ${n} are in the Discarded folder`, mine.filter((m) => m.status !== DISCARDED).map((m) => m.id));
    } },
    { label: 'Move them', main: true, onClick: () => choiceSheet(`Move ${n} from ${s.name}`, `Which group should they go in? Then ${s.name} is deleted.`,
      [...others.map((x) => ({ label: x.name, main: true, onClick: () => {
        for (const m of mine) moveDesign(m.id, x.id);
        done(`${n} moved to ${x.name}; ${s.name} deleted`);
      } })), { label: 'Cancel' }]) },
  ]);
}
// A deleted group in the Discarded folder: Restore brings it back, with the designs discarded along with it.
function goneGroupRow(ctx, g, models) {
  const n = models.filter((m) => m.series === g.id).length;
  return h('div.card.design-row.discarded.gone-group', { 'data-key': `group:${g.id}` },
    h('div.design-pic', h('div.sketch-blank', { html: icons.folder })),
    h('div.design-info',
      h('div.design-name', g.name, h('span.status-badge.gone', 'Deleted group')),
      h('div.design-meta', n ? `${n} discarded ${n === 1 ? 'design' : 'designs'} inside` : 'Empty'),
      h('div.design-actions',
        h('button.btn-main.small', { onClick: () => { restoreGroup(g.id); toast(`${g.name} is back`); ctx.go('studio'); } }, 'Restore'))));
}
// Restore a discarded design. If its group was deleted, pick a group for it (or bring that group back).
function restoreDesign(ctx, m) {
  const back = () => { setStatus(m.id, DRAFT); toast(`${m.name} is back as a draft`); ctx.go('studio'); };
  if (!m.groupGone) return back();
  choiceSheet(`Restore ${m.name}`, `Its group, ${m.seriesName}, was deleted. Which group should it go in?`, [
    ...SERIES.map((x) => ({ label: x.name, main: true, onClick: () => { moveDesign(m.id, x.id); back(); } })),
    { label: `Bring back ${m.seriesName}`, onClick: () => { restoreGroup(m.series); back(); } },
    { label: 'Cancel' },
  ]);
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
