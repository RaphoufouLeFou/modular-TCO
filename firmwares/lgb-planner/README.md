# Circuits LGB

Ouvrir `index.html` dans un navigateur. Aucun serveur, aucune installation.

- `js/config.js` : rails, équipements, décor et réglages par défaut (mm, degrés).
- `js/core/` : état, géométrie, fermeture souple, électricité, câblage,
  trains, vérifications.
- `js/ui/` : plan, palette, barre du haut, barre d'actions, dialogues.
- `js/solid/` : vue 3D, chargée seulement à l'ouverture. Elle utilise three.js
  0.147 (licence MIT), copié dans `js/lib/`.
- `js/features/` : une fonction par fichier. Pour en retirer une, supprimer sa
  ligne `<script>` dans `index.html`.

Ajouter :

- un onglet : `Palette.add({ id, title, render(panel) })`
- une commande : `Menubar.add('Fichier', { text, run })`
- une vérification : `Checks.rules.push(({ state, electric, add }) => { ... })`

## Onglet TCO

- `js/tco/` : l'éditeur de grille, avec ses tuiles dans `js/tco/config.js`.
  Son objet global s'appelle `Tco`, ses réglages `TCO`.
- `js/tco/board.js` : mots de 32 bits de `Tile::get_as_compressed()`,
  configuration `cfg` v3 et liens des tuiles.
- `js/tco/links.js` : onglet Liens. `js/tco/running.js` : mode Marche.
- `js/tco/zones.js` : mode Zones, coupures de voie et alimentation de chaque
  zone. `js/tco/ids.js` : onglet IDs, numéro unique des feux et des capteurs.
  Coupures et numéros sont dans le panneau (`cuts` et `ids`).

Une tuile porte au plus un feu et un bouton. Son mot de 32 bits est
`iiiiiiii tttt ss bb 0000 oo xxxx yyyy 00` : `s` vaut 0 sans feu, 1 s'il sort
à l'ouest de la tuile, 2 à l'est ; `b` vaut 0 sans bouton, 1 pour le vert, 2
pour le noir. Ports : alimentations 0 à 5, aiguillages 6 à 11 (`CONFIG.ports`).

## Matériel simulé

- `js/core/ports.js` : port de chaque carte, numéro des feux et des capteurs.
- `js/core/routes.js` : de chaque feu au suivant, capteurs d'arrêt et de fin.
- `js/core/hardware.js` : les cartes. Servo et lampes suivent `motor.cpp` et
  `light_signal.cpp`, les réponses suivent `packets_handler.cpp`.
- `js/core/points.js` : position des lames des aiguillages (2D et 3D).
- `js/core/drive.js` : trains, occupation des zones et capteurs infrarouges.
- `js/core/backend.js` : lance le code C++.

## Code C++ (`emulator/`)

- `emu.hpp` : les fonctions à appeler.
- `main.cpp` : un exemple, à remplacer par le pont vers TcoLib.
- `emu.cpp`, `runtime.cpp` : la liaison avec la page, à ne pas modifier.
- `common/packets.hpp` : copie de CommonLib, utilisée par défaut.

```
cd emulator
./build.sh
```

Puis recharger la page. Avec le vrai `packets.hpp` et TcoLib :

```
COMMON_LIB=../../CommonLib INC="-I../../TcoLib/include" \
    ./build.sh ../../TcoLib/src/*.cpp
```

`build.sh` demande les mêmes outils que l'ancien émulateur : wasi-sdk, ou les
paquets Ubuntu `clang lld wasi-libc libc++-18-dev-wasm32
libc++abi-18-dev-wasm32`. `COMMON_LIB` et `INC` partent du dossier `emulator`.

Dans le site, onglet Cartes, « Charger un .wasm » essaie `emulator/logic.wasm`
sans recharger. `printf` et `Emu::log` écrivent dans le journal.
