// Verifications du circuit. Chaque regle est independante :
// en ajouter une = ajouter une fonction dans Checks.rules.

const Checks = {
    rules: [],

    run()
    {
        const ctx = { state: App.state, list: [],
                      electric: Electric.analyse(),
                      wiring: Wiring.compute() };
        ctx.add = (level, text, pieces = [], at = null) =>
        {
            at ||= pieces.length ? this.middle(pieces) : null;
            ctx.list.push({ level, text, pieces, at });
        };
        for (const rule of this.rules) rule(ctx);
        const rank = { error: 0, warn: 1, info: 2 };
        ctx.list.sort((a, b) => rank[a.level] - rank[b.level]);
        return ctx;
    },

    middle(ids)
    {
        const set = new Set(ids);
        let x = 0, y = 0, n = 0;
        for (const p of App.state.pieces)
        {
            if (!set.has(p.id)) continue;
            const c = Geo.apply(p, Model.shape(p).center);
            x += c.x;
            y += c.y;
            n++;
        }
        return n ? { x: x / n, y: y / n } : null;
    },

    name(id)
    {
        const p = Model.piece(id);
        return p.label ? `${p.ref} « ${p.label} »` : p.ref;
    },

    spot(joint)
    {
        return Model.port(joint.a, joint.pa);
    }
};

// courts-circuits
Checks.rules.push(({ electric, add, state }) =>
{
    for (const s of electric.shorts)
        add('error', `Court-circuit dans ${s.zone.name} : les deux files de ` +
            `rails se rejoignent par une boucle de retournement de ` +
            `${s.pieces.length} rails. Isole-la aux deux bouts.`, s.pieces);
    for (const c of electric.cuts)
        add('error', `Court-circuit au passage du train : cet isolant sépare ` +
            `deux polarités opposées de la même zone ${c.zone.name}. Il faut ` +
            `une deuxième coupure sur la boucle.`,
            [c.joint.a, c.joint.b], Checks.spot(c.joint));
    for (const r of electric.reversing)
    {
        const [a, b] = r.zones;
        const big = a.length < b.length ? b : a, small = big === a ? b : a;
        add('info', `Boucle de retournement isolée : quand le train est ` +
            `entièrement dans ${big.name}, inverse la polarité de ` +
            `${small.name} avant qu'il en sorte.`,
            [r.joint.a, r.joint.b], Checks.spot(r.joint));
        const train = Trains.longest() || state.settings.train_length;
        if (big.length < train)
            add('error', `Aucune des zones ${a.name} et ${b.name} ne contient ` +
                `le train entier (${(big.length / 1000).toFixed(2)} m pour ` +
                `${(train / 1000).toFixed(2)} m).`,
                [...big.pieces]);
    }
    for (const u of electric.useless)
        add('info', `Isolant sans effet : les deux côtés restent reliés par ` +
            `ailleurs (${u.zone.name}).`, [u.joint.a, u.joint.b],
            Checks.spot(u.joint));

    // resultat different si le croisement relie ses deux voies
    const cross = state.pieces.filter(p =>
    {
        const def = Model.def(p.ref);
        return def.shape === 'crossing' && !def.linked;
    });
    if (cross.length && !electric.shorts.length &&
        Electric.analyse(true).shorts.length)
        add('warn', `Ce plan suppose que les deux voies du croisement ne sont ` +
            `pas reliées entre elles. Si elles le sont, il y a court-circuit.`,
            cross.map(p => p.id));
});

// alimentation
Checks.rules.push(({ electric, add, state }) =>
{
    if (!state.pieces.length) return;
    const modules = state.equips.filter(
        e => Model.def(e.ref)?.kind === 'module');
    if (!modules.length)
    {
        add('info', `Aucun module d'alimentation posé.`);
        return;
    }
    for (const zone of electric.zones)
    {
        const at = [...zone.pieces];
        if (!zone.modules.length)
            add('warn', `${zone.name} n'est pas alimentée ` +
                `(${(zone.length / 1000).toFixed(1)} m).`, at);
        if (zone.modules.length > 1)
            add('error', `${zone.modules.length} modules alimentent ` +
                `${zone.name}. Ajoute des isolants ou retire un module.`, at);
    }
    for (const e of modules)
        if (!e.feed) add('warn', `Un module n'est relié à aucune voie.`, [], e);
});

// commandes des aiguillages, feux et detecteurs
Checks.rules.push(({ state, wiring, add }) =>
{
    const bare = state.pieces.filter(p =>
        Model.def(p.ref).shape === 'turnout' && !Model.drive_of(p.id));
    if (bare.length)
        add('warn', `${bare.length} aiguillage(s) sans moteur ni boîtier ` +
            `manuel.`, bare.map(p => p.id));
    const lost = kind => wiring.missing.filter(
        e => Model.def(e.ref).kind === kind);
    const signals = lost('signal');
    if (signals.length)
        add('error', `${signals.length} feu(x) sans moteur pour les ` +
            `commander.`, [], Model.equip_pose(signals[0]));
    const sensors = lost('detector');
    if (!sensors.length) return;
    const count = list => list.reduce(
        (n, e) => n + (Model.def(e.ref).count || 1), 0);
    const of = kind => state.equips.filter(
        e => Model.def(e.ref)?.kind === kind);
    const modules = of('module');
    const max = modules.reduce((n, e) => n + (Model.def(e.ref).sensors ??
                                              Infinity), 0);
    add(modules.length ? 'error' : 'info',
        `${count(sensors)} capteur(s) sans alimentation pour les lire : ` +
        `${count(of('detector'))} posés, ${max} entrées sur ` +
        `${modules.length} module(s).`, [], Model.equip_pose(sensors[0]));
});

// ports du controleur
Checks.rules.push(({ add }) =>
{
    const names = { motor: 'moteurs', module: 'alimentations' };
    for (const kind of Object.keys(names))
    {
        const { first, count } = CONFIG.ports[kind];
        const bad = Ports.boards().filter(
            e => Ports.kind(e) === kind && !Ports.fits(e));
        if (bad.length)
            add('warn', `Port ${bad.map(e => e.port).join(', ')} : les ` +
                `${count} ports des ${names[kind]} vont de ${first} à ` +
                `${first + count - 1}.`, [], Model.equip_pose(bad[0]));
    }
});

// contraintes sur les joints
Checks.rules.push(({ state, add }) =>
{
    const map = Model.piece_map();
    const bad = state.joints.filter(
        j => Solver.effort(j, map).value > 1.001);
    if (!bad.length) return;
    const worst = Solver.worst(bad, map);
    add('error', `${bad.length} joint(s) trop forcé(s), jusqu'à ` +
        `${worst.angle.toFixed(1)}°.`, bad.flatMap(j => [j.a, j.b]),
        Checks.spot(bad[0]));
});

// chevauchements et limites du terrain
Checks.rules.push(({ state, add }) =>
{
    const { settings: set, terrain } = state;
    const map = Model.piece_map();
    const tracks = state.pieces.map(p =>
    {
        const shape = Model.shape(p);
        return ({ p, c: Geo.apply(p, shape.center), r: shape.reach + 60,
                  quads: Geo.quads(p, shape, set.track_width) });
    });

    // voisins directs, et voisins d'un meme aiguillage ou croisement
    const near = new Set(), around = new Map();
    const pair = (a, b) => a < b ? a + '-' + b : b + '-' + a;
    for (const j of state.joints)
    {
        near.add(pair(j.a, j.b));
        around.set(j.a, [...around.get(j.a) || [], j.b]);
        around.set(j.b, [...around.get(j.b) || [], j.a]);
    }
    for (const [id, list] of around)
        if (Model.shape(map.get(id)).ports.length > 2)
            for (const a of list) for (const b of list) near.add(pair(a, b));

    for (let i = 0; i < tracks.length; i++)
        for (let j = i + 1; j < tracks.length; j++)
        {
            const a = tracks[i], b = tracks[j];
            if (Math.hypot(a.c.x - b.c.x, a.c.y - b.c.y) > a.r + b.r) continue;
            if (near.has(pair(a.p.id, b.p.id))) continue;
            if (a.quads.some(q => b.quads.some(w => Geo.overlap(q, w, 2))))
                add('error', `Deux rails se chevauchent : ` +
                    `${Checks.name(a.p.id)} et ${Checks.name(b.p.id)}.`,
                    [a.p.id, b.p.id]);
        }

    const outside = [], banned = [];
    for (const t of tracks)
    {
        if (!t.quads.every(q => Geo.contained(terrain.outline, q, set.border)))
            outside.push(t.p.id);
        if (t.quads.some(q => terrain.forbidden.some(
            f => Geo.touches(f.points, q)))) banned.push(t.p.id);
    }
    if (outside.length)
        add('error', `${outside.length} rail(s) hors du terrain.`, outside);
    if (banned.length)
        add('error', `${banned.length} rail(s) dans une zone interdite.`,
            banned);

    // equipements et decor
    const boxes = state.equips.map(e =>
    {
        const def = Model.def(e.ref), pose = Model.equip_pose(e);
        const { w, h } = Model.size(e);
        return ({ e, def, pose, quad: Geo.rect(pose, w, h),
                  r: Math.hypot(w, h) / 2 });
    }).filter(b => b.def.kind !== 'detector');
    for (const b of boxes)
    {
        const label = b.e.label ? `${b.def.name} « ${b.e.label} »` : b.def.name;
        if (!Geo.contained(terrain.outline, b.quad, 0))
            add('warn', `${label} dépasse du terrain.`, [], b.pose);
        if (b.def.on_track || b.def.look === 'water') continue;
        const hit = tracks.find(t => t.p.id !== b.e.piece &&
            Math.hypot(t.c.x - b.pose.x, t.c.y - b.pose.y) < t.r + b.r &&
            t.quads.some(q => Geo.overlap(q, b.quad, 2)));
        if (hit)
            add('error', `${label} gêne la voie (${Checks.name(hit.p.id)}).`,
                [hit.p.id], b.pose);
    }
    for (let i = 0; i < boxes.length; i++)
        for (let j = i + 1; j < boxes.length; j++)
        {
            const a = boxes[i], b = boxes[j];
            if (a.def.on_track || b.def.on_track) continue;
            if (Geo.overlap(a.quad, b.quad, 2))
                add('warn', `${a.def.name} et ${b.def.name} se chevauchent.`,
                    [], a.pose);
        }
});

// stock et extremites ouvertes
Checks.rules.push(({ state, add }) =>
{
    const c = state.catalog;
    for (const def of [...c.rails, ...c.equips, ...c.decor, ...c.cars])
        if (Model.left(def.ref) < 0)
            add('error', `Stock dépassé pour ${def.name} : ` +
                `${Model.used(def.ref)} posés sur ${def.stock}.`);
    const ends = Model.free_ends();
    if (ends.length)
        add('info', `${ends.length} extrémité(s) de voie ouverte(s).`,
            [...new Set(ends.map(e => e.id))], ends[0]);
});
