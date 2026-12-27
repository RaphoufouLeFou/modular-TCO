// Sauvegarde automatique, fichiers JSON et export du plan.

const Files = {
    stored()
    {
        try
        {
            return JSON.parse(localStorage.getItem(CONFIG.storage_key));
        }
        catch { return null; }
    },

    // le nom sert de nom de fichier
    slug()
    {
        return App.state.name.normalize('NFD').replace(/[^\w -]/g, '')
            .trim() || 'circuit';
    },

    async write(filename, data)
    {
        try
        {
            if (window.claude?.use)
            {
                const api = await window.claude.use('downloads');
                if (!api) throw { code: 'unavailable' };
                await api.save({ filename, data });
                return;
            }
            const link = document.createElement('a');
            link.href = URL.createObjectURL(new Blob([data]));
            link.download = filename;
            link.click();
            setTimeout(() => URL.revokeObjectURL(link.href), 5000);
        }
        catch (err)
        {
            if (err?.code !== 'declined')
                App.toast("Enregistrement impossible ici.", 'error');
        }
    },

    save()
    {
        this.write(this.slug() + '.json', JSON.stringify(
            { ...App.state, tco: Tco.model.serialize(Tco.store.get()) },
            null, 1));
    },

    // circuit et panneau ensemble ; un circuit seul garde le panneau
    load(data)
    {
        Drive.stop();
        App.load(this.track(data));
        if (data.tco) this.load_panel(data.tco);
    },

    // le circuit sans son panneau
    track(data)
    {
        const { tco, ...circuit } = App.clone(data);
        return circuit;
    },

    load_panel(data)
    {
        const { state, report } = Tco.model.deserialize(data);
        Tco.select(null);
        Tco.ops.replace(state, 'Ouvrir');
        if (report.unknown || report.dropped)
            App.toast(`${report.unknown + report.dropped} tuile(s) non ` +
                      'reconnue(s).', 'warn');
    },

    open()
    {
        const input = document.createElement('input');
        input.type = 'file';
        input.accept = '.json';
        input.onchange = async () =>
        {
            try
            {
                const data = JSON.parse(await input.files[0].text());
                // fichier de l'ancien editeur de grille : panneau seul
                if (data?.format === TCO.fileFormat)
                {
                    this.load_panel(data);
                    Pages.go('tco');
                }
                else if (this.valid(data)) this.load(data);
                else throw 0;
                document.querySelector('dialog')?.close();
            }
            catch
            {
                App.toast("Ce fichier n'est ni un circuit ni un panneau.",
                          'error');
            }
        };
        input.click();
    },

    // chaque reference doit exister dans le catalogue du fichier
    valid(d)
    {
        if (!d || !Array.isArray(d.pieces) || !Array.isArray(d.joints) ||
            !Array.isArray(d.equips) || !d.terrain?.outline ||
            !d.catalog?.rails) return false;
        const rails = new Set(d.catalog.rails.map(r => r.ref));
        const items = new Set([...d.catalog.equips, ...d.catalog.decor]
            .map(r => r.ref));
        const cars = new Set((d.catalog.cars || []).map(r => r.ref));
        const ids = new Set(d.pieces.map(p => p.id));
        return d.pieces.every(p => rails.has(p.ref)) &&
               d.equips.every(e => items.has(e.ref)) &&
               d.joints.every(j => ids.has(j.a) && ids.has(j.b)) &&
               (d.trains || []).every(t => t.cars.every(c => cars.has(c)));
    },

    // plan autonome en SVG, couleurs resolues
    export_svg()
    {
        const pts = App.state.terrain.outline;
        const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
        const x = Math.min(...xs) - 100, y = Math.min(...ys) - 100;
        const w = Math.max(...xs) - x + 100, h = Math.max(...ys) - y + 100;
        const old = { sel: App.sel, zoom: View.zoom, joints: App.show.joints };
        App.sel = [];
        View.zoom = 0.2;
        const body = [View.draw_ground(), View.draw_zones(),
            View.draw_decor('under'), View.draw_pieces(),
            View.draw_decor('over'), View.draw_joints(), View.draw_labels()]
            .join('');
        App.sel = old.sel;
        View.zoom = old.zoom;
        const probe = document.createElement('i');
        document.body.append(probe);
        const text = body.replace(/var\((--[\w-]+)\)/g, (_, name) =>
        {
            probe.style.color = `var(${name})`;
            return getComputedStyle(probe).color;
        });
        probe.remove();
        this.write(this.slug() + '.svg',
            `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x} ${y} ${w} ` +
            `${h}" width="${w / 5}" height="${h / 5}" ` +
            `font-family="sans-serif">${text}</svg>`);
    }
};

for (const name of ['change', 'store']) App.on(name, () =>
{
    try
    {
        localStorage.setItem(CONFIG.storage_key, JSON.stringify(App.state));
    }
    catch { /* stockage indisponible */ }
});

Menubar.add('Fichier', { text: 'Nouveau circuit', run: () => Start.open() });
Menubar.add('Fichier', { text: 'Ouvrir', key: 'Ctrl+O',
                         run: () => Files.open() });
Menubar.add('Fichier', { text: 'Enregistrer', key: 'Ctrl+S',
                         run: () => Files.save() });
Menubar.add('Fichier', { text: 'Exporter le plan (SVG)',
                         run: () => Files.export_svg() });
