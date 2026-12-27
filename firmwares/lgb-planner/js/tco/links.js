// Onglet Liens : relie chaque tuile au materiel du circuit. Sans selection,
// montre ce qui manque.

Tco.module({
    id: 'feature.links',

    setup(App2)
    {
        const { el } = App2.ui, B = Tco.board;

        const picker = (text, value, options, run) =>
        {
            const select = el('select', { class: 'input', 'aria-label': text },
                el('option', { value: '' }, 'aucun'),
                options.map(([v, name]) => el('option', { value: v,
                    selected: String(v) === String(value) }, name)));
            if (value !== '' && value !== undefined && value !== null &&
                !options.some(o => String(o[0]) === String(value)))
                select.append(el('option', { value, selected: true },
                                 `${value} (absent)`));
            select.onchange = () => run(select.value);
            return el('label', { class: 'field' },
                el('span', { class: 'field-label' }, text), select);
        };
        const boards = kind => Ports.boards()
            .filter(e => Ports.kind(e) === kind)
            .sort((a, b) => a.port - b.port)
            .map(e => [e.port, `${Ports.name(e)}, port ${e.port}`]);
        const signals = () => Ports.boards()
            .filter(e => Ports.kind(e) === 'motor')
            .flatMap(m => Ports.wired(m).sort((a, b) => a.channel - b.channel)
                .map(e => [`${m.port}.${e.channel}`, `${Ports.name(e)}, port ` +
                    `${m.port}, feu ${e.channel}`]));
        const sensors = () => Ports.boards()
            .filter(e => Ports.kind(e) === 'module')
            .flatMap(m => Ports.wired(m)
                .filter(e => Number.isInteger(e.sensor))
                .sort((a, b) => a.sensor - b.sensor).map(e =>
                {
                    const pair = Model.def(e.ref).count > 1;
                    const det = [m.port, e.sensor, pair ? e.sensor + 1 : null];
                    return [JSON.stringify(det), `Port ${m.port}, capteur ` +
                        `${e.sensor}${pair ? ' et ' + (e.sensor + 1) : ''}`];
                }));

        const edit = (items, text, fn) => App2.ops.edit(
            items.map(i => i.uid), text, i => { fn(i.link ||= {}, i); });
        const number = v => v === '' ? undefined : Number(v);

        // l'alimentation se choisit pour toute la zone
        const zone = it =>
        {
            const z = B.zone_of(it), wrong = B.zone_problem(z);
            return el('div', { class: 'zone-box' },
                picker(`Alimentation de la zone (${Tco.zones.count(z)})`,
                       z.port, boards('module'), v => Tco.zones.feed(z, v)),
                wrong ? el('p', { class: 'warning' }, wrong) : null,
                el('button', { onclick: () => Tco.zones.open(it.uid) },
                   'Modifier les zones'));
        };

        // sens d'un feu : change son dessin, vert vers rouge
        const sides = ['Vers le nord', 'Vers l\'est', 'Vers le sud',
                       'Vers l\'ouest'];
        const heading = (it, slot) =>
        {
            const now = B.direction(it, slot), track = B.sides(it);
            const list = [0, 1, 2, 3].filter(
                s => s === now || !track.length || track.includes(s));
            const box = picker('Sens protégé', now, list.map(s => [s,
                sides[s] + (track.length && !track.includes(s)
                    ? ' (hors voie)' : '')]), v =>
                App2.ops.setAddon([it.uid], slot, B.facing_addon(it,
                                                                 Number(v))));
            box.querySelector('option').remove();
            return box;
        };

        // numero libre d'un bouton, pour le code C++
        const button = (it, slot, addon) =>
        {
            const input = el('input', { class: 'input', type: 'number', min: 0,
                max: 254, placeholder: 'aucun',
                value: it.link?.btn?.[slot] ?? '' });
            input.onchange = () => edit([it], 'Numéro de bouton', l =>
            {
                const v = Math.round(Number(input.value));
                l.btn = { ...l.btn };
                if (input.value === '' || !(v >= 0 && v < 255))
                    delete l.btn[slot];
                else l.btn[slot] = v;
            });
            return el('label', { class: 'field' }, el('span', {
                class: 'field-label' }, `ID du bouton ${addon === 1 ? 'noir'
                    : 'vert'}, coin ${slot}`), input);
        };

        const form = it =>
        {
            const link = it.link || {}, out = [];
            const id = el('input', { class: 'input', type: 'number', min: 0,
                                     max: 254, value: it.tid });
            id.onchange = () =>
            {
                const v = Math.round(Number(id.value));
                if (!(v >= 0 && v < 255)) return void (id.value = it.tid);
                App2.ops.renumber(it.uid, v);
            };
            out.push(el('label', { class: 'field' },
                el('span', { class: 'field-label' }, 'Numéro de tuile'), id));
            if (B.kind(it.id).missing)
                out.push(el('p', { class: 'warning' }, 'TcoLib ne connaît ' +
                    'pas encore cette tuile. Elle est envoyée avec le type 5.'));
            if (B.is_track(it)) out.push(zone(it));
            if (B.is_switch(it))
                out.push(picker('Moteur', link.sw, boards('motor'), v =>
                    edit([it], 'Moteur', l => { l.sw = number(v); })));
            for (const [slot, addon] of Object.entries(it.addons || {}))
            {
                if (!B.is_signal(addon))
                {
                    out.push(button(it, slot, addon));
                    continue;
                }
                out.push(picker(`Feu du coin ${slot}`,
                    link.sig?.[slot]?.join('.'), signals(), v =>
                        edit([it], 'Feu', l =>
                        {
                            l.sig = { ...l.sig };
                            if (v) l.sig[slot] = v.split('.').map(Number);
                            else delete l.sig[slot];
                        })), heading(it, slot));
            }
            if (B.is_track(it))
            {
                const all = sensors(), list = link.det || [];
                out.push(el('span', { class: 'field-label' }, 'Détecteurs'));
                list.forEach((d, n) => out.push(picker(`Détecteur ${n + 1}`,
                    JSON.stringify(d), all, v => edit([it], 'Détecteur', l =>
                    {
                        l.det = list.map((o, i) => i === n
                            ? v && JSON.parse(v) : o).filter(Boolean);
                    }))));
                if (list.length < 4)
                    out.push(picker('Ajouter un détecteur', '', all, v => v &&
                        edit([it], 'Détecteur', l =>
                        {
                            l.det = [...list, JSON.parse(v)];
                        })));
            }
            return out;
        };

        App2.tabs.add({ id: 'links', label: 'Liens', icon: 'swap', order: 15,
            render(panel)
            {
                panel.classList.add('links');
                const draw = () =>
                {
                    const items = App2.selectedItems();
                    if (items.length === 1)
                        return panel.replaceChildren(...form(items[0]));
                    if (items.length)
                        return panel.replaceChildren(el('p', {
                            class: 'muted' }, 'Choisis une seule tuile pour ' +
                            'ses liens. L\'alimentation se règle par zone.'),
                            el('button', { onclick: () => Tco.zones.open() },
                               'Modifier les zones'));
                    const list = B.problems();
                    panel.replaceChildren(...[el('p', { class: 'muted' },
                        'Choisis une tuile pour la relier au circuit. ' +
                        'Les couleurs montrent les zones.'),
                        ...list.map(p => el('button', { class: 'problem warn',
                            onclick: () => p.zone ? Tco.zones.open(p.uid)
                                : p.ids ? document.querySelector(
                                    '[data-tab=ids]').click()
                                : App2.select(p.uid) }, p.text)),
                        list.length ? null : el('p', null,
                            'Tout est relié.')].filter(Boolean));
                };
                App2.on('change', draw);
                App2.on('selection', draw);
                App.on('change', draw);
                draw();
            } });
    },

    // teinte des zones quand l'onglet est ouvert
    start(App2)
    {
        const grid = App2.workspace.gridElement;
        const paint = () =>
        {
            const on = !document.getElementById('tab-links')?.hidden;
            grid.classList.toggle('zoned', on);
            if (!on) return;
            const { cols } = App2.store.get().grid;
            for (const cell of grid.children)
                cell.style.removeProperty('--zone');
            for (const z of Tco.board.zones())
                for (const it of z.tiles)
                    grid.children[it.y * cols + it.x].style.setProperty(
                        '--zone', z.color);
        };
        App2.on('refresh', paint);
        document.getElementById('sidebar-tco').addEventListener('click',
            () => setTimeout(paint));
        App.on('change', paint);
    }
});
