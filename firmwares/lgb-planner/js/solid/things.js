// Equipements et decor en volume. Une fonction par type ou par aspect.
// Chaque fonction remplit un groupe pose au sol ; +x suit la voie.

const Things = {
    // hauteur du catalogue ou valeur de secours
    z: (def, other) => def.z > 0 ? def.z : other,

    kinds: {
        motor(g, def, w, h)
        {
            const z = Things.z(def, 20);
            Forge.box(g, def.color, [0, 0, 0], [w, z, h]);
            Forge.box(g, '#5b6169', [0, z, 0], [w * .8, 1.5, h * .6]);
        },

        manual(g, def, w, h)
        {
            const z = Things.z(def, 20);
            Forge.box(g, def.color, [0, 0, 0], [w, z, h]);
            // le levier est dans points.js
        },

        module(g, def, w, h)
        {
            const z = Things.z(def, 20);
            Forge.box(g, def.color, [0, 0, 0], [w, z, h]);
            Forge.box(g, '#d8f5dd', [0, z, 0], [w * .7, 1.5, h * .7]);
            Forge.rod(g, '#69db7c', [w * .25, z + 1, h * .25], 4, 3, 'y',
                      { glow: true });
        },

        detector(g, def, w, h)
        {
            const n = def.count || 1, z = Things.z(def, 15);
            for (let i = 0; i < n; i++)
            {
                const x = (i - (n - 1) / 2) * (def.spacing || 0);
                Forge.box(g, def.color, [x, 1, 0], [w, z - 1, h]);
                for (const s of [-1, 1])
                    Forge.rod(g, '#111111', [x, z, s * h * .22], 3, 1.5);
            }
        },

        // feu SNCF : volumes du modele imprime, poses en lot par glow()
        signal(g, def, w, h, equip)
        {
            const big = def.per_motor === 1, full = big ? 220 : 204;
            const spot = new THREE.Object3D();
            spot.name = 'signal';
            spot.scale.setScalar(Things.z(def, full) / full);
            spot.userData = { equip, big };
            g.add(spot);
        }
    },

    // lampes : numero dans light_signal.cpp, puis place sur le modele.
    // Le fil rouge allume les deux rouges, le blanc est a cote de la cible
    // Centres et diametre (5,2 mm) des trous du modele
    lamps: [[2, 168, .41], [0, 174.7, .41], [1, 181.4, .41],
            [0, 194.8, .41], [3, 164.5, -20]],
    side_lamps: [[4, 192.46, 18.68], [4, 210.77, 18.68]],

    looks: {
        road(g, def, w, h)
        {
            const { track_width: tw, gauge } = App.state.settings;
            const top = TrackSolid.top() - 1, z = Things.z(def, 180);
            const edge = tw / 2 + 2;
            for (const s of [-1, 1])
            {
                // rampe jusqu'au bord de la voie
                Forge.front(g, def.color, [[s * h / 2, 0], [s * edge, 0],
                    [s * edge, top], [s * (edge + 35), top]], w);
                // barriere levee, a droite de la route quand on arrive
                const x = s * w * .36, zz = s * (edge + 22);
                Forge.box(g, '#3a3f45', [x, top, zz], [14, 26, 14]);
                const tip = z - top - 20, lean = -tip * .35 * s;
                for (let i = 0; i < 6; i++)
                {
                    const at = f => [x + lean * f, top + 20 + tip * f, zz];
                    Forge.beam(g, i % 2 ? '#ffffff' : '#c4161c', at(i / 6),
                               at((i + 1) / 6), 5);
                }
                // croix de Saint-Andre, face a la route
                const post = x + 24 * s, face = zz + 4 * s;
                Forge.rod(g, '#e9ecef', [post, top, zz], 2, 86);
                for (const t of [-1, 1])
                {
                    const arm = f => [post + 24 * f * t, top + 74 + 14 * f,
                                      face];
                    Forge.beam(g, '#c4161c', arm(-1), arm(1), 7);
                    Forge.beam(g, '#ffffff', arm(-.72).map((v, i) => i === 2
                        ? v + 1.5 * s : v), arm(.72).map((v, i) => i === 2
                        ? v + 1.5 * s : v), 6);
                }
            }
            // plancher entre les rails
            Forge.box(g, '#6f757b', [0, 2, 0], [w, top - 3, gauge - 14]);
        },

        bridge(g, def, w, h)
        {
            const z = Things.z(def, 110), n = 6;
            for (const s of [-1, 1])
            {
                const zz = s * (h / 2 - 6);
                const at = (i, y) => [-w / 2 + 8 + (w - 16) * i / n, y, zz];
                Forge.box(g, def.color, [0, 0, s * (h / 2 - 17)],
                          [w, 6, 34]);
                Forge.beam(g, def.color, at(0, 10), at(n, 10), 8);
                Forge.beam(g, def.color, at(1, z), at(n - 1, z), 8);
                Forge.beam(g, def.color, at(0, 10), at(1, z), 7);
                Forge.beam(g, def.color, at(n, 10), at(n - 1, z), 7);
                for (let i = 1; i < n; i++)
                {
                    Forge.beam(g, def.color, at(i, 10), at(i, z), 5);
                    if (i === n - 1) continue;
                    Forge.beam(g, def.color, at(i, 10), at(i + 1, z), 4);
                    Forge.beam(g, def.color, at(i, z), at(i + 1, 10), 4);
                }
            }
        },

        // faitage dans la longueur, comme la gare
        roof(g, def, w, h)
        {
            const z = Things.z(def, 220), plinth = 25, wall = z * .56;
            const ww = w * .84, wh = h * .8, rise = z - wall;
            Forge.box(g, '#7c8288', [0, 0, 0], [w * .94, plinth, h * .94]);
            Forge.box(g, '#e8dcb4', [0, plinth, 0], [ww, wall - plinth, wh]);
            Forge.box(g, '#a4513c', [0, plinth, 0], [ww + 2, 14, wh + 2]);
            // pignons
            Forge.front(g, '#e8dcb4', [[-wh / 2, wall], [wh / 2, wall],
                [0, z - rise * .16]], ww);
            // toit en deux pans
            const t = 6;
            for (const s of [-1, 1])
                Forge.front(g, def.color, [[0, z - t], [0, z],
                    [s * h / 2, wall - 8], [s * h / 2, wall - 8 - t]], w);
            Forge.box(g, '#d9d3bd', [w * .22, z - rise * .5, h * .14],
                      [22, rise * .5 + 38, 22]);
            // fenetres et portes
            for (const s of [-1, 1])
            {
                for (const x of [-.28, .28])
                    Forge.box(g, '#26313a', [ww * x, plinth + 34, s * wh / 2],
                              [34, 42, 3]);
                Forge.box(g, '#5d3a24', [0, plinth, s * wh / 2], [36, 74, 3]);
                Forge.box(g, '#26313a', [s * ww / 2, plinth + 34, 0],
                          [3, 42, 34]);
            }
        },

        platform(g, def, w, h)
        {
            const z = Things.z(def, 28);
            Forge.box(g, def.color, [0, 0, 0], [w, z, h]);
            for (const s of [-1, 1])
                Forge.box(g, '#f1f3f5', [0, z, s * (h / 2 - 5)], [w, 1, 5]);
            // banc
            Forge.box(g, '#2b5fa8', [-w * .25, z + 14, 0], [60, 4, 18]);
            Forge.box(g, '#2b5fa8', [-w * .25, z + 20, 9], [60, 18, 3]);
            for (const s of [-1, 1])
                Forge.box(g, '#343a40', [-w * .25 + s * 24, z, 0], [4, 14, 16]);
        },

        lamp(g, def)
        {
            const z = Things.z(def, 190);
            Forge.rod(g, '#23272b', [0, 0, 0], 13, 8);
            Forge.rod(g, '#23272b', [0, 8, 0], 3.5, z - 30);
            Forge.ball(g, '#fff1c2', [0, z - 12, 0], [12, 12, 12],
                       { glow: true });
            Forge.rod(g, '#23272b', [0, z - 3, 0], 9, 4);
        },

        semaphore(g, def)
        {
            const z = Things.z(def, 260);
            Forge.box(g, '#5a6066', [0, 0, 0], [40, 10, 40]);
            for (const s of [-1, 1])
                Forge.beam(g, '#3a3f45', [0, 10, s * 9], [0, z, s * 5], 3.5);
            for (let i = 0; i < 9; i++)
            {
                const y = f => 10 + (z - 10) * f / 9;
                const s = i % 2 ? 1 : -1;
                Forge.beam(g, '#3a3f45', [0, y(i), s * 8], [0, y(i + 1),
                                                            -s * 8], 2);
            }
            Forge.box(g, '#f8f9fa', [-6, z - 28, 34], [3, 13, 70]);
            Forge.box(g, def.color, [-8, z - 25, 34], [2, 7, 60]);
            Forge.rod(g, '#f8f9fa', [-6, z - 21, 72], 13, 3, 'x');
            Forge.rod(g, def.color, [-8, z - 21, 72], 9, 2, 'x');
        },

        tree(g, def, w, h)
        {
            const z = Things.z(def, 300);
            Forge.rod(g, '#6b4a30', [0, 0, 0], Math.min(w, h) * .06, z * .5);
            Forge.ball(g, def.color, [0, z * .62, 0],
                       [w * .5, z * .38, h * .5]);
            Forge.ball(g, def.color, [w * .16, z * .48, h * .12],
                       [w * .34, z * .22, h * .34]);
        },

        water(g, def, w, h)
        {
            const r = Math.min(w, h) * .4, pts = [];
            for (let i = 0; i < 40; i++)
            {
                const a = i * Math.PI / 20;
                pts.push([Math.sign(Math.cos(a)) * (w / 2 - r) + Math.cos(a) *
                    r, Math.sign(Math.sin(a)) * (h / 2 - r) + Math.sin(a) * r]);
            }
            Forge.plate(g, def.color, pts, 0, 2, { shine: 120 });
        },

        // bloc plein, ou tunnel creux s'il est sur la voie
        box(g, def, w, h)
        {
            const z = Things.z(def, def.on_track ? 260 : 150);
            if (!def.on_track)
                return Forge.box(g, def.color, [0, 0, 0], [w, z, h]);
            const half = h / 2, arch = (rx, y0, ry) =>
            {
                const pts = [[-rx, 0], [-rx, y0]];
                for (let i = 1; i < 12; i++)
                {
                    const a = Math.PI * (1 - i / 12);
                    pts.push([Math.cos(a) * rx, y0 + Math.sin(a) * ry]);
                }
                return [...pts, [rx, y0], [rx, 0]];
            };
            Forge.front(g, def.color, arch(half, z * .45, z * .55), w, 0,
                        arch(half * .68, z * .45, z * .42).reverse());
        }
    },

    // isolants : une piece sur chaque rail
    insulator(g, def)
    {
        const { gauge, tie_height: t, rail_height: r } = App.state.settings;
        for (const s of [-1, 1])
            Forge.box(g, def.color, [def.gap / 2, t - 1, s * gauge / 2],
                      [def.w, r * .8, def.h]);
    },

    at(pose)
    {
        const g = new THREE.Group();
        g.position.set(pose.x, 0, pose.y);
        g.rotation.y = -pose.a;
        return g;
    },

    // geometrie d'une piece du feu, dans js/data/signals.js
    shape(name)
    {
        this.shapes ||= {};
        if (this.shapes[name]) return this.shapes[name];
        const raw = text => Uint8Array.from(atob(text),
                                            c => c.charCodeAt(0)).buffer;
        const { at, faces } = SIGNAL_SHAPES[name];
        const points = Float32Array.from(new Int16Array(raw(at)),
                                         v => v / 100);
        let geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(points, 3));
        geo.setIndex(new THREE.BufferAttribute(new Uint16Array(raw(faces)),
                                               1));
        geo = geo.toNonIndexed();
        geo.computeVertexNormals();
        return this.shapes[name] = geo;
    },

    lot(geo, mat, list, shadow = true)
    {
        const lot = new THREE.InstancedMesh(geo, mat,
                                            Math.max(1, list.length));
        lot.count = list.length;
        lot.frustumCulled = false;
        lot.castShadow = lot.receiveShadow = shadow;
        list.forEach((m, i) => lot.setMatrixAt(i, m));
        return lot;
    },

    // tous les feux en quelques lots ; couleur des lampes a chaque image
    glow()
    {
        const out = new THREE.Group(), all = this.spots.map(s => s.at);
        const pick = big => this.spots.filter(s => s.big === big)
            .map(s => s.at);
        // lisere sans ombrage, pour rester blanc a contre-jour
        const ring = Forge.mat('#ecece6', { glow: true });
        out.add(this.lot(this.shape('mast'), Forge.mat('#8f9499'), all),
            this.lot(this.shape('white'), Forge.mat('#f4f4f0'), all, false),
            this.lot(this.shape('six'), Forge.mat('#1d1f21'), pick(true)),
            this.lot(this.shape('five'), Forge.mat('#1d1f21'), pick(false)),
            this.lot(this.shape('six_ring'), ring, pick(true), false),
            this.lot(this.shape('five_ring'), ring, pick(false), false));
        this.bulbs = this.spots.flatMap(s =>
            [...this.lamps, ...s.big ? this.side_lamps : []].map(
                ([lamp, y, z]) => ({ equip: s.equip, lamp,
                    at: s.at.clone().multiply(new THREE.Matrix4()
                        .makeTranslation(-17.2, y, z)) })));
        const spots = this.bulbs.map(b => b.at);
        this.lens ||= new THREE.SphereGeometry(2.3, 16, 10);
        this.lit = this.lot(this.lens, this.lens_mat ||=
            new THREE.MeshBasicMaterial(), spots, false);
        this.aura = this.halo(spots);
        out.add(this.lit, this.aura);
        this.shone = '';
        return out;
    },

    // lueur de taille fixe a l'ecran : visible de loin, cachee par la lampe
    // de pres ; noire, donc invisible, quand la lampe est eteinte
    halo(spots)
    {
        if (!this.halo_mat)
        {
            const c = document.createElement('canvas'), n = c.width =
                c.height = 32, pen = c.getContext('2d');
            const fade = pen.createRadialGradient(n / 2, n / 2, 0, n / 2,
                                                  n / 2, n / 2);
            fade.addColorStop(0, '#ffffff');
            fade.addColorStop(.35, '#999999');
            fade.addColorStop(1, '#000000');
            pen.fillStyle = fade;
            pen.fillRect(0, 0, n, n);
            this.halo_mat = new THREE.PointsMaterial({ size: 9,
                sizeAttenuation: false, map: new THREE.CanvasTexture(c),
                blending: THREE.AdditiveBlending, depthWrite: false,
                transparent: true, vertexColors: true });
        }
        const geo = new THREE.BufferGeometry();
        const at = new THREE.Vector3();
        // juste devant la lampe
        geo.setAttribute('position', new THREE.Float32BufferAttribute(
            spots.flatMap(m => at.set(-3, 0, 0).applyMatrix4(m).toArray()),
            3));
        geo.setAttribute('color', new THREE.Float32BufferAttribute(
            new Float32Array(spots.length * 3), 3));
        const cloud = new THREE.Points(geo, this.halo_mat);
        cloud.frustumCulled = false;
        return cloud;
    },

    shine()
    {
        const key = Drive.on ? Hardware.version : 'off';
        if (!this.lit || key === this.shone) return;
        this.shone = key;
        const dark = new THREE.Color('#3a3f45'), color = new THREE.Color();
        const black = new THREE.Color('#000000');
        this.bulbs.forEach((s, i) =>
        {
            // hors marche pilotee : rouge fixe
            const level = Drive.on ? Hardware.lights(s.equip)[s.lamp] || 0
                                   : Number(s.lamp === 0);
            const paint = off => color.set(['#ff2a1f', '#2fd45a', '#ffb020',
                '#ffffff', '#ffb020'][s.lamp]).lerp(off, 1 - level);
            this.lit.setColorAt(i, paint(dark));
            paint(black).toArray(this.aura.geometry.attributes.color.array,
                                 i * 3);
        });
        if (this.lit.instanceColor) this.lit.instanceColor.needsUpdate = true;
        this.aura.geometry.attributes.color.needsUpdate = true;
    },

    build(group)
    {
        for (const e of App.state.equips)
        {
            const def = Model.def(e.ref), { w, h } = Model.size(e);
            const make = this.kinds[def.kind] || this.looks[def.look];
            if (!make) continue;
            const g = this.at(Model.equip_pose(e));
            make(g, def, w, h, e);
            group.add(g);
        }
        // places des feux, avant la fusion des volumes
        group.updateMatrixWorld(true);
        this.spots = [];
        group.traverse(o =>
        {
            if (o.name === 'signal') this.spots.push({ ...o.userData,
                at: o.matrixWorld.clone() });
        });
        for (const j of App.state.joints)
        {
            if (!j.iso) continue;
            const g = this.at(Model.port(j.a, j.pa));
            this.insulator(g, Model.def(j.iso));
            group.add(g);
        }
    }
};
