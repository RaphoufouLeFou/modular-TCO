// Vehicules en volume, avant vers +x, y = 0 sur le dessus du rail.

const CarSolid = {
    looks: {
        diesel(g, w, h, z, color)
        {
            const red = '#b3261e', dark = '#1f2327';
            Forge.box(g, red, [0, 14, 0], [w, 22, h]);
            Forge.box(g, dark, [0, 8, 0], [w * .62, 14, h * .7]);
            // capots et cabine
            const hood = z * .78 - 36;
            Forge.box(g, color, [w * .25, 36, 0], [w * .42, hood, h * .72]);
            Forge.box(g, color, [-w * .38, 36, 0], [w * .18, hood * .8,
                                                    h * .72]);
            Forge.box(g, color, [-w * .12, 36, 0], [w * .34, z - 44, h * .92]);
            Forge.box(g, '#565b61', [-w * .12, z - 8, 0], [w * .4, 8, h]);
            Forge.box(g, dark, [-w * .12, z, 0], [w * .12, 5, 14]);
            for (const s of [-1, 1])
            {
                for (const x of [-.2, -.05])
                    Forge.box(g, '#26313a', [w * x, z * .62, s * h * .46],
                              [w * .1, z * .22, 2]);
                Forge.box(g, '#26313a', [-w * .12 + s * w * .17, z * .64, 0],
                          [2, z * .2, h * .6]);
                // tampons rayes et phares
                for (const e of [-1, 1])
                {
                    Forge.box(g, '#f2c21b', [e * (w / 2 + .6), 14, s * h * .36],
                              [1.5, 20, 12]);
                    Forge.box(g, dark, [e * (w / 2 + 1), 21, s * h * .36],
                              [1.8, 6, 12]);
                    Forge.ball(g, '#fff6cf', [e > 0 ? w * .46 : -w * .47,
                        36 + hood * .55, s * h * .24], [4, 5, 5],
                        { glow: e > 0 });
                }
            }
            Forge.rod(g, dark, [w * .34, 36 + hood, 0], 5, 9);
        },

        // caisse a nez casse, comme sur la photo
        sncf(g, w, h, z, color)
        {
            const e = w / 2, dark = '#1d2126';
            const half = [[e - 26, 12], [e - 6, 26], [e, z * .46],
                [e - 4, z * .54], [e - 34, z * .62], [e - 12, z * .88],
                [e - 26, z]];
            const all = [...half, ...half.map(([x, y]) => [-x, y]).reverse()];
            Forge.side(g, color, all, h);
            Forge.box(g, dark, [0, 6, 0], [w * .72, 14, h * .7]);
            for (const s of [-1, 1])
            {
                // baie sombre, vitres de cabine
                Forge.box(g, dark, [0, z * .44, s * h / 2], [w * .52, z * .3,
                                                             2.5]);
                for (const x of [-.38, .38])
                    Forge.box(g, dark, [w * x, z * .66, s * h / 2],
                              [16, z * .14, 2.5]);
                // pare-brise incline et phares
                for (const zz of [-.24, .24])
                {
                    const pane = Forge.box(g, dark, [0, 0, 0],
                                           [2.5, z * .24, h * .4]);
                    pane.position.set(s * (e - 22), z * .75, h * zz);
                    pane.rotation.z = -s * Math.atan2(22, z * .26);
                    Forge.rod(g, '#fff6cf', [s * (e + .5), z * .42, h * zz *
                        1.4], 5, 3, 'x', { glow: s > 0 });
                }
                Forge.box(g, '#c4161c', [s * (e - 8), 14, 0], [10, 8, h * .8]);
            }
            for (const zz of [-.32, -.16, .16, .32])
                Forge.box(g, '#838c98', [0, z, h * zz], [w * .78, 1.6, 4]);
            Forge.box(g, '#b4bcc7', [0, z, 0], [w * .2, 9, h * .34]);
        },

        coach(g, w, h, z, color)
        {
            const body = '#43352b', wall = z * .82;
            Forge.box(g, '#1f2327', [0, 12, 0], [w, 12, h * .8]);
            Forge.box(g, body, [0, 24, 0], [w - 8, wall - 24, h * .92]);
            const roof = [];
            for (let i = 0; i <= 10; i++)
            {
                const a = Math.PI * i / 10;
                roof.push([Math.cos(a) * h * .52, wall + Math.sin(a) *
                                                  (z - wall)]);
            }
            Forge.front(g, color, roof, w);
            const n = Math.max(2, Math.round(w / 55));
            for (let i = 0; i < n; i++)
                for (const s of [-1, 1])
                    Forge.box(g, '#f3e2a9', [(i - (n - 1) / 2) * (w * .86) / n,
                        wall * .55, s * h * .46], [w * .52 / n, wall * .3, 2]);
            for (const s of [-1, 1])
                Forge.box(g, '#f3e2a9', [s * (w / 2 - 4), wall * .52, 0],
                          [2, wall * .32, 20]);
            for (const x of [-.25, 0, .25])
                Forge.rod(g, '#23272b', [w * x, z, 0], 5, 5);
        },

        tank(g, w, h, z, color)
        {
            const r = Math.min(h * .46, (z - 34) / 2), y = z - r;
            Forge.box(g, '#1f2327', [0, 14, 0], [w, 12, h * .8]);
            const len = w - 24 - r * .5;
            Forge.rod(g, color, [0, y, 0], r, len, 'x');
            for (const s of [-1, 1])
            {
                Forge.ball(g, color, [s * len / 2, y, 0], [r * .26, r, r]);
                Forge.box(g, '#c4161c', [-w * .22, y - r * .32, s * r * .95],
                          [w * .2, r * .64, 5]);
                Forge.box(g, '#2f3a30', [w * .06, z - r * .28, s * r * .62],
                          [w * .32, 4, 16]);
                Forge.beam(g, '#23272b', [w * .2, 24, s * r * 1.04],
                           [w * .2, z - r * .2, s * r * .8], 4);
                for (const x of [-.32, .32])
                    Forge.box(g, color, [w * x, 26, s * h * .24],
                              [8, y - 34, 8]);
            }
            Forge.rod(g, color, [0, z - 4, 0], 15, 10);
        },

        gondola(g, w, h, z, color)
        {
            Forge.box(g, '#1f2327', [0, 14, 0], [w, 12, h * .8]);
            Forge.box(g, '#246640', [0, 26, 0], [w, 4, h]);
            const wall = z - 30;
            for (const s of [-1, 1])
            {
                Forge.box(g, color, [0, 30, s * (h / 2 - 2)], [w, wall, 4]);
                Forge.box(g, color, [s * (w / 2 - 2), 30, 0], [4, wall, h]);
                for (const x of [-.4, -.2, 0, .2, .4])
                    Forge.box(g, '#1f5a38', [w * x, 28, s * h / 2],
                              [4, wall, 3]);
            }
        },

        flat(g, w, h, z, color)
        {
            Forge.box(g, '#1f2327', [0, 14, 0], [w, 12, h * .8]);
            const deck = z - 22;
            Forge.box(g, color, [0, 26, 0], [w, Math.max(4, deck - 26), h]);
            for (const s of [-1, 1])
                Forge.box(g, '#b4b4ae', [s * (w / 2 - 2), deck, 0],
                          [4, 22, h]);
        }
    },

    build(def)
    {
        const g = new THREE.Group(), { w, h, base } = def;
        const z = def.z > 0 ? def.z : 110, dark = '#17191c';
        (this.looks[def.look] || this.looks.flat)(g, w, h, z, def.color);
        // essieux ; deux par bogie sur les longues locos
        const gauge = App.state.settings.gauge;
        const axles = def.look === 'sncf'
            ? [-base / 2 - 32, -base / 2 + 32, base / 2 - 32, base / 2 + 32]
            : [-base / 2, base / 2];
        for (const x of axles)
            for (const s of [-1, 1])
                Forge.rod(g, '#6b7178', [x, 15, s * gauge / 2], 15, 5, 'z');
        // attelages
        for (const s of [-1, 1])
            Forge.box(g, dark, [s * (w / 2 + Trains.coupling / 4), 14, 0],
                      [Trains.coupling / 2 + 4, 6, 10]);
        return Forge.fuse(g);
    }
};
