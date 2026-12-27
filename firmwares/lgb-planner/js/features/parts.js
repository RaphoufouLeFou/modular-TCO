// Liste du materiel utilise.

const Parts = {
    rows()
    {
        const c = App.state.catalog;
        return [...c.rails, ...c.equips, ...c.decor, ...c.cars]
            .map(def => ({ def, used: Model.used(def.ref) }))
            .filter(r => r.used);
    },

    open()
    {
        const rows = this.rows();
        const name = def => def.shape ? `${def.ref} ${def.name}` : def.name;
        const text = rows.map(r => `${r.used} x ${name(r.def)}`).join('\n');
        const iso = App.state.joints.filter(j => j.iso);
        const metal = iso.filter(j => Model.def(j.iso).gap < 10).length;
        const note = metal ? `<p>Isolants femelle-femelle : retire les
            éclisses métalliques sur ${metal} joint(s).</p>` : '';
        Dialog.open({ title: 'Liste du matériel', body: rows.length
            ? `<div class="scroll"><table><thead><tr><th>Élément</th>
               <th>Utilisé</th><th>Stock</th></tr></thead><tbody>` +
              rows.map(({ def, used }) => `<tr><td>${App.esc(name(def))}</td>
              <td>${used}</td><td>${def.stock ?? '∞'}</td></tr>`).join('') +
              `</tbody></table></div>${note}` + Wires.table()
            : '<p>Le circuit est vide.</p>',
            actions: [
                { text: 'Copier', run: async () =>
                {
                    try
                    {
                        await navigator.clipboard.writeText(text);
                        App.toast('Liste copiée.', 'ok');
                    }
                    catch { App.toast('Copie refusée ici.', 'warn'); }
                    return false;
                } },
                { text: 'Fermer', main: true }] });
    }
};

Menubar.add('Fichier', { text: 'Liste du matériel', run: () => Parts.open() });
