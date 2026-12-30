// Bus, etat global, historique.

const App = {
    state: null,
    sel: [],             // [{ type: 'piece'|'equip'|'joint', id }]
    active: null,        // extremite active { id, port }
    tool: null,          // outil en cours
    closures: [],        // fermetures possibles mais a confirmer
    report: null,        // resultat des verifications
    show: { zones: false, labels: true, joints: true },
    tabs: [],
    menus: {},
    listeners: {},
    past: [],
    index: -1,

    on(name, fn)
    {
        (this.listeners[name] ||= []).push(fn);
    },

    emit(name, data)
    {
        for (const fn of this.listeners[name] || []) fn(data);
    },

    clone(value)
    {
        return JSON.parse(JSON.stringify(value));
    },

    esc(text)
    {
        return String(text ?? '').replace(/[&<>"']/g,
            c => '&#' + c.charCodeAt(0) + ';');
    },

    new_state()
    {
        const { width: w, height: h } = CONFIG.terrain;
        return ({
            format: 6,
            name: 'Circuit sans nom',
            next: 1,
            terrain: { outline: [[0, 0], [w, 0], [w, h], [0, h]],
                       forbidden: [] },
            settings: this.clone(CONFIG.settings),
            catalog: this.clone(CONFIG.catalog),
            pieces: [],      // { id, ref, x, y, a, locked, label }
            joints: [],      // { id, a, pa, b, pb, iso }
            equips: [],      // { id, ref, ... }
            trains: []       // { id, name, cars, speed, dir, at }
        });
    },

    // charge un etat complet et vide l'historique
    load(state)
    {
        const base = this.new_state();
        this.state = { ...base, ...state };
        this.state.settings = { ...base.settings, ...state.settings };
        for (const key of Object.keys(base.catalog))
            this.state.catalog[key] ||= base.catalog[key];
        const format = state.format || 1;
        if (format < 2) this.upgrade(base);
        if (format < 3) this.upgrade_trains();
        if (format < 4) this.upgrade_heights(base);
        if (format < 5) this.upgrade_signals();
        if (format < 6)
        {
            this.state.moved_ports = Ports.renumber();
            this.state.format = 6;
        }
        Trains.live.clear();
        this.past = [];
        this.index = -1;
        this.sel = [];
        this.active = null;
        this.tool = null;
        this.commit();
        this.emit('loaded');
    },

    // circuits enregistres avant le cablage des feux
    upgrade(base)
    {
        const s = this.state, list = s.catalog.equips;
        if (s.settings.max_angle === 1.5) s.settings.max_angle = 3.5;
        if (s.settings.auto_effort === 50) s.settings.auto_effort = 40;
        for (const def of base.catalog.equips)
        {
            const old = list.find(d => d.ref === def.ref);
            if (!old) list.push(def);
            else if (old.kind === 'motor') old.stock ??= def.stock;
            else for (const key of ['per_motor', 'sensors'])
                if (key in def) old[key] ??= def[key];
        }
        for (const def of base.catalog.decor)
            if (!s.catalog.decor.some(d => d.ref === def.ref))
                s.catalog.decor.push(def);
    },

    // circuits d'avant les trains et les detecteurs simples
    upgrade_trains()
    {
        const s = this.state, { equips, decor } = s.catalog;
        const single = equips.find(
            d => d.kind === 'detector' && (d.count || 1) === 1);
        for (const e of s.equips)
            if (e.of?.equip && single) e.ref = single.ref;
        const resize = (ref, w, h, to) =>
        {
            const def = decor.find(d => d.ref === ref);
            if (def?.w === w && def.h === h) Object.assign(def, to);
        };
        resize('station', 600, 300, { w: 300, h: 200, color: '#5c6166' });
        resize('station', 330, 420, { w: 300, h: 200 });
        resize('platform', 900, 120, { w: 300, h: 100 });
        Trains.live.clear();
        Trains.add_presets();
        s.format = 3;
    },

    // circuits d'avant la vue 3D
    upgrade_heights(base)
    {
        const { catalog } = this.state;
        for (const key of ['equips', 'decor', 'cars'])
            for (const def of catalog[key])
                def.z ??= base.catalog[key].find(d => d.ref === def.ref)?.z;
        for (const def of catalog.decor)
        {
            if (def.ref === 'semaphore') def.look = 'semaphore';
            if (def.ref === 'bridge' && def.color === '#7a3b2e')
                def.color = '#8a949c';
        }
        this.state.format = 4;
    },

    // hauteurs exactes du modele des feux
    upgrade_signals()
    {
        for (const def of this.state.catalog.equips)
            if (def.kind === 'signal')
                def.z = { 197: 204, 213: 220 }[def.z] || def.z;
        this.state.format = 5;
    },

    // a appeler apres chaque modification terminee
    commit()
    {
        Model.sync_auto();
        Ports.sync();
        Trains.sync();
        this.past.length = this.index + 1;
        this.past.push(JSON.stringify(this.state));
        if (this.past.length > 200) this.past.shift();
        this.index = this.past.length - 1;
        this.changed();
    },

    // annule une modification non validee
    rollback()
    {
        this.state = JSON.parse(this.past[this.index]);
    },

    travel(step)
    {
        const next = this.index + step;
        if (next < 0 || next >= this.past.length) return;
        const { trains } = this.state;
        this.index = next;
        this.state = JSON.parse(this.past[next]);
        // annuler ne change pas la marche des trains
        for (const t of this.state.trains)
        {
            const now = trains.find(o => o.id === t.id);
            if (now) Object.assign(t, { speed: now.speed, dir: now.dir,
                                        at: now.at });
        }
        Trains.sync();
        this.changed();
    },

    changed()
    {
        const s = this.state;
        const alive = { piece: s.pieces, equip: s.equips, joint: s.joints };
        this.sel = this.sel.filter(
            e => alive[e.type].some(o => o.id === e.id));
        if (this.active && !Model.is_free(this.active.id, this.active.port))
            this.active = null;
        this.closures = Model.find_closures();
        this.report = Checks.run();
        Hardware.sync();
        this.emit('change');
    },

    select(list)
    {
        this.sel = list;
        this.emit('select');
    },

    selected(type)
    {
        return this.sel.filter(e => e.type === type).map(e => e.id);
    },

    toast(text, level = 'info')
    {
        this.emit('toast', { text, level });
    }
};
