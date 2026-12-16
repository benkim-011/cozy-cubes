// Design Studio (for Ben): check every built-in design, edit it, approve it.
// Only approved designs reach players. Export / import moves designs between devices and to the builder,
// who bakes an export into the game (tools/bake-designs.mjs) so the edits become permanent.
import { h, toast } from './dom.js';
import { icons } from './icons.js';
import { topBar } from './common.js';
import { confirmSheet } from './overlays.js';
import { allModels, SERIES, SIZES } from '../models/catalog.js';
import { APPROVED, DRAFT, setStatus, revert, importDesigns, designOf } from '../models/designs.js';
import { checkDesign } from '../game/board.js';
import { downloadDesigns, writeDesignsFile, canWriteFolder, folderName, FILE_NAME } from '../models/designs-file.js';
import { thumb } from '../game/thumbs.js';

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
  const approved = models.filter((m) => m.approved).length;
  // Where Save puts the designs file (filled in once the remembered folder is looked up).
  const where = h('p.fine.save-where');
  const showWhere = async () => {
    if (!canWriteFolder()) return where.replaceChildren(`This browser downloads the file instead: move ${FILE_NAME} into Game Factory \\ designs.`);
    const name = await folderName();
    where.replaceChildren(...[
      name ? `Save writes ${FILE_NAME} into your "${name}" folder. ` : 'The first Save asks you to pick the Game Factory \\ designs folder (only once). ',
      name && h('button.link-btn', { onClick: () => saveFile(true) }, 'Change folder'),
    ].filter(Boolean));
  };
  const saveFile = async (choose = false) => {
    const res = await writeDesignsFile({ choose });
    if (res.how === 'folder') toast(`Saved ✓  File written to the "${res.folder}" folder`, 2600);
    else if (res.how === 'download') toast(`Saved ✓  A file was downloaded: move ${FILE_NAME} into Game Factory \\ designs`, 4500);
    else toast('No folder picked, so no file was written', 2600);
    showWhere();
  };
  showWhere();
  const tools = h('div.studio-tools',
    h('button.btn-main.small', { onClick: () => saveFile() }, h('span.ico', { html: icons.check }), 'Save file'),
    h('button.btn-soft.small', { onClick: () => exportDesigns() }, h('span.ico', { html: icons.download }), 'Export all'),
    h('button.btn-soft.small', { onClick: () => fileIn.click() }, h('span.ico', { html: icons.upload }), 'Import'),
    fileIn);

  const sections = SERIES.map((s) => h('div.studio-series',
    h('div.section-title', h('span', s.name, h('span.count', ` ${models.filter((m) => m.series === s.id && m.approved).length}/${s.models.length} approved`))),
    models.filter((m) => m.series === s.id).map((m) => designRow(ctx, m))));

  return h('div.screen.scroll-screen.studio',
    h('div.wrap',
      topBar('Design Studio', () => ctx.go('home')),
      h('div.card.studio-intro',
        h('p', h('b', `${approved} of ${models.length} designs approved. `), 'Edit a design, then approve it. Only approved designs go into capsules and onto the shelf.'),
        h('p.fine', 'To make your edits part of the game: tap Save (here or in the editor) so the designs file lands in Game Factory \\ designs, then tell Claude.'),
        tools,
        where),
      sections));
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
  return h(`div.card.design-row.${m.approved ? 'approved' : 'draft'}`,
    h('div.design-pic', h('img', { src: thumb(m.cubes, `studio:${m.id}`), alt: m.name })),
    h('div.design-info',
      h('div.design-name', m.name, h(`span.status-badge.${m.approved ? 'ok' : 'draft'}`, m.approved ? 'Approved' : 'Draft')),
      h('div.design-meta', `${m.secretName} · ${m.pieces} pieces · ${SIZES[m.size].name}`),
      !sizeOk && h('div.design-warn', `Between sizes (${SIZES[m.size].name} is ${SIZES[m.size].min}–${SIZES[m.size].max} pieces)`),
      d.edited && h('div.design-meta.edited', 'Edited on this device'),
      h('div.design-actions',
        h('button.btn-soft.small', { onClick: () => ctx.editDesign(m) }, h('span.ico', { html: icons.edit }), 'Edit'),
        m.approved
          ? h('button.btn-soft.small', { onClick: () => { setStatus(m.id, DRAFT); ctx.go('studio'); } }, 'Back to draft')
          : h('button.btn-main.small', { onClick: approve }, h('span.ico', { html: icons.check }), 'Approve'),
        d.edited && h('button.chip.small', {
          onClick: () => confirmSheet('Revert to original?', `Throw away this device's changes to ${m.name} and go back to the original design.`, 'Revert', () => {
            revert(m.id);
            ctx.go('studio');
          }),
        }, 'Revert'))));
}

// Every design with its status, as a file Ben can send to the builder.
function exportDesigns() {
  downloadDesigns(`cozy-cubes-designs-${new Date().toISOString().slice(0, 10)}.json`);
  toast('Exported: put the file in Game Factory \\ designs');
}
