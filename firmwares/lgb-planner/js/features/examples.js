// Circuits d'exemple, construits avec les memes operations que l'interface.

const Examples = {
    // suite de rails : [ref, extremite d'entree] ou [ref, extremite, n]
    run(list, end)
    {
        const out = [];
        for (const [ref, port, n = 1] of list)
            for (let i = 0; i < n; i++)
            {
                const piece = Model.append(ref, port, end);
                if (!piece) return out;
                Model.follow(piece, port);
                end = App.active;
                out.push(piece);
            }
        return out;
    },

    first(ref, x, y, a = 0)
    {
        return Model.add_piece(ref, { x, y, a });
    },

    joint(p, port)
    {
        return Model.joint_at(p.id, port);
    },

    // piece estimee d'apres les photos, origine au coin du fond a droite
    room()
    {
        const box = (name, x, y, w, h, height) => ({ name, height,
            points: [[x, y], [x + w, y], [x + w, y + h], [x, y + h]] });
        App.state.terrain = {
            outline: box('', 0, 0, 6200, 3600).points,
            forbidden: [box('Lit', 0, 1050, 1150, 2550, 450),
                        box('Secrétaire', 1900, 0, 660, 440, 1200),
                        box('Table, cartons', 4650, 0, 1550, 640, 700)]
        };
    },

    // S droite, s 1008, L/R courbe R1, l/r courbe R2
    spell(text)
    {
        const map = { S: ['1000', 0], s: ['1008', 0], L: ['1100', 1],
                      R: ['1100', 0], l: ['1500', 1], r: ['1500', 0] };
        return [...text].map(c => map[c]);
    },

    // boucle exterieure et huit, relies par deux paires d'aiguillages
    // wide, high : droites par cote ; right, left : lobes du huit
    double(mx, my, { wide, high, right, left, cx, cy })
    {
        const x = Examples, half = 150 * wide;
        const c = x.first('1300', mx + cx, my - cy, -Math.PI / 6);
        const run = right.indexOf('SS');
        const lobe = x.spell(right);
        lobe[run] = ['1210', 1];
        lobe[run + 1] = ['1200', 0];
        const a = x.run(lobe, { id: c.id, port: 3 });
        const b = x.run(x.spell(left), { id: c.id, port: 2 });
        Model.close({ id: a.at(-1).id, port: x.open(a.at(-1)) },
                    { id: c.id, port: 1 });
        Model.close({ id: b.at(-1).id, port: x.open(b.at(-1)) },
                    { id: c.id, port: 0 });

        // rang des aiguillages exterieurs, compte depuis la droite
        const mid = Model.port(a[run].id, 0).x - mx;
        const first = Math.round((half - mid) / 300) - 2;
        const top = x.spell('S'.repeat(wide));
        top[first] = ['1210', 0];
        top[first + 3] = ['1200', 1];
        const start = x.first(top[0][0], mx + half,
                              my - 150 * high - 600, Math.PI);
        const side = 'LLL' + 'S'.repeat(high) + 'LLL';
        const ring = [start, ...x.run([...top.slice(1), ...x.spell(side +
            'S'.repeat(wide) + side)], { id: start.id, port: 1 })];
        Model.close({ id: ring.at(-1).id, port: x.open(ring.at(-1)) },
                    { id: start.id, port: 0 });
        Model.close({ id: ring[first].id, port: 2 },
                    { id: a[run].id, port: 2 });
        Model.close({ id: ring[first + 3].id, port: 2 },
                    { id: a[run + 1].id, port: 2 });
        return ({ c, a, b, ring, run, first });
    },

    open(piece)
    {
        return Model.shape(piece).ports.findIndex(
            (_, i) => Model.is_free(piece.id, i));
    },

    // equipement pose sur un rail
    on(ref, piece, s, extra = {})
    {
        return Model.add_equip({ ref, label: '', piece: piece.id, path: 0, s,
                                 side: 'left', back: false, ...extra });
    },

    // feu au bout d'un rail, a gauche dans le sens de from vers la suite
    signal(ref, piece, port, label, gap = 40)
    {
        const path = Model.shape(piece).paths[0], back = path.to !== port;
        return this.on(ref, piece, back ? gap : path.len - gap,
                       { back, side: back ? 'right' : 'left', label });
    },

    put(ref, x, y, extra = {})
    {
        return Model.add_equip({ ref, label: '', x, y, a: 0, ...extra });
    },

    // commandes, coupures, feux et alimentations du grand circuit
    dress({ c, a, b, ring, run, first }, mx, my)
    {
        const x = Examples, n = ring.length;
        // extremite d'un rail tournee vers le suivant
        const to = (p, q) => [0, 1, 2, 3].find(i =>
        {
            const j = Model.joint_at(p.id, i);
            return j && (j.a === q.id || j.b === q.id);
        });
        const cut = (p, q) => Model.insulate(x.joint(p, to(p, q)), 'iso-ff');
        const [in1, in2] = [a[run], a[run + 1]];
        const [out1, out2] = [ring[first], ring[first + 3]];
        x.on('motor', out1, 70, { side: 'right', label: 'A1' });
        x.on('motor', in1, 70, { side: 'right', label: 'A2' });
        x.on('motor', in2, 70, { side: 'left', label: 'A3' });
        x.on('motor', out2, 70, { side: 'left', label: 'A4' });

        const half = b.length >> 1, low = Math.round(n * 0.62);
        cut(out1, in1);
        cut(out2, in2);
        cut(ring[first + 4], ring[first + 5]);
        cut(ring[low], ring[low + 1]);
        cut(a[0], c);
        cut(a.at(-1), c);
        cut(b[half], b[half + 1]);

        const sign = (ref, p, q, label, gap) =>
            x.signal(ref, p, to(p, q), label, gap);
        sign('signal-6', ring.at(first - 1), out1, 'S1');
        sign('signal-6', a[run - 1], in1, 'S2');
        sign('signal-5', ring[low], ring[low + 1], 'S3');
        sign('signal-5', ring[first + 4], ring[first + 5], 'S4');
        sign('signal-5', a.at(-1), c, 'S5', 260);
        sign('signal-5', b[half + 1], b[half], 'S6');
        sign('signal-5', b[0], c, 'S7', 260);

        // alimentations a cote de la voie : cote -1 ou 1
        const feed = (p, side, label) =>
        {
            const path = Model.shape(p).paths[0];
            const q = Geo.apply(p, Geo.along(path, path.len / 2));
            const m = x.put('module', q.x - Math.sin(q.a) * 125 * side,
                q.y + Math.cos(q.a) * 125 * side, { a: q.a, label });
            m.feed = { piece: p.id, path: 0, s: path.len / 2 };
        };
        feed(ring[ring.length - 6], -1, 'M1');
        feed(ring[first + 12], 1, 'M2');
        feed(a[4], 1, 'M3');
        feed(b[4], 1, 'M4');
        feed(b.at(-5), 1, 'M5');
        x.on('bridge', ring[first + 7], 150);
        x.on('5065', ring[low - 2], 150);
        x.put('platform', mx - 70, my + 1235);
        x.put('station', mx - 70, my + 1085);
        x.put('lamp', mx + 130, my + 1130);
    },

    list: {
        photos: {
            name: 'Mon circuit actuel (photos)',
            text: 'Relevé sur les photos, dans la pièce estimée',
            build()
            {
                const x = Examples;
                x.room();
                const c = x.first('1300', 3336, 1252, Geo.rad(-17.7));
                const t1 = Model.append('1200', 1, { id: c.id, port: 0 });
                const t2 = Model.append('1210', 1, { id: c.id, port: 2 });
                const near = x.run(x.spell('RRSSLLLSLLLSLLLRSSS'),
                                   { id: t1.id, port: 2 });
                const far = x.run(x.spell('SSSLLLLLLLLSSR'),
                                  { id: t2.id, port: 0 });
                Model.join(near.at(-1).id, x.open(near.at(-1)), c.id, 3);
                Model.join(far.at(-1).id, x.open(far.at(-1)), t1.id, 0);
                x.run(x.spell('RSLSSS'), { id: c.id, port: 1 });
                x.run(x.spell('SRSLSSS'), { id: t2.id, port: 2 });
                Solver.solve(Model.component(c.id));
                x.on('motor', t1, 70, { side: 'right', label: 'A1' });
                x.on('motor', t2, 70, { side: 'left', label: 'A2' });
                x.on('5065', near[3], 150);
                x.on('bridge', far[1], 150);
                // le quai est cote voie
                const a = Geo.rad(80);
                x.put('platform', 5218, 2142, { a });
                x.put('station', 5070, 2168, { a });
                x.put('lamp', 2960, 1262);
                x.put('semaphore', 3650, 1560);
            }
        },
        grand: {
            name: 'Grand circuit : 89 rails sur 93',
            text: 'Boucle extérieure et huit imbriqué, 4,89 × 2,79 m',
            build()
            {
                const x = Examples;
                x.room();
                const all = x.double(3675, 2100, { wide: 12, high: 5,
                    right: 'RRrLLLLsLLRLSLLLSSLLSR',
                    left: 'RRsLLLLSLLRLlLLLSLRR', cx: -126, cy: 336 });
                x.dress(all, 3675, 2100);
            }
        },
        compact: {
            name: 'Grand circuit compact : 81 rails',
            text: 'Le même principe en 4,59 × 2,79 m',
            build()
            {
                const x = Examples;
                x.room();
                const all = x.double(3525, 2100, { wide: 11, high: 5,
                    right: 'RRSLLLSslLLSLLSSLLSR',
                    left: 'LRSLLlLLsLLLLSRR', cx: -405, cy: 334 });
                x.dress(all, 3525, 2100);
            }
        },
        siding: {
            name: 'Ovale avec voie de garage',
            text: '2 aiguillages, 3 zones isolées, moteurs, feux, gare',
            build()
            {
                const x = Examples;
                const t = x.first('1200', 2600, 1300);
                const main = x.run([['1000', 0, 6], ['1210', 1],
                    ['1100', 0, 6], ['1000', 0, 8], ['1100', 0, 5]],
                    { id: t.id, port: 1 });
                x.run([['1100', 0]], { id: main.at(-1).id, port: 1 });
                const side = x.run([['1100', 1], ['1000', 0, 4], ['1100', 1]],
                                   { id: t.id, port: 2 });
                Model.auto_close();
                const t2 = main[6];
                Model.insulate(x.joint(main[0], 0), 'iso-ff');
                Model.insulate(x.joint(t2, 1), 'iso-ff');
                Model.insulate(x.joint(t, 2), 'iso-ff');
                Model.insulate(x.joint(t2, 2), 'iso-ff');
                const put = (ref, px, py, extra) =>
                    Object.assign(Model.add_equip(
                        Model.fit_equip(ref, px, py, Infinity)), extra);
                const on = (ref, p, s, extra) => x.on(ref, p, s, extra);
                on('motor', t, 70, { label: 'A1' });
                on('motor', t2, 70, { label: 'A2', side: 'right' });
                on('signal-5', main[5], 200, { side: 'left', label: 'S1' });
                on('signal-6', side[4], 200, { side: 'right', label: 'S2' });
                on('ir-2', main[2], 150, { label: 'D1' });
                on('ir-2', side[2], 150, { label: 'D2' });
                on('5065', main[15], 150);
                on('bridge', main[18], 150);
                const at = (p, dx, dy) =>
                {
                    const q = Geo.apply(p, { x: 150, y: 0 });
                    return [q.x + dx, q.y + dy];
                };
                put('station', ...at(main[3], 0, -260));
                put('platform', ...at(main[3], 0, -110));
                put('module', ...at(main[0], 0, -130), { label: 'M1' });
                put('module', ...at(side[2], 0, 140), { label: 'M2' });
                put('module', ...at(main[13], 0, 130), { label: 'M3' });
                put('tree', 5700, 1000);
                put('tree', 1500, 3000);
            }
        },
        eight: {
            name: 'Huit avec croisement',
            text: '28 droites, 14 courbes R1',
            build()
            {
                const x = Examples, c = x.first('1300', 4000, 2500);
                x.run([['1000', 0, 7], ['1100', 0, 7], ['1000', 0, 7]],
                      { id: c.id, port: 1 });
                Model.auto_close();
                x.run([['1000', 0, 7], ['1100', 1, 7], ['1000', 0, 7]],
                      { id: c.id, port: 2 });
                Model.auto_close();
            }
        },
        flex: {
            name: 'Boucle R1 et R2 fermée en souplesse',
            text: '11 mm d\'écart répartis sur 14 joints',
            build()
            {
                const x = Examples, p = x.first('1500', 3500, 1800);
                x.run([['1500', 0], ['1100', 0, 5], ['1008', 0, 2],
                       ['1100', 0, 5]], { id: p.id, port: 1 });
                Model.auto_close();
            }
        },
        reverse: {
            name: 'Boucle de retournement en court-circuit',
            text: 'À corriger avec deux isolants',
            build()
            {
                const x = Examples, t = x.first('1200', 2600, 2700);
                x.run([['1000', 0, 3]], { id: t.id, port: 0 });
                x.run([['1100', 1, 4], ['1100', 0, 8], ['1000', 0, 3],
                       ['1100', 0, 2], ['1000', 0], ['1100', 0]],
                      { id: t.id, port: 1 });
                Model.auto_close();
            }
        }
    },

    // circuit et panneau livres avec le site
    load_default()
    {
        Files.load(App.clone(DEFAULT_PROJECT));
        Palette.go('rails');
    },

    load(key, state = null)
    {
        if (key === 'default') return this.load_default();
        Drive.stop();
        const ex = this.list[key], fresh = state || App.new_state();
        if (!state && App.state)
        {
            fresh.catalog = App.clone(App.state.catalog);
            fresh.settings = App.clone(App.state.settings);
        }
        fresh.name = ex.name;
        App.load(fresh);
        try
        {
            ex.build();
        }
        catch
        {
            App.toast("Le stock ne suffit pas pour tout l'exemple.", 'warn');
        }
        App.active = null;
        Trains.add_presets();
        App.load(App.state);
        Palette.go('rails');
    },

    choose(state = null)
    {
        const box = Dialog.open({ title: 'Exemples', actions: [
            { text: state ? 'Commencer vide' : 'Annuler',
              run: () => { if (state) App.load(state); } }],
            lock: !!state,
            body: [['default', { name: DEFAULT_PROJECT.name + ' et son TCO',
                text: 'Circuit et panneau déjà reliés, prêts pour la ' +
                      'marche pilotée.' }],
                ...Object.entries(this.list)].map(([key, ex]) =>
                `<button type="button" class="problem info" data-key="${key}">
                <strong>${App.esc(ex.name)}</strong><br>${App.esc(ex.text)}
                </button>`).join('') });
        box.querySelectorAll('[data-key]').forEach(b =>
        {
            b.onclick = () =>
            {
                box.close();
                this.load(b.dataset.key, state);
            };
        });
    }
};

Menubar.add('Fichier', { text: 'Exemples', run: () =>
    App.state.pieces.length
        ? Dialog.confirm('Ouvrir un exemple',
            'Il remplacera le circuit affiché. Enregistre-le avant si besoin.',
            'Continuer', () => Examples.choose())
        : Examples.choose() });
