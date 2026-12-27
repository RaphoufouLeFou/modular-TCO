// Barre du bas : actions sur la selection.

const Actionbar = {
    bar: null,

    start()
    {
        this.bar = document.getElementById('actionbar');
        App.on('change', () => this.render());
        App.on('select', () => this.render());
    },

    button(text, title, run, extra = {})
    {
        const b = document.createElement('button');
        b.textContent = text;
        b.title = title;
        b.disabled = !!extra.disabled;
        if ('on' in extra) b.setAttribute('aria-pressed', extra.on);
        b.onclick = run;
        this.bar.append(b);
    },

    field(text, value, run, type = 'number')
    {
        const label = document.createElement('label');
        const input = document.createElement('input');
        label.append(text, input);
        input.type = type;
        input.id = 'field-' + text.replace(/\W/g, '').toLowerCase();
        input.className = type === 'text' ? 'text' : '';
        input.value = value;
        input.onchange = () =>
        {
            const v = type === 'number' ? Number(input.value) : input.value;
            if (type === 'number' && !Number.isFinite(v))
                return this.render();
            if (run(v) !== false) App.commit();
            else this.render();
        };
        this.bar.append(label);
    },

    text(tag, value)
    {
        const el = document.createElement(tag);
        el.textContent = value;
        this.bar.append(el);
    },

    render()
    {
        this.bar.replaceChildren();
        const n = App.sel.length;
        if (!n) return this.summary();
        if (n > 1)
        {
            this.text('strong', `${n} éléments`);
            this.common();
            return;
        }
        const { type, id } = App.sel[0];
        if (type === 'piece') this.piece(Model.piece(id));
        if (type === 'equip') this.equip(Model.equip(id));
        if (type === 'joint') this.joint(Model.joint(id));
    },

    summary()
    {
        const s = App.state, zones = App.report.electric.zones;
        const length = zones.reduce((sum, z) => sum + z.length, 0) / 1000;
        this.text('strong', s.pieces.length
            ? `${s.pieces.length} rails, ${length.toFixed(1)} m de voie`
            : 'Clique sur un rail à gauche pour commencer');
        const errors = App.report.list.filter(c => c.level === 'error').length;
        if (errors) this.button(`${errors} erreur${errors > 1 ? 's' : ''}`,
            'Voir les vérifications', () => Palette.go('problems'));
        this.text('span', App.mode === '3d'
            ? 'Glisse pour tourner, clic droit ou deux doigts pour déplacer, ' +
              'molette pour zoomer.'
            : 'Tire une extrémité pour plier la voie. ' +
              'Maj + glisser pour sélectionner une zone.');
    },

    common()
    {
        const pieces = App.selected('piece');
        if (pieces.length)
        {
            this.button('↺ 15°', 'Tourner le groupe (Q)',
                        () => Edit.turn(-15));
            this.button('↻ 15°', 'Tourner le groupe (E)', () => Edit.turn(15));
            const locked = pieces.every(p => Model.piece(p).locked);
            this.button('Verrouiller', 'Garder ces rails en place (L)',
                        Edit.lock, { on: locked });
        }
        this.button('Dupliquer', 'Ctrl+D', Edit.duplicate);
        this.button('Supprimer', 'Suppr', Edit.remove);
    },

    piece(p)
    {
        const def = Model.def(p.ref), zone = App.report.electric.zones
            .filter(z => z.pieces.has(p.id)).map(z => z.name).join(' et ');
        this.text('strong', `${def.ref} ${def.name}`);
        const linked = App.state.joints.filter(
            j => j.a === p.id || j.b === p.id).length;
        this.button('Pivoter', 'Changer de côté (Espace)', Edit.pivot,
                    { disabled: linked > 1 });
        this.button('Détacher', 'Séparer de ses voisins (D)', Edit.detach,
                    { disabled: !linked });
        this.common();
        this.field('Nom', p.label, v => { p.label = v; }, 'text');
        this.text('span', zone);
    },

    equip(e)
    {
        const def = Model.def(e.ref), size = Model.size(e);
        this.text('strong', def.name);
        const signal = def.kind === 'signal';
        if (e.piece && (signal || Model.is_drive(e)))
            for (const text of ['Gauche', 'Droite'])
            {
                // pour un feu : gauche dans le sens de marche
                const on = (signal ? Model.is_left(e) : e.side === 'left') ===
                           (text === 'Gauche');
                this.button(text, signal ? 'Côté dans le sens de marche'
                                         : 'Côté de la voie', () =>
                {
                    if (!on) e.side = e.side === 'left' ? 'right' : 'left';
                    App.commit();
                }, { on });
            }
        if (e.piece && Model.is_drive(e))
            this.button(def.kind === 'motor' ? 'Passer en manuel'
                : 'Motoriser', 'Changer la commande', () =>
            {
                if (Model.swap_drive(e)) App.commit();
            });
        if (def.kind === 'signal')
            this.button('Inverser le sens', 'Sens de marche (Espace)', () =>
            {
                Edit.reverse(e);
                App.commit();
            });
        if (def.kind === 'manual')
            this.button(e.minus ? 'Dévié' : 'Droit',
                'Position du boîtier manuel', () =>
                {
                    e.minus = !e.minus;
                    Points.taken.delete(e.piece);
                    App.commit();
                }, { on: !!e.minus });
        this.number(e, def);
        Wires.actions(this, e, def);
        if (e.piece)
            this.field('Position (mm)', Math.round(e.s), v =>
            {
                const path = Model.shape(Model.piece(e.piece)).paths[e.path];
                e.s = Math.max(0, Math.min(path.len, v));
            });
        else
        {
            this.field('X (mm)', Math.round(e.x), v => { e.x = v; });
            this.field('Y (mm)', Math.round(e.y), v => { e.y = v; });
            this.field('Angle (°)', Math.round(Geo.deg(e.a)),
                       v => { e.a = Geo.rad(v); });
        }
        if (def.look)
        {
            this.field('L (mm)', size.w, v => v > 0 && (e.w = v) > 0);
            this.field('l (mm)', size.h, v => v > 0 && (e.h = v) > 0);
        }
        if (def.kind === 'module')
        {
            const zone = e.feed && App.report.electric.zones.find(
                z => z.modules.includes(e));
            this.button(zone ? `Alimente ${zone.name}` : 'Relier à la voie',
                'Choisir la voie alimentée', () => Edit.link(e));
        }
        this.field('N° / nom', e.label, v => { e.label = v; }, 'text');
        this.button('Dupliquer', 'Ctrl+D', Edit.duplicate,
                    { disabled: def.kind === 'motor' });
        this.button('Supprimer', 'Suppr', Edit.remove);
    },

    // numeros utilises par le TCO et le code C++
    number(e, def)
    {
        if (def.kind === 'motor' || def.kind === 'module')
            this.field('Port', e.port, v => Ports.set(e, v));
        if (def.kind === 'module')
            this.button('Inverser les fils', 'Change le sens de marche de ' +
                'la zone pour un niveau positif', () =>
                {
                    e.flip = !e.flip;
                    App.commit();
                }, { on: !!e.flip });
        const key = { signal: 'channel', detector: 'sensor' }[def.kind];
        if (!key || !Number.isInteger(e[key])) return;
        this.field(key === 'channel' ? 'Feu' : 'Capteur', e[key], v =>
        {
            const board = Model.equip(App.report.wiring.host.get(e.id));
            const list = key === 'channel' ? Ports.channels(e)
                : [...Array(Model.def(board.ref).sensors ?? 32).keys()];
            if (!list.includes(v))
            {
                App.toast(`Choix possibles : ${list.join(', ')}.`, 'warn');
                return false;
            }
            Ports.swap(e, key, v);
        });
    },

    joint(j)
    {
        const effort = Solver.effort(j);
        this.text('strong', 'Joint');
        this.text('span', `${effort.angle.toFixed(2)}° et ` +
            `${effort.gap.toFixed(2)} mm d'écart, ` +
            `${Math.round(effort.value * 100)} % de la limite`);
        const set = ref =>
        {
            if (Model.insulate(j, ref)) App.commit();
        };
        this.button('Sans isolant', 'Joint conducteur', () => set(null),
                    { on: !j.iso });
        for (const def of App.state.catalog.equips)
            if (def.kind === 'insulator')
                this.button(def.name, `Écarte de ${def.gap} mm`,
                            () => set(def.ref), { on: j.iso === def.ref });
        this.button('Séparer', 'Couper la voie ici', () =>
        {
            App.state.joints = App.state.joints.filter(o => o !== j);
            App.commit();
        });
    }
};
