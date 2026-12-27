// Onglet IDs : l'identifiant unique de chaque feu et de chaque capteur,
// vers son port et son numero sur la carte. C'est la table d'IdManager.

Tco.ids = {
    // change un identifiant ; l'element qui l'avait prend l'ancien
    set(slot, id)
    {
        const B = Tco.board, other = B.by_id(slot.kind, id);
        const key = s => `${s.port}.${s.number}`;
        return Tco.ops.set_ids('Numéro', ids =>
        {
            if (other && key(other) !== key(slot))
                ids[slot.kind][key(other)] = slot.id;
            ids[slot.kind][key(slot)] = id;
        });
    },

    // 1, 2, 3... dans l'ordre des ports
    count(kind)
    {
        const slots = Tco.board.slots(kind);
        Tco.ops.set_ids('Numéroter à la suite', ids =>
        {
            ids[kind] = {};
            slots.forEach((s, i) => ids[kind][`${s.port}.${s.number}`] = i + 1);
        });
    },

    reset(kind)
    {
        Tco.ops.set_ids('Numéros par défaut', ids => { ids[kind] = {}; });
    },

    // montre l'element sur le plan du circuit
    show(equip)
    {
        Pages.go('track');
        App.select([{ type: 'equip', id: equip.id }]);
        View.show(Model.equip_pose(equip), 0.35);
    },

    // texte d'une route : aiguilles, capteurs, feu suivant
    route(r, ids)
    {
        const sw = r.switches.filter(s => s.facing).map(
            s => this.points(s.equip) + (s.way ? ' dévié' : ' droit'));
        const end = r.to ? `feu ${ids.get(r.to.id + '.0') ?? '?'}`
            : { voie: 'fin de voie', boucle: 'aucun feu, la voie boucle',
                loin: 'aucun feu' }[r.end];
        return ({ sw: sw.join(', '), end, det: r.sensors.map(
            s => ids.get(s.equip.id + '.' + s.part) ?? '?').join(', ') });
    },

    points: drive => 'aiguillage ' + (drive?.port ?? 'manuel'),

    // capteur de fin ou d'arret, une valeur par position d'aiguillage
    sensor(r, ids)
    {
        if (!r) return 'aucun';
        if ('drive' in r) return `${this.points(r.drive)} droit : ` +
            `${this.sensor(r.plus, ids)}, dévié : ` +
            this.sensor(r.minus, ids);
        return `${ids.get(r.equip.id + '.' + r.part) ?? '?'} ` +
            `(${Math.round(r.at / 10)} cm)`;
    }
};

Tco.module({
    id: 'feature.ids',

    setup(App2)
    {
        const { el } = App2.ui, B = Tco.board, I = Tco.ids;

        const row = (slot, double) =>
        {
            const { kind, port, number, equip } = slot;
            const tiles = B.tiles_of(kind, port, number);
            const input = el('input', { class: 'input', type: 'number', min: 0,
                max: 254, value: slot.id, 'data-id': `${kind}.${port}.` +
                number, 'aria-label': `Numéro, port ${port}, ` +
                `${kind === 'signal' ? 'feu' : 'capteur'} ${number}` });
            if (double) input.classList.add('invalid');
            input.onchange = () =>
            {
                const v = Number(input.value);
                if (input.value === '' || !Number.isInteger(v) || v < 0 ||
                    v > 254)
                {
                    App2.ui.toast('Un numéro va de 0 à 254.', 'warn');
                    input.value = slot.id;
                }
                else if (v !== slot.id) I.set(slot, v);
            };
            return el('tr', null, el('td', null, input),
                el('td', null, `${port}.${number}`),
                el('td', null, tiles.length ? tiles.map(it => el('button', {
                    class: 'chip', title: 'Choisir cette tuile',
                    onclick: () => App2.select(it.uid) }, it.tid))
                    : el('span', { class: 'muted' }, 'aucune')),
                el('td', null, el('button', { class: 'chip',
                    title: 'Montrer sur le circuit',
                    onclick: () => I.show(equip) }, 'Voir')));
        };

        const table = (kind, title, note, open) =>
        {
            const slots = B.slots(kind), twice = B.doubles(kind);
            const body = slots.length ? [
                el('p', { class: 'muted' }, note),
                el('table', null, el('thead', null, el('tr', null,
                    ['ID', kind === 'signal' ? 'Port.feu' : 'Port.capteur',
                     'Tuile', 'Plan'].map(t => el('th', null, t)))),
                    el('tbody', null, slots.map(
                        s => row(s, twice.includes(s.id))))),
                el('div', { class: 'row' },
                    el('button', { onclick: () => I.count(kind) },
                       'Numéroter 1, 2, 3…'),
                    el('button', { onclick: () => I.reset(kind) },
                       'Par défaut'))]
                : [el('p', { class: 'muted' }, 'Aucun sur le circuit.')];
            return el('details', { 'data-part': kind, open },
                el('summary', null, `${title} (${slots.length})`), body);
        };

        // aiguillages et alimentations : le numero est le port
        const ports = open =>
        {
            const list = Ports.boards().sort((a, b) => a.port - b.port);
            const used = e => Ports.kind(e) === 'motor'
                ? B.tiles().filter(it => B.is_switch(it) &&
                                         it.link?.sw === e.port)
                : B.zones().filter(z => z.port === e.port).map(z => z.label);
            return el('details', { 'data-part': 'ports', open },
                el('summary', null, `Cartes (${list.length})`),
                el('p', { class: 'muted' }, 'Le numéro d\'un aiguillage ou ' +
                    'd\'une alimentation est son port.'),
                el('table', null, el('thead', null, el('tr', null,
                    ['Port', 'Carte', 'Tuile', 'Plan'].map(
                        t => el('th', null, t)))),
                    el('tbody', null, list.map(e => el('tr', null,
                        el('td', null, e.port),
                        el('td', null, Ports.kind(e) === 'motor'
                            ? (e.piece ? 'Aiguillage' : 'Feux seuls')
                            : 'Alimentation'),
                        el('td', null, used(e).map(it => el('button', {
                            class: 'chip', onclick: () =>
                                App2.select(it.uid) }, it.tid))),
                        el('td', null, el('button', { class: 'chip',
                            onclick: () => I.show(e) }, 'Voir')))))));
        };

        const routes = open =>
        {
            const list = Routes.list().filter(r => r.from.host);
            const ids = B.id_map();
            const name = r => B.slots('signal').find(
                s => s.equip === r.from)?.id ?? '?';
            const from = [...new Set(list.map(r => r.from))]
                .sort((a, b) => name({ from: a }) - name({ from: b }));
            return el('details', { 'data-part': 'routes', open },
                el('summary', null, `Itinéraires (${list.length})`),
                el('p', { class: 'muted' }, 'Lus sur le circuit : de chaque ' +
                    'feu au suivant, avec les capteurs dans l\'ordre. ' +
                    'Arrêt : le capteur avant le feu, il arrête le train. ' +
                    'Fin : le premier après, il remet le feu au rouge.'),
                from.map(e => el('div', { class: 'route' },
                    el('strong', null, `Feu ${name({ from: e })}`),
                    [['Arrêt', Routes.stop(e)], ['Fin', Routes.end(e)]].map(
                        ([text, r]) => el('p', Routes.lacks(r)
                            ? { class: 'warning' } : null,
                            `${text} : ${I.sensor(r, ids)}`)),
                    list.filter(r => r.from === e).map(r =>
                    {
                        const { sw, det, end } = I.route(r, ids);
                        return el('p', null, sw ? `${sw} : ` : '',
                            el('b', null, `→ ${end}`), el('small', null,
                                det ? `capteurs ${det}` : 'aucun capteur'));
                    }))));
        };

        App2.tabs.add({ id: 'ids', label: 'IDs', icon: 'grid', order: 16,
            render(panel)
            {
                panel.classList.add('links', 'ids');
                const opened = new Set(['signal']);
                const draw = () =>
                {
                    const held = document.activeElement?.dataset?.id;
                    const top = panel.scrollTop;
                    const open = k => opened.has(k);
                    panel.replaceChildren(
                        table('signal', 'Feux', 'Changer un numéro échange ' +
                              'avec celui qui l\'avait.', open('signal')),
                        table('detector', 'Capteurs', 'Un détecteur double ' +
                              'compte pour deux capteurs.', open('detector')),
                        ports(open('ports')), routes(open('routes')));
                    for (const d of panel.querySelectorAll('details'))
                        d.ontoggle = () => opened[d.open ? 'add' : 'delete'](
                            d.dataset.part);
                    panel.scrollTop = top;
                    if (held) panel.querySelector(
                        `[data-id="${held}"]`)?.focus();
                };
                App2.on('change', draw);
                App.on('change', draw);
                draw();
            } });
    },

    // numeros ecrits sur les tuiles quand l'onglet est ouvert
    start(App2)
    {
        const grid = App2.workspace.gridElement, B = Tco.board;
        const paint = () =>
        {
            const on = !document.getElementById('tab-ids')?.hidden;
            grid.classList.toggle('tagged', on);
            if (!on) return;
            const { grid: { cols }, items } = App2.store.get();
            for (const cell of grid.children) delete cell.dataset.tag;
            for (const it of items)
            {
                const link = it.link || {}, tags = [];
                if (B.is_switch(it) && link.sw !== undefined)
                    tags.push(`A${link.sw}`);
                for (const [slot, s] of Object.entries(link.sig || {}))
                    if (B.is_signal(it.addons?.[slot]))
                        tags.push(`F${B.id_of('signal', ...s)}`);
                for (const [port, a, b] of link.det || [])
                    tags.push('D' + [a, b].filter(Number.isInteger).map(
                        n => B.id_of('detector', port, n)).join('+'));
                const cell = grid.children[it.y * cols + it.x];
                // du cote sans feu ni bouton
                cell.dataset.free = Object.keys(it.addons || {}).length
                    ? ['down', 'left', 'up', 'right'][it.rot / 90] : 'down';
                cell.dataset.tag =
                    [it.tid, tags.join(' ')].filter(
                        t => t !== '').join(' · ');
            }
        };
        App2.on('refresh', paint);
        document.getElementById('sidebar-tco').addEventListener('click',
            () => setTimeout(paint));
        App.on('change', paint);
    }
});
