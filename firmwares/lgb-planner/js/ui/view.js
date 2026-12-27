// Rendu du plan : zoom, deplacement, couches SVG.

const View = {
    x: 0, y: 0, zoom: 0.1,     // pixels par mm
    ghost: '',                 // apercu de l'outil en cours
    box: null,                 // rectangle de selection
    focus: null,               // point signale par une verification
    svg: null,
    queued: false,
    fitted: false,             // deja cadre une fois a l'ecran

    start()
    {
        this.svg = document.getElementById('plan');
        const ro = new ResizeObserver(() => this.queue());
        ro.observe(this.svg);
        for (const e of ['change', 'select', 'view', 'tab'])
            App.on(e, () => this.queue());
        App.on('loaded', () => this.fit());
        document.getElementById('zoom-in').onclick = () => this.scale(1.3);
        document.getElementById('zoom-out').onclick = () => this.scale(1 / 1.3);
        document.getElementById('zoom-fit').onclick = () => this.fit();
    },

    queue()
    {
        if (this.queued) return;
        this.queued = true;
        requestAnimationFrame(() =>
        {
            this.queued = false;
            this.render();
        });
    },

    to_plan(event)
    {
        const r = this.svg.getBoundingClientRect();
        return ({ x: (event.clientX - r.left - this.x) / this.zoom,
                  y: (event.clientY - r.top - this.y) / this.zoom });
    },

    scale(factor, px, py)
    {
        if (App.mode === '3d') return App.emit('zoom', factor);
        const r = this.svg.getBoundingClientRect();
        px ??= r.width / 2;
        py ??= r.height / 2;
        const next = Math.min(4, Math.max(0.01, this.zoom * factor));
        this.x = px - (px - this.x) * next / this.zoom;
        this.y = py - (py - this.y) * next / this.zoom;
        this.zoom = next;
        this.queue();
    },

    fit()
    {
        App.emit('fit');
        const pts = App.state.terrain.outline;
        const r = this.svg.getBoundingClientRect();
        this.fitted = r.width > 0;
        if (!r.width) return;
        const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
        const x = Math.min(...xs), y = Math.min(...ys);
        const w = Math.max(...xs) - x, h = Math.max(...ys) - y;
        this.zoom = Math.min((r.width - 40) / w, (r.height - 90) / h);
        this.x = (r.width - w * this.zoom) / 2 - x * this.zoom;
        this.y = (r.height - 30 - h * this.zoom) / 2 - y * this.zoom;
        this.queue();
    },

    // amene un point au centre et le signale
    show(at, zoom = 0.35)
    {
        App.emit('plan');
        const r = this.svg.getBoundingClientRect();
        this.zoom = Math.max(this.zoom, zoom);
        this.x = r.width / 2 - at.x * this.zoom;
        this.y = r.height / 2 - at.y * this.zoom;
        this.focus = at;
        clearTimeout(this.timer);
        this.timer = setTimeout(() =>
        {
            this.focus = null;
            this.queue();
        }, 2500);
        this.queue();
    },

    path(points)
    {
        return 'M' + points.map(p => p.join(' ')).join('L') + 'z';
    },

    place(pose)
    {
        return `transform="translate(${Draw.n(pose.x)} ${Draw.n(pose.y)}) ` +
            `rotate(${Draw.n(Geo.deg(pose.a))})"`;
    },

    // texte de taille constante a l'ecran
    label(x, y, text, color = 'var(--ink)', size = 13)
    {
        const s = size / this.zoom;
        return `<text x="${x}" y="${y}" font-size="${s}" fill="${color}" ` +
            `stroke="var(--ground)" stroke-width="${s / 4}" ` +
            `paint-order="stroke" text-anchor="middle" ` +
            `dominant-baseline="central">${App.esc(text)}</text>`;
    },

    effort_color(value)
    {
        return value > 1 ? 'var(--stop)' : value > 0.5 ? 'var(--warn)'
                                                       : 'var(--go)';
    },

    render()
    {
        const s = App.state, px = 1 / this.zoom;
        if (!s || !this.svg.clientWidth || App.mode === '3d') return;
        const layers = [this.draw_ground(), this.draw_zones(),
            this.draw_decor('under'), this.draw_pieces(),
            this.draw_decor('over'), this.draw_joints(), this.draw_labels(),
            this.draw_closures(), this.draw_ends()];
        App.emit('layers', layers);
        layers.push(this.ghost);
        if (this.box)
        {
            const { x0, y0, x1, y1 } = this.box;
            layers.push(`<rect x="${Math.min(x0, x1)}" y="${Math.min(y0, y1)}" ` +
                `width="${Math.abs(x1 - x0)}" height="${Math.abs(y1 - y0)}" ` +
                `fill="var(--pick)" fill-opacity=".12" stroke="var(--pick)" ` +
                `stroke-width="${1.5 * px}"/>`);
        }
        if (this.focus)
            layers.push(`<circle cx="${this.focus.x}" cy="${this.focus.y}" ` +
                `r="${34 * px}" fill="none" stroke="var(--stop)" ` +
                `stroke-width="${4 * px}"/>`);
        this.svg.innerHTML = `<g transform="translate(${this.x} ${this.y}) ` +
            `scale(${this.zoom})">${layers.join('')}</g>${this.draw_scale()}`;
        this.svg.classList.toggle('aim', !!App.tool);
        App.emit('rendered');
    },

    draw_ground()
    {
        const { outline, forbidden } = App.state.terrain, px = 1 / this.zoom;
        const xs = outline.map(p => p[0]), ys = outline.map(p => p[1]);
        const x0 = Math.min(...xs), x1 = Math.max(...xs);
        const y0 = Math.min(...ys), y1 = Math.max(...ys);
        let fine = '', main = '';
        const step = this.zoom > 0.12 ? 100 : 500;
        for (let x = Math.ceil(x0 / step) * step; x <= x1; x += step)
            if (x % 1000) fine += `M${x} ${y0}V${y1}`;
            else main += `M${x} ${y0}V${y1}`;
        for (let y = Math.ceil(y0 / step) * step; y <= y1; y += step)
            if (y % 1000) fine += `M${x0} ${y}H${x1}`;
            else main += `M${x0} ${y}H${x1}`;
        const d = this.path(outline);
        return `<clipPath id="area"><path d="${d}"/></clipPath>` +
            `<pattern id="ban" width="80" height="80" ` +
            `patternUnits="userSpaceOnUse" patternTransform="rotate(45)">` +
            `<rect width="36" height="80" fill="var(--stop)" ` +
            `fill-opacity=".35"/></pattern>` +
            `<path d="${d}" fill="var(--ground)"/>` +
            `<g clip-path="url(#area)" fill="none">` +
            `<path d="${fine}" stroke="var(--grid)" stroke-width="${px}"/>` +
            `<path d="${main}" stroke="var(--grid-main)" ` +
            `stroke-width="${px}"/></g>` +
            forbidden.map(f => `<path d="${this.path(f.points)}" ` +
                `fill="url(#ban)" stroke="var(--stop)" ` +
                `stroke-width="${1.5 * px}"/>`).join('') +
            `<path d="${d}" fill="none" stroke="var(--ink)" ` +
            `stroke-width="${2 * px}"/>`;
    },

    draw_zones()
    {
        if (!App.show.zones) return '';
        let out = '';
        const { electric } = App.report;
        for (const p of App.state.pieces)
        {
            const shape = Model.shape(p);
            for (const path of shape.paths)
                out += `<path ${this.place(p)} d="${Draw.offset(path, 0)}" ` +
                    `fill="none" stroke="${electric.zone_at(p.id,
                        path.from)?.color}" stroke-width="150" ` +
                    `stroke-opacity=".5"/>`;
        }
        return out;
    },

    draw_pieces()
    {
        const picked = new Set(App.selected('piece')), px = 1 / this.zoom;
        const bad = new Set(App.report.list.filter(c => c.level === 'error')
            .flatMap(c => c.pieces));
        return App.state.pieces.map(p =>
        {
            const def = Model.def(p.ref), t = Draw.track(def);
            const halo = picked.has(p.id) ? 'var(--pick)'
                       : bad.has(p.id) ? 'var(--stop)' : '';
            const wide = App.state.settings.track_width;
            return `<g class="piece" data-id="${p.id}" fill="none" ` +
                `${this.place(p)}><path d="${t.axis}" stroke="${halo ||
                    '#0000'}" stroke-opacity=".45" ` +
                `stroke-width="${wide + (halo ? 10 * px : 0)}"/>` +
                Draw.rails(def, p.id) + '</g>';
        }).join('');
    },

    draw_decor(layer)
    {
        const picked = new Set(App.selected('equip')), px = 1 / this.zoom;
        let out = '';
        for (const e of App.state.equips)
        {
            const def = Model.def(e.ref), pose = Model.equip_pose(e);
            const { w, h } = Model.size(e);
            const body = Draw.equip(def, w, h)[layer];
            if (layer === 'over' && def.kind === 'module' && e.feed)
            {
                const p = Model.piece(e.feed.piece);
                const q = Geo.apply(p, Geo.along(
                    Model.shape(p).paths[e.feed.path], e.feed.s));
                out += `<path d="M${pose.x} ${pose.y}L${q.x} ${q.y}" ` +
                    `stroke="${App.esc(def.color)}" stroke-width="${3 * px}"/>` +
                    `<circle cx="${q.x}" cy="${q.y}" r="${5 * px}" ` +
                    `fill="${App.esc(def.color)}"/>`;
            }
            if (!body && layer === 'under') continue;
            const mark = picked.has(e.id) && layer === 'over'
                ? `<rect x="${-w / 2 - 4 * px}" y="${-h / 2 - 4 * px}" ` +
                  `width="${w + 8 * px}" height="${h + 8 * px}" fill="none" ` +
                  `stroke="var(--pick)" stroke-width="${3 * px}"/>` : '';
            // cible minimale de 20 px pour les petits elements
            const hit = Math.max(20 * px, Math.min(w, h));
            out += `<g class="equip" data-id="${e.id}" ${this.place(pose)}>` +
                (layer === 'over' && !def.on_track ? `<rect x="${-hit / 2}" ` +
                `y="${-hit / 2}" width="${hit}" height="${hit}" ` +
                `fill="#0000"/>` : '') + body + mark + '</g>';
        }
        return out;
    },

    draw_joints()
    {
        const px = 1 / this.zoom, map = Model.piece_map();
        const picked = new Set(App.selected('joint'));
        let out = '';
        for (const j of App.state.joints)
        {
            const at = Geo.apply(map.get(j.a),
                                 Model.shape(map.get(j.a)).ports[j.pa]);
            const { value } = Solver.effort(j, map);
            const hit = Math.min(12 * px, 34);
            let body = `<circle r="${hit}" fill="#0000"/>`;
            if (j.iso)
            {
                const def = Model.def(j.iso);
                const w = Math.max(def.w, 8 * px);
                body += `<rect x="${def.gap / 2 - w / 2}" y="-52" ` +
                    `width="${w}" height="104" rx="4" stroke="#fff" ` +
                    `stroke-width="${1.5 * px}" fill="${App.esc(def.color)}"/>`;
            }
            else if (App.show.joints && (value > 0.02 || this.zoom > 0.25))
                body += `<circle r="${Math.min(4 * px, 16)}" ` +
                    `fill="${value > 0.02 ? this.effort_color(value)
                                          : 'var(--soft)'}"/>`;
            if (picked.has(j.id))
                body += `<circle r="${hit * 1.4}" fill="none" ` +
                    `stroke="var(--pick)" stroke-width="${3 * px}"/>`;
            out += `<g class="joint" data-id="${j.id}" ` +
                `${this.place(at)}>${body}</g>`;
        }
        return out;
    },

    draw_labels()
    {
        if (!App.show.labels) return '';
        let out = '';
        for (const p of App.state.pieces)
        {
            const text = [p.label, p.locked ? '(verrouillé)' : '']
                .filter(Boolean).join(' ');
            if (!text) continue;
            const c = Geo.apply(p, Model.shape(p).center);
            out += this.label(c.x, c.y, text);
        }
        for (const e of App.state.equips)
        {
            const c = Model.equip_pose(e), def = Model.def(e.ref);
            const { h } = Model.size(e);
            const text = e.label || (def.look && this.zoom > 0.12 &&
                                     !['tree', 'lamp', 'semaphore'].includes(def.look) ? def.name : '');
            if (text) out += this.label(c.x,
                def.kind ? c.y - h / 2 - 12 / this.zoom : c.y, text);
        }
        if (App.show.zones)
            for (const z of App.report.electric.zones)
            {
                const ids = [...z.pieces];
                const p = Model.piece(ids[ids.length >> 1]);
                const c = Geo.apply(p, Model.shape(p).center);
                out += this.label(c.x, c.y, z.name, z.color, 17);
            }
        return out;
    },

    draw_ends()
    {
        const px = 1 / this.zoom, on = App.active;
        return Model.free_ends().map(e =>
        {
            const active = on && on.id === e.id && on.port === e.port;
            const r = (active ? 11 : 7) * px;
            const x = e.x + Math.cos(e.a) * 14 * px;
            const y = e.y + Math.sin(e.a) * 14 * px;
            return `<g class="end" data-id="${e.id}" data-port="${e.port}">` +
                `<circle cx="${x}" cy="${y}" r="${18 * px}" fill="#0000"/>` +
                `<circle cx="${x}" cy="${y}" r="${r}" fill="${active
                    ? 'var(--pick)' : 'var(--ground)'}" stroke="var(--pick)" ` +
                `stroke-width="${2.5 * px}"/>` + (active
                    ? `<path d="M${x - 5 * px} ${y}h${10 * px}M${x} ` +
                      `${y - 5 * px}v${10 * px}" stroke="var(--ground)" ` +
                      `stroke-width="${2.5 * px}"/>` : '') + '</g>';
        }).join('');
    },

    draw_closures()
    {
        const px = 1 / this.zoom;
        return App.closures.map(({ p, q, dist, effort }, i) =>
        {
            const color = this.effort_color(effort.value);
            const mx = (p.x + q.x) / 2, my = (p.y + q.y) / 2;
            const text = effort.value <= 1
                ? `Fermer : ${dist.toFixed(0)} mm, ${effort.angle.toFixed(1)}°`
                : `${dist.toFixed(0)} mm : trop forcé, ` +
                  `${effort.angle.toFixed(1)}°`;
            const w = (text.length * 7 + 20) * px, h = 28 * px;
            const y = my - 60 * px;
            return `<g class="closure knob" data-index="${i}">` +
                `<path d="M${p.x} ${p.y}L${q.x} ${q.y}M${mx} ${my}V${y}" ` +
                `stroke="${color}" stroke-width="${3 * px}"/>` +
                `<rect x="${mx - w / 2}" y="${y - h / 2}" width="${w}" ` +
                `height="${h}" rx="${6 * px}" fill="${color}"/>` +
                `<text x="${mx}" y="${y}" font-size="${13 * px}" ` +
                `fill="light-dark(#fff, #111)" text-anchor="middle" ` +
                `dominant-baseline="central">${text}</text></g>`;
        }).join('');
    },

    // echelle en bas a gauche
    draw_scale()
    {
        const step = [100, 200, 500, 1000, 2000, 5000]
            .find(v => v * this.zoom > 60) || 10000;
        const w = step * this.zoom, y = this.svg.clientHeight - 18;
        return `<path d="M14 ${y - 6}v6h${w}v-6" fill="none" ` +
            `stroke="var(--ink)" stroke-width="2"/><text x="${20 + w}" ` +
            `y="${y}" font-size="13" fill="var(--ink)">${step >= 1000
                ? step / 1000 + ' m' : step / 10 + ' cm'}</text>`;
    }
};
