// Fermeture souple : chaque rail est rigide, chaque joint est un ressort.
// Moindres carres (Gauss-Newton) sur les poses de tous les rails relies.

const Solver = {
    // ecarts types : angle, jeu, decalage lateral, cible
    sigma: { angle: Math.PI / 180, gap: 1, side: 0.05, target: 1 },

    // ecarts d'un joint par rapport a l'assemblage parfait
    strain(joint, pieces)
    {
        const a = pieces.get(joint.a), b = pieces.get(joint.b);
        const pa = Geo.apply(a, Model.shape(a).ports[joint.pa]);
        const pb = Geo.apply(b, Model.shape(b).ports[joint.pb]);
        const gap = Model.joint_gap(joint);
        const ux = Math.cos(pa.a), uy = Math.sin(pa.a);
        const dx = pb.x - pa.x - gap * ux, dy = pb.y - pa.y - gap * uy;
        return ({
            a, b, pa, pb, ux, uy, gap,
            along: dx * ux + dy * uy,
            side: -dx * uy + dy * ux,
            angle: Geo.wrap(pb.a - pa.a - Math.PI)
        });
    },

    // 1 = limite autorisee par les reglages
    effort(joint, pieces = Model.piece_map())
    {
        const s = this.strain(joint, pieces), set = App.state.settings;
        const angle = Math.abs(Geo.deg(s.angle));
        const gap = Math.hypot(s.along, s.side);
        return ({ angle, gap,
            value: Math.max(angle / set.max_angle, gap / set.max_gap) });
    },

    worst(joints, pieces = Model.piece_map())
    {
        const out = { value: 0, angle: 0, gap: 0 };
        for (const j of joints)
        {
            const e = this.effort(j, pieces);
            for (const key in out) out[key] = Math.max(out[key], e[key]);
        }
        return out;
    },

    // ids : rails relies ; target : { id, port, x, y } tire une extremite
    // les rails verrouilles ne bougent pas ; sinon anchor reste fixe
    solve(ids, { target = null, anchor = null } = {})
    {
        const pieces = Model.piece_map();
        const joints = App.state.joints.filter(j => ids.has(j.a));
        const list = [...ids].map(id => pieces.get(id));
        const fixed = new Set(list.filter(p => p.locked).map(p => p.id));
        if (!fixed.size) fixed.add(anchor ?? list[0].id);
        const slot = new Map();
        for (const p of list)
            if (!fixed.has(p.id)) slot.set(p.id, slot.size * 3);
        const n = slot.size * 3;
        if (!n) return this.worst(joints, pieces);

        for (let turn = 0; turn < 30; turn++)
        {
            const h = new Float64Array(n * n), g = new Float64Array(n);
            const add = (rows) =>
            {
                // rows : [residu, [[slot, derivees]...]]
                for (const [r, parts] of rows)
                    for (const [i, di] of parts)
                        for (let u = 0; u < 3; u++)
                        {
                            g[i + u] -= di[u] * r;
                            for (const [j, dj] of parts)
                                for (let v = 0; v < 3; v++)
                                    h[(i + u) * n + j + v] += di[u] * dj[v];
                        }
            };

            for (const joint of joints)
            {
                const s = this.strain(joint, pieces);
                const { ux, uy } = s, sig = this.sigma;
                const eax = -(s.pa.y - s.a.y), eay = s.pa.x - s.a.x;
                const ebx = -(s.pb.y - s.b.y), eby = s.pb.x - s.b.x;
                const ia = slot.get(s.a.id), ib = slot.get(s.b.id);
                const row = (r, w, da, db) =>
                {
                    const parts = [];
                    if (ia !== undefined)
                        parts.push([ia, da.map(v => v / w)]);
                    if (ib !== undefined)
                        parts.push([ib, db.map(v => v / w)]);
                    return [r / w, parts];
                };
                add([
                    row(s.along, sig.gap,
                        [-ux, -uy, -(eax * ux + eay * uy) + s.side],
                        [ux, uy, ebx * ux + eby * uy]),
                    row(s.side, sig.side,
                        [uy, -ux, eax * uy - eay * ux - s.gap - s.along],
                        [-uy, ux, -ebx * uy + eby * ux]),
                    row(s.angle, sig.angle, [0, 0, -1], [0, 0, 1])
                ]);
            }
            if (target && slot.has(target.id))
            {
                const p = pieces.get(target.id), i = slot.get(target.id);
                const q = Geo.apply(p, Model.shape(p).ports[target.port]);
                const w = this.sigma.target;
                add([
                    [(q.x - target.x) / w, [[i, [1 / w, 0, (p.y - q.y) / w]]]],
                    [(q.y - target.y) / w, [[i, [0, 1 / w, (q.x - p.x) / w]]]]
                ]);
            }

            const step = this.cholesky(h, g, n);
            let move = 0;
            for (const [id, i] of slot)
            {
                const p = pieces.get(id);
                p.x += step[i];
                p.y += step[i + 1];
                p.a += step[i + 2];
                move = Math.max(move, Math.abs(step[i]),
                                Math.abs(step[i + 1]));
            }
            if (move < 1e-4) break;
        }
        return this.worst(joints, pieces);
    },

    cholesky(h, g, n)
    {
        for (let i = 0; i < n; i++)
        {
            h[i * n + i] += 1e-9;
            for (let j = 0; j <= i; j++)
            {
                let sum = h[i * n + j];
                for (let k = 0; k < j; k++) sum -= h[i * n + k] * h[j * n + k];
                h[i * n + j] = i === j ? Math.sqrt(Math.max(sum, 1e-12))
                                       : sum / h[j * n + j];
            }
        }
        const x = Float64Array.from(g);
        for (let i = 0; i < n; i++)
        {
            for (let k = 0; k < i; k++) x[i] -= h[i * n + k] * x[k];
            x[i] /= h[i * n + i];
        }
        for (let i = n - 1; i >= 0; i--)
        {
            for (let k = i + 1; k < n; k++) x[i] -= h[k * n + i] * x[k];
            x[i] /= h[i * n + i];
        }
        return x;
    }
};
