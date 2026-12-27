// Circulation des trains. En marche libre : vitesse propre et aiguillages
// au hasard. En marche pilotee (Drive) : le materiel simule decide.
// Un train suit une route, liste de troncons de la queue vers la tete :
// { id, path, way, base, len } ; len comprend l'ecart d'un isolant.
// App.state.trains garde le reglage, Trains.live la position courante.

const Trains = {
    live: new Map(),     // id du train : { route, head, v }
    coupling: 35,        // espace entre deux vehicules
    accel: 350,          // mm/s2
    paused: false,

    train(id)
    {
        return App.state.trains.find(t => t.id === id);
    },

    cars(t)
    {
        return t.cars.map(ref => Model.def(ref)).filter(Boolean);
    },

    length(t)
    {
        const cars = this.cars(t);
        return cars.reduce((n, c) => n + c.w, 0) +
               Math.max(0, cars.length - 1) * this.coupling;
    },

    longest()
    {
        return Math.max(0, ...App.state.trains.map(t => this.length(t)));
    },

    // ---- route ----

    seg(id, path, way)
    {
        const base = Model.shape(Model.piece(id)).paths[path].len;
        return ({ id, path, way, base, len: base });
    },

    // troncon voisin, tire au sort aux aiguillages ; ahead : vers l'avant
    beyond(seg, ahead)
    {
        const path = Model.shape(Model.piece(seg.id)).paths[seg.path];
        const port = (seg.way > 0) === ahead ? path.to : path.from;
        const j = Model.joint_at(seg.id, port);
        if (!j) return null;
        const first = j.a === seg.id && j.pa === port;
        const id = first ? j.b : j.a, enter = first ? j.pb : j.pa;
        const choices = [];
        Model.shape(Model.piece(id)).paths.forEach((p, i) =>
        {
            if (p.from === enter) choices.push([i, ahead ? 1 : -1]);
            if (p.to === enter) choices.push([i, ahead ? -1 : 1]);
        });
        const pick = Drive.on && choices.length > 1
            ? choices[Hardware.is_straight(id) ? 0 : 1]
            : choices[Math.floor(Math.random() * choices.length)];
        if (!Drive.on && Model.def(Model.piece(id).ref).shape === 'turnout')
            Points.taken.set(id, pick[0]);
        return ({ seg: this.seg(id, ...pick), gap: Model.joint_gap(j) });
    },

    total(run)
    {
        return run.route.reduce((n, s) => n + s.len, 0);
    },

    grow_front(run)
    {
        const last = run.route.at(-1), next = this.beyond(last, true);
        if (!next) return false;
        last.len = last.base + next.gap;
        run.route.push(next.seg);
        return true;
    },

    grow_back(run)
    {
        const next = this.beyond(run.route[0], false);
        if (!next) return false;
        next.seg.len += next.gap;
        run.route.unshift(next.seg);
        run.head += next.seg.len;
        return true;
    },

    // pose la tete a s mm du bout from du chemin ; null si trop court
    settle(t, { piece, path, s, way = 1 })
    {
        const seg = this.seg(piece, path, way), size = this.length(t);
        const run = { route: [seg], head: way > 0 ? s : seg.base - s, v: 0 };
        while (run.head < size && this.grow_back(run));
        // en bout de voie : avance jusqu'a tenir en entier
        if (run.head < size) run.head = size;
        while (run.head > this.total(run))
            if (!this.grow_front(run)) return null;
        return run;
    },

    // la route existe-t-elle encore apres une modification
    valid(run)
    {
        const same = (seg, i) =>
        {
            const p = Model.piece(seg.id);
            const path = p && Model.shape(p).paths[seg.path];
            if (!path || Math.abs(path.len - seg.base) > 0.01) return false;
            const next = run.route[i + 1];
            if (!next) return true;
            const j = Model.joint_at(seg.id, seg.way > 0 ? path.to
                                                         : path.from);
            return !!j && (j.a === next.id || j.b === next.id) &&
                Math.abs(seg.base + Model.joint_gap(j) - seg.len) < 0.01;
        };
        return run.route.every(same);
    },

    // point de la route a d mm de la queue de la route
    spot(run, d)
    {
        let i = 0;
        while (i < run.route.length - 1 && d > run.route[i].len)
            d -= run.route[i++].len;
        const seg = run.route[i];
        return ({ seg, s: seg.way > 0 ? d : seg.base - d });
    },

    pose(run, d, pieces)
    {
        const { seg, s } = this.spot(run, d), p = pieces.get(seg.id);
        const q = Geo.apply(p, Geo.along(Model.shape(p).paths[seg.path], s));
        if (seg.way < 0) q.a += Math.PI;
        return q;
    },

    // position de chaque vehicule, porte par ses deux essieux
    layout(t, run, pieces = Model.piece_map())
    {
        let front = run.head;
        return this.cars(t).map(def =>
        {
            const mid = front - def.w / 2, half = (def.base || def.w / 2) / 2;
            front -= def.w + this.coupling;
            const a = this.pose(run, mid + half, pieces);
            const b = this.pose(run, mid - half, pieces);
            return ({ def, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2,
                      a: Math.atan2(a.y - b.y, a.x - b.x) });
        });
    },

    // ---- placement ----

    // meilleur endroit libre : le plus loin des autres trains
    find(t)
    {
        const pieces = Model.piece_map(), others = [];
        for (const [id, run] of this.live)
            if (id !== t.id && this.train(id))
                others.push(...this.layout(this.train(id), run, pieces));
        let best = null, score = -1;
        for (const p of App.state.pieces)
        {
            const at = { piece: p.id, path: 0, way: 1,
                         s: Model.shape(p).paths[0].len };
            const run = this.settle(t, at);
            if (!run) continue;
            const cars = this.layout(t, run, pieces);
            const near = Math.min(1e6, ...cars.flatMap(a => others.map(
                b => Math.hypot(a.x - b.x, a.y - b.y))));
            if (near > score) [best, score] = [run, near];
        }
        return best;
    },

    // memorise la tete pour les sauvegardes
    note(t, run)
    {
        const { seg, s } = this.spot(run, run.head);
        t.at = { piece: seg.id, path: seg.path, way: seg.way, s };
    },

    // garde les trains sur leurs rails apres chaque modification
    sync()
    {
        const ids = new Set(App.state.trains.map(t => t.id));
        for (const id of this.live.keys())
            if (!ids.has(id)) this.live.delete(id);
        for (const t of App.state.trains)
        {
            let run = this.live.get(t.id);
            const key = t.cars.join();
            if (run && this.valid(run) && run.key === key) continue;
            if (run && this.valid(run)) this.note(t, run);
            const v = run?.v || 0, p = t.at && Model.piece(t.at.piece);
            const path = p && Model.shape(p).paths[t.at.path];
            run = path && this.settle(t, { ...t.at,
                s: Math.max(0, Math.min(path.len, t.at.s)) }) || this.find(t);
            if (!run)
            {
                this.live.delete(t.id);
                continue;
            }
            Object.assign(run, { v, key });
            this.live.set(t.id, run);
            this.note(t, run);
        }
    },

    add(name, cars, speed = 0)
    {
        const t = { id: Model.next_id(), name, cars: [...cars], speed,
                    dir: 1, at: null };
        App.state.trains.push(t);
        return t;
    },

    // trains du catalogue qui tiennent sur le circuit
    add_presets()
    {
        for (const p of CONFIG.trains)
        {
            if (p.cars.some(ref => !Model.def(ref))) continue;
            const t = this.add(p.name, p.cars, p.speed);
            const run = this.find(t);
            if (!run)
            {
                App.state.trains.pop();
                continue;
            }
            run.key = t.cars.join();
            this.live.set(t.id, run);
            this.note(t, run);
        }
    },

    // ---- mouvement ----

    // avance d'un pas ; renvoie true si le train bouge
    step(t, run, dt)
    {
        const goal = this.paused ? 0 : Drive.on ? Drive.goal(t, run)
                                                : t.dir * t.speed;
        const most = this.accel * dt;
        run.v += Math.max(-most, Math.min(most, goal - run.v));
        if (!run.v) return false;
        run.head += run.v * dt;
        const size = this.length(t);
        let end = false;
        while (run.head > this.total(run))
            if (!this.grow_front(run))
            {
                run.head = this.total(run);
                end = run.v > 0;
                break;
            }
        while (run.head - size < 0)
            if (!this.grow_back(run))
            {
                run.head = size;
                end = run.v < 0;
                break;
            }
        // oublie la route deja quittee
        while (run.route.length > 1 && run.head - size > run.route[0].len)
            run.head -= run.route.shift().len;
        while (run.route.length > 1 &&
               run.head < this.total(run) - run.route.at(-1).len)
            run.route.pop();
        if (end)
        {
            // voie en impasse : le train repart dans l'autre sens,
            // sauf si c'est l'alimentation qui commande
            run.v = 0;
            if (Drive.on) return true;
            t.dir = -t.dir;
            App.emit('train', t);
        }
        return true;
    }
};
