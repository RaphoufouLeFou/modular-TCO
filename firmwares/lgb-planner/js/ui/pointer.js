// Souris et doigts sur le plan.
// App.tool = { hint, move(pt, ev), click(pt, ev), key(ev), cancel() }

const Pointer = {
    points: new Map(),
    act: null,

    start()
    {
        const svg = View.svg;
        svg.addEventListener('pointerdown', e => this.down(e));
        svg.addEventListener('pointermove', e => this.move(e));
        svg.addEventListener('pointerup', e => this.up(e));
        svg.addEventListener('pointercancel', e => this.up(e, true));
        svg.addEventListener('dblclick', e =>
            App.tool?.finish?.(View.to_plan(e)));
        svg.addEventListener('contextmenu', e => e.preventDefault());
        svg.addEventListener('wheel', e =>
        {
            e.preventDefault();
            const r = svg.getBoundingClientRect();
            View.scale(Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015)),
                       e.clientX - r.left, e.clientY - r.top);
        }, { passive: false });
    },

    set_tool(tool)
    {
        App.tool?.cancel?.();
        App.tool = tool;
        View.ghost = '';
        const hint = document.getElementById('hint');
        hint.hidden = !tool?.hint;
        hint.textContent = tool?.hint || '';
        App.emit('tool');
        View.queue();
    },

    target(e)
    {
        const el = document.elementFromPoint(e.clientX, e.clientY)
            ?.closest?.('.piece, .equip, .joint, .end, .closure, .handle');
        return el ? { type: el.classList[0], id: Number(el.dataset.id),
                      data: el.dataset } : null;
    },

    down(e)
    {
        View.svg.setPointerCapture(e.pointerId);
        View.svg.focus({ preventScroll: true });
        this.points.set(e.pointerId, e);
        if (this.points.size === 2)
        {
            this.cancel();
            const [a, b] = [...this.points.values()];
            this.act = { type: 'pinch',
                dist: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY),
                x: (a.clientX + b.clientX) / 2,
                y: (a.clientY + b.clientY) / 2 };
            return;
        }
        const pt = View.to_plan(e), hit = this.target(e);
        const base = { pt, last: e, x: e.clientX, y: e.clientY, hit,
                       moved: false };
        if (e.button === 1 || e.button === 2)
            this.act = { ...base, type: 'pan' };
        else if (App.tool)
            this.act = { ...base, type: 'tool' };
        else if (hit?.type === 'handle')
            this.act = { ...base, type: 'handle' };
        else if (hit?.type === 'end')
            this.act = { ...base, type: 'end', id: hit.id,
                         port: Number(hit.data.port) };
        else if (hit?.type === 'closure')
            this.act = { ...base, type: 'closure' };
        else if (hit)
            this.act = { ...base, type: 'item' };
        else
            this.act = { ...base, type: e.shiftKey ? 'box' : 'pan' };
    },

    move(e)
    {
        if (this.points.has(e.pointerId)) this.points.set(e.pointerId, e);
        const act = this.act, pt = View.to_plan(e);
        if (!act)
        {
            App.tool?.move?.(pt, e);
            return;
        }
        if (act.type === 'pinch')
        {
            const [a, b] = [...this.points.values()];
            if (!b) return;
            const r = View.svg.getBoundingClientRect();
            const dist = Math.hypot(a.clientX - b.clientX,
                                    a.clientY - b.clientY);
            const x = (a.clientX + b.clientX) / 2;
            const y = (a.clientY + b.clientY) / 2;
            View.x += x - act.x;
            View.y += y - act.y;
            View.scale(dist / act.dist, x - r.left, y - r.top);
            Object.assign(act, { dist, x, y });
            return;
        }
        if (!act.moved && Math.hypot(e.clientX - act.x, e.clientY - act.y) < 5)
            return;
        const first = !act.moved;
        act.moved = true;

        if (act.type === 'pan' || act.type === 'tool')
        {
            View.x += e.clientX - act.last.clientX;
            View.y += e.clientY - act.last.clientY;
            act.last = e;
            View.queue();
        }
        else if (act.type === 'box')
        {
            View.box = { x0: act.pt.x, y0: act.pt.y, x1: pt.x, y1: pt.y };
            View.queue();
        }
        else if (act.type === 'handle')
            App.emit('handle', { data: act.hit.data, pt, free: e.altKey });
        else if (act.type === 'end')
            this.bend(act, pt, first);
        else if (act.type === 'item')
        {
            if (first) this.grab(act, e);
            this.drag(act, pt);
        }
    },

    // tire une extremite : la voie plie dans la limite des joints
    bend(act, pt, first)
    {
        if (first)
        {
            act.ids = Model.component(act.id);
            act.saved = Model.snapshot(act.ids);
            act.from = Model.port(act.id, act.port);
            act.anchor = [...act.ids].pop();
            act.stiff = act.ids.size < 2;
        }
        if (act.stiff) return;
        const dx = pt.x - act.pt.x, dy = pt.y - act.pt.y;
        let low = 0, high = 1;
        const attempt = f =>
        {
            Model.restore(act.saved);
            return Solver.solve(act.ids, { anchor: act.anchor, target: {
                id: act.id, port: act.port,
                x: act.from.x + dx * f, y: act.from.y + dy * f } }).value;
        };
        if (attempt(1) > 1)
        {
            for (let i = 0; i < 6; i++)
            {
                const mid = (low + high) / 2;
                if (attempt(mid) > 1) high = mid;
                else low = mid;
            }
            attempt(low);
        }
        View.queue();
    },

    // prepare le deplacement d'un element
    grab(act, e)
    {
        const { type, id } = act.hit;
        if (type === 'joint') return;
        if (!App.sel.some(s => s.type === type && s.id === id))
            App.select([{ type, id }]);
        if (type === 'equip')
        {
            const equip = Model.equip(id);
            const pose = Model.equip_pose(equip);
            act.equip = equip;
            act.off = { x: pose.x - act.pt.x, y: pose.y - act.pt.y };
            return;
        }
        const picked = App.selected('piece');
        if (e.altKey) Model.detach(picked);
        act.ids = new Set(picked.flatMap(p => [...Model.component(p)]));
        if (Model.stuck(act.ids))
        {
            act.ids = null;
            App.toast('Ce groupe contient un rail verrouillé.', 'warn');
            return;
        }
        act.saved = Model.snapshot(act.ids);
    },

    drag(act, pt)
    {
        const dx = pt.x - act.pt.x, dy = pt.y - act.pt.y;
        if (act.equip)
        {
            const e = act.equip, def = Model.def(e.ref);
            const x = pt.x + act.off.x, y = pt.y + act.off.y;
            // deplace a la main : il ne suit plus son feu ou son isolant
            delete e.of;
            const drive = Model.is_drive(e);
            if (e.piece || drive)
            {
                const fit = Model.fit_equip(e.ref, pt.x, pt.y,
                                            drive ? 250 : Infinity);
                const other = fit?.piece && drive && Model.drive_of(fit.piece);
                if (!fit || (other && other !== e)) return;
                if (!fit.piece) for (const key of ['piece', 'path', 's'])
                    delete e[key];
                // garde le sens choisi quand on reste du meme cote
                if (fit.side === e.side) fit.back = e.back;
                if (drive && fit.piece && fit.piece === e.piece)
                    fit.s = e.s;
                fit.label = e.label;
                Object.assign(e, fit);
            }
            else
                Object.assign(e, { x, y });
        }
        else if (act.ids)
        {
            Model.restore(act.saved);
            for (const p of App.state.pieces)
                if (act.ids.has(p.id))
                {
                    p.x += dx;
                    p.y += dy;
                }
        }
        View.queue();
    },

    up(e, abort = false)
    {
        this.points.delete(e.pointerId);
        const act = this.act;
        if (!act) return;
        if (act.type === 'pinch')
        {
            if (!this.points.size) this.act = null;
            return;
        }
        this.act = null;
        if (abort) return this.cancel(act);
        const pt = View.to_plan(e);

        if (act.type === 'tool')
        {
            if (!act.moved) App.tool?.click(pt, e, act.hit);
        }
        else if (act.type === 'pan')
        {
            if (!act.moved && !App.tool && e.button === 0) App.select([]);
        }
        else if (act.type === 'box')
        {
            if (View.box) this.pick_box(View.box, App.sel);
            View.box = null;
        }
        else if (act.type === 'handle')
        {
            if (act.moved) App.commit();
            else App.emit('handle-click', act.hit.data);
        }
        else if (act.type === 'closure')
        {
            const c = App.closures[Number(act.hit.data.index)];
            if (!c) return;
            if (c.effort.value > 1)
                return App.toast('Trop forcé. Ajoute ou change un rail, ou ' +
                    'augmente la limite dans Personnaliser.', 'warn');
            Model.close(c.p, c.q);
            App.commit();
        }
        else if (act.type === 'end')
        {
            if (act.moved)
            {
                Model.auto_close();
                App.commit();
            }
            else
            {
                App.active = { id: act.id, port: act.port };
                App.emit('select');
            }
        }
        else if (act.type === 'item')
        {
            if (!act.moved) this.pick(act.hit, e.shiftKey || e.ctrlKey);
            else if (act.ids || act.equip)
            {
                if (act.ids) Model.auto_close(act.ids);
                App.commit();
            }
        }
        View.queue();
    },

    // un second doigt annule le geste en cours
    cancel(act = this.act)
    {
        if (act?.moved && ['item', 'end', 'handle'].includes(act.type))
        {
            App.rollback();
            App.changed();
        }
        View.box = null;
        this.act = null;
    },

    pick(hit, add)
    {
        const item = { type: hit.type, id: hit.id };
        const same = s => s.type === item.type && s.id === item.id;
        if (!add) return App.select([item]);
        App.select(App.sel.some(same) ? App.sel.filter(s => !same(s))
                                      : [...App.sel, item]);
    },

    pick_box({ x0, y0, x1, y1 }, base)
    {
        const inside = p => p.x > Math.min(x0, x1) && p.x < Math.max(x0, x1) &&
                            p.y > Math.min(y0, y1) && p.y < Math.max(y0, y1);
        const out = [...base];
        const add = (type, id) =>
        {
            if (!out.some(s => s.type === type && s.id === id))
                out.push({ type, id });
        };
        for (const p of App.state.pieces)
            if (inside(Geo.apply(p, Model.shape(p).center)))
                add('piece', p.id);
        for (const e of App.state.equips)
            if (inside(Model.equip_pose(e))) add('equip', e.id);
        App.select(out);
    }
};
