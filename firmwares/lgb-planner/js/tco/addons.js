/* ============================================================================
 *  FEATURE — Addons des tuiles (coins 1 et 3 : bouton ou feu)
 *  - menu du bas : un sélecteur par coin pour les tuiles sélectionnées
 *  - touches 1 / 3 : addon suivant dans ce coin (aucun → … → aucun)
 *  Les addons et les coins se déclarent dans js/config.js (TCO_ADDONS, TCO.slots).
 * ========================================================================== */
Tco.module({
  id: 'feature.addons',

  setup(App) {
    const M = App.model;
    const hasSel = () => App.selectedUids().length > 0;

    // addon suivant pour un coin, d'après la tuile principale
    function cycle(slot) {
      const main = App.selectedItem();
      if (!main) return;
      const choices = [null, ...TCO_ADDONS.filter((a) => M.addonAllowed(a.id, slot)).map((a) => a.id)];
      const cur = (main.addons || {})[slot] ?? null;
      const next = choices[(choices.indexOf(cur) + 1) % choices.length];
      App.ops.setAddon(App.selectedUids(), slot, next);
    }

    for (const slot of M.slotKeys) {
      App.commands.add({
        id: `addon.cycle${slot}`, label: `Coin ${slot} : addon suivant`, keys: [slot],
        enabled: hasSel, run: () => cycle(slot),
      });
      App.commands.add({
        id: `addon.clear${slot}`, label: `Coin ${slot} : retirer l'addon`, keys: [`Shift+${slot}`],
        enabled: hasSel, run: () => App.ops.setAddon(App.selectedUids(), slot, null),
      });
      App.menuItems.add({ id: `edit.addon${slot}`, menu: 'edit', command: `addon.cycle${slot}`, group: 'addons', order: 30 + Number(slot) });
    }
  },

  /* Sélecteurs de coin dans le menu du bas */
  start(App) {
    const { el } = App.ui;
    const M = App.model;
    const host = App.bottombar && App.bottombar.extra;
    if (!host) return;

    function render() {
      const items = App.selectedItems();
      host.replaceChildren();
      if (!items.length) return;

      for (const slot of M.slotKeys) {
        const values = new Set(items.map((i) => (i.addons || {})[slot] ?? ''));
        const mixed = values.size > 1;
        const current = mixed ? '' : [...values][0];
        const select = el('select', { class: 'slot-select', 'aria-label': `Coin ${slot}`, title: `Addon du coin ${slot} (touche ${slot})` },
          mixed ? el('option', { value: '__mixed', selected: true, disabled: true }, 'Mixte') : null,
          el('option', { value: '' }, '— aucun —'),
          TCO_ADDONS.filter((a) => M.addonAllowed(a.id, slot)).map((a) =>
            el('option', { value: String(a.id), selected: !mixed && String(current) === String(a.id) }, a.name)));
        select.addEventListener('change', () => {
          const v = select.value;
          App.ops.setAddon(App.selectedUids(), slot, v === '' ? null : Number(v));
          select.blur();
        });
        host.append(el('label', { class: 'slot-field' }, el('span', { class: 'slot-num' }, slot), select));
      }
    }

    App.on('selection', render);
    App.on('change', render);
    render();
  },
});
