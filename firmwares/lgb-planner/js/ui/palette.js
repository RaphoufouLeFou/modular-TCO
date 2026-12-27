// Menu de gauche : onglets et elements a poser.

const Palette = {
    tab: 'rails',

    // { id, title, render(panel), badge() }
    add(tab)
    {
        App.tabs.push(tab);
    },

    start()
    {
        App.on('change', () => this.render());
        App.on('tool', () => this.render());
    },

    go(id)
    {
        this.tab = id;
        Pointer.set_tool(null);
        App.emit('tab');
        this.render();
    },

    render()
    {
        const nav = document.getElementById('tabs');
        const panel = document.getElementById('panel');
        nav.replaceChildren(...App.tabs.map(t =>
        {
            const button = document.createElement('button');
            button.role = 'tab';
            button.setAttribute('aria-selected', t.id === this.tab);
            button.innerHTML = App.esc(t.title) + (t.badge?.() || '');
            button.onclick = () => this.go(t.id);
            return button;
        }));
        const top = panel.scrollTop;
        panel.replaceChildren();
        App.tabs.find(t => t.id === this.tab)?.render(panel);
        panel.scrollTop = top;
    },

    // tuile d'un element du catalogue
    item(def, info)
    {
        const el = document.createElement('div');
        const left = Model.room(def.ref);
        const count = left === Infinity ? '∞'
                                        : `${left}/${left + Model.used(def.ref)}`;
        el.className = 'item' + (left <= 0 ? ' empty' : '') +
            (App.tool?.ref === def.ref ? ' on' : '');
        el.tabIndex = 0;
        el.dataset.ref = def.ref;
        el.innerHTML = Draw.icon(def) +
            `<strong>${App.esc(def.name)}</strong>` +
            `<span class="count" title="Restant">${count}</span>` +
            `<small>${App.esc(info)}</small>`;
        if (def.shape && def.shape !== 'straight')
        {
            const row = document.createElement('div');
            row.className = 'ports';
            const { names, ports } = Geo.shape(def);
            // une seule entree par voie pour le croisement
            const list = def.shape === 'crossing' ? [0, 2] : ports.keys();
            for (const port of list)
            {
                const button = document.createElement('button');
                button.textContent = names[port];
                button.title = 'Poser par cette extrémité';
                button.onclick = e =>
                {
                    e.stopPropagation();
                    this.click(def, port);
                };
                row.append(button);
            }
            el.append(row);
        }
        el.onclick = () =>
        {
            if (!this.dragged) this.click(def, 0);
        };
        el.onkeydown = e =>
        {
            if (e.key === 'Enter' && e.target === el) this.click(def, 0);
        };
        el.onpointerdown = e =>
        {
            this.dragged = false;
            if (e.button === 0 && !e.target.closest('button'))
                this.drag(def, e);
        };
        return el;
    },

    click(def, port)
    {
        if (def.shape) this.append(def, port);
        else Pointer.set_tool(App.tool?.ref === def.ref ? null
                                                        : this.placer(def));
    },

    // ajoute un rail au bout de la voie
    append(def, port)
    {
        Pointer.set_tool(null);
        let piece;
        if (!App.state.pieces.length)
        {
            const pts = App.state.terrain.outline;
            const mid = i => pts.reduce((s, p) => s + p[i], 0) / pts.length;
            piece = Model.add_piece(def.ref, { x: mid(0), y: mid(1), a: 0 });
        }
        else
        {
            const end = App.active || Model.free_ends().pop();
            if (!end)
                return App.toast('Aucune extrémité libre. Glisse le rail ' +
                                 'sur le plan.', 'warn');
            piece = Model.append(def.ref, port, end);
        }
        if (piece) this.placed(piece, port);
    },

    placed(piece, port)
    {
        Model.follow(piece, port);
        Model.auto_close();
        App.sel = [{ type: 'piece', id: piece.id }];
        App.commit();
        App.emit('select');
    },

    // glisser depuis la palette vers le plan
    drag(def, start)
    {
        const tool = this.placer(def);
        let active = false;
        const over = e => document.elementFromPoint(e.clientX, e.clientY)
            ?.closest('#stage');
        const move = e =>
        {
            if (!active)
            {
                if (Math.hypot(e.clientX - start.clientX,
                               e.clientY - start.clientY) < 6) return;
                active = this.dragged = true;
                App.emit('plan');
                // l'onglet n'est pas redessine pour garder le geste
                App.tool = tool;
            }
            View.ghost = '';
            if (over(e)) tool.move(View.to_plan(e), e);
            View.queue();
        };
        const stop = e =>
        {
            removeEventListener('pointermove', move);
            removeEventListener('pointerup', stop);
            removeEventListener('pointercancel', stop);
            if (!active) return;
            const drop = e.type === 'pointerup' && over(e);
            Pointer.set_tool(null);
            if (drop) tool.click(View.to_plan(e), e, null);
        };
        addEventListener('pointermove', move);
        addEventListener('pointerup', stop);
        addEventListener('pointercancel', stop);
    },

    // outil de pose pour un element du catalogue
    placer(def)
    {
        const ghost = body =>
        {
            View.ghost = `<g opacity=".65" pointer-events="none">${body}</g>`;
            View.queue();
        };
        if (def.shape) return this.rail_placer(def, ghost);
        if (def.kind === 'insulator') return this.iso_placer(def, ghost);
        return ({
            ref: def.ref,
            hint: def.kind === 'motor' ? "Clique à côté d'un aiguillage, ou " +
                    'ailleurs pour commander des feux. Échap pour finir.'
                : def.kind === 'manual' ? "Clique à côté d'un aiguillage. " +
                    'Échap pour finir.'
                : 'Clique sur le plan pour poser. Échap pour finir.',
            move(pt)
            {
                const e = Model.fit_equip(def.ref, pt.x, pt.y);
                if (!e) return ghost('');
                const parts = Draw.equip(def, def.w, def.h);
                ghost(`<g ${View.place(Model.equip_pose(e))}>` +
                      parts.under + parts.over + '</g>');
            },
            click(pt)
            {
                const e = Model.fit_equip(def.ref, pt.x, pt.y);
                if (!e)
                    return App.toast(def.kind === 'manual'
                        ? "Pose-le près d'un aiguillage."
                        : 'Pose-le sur une voie.', 'warn');
                const equip = Model.add_equip(e);
                if (!equip) return;
                App.sel = [{ type: 'equip', id: equip.id }];
                App.commit();
                App.emit('select');
            }
        });
    },

    rail_placer(def, ghost)
    {
        const shape = Geo.shape(def);
        let port = 0, last = null;
        // extremite libre la plus proche du pointeur
        const snap = pt =>
        {
            const reach = Math.max(App.state.settings.snap_dist,
                                   30 / View.zoom);
            let best = null;
            for (const e of Model.free_ends())
            {
                const d = Math.hypot(e.x - pt.x, e.y - pt.y);
                if (d < reach && (!best || d < best.d)) best = { ...e, d };
            }
            return best;
        };
        const pose = (pt, end) => end ? Model.pose_on(def.ref, port, end)
            : { x: pt.x - shape.center.x, y: pt.y - shape.center.y, a: 0 };
        return ({
            ref: def.ref,
            move(pt)
            {
                last = pt;
                ghost(`<g fill="none" ${View.place(pose(pt, snap(pt)))}>` +
                      Draw.rails(def) + '</g>');
            },
            key(e)
            {
                if (e.key !== ' ') return false;
                port = (port + 1) % shape.ports.length;
                if (last) this.move(last);
                return true;
            },
            click(pt)
            {
                const end = snap(pt);
                const piece = end ? Model.append(def.ref, port, end)
                                  : Model.add_piece(def.ref, pose(pt, null));
                if (piece) Palette.placed(piece, port);
            }
        });
    },

    iso_placer(def, ghost)
    {
        const find = pt =>
        {
            let best = null;
            for (const j of App.state.joints)
            {
                const p = Model.port(j.a, j.pa);
                const d = Math.hypot(p.x - pt.x, p.y - pt.y);
                if (d < Math.max(100, 30 / View.zoom) &&
                    (!best || d < best.d)) best = { j, p, d };
            }
            return best;
        };
        return ({
            ref: def.ref,
            hint: 'Clique sur un joint entre deux rails. Échap pour finir.',
            move(pt)
            {
                const hit = find(pt);
                ghost(hit ? `<circle cx="${hit.p.x}" cy="${hit.p.y}" ` +
                    `r="${Math.max(50, 14 / View.zoom)}" ` +
                    `fill="${App.esc(def.color)}"/>` : '');
            },
            click(pt)
            {
                const hit = find(pt);
                if (!hit) return App.toast('Pose-le sur un joint.', 'warn');
                if (!Model.insulate(hit.j, def.ref)) return;
                App.sel = [{ type: 'joint', id: hit.j.id }];
                App.commit();
                App.emit('select');
            }
        });
    }
};

Palette.info = def =>
{
    if (def.shape === 'straight') return `${def.ref} · ${def.length} mm`;
    if (def.shape === 'crossing')
        return `${def.ref} · ${def.length} et ${def.length2} mm`;
    if (def.shape) return `${def.ref} · R ${def.radius} mm, ${def.angle}°`;
    if (def.kind === 'insulator') return `écarte de ${def.gap} mm`;
    if (def.kind === 'signal') return `${def.per_motor ?? '∞'} par moteur`;
    if (def.kind === 'module') return `lit ${def.sensors ?? '∞'} capteurs`;
    return `${def.w} × ${def.h} mm`;
};

for (const [id, title, key] of [['rails', 'Rails', 'rails'],
    ['equips', 'Équip.', 'equips'], ['decor', 'Décor', 'decor']])
    Palette.add({ id, title, render(panel)
    {
        const text = document.createElement('p');
        text.textContent = id === 'rails'
            ? "Clique pour ajouter au bout de la voie, ou glisse sur le plan."
            : 'Clique puis pose sur le plan, ou glisse.';
        panel.append(text, ...App.state.catalog[key].map(
            def => Palette.item(def, Palette.info(def))));
    } });
