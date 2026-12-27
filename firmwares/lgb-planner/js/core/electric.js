// Electricite analogique : files de rails, zones, courts-circuits.
// A chaque extremite, l et r sont les files gauche et droite vues en sortant.

const Electric = {
    union()
    {
        const up = new Map();
        const find = key =>
        {
            if (!up.has(key)) up.set(key, key);
            while (up.get(key) !== key) key = up.get(key);
            return key;
        };
        return ({ find, merge: (a, b) => up.set(find(a), find(b)) });
    },

    // link_crossings : suppose les deux voies d'un croisement reliees
    analyse(link_crossings = false)
    {
        const { pieces, joints } = App.state;
        const nets = this.union(), units = this.union();
        const wires = new Map();
        const wire = (a, b) =>
        {
            nets.merge(a, b);
            wires.set(a, [...wires.get(a) || [], b]);
            wires.set(b, [...wires.get(b) || [], a]);
        };
        const key = (id, port, rail) => `${id}:${port}:${rail}`;
        const groups = new Map();
        const group_of = (id, port) => link_crossings ? 0
            : groups.get(id)[port];
        const unit = (id, port) => `${id}/${group_of(id, port)}`;

        for (const p of pieces)
        {
            const shape = Model.shape(p);
            groups.set(p.id, shape.group);
            for (const path of shape.paths)
            {
                wire(key(p.id, path.from, 'l'), key(p.id, path.to, 'r'));
                wire(key(p.id, path.from, 'r'), key(p.id, path.to, 'l'));
            }
            // croisement dont les voies sont reliees : meme sens de parcours
            if (shape.ports.length === 4 &&
                (link_crossings || shape.group[2] === 0))
            {
                wire(key(p.id, 0, 'l'), key(p.id, 2, 'l'));
                wire(key(p.id, 0, 'r'), key(p.id, 2, 'r'));
            }
            shape.ports.forEach((_, i) => units.find(unit(p.id, i)));
        }
        for (const j of joints)
        {
            if (j.iso) continue;
            wire(key(j.a, j.pa, 'l'), key(j.b, j.pb, 'r'));
            wire(key(j.a, j.pa, 'r'), key(j.b, j.pb, 'l'));
            units.merge(unit(j.a, j.pa), unit(j.b, j.pb));
        }

        // zones
        const zones = [], zone_of = new Map(), by_root = new Map();
        for (const p of pieces)
        {
            const shape = Model.shape(p);
            const lengths = new Map();
            for (const path of shape.paths)
            {
                const u = unit(p.id, path.from);
                lengths.set(u, Math.max(lengths.get(u) || 0, path.len));
            }
            for (const [u, len] of lengths)
            {
                const root = units.find(u);
                if (!by_root.has(root))
                {
                    const index = zones.length;
                    by_root.set(root, index);
                    zones.push({ index, name: 'Z' + (index + 1), length: 0,
                        color: CONFIG.zone_colors[index %
                                                  CONFIG.zone_colors.length],
                        units: [], pieces: new Set(), modules: [],
                        first: null });
                }
                const zone = zones[by_root.get(root)];
                zone.length += len;
                zone.units.push(u);
                zone.pieces.add(p.id);
                zone_of.set(u, zone);
            }
            shape.ports.forEach((_, i) =>
            {
                zone_of.get(unit(p.id, i)).first ??= key(p.id, i, 'l');
            });
        }
        const zone_at = (id, port) => zone_of.get(unit(id, port));

        // les deux files se touchent dans une meme zone
        const shorts = [], done = new Set();
        for (const p of pieces)
            Model.shape(p).ports.forEach((_, i) =>
            {
                const zone = zone_at(p.id, i);
                const l = key(p.id, i, 'l'), r = key(p.id, i, 'r');
                if (done.has(zone) || nets.find(l) !== nets.find(r)) return;
                done.add(zone);
                shorts.push({ zone, pieces: this.route(wires, l, r) });
            });

        // polarite relative de part et d'autre de chaque isolant
        const bad = done, same = this.union(), flips = new Map();
        const cuts = [], reversing = [], useless = [];
        const parity = node =>
        {
            let sign = 0;
            while (same.find(node) !== node && flips.has(node))
            {
                sign ^= flips.get(node).sign;
                node = flips.get(node).up;
            }
            return [node, sign];
        };
        for (const j of joints)
        {
            if (!j.iso) continue;
            const za = zone_at(j.a, j.pa), zb = zone_at(j.b, j.pb);
            if (bad.has(za) || bad.has(zb)) continue;
            const side = (zone, node) =>
                nets.find(node) === nets.find(zone.first) ? 0 : 1;
            const rel = side(za, key(j.a, j.pa, 'l')) ^
                        side(zb, key(j.b, j.pb, 'r'));
            if (za === zb)
            {
                (rel ? cuts : useless).push({ joint: j, zone: za });
                continue;
            }
            const [ra, sa] = parity('z' + za.index);
            const [rb, sb] = parity('z' + zb.index);
            if (ra !== rb)
            {
                same.merge(ra, rb);
                flips.set(ra, { up: rb, sign: sa ^ sb ^ rel });
            }
            else if (sa ^ sb ^ rel)
                reversing.push({ joint: j, zones: [za, zb] });
        }

        // modules branches
        for (const e of App.state.equips)
        {
            if (Model.def(e.ref)?.kind !== 'module' || !e.feed) continue;
            const p = Model.piece(e.feed.piece);
            const path = p && Model.shape(p).paths[e.feed.path];
            if (path) zone_at(p.id, path.from).modules.push(e);
        }
        for (const z of zones)
        {
            z.dead = bad.has(z);
            z.turned = !!parity('z' + z.index)[1];
        }

        // sens de marche d'un niveau positif : 1 du bout from vers to.
        // Il se prolonge d'une zone a l'autre tant que le trace le permet ;
        // module.flip inverse les fils de la zone
        const drive = (id, path) =>
        {
            const { from } = Model.shape(Model.piece(id)).paths[path];
            const zone = zone_at(id, from), module = zone.modules[0];
            if (zone.dead || !module) return ({ zone, module, way: 0 });
            const same_net = nets.find(key(id, from, 'l')) ===
                             nets.find(zone.first);
            return ({ zone, module, way: (same_net ? 1 : -1) *
                (zone.turned ? -1 : 1) * (module.flip ? -1 : 1) });
        };
        return ({ zones, shorts, cuts, reversing, useless, zone_at, drive });
    },

    // rails traverses par le court-circuit
    route(wires, from, to)
    {
        const prev = new Map([[from, null]]);
        for (const cur of prev.keys())
        {
            if (cur === to) break;
            for (const next of wires.get(cur) || [])
                if (!prev.has(next)) prev.set(next, cur);
        }
        const out = new Set();
        for (let cur = to; cur; cur = prev.get(cur))
            out.add(Number(cur.split(':')[0]));
        return [...out];
    }
};
