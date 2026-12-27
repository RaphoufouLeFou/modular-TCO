// Ouvrir et enregistrer depuis l'onglet TCO : le projet entier (circuit et
// panneau), ou le panneau seul au format de l'ancien editeur de grille.

Tco.module({
    id: 'feature.project',

    setup(App2)
    {
        const add = (id, label, icon, keys, order, run, bar) =>
        {
            App2.commands.add({ id, label, icon, keys, run,
                                allowInInputs: true });
            App2.menuItems.add({ id, menu: 'file', command: id, group: 'io',
                                 order });
            if (bar) App2.toolbar.add({ id, command: id, order: bar,
                                        showLabel: true });
        };
        add('file.new', 'Vider le panneau', 'file', [], 20, async () =>
        {
            const s = App2.store.get();
            if (s.items.length && !await App2.ui.confirm('Vider le panneau',
                'Le circuit est gardé. Ctrl+Z permet d\'annuler.',
                { okLabel: 'Vider', danger: true })) return;
            App2.select(null);
            App2.ops.replace({ grid: { ...s.grid }, items: [] }, 'Vider');
        });
        add('file.load', 'Ouvrir', 'open', ['Mod+O'], 21,
            () => Files.open(), 11);
        add('file.save', 'Enregistrer', 'save', ['Mod+S'], 22,
            () => Files.save(), 10);
        add('file.panel', 'Exporter le panneau seul', 'grid', [], 23, () =>
            Files.write(TCO.saveFileName, JSON.stringify(
                App2.model.serialize(App2.store.get()), null, 2)));
    }
});
