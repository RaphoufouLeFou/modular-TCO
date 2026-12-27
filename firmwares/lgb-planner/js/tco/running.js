// Mode Marche du panneau : dessine ce que le code C++ envoie, et lui envoie
// les boutons. L'edition est cachee pendant ce temps.

Tco.running = {
    states: new Map(),   // tuile : etat de Tile::get_lights_state()
    colors: ['#6b7076', '#ff3b30', '#ffffff', '#ffc400'],
    layer: null,

    // etat envoye par Emu::set_tile_lights()
    set(tile, state)
    {
        if (this.states.get(tile) === state) return;
        this.states.set(tile, state);
        this.paint(tile);
    },

    clear()
    {
        this.states.clear();
        this.layer?.querySelectorAll('.run-tile').forEach(
            g => this.paint(Number(g.dataset.tile)));
    },

    // voie noire et fenetres de lampe, memes cotes que img/tco
    track(it)
    {
        const flat = (turn, lamp) => `<g${turn ? ' transform="rotate(90 50 ' +
            '50)"' : ''}><path d="M0 50H100" stroke="#1b1b1b" ` +
            `stroke-width="16"/><path d="M22 50H78" class="lamp${lamp}" ` +
            `stroke-width="8"/></g>`;
        const slope = (mirror, lamp) => `<g${mirror ? ' transform="matrix(' +
            '-1 0 0 1 100 0)"' : ''}><path d="M-15 35L65 115" ` +
            `stroke="#1b1b1b" stroke-width="11.3"/><path d="M12.3 62.3L37.7 ` +
            `87.7" class="lamp${lamp}" stroke-width="5.7"/></g>`;
        switch (it.id)
        {
        case 2: return flat(false, 0);
        case 3: return flat(true, 0);
        case 4: return slope(false, 0);
        case 5: return slope(true, 0);
        case 6: return slope(false, 0) + slope(true, 1);
        case 7: return slope(false, 1) + flat(false, 0);
        case 8: return slope(true, 1) + flat(false, 0);
        case 9: return slope(false, 1) + flat(true, 0);
        case 10: return slope(true, 1) + flat(true, 0);
        default: return '';
        }
    },

    addon(it, slot, addon)
    {
        const x = slot === '1' ? 18 : 82, corner = Tco.board.corner(it, slot);
        if (addon <= 2)
            return `<g class="push" tabindex="0" role="button" ` +
                `aria-label="${addon === 1 ? "Aiguillage" : 'Itinéraire'} ` +
                `tuile ${it.tid}" data-corner="${corner}">` +
                `<circle cx="${x}" cy="18" r="17" fill="#0000"/>` +
                `<circle cx="${x}" cy="18" r="11" fill="#a9adb2" ` +
                `stroke="#7d8288" stroke-width="1.5"/><circle class="cap" ` +
                `cx="${x}" cy="18" r="6.5" ` +
                `fill="${addon === 1 ? '#1b1b1b' : '#1c6b2e'}"/></g>`;
        // vert vers rouge dans le sens de marche
        const angle = { 3: 180, 4: 0, 5: 90, 6: -90 }[addon];
        return `<g transform="translate(${x} 18) rotate(${angle})" ` +
            `data-signal="${corner}"><rect x="-15" y="-8" width="30" ` +
            `height="16" rx="8" fill="#1b1b1b"/><circle class="green" ` +
            `cx="-7" r="5.6"/><circle class="red" cx="7" r="5.6"/></g>`;
    },

    draw()
    {
        const { grid, items } = Tco.store.get();
        this.layer.setAttribute('viewBox',
                                `0 0 ${grid.cols * 100} ${grid.rows * 100}`);
        let lines = '';
        for (let x = 0; x <= grid.cols; x++)
            lines += `M${x * 100} 0V${grid.rows * 100}`;
        for (let y = 0; y <= grid.rows; y++)
            lines += `M0 ${y * 100}H${grid.cols * 100}`;
        this.layer.innerHTML = `<rect width="100%" height="100%" ` +
            `fill="#dcdee1"/>` + items.map(it =>
                `<svg x="${it.x * 100}" y="${it.y * 100}" width="100" ` +
                `height="100" viewBox="0 0 100 100"><g class="run-tile" ` +
                `data-tile="${it.tid}" transform="rotate(${it.rot} 50 50)" ` +
                `fill="none">${this.track(it)}` +
                Object.entries(it.addons || {}).map(([slot, a]) =>
                    this.addon(it, slot, a)).join('') + '</g></svg>')
                .join('') + `<path d="${lines}" stroke="#b9bdc2" ` +
            `stroke-width="1" pointer-events="none"/>`;
        for (const it of items) this.paint(it.tid);
    },

    paint(tile)
    {
        const g = this.layer?.querySelector(`[data-tile="${tile}"]`);
        if (!g) return;
        const state = this.states.get(tile) || 0;
        for (const i of [0, 1])
            for (const lamp of g.querySelectorAll('.lamp' + i))
            {
                const light = (state >> (2 * i)) & 3;
                lamp.setAttribute('stroke', this.colors[light]);
                lamp.classList.toggle('lit', light > 0);
            }
        for (const s of g.querySelectorAll('[data-signal]'))
        {
            const aspect = (state >> (4 + 2 * s.dataset.signal)) & 3;
            s.children[1].setAttribute('fill', aspect & 2 ? '#2fd35a'
                                                          : '#1f4a2a');
            s.children[2].setAttribute('fill', aspect & 1 ? '#ff3b30'
                                                          : '#5b2320');
        }
    },

    // appui et relache, a la souris, au doigt ou au clavier
    listen()
    {
        let held = null;
        const press = (target, on) =>
        {
            const push = target.closest('.push');
            const tile = Number(push.parentNode.dataset.tile);
            push.classList.toggle('down', on);
            Backend.button(tile, Number(push.dataset.corner), on);
        };
        const release = () =>
        {
            if (held) press(held, false);
            held = null;
        };
        this.layer.addEventListener('pointerdown', e =>
        {
            const push = e.target.closest('.push');
            if (!push || e.button) return;
            e.stopPropagation();
            release();
            held = push;
            press(push, true);
        });
        for (const name of ['pointerup', 'pointercancel', 'blur'])
            addEventListener(name, release);
        this.layer.addEventListener('keydown', e =>
        {
            const push = e.target.closest('.push');
            if (!push || e.repeat || ![' ', 'Enter'].includes(e.key)) return;
            e.preventDefault();
            e.stopPropagation();
            held = push;
            press(push, true);
        });
        this.layer.addEventListener('keyup', release);
    }
};

Tco.module({
    id: 'feature.running',

    start(App2)
    {
        const R = Tco.running, root = App2.workspace.root;
        const box = document.getElementById('tco');
        R.layer = document.createElementNS('http://www.w3.org/2000/svg',
                                           'svg');
        R.layer.id = 'run-layer';
        R.layer.setAttribute('aria-label', 'Panneau en marche');
        App2.workspace.gridElement.parentNode.append(R.layer);
        R.listen();

        const bar = document.createElement('div');
        bar.id = 'modebar';
        bar.innerHTML = `<button data-mode="edit">Édition</button>
            <button data-mode="run">Marche</button>
            <button data-mode="track">Voir le circuit</button>`;
        root.append(bar);
        const [edit, run, split] = bar.children;
        edit.onclick = () => Drive.stop();
        run.onclick = () => Drive.start();
        split.onclick = () =>
        {
            Pages.go('track');
            Tco.popup.enlarge(true);
            Tco.popup.show(true);
        };
        const show = () =>
        {
            edit.setAttribute('aria-pressed', !Drive.on);
            run.setAttribute('aria-pressed', Drive.on);
            box.classList.toggle('running', Drive.on);
            if (Drive.on)
            {
                App2.select(null);
                R.draw();
            }
        };
        App.on('drive', show);
        App2.on('change', () =>
        {
            if (Drive.on) R.draw();
        });
        show();

        // cartes et journal a la place des tuiles a poser
        const side = document.createElement('div');
        side.id = 'run-side';
        document.getElementById('sidebar-tco').append(side);
        Boards.mount(side);
    }
});
