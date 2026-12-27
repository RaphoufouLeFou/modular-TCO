// Terrain : rectangle, polygone et zones interdites.

const Terrain = {
    snap(pt, free)
    {
        const r = v => free ? Math.round(v) : Math.round(v / 50) * 50;
        return [r(pt.x), r(pt.y)];
    },

    // outil de trace d'un polygone
    trace(done, hint)
    {
        const pts = [];
        const draw = next =>
        {
            const px = 1 / View.zoom, all = next ? [...pts, next] : pts;
            View.ghost = all.length ? `<g pointer-events="none">` +
                `<path d="M${all.map(p => p.join(' ')).join('L')}" ` +
                `fill="var(--pick)" fill-opacity=".15" stroke="var(--pick)" ` +
                `stroke-width="${2.5 * px}"/>` + all.map(([x, y], i) =>
                `<circle cx="${x}" cy="${y}" r="${(i ? 5 : 9) * px}" ` +
                `fill="var(--pick)"/>`).join('') + '</g>' : '';
            View.queue();
        };
        const finish = () =>
        {
            const list = pts.filter((p, i) => !i || Math.hypot(
                p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) > 1);
            if (list.length < 3 || Geo.area(list) < 1000)
                return App.toast('Il faut au moins 3 points.', 'warn');
            Pointer.set_tool(null);
            done(list);
            App.commit();
        };
        Pointer.set_tool({
            hint, finish,
            move: (pt, e) => draw(this.snap(pt, e.altKey)),
            click: (pt, e) =>
            {
                const p = this.snap(pt, e.altKey), [first] = pts;
                if (first && pts.length > 2 && Math.hypot(p[0] - first[0],
                    p[1] - first[1]) < 14 / View.zoom) return finish();
                pts.push(p);
                draw();
            },
            key: e =>
            {
                if (e.key === 'Enter') finish();
                else if (e.key === 'Backspace') { pts.pop(); draw(); }
                else return false;
                return true;
            }
        });
    },

    poly(index)
    {
        const t = App.state.terrain;
        return index < 0 ? t.outline : t.forbidden[index].points;
    },

    render(panel)
    {
        const t = App.state.terrain;
        const xs = t.outline.map(p => p[0]), ys = t.outline.map(p => p[1]);
        const w = (Math.max(...xs) - Math.min(...xs)) / 1000;
        const h = (Math.max(...ys) - Math.min(...ys)) / 1000;
        panel.innerHTML = `<h2>Terrain</h2>
            <p>${(Geo.area(t.outline) / 1e6).toFixed(1)} m². Tire les points
            pour les déplacer, clique sur un petit point pour en ajouter un,
            sur un gros pour le retirer.</p>
            <div class="row">
            <label>Largeur (m)<input id="ground-w" type="number" step="0.1"
                min="0.5" value="${w}"></label>
            <label>Hauteur (m)<input id="ground-h" type="number" step="0.1"
                min="0.5" value="${h}"></label></div>
            <div class="row"><button id="ground-rect">Rectangle</button>
            <button id="ground-poly">Tracer un polygone</button></div>
            <h2>Zones interdites</h2>
            <div id="ground-list"></div>
            <button id="ground-ban">Tracer une zone interdite</button>`;
        const get = id => panel.querySelector('#' + id);
        get('ground-rect').onclick = () =>
        {
            const x = get('ground-w').value * 1000;
            const y = get('ground-h').value * 1000;
            if (!(x >= 500 && y >= 500))
                return App.toast('Dimensions trop petites.', 'warn');
            t.outline = [[0, 0], [x, 0], [x, y], [0, y]];
            App.commit();
            View.fit();
        };
        const help = 'Clique les sommets, puis le premier point ou Entrée ' +
                     'pour fermer. Alt : sans grille.';
        get('ground-poly').onclick = () => this.trace(
            pts => { App.state.terrain.outline = pts; }, help);
        get('ground-ban').onclick = () => this.trace(pts =>
        {
            const list = App.state.terrain.forbidden;
            list.push({ name: `Zone ${list.length + 1}`, points: pts });
        }, help);
        t.forbidden.forEach((f, i) =>
        {
            const row = document.createElement('div');
            row.className = 'row';
            row.innerHTML = `<label>Nom<input id="ban-${i}"></label>
                <label>Haut. (mm)<input id="ban-high-${i}" type="number"
                min="0" step="10"></label>
                <button>Retirer</button>`;
            const [input, high] = row.querySelectorAll('input');
            high.value = f.height ?? App.state.settings.block_height;
            high.onchange = () =>
            {
                f.height = Math.max(0, Number(high.value) || 0);
                App.commit();
            };
            input.value = f.name;
            input.onchange = () =>
            {
                f.name = input.value;
                App.commit();
            };
            row.querySelector('button').onclick = () =>
            {
                App.state.terrain.forbidden.splice(i, 1);
                App.commit();
            };
            get('ground-list').append(row);
        });
    }
};

Palette.add({ id: 'terrain', title: 'Terrain',
              render: panel => Terrain.render(panel) });

// poignees des sommets
App.on('layers', layers =>
{
    const t = App.state.terrain, px = 1 / View.zoom;
    for (const [i, f] of t.forbidden.entries())
    {
        const n = f.points.length;
        const x = f.points.reduce((s, p) => s + p[0], 0) / n;
        const y = f.points.reduce((s, p) => s + p[1], 0) / n;
        if (App.show.labels) layers.push(View.label(x, y, f.name));
    }
    if (Palette.tab !== 'terrain' || App.tool) return;
    for (let k = -1; k < t.forbidden.length; k++)
        Terrain.poly(k).forEach(([x, y], i, pts) =>
        {
            const [nx, ny] = pts[(i + 1) % pts.length];
            const dot = (cx, cy, r, mid) => layers.push(
                `<circle class="handle knob" data-poly="${k}" data-at="${i}" ` +
                `data-mid="${mid}" cx="${cx}" cy="${cy}" r="${r * px}" ` +
                `fill="var(--raised)" stroke="var(--pick)" ` +
                `stroke-width="${3 * px}"/>`);
            dot((x + nx) / 2, (y + ny) / 2, 5, 1);
            dot(x, y, 9, 0);
        });
});

App.on('handle', ({ data, pt, free }) =>
{
    if (data.mid === '1') return;
    Terrain.poly(Number(data.poly))[Number(data.at)] = Terrain.snap(pt, free);
    View.queue();
});

App.on('handle-click', data =>
{
    const pts = Terrain.poly(Number(data.poly)), i = Number(data.at);
    if (data.mid === '1')
    {
        const [ax, ay] = pts[i], [bx, by] = pts[(i + 1) % pts.length];
        pts.splice(i + 1, 0, [(ax + bx) / 2, (ay + by) / 2]);
    }
    else if (pts.length > 3) pts.splice(i, 1);
    App.commit();
});
