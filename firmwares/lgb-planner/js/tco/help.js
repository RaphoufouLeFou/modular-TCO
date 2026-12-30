/* ============================================================================
 *  FEATURE — Aide : liste des raccourcis (générée depuis les commandes).
 * ========================================================================== */
Tco.module({
  id: 'feature.help',

  setup(App) {
    const { el } = App.ui;

    function shortcutsDialog() {
      const rows = App.commands
        .list((c) => Array.isArray(c.keys) && c.keys.length && !c.hidden)
        .map((c) => el('tr', null,
          el('td', null, c.label.replace(/…$/, '')),
          el('td', { class: 'keys' },
            c.keys.map((k, i) => [i ? el('span', { class: 'muted' }, ' ou ') : null, el('kbd', null, App.keys.format(k))]))));

      return App.ui.dialog({
        title: 'Raccourcis clavier',
        className: 'dialog-wide',
        content: [
          el('table', { class: 'shortcuts' }, el('tbody', null, rows)),
          el('ul', { class: 'muted small help-list' },
            el('li', null, 'Glisser une tuile depuis la gauche : la poser · double-clic : pivoter'),
            el('li', null, "Glisser un addon sur une tuile : il va dans le coin le plus proche (1 ou 3). Une tuile a au plus un feu et un bouton"),
            el('li', null, 'Glisser sur une case vide : sélection rectangulaire (Maj/Ctrl : ajouter)'),
            el('li', null, 'Maj/Ctrl+clic : ajouter ou retirer un item de la sélection'),
            el('li', null, 'Glisser un item sélectionné : déplacer toute la sélection · lâcher à gauche : supprimer'),
            el('li', null, 'Zones : cliquer une jonction ○ coupe ou raccorde la voie, cliquer une zone choisit son alimentation'),
            el('li', null, 'IDs : numéro unique de chaque feu et capteur, et itinéraires lus sur le circuit'),
            el('li', null, 'Glisser le fond, clic molette ou clic droit : déplacer la vue · molette : défiler'),
            el('li', null, 'Ctrl+molette ou pincer (2 doigts) : zoomer')),
        ],
        buttons: [{ label: 'Fermer', value: true, primary: true }],
      });
    }

    function aboutDialog() {
      return App.ui.dialog({
        title: TCO.appName,
        content: [
          el('p', null, `${TCO_TILES.filter((d) => !d.hidden).length} items disponibles · grille ${TCO.grid.min} à ${TCO.grid.max}.`),
          el('p', { class: 'muted small' },
            'Les items se déclarent en haut de js/config.js. Chaque feature est un fichier de js/features/ : ' +
            'retirez sa ligne <script> dans index.html pour la désactiver. Voir README.md.'),
        ],
        buttons: [{ label: 'OK', value: true, primary: true }],
      });
    }

    App.commands.add({ id: 'help.shortcuts', label: 'Raccourcis clavier', icon: 'keyboard', keys: ['F1', '?'], run: shortcutsDialog });
    App.commands.add({ id: 'help.about', label: 'À propos', icon: 'info', run: aboutDialog });

    App.menuItems.add({ id: 'help.shortcuts', menu: 'help', command: 'help.shortcuts', order: 1 });
    App.menuItems.add({ id: 'help.about', menu: 'help', command: 'help.about', order: 2 });
    App.toolbar.add({ id: 'help', command: 'help.shortcuts', order: 90 });
  },
});
