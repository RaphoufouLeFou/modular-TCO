// Vue 3D : meme circuit et memes trains que le plan, en lecture seule.

const Scene3 = {
    canvas: null,
    gl: null,            // cree a la premiere ouverture
    queued: false,
    stale: true,
    cars: new Map(),     // vehicules deja construits
    slow: 0,
    file: 'js/lib/three.min.js',

    on: () => App.mode === '3d',

    // barre 2D / 3D et choix de la camera
    start()
    {
        const bar = document.createElement('div');
        bar.id = 'viewbar';
        bar.innerHTML = `<button id="view-2d" aria-pressed="true">2D</button>
            <button id="view-3d" aria-pressed="false">3D</button>
            <select id="view-eye" aria-label="Caméra" hidden></select>`;
        document.getElementById('stage').append(bar);
        const [flat, solid, eye] = bar.children;
        flat.onclick = () => this.leave();
        solid.onclick = () => this.enter();
        eye.onchange = () =>
        {
            Eye.set(eye.value);
            this.queue();
        };
        this.bar = { flat, solid, eye };
        App.on('change', () => { this.stale = true; this.queue(); });
        App.on('trains', () => this.queue());
        App.on('zoom', f => { Eye.zoom(f); this.queue(); });
        App.on('fit', () =>
        {
            if (!this.on()) return;
            Eye.fit();
            this.queue();
        });
        App.on('loaded', () => { if (this.on()) Eye.set('free'); });
        // un outil de pose a besoin du plan
        App.on('tool', () => { if (App.tool) this.leave(); });
        App.on('plan', () => this.leave());
    },

    // charge la bibliotheque au premier passage en 3D
    load()
    {
        this.loading ||= new Promise((done, fail) =>
        {
            const tag = document.createElement('script');
            tag.src = this.file;
            tag.onload = done;
            tag.onerror = () => { this.loading = null; fail(); };
            document.head.append(tag);
        });
        return this.loading;
    },

    async enter()
    {
        if (this.on()) return;
        Pointer.set_tool(null);
        this.bar.solid.disabled = true;
        try
        {
            await this.load();
            if (!this.gl) this.setup();
        }
        catch
        {
            App.toast("La 3D n'est pas disponible dans ce navigateur.",
                      'error');
            return;
        }
        finally { this.bar.solid.disabled = false; }
        App.mode = '3d';
        this.stale = true;
        this.toggle(true);
        this.resize();
        Eye.set('free');
        this.queue();
    },

    leave()
    {
        if (!this.on()) return;
        App.mode = '2d';
        this.toggle(false);
        View.queue();
    },

    toggle(solid)
    {
        const { flat, solid: button, eye } = this.bar;
        document.getElementById('stage').classList.toggle('solid', solid);
        flat.setAttribute('aria-pressed', !solid);
        button.setAttribute('aria-pressed', solid);
        eye.hidden = !solid;
        App.emit('select');
    },

    setup()
    {
        const canvas = document.createElement('canvas');
        canvas.id = 'solid';
        canvas.setAttribute('aria-label', 'Vue 3D du circuit');
        const gl = new THREE.WebGLRenderer({ canvas, antialias: true });
        gl.setPixelRatio(Math.min(2, devicePixelRatio));
        gl.shadowMap.enabled = App.show.shadows !== false;
        gl.shadowMap.type = THREE.PCFSoftShadowMap;
        document.getElementById('trains').after(canvas);
        this.canvas = canvas;
        this.gl = gl;
        this.scene = new THREE.Scene();
        this.camera = new THREE.PerspectiveCamera(45, 1, 15, 60000);
        this.scene.add(new THREE.HemisphereLight('#ffffff', '#a39d8a', 0.62));
        const sun = new THREE.DirectionalLight('#fff4e0', 0.5);
        sun.castShadow = true;
        sun.shadow.mapSize.set(2048, 2048);
        sun.shadow.bias = -0.0006;
        sun.shadow.normalBias = 3;
        this.sun = sun;
        this.scene.add(sun, sun.target);
        Eye.listen(canvas);
        this.watch = new ResizeObserver(() => this.resize());
        this.watch.observe(document.getElementById('stage'));
    },

    resize()
    {
        if (!this.on()) return;
        const box = document.getElementById('stage');
        this.gl.setSize(box.clientWidth, box.clientHeight, false);
        this.camera.aspect = box.clientWidth / Math.max(1, box.clientHeight);
        this.camera.updateProjectionMatrix();
        this.queue();
    },

    queue()
    {
        if (!this.on() || this.queued) return;
        this.queued = true;
        requestAnimationFrame(now =>
        {
            this.queued = false;
            if (this.on()) this.render(now);
        });
    },

    // tout ce qui ne bouge pas
    rebuild()
    {
        this.stale = false;
        if (this.fixed) Forge.dispose(this.fixed);
        const raw = new THREE.Group();
        TrackSolid.ground(raw);
        TrackSolid.rails(raw);
        Things.build(raw);
        this.fixed = Forge.fuse(raw);
        this.fixed.add(TrackSolid.ties());
        this.fixed.add(Things.glow());
        this.fixed.add(PointsSolid.build());
        this.scene.add(this.fixed);

        // la lumiere couvre le terrain
        const pts = App.state.terrain.outline;
        const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
        const x = (Math.min(...xs) + Math.max(...xs)) / 2;
        const y = (Math.min(...ys) + Math.max(...ys)) / 2;
        const r = Math.hypot(Math.max(...xs) - x, Math.max(...ys) - y) + 200;
        this.sun.position.set(x - r * .6, r * 1.3, y + r * .5);
        this.sun.target.position.set(x, 0, y);
        Object.assign(this.sun.shadow.camera, { left: -r, right: r, top: r,
            bottom: -r, near: 10, far: r * 3.5 });
        this.sun.shadow.camera.updateProjectionMatrix();
        this.scene.background = new THREE.Color(getComputedStyle(
            document.getElementById('stage')).backgroundColor);
        this.fill_eyes();
    },

    fill_eyes()
    {
        const { eye } = this.bar;
        const trains = App.state.trains.filter(t => Trains.live.has(t.id));
        eye.replaceChildren(new Option('Caméra libre', 'free'),
            ...trains.map(t => new Option(`Suivre ${t.name}`,
                                          'follow:' + t.id)),
            ...trains.map(t => new Option(`Cabine ${t.name}`,
                                          'cab:' + t.id)));
    },

    // vehicules aux memes poses que sur le plan
    place_cars()
    {
        const out = [], used = new Set(), pieces = Model.piece_map();
        const top = TrackSolid.top();
        for (const t of App.show.trains === false ? [] : App.state.trains)
        {
            const run = Trains.live.get(t.id);
            if (!run) continue;
            Trains.layout(t, run, pieces).forEach((p, i) =>
            {
                const key = `${t.id}/${i}/${JSON.stringify(p.def)}`;
                if (!this.cars.has(key))
                {
                    this.cars.set(key, CarSolid.build(p.def));
                    this.scene.add(this.cars.get(key));
                }
                const body = this.cars.get(key);
                body.position.set(p.x, top, p.y);
                body.rotation.y = -p.a;
                used.add(key);
                out.push({ ...p, train: t.id });
            });
        }
        for (const [key, body] of this.cars)
        {
            if (used.has(key)) continue;
            Forge.dispose(body);
            this.cars.delete(key);
        }
        return out;
    },

    render(now)
    {
        if (this.stale) this.rebuild();
        Things.shine();
        PointsSolid.update();
        Eye.aim(this.camera, this.place_cars());
        const value = Eye.mode === 'free' ? 'free'
                                          : `${Eye.mode}:${Eye.train}`;
        if (this.bar.eye.value !== value) this.bar.eye.value = value;
        this.gl.render(this.scene, this.camera);
        this.ease(now);
    },

    // coupe les ombres si l'affichage rame
    ease(now)
    {
        const gap = now - (this.last || now);
        this.last = now;
        if (!this.gl.shadowMap.enabled || gap > 400) return;
        this.slow = gap > 45 ? this.slow + 1 : Math.max(0, this.slow - 1);
        if (this.slow > 40) this.shadows(false);
    },

    shadows(value)
    {
        App.show.shadows = value;
        this.slow = 0;
        if (!this.gl) return;
        this.gl.shadowMap.enabled = value;
        for (const mat of Forge.mats.values()) mat.needsUpdate = true;
        this.queue();
    }
};

Menubar.add('Affichage', { text: 'Vue 3D', key: 'V', on: Scene3.on,
    run: () => Scene3.on() ? Scene3.leave() : Scene3.enter() });
Menubar.add('Affichage', { text: 'Ombres en 3D',
    on: () => App.show.shadows !== false,
    run: () => Scene3.shadows(App.show.shadows === false) });

document.addEventListener('keydown', e =>
{
    if (Pages.now !== 'track') return;
    if (e.target.closest?.('input, select, textarea, dialog') || e.ctrlKey ||
        e.metaKey || e.key.toLowerCase() !== 'v') return;
    if (Scene3.on()) Scene3.leave();
    else Scene3.enter();
});

Scene3.start();
