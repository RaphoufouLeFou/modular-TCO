/* ============================================================================
 *  FEATURE — Onglet « Items » : tuiles de base (TCO_TILES) et addons (TCO_ADDONS).
 *  - tuile : glisser sur une case (remplace l'occupant) ; double-clic ou
 *    Entrée = première case libre
 *  - addon : glisser sur une tuile, le coin visé (1 ou 3) s'affiche ;
 *    sur une case vide, une tuile vide est créée ; double-clic ou Entrée =
 *    premier coin libre des tuiles sélectionnées
 * ========================================================================== */
Tco.module({
  id: 'feature.palette',

  setup(App) {
    const { el, icon } = App.ui;
    const M = App.model;

    function quickPlace(def) {
      const cell = M.freeCell(App.store.get());
      if (!cell) { App.ui.toast('La grille est pleine.', 'warn'); return; }
      const uid = App.ops.place(def.id, cell.x, cell.y);
      if (uid) App.select(uid);
    }

    function quickAddon(a) {
      const uids = App.selectedUids();
      if (!uids.length) { App.ui.toast("Sélectionnez d'abord une tuile.", 'warn'); return; }
      const ok = App.store.commit("Poser l'addon", (d) => {
        let n = 0;
        for (const it of M.itemsByUids(d, uids)) {
          // remplace le bouton ou le feu déjà là, sinon premier coin libre
          const on = it.addons || {};
          const free = M.slotsFor(a.id).find((k) => M.sameKind(on[k], a.id)) ??
            M.slotsFor(a.id).find((k) => !on[k]);
          if (free && M.mutate.setAddon(d, [it.uid], free, a.id)) n++;
        }
        return n > 0;
      });
      if (!ok) App.ui.toast('Aucun coin libre sur la sélection.', 'warn');
    }

    function row(def, kind) {
      const li = el('li', {
        class: `palette-item${kind === 'addon' ? ' palette-addon' : ''}`, tabindex: '0',
        title: `${def.name} (id ${def.id})`, dataset: { itemId: def.id },
      },
      el('span', { class: 'thumb' }, App.ui.itemImage(def)),
      el('span', { class: 'palette-name' }, def.name),
      el('span', { class: 'palette-id' }, `#${def.id}`));

      const quick = kind === 'addon' ? () => quickAddon(def) : () => quickPlace(def);
      li.addEventListener('dblclick', quick);
      li.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); quick(); } });
      li.addEventListener('pointerdown', (e) => (kind === 'addon' ? dragAddon(e, def, li) : dragTile(e, def, li)));
      return { def, li };
    }

    function dragTile(e, def, li) {
      App.dnd.press(e, {
        image: def.image,
        size: App.workspace ? App.workspace.cellSize() : 56,
        accepts: (t) => t.dataset.drop === 'cell',
        onStart: () => li.classList.add('drag-source'),
        onEnd: () => li.classList.remove('drag-source'),
        onDrop: (t) => {
          const uid = App.ops.place(def.id, Number(t.dataset.x), Number(t.dataset.y));
          if (uid) App.select(uid);
        },
      });
    }

    function dragAddon(e, a, li) {
      const W = App.workspace;
      App.dnd.press(e, {
        image: a.image,
        size: W ? (W.cellSize() * (TCO.addonSize || 34)) / 100 : 24,
        accepts: (t) => t.dataset.drop === 'cell',
        hoverClass: null,
        onStart: () => li.classList.add('drag-source'),
        onMove: (ev, t) => {
          const hit = t && W.slotAt(t, ev.clientX, ev.clientY, a.id);
          if (hit) W.showSlot(t, hit.slot, hit.rot); else W.hideSlot();
        },
        onDrop: (t, ev) => {
          const hit = W.slotAt(t, ev.clientX, ev.clientY, a.id);
          if (!hit) return;
          const uid = App.ops.placeAddon(hit.x, hit.y, hit.slot, a.id);
          if (uid) App.select(uid);
        },
        onEnd: () => { li.classList.remove('drag-source'); W.hideSlot(); },
      });
    }

    App.tabs.add({
      id: 'items',
      label: 'Items',
      icon: 'box',
      order: 10,

      render(panel) {
        const search = el('input', {
          type: 'search', class: 'input', placeholder: 'Rechercher…', 'aria-label': 'Rechercher un item',
        });
        const tiles = TCO_TILES.filter((d) => !d.hidden).map((d) => row(d, 'tile'));
        const addons = (typeof TCO_ADDONS !== 'undefined' ? TCO_ADDONS : []).filter((d) => !d.hidden).map((d) => row(d, 'addon'));
        const tileHead = el('h3', { class: 'palette-section' }, 'Tuiles de base');
        const addonHead = el('h3', { class: 'palette-section' }, 'Addons · coins 1 et 3');
        const empty = el('p', { class: 'panel-empty', hidden: true }, 'Aucun item trouvé.');

        panel.append(
          el('div', { class: 'panel-head search-box' }, icon('search'), search),
          tileHead,
          el('ul', { class: 'palette', role: 'list' }, tiles.map((r) => r.li)),
          addonHead,
          el('ul', { class: 'palette', role: 'list' }, addons.map((r) => r.li)),
          empty,
          el('p', { class: 'panel-foot' },
            'Glissez une tuile sur la grille, puis un addon sur un coin de la tuile. Double-clic : placement rapide.'),
        );

        search.addEventListener('input', () => {
          const q = search.value.trim().toLowerCase();
          const filter = (rows) => rows.reduce((n, r) => {
            const show = !q || r.def.name.toLowerCase().includes(q) || String(r.def.id) === q;
            r.li.hidden = !show;
            return n + (show ? 1 : 0);
          }, 0);
          const nt = filter(tiles);
          const na = filter(addons);
          tileHead.hidden = nt === 0;
          addonHead.hidden = na === 0;
          empty.hidden = nt + na > 0;
        });
      },
    });
  },
});
