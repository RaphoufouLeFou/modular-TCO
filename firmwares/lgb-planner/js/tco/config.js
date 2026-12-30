/* ============================================================================
 *  CONFIGURATION — tuiles de base, addons et réglages.
 * ----------------------------------------------------------------------------
 *  Une tuile = un PCB découpé en 3×3 :
 *      1 2 3      4-5-6 / 2-5-8 : ligne droite
 *      4 5 6      4-8 / 6-8     : diagonales (combinables avec la ligne)
 *      7 8 9      1 et 3        : emplacements d'addons (bouton ou feu)
 *
 *  TCO_TILES = tuiles de base, TCO_ADDONS = ce qu'on pose dans les coins 1 et 3.
 *  id     : entier UNIQUE, écrit dans les sauvegardes. Ne réutilisez jamais
 *           l'id d'un élément supprimé.
 *  name   : nom affiché dans le menu de gauche.
 *  image  : chemin de l'image (relatif à index.html).
 *  hidden : (optionnel) n'apparaît pas dans le menu de gauche.
 *
 *  Tuile : l'id 0 est RÉSERVÉ (id introuvable au chargement → 0).
 *  Addon : un id introuvable au chargement est retiré.
 * ========================================================================== */
const TCO_TILES = [
  { id: 0,  name: 'Inconnu',                         image: 'img/unknown.svg', hidden: true },

  { id: 1,  name: 'Vide',                            image: 'img/tco/base-vide.svg' },
  { id: 2,  name: 'Ligne 4-5-6',                     image: 'img/tco/base-ligne-h.svg' },
  { id: 3,  name: 'Ligne 2-5-8',                     image: 'img/tco/base-ligne-v.svg' },
  { id: 4,  name: 'Diagonale 4-8',                   image: 'img/tco/base-diag-g.svg' },
  { id: 5,  name: 'Diagonale 6-8',                   image: 'img/tco/base-diag-d.svg' },
  { id: 6,  name: 'Diagonales 4-8 + 6-8 (croisement)', image: 'img/tco/base-diag-double.svg' },
  { id: 7,  name: 'Ligne 4-5-6 + diag. 4-8',         image: 'img/tco/base-ligne-h-diag-g.svg' },
  { id: 8,  name: 'Ligne 4-5-6 + diag. 6-8',         image: 'img/tco/base-ligne-h-diag-d.svg' },
  { id: 9,  name: 'Ligne 2-5-8 + diag. 4-8',         image: 'img/tco/base-ligne-v-diag-g.svg' },
  { id: 10, name: 'Ligne 2-5-8 + diag. 6-8',         image: 'img/tco/base-ligne-v-diag-d.svg' },
];

/*  slots : (optionnel) coins autorisés, ex. [1] ; par défaut tous ceux de TCO.slots. */
const TCO_ADDONS = [
  { id: 1, name: 'Bouton',                image: 'img/tco/addon-bouton.svg' },
  { id: 2, name: 'Bouton vert',           image: 'img/tco/addon-bouton-vert.svg' },
  { id: 3, name: 'Feu ↔ (vert à droite)', image: 'img/tco/addon-feu-h-vert-d.svg' },
  { id: 4, name: 'Feu ↔ (vert à gauche)', image: 'img/tco/addon-feu-h-vert-g.svg' },
  { id: 5, name: 'Feu ↕ (vert en haut)',  image: 'img/tco/addon-feu-v-vert-h.svg' },
  { id: 6, name: 'Feu ↕ (vert en bas)',   image: 'img/tco/addon-feu-v-vert-b.svg' },
];

/* Réglages généraux */
const TCO = {
  appName: 'Panneau TCO',
  grid: {
    defaultCols: 10,   // X (paysage par défaut : 10 × 5)
    defaultRows: 5,    // Y
    min: 1,
    max: 15,
  },
  // coins d'addons : centre en unités de tuile (0-100, tuile non pivotée)
  slots: {
    1: { x: 18, y: 18 },
    3: { x: 82, y: 18 },
  },
  addonSize: 34,       // taille de l'image d'un addon (unités de tuile)
  defaultBaseId: 1,    // tuile créée si on lâche un addon sur une case vide
  view: {
    baseCell: 64,      // taille d'une case à 100 % (px)
    minZoom: 0.25,     // 25 %
    maxZoom: 4,        // 400 %
    zoomStep: 1.25,    // facteur par clic / par touche
    wheelZooms: true,  // true : molette = zoom · false : molette = déplacer, Ctrl+molette = zoom
  },
  storageKey: 'lgb-planner.tco',           // clé localStorage
  autosaveDelay: 250,                      // ms après la dernière modification
  historyLimit: 200,                       // nombre d'annulations possibles
  saveFileName: 'panneau.json',
  fileFormat: 'grid-editor',
  fileVersion: 2,
  portLayout: 6,       // alimentations 0 à 5, aiguillages 6 à 11
};
