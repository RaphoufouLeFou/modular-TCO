// Operations sur le circuit : pose, jonctions, equipements.

const Model = {
    def(ref)
    {
        const c = App.state.catalog;
        return c.rails.find(d => d.ref === ref) ||
               c.equips.find(d => d.ref === ref) ||
               c.decor.find(d => d.ref === ref) ||
               c.cars.find(d => d.ref === ref);
    },

    piece(id)
    {
        return App.state.pieces.find(p => p.id === id);
    },

    equip(id)
    {
        return App.state.equips.find(e => e.id === id);
    },

    joint(id)
    {
        return App.state.joints.find(j => j.id === id);
    },

    piece_map()
    {
        return new Map(App.state.pieces.map(p => [p.id, p]));
    },

    shape(piece)
    {
        return Geo.shape(this.def(piece.ref));
    },

    port(id, index)
    {
        const p = this.piece(id);
        return Geo.apply(p, this.shape(p).ports[index]);
    },

    next_id()
    {
        return App.state.next++;
    },

    // ---- stock ----

    used(ref)
    {
        const s = App.state, def = this.def(ref);
        if (def?.kind === 'insulator')
            return 2 * s.joints.filter(j => j.iso === ref).length;
        return s.pieces.filter(p => p.ref === ref).length +
               s.equips.filter(e => e.ref === ref).length +
               s.trains.flatMap(t => t.cars).filter(c => c === ref).length;
    },

    left(ref)
    {
        const stock = this.def(ref).stock;
        return stock === null || stock === undefined || stock === ''
            ? Infinity : stock - this.used(ref);
    },

    // place restante, moteurs compris pour les feux
    room(ref)
    {
        const left = this.left(ref);
        return this.def(ref).kind === 'signal'
            ? Math.min(left, Wiring.signal_room(ref)) : left;
    },

    // ---- jonctions ----

    joint_at(id, port)
    {
        return App.state.joints.find(j =>
            (j.a === id && j.pa === port) || (j.b === id && j.pb === port));
    },

    joint_gap(joint)
    {
        return joint.iso ? this.def(joint.iso)?.gap || 0 : 0;
    },

    is_free(id, port)
    {
        const p = this.piece(id);
        return !!p && port < this.shape(p).ports.length &&
               !this.joint_at(id, port);
    },

    free_ends()
    {
        const taken = new Set();
        for (const j of App.state.joints)
            taken.add(j.a + ':' + j.pa).add(j.b + ':' + j.pb);
        const out = [];
        for (const p of App.state.pieces)
            this.shape(p).ports.forEach((port, i) =>
            {
                if (!taken.has(p.id + ':' + i))
                    out.push({ id: p.id, port: i, ...Geo.apply(p, port) });
            });
        return out;
    },

    // rails relies a un rail, dans l'ordre de parcours
    component(id)
    {
        const near = new Map();
        for (const j of App.state.joints)
        {
            near.set(j.a, [...near.get(j.a) || [], j.b]);
            near.set(j.b, [...near.get(j.b) || [], j.a]);
        }
        const seen = new Set([id]);
        for (const cur of seen)
            for (const next of near.get(cur) || []) seen.add(next);
        return seen;
    },

    join(a, pa, b, pb, iso = null)
    {
        const joint = { id: this.next_id(), a, pa, b, pb, iso };
        App.state.joints.push(joint);
        return joint;
    },

    detach(ids)
    {
        const set = new Set(ids);
        App.state.joints = App.state.joints.filter(
            j => set.has(j.a) === set.has(j.b));
    },

    // ---- pose des rails ----

    // pose qui colle l'extremite port sur la cible
    pose_on(ref, port, target)
    {
        const p = Geo.shape(this.def(ref)).ports[port];
        const pose = { x: 0, y: 0, a: Geo.wrap(target.a + Math.PI - p.a) };
        const q = Geo.apply(pose, p);
        pose.x = target.x - q.x;
        pose.y = target.y - q.y;
        return pose;
    },

    add_piece(ref, pose)
    {
        if (this.left(ref) <= 0)
        {
            App.toast(`Plus de ${ref} en stock.`, 'warn');
            return null;
        }
        const piece = { id: this.next_id(), ref, x: pose.x, y: pose.y,
                        a: pose.a, locked: false, label: '' };
        App.state.pieces.push(piece);
        return piece;
    },

    // ajoute un rail au bout de end { id, port }
    append(ref, port, end)
    {
        const target = this.port(end.id, end.port);
        const piece = this.add_piece(ref, this.pose_on(ref, port, target));
        if (piece) this.join(end.id, end.port, piece.id, port);
        return piece;
    },

    // extremite suivante apres une pose
    follow(piece, port)
    {
        const paths = this.shape(piece).paths;
        const path = paths.find(p => p.from === port || p.to === port);
        const next = path.from === port ? path.to : path.from;
        App.active = this.is_free(piece.id, next)
            ? { id: piece.id, port: next } : null;
    },

    remove(sel)
    {
        const s = App.state, gone = { piece: new Set(), equip: new Set() };
        for (const e of sel)
        {
            if (e.type === 'joint')
            {
                const j = this.joint(e.id);
                if (j?.iso) this.insulate(j, null);
                else s.joints = s.joints.filter(o => o.id !== e.id);
            }
            else gone[e.type].add(e.id);
        }
        s.pieces = s.pieces.filter(p => !gone.piece.has(p.id));
        s.joints = s.joints.filter(
            j => !gone.piece.has(j.a) && !gone.piece.has(j.b));
        s.equips = s.equips.filter(e => !gone.equip.has(e.id) &&
            !(e.piece && gone.piece.has(e.piece)));
        for (const e of s.equips)
            if (e.feed && gone.piece.has(e.feed.piece)) e.feed = null;
        this.sync_auto();
    },

    // pivote un rail en bout de voie sur son autre extremite
    flip(piece)
    {
        const joints = App.state.joints.filter(
            j => j.a === piece.id || j.b === piece.id);
        if (joints.length !== 1) return false;
        const j = joints[0], mine = j.a === piece.id ? 'a' : 'b';
        const other = mine === 'a' ? 'b' : 'a';
        const count = this.shape(piece).ports.length;
        const port = (j['p' + mine] + 1) % count;
        const target = this.port(j[other], j['p' + other]);
        const gap = this.joint_gap(j);
        target.x += gap * Math.cos(target.a);
        target.y += gap * Math.sin(target.a);
        Object.assign(piece, this.pose_on(piece.ref, port, target));
        j['p' + mine] = port;
        this.follow(piece, port);
        return true;
    },

    rotate(ids, angle, center)
    {
        const c = Math.cos(angle), s = Math.sin(angle);
        for (const p of App.state.pieces)
        {
            if (!ids.has(p.id)) continue;
            const dx = p.x - center.x, dy = p.y - center.y;
            p.x = center.x + c * dx - s * dy;
            p.y = center.y + s * dx + c * dy;
            p.a = Geo.wrap(p.a + angle);
        }
    },

    snapshot(ids)
    {
        return App.state.pieces.filter(p => ids.has(p.id))
            .map(p => [p.id, p.x, p.y, p.a]);
    },

    restore(poses)
    {
        const map = this.piece_map();
        for (const [id, x, y, a] of poses)
            Object.assign(map.get(id), { x, y, a });
    },

    // ---- fermeture ----

    // paires d'extremites qui se font face
    facing(limit)
    {
        const ends = this.free_ends(), out = [];
        const max = Geo.rad(App.state.settings.close_angle);
        for (let i = 0; i < ends.length; i++)
            for (let j = i + 1; j < ends.length; j++)
            {
                const p = ends[i], q = ends[j];
                const dist = Math.hypot(p.x - q.x, p.y - q.y);
                const turn = Math.abs(Geo.wrap(p.a - q.a - Math.PI));
                if (p.id !== q.id && dist <= limit && turn <= max)
                    out.push({ p, q, dist, turn });
            }
        return out.sort((a, b) => a.dist - b.dist);
    },

    // effort necessaire pour fermer, sans rien modifier
    test_closure(p, q)
    {
        const ids = this.component(p.id), saved = this.snapshot(ids);
        const next = App.state.next;
        this.join(p.id, p.port, q.id, q.port);
        const effort = Solver.solve(ids);
        App.state.joints.pop();
        App.state.next = next;
        this.restore(saved);
        return effort;
    },

    close(p, q)
    {
        this.join(p.id, p.port, q.id, q.port);
        return Solver.solve(this.component(p.id));
    },

    // relie ce qui peut l'etre ; renvoie le nombre de fermetures
    auto_close(moved = null)
    {
        const set = App.state.settings;
        let count = 0;
        for (const { p, q, dist } of this.facing(set.close_dist))
        {
            if (!this.is_free(p.id, p.port) || !this.is_free(q.id, q.port))
                continue;
            const ids = this.component(p.id);
            if (!ids.has(q.id))
            {
                // deux morceaux separes : le morceau bouge vient se coller
                if (!moved || dist > set.snap_dist) continue;
                const mine = moved.has(p.id) ? p : moved.has(q.id) ? q : null;
                if (!mine) continue;
                const fix = mine === p ? q : p;
                const group = this.component(mine.id);
                if (this.stuck(group)) continue;
                this.align(group, mine, fix);
                this.join(fix.id, fix.port, mine.id, mine.port);
                count++;
                continue;
            }
            const effort = this.test_closure(p, q);
            if (effort.value * 100 > set.auto_effort) continue;
            this.close(p, q);
            count++;
            if (dist > 0.5)
                App.toast(`Boucle fermée : ${dist.toFixed(0)} mm répartis, ` +
                    `${effort.angle.toFixed(2)}° max par joint.`, 'ok');
        }
        return count;
    },

    // fermetures laissees au choix de l'utilisateur
    find_closures()
    {
        const out = [];
        for (const { p, q, dist } of this.facing(App.state.settings.close_dist))
            if (this.component(p.id).has(q.id))
                out.push({ p, q, dist, effort: this.test_closure(p, q) });
        return out;
    },

    // deplace un groupe pour que mine touche fix
    align(group, mine, fix)
    {
        const from = this.port(mine.id, mine.port);
        const to = this.port(fix.id, fix.port);
        this.rotate(group, Geo.wrap(to.a + Math.PI - from.a), from);
        for (const p of App.state.pieces)
            if (group.has(p.id))
            {
                p.x += to.x - from.x;
                p.y += to.y - from.y;
            }
    },

    stuck(ids)
    {
        return App.state.pieces.some(p => ids.has(p.id) && p.locked);
    },

    // pose ou retire un isolant ; l'epaisseur est absorbee par le circuit
    insulate(joint, ref)
    {
        const ids = this.component(joint.a), saved = this.snapshot(ids);
        const old = joint.iso;
        if (ref && ref !== old && this.left(ref) < 2)
        {
            App.toast('Il faut 2 isolants par joint, stock insuffisant.',
                      'warn');
            return false;
        }
        joint.iso = ref;
        const effort = Solver.solve(ids);
        if (effort.value <= 1)
        {
            if (ref && !old) this.auto_detect({ joint: joint.id });
            return true;
        }
        joint.iso = old;
        this.restore(saved);
        App.toast(`Isolant refusé : il écarte les rails de ` +
            `${this.def(ref || old).gap} mm et la boucle demanderait ` +
            `${effort.angle.toFixed(1)}° par joint.`, 'error');
        return false;
    },

    // ---- equipements ----

    // chemin de rail le plus proche : { piece, path, s, side, dist }
    nearest(x, y, filter = null)
    {
        let best = null;
        for (const p of App.state.pieces)
        {
            const shape = this.shape(p);
            if (filter && !filter(p)) continue;
            shape.paths.forEach((path, index) =>
            {
                const n = Math.ceil(path.len / 5);
                for (let i = 0; i <= n; i++)
                {
                    const s = path.len * i / n;
                    const q = Geo.apply(p, Geo.along(path, s));
                    const dist = Math.hypot(q.x - x, q.y - y);
                    if (best && dist >= best.dist) continue;
                    const cross = Math.cos(q.a) * (y - q.y) -
                                  Math.sin(q.a) * (x - q.x);
                    best = { piece: p.id, path: index, s, dist,
                             side: cross < 0 ? 'left' : 'right' };
                }
            });
        }
        return best;
    },

    // position d'un equipement dans le plan
    equip_pose(e)
    {
        const def = this.def(e.ref);
        if (!e.piece) return ({ x: e.x, y: e.y, a: e.a });
        const p = this.piece(e.piece), shape = this.shape(p);
        const path = shape.paths[Math.min(e.path || 0,
                                          shape.paths.length - 1)];
        const at = Geo.apply(p, Geo.along(path, e.s));
        const half = App.state.settings.track_width / 2;
        const sign = e.side === 'left' ? -1 : 1;
        let off = 0;
        if (this.is_drive(e)) off = half + def.h / 2;
        if (def.kind === 'signal') off = half +
            App.state.settings.signal_gap;
        return ({
            x: at.x - Math.sin(at.a) * off * sign,
            y: at.y + Math.cos(at.a) * off * sign,
            a: at.a + (e.back ? Math.PI : 0)
        });
    },

    size(e)
    {
        const def = this.def(e.ref);
        return ({ w: e.w || def.w, h: e.h || def.h });
    },

    // prepare un equipement au point donne, null si impossible
    fit_equip(ref, x, y, max = 250)
    {
        const def = this.def(ref);
        if (def.kind === 'insulator') return null;
        const base = { ref, label: '' };
        if (this.is_drive(base))
        {
            const near = this.nearest(x, y,
                p => this.def(p.ref).shape === 'turnout');
            // un moteur seul sert a commander des feux
            if (!near || near.dist > Math.min(max, 250))
                return def.kind === 'motor' ? { ...base, x, y, a: 0 } : null;
            const len = this.def(this.piece(near.piece).ref).length;
            return ({ ...base, piece: near.piece, path: 0,
                      s: Math.min(70, len / 2), side: near.side });
        }
        if (def.kind === 'signal' || def.kind === 'detector' || def.on_track)
        {
            const near = this.nearest(x, y);
            if (!near || near.dist > max) return null;
            return ({ ...base, piece: near.piece, path: near.path, s: near.s,
                      side: near.side, back: near.side === 'right' });
        }
        return ({ ...base, x, y, a: 0 });
    },

    add_equip(e)
    {
        const def = this.def(e.ref);
        const old = this.is_drive(e) && this.drive_of(e.piece);
        if (old && old.ref === e.ref)
        {
            old.side = e.side;
            return old;
        }
        if (this.room(e.ref) <= 0)
        {
            App.toast(this.refusal(def), 'warn');
            return null;
        }
        if (old) this.drop_equips([old.id]);
        const equip = { id: this.next_id(), ...e };
        App.state.equips.push(equip);
        if (def.kind === 'signal') this.auto_detect({ equip: equip.id });
        if (def.kind === 'module') this.feed_nearest(equip);
        return equip;
    },

    refusal(def)
    {
        if (def.kind === 'signal' && this.left(def.ref) > 0)
            return `Pas assez de moteurs : chacun commande ` +
                `${def.per_motor} × ${def.name}. Pose un moteur de plus.`;
        if (def.kind === 'motor')
            return 'Plus de moteur libre. Passe un aiguillage en manuel ' +
                   'pour en récupérer un.';
        return `Plus de « ${def.name} » en stock.`;
    },

    // moteur ou boitier manuel
    is_drive(e)
    {
        return ['motor', 'manual'].includes(this.def(e.ref).kind);
    },

    drive_of(piece)
    {
        return piece && App.state.equips.find(
            e => e.piece === piece && this.is_drive(e));
    },

    drop_equips(ids)
    {
        App.state.equips = App.state.equips.filter(e => !ids.includes(e.id));
    },

    // remplace la commande d'un aiguillage, garde le cote et le nom
    swap_drive(e)
    {
        const kind = this.def(e.ref).kind === 'motor' ? 'manual' : 'motor';
        const def = App.state.catalog.equips.find(d => d.kind === kind);
        if (!def || this.left(def.ref) <= 0)
        {
            App.toast(def ? this.refusal(def) : 'Absent du catalogue.',
                      'warn');
            return false;
        }
        e.ref = def.ref;
        return true;
    },

    // le feu est a gauche dans son sens de marche
    is_left(e)
    {
        return (e.side === 'left') !== !!e.back;
    },

    // ---- detecteurs automatiques ----

    // recule de dist le long de la voie ; way : 1 ou -1
    walk({ piece, path, s }, way, dist)
    {
        for (let turn = 0; turn < 50; turn++)
        {
            const { paths } = this.shape(this.piece(piece)), cur = paths[path];
            const next = s + way * dist;
            if (next >= 0 && next <= cur.len)
                return ({ piece, path, s: next });
            dist = way > 0 ? next - cur.len : -next;
            const port = way > 0 ? cur.to : cur.from;
            const j = this.joint_at(piece, port);
            if (!j) return ({ piece, path, s: way > 0 ? cur.len : 0 });
            const first = j.a === piece && j.pa === port;
            piece = first ? j.b : j.a;
            const enter = first ? j.pb : j.pa;
            const list = this.shape(this.piece(piece)).paths;
            path = list.findIndex(p => p.from === enter || p.to === enter);
            way = list[path].from === enter ? 1 : -1;
            s = way > 0 ? 0 : list[path].len;
        }
        return ({ piece, path, s });
    },

    // place d'un detecteur lie a un joint ou a un feu
    auto_spot({ joint, equip })
    {
        if (joint)
        {
            const j = this.joint(joint);
            if (!j?.iso) return null;
            const { paths } = this.shape(this.piece(j.a));
            const path = paths.findIndex(
                p => p.from === j.pa || p.to === j.pa);
            return ({ piece: j.a, path,
                      s: paths[path].to === j.pa ? paths[path].len : 0 });
        }
        const e = this.equip(equip);
        return e?.piece ? this.walk(e, e.back ? 1 : -1,
            App.state.settings.signal_detect) : null;
    },

    auto_detect(of)
    {
        const s = App.state;
        const list = s.catalog.equips.filter(d => d.kind === 'detector');
        // une paire aux isolants, un seul devant un feu
        const def = list.find(d => (d.count > 1) === !!of.joint) || list[0];
        const spot = this.auto_spot(of);
        if (!s.settings.auto_detectors || !def || !spot ||
            this.left(def.ref) <= 0) return;
        const e = { id: this.next_id(), ref: def.ref, label: '', side: 'left',
                    back: false, of, ...spot };
        const at = this.equip_pose(e);
        // un detecteur deja en place sur la meme voie suffit
        if (s.equips.some(o =>
        {
            if (this.def(o.ref).kind !== 'detector') return false;
            const q = this.equip_pose(o);
            return Math.hypot(q.x - at.x, q.y - at.y) < 100 &&
                   Math.abs(Math.sin(q.a - at.a)) < 0.3;
        })) return;
        s.equips.push(e);
    },

    // les detecteurs automatiques suivent leur feu ou leur isolant
    sync_auto()
    {
        const gone = [];
        for (const e of App.state.equips)
        {
            if (!e.of) continue;
            const spot = this.auto_spot(e.of);
            if (spot) Object.assign(e, spot);
            else gone.push(e.id);
        }
        if (gone.length) this.drop_equips(gone);
        const ids = new Set(App.state.equips.map(e => e.id));
        for (const e of App.state.equips)
            if (e.host && !ids.has(e.host)) e.host = null;
    },

    // branche un module sur la voie la plus proche
    feed_nearest(equip)
    {
        const near = this.nearest(equip.x, equip.y);
        equip.feed = near
            ? { piece: near.piece, path: near.path, s: near.s } : null;
    }
};
