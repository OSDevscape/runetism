// Snapboxes: invisible boxes that only show while you HOLD ALT. Drag a floating info box onto one (Alt held) and it appears there from
// then on. Drag a snapped box out (Alt held) and drop it elsewhere to set it free. The snapboxes themselves float too: hold Alt and drag
// the edge of one to move it. Each snapbox stacks its boxes vertically or horizontally, and you can add or remove snapboxes here.
// The snapping itself lives in plugins.js; this plugin is the control panel.
import { registerPlugin, listBoxes, listSnapBoxes, addSnapBox, removeSnapBox, setSnapDir, snapTo } from './plugins.js?v=11';

registerPlugin({
  id: 'snapboxes', name: 'Snapboxes', tagline: 'Hold Alt to snap floating boxes into place', order: 6, defaultEnabled: true,
  icon: (c, a) => { c.save(); c.setLineDash([3, 2]); c.strokeStyle = '#e0c060'; c.lineWidth = 1.5; c.strokeRect(3.5, 3.5, 7, 7); c.strokeRect(13.5, 3.5, 7, 7); c.strokeRect(3.5, 13.5, 7, 7); c.restore(); a.poly(c, [[14, 14], [21, 14], [21, 21], [14, 21]], '#c9913f'); },
  settings: [],
  panel: {
    render(el, api) {
      const esc = api.host.esc, snaps = listSnapBoxes(), boxes = listBoxes();
      const html = `<div class="pmute"><b>Hold Alt</b> to see the snap boxes. While holding Alt: drag a floating info box onto a snap box to pin it there, drag a snap box by its edge to move it, and drag a pinned box out to set it free.</div>
      <h4 class="sbh">Snap boxes</h4>${snaps.map((b) => `<div class="prow"><span>Box ${b.n}</span><select data-dir="${b.id}"><option value="v" ${b.dir === 'v' ? 'selected' : ''}>Stack vertically</option><option value="h" ${b.dir === 'h' ? 'selected' : ''}>Stack horizontally</option></select><button class="pbtn" data-rm="${b.id}" title="Remove this snap box">Remove</button></div>`).join('') || '<div class="pmute">No snap boxes. Add one below.</div>'}
      <div class="prow"><button class="pbtn" data-add="1">+ Add a snap box</button></div>
      <h4 class="sbh">Floating boxes</h4>${boxes.length ? boxes.map((b) => `<label class="prow"><span>${esc(b.name)}</span><select data-box="${esc(b.key)}"><option value="" ${!b.snap ? 'selected' : ''}>Free floating</option>${snaps.map((s) => `<option value="${s.id}" ${b.snap === s.id ? 'selected' : ''}>Snap box ${s.n}</option>`).join('')}</select></label>`).join('') : '<div class="pmute">No floating boxes yet. Switch one on in the Infoboxes plugin, or right-click a skill in Skills XP.</div>'}`;
      if (el._h === html) return; el._h = html; el.innerHTML = html;
      el.querySelectorAll('[data-box]').forEach((s) => (s.onchange = () => { snapTo(s.dataset.box, s.value); api.refresh(); }));
      el.querySelectorAll('[data-dir]').forEach((s) => (s.onchange = () => { setSnapDir(s.dataset.dir, s.value); api.refresh(); }));
      el.querySelectorAll('[data-rm]').forEach((b) => (b.onclick = () => { removeSnapBox(b.dataset.rm); api.refresh(); }));
      el.querySelector('[data-add]').onclick = () => { addSnapBox(); api.refresh(); };
    },
  },
});
