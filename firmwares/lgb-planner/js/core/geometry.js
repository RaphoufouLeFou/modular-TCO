// Geometrie des rails. Axe y vers le bas : un angle positif tourne a droite.

const Geo = {
    cache: new Map(),

    rad: deg => deg * Math.PI / 180,
    deg: rad => rad * 180 / Math.PI,

    wrap(a)
    {
        return Math.atan2(Math.sin(a), Math.cos(a));
    },

    // point local vers le plan
    apply(pose, p)
    {
        const c = Math.cos(pose.a), s = Math.sin(pose.a);
        return ({
            x: pose.x + c * p.x - s * p.y,
            y: pose.y + s * p.x + c * p.y,
            a: pose.a + (p.a || 0)
        });
    },

    // point a la distance s le long d'un chemin { x, y, a, k, len }
    along(path, s)
    {
        const { x, y, a, k } = path;
        if (!k)
            return ({ x: x + s * Math.cos(a), y: y + s * Math.sin(a), a });
        const b = a + k * s;
        return ({
            x: x + (Math.sin(b) - Math.sin(a)) / k,
            y: y - (Math.cos(b) - Math.cos(a)) / k,
            a: b
        });
    },

    // chemins et extremites d'une piece du catalogue
    shape(def)
    {
        const key = [def.shape, def.length, def.length2, def.radius,
                     def.angle, def.hand, def.linked].join('|');
        if (this.cache.has(key)) return this.cache.get(key);

        const angle = this.rad(def.angle || 0);
        const line = len => ({ x: 0, y: 0, a: 0, k: 0, len });
        const arc = sign => ({ x: 0, y: 0, a: 0, k: sign / def.radius,
                               len: def.radius * angle });
        let paths, names, group = [0, 0, 0, 0];

        if (def.shape === 'straight')
        {
            paths = [line(def.length)];
            names = ['Début', 'Fin'];
        }
        else if (def.shape === 'curve')
        {
            paths = [arc(1)];
            names = ['À droite', 'À gauche'];
        }
        else if (def.shape === 'turnout')
        {
            paths = [line(def.length), arc(def.hand === 'left' ? -1 : 1)];
            names = ['Pointe', 'Direct', 'Dévié'];
        }
        else
        {
            const half = def.length2 / 2;
            paths = [
                { x: -def.length / 2, y: 0, a: 0, k: 0, len: def.length },
                { x: -half * Math.cos(angle), y: -half * Math.sin(angle),
                  a: angle, k: 0, len: def.length2 }
            ];
            names = ['Voie 1', 'Voie 1 bis', 'Voie 2', 'Voie 2 bis'];
            if (!def.linked) group = [0, 0, 1, 1];
        }

        const ports = [];
        const start = p => ({ x: p.x, y: p.y, a: p.a + Math.PI });
        paths[0].from = 0;
        paths[0].to = 1;
        ports.push(start(paths[0]), this.along(paths[0], paths[0].len));
        if (def.shape === 'turnout')
        {
            paths[1].from = 0;
            paths[1].to = 2;
            ports.push(this.along(paths[1], paths[1].len));
        }
        if (def.shape === 'crossing')
        {
            paths[1].from = 2;
            paths[1].to = 3;
            ports.push(start(paths[1]), this.along(paths[1], paths[1].len));
        }

        const center = { x: 0, y: 0 };
        for (const p of ports)
        {
            center.x += p.x / ports.length;
            center.y += p.y / ports.length;
        }
        const reach = Math.max(...ports.map(
            p => Math.hypot(p.x - center.x, p.y - center.y)));
        const out = { paths, ports, names, group, center, reach };
        this.cache.set(key, out);
        return out;
    },

    // rectangle oriente, 4 coins
    rect(pose, w, h)
    {
        return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) =>
        {
            const p = this.apply(pose, { x: i * w / 2, y: j * h / 2 });
            return [p.x, p.y];
        });
    },

    // emprise d'une piece, en petits quadrilateres
    quads(pose, shape, width)
    {
        const out = [];
        for (const path of shape.paths)
        {
            const n = path.k ? Math.ceil(path.len / 60) : 1;
            for (let i = 0; i < n; i++)
            {
                const quad = [];
                for (const [s, side] of [[i, -1], [i + 1, -1],
                                         [i + 1, 1], [i, 1]])
                {
                    const p = this.along(path, s * path.len / n);
                    const q = this.apply(pose, {
                        x: p.x - Math.sin(p.a) * side * width / 2,
                        y: p.y + Math.cos(p.a) * side * width / 2
                    });
                    quad.push([q.x, q.y]);
                }
                out.push(quad);
            }
        }
        return out;
    },

    // deux polygones convexes se touchent (axes separateurs)
    overlap(p, q, slack = 1)
    {
        for (const poly of [p, q])
        {
            for (let i = 0; i < poly.length; i++)
            {
                const [ax, ay] = poly[i];
                const [bx, by] = poly[(i + 1) % poly.length];
                const len = Math.hypot(bx - ax, by - ay) || 1;
                const nx = (by - ay) / len, ny = (ax - bx) / len;
                let min_p = Infinity, max_p = -Infinity;
                let min_q = Infinity, max_q = -Infinity;
                for (const [x, y] of p)
                {
                    const d = x * nx + y * ny;
                    min_p = Math.min(min_p, d);
                    max_p = Math.max(max_p, d);
                }
                for (const [x, y] of q)
                {
                    const d = x * nx + y * ny;
                    min_q = Math.min(min_q, d);
                    max_q = Math.max(max_q, d);
                }
                if (max_p < min_q + slack || max_q < min_p + slack)
                    return false;
            }
        }
        return true;
    },

    inside(poly, x, y)
    {
        let hit = false;
        for (let i = 0, j = poly.length - 1; i < poly.length; j = i++)
        {
            const [ax, ay] = poly[i], [bx, by] = poly[j];
            if (ay > y !== by > y &&
                x < (bx - ax) * (y - ay) / (by - ay) + ax) hit = !hit;
        }
        return hit;
    },

    seg_dist(x, y, a, b)
    {
        const dx = b[0] - a[0], dy = b[1] - a[1];
        const t = Math.max(0, Math.min(1,
            ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1)));
        return Math.hypot(x - a[0] - t * dx, y - a[1] - t * dy);
    },

    seg_cross(a, b, c, d)
    {
        const side = (p, q, r) =>
            (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
        return side(a, b, c) * side(a, b, d) < -1e-6 &&
               side(c, d, a) * side(c, d, b) < -1e-6;
    },

    edges_cross(p, q)
    {
        for (let i = 0; i < p.length; i++)
            for (let j = 0; j < q.length; j++)
                if (this.seg_cross(p[i], p[(i + 1) % p.length],
                                   q[j], q[(j + 1) % q.length])) return true;
        return false;
    },

    // le quadrilatere est entierement dans le polygone (marge comprise)
    contained(poly, quad, margin)
    {
        for (const [x, y] of quad)
        {
            let near = Infinity;
            for (let i = 0; i < poly.length; i++)
                near = Math.min(near, this.seg_dist(x, y, poly[i],
                                poly[(i + 1) % poly.length]));
            const inside = this.inside(poly, x, y);
            if (!inside && near > 0.5) return false;
            if (inside && near < margin - 0.5) return false;
        }
        return !this.edges_cross(poly, quad.map((p, i) =>
        {
            // leger retrait pour tolerer un bord commun
            const cx = (quad[0][0] + quad[2][0]) / 2;
            const cy = (quad[0][1] + quad[2][1]) / 2;
            return [p[0] + (cx - p[0]) * 0.02, p[1] + (cy - p[1]) * 0.02];
        }));
    },

    touches(poly, quad)
    {
        return quad.some(([x, y]) => this.inside(poly, x, y)) ||
               poly.some(([x, y]) => this.inside(quad, x, y)) ||
               this.edges_cross(poly, quad);
    },

    area(poly)
    {
        let sum = 0;
        for (let i = 0; i < poly.length; i++)
        {
            const [ax, ay] = poly[i], [bx, by] = poly[(i + 1) % poly.length];
            sum += ax * by - bx * ay;
        }
        return Math.abs(sum) / 2;
    }
};
