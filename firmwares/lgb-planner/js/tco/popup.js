// Panneau en marche dans une fenetre flottante, par-dessus le circuit en 2D
// ou en 3D. On la deplace par son titre et on l'agrandit par son coin.

Tco.popup = {
    open: false,
    wide: false,         // circuit sans les menus de cote et du bas
    x: null, y: null, w: 560,
    key: 'lgb-planner.popup',

    start()
    {
        try
        {
            Object.assign(this,
                          JSON.parse(localStorage.getItem(this.key)) || {});
        }
        catch { /* stockage indisponible */ }
        this.stage = document.getElementById('stage');
        const box = this.box = document.createElement('section');
        box.id = 'tco-pop';
        box.setAttribute('aria-label', 'Panneau TCO');
        box.innerHTML = `<header><strong>TCO</strong>
            <button aria-label="Cacher le TCO" title="Cacher (T)">×</button>
            </header><div></div><i title="Changer la taille"></i>`;
        this.stage.append(box);
        const [head, body, corner] = box.children;
        this.body = body;
        head.querySelector('button').onclick = () => this.show(false);
        this.drag(head, (dx, dy, from) =>
        {
            this.x = from.x + dx;
            this.y = from.y + dy;
        });
        this.drag(corner, (dx, dy, from) => { this.w = from.w + dx; });

        const bar = document.getElementById('viewbar');
        const button = (text, title, run) =>
        {
            const b = document.createElement('button');
            b.textContent = text;
            b.title = title;
            b.onclick = run;
            bar.append(b);
            return b;
        };
        this.tab = button('TCO', 'Montrer ou cacher le TCO (T)',
                          () => this.toggle());
        this.full = button('Agrandir', 'Cacher les menus autour (A)',
                           () => this.enlarge(!this.wide));
        App.on('drive', () => this.place());
        App.on('pages', () => this.place());
        new ResizeObserver(() => this.fit()).observe(this.stage);
        addEventListener('keydown', e =>
        {
            if (Pages.now !== 'track' || e.ctrlKey || e.metaKey || e.altKey ||
                e.target.closest?.('input, select, textarea, dialog')) return;
            const key = e.key.toLowerCase();
            if (key === 't') this.toggle();
            if (key === 'a') this.enlarge(!this.wide);
        });
        this.enlarge(this.wide);
        this.place();
    },

    visible()
    {
        return this.open && Drive.on && Pages.now === 'track';
    },

    toggle()
    {
        this.show(!this.visible());
    },

    // montrer le panneau lance aussi la marche pilotee
    show(open)
    {
        this.open = open;
        if (open && !Drive.on) Drive.start();
        this.place();
        this.keep();
    },

    enlarge(wide)
    {
        this.wide = wide;
        document.getElementById('track').classList.toggle('wide', wide);
        this.full.textContent = wide ? 'Réduire' : 'Agrandir';
        this.full.setAttribute('aria-pressed', wide);
        View.fitted = false;
        Pages.refit();
        this.keep();
    },

    keep()
    {
        const { open, wide, x, y, w } = this;
        try
        {
            localStorage.setItem(this.key,
                                 JSON.stringify({ open, wide, x, y, w }));
        }
        catch { /* stockage indisponible */ }
    },

    // le meme dessin sert dans l'onglet TCO et dans la fenetre
    place()
    {
        const on = this.visible(), { layer } = Tco.running;
        const home = Tco.workspace.gridElement.parentNode;
        this.box.hidden = !on;
        this.tab.setAttribute('aria-pressed', on);
        const parent = on ? this.body : home;
        if (layer.parentNode !== parent) parent.append(layer);
        if (on) this.fit();
    },

    // garde la fenetre entiere dans la vue
    fit()
    {
        if (this.box.hidden) return;
        const { clientWidth: sw, clientHeight: sh } = this.stage;
        if (!sw) return;
        const { cols, rows } = Tco.store.get().grid, head = 34, gap = 8;
        const most = Math.min(sw - 2 * gap,
                              (sh - head - 2 * gap) * cols / rows);
        const w = Math.max(Math.min(200, most), Math.min(this.w, most));
        const h = w * rows / cols + head;
        // premiere ouverture : en bas a gauche
        const x = Math.max(gap, Math.min(sw - w - gap, this.x ?? gap));
        const y = Math.max(gap, Math.min(sh - h - gap, this.y ?? sh));
        Object.assign(this.box.style, { width: w + 'px', height: h + 'px',
                                        left: x + 'px', top: y + 'px' });
        this.now = { x, y, w };
    },

    drag(handle, move)
    {
        handle.addEventListener('pointerdown', e =>
        {
            if (e.button || e.target.closest('button')) return;
            e.preventDefault();
            handle.setPointerCapture(e.pointerId);
            const from = { ...this.now, px: e.clientX, py: e.clientY };
            const step = m =>
            {
                move(m.clientX - from.px, m.clientY - from.py, from);
                this.fit();
            };
            const stop = () =>
            {
                handle.removeEventListener('pointermove', step);
                Object.assign(this, this.now);
                this.keep();
            };
            handle.addEventListener('pointermove', step);
            handle.addEventListener('lostpointercapture', stop,
                                    { once: true });
        });
    }
};

Tco.module({
    id: 'feature.popup',
    start(App2)
    {
        Tco.popup.start();
        App2.on('change', () => Tco.popup.fit());
    }
});
