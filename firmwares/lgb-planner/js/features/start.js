// Ecran de depart : stock et terrain, obligatoires avant de dessiner.

const Start = {
    open(lock = false)
    {
        // le stock et les reglages du circuit precedent sont repris
        const fresh = App.new_state();
        if (App.state)
        {
            fresh.catalog = App.clone(App.state.catalog);
            fresh.settings = App.clone(App.state.settings);
        }
        const c = fresh.catalog;
        const cell = def => `<label><span>${App.esc(def.name)}
            <small>${App.esc(Palette.info(def))}</small></span>
            <input type="number" min="0" id="stock-${App.esc(def.ref)}"
            data-ref="${App.esc(def.ref)}" value="${def.stock ?? ''}"
            placeholder="∞"></label>`;
        const read = box =>
        {
            for (const input of box.querySelectorAll('[data-ref]'))
            {
                const def = [...c.rails, ...c.equips].find(
                    d => d.ref === input.dataset.ref);
                def.stock = input.value === '' ? null
                    : Math.max(0, Math.round(Number(input.value)));
            }
            const w = box.querySelector('#start-w').value * 1000;
            const h = box.querySelector('#start-h').value * 1000;
            if (!(w >= 500 && h >= 500))
            {
                App.toast('Terrain trop petit.', 'warn');
                return false;
            }
            fresh.terrain.outline = [[0, 0], [w, 0], [w, h], [0, h]];
            fresh.name = box.querySelector('#start-name').value.trim() ||
                         fresh.name;
            return true;
        };
        const actions = [
            { text: 'Ouvrir un fichier', run: () => { Files.open();
                                                      return false; } },
            { text: 'Voir un exemple', run: box => read(box) &&
                (Examples.choose(fresh), true) },
            { text: 'Commencer', main: true, run: box => read(box) &&
                (Drive.stop(), App.load(fresh), Palette.go('rails'),
                 true) }];
        if (!lock) actions.unshift({ text: 'Annuler' });
        Dialog.open({ title: 'Nouveau circuit', lock, actions, body: `
            <div class="row"><label>Nom<input id="start-name"
                value="Mon circuit"></label>
            <label>Largeur du terrain (m)<input id="start-w" type="number"
                step="0.1" min="0.5" value="8"></label>
            <label>Hauteur (m)<input id="start-h" type="number" step="0.1"
                min="0.5" value="5"></label></div>
            <p>Le terrain peut devenir un polygone ensuite, onglet Terrain.</p>
            <h3>Rails disponibles</h3>
            <div class="stock">${c.rails.map(cell).join('')}</div>
            <h3>Équipements</h3><p>Vide = illimité.</p>
            <div class="stock">${c.equips.map(cell).join('')}</div>` });
    }
};
