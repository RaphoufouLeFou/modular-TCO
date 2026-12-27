// Aiguillages mobiles en 3D : lames, tringle, bras du servo et levier.

const PointsSolid = {
    parts: [],

    // lame effilee, avec son talon a l'origine du groupe
    blade(path, side)
    {
        const set = App.state.settings, n = 8, rings = [];
        const { first, last } = Points;
        const base = set.tie_height, h = set.rail_height;
        for (let i = 0; i <= n; i++)
        {
            const f = i / n;
            const q = Geo.along(path, first + (last - first) * f);
            const off = side * set.gauge / 2;
            // la pointe est fine et un peu plus basse que le rail
            const w = .8 + 1.2 * Math.min(1, f * 1.6), top = h - .5 * (1 - f);
            rings.push([[-w * 1.6, 1], [-w, h * .3], [-w, top], [w, top],
                        [w, h * .3], [w * 1.6, 1]].map(([z, y]) =>
                [q.x - Math.sin(q.a) * (off + z), base + y,
                 q.y + Math.cos(q.a) * (off + z)]));
        }
        const pos = [];
        for (let i = 0; i < n; i++)
            for (let j = 0; j < 5; j++)
            {
                const [a, d] = [rings[i][j], rings[i][j + 1]];
                const [b, c] = [rings[i + 1][j], rings[i + 1][j + 1]];
                pos.push(...a, ...d, ...c, ...a, ...c, ...b);
            }
        const [a, b, c, d, e, f] = rings[0];
        pos.push(...a, ...b, ...e, ...a, ...e, ...f, ...b, ...c, ...d,
                 ...b, ...d, ...e);
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        geo.computeVertexNormals();
        const heel = Geo.along(path, last), group = new THREE.Group();
        const x = heel.x - Math.sin(heel.a) * side * set.gauge / 2;
        const z = heel.y + Math.cos(heel.a) * side * set.gauge / 2;
        geo.translate(-x, 0, -z);
        Forge.add(group, geo, '#d0a552', { shine: 60 });
        group.position.set(x, 0, z);
        return group;
    },

    build()
    {
        const out = new THREE.Group(), set = App.state.settings;
        this.parts = [];
        for (const p of Points.list())
        {
            const group = new THREE.Group(), drive = Model.drive_of(p.id);
            group.position.set(p.x, 0, p.y);
            group.rotation.y = -p.a;
            const blades = Points.blades(Model.shape(p)).map(b =>
            {
                const mesh = this.blade(b.path, b.side);
                group.add(mesh);
                return { mesh, shift: b.shift };
            });
            // tringle entre les lames, jusqu'au moteur s'il y en a un
            const bar = new THREE.Group(), x = Points.first + 9;
            const y = set.tie_height - 4, inner = set.gauge / 2 + 2;
            const side = !drive ? 0 : drive.side === 'left' ? -1 : 1;
            const far = side * (set.track_width / 2 + 6);
            const [from, to] = [Math.min(-inner, far), Math.max(inner, far)];
            Forge.box(bar, '#30343a', [x, y, (from + to) / 2],
                      [5, 4.6, to - from]);
            group.add(bar);
            const part = { id: p.id, blades, bar,
                           shift: blades[0].shift };
            if (drive) this.arm(group, part, drive, side, x);
            this.parts.push(part);
            out.add(group);
        }
        this.seen = -1;
        this.update();
        return out;
    },

    // bras du servo sur le moteur, ou levier du boitier
    arm(group, part, drive, side, x)
    {
        const def = Model.def(drive.ref), z = Things.z(def, 20);
        const mid = side * (App.state.settings.track_width / 2 + def.h / 2);
        const arm = new THREE.Group();
        if (def.kind === 'motor')
        {
            arm.position.set(drive.s - def.w * .28, z + 1, mid);
            Forge.rod(arm, '#f1f3f5', [0, 0, 0], 5, 4);
            Forge.box(arm, '#f1f3f5', [-8, 1, 0], [18, 2.5, 5]);
            // axe a 7 mm : 72 degres de servo font les 8 mm des lames
            Forge.rod(arm, '#30343a', [-7, 3, 0], 1.4, 2);
            const way = Math.sign(part.shift(1) - part.shift(0));
            part.swing = t => arm.rotation.y = way * (t - .5) * 1.25;
        }
        else
        {
            arm.position.set(drive.s, z, mid);
            Forge.beam(arm, '#e9ecef', [0, 0, 0], [0, 26, 0], 6);
            Forge.ball(arm, '#c92a2a', [0, 28, 0], [7, 7, 7]);
            part.swing = t => arm.rotation.z = (t - .5) * 1.1;
        }
        group.add(arm);
    },

    // place tout selon la position des lames
    update()
    {
        if (this.seen === Points.version) return;
        this.seen = Points.version;
        const reach = Points.last - Points.first;
        for (const p of this.parts)
        {
            const t = Points.at(p.id);
            // la pointe est derriere le talon : angle inverse
            for (const b of p.blades)
                b.mesh.rotation.y = Math.atan2(b.shift(t), reach);
            p.bar.position.z = p.shift(t);
            p.swing?.(t);
        }
    }
};
