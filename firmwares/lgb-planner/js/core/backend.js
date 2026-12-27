// Pont vers le code C++ compile en WebAssembly (dossier emulator).
// Les imports "emu" sont les fonctions de emu.cpp, le reste est le minimum
// demande par la bibliotheque C.

const Backend = {
    example: null,       // base64, rempli par js/data/logic.js
    source: 'example',   // example, file, none
    file: null,          // { name, data } choisi par l'utilisateur
    running: false,
    error: '',
    period: 20,          // ms entre deux appels a loop()
    key: 'lgb-planner.logic',

    restore()
    {
        try
        {
            const kept = JSON.parse(localStorage.getItem(this.key));
            if (kept?.source) this.source = kept.source;
            if (kept?.file) this.file = kept.file;
        }
        catch { /* stockage indisponible */ }
    },

    keep()
    {
        try
        {
            localStorage.setItem(this.key, JSON.stringify(
                { source: this.source, file: this.file }));
        }
        catch { /* trop gros ou indisponible : seulement pour la session */ }
    },

    // change de logique et redemarre
    async use(source, file = this.file)
    {
        Object.assign(this, { source, file });
        this.keep();
        if (!Drive.on) return App.emit('backend');
        Drive.stop();
        await Drive.start();
    },

    bytes(text)
    {
        return Uint8Array.from(atob(text), c => c.charCodeAt(0));
    },

    async start()
    {
        this.running = false;
        this.error = '';
        Tco.running?.clear();
        const data = this.source === 'file' ? this.file?.data
            : this.source === 'example' ? this.example : null;
        if (this.source === 'none' || !data)
        {
            if (this.source !== 'none') this.fail('Aucune logique chargée.');
            return App.emit('backend');
        }
        try
        {
            const mod = await WebAssembly.compile(this.bytes(data));
            const made = await WebAssembly.instantiate(mod,
                                                       this.imports(mod));
            if (!Drive.on) return;
            this.wasm = made.exports;
            for (const name of ['emu_setup', 'emu_loop', 'emu_button'])
                if (!this.wasm[name]) throw Error(`${name} manque, ` +
                    'recompile avec emulator/build.sh');
            this.wasm._initialize?.();
            this.next = Hardware.now;
            this.running = true;
            this.call('emu_setup');
            if (this.running) Hardware.note('code C++ démarré');
        }
        catch (err) { this.fail(err.message); }
        App.emit('backend');
    },

    stop()
    {
        this.running = false;
        this.wasm = null;
        App.emit('backend');
    },

    fail(text)
    {
        this.running = false;
        this.error = text;
        Hardware.note(`code C++ arrêté : ${text}`, 'error');
        App.toast(`Code C++ arrêté : ${text}`, 'error');
        App.emit('backend');
    },

    call(name, ...args)
    {
        if (!this.running) return;
        try { return this.wasm[name](...args); }
        catch (err) { this.fail(err.message); }
    },

    tick(now)
    {
        for (; this.running && this.next <= now; this.next += this.period)
            this.call('emu_loop', this.next >>> 0);
    },

    // bouton du panneau
    button(tile, corner, pressed)
    {
        this.call('emu_button', tile, corner, pressed ? 1 : 0);
    },

    // ---- memoire ----

    view()
    {
        return new DataView(this.wasm.memory.buffer);
    },

    text(at, size)
    {
        return new TextDecoder().decode(
            new Uint8Array(this.wasm.memory.buffer, at, size));
    },

    imports(mod)
    {
        const none = 255, board = Tco.board;
        const emu = {
            device: port => Hardware.boards.get(port)?.type || 0,
            order: (port, type, value) =>
                Hardware.order(port, type, value, 'C++ '),
            fetch: (port, type, value) => Hardware.fetch(port, type, value),
            tile_lights: (tile, state) => Tco.running?.set(tile, state),
            // what : 0 aiguillage, 1 alimentation, 2 port du feu, 3 feu,
            // 4 a 9 : identifiants uniques, voir Tco.board.link()
            link: (what, tile, corner) =>
                board.link(what, tile, corner) ?? none,
            board: (at, max) =>
            {
                const words = board.words(), view = this.view();
                words.slice(0, max).forEach(
                    (w, i) => view.setUint32(at + i * 4, w, true));
                return words.length;
            },
            config: (at, max) =>
            {
                const data = new TextEncoder().encode(board.config());
                if (max > 0)
                {
                    const out = new Uint8Array(this.wasm.memory.buffer, at,
                                               max);
                    out.set(data.subarray(0, max - 1));
                    out[Math.min(data.length, max - 1)] = 0;
                }
                return data.length;
            },
            log: (at, size) => Hardware.note('C++ ' + this.text(at, size))
        };
        // printf va aussi dans le journal
        const wasi = {
            fd_write: (fd, list, count, out) =>
            {
                const view = this.view();
                let text = '', size = 0;
                for (let i = 0; i < count; i++)
                {
                    const at = view.getUint32(list + i * 8, true);
                    const n = view.getUint32(list + i * 8 + 4, true);
                    text += this.text(at, n);
                    size += n;
                }
                view.setUint32(out, size, true);
                for (const line of text.split('\n'))
                    if (line) Hardware.note('C++ ' + line);
                return 0;
            },
            fd_fdstat_get: (fd, at) =>
            {
                const view = this.view();
                for (let i = 0; i < 24; i++) view.setUint8(at + i, 0);
                view.setUint8(at, 2);
                return 0;
            },
            clock_time_get: (id, precision, at) =>
            {
                this.view().setBigUint64(at, BigInt(Math.round(
                    Hardware.now * 1e6)), true);
                return 0;
            },
            environ_sizes_get: (count, size) =>
            {
                this.view().setUint32(count, 0, true);
                this.view().setUint32(size, 0, true);
                return 0;
            },
            random_get: (at, size) =>
            {
                crypto.getRandomValues(new Uint8Array(
                    this.wasm.memory.buffer, at, size));
                return 0;
            },
            proc_exit: code => { throw Error(`exit(${code})`); }
        };
        const out = {};
        for (const { module, name } of WebAssembly.Module.imports(mod))
        {
            const known = module === 'emu' ? emu[name] : wasi[name];
            if (module === 'emu' && !known)
                throw Error(`fonction inconnue : ${name}`);
            (out[module] ||= {})[name] = known || (() => 0);
        }
        return out;
    }
};
