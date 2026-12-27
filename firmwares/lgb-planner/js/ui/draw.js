// Dessin SVG des rails, equipements et elements de decor.

const Draw = {
    cache: new Map(),
    n: v => Math.round(v * 100) / 100,

    // ligne decalee de off par rapport a l'axe
    offset(path, off, s0 = 0, s1 = path.len)
    {
        const steps = path.k ? 12 : 1;
        let d = '';
        for (let i = 0; i <= steps; i++)
        {
            const p = Geo.along(path, s0 + (s1 - s0) * i / steps);
            d += (i ? 'L' : 'M') + this.n(p.x - Math.sin(p.a) * off) + ' ' +
                 this.n(p.y + Math.cos(p.a) * off);
        }
        return d;
    },

    // traces d'un rail en coordonnees locales
    track(def)
    {
        const set = App.state?.settings || CONFIG.settings;
        const shape = Geo.shape(def);
        const key = [def.shape, def.length, def.length2, def.radius, def.angle,
                     def.hand, set.track_width, set.gauge].join('|');
        if (this.cache.has(key)) return this.cache.get(key);
        let axis = '', ties = '', rails = '';
        for (const path of shape.paths)
        {
            axis += this.offset(path, 0);
            const count = Math.max(2, Math.round(path.len / 21));
            for (let i = 0; i < count; i++)
            {
                const p = Geo.along(path, (i + 0.5) * path.len / count);
                const x = Math.sin(p.a) * set.track_width / 2;
                const y = Math.cos(p.a) * set.track_width / 2;
                ties += `M${this.n(p.x - x)} ${this.n(p.y + y)}` +
                        `L${this.n(p.x + x)} ${this.n(p.y - y)}`;
            }
            rails += this.offset(path, set.gauge / 2) +
                     this.offset(path, -set.gauge / 2);
        }
        const out = { axis, ties, rails };
        if (def.shape === 'turnout')
            out.fixed = shape.paths.map(path => [-1, 1].map(side =>
                this.offset(path, side * set.gauge / 2,
                    Points.blades(shape).some(b => b.path === path &&
                        b.side === side) ? Points.last : 0)).join('')).join('');
        this.cache.set(key, out);
        return out;
    },

    // trace des deux lames, t de 0 (droit) a 1 (devie)
    blades(shape, t)
    {
        const half = (App.state?.settings || CONFIG.settings).gauge / 2;
        return Points.blades(shape).map(({ path, side, shift }) =>
        {
            let d = '';
            for (let i = 0; i <= 6; i++)
            {
                const s = Points.first + (Points.last - Points.first) * i / 6;
                const p = Geo.along(path, s);
                const off = side * half + Points.bend(shift(t), s);
                d += (i ? 'L' : 'M') + this.n(p.x - Math.sin(p.a) * off) +
                     ' ' + this.n(p.y + Math.cos(p.a) * off);
            }
            return d;
        }).join('');
    },

    // id : rail pose ; un aiguillage pose a des lames mobiles
    rails(def, id = null)
    {
        const t = this.track(def);
        if (id !== null && t.fixed)
            return `<path d="${t.ties}" stroke="var(--tie)" ` +
                `stroke-width="11"/><path d="${t.fixed}" ` +
                `stroke="var(--rail)" stroke-width="5"/><path class="blades" ` +
                `d="${this.blades(Geo.shape(def), Points.at(id))}" ` +
                `stroke="var(--rail)" stroke-width="4"/>`;
        return `<path d="${t.ties}" stroke="var(--tie)" stroke-width="11"/>` +
            `<path d="${t.rails}" stroke="var(--rail)" stroke-width="5"/>`;
    },

    // vignette de la palette
    icon(def)
    {
        let box, body;
        if (def.shape)
        {
            const quads = Geo.quads({ x: 0, y: 0, a: 0 }, Geo.shape(def), 100);
            const xs = quads.flat().map(p => p[0]);
            const ys = quads.flat().map(p => p[1]);
            const x = Math.min(...xs), y = Math.min(...ys);
            box = [x, y, Math.max(...xs) - x, Math.max(...ys) - y];
            body = `<g fill="none">${this.rails(def)}</g>`;
        }
        else
        {
            // certains symboles depassent de leur emprise
            const iso = def.kind === 'insulator', sig = def.kind === 'signal';
            const w = 1.15 * (iso ? 50 : sig ? def.w * 2.4 : def.w +
                ((def.count || 1) - 1) * (def.spacing || 0));
            const h = iso ? 50 : def.h * 1.15;
            box = [-w / 2, -h / 2, w, h];
            const parts = this.equip(def, def.w, def.h);
            body = parts.under + parts.over;
        }
        return `<svg viewBox="${box.map(this.n).join(' ')}" ` +
            `aria-hidden="true">${body}</svg>`;
    },

    // vehicule vu de dessus, avant vers +x
    car(def)
    {
        const { w, h } = def, c = App.esc(def.color);
        const box = (x, y, bw, bh, fill, r = 0, extra = '') =>
            `<rect x="${this.n(x)}" y="${this.n(y)}" width="${this.n(bw)}" ` +
            `height="${this.n(bh)}" rx="${r}" fill="${fill}" ${extra}/>`;
        const x = -w / 2, y = -h / 2, dark = '#1d2024';
        // attelages
        let out = box(x - 16, -7, w + 32, 14, dark, 4);
        if (def.look === 'diesel')
        {
            out += box(x, y, w, h, '#b3261e', 5) +
                box(x + 7, y + 9, w - 14, h - 18, c, 7) +
                box(w * .12, y + 20, w * .3, h - 40, '#0000002b', 4) +
                box(x + w * .22, y + 3, w * .36, h - 6, '#565b61', 6) +
                box(x + w * .36, -9, 18, 18, dark, 9);
            for (const s of [-1, 1])
                out += box(w / 2 - 12, s * h * .3 - 6, 9, 12, '#fff6cf', 4);
        }
        else if (def.look === 'sncf')
        {
            const n = w * .06, half = h / 2;
            out += `<path d="M${x + n} ${y}H${-x - n}L${-x} ${y * .72}V${half *
                .72}L${-x - n} ${half}H${x + n}L${x} ${half * .72}V${y *
                .72}z" fill="${c}"/>`;
            for (const s of [-1, 1])
                out += box(x + w * .16, s * half * .93 - 4, w * .68, 8, dark) +
                    `<path d="M${s * (w / 2 - n - 6)} ${y * .8}L${s * (w / 2 -
                        9)} ${y * .62}V${half * .62}L${s * (w / 2 - n - 6)} ` +
                    `${half * .8}z" fill="${dark}"/>`;
            for (const s of [-.55, -.3, .3, .55])
                out += `<path d="M${x + w * .14} ${half * s}H${-x - w * .14}" ` +
                    `stroke="#0003" stroke-width="4"/>`;
            out += box(-w * .1, -h * .2, w * .2, h * .4, '#ffffff66', 4);
        }
        else if (def.look === 'coach')
        {
            out += box(x, y, w, h, '#2a2420', 4) +
                box(x + 4, y + 7, w - 8, h - 14, c, 12) +
                box(x + 8, -h * .13, w - 16, h * .26, '#ffffff33', 8);
            for (const s of [-.3, 0, .3])
                out += `<circle cx="${w * s}" r="7" fill="${dark}"/>`;
        }
        else if (def.look === 'tank')
            out += box(x, y + 10, w, h - 20, dark, 3) +
                box(x + 6, y + 4, w - 12, h - 8, c, h * .3) +
                box(x + 16, -h * .28, w - 32, h * .16, '#ffffff66', 6) +
                box(-w * .16, y + 2, w * .3, 15, '#2f3a30') +
                box(-w * .16, -y - 17, w * .3, 15, '#2f3a30') +
                box(-w * .36, y + 5, w * .16, 13, '#c4161c') +
                box(w * .2, -y - 18, w * .16, 13, '#c4161c') +
                `<circle r="15" fill="${c}" stroke="#0005" stroke-width="4"/>`;
        else if (def.look === 'gondola')
            out += box(x, y, w, h, c, 3) +
                box(x + 9, y + 9, w - 18, h - 18, '#00000038') +
                box(x + 9, y + 9, w - 18, 14, '#0000002e');
        else
        {
            out += box(x, y, w, h, c, 2) +
                box(x, y, 9, h, '#8a8a84') + box(-x - 9, y, 9, h, '#8a8a84');
            for (const s of [-.3, -.1, .1, .3])
                out += `<path d="M${w * s} ${y + 4}V${-y - 4}" ` +
                    `stroke="#0002" stroke-width="3"/>`;
        }
        return out;
    },

    // { under, over } : sous la voie et sur la voie, centre en 0,0
    equip(def, w, h)
    {
        const c = App.esc(def.color), x = -w / 2, y = -h / 2;
        const box = (extra = '') => `<rect x="${x}" y="${y}" width="${w}" ` +
            `height="${h}" fill="${c}" ${extra}/>`;
        const kind = def.kind || def.look;
        let under = '', over = '';
        if (kind === 'insulator')
            over = [-1, 1].map(s => `<rect x="${x}" y="${s * 11 - h / 4}" ` +
                `width="${w}" height="${h / 2}" rx="2" fill="${c}"/>`).join('');
        else if (kind === 'motor')
            over = box('rx="6"') + `<rect x="${x + 8}" y="${y + 8}" ` +
                `width="${w - 16}" height="${h - 16}" rx="3" fill="#ffffff30"/>`;
        else if (kind === 'manual')
            over = box('rx="6"') + `<path d="M${x * .5} 0H${-x * .5}" ` +
                `stroke="#fff" stroke-width="8"/><circle cx="${-x * .5}" ` +
                `r="11" fill="#fff"/>`;
        else if (kind === 'signal')
            over = `<rect x="${x}" y="${y}" width="${w}" height="${h}" ` +
                `rx="${h / 2}" fill="#1b1b1b"/><circle cx="${-w * .18}" ` +
                `r="${w * .17}" fill="${c}"/><circle cx="${w * .2}" ` +
                `r="${w * .14}" fill="#37b24d"/><path d="M${w * .75} ` +
                `${-h * .3}L${w * 1.2} 0L${w * .75} ${h * .3}z" fill="${c}"/>`;
        else if (kind === 'detector')
        {
            const n = def.count || 1, gap = def.spacing || 0;
            for (let i = 0; i < n; i++)
                over += `<rect x="${(i - (n - 1) / 2) * gap - w / 2}" ` +
                    `y="${y}" width="${w}" height="${h}" rx="4" fill="${c}" ` +
                    `stroke="#fff" stroke-width="3"/>`;
        }
        else if (kind === 'module')
            over = box('rx="8"') + `<path d="M8 ${y * .7}L${x * .5} 8H-2` +
                `L-8 ${-y * .7}L${-x * .5} -8H2z" fill="#fff"/>`;
        else if (kind === 'road')
        {
            under = box();
            for (const s of [-1, 1])
                over += `<rect x="${x * .85}" y="${s * h * .32 - 5}" ` +
                    `width="${w * .85}" height="10" fill="#fff"/>` +
                    `<path d="M${x * .85} ${s * h * .32}H${-x * .85}" ` +
                    `stroke="#c4161c" stroke-width="10" ` +
                    `stroke-dasharray="${w / 10}"/>`;
        }
        else if (kind === 'bridge')
        {
            under = box('fill-opacity=".45"');
            for (const s of [-1, 1])
            {
                const e = s * (h / 2 - 9);
                over += `<path d="M${x} ${e}H${-x}" stroke="${c}" ` +
                    `stroke-width="18"/><path d="M${x} ${e}H${-x}" ` +
                    `stroke="#fff6" stroke-width="10" ` +
                    `stroke-dasharray="4 ${w / 9}"/>`;
            }
        }
        else if (kind === 'roof')
            over = box() + `<path d="M${x} ${y}H${-x}V0H${x}z" ` +
                `fill="#ffffff28"/><path d="M${x} 0H${-x}" stroke="#0005" ` +
                `stroke-width="6"/>`;
        else if (kind === 'platform')
            over = box() + `<path d="M${x} ${-y - 10}H${-x}M${x} ` +
                `${y + 10}H${-x}" stroke="#fff" stroke-width="6"/>`;
        else if (kind === 'lamp' || kind === 'semaphore')
            over = `<circle r="${w / 2}" fill="${c}" fill-opacity=".35"/>` +
                `<circle r="${w / 5}" fill="${c}"/>`;
        else if (kind === 'tree')
            over = `<ellipse rx="${w / 2}" ry="${h / 2}" fill="${c}"/>` +
                `<ellipse cx="${-w * .1}" cy="${-h * .1}" rx="${w * .3}" ` +
                `ry="${h * .3}" fill="#ffffff2e"/>`;
        else if (kind === 'water')
            under = `<rect x="${x}" y="${y}" width="${w}" height="${h}" ` +
                `rx="${Math.min(w, h) * .4}" fill="${c}"/>`;
        else
            over = box(`fill-opacity="${def.on_track ? .6 : 1}" ` +
                `stroke="#0004" stroke-width="6"`);
        return ({ under, over });
    }
};
