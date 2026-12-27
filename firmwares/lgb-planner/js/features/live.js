// Etat du materiel sur le plan 2D : aiguilles, lampes des feux, capteurs et
// sens du courant. Dessine par-dessus les trains, sans refaire le plan.

const Live = {
    seen: '',
    colors: ['#ff3b30', '#2fd35a', '#ffb020', '#ffffff', '#ffb020'],

    draw()
    {
        const layer = Rolling.layer.children[2];
        const key = Drive.on ? `${Hardware.version}/${View.zoom}` : '';
        if (key === this.seen) return;
        this.seen = key;
        layer.innerHTML = Drive.on ? this.tracks() + this.sensors() +
            this.signals() + this.feeds() : '';
    },

    // lames dans le dessin du plan, sous les trains
    points()
    {
        if (this.moved === Points.version) return;
        this.moved = Points.version;
        for (const p of Points.list())
            View.svg.querySelector(`.piece[data-id="${p.id}"] .blades`)
                ?.setAttribute('d', Draw.blades(Model.shape(p),
                                                Points.at(p.id)));
    },

    // branche empruntee par chaque aiguillage
    tracks()
    {
        return App.state.pieces.filter(
            p => Model.def(p.ref).shape === 'turnout').map(p =>
        {
            const board = [...Hardware.boards.values()].find(
                b => b.piece === p.id);
            const path = Model.shape(p).paths[
                Hardware.is_straight(p.id) ? 0 : 1];
            return `<path ${View.place(p)} d="${Draw.offset(path, 0)}" ` +
                `fill="none" stroke="#ffc400" stroke-width="12" ` +
                `stroke-opacity="${board?.state === 2 ? .35 : .95}"/>`;
        }).join('');
    },

    sensors()
    {
        const { host } = App.report.wiring, px = 1 / View.zoom;
        let out = '';
        for (const e of App.state.equips)
        {
            if (!Number.isInteger(e.sensor)) continue;
            const board = Hardware.board_of(host.get(e.id));
            Drive.spots(e).forEach((p, i) =>
            {
                if (board?.sensors[e.sensor + i])
                    out += `<circle cx="${Draw.n(p.x)}" cy="${Draw.n(p.y)}" ` +
                        `r="${Math.max(22, 7 * px)}" fill="#ff3b30" ` +
                        `stroke="#fff" stroke-width="${2 * px}"/>`;
            });
        }
        return out;
    },

    // une pastille par lampe allumee
    signals()
    {
        const px = 1 / View.zoom, r = Math.max(13, 5 * px);
        return App.state.equips.filter(
            e => Model.def(e.ref).kind === 'signal').map(e =>
        {
            const p = Model.equip_pose(e);
            const lit = Hardware.lights(e).map((v, i) => [v, i])
                .filter(l => l[0] > 0.08)
                .flatMap(l => l[1] === 4 ? [l, l] : [l]);
            const w = Math.max(1, lit.length) * r * 2 + r;
            return `<g transform="translate(${Draw.n(p.x)} ${Draw.n(p.y)})">` +
                `<rect x="${-w / 2}" y="${-r * 1.5}" width="${w}" ` +
                `height="${r * 3}" rx="${r}" fill="#17191b"/>` +
                lit.map(([v, i], n) => `<circle cx="${(n - (lit.length - 1) /
                    2) * r * 2}" r="${r * .8}" fill="${this.colors[i]}" ` +
                    `fill-opacity="${v.toFixed(2)}"/>`).join('') + '</g>';
        }).join('');
    },

    // sens de marche d'un niveau positif, au point d'alimentation
    feeds()
    {
        return App.state.equips.filter(e => e.feed &&
            Ports.kind(e) === 'module').map(e =>
        {
            const { piece, path, s } = e.feed, p = Model.piece(piece);
            const shape = p && Model.shape(p).paths[path];
            const { way, module } = p ? App.report.electric.drive(piece, path)
                                      : {};
            if (!shape || !way || module !== e) return '';
            const at = Geo.apply(p, Geo.along(shape, s));
            const level = Hardware.boards.get(e.port)?.level || 0;
            const turn = Geo.deg(at.a) + (way * (level < 0 ? -1 : 1) < 0
                ? 180 : 0);
            return `<path transform="translate(${Draw.n(at.x)} ` +
                `${Draw.n(at.y)}) rotate(${Draw.n(turn)})" d="M-34 -24L34 0` +
                `L-34 24z" fill="${level ? '#2f9e44' : '#868e96'}" ` +
                `stroke="#fff" stroke-width="5"/>`;
        }).join('');
    }
};

// autre circuit : les lames repartent de zero
App.on('loaded', () =>
{
    Points.now.clear();
    Points.taken.clear();
    Points.version++;
});
