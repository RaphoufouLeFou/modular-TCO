// Mode Zones : couper ou raccorder la voie a chaque jonction, et donner a
// chaque zone son module d'alimentation.

Tco.zones = {
    on: false,
    pick: null,          // uid d'une tuile de la zone choisie
    layer: null,
    side: null,

    chosen()
    {
        const it = Tco.model.findItem(Tco.store.get(), this.pick);
        return Tco.board.zone_of(it);
    },

    // ouvre le mode, sur la zone de cette tuile si elle est donnee
    open(uid = null)
    {
        if (Drive.on) Drive.stop();
        this.pick = uid;
        this.toggle(true);
    },

    toggle(on)
    {
        this.on = on;
        document.getElementById('tco').classList.toggle('zoning', on);
        if (on) Tco.select(null);
        else this.pick = null;
        Tco.emit('zoning', on);
        this.draw();
    },

    choose(uid)
    {
        this.pick = uid;
        this.draw();
    },

    // point du dessin vers la jonction la plus proche, sinon la zone
    tap(x, y)
    {
        let best = null, near = 28;
        for (const [a, b] of Tco.board.joints())
        {
            const at = this.middle(a, b);
            const d = Math.hypot(at.x - x, at.y - y);
            if (d < near) [best, near] = [[a, b], d];
        }
        if (best) return Tco.ops.toggleCut(best[0].tid, best[1].tid);
        const it = Tco.model.itemAt(Tco.store.get(), Math.floor(x / 100),
                                    Math.floor(y / 100));
        this.choose(Tco.board.zone_of(it) ? it.uid : null);
    },

    middle(a, b)
    {
        const flat = b.x > a.x;
        return ({ x: a.x * 100 + (flat ? 100 : 50),
                  y: a.y * 100 + (flat ? 50 : 100), flat });
    },

    // noir ou blanc, le plus lisible sur la couleur
    ink(color)
    {
        const [r, g, b] = [1, 3, 5].map(
            i => parseInt(color.slice(i, i + 2), 16));
        return r * .3 + g * .59 + b * .11 > 150 ? '#1b1b1b' : '#ffffff';
    },

    draw()
    {
        if (!this.on) return;
        const { grid, items } = Tco.store.get(), B = Tco.board;
        const R = Tco.running, zones = B.zones(), sel = this.chosen();
        this.layer.setAttribute('viewBox',
                                `0 0 ${grid.cols * 100} ${grid.rows * 100}`);
        const tiles = items.map(it =>
        {
            const color = B.zone_of(it)?.color || '#1b1b1b';
            return `<svg x="${it.x * 100}" y="${it.y * 100}" width="100" ` +
                `height="100" viewBox="0 0 100 100"><g fill="none" ` +
                `transform="rotate(${it.rot} 50 50)">` +
                R.track(it).replaceAll('#1b1b1b', color) +
                Object.entries(it.addons || {}).map(([slot, a]) =>
                    R.addon(it, slot, a).replace('tabindex="0" role="button"',
                                                 '')).join('') +
                '</g></svg>';
        }).join('');
        const lines = Array.from({ length: grid.cols + 1 },
                                 (_, x) => `M${x * 100} 0V${grid.rows * 100}`)
            .concat(Array.from({ length: grid.rows + 1 },
                               (_, y) => `M0 ${y * 100}H${grid.cols * 100}`));
        const ring = (sel?.tiles || []).map(it => `<rect x="${it.x * 100 + 3}` +
            `" y="${it.y * 100 + 3}" width="94" height="94" rx="5" ` +
            `class="ring"/>`).join('');
        const joints = B.joints().map(([a, b]) =>
        {
            const { x, y, flat } = this.middle(a, b), cut = B.is_cut(a, b);
            const [w, h] = flat ? [10, 40] : [40, 10];
            return `<g class="joint" tabindex="0" role="button" ` +
                `data-joint="${a.tid}-${b.tid}" aria-pressed="${cut}" ` +
                `aria-label="${cut ? 'Raccorder' : 'Couper'} entre les ` +
                `tuiles ${a.tid} et ${b.tid}">` + (cut
                    ? `<rect x="${x - w / 2}" y="${y - h / 2}" width="${w}" ` +
                      `height="${h}" rx="3" class="cut"/>`
                    : `<circle cx="${x}" cy="${y}" r="9"/>`) + '</g>';
        }).join('');
        const dets = items.filter(it => it.link?.det).map(it =>
        {
            const n = it.link.det.length;
            return `<g transform="translate(${it.x * 100 + 50} ` +
                `${it.y * 100 + 24})" class="det"><rect x="-14" y="-9" ` +
                `width="28" height="18" rx="9"/><text>D${n > 1 ? n : ''}` +
                `</text></g>`;
        }).join('');
        const names = zones.map(z =>
        {
            const text = z.port === null ? '?' : String(z.port);
            const w = 24 + text.length * 13;
            return `<g transform="translate(${z.label.x * 100 + 50} ` +
                `${z.label.y * 100 + 50})" class="name"><rect x="${-w / 2}" ` +
                `y="-17" width="${w}" height="34" rx="17" ` +
                `fill="${z.color}"/><text fill="${this.ink(z.color)}">` +
                `${text}</text></g>`;
        }).join('');
        const held = document.activeElement?.dataset?.joint;
        this.layer.innerHTML = '<rect width="100%" height="100%" ' +
            `fill="#dcdee1"/>${tiles}<path d="${lines.join('')}" ` +
            `stroke="#b9bdc2"/>${ring}${dets}${names}${joints}`;
        if (held) this.layer.querySelector(`[data-joint="${held}"]`)?.focus();
        this.panel(zones, sel);
    },

    // ---- panneau de gauche ----

    panel(zones, sel)
    {
        const { el } = Tco.ui, B = Tco.board, out = [];
        const modules = Ports.boards().filter(e => Ports.kind(e) === 'module')
            .sort((a, b) => a.port - b.port);
        out.push(el('p', { class: 'muted' }, 'Clique sur une jonction ○ pour ' +
            'couper ou raccorder la voie. Clique sur une zone pour choisir ' +
            'son alimentation.'));
        if (sel)
        {
            const select = el('select', { class: 'input', id: 'zone-module',
                                          'aria-label': 'Alimentation' },
                el('option', { value: '' }, 'aucune'),
                modules.map(e => el('option', { value: e.port,
                    selected: e.port === sel.port },
                    `${Ports.name(e)}, port ${e.port}`)));
            if (sel.port !== null && !modules.some(e => e.port === sel.port))
                select.append(el('option', { value: sel.port, selected: true },
                                 `port ${sel.port} (absent)`));
            select.onchange = () => this.feed(sel, select.value);
            const wrong = B.zone_problem(sel);
            out.push(el('div', { class: 'zone-box' },
                el('strong', null, `Zone choisie : ${this.count(sel)}`),
                el('label', { class: 'field' }, el('span', {
                    class: 'field-label' }, 'Alimentation'), select),
                wrong ? el('p', { class: 'warning' }, wrong) : null,
                sel.mixed ? el('button', { onclick: () =>
                    this.feed(sel, sel.port) },
                    `Mettre le port ${sel.port} partout`) : null));
        }
        out.push(el('strong', null, `${zones.length} zones`));
        for (const z of zones)
        {
            const wrong = B.zone_problem(z);
            out.push(el('button', { class: 'zone-row', title: wrong || null,
                'aria-pressed': String(z === sel),
                onclick: () => this.choose(z.label.uid) },
                el('i', { style: { background: z.color } }),
                el('span', null, z.port === null ? 'Sans alimentation'
                                                 : `Port ${z.port}`),
                el('small', null, this.count(z)),
                wrong ? el('b', { 'aria-label': wrong }, '!') : null));
        }
        const unused = modules.filter(e => !zones.some(z => z.port === e.port));
        if (unused.length)
            out.push(el('p', { class: 'muted' }, 'Pas encore sur le panneau : ' +
                unused.map(e => `port ${e.port}`).join(', ') + '.'));
        this.side.replaceChildren(...out);
    },

    count: z => `${z.tiles.length} tuile${z.tiles.length > 1 ? 's' : ''}`,

    feed(zone, value)
    {
        Tco.ops.edit(zone.tiles.map(it => it.uid), 'Alimentation', it =>
        {
            it.link ||= {};
            if (value === '') delete it.link.pw;
            else it.link.pw = Number(value);
        });
    }
};

Tco.module({
    id: 'feature.zones',

    start(App2)
    {
        const Z = Tco.zones, bar = document.getElementById('modebar');
        Z.layer = document.createElementNS('http://www.w3.org/2000/svg',
                                           'svg');
        Z.layer.id = 'zone-layer';
        Z.layer.setAttribute('aria-label', 'Zones d\'alimentation');
        App2.workspace.gridElement.parentNode.append(Z.layer);
        Z.side = document.createElement('div');
        Z.side.id = 'zone-side';
        document.getElementById('sidebar-tco').append(Z.side);

        const [edit, run] = ['edit', 'run'].map(
            m => bar.querySelector(`[data-mode=${m}]`));
        const button = document.createElement('button');
        button.dataset.mode = 'zones';
        button.textContent = 'Zones';
        button.onclick = () => Z.open();
        run.before(button);
        edit.addEventListener('click', () => Z.toggle(false));

        const show = () =>
        {
            button.setAttribute('aria-pressed', Z.on);
            edit.setAttribute('aria-pressed', !Z.on && !Drive.on);
        };
        App2.on('zoning', show);
        App.on('drive', on =>
        {
            if (on && Z.on) Z.toggle(false);
            show();
        });
        App2.on('change', () => Z.draw());
        App.on('change', () => Z.draw());
        // rien a selectionner quand la grille est cachee
        App2.on('selection', list =>
        {
            if (list.length && (Z.on || Drive.on)) App2.select(null);
        });
        show();

        // un clic, pas la fin d'un deplacement de la vue
        let from = null;
        Z.layer.addEventListener('pointerdown', e =>
        {
            from = e.button ? null : [e.clientX, e.clientY];
        });
        Z.layer.addEventListener('click', e =>
        {
            if (!from || Math.hypot(e.clientX - from[0],
                                    e.clientY - from[1]) > 6) return;
            const at = new DOMPoint(e.clientX, e.clientY).matrixTransform(
                Z.layer.getScreenCTM().inverse());
            Z.tap(at.x, at.y);
        });
        Z.layer.addEventListener('keydown', e =>
        {
            const joint = e.target.closest('.joint');
            if (!joint || e.repeat || ![' ', 'Enter'].includes(e.key)) return;
            e.preventDefault();
            e.stopPropagation();
            App2.ops.toggleCut(...joint.dataset.joint.split('-').map(Number));
        });
    }
});
