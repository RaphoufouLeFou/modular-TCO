// Edition de la selection et raccourcis clavier.

const Edit = {
    remove()
    {
        if (!App.sel.length) return;
        // la voie reprend au bout laisse libre
        const ids = new Set(App.selected('piece'));
        const link = App.state.joints.find(j => ids.has(j.a) !== ids.has(j.b));
        Model.remove(App.sel);
        if (link) App.active = ids.has(link.a) ? { id: link.b, port: link.pb }
                                               : { id: link.a, port: link.pa };
        App.sel = [];
        App.commit();
        App.emit('select');
    },

    turn(angle)
    {
        const picked = App.selected('piece');
        const equips = App.selected('equip').map(id => Model.equip(id))
            .filter(e => !e.piece);
        if (picked.length)
        {
            const ids = new Set(picked.flatMap(p => [...Model.component(p)]));
            if (Model.stuck(ids))
                return App.toast('Ce groupe contient un rail verrouillé.',
                                 'warn');
            Model.rotate(ids, Geo.rad(angle), Checks.middle([...ids]));
        }
        for (const e of equips) e.a = Geo.wrap(e.a + Geo.rad(angle));
        if (picked.length || equips.length) App.commit();
    },

    // change l'extremite reliee, sinon tourne
    pivot()
    {
        const [item] = App.sel;
        if (App.sel.length !== 1) return Edit.turn(15);
        if (item.type === 'equip')
        {
            const e = Model.equip(item.id), kind = Model.def(e.ref).kind;
            if (!e.piece) return Edit.turn(15);
            if (Model.is_drive(e))
                e.side = e.side === 'left' ? 'right' : 'left';
            else if (kind === 'signal') Edit.reverse(e);
            else e.back = !e.back;
            return App.commit();
        }
        if (item.type !== 'piece') return;
        const p = Model.piece(item.id);
        if (!Model.flip(p)) return Edit.turn(15);
        Model.auto_close();
        App.commit();
    },

    // change le sens d'un feu, qui reste du meme cote de la marche
    reverse(e)
    {
        e.back = !e.back;
        e.side = e.side === 'left' ? 'right' : 'left';
    },

    detach()
    {
        const ids = App.selected('piece');
        if (!ids.length) return;
        Model.detach(ids);
        App.commit();
    },

    lock()
    {
        const list = App.selected('piece').map(id => Model.piece(id));
        const value = !list.every(p => p.locked);
        for (const p of list) p.locked = value;
        if (list.length) App.commit();
    },

    duplicate()
    {
        const s = App.state, ids = new Map(), sel = [];
        const shift = 250;
        for (const id of App.selected('piece'))
        {
            const p = Model.piece(id);
            const copy = Model.add_piece(p.ref,
                { x: p.x + shift, y: p.y + shift, a: p.a });
            if (!copy) break;
            ids.set(id, copy.id);
            sel.push({ type: 'piece', id: copy.id });
        }
        for (const j of [...s.joints])
            if (ids.has(j.a) && ids.has(j.b))
                Model.join(ids.get(j.a), j.pa, ids.get(j.b), j.pb, j.iso);
        for (const id of App.selected('equip'))
        {
            const e = Model.equip(id);
            if (e.of || (e.piece && Model.is_drive(e) && !ids.has(e.piece)))
                continue;
            const copy = Model.add_equip({ ...App.clone(e), id: undefined,
                host: null, label: '', ...(e.piece
                    ? { piece: ids.get(e.piece) || e.piece,
                        s: ids.has(e.piece) ? e.s : Math.max(0, e.s - 60) }
                    : { x: e.x + shift, y: e.y + shift }) });
            if (copy) sel.push({ type: 'equip', id: copy.id });
        }
        if (!sel.length) return;
        App.sel = sel;
        App.commit();
        App.emit('select');
    },

    // choisit la voie alimentee par un module
    link(e)
    {
        Pointer.set_tool({
            hint: 'Clique sur la voie à alimenter. Échap pour annuler.',
            click(pt)
            {
                const near = Model.nearest(pt.x, pt.y);
                if (!near || near.dist > 150)
                    return App.toast('Clique sur une voie.', 'warn');
                Model.equip(e.id).feed = { piece: near.piece, path: near.path,
                                           s: near.s };
                Pointer.set_tool(null);
                App.commit();
            }
        });
    },

    all()
    {
        App.select([
            ...App.state.pieces.map(p => ({ type: 'piece', id: p.id })),
            ...App.state.equips.map(e => ({ type: 'equip', id: e.id }))]);
    }
};

Menubar.add('Édition', { text: 'Annuler', key: 'Ctrl+Z',
                         run: () => App.travel(-1) });
Menubar.add('Édition', { text: 'Rétablir', key: 'Ctrl+Y',
                         run: () => App.travel(1) });
Menubar.add('Édition', { text: 'Tout sélectionner', key: 'Ctrl+A',
                         run: Edit.all });
Menubar.add('Édition', { text: 'Dupliquer', key: 'Ctrl+D',
                         run: Edit.duplicate });
Menubar.add('Édition', { text: 'Supprimer', key: 'Suppr', run: Edit.remove });

document.addEventListener('keydown', e =>
{
    if (Pages.now !== 'track') return;
    if (e.target.closest?.('input, select, textarea, dialog')) return;
    const ctrl = e.ctrlKey || e.metaKey, key = e.key.toLowerCase();
    const run = fn =>
    {
        e.preventDefault();
        fn();
    };
    if (e.key === 'Escape')
    {
        if (App.tool) Pointer.set_tool(null);
        else App.select([]);
        return;
    }
    if (App.tool?.key?.(e)) return e.preventDefault();
    if (ctrl)
    {
        const map = { z: () => App.travel(e.shiftKey ? 1 : -1),
                      y: () => App.travel(1), a: Edit.all, d: Edit.duplicate,
                      s: () => Files.save(), o: () => Files.open() };
        if (map[key]) run(map[key]);
        return;
    }
    const map = { delete: Edit.remove, backspace: Edit.remove,
                  q: () => Edit.turn(-15), e: () => Edit.turn(15),
                  d: Edit.detach, p: () => Rolling.pause(), l: Edit.lock, f: () => View.fit(),
                  '+': () => View.scale(1.3), '-': () => View.scale(1 / 1.3) };
    // la barre d'espace garde son role sur un bouton
    if (key === ' ' && !e.target.closest?.('button')) run(Edit.pivot);
    else if (map[key]) run(map[key]);
});
