// Onglet Cartes : etat du materiel simule, ordres directs a la main, choix
// du code C++ et journal. Sert aussi de menu de gauche au TCO en marche.

const Boards = {
    shown: [],           // [{ box, draw }]
    seen: -1,

    // remplit un element et le garde a jour tant qu'il est dans la page
    mount(box)
    {
        const view = { box, parts: [] };
        view.fill = () => this.fill(view);
        this.shown = this.shown.filter(v => v.box.isConnected);
        this.shown.push(view);
        view.fill();
    },

    refill()
    {
        for (const view of this.shown)
            if (view.box.isConnected) view.fill();
    },

    // appele a chaque image
    update()
    {
        if (this.seen === Hardware.version) return;
        this.seen = Hardware.version;
        for (const view of this.shown)
            if (view.box.isConnected) for (const draw of view.parts) draw();
    },

    node(tag, text = '', name = '')
    {
        const el = document.createElement(tag);
        el.textContent = text;
        if (name) el.className = name;
        return el;
    },

    button(text, run, title = '')
    {
        const b = this.node('button', text);
        b.title = title;
        b.onclick = run;
        return b;
    },

    fill(view)
    {
        view.parts = [];
        const top = view.box.scrollTop;
        view.box.replaceChildren();
        view.box.append(this.logic());
        const list = Ports.boards().sort((a, b) => a.port - b.port);
        if (!list.length)
            view.box.append(this.node('p', 'Pose un moteur ou un module ' +
                "d'alimentation, onglet Équip."));
        else if (!Drive.on)
            view.box.append(this.node('p', 'Passe en marche pilotée pour ' +
                'donner des ordres.'));
        for (const e of list)
            view.box.append(this.card(e, view.parts));
        view.box.append(this.journal(view.parts));
        view.box.scrollTop = top;
        this.seen = -1;
        for (const draw of view.parts) draw();
    },

    // ---- code C++ ----

    logic()
    {
        const box = this.node('div', '', 'board');
        const row = this.node('div', '', 'row');
        const select = this.node('select');
        select.setAttribute('aria-label', 'Code C++');
        select.id = 'logic-source';
        const { source, file } = Backend;
        for (const [value, text] of [['example', 'Exemple fourni'],
            ['file', file ? file.name : 'Mon fichier .wasm'],
            ['none', 'Aucun, ordres à la main']])
            select.append(new Option(text, value, false, value === source));
        select.onchange = () =>
        {
            if (select.value === 'file' && !file) this.pick(select);
            else Backend.use(select.value);
        };
        const state = Backend.error ? Backend.error : Backend.running
            ? 'en marche' : Drive.on ? 'arrêté' : '';
        box.append(this.node('strong', 'Code C++'), this.node('small', state),
                   select);
        row.append(this.button(Drive.on ? 'Arrêter' : 'Marche pilotée',
            () => Drive.toggle()));
        if (Drive.on) row.append(this.button('Redémarrer', async () =>
        {
            Drive.stop();
            await Drive.start();
        }));
        row.append(this.button('Charger un .wasm', () => this.pick(select)));
        box.append(row);
        return box;
    },

    pick(select)
    {
        const input = document.createElement('input');
        input.type = 'file';
        input.accept = '.wasm';
        input.oncancel = () => { select.value = Backend.source; };
        input.onchange = async () =>
        {
            const file = input.files[0];
            const data = new Uint8Array(await file.arrayBuffer());
            let text = '';
            for (let i = 0; i < data.length; i += 8192)
                text += String.fromCharCode(...data.subarray(i, i + 8192));
            await Backend.use('file', { name: file.name, data: btoa(text) });
        };
        input.click();
    },

    // ---- cartes ----

    card(e, parts)
    {
        const box = this.node('div', '', 'board');
        const off = !Drive.on;
        const state = this.node('small');
        box.append(this.node('strong', Ports.name(e)), state);
        if (Ports.kind(e) === 'motor') this.switch(box, e, state, parts);
        else this.power(box, e, state, parts);
        for (const el of box.querySelectorAll('button, input'))
            el.disabled = off;
        return box;
    },

    switch(box, e, state, parts)
    {
        const { order: O } = Packets, send = (type, value) =>
            Hardware.order(e.port, type, value);
        const row = this.node('div', '', 'row');
        const plus = this.button('PLUS, droit', () => send(O.MOVE_PLUS));
        const minus = this.button('MINUS, dévié', () => send(O.MOVE_MINUS));
        if (e.piece) box.append(row);
        row.append(plus, minus);
        parts.push(() =>
        {
            const b = Hardware.boards.get(e.port);
            state.textContent = `port ${e.port}, ` + (!b ? '' : e.piece
                ? Packets.name('info', b.state) : 'feux seulement');
            plus.setAttribute('aria-pressed', b?.state === 0);
            minus.setAttribute('aria-pressed', b?.state === 1);
        });
        const wired = Ports.wired(e).filter(s => Number.isInteger(s.channel))
            .sort((a, b) => a.channel - b.channel);
        for (const s of wired)
        {
            const line = this.node('div', '', 'lamps');
            line.append(this.node('span', `Feu ${s.channel}` +
                                  (s.label ? `, ${s.label}` : '')));
            const count = s.channel === 0 ? 5 : 4, dots = [];
            const lamps = () => Hardware.boards.get(e.port)
                ?.signals?.[s.channel] || [];
            for (let i = 0; i < count; i++)
            {
                const name = Hardware.lamp_names[i];
                const dot = this.button('', () =>
                {
                    let value = s.channel << 24;
                    lamps().forEach((l, n) =>
                    {
                        if (l.want !== (n === i))
                            value |= Packets.light[Hardware.lamps[n]];
                    });
                    send(O.CHANGE_LIGHT, value);
                }, name);
                dot.setAttribute('aria-label', `Feu ${s.channel}, ${name}`);
                dot.className = `lamp ${Hardware.lamps[i].toLowerCase()}`;
                dots.push(dot);
                line.append(dot);
            }
            box.append(line);
            parts.push(() => lamps().forEach((l, i) =>
            {
                dots[i].setAttribute('aria-pressed', l.want);
                dots[i].style.setProperty('--level', l.level.toFixed(2));
            }));
        }
    },

    power(box, e, state, parts)
    {
        const range = this.node('input');
        range.type = 'range';
        range.min = -100;
        range.max = 100;
        range.setAttribute('aria-label', `Niveau, ${Ports.name(e)}`);
        range.oninput = () =>
        {
            // zero facile a retrouver
            const v = Math.abs(range.value) < 4 ? 0 : Number(range.value);
            Hardware.order(e.port, Packets.order.SET_POWER_LEVEL,
                           Math.round(v / 100 * Hardware.full));
        };
        const dots = this.node('div', '', 'lamps');
        dots.append(this.node('span', 'Capteurs'));
        const wired = Ports.wired(e).filter(d => Number.isInteger(d.sensor))
            .flatMap(d => Array.from({ length: Model.def(d.ref).count || 1 },
                                     (_, i) => d.sensor + i))
            .sort((a, b) => a - b);
        const marks = wired.map(n =>
        {
            const dot = this.node('i', n, 'sensor');
            dots.append(dot);
            return [n, dot];
        });
        box.append(range);
        if (wired.length) box.append(dots);
        const zone = App.report.electric.zones.find(
            z => z.modules.includes(e));
        parts.push(() =>
        {
            const b = Hardware.boards.get(e.port);
            if (!b) return;
            state.textContent = `port ${e.port}, ${zone?.name || 'non relié'}` +
                `, niveau ${b.level}${b.occupied ? ', occupée' : ''}`;
            if (document.activeElement !== range || !range.matches(':active'))
                range.value = Math.round(b.level / Hardware.full * 100);
            for (const [n, dot] of marks)
                dot.classList.toggle('on', !!b.sensors[n]);
        });
    },

    // ---- journal ----

    journal(parts)
    {
        const box = this.node('div', '', 'board');
        const list = this.node('div', '', 'log');
        box.append(this.node('strong', 'Journal'), this.node('small'), list);
        let shown = null;
        parts.push(() =>
        {
            const last = Hardware.log.at(-1);
            if (last === shown) return;
            shown = last;
            list.replaceChildren(...Hardware.log.slice(-60).reverse().map(l =>
                this.node('div', `${(l.ms / 1000).toFixed(1)} s  ${l.text}`,
                          l.level)));
        });
        return box;
    }
};

Palette.add({ id: 'boards', title: 'Cartes', render(panel)
{
    const box = document.createElement('div');
    panel.append(box);
    Boards.mount(box);
} });

App.on('change', () => Boards.refill());
App.on('backend', () => Boards.refill());
App.on('drive', () => Boards.refill());
App.on('log', () => { Hardware.version++; });
