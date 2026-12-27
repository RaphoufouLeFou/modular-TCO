// Onglet Trains : vitesses, sens, composition, et dessin anime.

const Rolling = {
    layer: null,
    last: 0,
    busy: false,
    drawn: '',

    start()
    {
        const svg = document.createElementNS('http://www.w3.org/2000/svg',
                                             'svg');
        svg.id = 'trains';
        svg.setAttribute('aria-hidden', 'true');
        svg.innerHTML = '<g><g></g><g></g><g></g></g>';
        View.svg.after(svg);
        this.layer = svg.firstChild;
        this.saved = 0;
    },

    // relance l'animation si elle dort
    wake()
    {
        if (this.busy) return;
        this.busy = true;
        this.last = performance.now();
        requestAnimationFrame(now => this.frame(now));
    },

    frame(now)
    {
        const dt = Math.min(0.1, Math.max(0, (now - this.last) / 1000));
        this.last = now;
        // en marche pilotee, le code C++ tourne meme sans train en route
        let moving = Drive.on;
        Drive.step(dt);
        for (const t of App.state.trains)
        {
            const run = Trains.live.get(t.id);
            if (run && Trains.step(t, run, dt)) moving = true;
        }
        if (Points.step(dt)) moving = true;
        if (Pages.now === 'track') this.draw();
        Boards.update();
        // garde la position pour la prochaine ouverture
        if (now - this.saved > 3000)
        {
            this.saved = now;
            this.store();
        }
        if (moving) requestAnimationFrame(next => this.frame(next));
        else this.busy = false;
    },

    store()
    {
        for (const t of App.state.trains)
        {
            const run = Trains.live.get(t.id);
            if (run) Trains.note(t, run);
        }
        App.emit('store');
    },

    draw()
    {
        if (App.mode === '3d') return App.emit('trains');
        Live.draw();
        Live.points();
        const [cars] = this.layer.children;
        this.layer.setAttribute('transform', `translate(${View.x} ${View.y})` +
            ` scale(${View.zoom})`);
        const list = App.show.trains === false ? [] : App.state.trains;
        const pieces = Model.piece_map(), poses = [];
        for (const t of list)
        {
            const run = Trains.live.get(t.id);
            if (run) poses.push(...Trains.layout(t, run, pieces));
        }
        // le dessin n'est refait que si la composition change
        const key = JSON.stringify(poses.map(p => p.def));
        if (key !== this.drawn)
        {
            this.drawn = key;
            cars.innerHTML = poses.map(
                p => `<g>${Draw.car(p.def)}</g>`).join('');
        }
        poses.forEach((p, i) => cars.children[i].setAttribute('transform',
            `translate(${p.x.toFixed(1)} ${p.y.toFixed(1)}) ` +
            `rotate(${Geo.deg(p.a).toFixed(2)})`));
    },

    // les tunnels passent au-dessus des trains
    cover()
    {
        this.layer.children[1].innerHTML = App.state.equips.map(e =>
        {
            const def = Model.def(e.ref);
            if (!def.on_track || def.look !== 'box') return '';
            const { w, h } = Model.size(e);
            return `<g ${View.place(Model.equip_pose(e))}>` +
                Draw.equip(def, w, h).over + '</g>';
        }).join('');
    },

    // apercu d'une composition, tete a droite
    strip(t)
    {
        const cars = Trains.cars(t), length = Trains.length(t);
        let x = length, body = '';
        for (const def of cars)
        {
            body += `<g transform="translate(${x - def.w / 2} 0)">` +
                Draw.car(def) + '</g>';
            x -= def.w + Trains.coupling;
        }
        return `<svg viewBox="-10 -70 ${Math.max(1000, length) + 20} 140" ` +
            `aria-hidden="true">${body}</svg>`;
    },

    // ---- onglet ----

    render(panel)
    {
        const s = App.state;
        const button = (text, run, parent = panel) =>
        {
            const b = document.createElement('button');
            b.textContent = text;
            b.onclick = run;
            parent.append(b);
            return b;
        };
        if (!s.pieces.length)
        {
            const p = document.createElement('p');
            p.textContent = "Pose d'abord des rails.";
            panel.append(p);
            return;
        }
        const mode = document.createElement('div');
        mode.className = 'row modes';
        panel.append(mode);
        for (const [text, on] of [['Marche libre', false],
                                  ['Pilotée par le TCO', true]])
            button(text, () => on ? Drive.start() : Drive.stop(), mode)
                .setAttribute('aria-pressed', Drive.on === on);
        for (const t of s.trains) panel.append(this.card(t, button));
        const row = document.createElement('div');
        row.className = 'row';
        panel.append(row);
        button('Ajouter un train', () => this.create(), row);
        if (s.trains.length)
        {
            button(Trains.paused ? 'Repartir' : 'Pause', () => this.pause(),
                   row);
            const p = document.createElement('p');
            p.textContent = Drive.on
                ? 'Les alimentations font rouler les trains, les moteurs ' +
                  'choisissent la voie. Le curseur règle la vitesse à ' +
                  'pleine puissance.'
                : 'Les trains ignorent les feux et les collisions, ' +
                  'et prennent les aiguillages au hasard. En bout de voie, ' +
                  'ils repartent en sens inverse.';
            panel.append(p);
        }
    },

    card(t, button)
    {
        const box = document.createElement('div');
        box.className = 'train';
        box.dataset.id = t.id;
        const max = App.state.settings.max_speed / 10;
        box.innerHTML = `<input class="name" id="train-name-${t.id}"
            aria-label="Nom du train">${this.strip(t)}
            <label for="train-speed-${t.id}">Vitesse <output></output></label>
            <input type="range" id="train-speed-${t.id}" min="0"
                max="${max}" step="1"><div class="row"></div>`;
        const [name, range] = box.querySelectorAll('input');
        name.value = t.name;
        name.onchange = () =>
        {
            t.name = name.value.trim() || 'Train';
            App.commit();
        };
        range.value = (Drive.on ? Drive.limit(t) : t.speed) / 10;
        range.oninput = () =>
        {
            t[Drive.on ? 'top' : 'speed'] = Number(range.value) * 10;
            this.show_speed(t);
            this.wake();
        };
        range.onchange = () => this.store();
        this.show_speed(t, box);
        const row = box.querySelector('.row');
        if (!Drive.on) button('Stop', () =>
        {
            t.speed = range.value = 0;
            this.show_speed(t);
            this.store();
        }, row);
        if (!Drive.on) button('Inverser', () =>
        {
            t.dir = -t.dir;
            this.show_speed(t);
            this.store();
            this.wake();
        }, row);
        button('Placer', () => this.place(t.id), row);
        button('Composer', () => this.compose(t), row);
        if (!Trains.live.has(t.id))
        {
            const p = document.createElement('p');
            p.textContent = 'Pas assez de voie pour ce train.';
            box.append(p);
        }
        return box;
    },

    show_speed(t, box = document.querySelector(`.train[data-id="${t.id}"]`))
    {
        const out = box?.querySelector('output');
        if (out && Drive.on) out.textContent = 'max. ' +
            `${Math.round(Drive.limit(t) / 10)} cm/s`;
        else if (out) out.textContent = t.speed ? `${Math.round(t.speed / 10)} ` +
            `cm/s, marche ${t.dir > 0 ? 'avant' : 'arrière'}` : 'arrêt';
    },

    pause()
    {
        Trains.paused = !Trains.paused;
        this.wake();
        Palette.render();
    },

    // pose la tete du train a l'endroit clique
    place(id)
    {
        Pointer.set_tool({
            hint: 'Clique sur la voie où poser le train. Échap pour annuler.',
            click: pt =>
            {
                const near = Model.nearest(pt.x, pt.y);
                const t = Trains.train(id);
                if (!near || near.dist > Math.max(150, 25 / View.zoom))
                    return App.toast('Clique sur une voie.', 'warn');
                const run = Trains.settle(t, { ...near, way: 1 }) ||
                            Trains.settle(t, { ...near, way: -1 });
                if (!run)
                    return App.toast('Pas assez de voie ici.', 'warn');
                run.key = t.cars.join();
                Trains.live.set(id, run);
                Trains.note(t, run);
                Pointer.set_tool(null);
                App.commit();
            }
        });
    },

    create()
    {
        const free = CONFIG.trains.find(p => p.cars.every(ref =>
            Model.def(ref) && Model.left(ref) >=
            p.cars.filter(r => r === ref).length));
        const t = Trains.add(free?.name || 'Nouveau train',
                             free?.cars || [], free?.speed || 0);
        if (!free) return this.compose(t, true);
        App.commit();
    },

    // choix des vehicules, de la tete vers la queue
    compose(t, fresh = false)
    {
        const cars = [...t.cars];
        const undo = () =>
        {
            if (fresh) App.state.trains = App.state.trains.filter(
                o => o.id !== t.id);
        };
        const box = Dialog.open({ title: `Composer ${t.name}`, body: '',
            lock: fresh, actions: [
                ...(fresh ? [] : [{ text: 'Supprimer le train', run: () =>
                {
                    App.state.trains = App.state.trains.filter(
                        o => o.id !== t.id);
                    App.commit();
                } }]),
                { text: 'Annuler', run: undo },
                { text: 'Appliquer', main: true, run: () =>
                {
                    if (!cars.length)
                    {
                        App.toast('Ajoute au moins un véhicule.', 'warn');
                        return false;
                    }
                    Trains.train(t.id).cars = cars;
                    App.commit();
                } }] });
        const body = box.querySelector('.body');
        const draw = () =>
        {
            body.innerHTML = `${this.strip({ cars })}<h3>De la tête à la
                queue</h3><div class="list"></div><h3>Ajouter</h3>
                <div class="tabs"></div>`;
            const [list, more] = [body.querySelector('.list'),
                                  body.querySelector('.tabs')];
            const add = (parent, text, run, off = false) =>
            {
                const b = document.createElement('button');
                b.type = 'button';
                b.textContent = text;
                b.disabled = off;
                b.onclick = () => { run(); draw(); };
                parent.append(b);
            };
            cars.forEach((ref, i) =>
            {
                const row = document.createElement('div');
                row.className = 'row';
                row.innerHTML = `<label>${App.esc(Model.def(ref).name)}
                    </label>`;
                add(row, '↑', () => cars.splice(i - 1, 2, ref, cars[i - 1]),
                    !i);
                add(row, '↓', () => cars.splice(i, 2, cars[i + 1], ref),
                    i === cars.length - 1);
                add(row, 'Retirer', () => cars.splice(i, 1));
                list.append(row);
            });
            for (const def of App.state.catalog.cars)
            {
                // ce train libere ses vehicules pendant la composition
                const n = list => list.filter(r => r === def.ref).length;
                const left = Model.left(def.ref) + n(t.cars) - n(cars);
                add(more, `${def.name} (${left === Infinity ? '∞' : left})`,
                    () => cars.push(def.ref), left <= 0);
            }
        };
        draw();
    }
};

App.on('change', () => Rolling.wake());
App.on('drive', () => Palette.render());
App.on('rendered', () =>
{
    Rolling.cover();
    Rolling.draw();
});
App.on('train', t => Rolling.show_speed(t));
Palette.add({ id: 'trains', title: 'Trains',
              render: panel => Rolling.render(panel) });
Menubar.add('Affichage', { text: 'Trains',
    on: () => App.show.trains !== false, run()
    {
        App.show.trains = App.show.trains === false;
        Rolling.draw();
    } });
Menubar.add('Édition', { text: 'Pause des trains', key: 'P',
                         on: () => Trains.paused, run: () => Rolling.pause() });
