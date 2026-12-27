// Marche pilotee : le code C++ commande les cartes, les cartes font rouler
// les trains, les trains declenchent les detecteurs.

const Drive = {
    on: false,
    top: 300,            // vitesse par defaut a pleine puissance, mm/s
    touching: new Set(), // trains en contact, pour ne prevenir qu'une fois

    async start()
    {
        if (this.on) return;
        this.on = true;
        Hardware.reset();
        App.emit('drive', true);
        await Backend.start();
        Rolling.wake();
    },

    stop()
    {
        if (!this.on) return;
        this.on = false;
        Backend.stop();
        this.touching.clear();
        App.emit('drive', false);
        Rolling.wake();
    },

    toggle()
    {
        if (this.on) this.stop();
        else this.start();
    },

    // vitesse du train a pleine puissance
    limit: t => t.top ?? (t.speed || Drive.top),

    // vehicule qui prend le courant : la premiere loco, sinon la tete
    loco(t)
    {
        const cars = Trains.cars(t);
        const n = Math.max(0, cars.findIndex(
            c => ['diesel', 'sncf'].includes(c.look)));
        return cars.slice(0, n).reduce((s, c) => s + c.w + Trains.coupling,
                                       (cars[n]?.w || 0) / 2);
    },

    // vitesse voulue : niveau et polarite de la zone sous la loco
    goal(t, run)
    {
        const { seg } = Trains.spot(run, run.head - this.loco(t));
        const { module, way } = App.report.electric.drive(seg.id, seg.path);
        const board = module && Hardware.boards.get(module.port);
        if (!board?.level) return 0;
        return board.level / Hardware.full * this.limit(t) * way * seg.way;
    },

    // une image : materiel, detecteurs, puis code C++
    step(dt)
    {
        if (!this.on || Trains.paused) return;
        Hardware.step(dt * 1000);
        this.sense();
        Backend.tick(Hardware.now);
    },

    // occupation des zones et capteurs infrarouges
    sense()
    {
        const cars = [], busy = new Set(), pieces = Model.piece_map();
        const { electric, wiring } = App.report;
        for (const t of App.state.trains)
        {
            const run = Trains.live.get(t.id);
            if (!run) continue;
            let front = run.head;
            Trains.layout(t, run, pieces).forEach(p =>
            {
                const { w } = p.def, half = (p.def.base || w / 2) / 2;
                for (const s of [-half, half])
                {
                    const { seg } = Trains.spot(run, front - w / 2 + s);
                    const path = Model.shape(pieces.get(seg.id))
                        .paths[seg.path];
                    busy.add(electric.zone_at(seg.id, path.from));
                }
                front -= w + Trains.coupling;
                cars.push({ ...p, train: t,
                            cos: Math.cos(p.a), sin: Math.sin(p.a) });
            });
        }
        const over = (x, y) => cars.some(c =>
        {
            const dx = x - c.x, dy = y - c.y;
            return Math.abs(dx * c.cos + dy * c.sin) < c.def.w / 2 &&
                   Math.abs(dy * c.cos - dx * c.sin) < 25;
        });
        const set = (box, key, value) =>
        {
            if (!!box[key] === value) return;
            box[key] = value;
            Hardware.version++;
        };
        for (const zone of electric.zones)
            for (const m of zone.modules)
            {
                const board = Hardware.boards.get(m.port);
                if (board) set(board, 'occupied', busy.has(zone));
            }
        for (const e of App.state.equips)
        {
            if (!Number.isInteger(e.sensor)) continue;
            const board = Hardware.board_of(wiring.host.get(e.id));
            if (!board) continue;
            this.spots(e).forEach((p, i) =>
                set(board.sensors, e.sensor + i, over(p.x, p.y)));
        }
        this.collide(cars);
    },

    // position de chaque capteur d'un detecteur, dans l'ordre des numeros
    spots(e)
    {
        const def = Model.def(e.ref), n = def.count || 1;
        const at = Model.equip_pose(e);
        return Array.from({ length: n }, (_, i) =>
        {
            const d = (i - (n - 1) / 2) * (def.spacing || 0);
            return ({ x: at.x + Math.cos(at.a) * d,
                      y: at.y + Math.sin(at.a) * d });
        });
    },

    // previent quand deux trains se touchent, sans les arreter
    collide(cars)
    {
        const now = new Set();
        const ends = c => [-1, 0, 1].map(s => [c.x + c.cos * c.def.w * s * .42,
                                               c.y + c.sin * c.def.w * s *
                                               .42]);
        cars.forEach((a, i) =>
        {
            for (const b of cars.slice(i + 1))
            {
                if (a.train === b.train || Math.hypot(a.x - b.x, a.y - b.y) >
                    (a.def.w + b.def.w) / 2) continue;
                if (ends(a).some(p => ends(b).some(
                    q => Math.hypot(p[0] - q[0], p[1] - q[1]) < 85)))
                    now.add([a.train.id, b.train.id].sort().join());
            }
        });
        for (const key of now)
        {
            if (this.touching.has(key)) continue;
            const names = key.split(',').map(id => Trains.train(+id).name);
            Hardware.note(`collision : ${names.join(' et ')}`, 'warn');
            App.toast(`Collision : ${names.join(' et ')}.`, 'warn');
        }
        this.touching = now;
    }
};
