// Numeros du materiel : port de chaque carte, feu 0 a 2 d'une carte
// d'aiguillage, capteur 0 a 5 d'une alimentation. Attribues une fois,
// puis gardes : le TCO et le code C++ s'en servent.

const Ports = {
    max: 14,             // sorties du multiplexeur

    kind: e => Model.def(e.ref)?.kind,

    // cartes reliees au controleur
    boards()
    {
        return App.state.equips.filter(
            e => ['motor', 'module'].includes(this.kind(e)));
    },

    // premier port libre pour ce genre de carte ; au-dela de 14 si c'est plein
    free(kind, taken)
    {
        const { first, count } = CONFIG.ports[kind];
        for (let n = first; n < first + count; n++)
            if (!taken.has(n)) return n;
        let n = this.max;
        while (taken.has(n)) n++;
        return n;
    },

    fits(e)
    {
        const { first, count } = CONFIG.ports[this.kind(e)];
        return e.port >= first && e.port < first + count;
    },

    // anciens projets : moteurs puis alimentations a partir de 0. Renvoie
    // la table ancien port vers nouveau, gardee pour les anciens panneaux
    renumber()
    {
        const moved = {}, taken = new Set();
        for (const kind of ['module', 'motor'])
            for (const e of this.boards()
                .filter(b => this.kind(b) === kind && Number.isInteger(b.port))
                .sort((a, b) => a.port - b.port))
            {
                const port = this.free(kind, taken);
                taken.add(port);
                moved[e.port] = port;
                e.port = port;
            }
        return moved;
    },

    // nouveau numero d'un port lu dans un ancien panneau
    moved: port => App.state?.moved_ports?.[port] ?? port,

    at(port)
    {
        return this.boards().find(e => e.port === port);
    },

    // feux possibles : 0 a 6 fils, 1 et 2 a 5 fils (packets_handler.cpp)
    channels(e)
    {
        return Model.def(e.ref).per_motor === 1 ? [0] : [1, 2];
    },

    sync()
    {
        const taken = new Set();
        const boards = this.boards();
        for (const e of boards)
            if (!Number.isInteger(e.port) || taken.has(e.port)) e.port = null;
            else taken.add(e.port);
        // les aiguillages d'abord
        for (const kind of ['motor', 'module'])
            for (const e of boards)
                if (e.port === null && this.kind(e) === kind)
                    taken.add(e.port = this.free(kind, taken));

        const { host } = Wiring.compute(), used = new Map();
        const claim = (e, key, first, list, size = 1) =>
        {
            const id = host.get(e.id);
            if (id === undefined) return void delete e[key];
            if (!used.has(id)) used.set(id, new Set());
            const set = used.get(id);
            const fits = n => Array.from({ length: size }, (_, i) => n + i)
                .every(v => !set.has(v));
            const pass = first ? list.includes(e[key]) && fits(e[key]) : true;
            if (first && !pass) return void (e[key] = null);
            if (e[key] === null || e[key] === undefined)
                e[key] = list.find(fits) ?? null;
            if (e[key] === null) return;
            for (let i = 0; i < size; i++) set.add(e[key] + i);
            // le lien reste, meme si l'element est deplace
            e.host = id;
        };
        const items = App.state.equips.filter(
            e => ['signal', 'detector'].includes(this.kind(e)));
        // d'abord les numeros deja donnes, puis les nouveaux
        for (const first of [true, false])
            for (const e of items)
            {
                if (!first && Number.isInteger(e.channel ?? e.sensor))
                    continue;
                if (this.kind(e) === 'signal')
                    claim(e, 'channel', first, this.channels(e));
                else
                {
                    const board = Model.equip(host.get(e.id));
                    const room = board ? Model.def(board.ref).sensors ?? 32
                                       : 0;
                    claim(e, 'sensor', first,
                          [...Array(room).keys()], Model.def(e.ref).count || 1);
                }
            }
    },

    // change un port ; la carte qui l'occupait prend l'ancien
    set(e, port)
    {
        if (!Number.isInteger(port) || port < 0 || port > 254) return false;
        const other = this.at(port);
        if (other && other !== e) other.port = e.port;
        e.port = port;
    },

    // meme echange entre deux feux ou deux capteurs d'une carte
    swap(e, key, value)
    {
        const host = App.report.wiring.host;
        const other = App.state.equips.find(o => o !== e && o[key] === value &&
            host.get(o.id) === host.get(e.id));
        if (other) other[key] = e[key];
        e[key] = value;
    },

    // elements branches sur une carte
    wired(board)
    {
        const { host } = App.report.wiring;
        return App.state.equips.filter(e => host.get(e.id) === board.id);
    },

    // nom court : feu S3, moteur A1...
    name(e)
    {
        if (!e) return '?';
        if (e.label) return e.label;
        const kind = this.kind(e);
        if (kind === 'motor' || kind === 'module')
            return `${kind === 'motor' ? 'Moteur' : 'Alim'} ${e.port}`;
        const host = Model.equip(App.report.wiring.host.get(e.id));
        return kind === 'signal' ? `Feu ${host?.port ?? '?'}.${e.channel}`
                                 : `Capteur ${host?.port ?? '?'}.${e.sensor}`;
    }
};
