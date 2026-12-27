// Affichage et choix du cablage feux / moteurs et detecteurs / alims.

const Wires = {
    // nom court d'un equipement
    name(e)
    {
        const kind = Model.def(e.ref).kind;
        return e.label || (kind === 'module' ? 'module' : 'moteur') +
            ' ' + (App.state.equips.filter(
                o => o.ref === e.ref).indexOf(e) + 1);
    },

    // resume de ce que commande ou lit un equipement
    load(e)
    {
        const def = Model.def(e.ref);
        const load = App.report.wiring.load.get(e.id) || {};
        if (def.kind === 'module')
            return `Capteurs ${load.sensors || 0}/${def.sensors ?? '∞'}`;
        return App.state.catalog.equips.filter(d => d.kind === 'signal')
            .map(d => `${d.name} ${load[d.ref] || 0}/${d.per_motor ?? '∞'}`)
            .join(', ');
    },

    // boutons de la barre du bas
    actions(bar, e, def)
    {
        if (def.kind === 'motor' || def.kind === 'module')
            return bar.text('span', this.load(e));
        if (def.kind !== 'signal' && def.kind !== 'detector') return;
        const host = Model.equip(App.report.wiring.host.get(e.id));
        const verb = def.kind === 'signal' ? 'Commandé par' : 'Lu par';
        bar.button(host ? `${verb} ${this.name(host)}` : 'Choisir le lien',
            'Changer le lien', () => this.pick(e, def));
    },

    pick(e, def)
    {
        const kind = def.kind === 'signal' ? 'motor' : 'module';
        Pointer.set_tool({
            hint: (kind === 'motor' ? "Clique sur le moteur qui commande ce " +
                'feu.' : "Clique sur l'alimentation qui lit ce détecteur.") +
                ' Échap pour annuler.',
            click(pt)
            {
                const near = App.state.equips
                    .filter(o => Model.def(o.ref).kind === kind)
                    .map(o => [o, Model.equip_pose(o)])
                    .map(([o, p]) => [Math.hypot(p.x - pt.x, p.y - pt.y), o])
                    .sort((a, b) => a[0] - b[0])[0];
                if (!near || near[0] > Math.max(120, 30 / View.zoom))
                    return App.toast(kind === 'motor' ? 'Clique sur un moteur.'
                        : 'Clique sur un module.', 'warn');
                Model.equip(e.id).host = near[1].id;
                Pointer.set_tool(null);
                App.commit();
            }
        });
    },

    // liens de la selection
    draw(layers)
    {
        const picked = new Set(App.selected('equip')), px = 1 / View.zoom;
        if (!picked.size && !App.show.wires) return;
        for (const [id, host] of App.report.wiring.host)
        {
            if (!App.show.wires && !picked.has(id) && !picked.has(host))
                continue;
            const item = Model.equip(id), other = Model.equip(host);
            if (!item || !other) continue;
            const a = Model.equip_pose(item), b = Model.equip_pose(other);
            layers.push(`<path pointer-events="none" d="M${a.x} ${a.y}` +
                `L${b.x} ${b.y}" stroke="var(--pick)" ` +
                `stroke-width="${2 * px}" stroke-dasharray="${6 * px} ` +
                `${4 * px}"/>`);
        }
    },

    // tableau pour la liste du materiel
    table()
    {
        const rows = [], { host } = App.report.wiring;
        for (const e of App.state.equips)
        {
            const kind = Model.def(e.ref).kind;
            if (kind !== 'motor' && kind !== 'module') continue;
            const items = [...host].filter(h => h[1] === e.id)
                .map(h => Model.equip(h[0]));
            const names = items.map(i => i.label).filter(Boolean).join(', ');
            rows.push(`<tr><td>${App.esc(this.name(e))}</td><td>` +
                `${App.esc(this.load(e))}</td><td>${App.esc(names)}</td></tr>`);
        }
        return rows.length ? `<h3>Câblage</h3><div class="scroll"><table>
            <thead><tr><th>Boîtier</th><th>Occupation</th><th>Éléments nommés
            </th></tr></thead><tbody>${rows.join('')}</tbody></table></div>`
            : '';
    }
};

App.on('layers', layers => Wires.draw(layers));
Menubar.add('Affichage', { text: 'Câblage', on: () => App.show.wires, run()
{
    App.show.wires = !App.show.wires;
    View.queue();
} });
