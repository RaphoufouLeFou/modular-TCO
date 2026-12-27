// Ce qui suit chaque feu sur la voie, jusqu'au feu suivant du meme sens :
// aiguilles traversees, capteurs dans l'ordre et feu d'arrivee.
// Une route par position des aiguilles prises en pointe.

const Routes = {
    most: 60,            // rails suivis au plus
    toe: 120,            // debut commun aux deux voies d'un aiguillage, mm
    kept: null,          // { report, list }

    // [{ from, to, switches: [{ equip, piece, way, facing }], end,
    //    sensors: [{ equip, part, at }], size }] ; at et size en mm
    list()
    {
        if (this.kept?.report !== App.report)
            this.kept = { report: App.report, list: this.compute() };
        return this.kept.list;
    },

    of(equip)
    {
        return this.list().filter(r => r.from === equip);
    },

    // ---- capteurs et feu suivant d'un feu, comme SwitchDependentPath ----
    // Un resultat est { equip, part, at }, null, ou un choix
    // { drive, plus, minus } selon la position d'un aiguillage.

    // premier capteur apres le feu : il le repasse au rouge
    end(e)
    {
        return this.search(e, false, m => m.dir ? null : m);
    },

    // premier capteur avant le feu : il arrete le train
    stop(e)
    {
        return this.search(e, true, m => m.dir ? null : m);
    },

    next(e)
    {
        return this.search(e, false, m => m.dir ? m : undefined);
    },

    // back : cherche a contresens. pick donne la reponse pour un repere,
    // ou undefined pour continuer
    search(e, back, pick)
    {
        const marks = this.marks(), dir = e.back ? -1 : 1;
        const same = (a, b) => a === b || a && b && (a.drive
            ? a.drive === b.drive && same(a.plus, b.plus) &&
              same(a.minus, b.minus)
            : a.equip === b.equip && a.part === b.part);
        const step = (id, path, way, start, size, seen) =>
        {
            for (let turn = 0; turn < this.most; turn++)
            {
                const piece = Model.piece(id);
                const cur = Model.shape(piece).paths[path];
                const from = start ?? (way > 0 ? 0 : cur.len);
                for (const m of this.on(marks, piece, path, way))
                {
                    if (start !== null && way * (m.s - start) <= 0) continue;
                    // les feux de l'autre sens ne comptent pas
                    if (m.dir && m.dir !== (back ? -way : way)) continue;
                    const got = pick({ ...m, at: size +
                        way * (m.s + (m.shift || 0) - from) });
                    if (got !== undefined) return got;
                }
                size += way > 0 ? cur.len - from : from;
                start = null;
                const port = way > 0 ? cur.to : cur.from;
                const j = Model.joint_at(id, port);
                if (!j) return null;
                const first = j.a === id && j.pa === port;
                id = first ? j.b : j.a;
                const enter = first ? j.pb : j.pa, key = id + ':' + enter;
                if (seen.has(key)) return null;
                seen = new Set(seen).add(key);
                const ways = [];
                Model.shape(Model.piece(id)).paths.forEach((p, i) =>
                {
                    if (p.from === enter) ways.push([i, 1]);
                    if (p.to === enter) ways.push([i, -1]);
                });
                if (ways.length > 1)
                {
                    const [plus, minus] = ways.map(
                        ([i, w]) => step(id, i, w, null, size, seen));
                    return same(plus, minus) ? plus
                        : { drive: Model.drive_of(id) || null, plus, minus };
                }
                [path, way] = ways[0];
            }
            return null;
        };
        return step(e.piece, e.path || 0, back ? -dir : dir, e.s, 0,
                    new Set());
    },

    // aucune reponse pour au moins une position
    lacks(r)
    {
        return !r || 'drive' in r && (this.lacks(r.plus) ||
                                      this.lacks(r.minus));
    },

    compute()
    {
        const marks = this.marks(), out = [];
        for (const e of App.state.equips)
            if (Model.def(e.ref)?.kind === 'signal' && e.piece)
                this.follow(marks, out, { from: e, switches: [], sensors: [],
                                          size: 0, seen: new Set() },
                            e.piece, e.path || 0, e.back ? -1 : 1, e.s);
        return out;
    },

    // feux et capteurs de chaque rail
    marks()
    {
        const out = new Map();
        const add = (e, mark) =>
        {
            if (!out.has(e.piece)) out.set(e.piece, []);
            out.get(e.piece).push({ equip: e, path: e.path || 0, ...mark });
        };
        for (const e of App.state.equips)
        {
            const def = Model.def(e.ref), dir = e.back ? -1 : 1;
            if (!e.piece) continue;
            if (def?.kind === 'signal') add(e, { s: e.s, dir });
            if (def?.kind !== 'detector') continue;
            const n = def.count || 1;
            for (let i = 0; i < n; i++)
                add(e, { part: i, s: e.s, dir: 0, shift: dir *
                         (i - (n - 1) / 2) * (def.spacing || 0) });
        }
        return out;
    },

    // reperes d'un rail dans le sens de marche
    on(marks, piece, path, way)
    {
        const turnout = Model.def(piece.ref).shape === 'turnout';
        return (marks.get(piece.id) || [])
            .filter(m => m.path === path || turnout && m.s < this.toe)
            .sort((a, b) => way * (a.s + (a.shift || 0) -
                                   b.s - (b.shift || 0)));
    },

    follow(marks, out, run, id, path, way, start = null)
    {
        for (let turn = 0; turn < this.most; turn++)
        {
            const piece = Model.piece(id), { paths } = Model.shape(piece);
            const cur = paths[path];
            for (const m of this.on(marks, piece, path, way))
            {
                if (start !== null && way * (m.s - start) <= 0) continue;
                const from = start ?? (way > 0 ? 0 : cur.len);
                const at = run.size + way * (m.s + (m.shift || 0) - from);
                if (m.dir === way)
                    return void out.push({ ...run, to: m.equip, size: at });
                if (m.dir === 0) run.sensors.push(
                    { equip: m.equip, part: m.part, at });
            }
            run.size += way > 0 ? cur.len - (start ?? 0) : start ?? cur.len;
            start = null;
            const port = way > 0 ? cur.to : cur.from;
            const j = Model.joint_at(id, port);
            if (!j) return void out.push({ ...run, to: null, end: 'voie' });
            const first = j.a === id && j.pa === port;
            id = first ? j.b : j.a;
            const enter = first ? j.pb : j.pa;
            const next = Model.piece(id), key = id + ':' + enter;
            if (run.seen.has(key))
                return void out.push({ ...run, to: null, end: 'boucle' });
            run.seen.add(key);
            const ways = [];
            Model.shape(next).paths.forEach((p, i) =>
            {
                if (p.from === enter) ways.push([i, 1]);
                if (p.to === enter) ways.push([i, -1]);
            });
            if (Model.def(next.ref).shape === 'turnout')
            {
                const step = i => ({ piece: id, way: i,
                                     equip: Model.drive_of(id),
                                     facing: ways.length > 1 });
                if (ways.length > 1)
                {
                    for (const [i, w] of ways)
                        this.follow(marks, out, { from: run.from,
                            switches: [...run.switches, step(i)],
                            sensors: [...run.sensors], size: run.size,
                            seen: new Set(run.seen) }, id, i, w);
                    return;
                }
                run.switches.push(step(ways[0][0]));
            }
            [path, way] = ways[0];
        }
        out.push({ ...run, to: null, end: 'loin' });
    }
};
