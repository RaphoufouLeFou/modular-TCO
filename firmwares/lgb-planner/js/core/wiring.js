// Cablage : moteurs vers feux, alimentations vers detecteurs.
// Le plus proche est choisi, sauf choix manuel garde dans e.host.

const Wiring = {
    // tout moteur pose peut commander des feux, meme sans aiguillage
    compute()
    {
        const by_kind = kind => App.state.equips.filter(
            e => Model.def(e.ref)?.kind === kind);
        const motors = by_kind('motor'), signals = by_kind('signal');
        const out = { host: new Map(), load: new Map(), missing: [] };
        for (const ref of new Set(signals.map(e => e.ref)))
            this.share(out, signals.filter(e => e.ref === ref), motors, ref,
                       () => Model.def(ref).per_motor ?? Infinity, () => 1);
        this.share(out, by_kind('detector'), by_kind('module'), 'sensors',
                   e => Model.def(e.ref).sensors ?? Infinity,
                   e => Model.def(e.ref).count || 1);
        return out;
    },

    share(out, items, hosts, pool, room, cost)
    {
        const left = new Map(hosts.map(h => [h, room(h)]));
        const spot = new Map([...items, ...hosts]
            .map(e => [e, Model.equip_pose(e)]));
        const give = (item, host) =>
        {
            if (out.host.has(item.id) || left.get(host) < cost(item)) return;
            left.set(host, left.get(host) - cost(item));
            out.host.set(item.id, host.id);
            const load = out.load.get(host.id) || {};
            load[pool] = (load[pool] || 0) + cost(item);
            out.load.set(host.id, load);
        };
        const pairs = [];
        for (const item of items)
            for (const host of hosts)
            {
                const a = spot.get(item), b = spot.get(host);
                if (item.host === host.id) give(item, host);
                else pairs.push([Math.hypot(a.x - b.x, a.y - b.y),
                                 item, host]);
            }
        pairs.sort((a, b) => a[0] - b[0]);
        for (const [, item, host] of pairs) give(item, host);
        for (const item of items)
            if (!out.host.has(item.id)) out.missing.push(item);
    },

    // feux encore posables avec les moteurs en place
    signal_room(ref)
    {
        const n = App.state.equips.filter(
            e => Model.def(e.ref)?.kind === 'motor').length;
        const per = Model.def(ref).per_motor;
        return per === null || per === undefined ? Infinity
             : n * per - Model.used(ref);
    }
};
