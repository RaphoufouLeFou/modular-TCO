// Personnalisation : dimensions, stock, couleurs, nouvelles pieces, reglages.

const Catalog = {
    // colonnes : [cle, titre, type, options]
    sheets: {
        rails: { title: 'Rails', cols: [
            ['ref', 'Réf.', 'text'], ['name', 'Nom', 'text'],
            ['shape', 'Forme', 'select', { straight: 'Droite',
                curve: 'Courbe', turnout: 'Aiguillage',
                crossing: 'Croisement' }],
            ['length', 'Longueur', 'number'],
            ['length2', '2e voie', 'number'],
            ['radius', 'Rayon', 'number'], ['angle', 'Angle °', 'number'],
            ['hand', 'Déviation', 'select', { right: 'Droite',
                                              left: 'Gauche' }],
            ['linked', 'Voies reliées', 'checkbox'],
            ['stock', 'Stock', 'number']],
            blank: { ref: 'rail', name: 'Nouveau rail', shape: 'straight',
                     length: 300, length2: 300, radius: 600, angle: 30,
                     hand: 'right', linked: false, stock: null } },
        equips: { title: 'Équipements', cols: [
            ['name', 'Nom', 'text'],
            ['kind', 'Type', 'select', { insulator: 'Isolant',
                motor: 'Moteur', manual: 'Boîtier manuel', signal: 'Feu',
                detector: 'Détecteur', module: 'Module' }],
            ['w', 'Longueur', 'number'], ['h', 'Largeur', 'number'],
            ['z', 'Hauteur', 'number'],
            ['gap', 'Écart entre rails', 'number'],
            ['count', 'Capteurs', 'number'],
            ['spacing', 'Espacement', 'number'],
            ['per_motor', 'Par moteur', 'number'],
            ['sensors', 'Capteurs lus', 'number'],
            ['color', 'Couleur', 'color'], ['stock', 'Stock', 'number']],
            blank: { ref: 'equip', name: 'Nouvel équipement', kind: 'signal',
                     w: 40, h: 40, z: 50, gap: 2, count: 1, spacing: 60,
                     per_motor: 2, sensors: 6, color: '#c92a2a', stock: null } },
        decor: { title: 'Décor', cols: [
            ['name', 'Nom', 'text'],
            ['look', 'Aspect', 'select', { road: 'Passage à niveau',
                bridge: 'Pont', roof: 'Bâtiment', platform: 'Quai',
                tree: 'Arbre', lamp: 'Lampadaire', semaphore: 'Sémaphore',
                water: 'Eau', box: 'Bloc' }],
            ['w', 'Longueur', 'number'], ['h', 'Largeur', 'number'],
            ['z', 'Hauteur', 'number'],
            ['on_track', 'Sur la voie', 'checkbox'],
            ['color', 'Couleur', 'color'], ['stock', 'Stock', 'number']],
            blank: { ref: 'decor', name: 'Nouveau décor', look: 'box',
                     w: 300, h: 300, z: 150, on_track: false, color: '#9a9fa6',
                     stock: null } },
        cars: { title: 'Trains', cols: [
            ['name', 'Nom', 'text'],
            ['look', 'Aspect', 'select', { diesel: 'Loco diesel',
                sncf: 'Loco SNCF', coach: 'Voiture', flat: 'Wagon plat',
                gondola: 'Tombereau', tank: 'Citerne' }],
            ['w', 'Longueur', 'number'], ['h', 'Largeur', 'number'],
            ['z', 'Hauteur', 'number'],
            ['base', 'Entraxe des essieux', 'number'],
            ['color', 'Couleur', 'color'], ['stock', 'Stock', 'number']],
            blank: { ref: 'car', name: 'Nouveau wagon', look: 'flat',
                     w: 250, h: 100, z: 110, base: 130, color: '#8b9096',
                     stock: null } }
    },

    settings: [
        ['max_angle', 'Angle maximal par joint (°)'],
        ['max_gap', 'Jeu maximal par joint (mm)'],
        ['auto_effort', 'Fermer sans demander sous (% de la limite)'],
        ['close_dist', 'Chercher une fermeture sous (mm)'],
        ['close_angle', "Écart d'angle maximal pour fermer (°)"],
        ['snap_dist', 'Accrocher un rail sous (mm)'],
        ['track_width', 'Largeur des traverses (mm)'],
        ['gauge', 'Écartement des rails (mm)'],
        ['border', 'Marge au bord du terrain (mm)'],
        ['train_length', 'Longueur de train sans train posé (mm)'],
        ['max_speed', "Vitesse maximale d'un train (mm/s)"],
        ['signal_gap', 'Du bord de la voie à l\'axe d\'un feu (mm)'],
        ['flash_period', 'Période de clignotement des feux (ms)'],
        ['tie_height', 'Hauteur des traverses en 3D (mm)'],
        ['rail_height', 'Hauteur du rail en 3D (mm)'],
        ['block_height', 'Hauteur des meubles en 3D (mm)'],
        ['ground_color', 'Couleur du sol en 3D'],
        ['signal_detect', 'Détecteur avant un feu (mm)'],
        ['auto_detectors', 'Poser les détecteurs automatiquement']
    ],

    open()
    {
        const data = App.clone({ catalog: App.state.catalog,
                                 settings: App.state.settings });
        // retrouve les pieces posees si la reference change
        for (const key in this.sheets)
            for (const def of data.catalog[key]) def.old = def.ref;
        let page = 'rails';
        const box = Dialog.open({ title: 'Personnaliser', wide: true, body: '',
            actions: [
                { text: "Valeurs d'origine", run: () =>
                {
                    const base = App.new_state();
                    data.settings = base.settings;
                    draw();
                    return false;
                } },
                { text: 'Annuler' },
                { text: 'Appliquer', main: true,
                  run: () => this.apply(data) }] });
        const body = box.querySelector('.body');
        // le bouton d'origine ne concerne que les reglages
        const reset = box.querySelector('.foot button');
        const draw = () =>
        {
            reset.hidden = page !== 'settings';
            body.innerHTML = `<div class="tabs">` +
                [...Object.entries(this.sheets).map(([k, s]) => [k, s.title]),
                 ['settings', 'Réglages']].map(([k, t]) =>
                `<button type="button" data-page="${k}" ` +
                `aria-pressed="${k === page}">${t}</button>`).join('') +
                '</div>';
            body.querySelectorAll('[data-page]').forEach(b =>
            {
                b.onclick = () => { page = b.dataset.page; draw(); };
            });
            if (page === 'settings') this.draw_settings(body, data.settings);
            else this.draw_sheet(body, this.sheets[page], data.catalog[page],
                                 draw);
        };
        draw();
    },

    draw_settings(body, settings)
    {
        const grid = document.createElement('div');
        grid.className = 'stock';
        for (const [key, text] of this.settings)
        {
            const label = document.createElement('label');
            label.innerHTML = `<span>${text}</span><input type="number"
                step="any" min="0" id="set-${key}">`;
            const input = label.querySelector('input');
            const flag = typeof settings[key] === 'boolean';
            if (flag)
            {
                input.type = 'checkbox';
                input.checked = settings[key];
            }
            else
            {
                if (typeof settings[key] === 'string') input.type = 'color';
                input.value = settings[key];
            }
            input.oninput = () =>
            {
                const v = Number(input.value);
                if (flag) settings[key] = input.checked;
                else if (input.type === 'color') settings[key] = input.value;
                else if (input.value !== '' && v >= 0) settings[key] = v;
            };
            grid.append(label);
        }
        body.append(grid);
    },

    // une colonne ne concerne pas toutes les formes
    uses(def, key)
    {
        const shapes = { length: ['straight', 'turnout', 'crossing'],
            length2: ['crossing'], radius: ['curve', 'turnout'],
            angle: ['curve', 'turnout', 'crossing'], hand: ['turnout'],
            linked: ['crossing'] };
        const kinds = { gap: ['insulator'], count: ['detector'],
                        spacing: ['detector'], z: ['motor', 'manual',
                            'signal', 'detector', 'module'], per_motor: ['signal'],
                        sensors: ['module'] };
        if (def.shape && shapes[key]) return shapes[key].includes(def.shape);
        if (def.kind && kinds[key]) return kinds[key].includes(def.kind);
        return true;
    },

    draw_sheet(body, sheet, list, redraw)
    {
        const wrap = document.createElement('div');
        wrap.className = 'scroll';
        const table = document.createElement('table');
        table.innerHTML = '<thead><tr>' + sheet.cols.map(
            c => `<th>${c[1]}</th>`).join('') + '<th></th></tr></thead>';
        const rows = table.createTBody();
        list.forEach((def, i) =>
        {
            const tr = rows.insertRow();
            for (const [key, title, type, options] of sheet.cols)
            {
                const td = tr.insertCell();
                if (!this.uses(def, key)) continue;
                const input = document.createElement(
                    type === 'select' ? 'select' : 'input');
                if (options)
                    for (const [v, t] of Object.entries(options))
                        input.add(new Option(t, v));
                else input.type = type;
                if (type === 'number')
                {
                    input.step = 'any';
                    input.min = 0;
                    if (key === 'stock') input.placeholder = '∞';
                }
                input.id = `cat-${i}-${key}`;
                input.setAttribute('aria-label', `${title} ${def.name}`);
                if (type === 'checkbox') input.checked = !!def[key];
                else input.value = def[key] ?? '';
                input.onchange = () =>
                {
                    def[key] = type === 'checkbox' ? input.checked
                        : type !== 'number' ? input.value
                        : input.value === '' ? null : Number(input.value);
                    if (key === 'shape' || key === 'kind')
                    {
                        // complete les dimensions manquantes
                        for (const k in sheet.blank) def[k] ??= sheet.blank[k];
                        redraw();
                    }
                };
                td.append(input);
            }
            const drop = document.createElement('button');
            drop.type = 'button';
            drop.textContent = 'Retirer';
            drop.disabled = def.old && Model.used(def.old) > 0;
            drop.title = drop.disabled ? 'Utilisé dans le circuit' : '';
            drop.onclick = () => { list.splice(i, 1); redraw(); };
            tr.insertCell().append(drop);
        });
        wrap.append(table);
        const add = document.createElement('button');
        add.type = 'button';
        add.textContent = 'Ajouter une ligne';
        add.onclick = () =>
        {
            let n = 1;
            const taken = r => Object.keys(this.sheets).some(k =>
                App.state.catalog[k].some(d => d.ref === r)) ||
                list.some(d => d.ref === r);
            while (taken(sheet.blank.ref + '-' + n)) n++;
            list.push({ ...sheet.blank, ref: sheet.blank.ref + '-' + n });
            redraw();
        };
        body.append(wrap, add);
    },

    apply({ catalog, settings })
    {
        const refs = new Set(), rename = new Map();
        for (const key in this.sheets)
            for (const def of catalog[key])
            {
                def.ref = String(def.ref).trim();
                const need = key === 'rails'
                    ? ['length', 'length2', 'radius', 'angle']
                    : key === 'cars' ? ['w', 'h', 'base'] : ['w', 'h'];
                const wrong = !def.ref || refs.has(def.ref) || need.some(k =>
                    this.uses(def, k) && !(def[k] > 0)) ||
                    (this.uses(def, 'angle') && def.angle > 180);
                if (wrong)
                {
                    App.toast(`Ligne incomplète ou en double : ${def.name}.`,
                              'error');
                    return false;
                }
                refs.add(def.ref);
                if (def.old) rename.set(def.old, def.ref);
                delete def.old;
            }
        const s = App.state;
        for (const o of [...s.pieces, ...s.equips])
            o.ref = rename.get(o.ref) || o.ref;
        for (const t of s.trains)
            t.cars = t.cars.map(ref => rename.get(ref) || ref);
        for (const j of s.joints) j.iso &&= rename.get(j.iso) || j.iso;
        s.catalog = catalog;
        s.settings = settings;
        this.refit();
        App.commit();
        return true;
    },

    // recolle les voies si une dimension a change
    refit()
    {
        const s = App.state, seen = new Set(), map = Model.piece_map();
        const ok = (id, port) => port < Model.shape(map.get(id)).ports.length;
        s.joints = s.joints.filter(j => ok(j.a, j.pa) && ok(j.b, j.pb));
        for (const e of s.equips)
        {
            if (!e.piece) continue;
            const paths = Model.shape(map.get(e.piece)).paths;
            e.path = Math.min(e.path, paths.length - 1);
            e.s = Math.min(e.s, paths[e.path].len);
        }
        for (const e of s.equips)
        {
            if (!e.feed) continue;
            const paths = Model.shape(map.get(e.feed.piece)).paths;
            e.feed.path = Math.min(e.feed.path, paths.length - 1);
        }
        for (const p of s.pieces)
        {
            if (seen.has(p.id)) continue;
            const ids = Model.component(p.id);
            ids.forEach(id => seen.add(id));
            Solver.solve(ids);
        }
    }
};

Menubar.add('Fichier', { text: 'Personnaliser', run: () => Catalog.open() });
