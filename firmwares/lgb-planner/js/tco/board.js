// Du panneau dessine vers les formats de TcoLib : mot de 32 bits de
// Tile::get_as_compressed(), configuration "cfg" v2 et liens de chaque tuile.
// Cotes : 0 nord, 1 est, 2 sud, 3 ouest.

Tco.board = {
    // tuile du dessin : type de TcoLib et quarts de tour pour s'y ramener.
    // 5 n'existe pas encore dans Tile::Type : c'est la prochaine valeur libre
    types: {
        1: { type: 0, turn: 0, sides: [] },
        2: { type: 1, turn: 0, sides: [3, 1] },
        3: { type: 1, turn: 1, sides: [0, 2] },
        4: { type: 2, turn: 2, sides: [3, 2] },
        5: { type: 2, turn: 1, sides: [1, 2] },
        6: { type: 5, turn: 0, sides: [3, 2, 1], missing: true },
        7: { type: 3, turn: 2, sides: [3, 1, 2] },
        8: { type: 4, turn: 0, sides: [3, 1, 2] },
        9: { type: 4, turn: 1, sides: [0, 2, 3] },
        10: { type: 3, turn: 1, sides: [0, 2, 1] }
    },
    // orientation de TcoLib (nord, sud, est, ouest) par quart de tour
    facing: [0, 2, 1, 3],
    // coins dans le sens horaire vers l'ordre des bits (hd, hg, bd, bg)
    corners: [1, 0, 2, 3],
    // cote ou va le train protege par un feu (du vert vers le rouge)
    signal_side: { 3: 3, 4: 1, 5: 2, 6: 0 },

    kind(id)
    {
        return this.types[id] || this.types[1];
    },

    is_switch: it => it.id >= 7 && it.id <= 10,
    is_track: it => it.id >= 2 && it.id <= 10,
    is_signal: addon => addon >= 3 && addon <= 6,

    tiles: () => Tco.store.get().items.filter(i => i.id > 0),
    find: tid => Tco.store.get().items.find(i => i.tid === tid),

    sides(it)
    {
        return this.kind(it.id).sides.map(s => (s + it.rot / 90) & 3);
    },

    // coin 1 ou 3 du dessin vers Tile::Corner, et retour
    corner(it, slot)
    {
        const i = Number(slot) === 1 ? 0 : 1;
        return this.corners[(i - this.kind(it.id).turn) & 3];
    },

    slot(it, corner)
    {
        return ['1', '3'].find(s => this.corner(it, s) === corner);
    },

    addon_type: addon => addon === 1 ? 3 : addon === 2 ? 2 : addon ? 1 : 0,

    word(it)
    {
        const { type, turn } = this.kind(it.id);
        let w = (it.tid << 24 | type << 20 | it.x << 6 | it.y << 2 |
                 this.facing[(turn + it.rot / 90) & 3] << 10) >>> 0;
        for (const [slot, addon] of Object.entries(it.addons || {}))
            w |= this.addon_type(addon) << (18 - 2 * this.corner(it, slot));
        return w >>> 0;
    },

    words()
    {
        return this.tiles().map(it => this.word(it));
    },

    direction(it, slot)
    {
        const side = this.signal_side[it.addons?.[slot]];
        return side === undefined ? -1 : (side + it.rot / 90) & 3;
    },

    // addon du feu qui protege ce cote, selon la rotation de la tuile
    facing_addon(it, side)
    {
        const want = (side - it.rot / 90) & 3;
        return Number(Object.keys(this.signal_side).find(
            k => this.signal_side[k] === want));
    },

    // voisines reliees par la voie
    joints(items = this.tiles())
    {
        const out = [];
        const step = [[0, -1], [1, 0], [0, 1], [-1, 0]];
        for (const a of items)
            for (const side of [1, 2])
            {
                if (!this.sides(a).includes(side)) continue;
                const b = items.find(i => i.x === a.x + step[side][0] &&
                                          i.y === a.y + step[side][1]);
                if (b && this.sides(b).includes((side + 2) & 3))
                    out.push([a, b]);
            }
        return out;
    },

    // ---- zones ----

    palette: ['#e64980', '#0b7285', '#845232', '#7048e8', '#495057',
              '#c92a2a', '#5c940d', '#15aabf'],
    kept: null,          // { state, report, list, of }

    // voies reliees sans traverser de coupure : { tiles, port, mixed, twin,
    // color, label }. port : le module le plus present, ou null
    zones()
    {
        const state = Tco.store.get(), { report } = App;
        if (this.kept?.state === state && this.kept.report === report)
            return this.kept.list;
        const track = this.tiles().filter(this.is_track)
            .sort((a, b) => a.y - b.y || a.x - b.x);
        const root = new Map(track.map(it => [it, it]));
        const find = it =>
        {
            while (root.get(it) !== it) it = root.get(it);
            return it;
        };
        for (const [a, b] of this.joints(track))
            if (!this.is_cut(a, b)) root.set(find(b), find(a));
        const groups = new Map(), of = new Map();
        for (const it of track)
        {
            const r = find(it);
            if (!groups.has(r)) groups.set(r, []);
            groups.get(r).push(it);
        }
        const list = [...groups.values()].map(tiles =>
        {
            const count = new Map();
            for (const { link } of tiles)
                if (link?.pw !== undefined)
                    count.set(link.pw, (count.get(link.pw) || 0) + 1);
            const [port = null] = [...count].sort(
                (a, b) => b[1] - a[1])[0] || [];
            const mean = k => tiles.reduce((n, i) => n + i[k], 0) /
                              tiles.length;
            const x = mean('x'), y = mean('y');
            const far = i => (i.x - x) ** 2 + (i.y - y) ** 2;
            const zone = { tiles, port, mixed: count.size > 1,
                           label: tiles.reduce(
                               (a, b) => far(b) < far(a) ? b : a) };
            for (const it of tiles) of.set(it.uid, zone);
            return zone;
        });
        // couleur du circuit, sauf si deux zones ont le meme module
        list.forEach((z, i) =>
        {
            z.twin = z.port !== null &&
                list.some(o => o !== z && o.port === z.port);
            z.color = !z.twin && this.zone_color(z.port) ||
                this.palette[i % this.palette.length];
        });
        this.kept = { state, report, list, of };
        return list;
    },

    zone_of(it)
    {
        this.zones();
        return this.kept.of.get(it?.uid) || null;
    },

    is_cut: (a, b) => Tco.store.get().cuts.includes(
        Tco.model.cutKey(a.tid, b.tid)),

    // module d'une tuile ; une tuile sans choix suit sa zone
    power(it)
    {
        return it.link?.pw ?? this.zone_of(it)?.port ?? undefined;
    },

    // ---- numeros uniques ----

    // par defaut : port x 3 + feu, port x 6 + capteur
    step: { signal: 3, detector: 6 },

    id_of(kind, port, number)
    {
        return Tco.store.get().ids[kind][`${port}.${number}`] ??
            Math.min(254, port * this.step[kind] + number);
    },

    // feux ou capteurs branches : { kind, id, port, number, equip, part }
    slots(kind)
    {
        const board = kind === 'signal' ? 'motor' : 'module', out = [];
        for (const b of Ports.boards().filter(e => Ports.kind(e) === board))
            for (const e of Ports.wired(b))
            {
                const at = kind === 'signal' ? e.channel : e.sensor;
                if (Ports.kind(e) !== kind || !Number.isInteger(at)) continue;
                const n = kind === 'signal' ? 1 : Model.def(e.ref).count || 1;
                for (let i = 0; i < n; i++)
                    out.push({ kind, id: this.id_of(kind, b.port, at + i),
                               port: b.port, number: at + i, equip: e,
                               part: i });
            }
        return out.sort((a, b) => a.port - b.port || a.number - b.number);
    },

    // feu ou capteur qui porte ce numero
    by_id(kind, id)
    {
        return this.slots(kind).find(s => s.id === id);
    },

    // tuiles reliees a un feu ou a un capteur
    tiles_of(kind, port, number)
    {
        return this.tiles().filter(it => kind === 'signal'
            ? Object.entries(it.link?.sig || {}).some(([slot, s]) =>
                this.is_signal(it.addons?.[slot]) && s[0] === port &&
                s[1] === number)
            : (it.link?.det || []).some(d => d[0] === port &&
                (d[1] === number || d[2] === number)));
    },

    // identifiants de chaque element branche : 'equip.part' vers numero
    id_map()
    {
        return new Map(['signal', 'detector'].flatMap(kind =>
            this.slots(kind).map(s => [s.equip.id + '.' + s.part, s.id])));
    },

    // fin, arret et feu suivant de chaque feu ; un choix devient
    // [port de l'aiguillage, valeur en PLUS, valeur en MINUS]
    paths()
    {
        const ids = this.id_map();
        const pack = r => !r ? -1 : 'drive' in r
            ? [r.drive?.port ?? -1, pack(r.plus), pack(r.minus)]
            : ids.get(r.equip.id + '.' + (r.part || 0)) ?? -1;
        return this.slots('signal').filter(s => s.equip.piece).map(s => ({
            id: s.id, end: pack(Routes.end(s.equip)),
            stop: pack(Routes.stop(s.equip)),
            next: pack(Routes.next(s.equip)) }));
    },

    // Routes avec des numeros : { from, to, sw: [[port, sens, pointe]], det }
    routes()
    {
        const ids = this.id_map();
        const id = (e, part = 0) => ids.get(e?.id + '.' + part) ?? -1;
        return Routes.list().map(r => ({ from: id(r.from), to: id(r.to),
            sw: r.switches.map(s => [s.equip?.port ?? -1, s.way,
                                     s.facing ? 1 : 0]),
            det: r.sensors.map(s => id(s.equip, s.part)) }));
    },

    config()
    {
        const tiles = this.tiles().map(it =>
        {
            const link = it.link || {}, o = { id: it.tid };
            const a = [-1, -1, -1, -1], sd = [-1, -1, -1, -1];
            for (const slot of Object.keys(it.addons || {}))
            {
                const c = this.corner(it, slot);
                a[c] = link.btn?.[slot] ?? -1;
                if (!this.is_signal(it.addons[slot])) continue;
                sd[c] = this.direction(it, slot);
                a[c] = link.sig?.[slot]
                    ? this.id_of('signal', ...link.sig[slot]) : -1;
            }
            if (a.some(v => v >= 0)) o.a = a;
            if (sd.some(v => v >= 0)) o.sd = sd;
            if (this.is_switch(it) && link.sw !== undefined) o.sw = link.sw;
            if (this.is_track(it) && this.power(it) !== undefined)
                o.z = this.power(it);
            if (link.det) o.det = link.det.map(d => [d[0], d[1], d[2] ?? -1]);
            return o;
        }).filter(o => Object.keys(o).length > 1);
        const cuts = this.joints().filter(([a, b]) => this.is_cut(a, b))
            .map(([a, b]) => [a.tid, b.tid].sort((x, y) => x - y));
        const slots = kind => this.slots(kind).map(
            s => [s.id, s.port, s.number]);
        return JSON.stringify({ t: 'cfg', v: 2, tiles, cuts,
            signals: slots('signal'), detectors: slots('detector'),
            paths: this.paths(), routes: this.routes() });
    },

    link(what, tid, corner)
    {
        // 4 et 5 : port et numero vers identifiant, 6 a 9 : l'inverse
        if (what >= 4)
        {
            const kind = [4, 6, 7].includes(what) ? 'signal' : 'detector';
            const slots = this.slots(kind);
            if (what < 6) return slots.find(
                s => s.port === tid && s.number === corner)?.id;
            const s = slots.find(o => o.id === tid);
            return what % 2 ? s?.number : s?.port;
        }
        const it = this.find(tid), link = it?.link;
        if (!it) return null;
        if (what === 0) return this.is_switch(it) ? link?.sw : null;
        if (what === 1) return this.is_track(it) ? this.power(it) : null;
        const slot = this.slot(it, corner);
        if (!this.is_signal(it.addons?.[slot])) return null;
        return link?.sig?.[slot]?.[what - 2];
    },

    // ce qui empeche le panneau de marcher : [{ text, uid }]
    problems()
    {
        const out = [], sigs = new Map(), sws = new Map();
        const add = (it, text) => out.push({ uid: it.uid, text:
            `Tuile ${it.tid} : ${text}` });
        const crossings = this.tiles().filter(
            it => this.kind(it.id).missing);
        if (crossings.length)
            out.push({ uid: crossings[0].uid, text: 'Croisement (tuiles ' +
                crossings.map(it => it.tid).join(' et ') + ') : TcoLib ne ' +
                'connaît pas encore cette tuile.' });
        for (const it of this.tiles())
        {
            const link = it.link || {};
            if (this.is_switch(it))
            {
                if (link.sw === undefined) add(it, 'aiguillage sans moteur.');
                else if (Hardware.boards.get(link.sw)?.type !==
                         Packets.device.SWITCH)
                    add(it, `pas de moteur sur le port ${link.sw}.`);
                else if (sws.has(link.sw))
                    add(it, `même moteur que la tuile ${sws.get(link.sw)}.`);
                sws.set(link.sw, it.tid);
            }
            else if (Object.values(it.addons || {}).includes(1))
                add(it, 'bouton noir sans aiguillage.');
            for (const [slot, addon] of Object.entries(it.addons || {}))
            {
                if (!this.is_signal(addon)) continue;
                const sig = link.sig?.[slot];
                if (this.is_track(it) && !this.sides(it).includes(
                    this.direction(it, slot)))
                    add(it, 'le sens du feu ne suit pas la voie.');
                if (!sig) add(it, 'feu sans lien.');
                else if (!this.signal(sig))
                    add(it, `pas de feu ${sig[1]} sur le port ${sig[0]}.`);
                else if (sigs.has(sig.join()))
                    add(it, `même feu que la tuile ${sigs.get(sig.join())}.`);
                if (sig) sigs.set(sig.join(), it.tid);
            }
        }
        for (const z of this.zones())
        {
            const text = this.zone_problem(z), n = z.tiles.length;
            if (text) out.push({ uid: z.label.uid, zone: true, text:
                `Zone de la tuile ${z.label.tid} (${n} ` +
                `tuile${n > 1 ? 's' : ''}) : ${text}` });
        }
        for (const s of this.slots('signal'))
        {
            const [it] = this.tiles_of('signal', s.port, s.number);
            if (!it || !s.equip.piece) continue;
            if (Routes.lacks(Routes.stop(s.equip)))
                add(it, `feu ${s.id} sans capteur d'arrêt avant lui.`);
            if (Routes.lacks(Routes.end(s.equip)))
                add(it, `feu ${s.id} sans capteur de fin après lui.`);
        }
        for (const [kind, name] of [['signal', 'feux'],
                                    ['detector', 'capteurs']])
            for (const id of this.doubles(kind))
                out.push({ uid: null, ids: true, text:
                    `Deux ${name} ont le numéro ${id}.` });
        return out;
    },

    zone_problem(z)
    {
        if (z.port === null) return 'sans alimentation.';
        if (Hardware.boards.get(z.port)?.type !== Packets.device.POWER)
            return `pas d'alimentation sur le port ${z.port}.`;
        if (z.mixed) return 'ses tuiles ont des alimentations différentes.';
        return z.twin ? `le port ${z.port} sert aussi à une autre zone.` : '';
    },

    // numeros portes par plusieurs feux ou capteurs
    doubles(kind)
    {
        const ids = this.slots(kind).map(s => s.id);
        return [...new Set(ids.filter((id, i) => ids.indexOf(id) !== i))];
    },

    // feu du plan pour un lien [port, numero]
    signal([port, channel])
    {
        const board = Ports.at(port);
        return board && Ports.wired(board).find(e => e.channel === channel);
    },

    zone_color(port)
    {
        const board = Ports.at(port);
        return App.report?.electric.zones.find(
            z => board && z.modules.includes(board))?.color || null;
    }
};
