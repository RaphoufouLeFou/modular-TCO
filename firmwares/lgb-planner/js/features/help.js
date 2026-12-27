// Aide et raccourcis.

Menubar.add('Aide', { text: 'Mode d\'emploi', run()
{
    const keys = [['Espace', 'Pivoter le rail ou l\'équipement'],
        ['Q / E', 'Tourner le groupe de 15°'], ['D', 'Détacher'],
        ['L', 'Verrouiller'], ['P', 'Pause des trains'],
        ['V', 'Passer du plan à la 3D'],
        ['T', 'Montrer ou cacher le TCO flottant'],
        ['A', 'Agrandir le circuit, sans les menus'], ['Suppr', 'Supprimer'],
        ['Alt + glisser', 'Détacher et déplacer un rail seul'],
        ['Maj + glisser', 'Sélectionner une zone'],
        ['Molette', 'Zoomer'], ['F', 'Tout voir'],
        ['Ctrl+Z / Ctrl+Y', 'Annuler / rétablir'],
        ['Ctrl+S / Ctrl+O', 'Enregistrer / ouvrir']];
    Dialog.open({ title: 'Mode d\'emploi', actions: [
        { text: 'Fermer', main: true }], body: `
        <h3>Construire</h3>
        <p>Clique sur un rail à gauche : il s'ajoute au rond bleu marqué +.
        Clique sur un autre rond pour continuer ailleurs.</p>
        <h3>Fermer une boucle</h3>
        <p>Les petits écarts sont répartis sur tous les joints. Au-delà, une
        étiquette indique l'effort demandé : clique dessus pour fermer. Tire
        une extrémité libre pour plier la voie à la main.</p>
        <h3>Isoler</h3>
        <p>Clique sur un joint, puis choisis l'isolant. Une zone va d'un
        isolant à l'autre.</p>
        <h3>Feux et détecteurs</h3>
        <p>Chaque moteur commande un nombre fixe de feux, avec ou sans
        aiguillage. Un aiguillage sans moteur prend un boîtier manuel.
        Affichage &gt; Câblage montre qui commande ou lit quoi.</p>
        <h3>Trains</h3>
        <p>L'onglet Trains règle la vitesse et le sens de chacun. Composer
        choisit la loco et les wagons, Placer pose le train ailleurs.</p>
        <h3>Marche pilotée</h3>
        <p>Dans l'onglet TCO, bouton Marche : le code C++ commande les
        moteurs, les feux et les alimentations, et les trains suivent.
        L'onglet Cartes montre chaque carte et permet de lui donner des
        ordres à la main. Le port de chaque moteur et module se règle dans la
        barre du bas. Inverser les fils change le sens de marche d'une
        zone.</p>
        <p>Voir le circuit ouvre le plan ou la 3D en grand, avec le TCO dans
        une fenêtre : glisse son titre pour la déplacer, son coin pour
        l'agrandir, × pour la cacher.</p>
        <h3>Relier le TCO</h3>
        <p>Onglet TCO, puis Liens : choisis une tuile et donne-lui son
        moteur, son alimentation, ses feux et ses détecteurs.</p>
        <h3>Vue 3D</h3>
        <p>Le bouton 3D montre le même circuit en volume. Le menu à côté
        permet de suivre un train ou de monter en cabine. Pour modifier le
        circuit, reviens en 2D. Les hauteurs se règlent dans Personnaliser.
        </p>
        <h3>Raccourcis</h3><table>${keys.map(([k, t]) =>
            `<tr><td><kbd>${k}</kbd></td><td>${t}</td></tr>`).join('')}
        </table>` });
} });
