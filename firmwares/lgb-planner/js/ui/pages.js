// Les deux onglets du site, Circuit et TCO.

const Pages = {
    now: 'track',
    key: 'lgb-planner.page',

    start()
    {
        this.nav = document.getElementById('pages');
        this.nav.innerHTML = '<button data-page="track">Circuit</button>' +
            '<button data-page="tco">TCO</button>';
        for (const b of this.nav.children)
            b.onclick = () => this.go(b.dataset.page);
        let page = 'track';
        try { page = localStorage.getItem(this.key) || page; } catch { }
        this.go(page === 'tco' ? 'tco' : 'track');
    },

    go(page)
    {
        this.now = page;
        for (const id of ['track', 'tco'])
            document.getElementById(id).hidden = id !== page;
        // la meme barre d'onglets passe d'un en-tete a l'autre
        document.getElementById(page === 'tco' ? 'topbar' : 'menubar')
            .prepend(this.nav);
        for (const b of this.nav.children)
            b.setAttribute('aria-pressed', b.dataset.page === page);
        try { localStorage.setItem(this.key, page); } catch { }
        App.emit('pages');
        if (page === 'track') this.refit();
    },

    // le plan ne peut etre cadre que s'il est visible
    refit()
    {
        requestAnimationFrame(() =>
        {
            if (App.mode === '3d') Scene3.resize();
            else if (!View.fitted) View.fit();
            View.queue();
        });
    }
};
