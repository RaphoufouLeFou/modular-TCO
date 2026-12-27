// Barre du haut. Ajouter une commande : Menubar.add('Fichier', {...}).

const Menubar = {
    order: ['Fichier', 'Édition', 'Affichage', 'Aide'],

    // { text, key, run, on } ; on() renvoie l'etat d'une case
    add(menu, command)
    {
        (App.menus[menu] ||= []).push(command);
    },

    start()
    {
        const bar = document.getElementById('menubar');
        bar.innerHTML = this.order.map(name =>
            `<div class="menu"><button aria-expanded="false">${name}</button>` +
            `<div hidden></div></div>`).join('') +
            '<input id="circuit-name" aria-label="Nom du circuit">';
        const input = bar.querySelector('input');
        input.onchange = () =>
        {
            App.state.name = input.value.trim() || 'Circuit sans nom';
            App.commit();
        };
        App.on('change', () => { input.value = App.state.name; });

        bar.querySelectorAll('.menu').forEach((el, i) =>
        {
            const [button, list] = el.children;
            let slid = false;    // ouvert par simple survol
            button.onclick = e =>
            {
                e.stopPropagation();
                if (slid && !list.hidden) return void (slid = false);
                const open = list.hidden;
                this.close();
                if (open) this.fill(button, list, this.order[i]);
            };
            button.onmouseenter = () =>
            {
                if (!bar.querySelector('[aria-expanded=true]')) return;
                if (!list.hidden) return;
                slid = true;
                this.close();
                this.fill(button, list, this.order[i]);
            };
        });
        document.addEventListener('pointerdown', e =>
        {
            if (!e.target.closest('.menu')) this.close();
        }, true);
    },

    close()
    {
        document.querySelectorAll('.menu').forEach(el =>
        {
            el.children[0].setAttribute('aria-expanded', 'false');
            el.children[1].hidden = true;
        });
    },

    fill(button, list, name)
    {
        list.replaceChildren(...(App.menus[name] || []).map(c =>
        {
            const item = document.createElement('button');
            const mark = c.on ? (c.on() ? '✓ ' : '') : '';
            item.innerHTML = `<span>${mark}${App.esc(c.text)}</span>` +
                `<small>${App.esc(c.key || '')}</small>`;
            item.onclick = () =>
            {
                this.close();
                c.run();
            };
            return item;
        }));
        list.hidden = false;
        button.setAttribute('aria-expanded', 'true');
    }
};

for (const [key, text] of [['zones', "Zones d'alimentation"],
    ['joints', 'Contraintes des joints'], ['labels', 'Noms et numéros']])
    Menubar.add('Affichage', { text, on: () => App.show[key], run()
    {
        App.show[key] = !App.show[key];
        View.queue();
    } });
Menubar.add('Affichage', { text: 'Tout voir', key: 'F',
                           run: () => View.fit() });
