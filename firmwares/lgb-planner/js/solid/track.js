// Voie, terrain et meubles en volume.

const TrackSolid = {
    // dessus du rail
    top()
    {
        const { tie_height: t, rail_height: r } = App.state.settings;
        return t + r;
    },

    // toutes les traverses en un seul lot
    ties()
    {
        const set = App.state.settings, list = [];
        for (const p of App.state.pieces)
            for (const path of Model.shape(p).paths)
            {
                const n = Math.max(2, Math.round(path.len / 21));
                for (let i = 0; i < n; i++)
                    list.push(Geo.apply(p, Geo.along(path,
                        (i + 0.5) * path.len / n)));
            }
        const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(11,
            set.tie_height, set.track_width), Forge.mat('#4a3428'),
            list.length);
        const dummy = new THREE.Object3D();
        list.forEach((q, i) =>
        {
            dummy.position.set(q.x, set.tie_height / 2, q.y);
            dummy.rotation.y = -q.a;
            dummy.updateMatrix();
            mesh.setMatrixAt(i, dummy.matrix);
        });
        mesh.castShadow = mesh.receiveShadow = true;
        mesh.frustumCulled = false;
        return mesh;
    },

    // profil d'un rail [travers, hauteur], du patin au champignon
    profile(h)
    {
        return [[-4, 0], [-4, h * .15], [-1, h * .25], [-1, h * .65],
                [-2, h * .7], [-2, h], [2, h], [2, h * .7], [1, h * .65],
                [1, h * .25], [4, h * .15], [4, 0]];
    },

    rails(group)
    {
        const set = App.state.settings, pos = [];
        const outline = this.profile(set.rail_height);
        for (const p of App.state.pieces)
        {
            const shape = Model.shape(p);
            // les lames d'un aiguillage sont mobiles : voir points.js
            const blades = Model.def(p.ref).shape === 'turnout'
                ? Points.blades(shape) : [];
            for (const path of shape.paths)
                for (const side of [-1, 1])
                {
                    const s0 = blades.some(b => b.path === path &&
                        b.side === side) ? Points.last : 0;
                    const size = path.len - s0;
                    const n = path.k ? Math.ceil(size / 26) : 1;
                    const rings = [];
                    for (let i = 0; i <= n; i++)
                    {
                        const q = Geo.apply(p, Geo.along(path,
                                                         s0 + size * i / n));
                        rings.push(outline.map(([z, y]) =>
                        {
                            const off = z + side * set.gauge / 2;
                            return [q.x - Math.sin(q.a) * off,
                                    y + set.tie_height,
                                    q.y + Math.cos(q.a) * off];
                        }));
                    }
                    for (let i = 0; i < n; i++)
                        for (let j = 0; j < outline.length - 1; j++)
                        {
                            const a = rings[i][j], b = rings[i + 1][j];
                            const c = rings[i + 1][j + 1], d = rings[i][j + 1];
                            pos.push(...a, ...d, ...c, ...a, ...c, ...b);
                        }
                }
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        geo.computeVertexNormals();
        Forge.add(group, geo, '#b48a38', { shine: 40 });
    },

    ground(group)
    {
        const { terrain, settings: set } = App.state;
        Forge.plate(group, set.ground_color, terrain.outline, -40, 0);
        for (const f of terrain.forbidden)
        {
            const h = f.height ?? set.block_height;
            if (h > 0) Forge.plate(group, '#8f98a3', f.points, 0.5, h,
                                   { clear: 0.32 });
        }
    }
};
