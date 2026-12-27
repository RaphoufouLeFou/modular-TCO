// Onglet des verifications.

const Problems = {
    render(panel)
    {
        const { list, electric } = App.report;
        const title = document.createElement('h2');
        title.textContent = 'Vérifications';
        panel.append(title);
        if (!list.length)
        {
            const p = document.createElement('p');
            p.textContent = 'Rien à signaler.';
            panel.append(p);
        }
        for (const c of list)
        {
            const b = document.createElement('button');
            b.className = 'problem ' + c.level;
            b.textContent = c.text;
            b.onclick = () =>
            {
                if (c.pieces.length) App.select(
                    [...new Set(c.pieces)].map(id => ({ type: 'piece', id })));
                if (c.at) View.show(c.at, c.pieces.length > 3 ? 0.15 : 0.35);
            };
            panel.append(b);
        }
        if (!electric.zones.length) return;
        const head = document.createElement('h2');
        head.textContent = 'Zones électriques';
        panel.append(head);
        const show = document.createElement('button');
        show.textContent = 'Colorer les zones';
        show.setAttribute('aria-pressed', App.show.zones);
        show.onclick = () =>
        {
            App.show.zones = !App.show.zones;
            Palette.render();
            View.queue();
        };
        panel.append(show);
        for (const z of electric.zones)
        {
            const row = document.createElement('div');
            const names = z.modules.map(m => m.label || 'module').join(', ');
            row.className = 'zone';
            row.innerHTML = `<i style="background:${z.color}"></i>` +
                `<strong>${z.name}</strong><span>` +
                `${(z.length / 1000).toFixed(1)} m, ` +
                `${App.esc(names || 'sans module')}</span>`;
            panel.append(row);
        }
    },

    badge()
    {
        const n = level => App.report.list.filter(
            c => c.level === level).length;
        const errors = n('error'), warns = n('warn');
        return errors ? ` <b>${errors}</b>`
             : warns ? ` <b class="warn">${warns}</b>` : '';
    }
};

Palette.add({ id: 'problems', title: 'Vérif.',
              render: panel => Problems.render(panel),
              badge: Problems.badge });
