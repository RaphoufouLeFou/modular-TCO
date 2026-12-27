// Outils de volume. Repere local : x le long, y en haut, z en travers.
// Une boite est donnee par son centre en x et z et par son dessous en y.

const Forge = {
    mats: new Map(),
    quiet: new Set(),    // matieres qui ne portent pas d'ombre

    // matiere unie ; glow : brille sans lumiere, clear : opacite
    mat(color, { glow = false, clear = 1, shine = 0 } = {})
    {
        const key = [color, glow, clear, shine].join();
        if (!this.mats.has(key))
        {
            const base = { color, transparent: clear < 1, opacity: clear,
                           side: THREE.DoubleSide };
            const mat = glow ? new THREE.MeshBasicMaterial(base)
                : shine ? new THREE.MeshPhongMaterial({ ...base,
                    shininess: shine, specular: '#777777' })
                : new THREE.MeshLambertMaterial(base);
            if (glow || clear < 1) this.quiet.add(mat);
            if (clear < 1) mat.depthWrite = false;
            this.mats.set(key, mat);
        }
        return this.mats.get(key);
    },

    add(group, geo, color, options)
    {
        const mesh = new THREE.Mesh(geo, this.mat(color, options));
        group.add(mesh);
        return mesh;
    },

    box(group, color, [x, y, z], [w, h, d], options)
    {
        const mesh = this.add(group, new THREE.BoxGeometry(w, h, d), color,
                              options);
        mesh.position.set(x, y + h / 2, z);
        return mesh;
    },

    // cylindre debout, ou couche selon axis x ou z
    rod(group, color, [x, y, z], radius, length, axis = 'y', options)
    {
        const mesh = this.add(group, new THREE.CylinderGeometry(radius, radius,
            length, radius > 20 ? 28 : 14), color, options);
        mesh.position.set(x, axis === 'y' ? y + length / 2 : y, z);
        if (axis === 'x') mesh.rotation.z = Math.PI / 2;
        if (axis === 'z') mesh.rotation.x = Math.PI / 2;
        return mesh;
    },

    ball(group, color, [x, y, z], [rx, ry, rz], options)
    {
        const mesh = this.add(group, new THREE.SphereGeometry(1, 20, 14),
                              color, options);
        mesh.position.set(x, y, z);
        mesh.scale.set(rx, ry, rz);
        return mesh;
    },

    // barre entre deux points
    beam(group, color, from, to, size, options)
    {
        const a = new THREE.Vector3(...from), b = new THREE.Vector3(...to);
        const mesh = this.add(group, new THREE.BoxGeometry(size, size,
            a.distanceTo(b)), color, options);
        mesh.position.copy(a).add(b).multiplyScalar(0.5);
        mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1),
                                           b.sub(a).normalize());
        return mesh;
    },

    // profil vu de cote [x, y], etire sur la largeur, centre en z
    side(group, color, points, width, z = 0, options)
    {
        const shape = new THREE.Shape(points.map(
            p => new THREE.Vector2(...p)));
        const geo = new THREE.ExtrudeGeometry(shape,
            { depth: width, bevelEnabled: false });
        geo.translate(0, 0, z - width / 2);
        return this.add(group, geo, color, options);
    },

    // profil vu de face [z, y], etire sur la longueur, centre en x
    front(group, color, points, length, x = 0, hole = null, options)
    {
        const shape = new THREE.Shape(points.map(
            p => new THREE.Vector2(...p)));
        if (hole) shape.holes.push(new THREE.Path(hole.map(
            p => new THREE.Vector2(...p))));
        const geo = new THREE.ExtrudeGeometry(shape,
            { depth: length, bevelEnabled: false });
        geo.translate(0, 0, -length / 2);
        geo.rotateY(Math.PI / 2);
        geo.scale(1, 1, -1);
        this.flip(geo);
        geo.translate(x, 0, 0);
        return this.add(group, geo, color, options);
    },

    // polygone du plan, de bottom a top
    plate(group, color, points, bottom, top, options)
    {
        const shape = new THREE.Shape(points.map(
            p => new THREE.Vector2(...p)));
        const geo = new THREE.ExtrudeGeometry(shape,
            { depth: top - bottom, bevelEnabled: false });
        geo.rotateX(Math.PI / 2);
        geo.translate(0, top, 0);
        return this.add(group, geo, color, options);
    },

    // retourne les faces apres une symetrie
    flip(geo)
    {
        const flat = geo.index ? geo.toNonIndexed() : geo;
        const pos = flat.attributes.position.array;
        for (let i = 0; i < pos.length; i += 9)
            for (let j = 0; j < 3; j++)
                [pos[i + 3 + j], pos[i + 6 + j]] =
                    [pos[i + 6 + j], pos[i + 3 + j]];
        flat.computeVertexNormals();
        if (flat !== geo) geo.copy(flat);
    },

    // une seule piece par matiere : beaucoup moins d'appels de dessin
    fuse(group)
    {
        const out = new THREE.Group(), parts = new Map();
        group.updateMatrixWorld(true);
        group.traverse(mesh =>
        {
            if (!mesh.isMesh) return;
            const geo = mesh.geometry.index ? mesh.geometry.toNonIndexed()
                                            : mesh.geometry.clone();
            geo.applyMatrix4(mesh.matrixWorld);
            if (!parts.has(mesh.material)) parts.set(mesh.material, []);
            parts.get(mesh.material).push(geo);
            mesh.geometry.dispose();
        });
        for (const [mat, list] of parts)
        {
            const geo = new THREE.BufferGeometry();
            for (const name of ['position', 'normal'])
            {
                const size = list.reduce(
                    (n, g) => n + g.attributes[name].array.length, 0);
                const data = new Float32Array(size);
                let at = 0;
                for (const g of list)
                {
                    data.set(g.attributes[name].array, at);
                    at += g.attributes[name].array.length;
                }
                geo.setAttribute(name, new THREE.BufferAttribute(data, 3));
            }
            list.forEach(g => g.dispose());
            const mesh = new THREE.Mesh(geo, mat);
            mesh.castShadow = !this.quiet.has(mat);
            mesh.receiveShadow = !this.quiet.has(mat);
            out.add(mesh);
        }
        return out;
    },

    dispose(group)
    {
        group.traverse(mesh => mesh.geometry?.dispose());
        group.removeFromParent();
    }
};
