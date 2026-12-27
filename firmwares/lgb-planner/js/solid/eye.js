// Cameras de la vue 3D : libre, suivre un train, cabine.

const Eye = {
    mode: 'free',        // free, follow, cab
    train: null,
    x: 0, y: 0, high: 0, // point regarde
    yaw: -0.6, pitch: 0.75, dist: 6000,
    look: { yaw: 0, pitch: 0 },
    heading: null,
    points: new Map(),

    // cadre tout le terrain
    fit()
    {
        const pts = App.state.terrain.outline;
        const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
        const mid = list => (Math.min(...list) + Math.max(...list)) / 2;
        if (this.mode === 'follow') return void (this.dist = 1500);
        Object.assign(this, { x: mid(xs), y: mid(ys), high: 0, yaw: 0,
                              pitch: 0.85 });
        // recule jusqu'a voir tous les sommets
        const camera = Scene3.camera;
        for (this.dist = 500; this.dist < 40000; this.dist *= 1.04)
        {
            this.stand(camera);
            camera.updateMatrixWorld();
            if (pts.every(([x, y]) =>
            {
                const p = new THREE.Vector3(x, 0, y).project(camera);
                return Math.abs(p.x) < 0.94 && Math.abs(p.y) < 0.86 && p.z < 1;
            })) break;
        }
    },

    // camera libre autour du point regarde
    stand(camera)
    {
        const flat = Math.cos(this.pitch) * this.dist;
        camera.position.set(this.x + Math.sin(this.yaw) * flat,
            this.high + Math.sin(this.pitch) * this.dist,
            this.y + Math.cos(this.yaw) * flat);
        camera.lookAt(this.x, this.high, this.y);
    },

    // value : free, follow:id ou cab:id
    set(value)
    {
        const [mode, id] = value.split(':');
        this.mode = mode;
        this.train = Number(id) || null;
        this.look = { yaw: 0, pitch: 0 };
        this.heading = null;
        if (mode === 'free') this.fit();
        if (mode === 'follow')
        {
            this.dist = 1500;
            this.pitch = 0.5;
        }
    },

    zoom(factor)
    {
        if (this.mode === 'cab') return;
        this.dist = Math.min(30000, Math.max(250, this.dist / factor));
    },

    turn(dx, dy)
    {
        if (this.mode === 'cab')
        {
            this.look.yaw += dx * 0.004;
            this.look.pitch = Math.max(-0.8, Math.min(0.8,
                this.look.pitch + dy * 0.004));
            return;
        }
        this.yaw -= dx * 0.006;
        this.pitch = Math.max(0.06, Math.min(1.55, this.pitch + dy * 0.006));
    },

    slide(dx, dy)
    {
        if (this.mode !== 'free') return;
        const scale = this.dist / Scene3.canvas.clientHeight * 0.9;
        const c = Math.cos(this.yaw), s = Math.sin(this.yaw);
        this.x -= (dx * c + dy * s) * scale;
        this.y -= (dy * c - dx * s) * scale;
    },

    // place la camera avant chaque image
    aim(camera, cars)
    {
        const own = cars.filter(c => c.train === this.train);
        if (this.mode !== 'free' && !own.length) this.set('free');
        const top = TrackSolid.top();
        if (this.mode === 'cab')
        {
            // en marche arriere, on regarde depuis la queue
            const run = Trains.live.get(this.train);
            const back = Drive.on ? run.v < -5 || (this.back && run.v < 5)
                : Trains.train(this.train).dir < 0;
            this.back = back;
            const car = back ? own.at(-1) : own[0];
            const a = car.a + (back ? Math.PI : 0);
            const turn = this.heading === null ? 0
                : Geo.wrap(a - this.heading);
            this.heading = this.heading === null || Math.abs(turn) > 1 ? a
                : this.heading + turn * 0.25;
            const out = car.def.w / 2 + 6, high = top + (car.def.z || 110) * .8;
            const yaw = this.heading + this.look.yaw;
            camera.position.set(car.x + Math.cos(a) * out, high,
                                car.y + Math.sin(a) * out);
            camera.lookAt(camera.position.x + Math.cos(yaw) * 500,
                high - 70 - Math.tan(this.look.pitch) * 500,
                camera.position.z + Math.sin(yaw) * 500);
            return;
        }
        if (this.mode === 'follow')
            Object.assign(this, { x: own[0].x, y: own[0].y, high: 90 });
        this.stand(camera);
    },

    // souris et doigts
    listen(canvas)
    {
        const ends = ['pointerup', 'pointercancel'];
        canvas.addEventListener('pointerdown', e =>
        {
            canvas.setPointerCapture(e.pointerId);
            this.points.set(e.pointerId, e);
        });
        canvas.addEventListener('pointermove', e => this.move(e));
        for (const name of ends) canvas.addEventListener(name,
            e => this.points.delete(e.pointerId));
        canvas.addEventListener('contextmenu', e => e.preventDefault());
        canvas.addEventListener('wheel', e =>
        {
            e.preventDefault();
            this.zoom(Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0012)));
            Scene3.queue();
        }, { passive: false });
    },

    move(e)
    {
        const old = this.points.get(e.pointerId);
        if (!old) return;
        const dx = e.clientX - old.clientX, dy = e.clientY - old.clientY;
        if (this.points.size === 2)
        {
            // deux doigts : zoom et deplacement
            const other = [...this.points].find(p => p[0] !== e.pointerId)[1];
            const gap = p => Math.hypot(p.clientX - other.clientX,
                                        p.clientY - other.clientY);
            this.zoom(gap(e) / Math.max(1, gap(old)));
            this.slide(dx / 2, dy / 2);
        }
        else if (e.buttons & 6 || e.shiftKey) this.slide(dx, dy);
        else this.turn(dx, dy);
        this.points.set(e.pointerId, e);
        Scene3.queue();
    }
};
