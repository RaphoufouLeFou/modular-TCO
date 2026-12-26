# Émulateur TCO

Le vrai code du contrôleur (TcoLib) compilé en WebAssembly, du matériel simulé autour,
et le vrai site (`Controleur/main/data_folder`) dans des téléphones.

```
Emulator/
  build.sh          compile web/tco.wasm (TcoLib/src, ou le stub tant qu'il est vide)
  serve.sh          sert le dossier firmwares : http://localhost:8000/Emulator/web/
  src/emulator.cpp  Hal -> JavaScript, fonctions emu_* appelées par la page
  src/wasm_runtime.cpp
  stub/             remplaçant provisoire de TcoLib/src (+ cJSON)
  web/              la page (index.html, emulator.js, emulator.css, tco.wasm)
```

## Installer et lancer

Pas d'Emscripten : clang compile directement en wasm32-wasi, la page fournit le reste.

```
./get-wasi-sdk.sh   # une fois : télécharge le wasi-sdk officiel dans .wasi-sdk (sans sudo)
./build.sh
./serve.sh          # puis http://localhost:8000/Emulator/web/
```

`build.sh` utilise `.wasi-sdk` (ou `WASI_SDK_PATH`) s'il existe, sinon le clang du système
avec les paquets Ubuntu `clang lld wasi-libc libc++-18-dev-wasm32 libc++abi-18-dev-wasm32`.

`build.sh` prend tous les `.c` / `.cpp` de `TcoLib/src` et `TcoLib/third_party`, puis
`stub/` : un remplaçant dont toutes les fonctions sont faibles (`[[gnu::weak]]`). Chaque
fonction écrite dans `TcoLib/src` remplace celle du stub, le stub fournit le reste.
Il donne : boutons noirs, feux jaunes des aiguillages, occupation en rouge, protocole web.
Pas de zones, de coupures, d'avertissements ni d'itinéraires.

`./build.sh stub` ignore `TcoLib/src` : un émulateur qui marche pendant un gros chantier.

Le stub lit les membres privés de `tco.hpp`. Si tu les changes, supprime du stub les
fonctions qui ne compilent plus : ce sont celles que tu es en train d'écrire.

Mêmes options que l'ESP32 : C++17, sans exceptions ni RTTI. Un `throw` fait un `abort()`.

## Ce qui est simulé

| | |
|---|---|
| Panneau | les cases du plateau, les feux reçus par `set_tile_lights`, les boutons (outil « Panneau ») |
| Chaînes TCO | interrupteur « Chaînes TCO » : `on_board(cases)` ou `on_board(0)` (carte par défaut) |
| Aiguillages | un par port `sw` de la config. `move_switch` : `MOVING` puis la position après 900 ms. En ligne, panne, bascule à la main |
| Modules | un par port `z` ou module de détecteur. Niveau reçu par `set_power_level`, « Forcer » pour tester, occupation |
| Capteurs | A au tiers, B aux deux tiers de la case, depuis l'extrémité Ouest du dessin (Nord pour un angle) |
| Trains | roulent avec le niveau de la zone sous leur tête (signe = sens), suivent `Tile::get_exit()` de la bibliothèque |
| Wi-Fi | coupé : les téléphones perdent la connexion |
| Contrôleur | « Redémarrer » : `emu_reset` + `begin()` avec la config stockée et la carte par défaut |

Le temps est simulé : pause (espace), ×1 / ×4 / ×16, +100 ms. `tick()` toutes les 20 ms simulées.

L'onglet **Bibliothèque** montre ce que voit la bibliothèque (getters du Controller),
le **Journal** tous les messages : site ↔ contrôleur, appels HAL, logs, matériel.

L'état (plateau, config, appareils, trains) est gardé dans le navigateur. « Exporter »
et « Importer » pour le partager, « Exemple » pour revenir au plateau d'exemple.

## Côté site

`app.js` utilise `window.parent.TcoEmulatorSocket` à la place de `WebSocket` quand il est
dans l'émulateur. Sur l'ESP32, rien ne change.
