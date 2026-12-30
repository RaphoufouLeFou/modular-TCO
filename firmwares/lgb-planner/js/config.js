// Catalogue et reglages par defaut. Longueurs en mm, angles en degres.
// stock : null = illimite.
// Tout est modifiable dans le site (menu Fichier > Personnaliser).

const CONFIG = {
    storage_key: 'lgb-planner',
    terrain: { width: 8000, height: 5000 },

    // ports du controleur, par genre de carte. 12 et 13 : TCO et autres
    ports: {
        module: { first: 0, count: 6 },
        motor: { first: 6, count: 6 }
    },

    settings: {
        max_angle: 3.5,      // angle max accepte par joint (3,2 mesures)
        max_gap: 1.5,        // jeu max accepte par joint
        auto_effort: 40,     // % d'effort max pour fermer sans demander
        close_dist: 160,     // distance de recherche d'une fermeture
        close_angle: 20,
        snap_dist: 90,       // accrochage d'un rail a une extremite
        track_width: 86,     // largeur des traverses
        gauge: 45,
        border: 0,           // marge entre la voie et le bord du terrain
        train_length: 900,
        auto_detectors: true, // aux isolants et devant les feux
        signal_detect: 200,   // distance du detecteur avant le feu
        max_speed: 600,       // vitesse max d'un train, mm/s
        signal_gap: 65,       // du bord de la voie a l'axe d'un feu
        flash_period: 500,    // clignotement DEV60, ms
        // vue 3D
        tie_height: 11,
        rail_height: 8.5,
        block_height: 450,    // meubles des zones interdites
        ground_color: '#a9b18d'
    },

    catalog: {
        // shape : straight, curve, turnout, crossing
        rails: [
            { ref: '1000', name: 'Droite 300', shape: 'straight',
              length: 300, stock: 36 },
            { ref: '1008', name: 'Droite 82', shape: 'straight',
              length: 82, stock: 2 },
            { ref: '1100', name: 'Courbe R1', shape: 'curve',
              radius: 600, angle: 30, stock: 48 },
            { ref: '1500', name: 'Courbe R2', shape: 'curve',
              radius: 775, angle: 30, stock: 2 },
            { ref: '1200', name: 'Aiguillage droit', shape: 'turnout',
              length: 300, radius: 600, angle: 30, hand: 'right', stock: 2 },
            { ref: '1210', name: 'Aiguillage gauche', shape: 'turnout',
              length: 300, radius: 600, angle: 30, hand: 'left', stock: 2 },
            { ref: '1300', name: 'Croisement 30°', shape: 'crossing',
              length: 300, length2: 341, angle: 30, linked: false, stock: 1 }
        ],

        // z : hauteur, mesuree depuis le rail pour les vehicules
        // kind : insulator, motor, manual, signal, detector, module
        // per_motor : feux de ce type par moteur
        // sensors : capteurs lus par une alimentation
        equips: [
            { ref: 'iso-ff', name: 'Isolant femelle-femelle',
              kind: 'insulator', gap: 2, w: 21, h: 12.2, color: '#e8590c',
              stock: null },
            { ref: 'iso-mf', name: 'Isolant mâle-femelle',
              kind: 'insulator', gap: 16, w: 26.5, h: 12.2, color: '#1971c2',
              stock: null },
            { ref: 'motor', name: "Moteur d'aiguillage", kind: 'motor',
              w: 100, h: 40, z: 20, color: '#30343a', stock: 4 },
            { ref: 'manual', name: 'Boîtier manuel', kind: 'manual',
              w: 100, h: 40, z: 20, color: '#868e96', stock: 4 },
            { ref: 'signal-5', name: 'Feu 5 fils', kind: 'signal',
              w: 40, h: 40, z: 204, per_motor: 2, color: '#c92a2a',
              stock: null },
            { ref: 'signal-6', name: 'Feu 6 fils', kind: 'signal',
              w: 40, h: 40, z: 220, per_motor: 1, color: '#e67700',
              stock: null },
            { ref: 'ir', name: 'Détecteur IR', kind: 'detector',
              w: 20, h: 20, z: 15, count: 1, spacing: 0, color: '#862e9c',
              stock: null },
            { ref: 'ir-2', name: 'Paire de détecteurs IR', kind: 'detector',
              w: 20, h: 20, z: 15, count: 2, spacing: 60, color: '#862e9c',
              stock: null },
            { ref: 'module', name: "Module d'alimentation", kind: 'module',
              w: 100, h: 100, z: 20, sensors: 6, color: '#2b8a3e',
              stock: null }
        ],

        // look : road, bridge, roof, platform, lamp, semaphore,
        //        tree, water, box
        // on_track : se pose sur la voie
        decor: [
            { ref: '5065', name: 'Passage à niveau', look: 'road',
              w: 320, h: 270, z: 180, color: '#8d9299', on_track: true,
              stock: null },
            { ref: 'bridge', name: 'Faux pont', look: 'bridge',
              w: 450, h: 160, z: 110, color: '#8a949c', on_track: true,
              stock: null },
            { ref: 'tunnel', name: 'Tunnel', look: 'box',
              w: 600, h: 260, z: 260, color: '#6b705c', on_track: true,
              stock: null },
            { ref: 'station', name: 'Gare', look: 'roof',
              w: 300, h: 200, z: 220, color: '#5c6166', on_track: false,
              stock: null },
            { ref: 'lamp', name: 'Lampadaire', look: 'lamp',
              w: 60, h: 60, z: 190, color: '#e0a800', on_track: false,
              stock: null },
            { ref: 'semaphore', name: 'Sémaphore', look: 'semaphore',
              w: 60, h: 60, z: 260, color: '#c92a2a', on_track: false,
              stock: null },
            { ref: 'platform', name: 'Quai', look: 'platform',
              w: 300, h: 100, z: 28, color: '#b8b3a7', on_track: false,
              stock: null },
            { ref: 'house', name: 'Maison', look: 'roof',
              w: 300, h: 250, z: 240, color: '#54667a', on_track: false,
              stock: null },
            { ref: 'tree', name: 'Arbre', look: 'tree',
              w: 200, h: 200, z: 300, color: '#4f7942', on_track: false,
              stock: null },
            { ref: 'water', name: 'Étang', look: 'water',
              w: 800, h: 500, color: '#74a9cf', on_track: false, stock: null },
            { ref: 'box', name: 'Bloc libre', look: 'box',
              w: 300, h: 300, z: 150, color: '#9a9fa6', on_track: false,
              stock: null }
        ],

        // look : diesel, sncf, coach, tank, gondola, flat
        // base : distance entre les essieux ou les bogies
        cars: [
            { ref: 'loco-diesel', name: 'Diesel jaune', look: 'diesel',
              w: 200, h: 95, z: 130, base: 100, color: '#f2a21b', stock: 1 },
            { ref: 'loco-sncf', name: 'Loco SNCF grise', look: 'sncf',
              w: 460, h: 100, z: 145, base: 290, color: '#97a0ad', stock: 1 },
            { ref: 'coach', name: 'Voiture voyageurs', look: 'coach',
              w: 300, h: 105, z: 155, base: 170, color: '#8b9096', stock: 2 },
            { ref: 'flat', name: 'Wagon plat gris', look: 'flat',
              w: 245, h: 105, z: 75, base: 130, color: '#c9c9c4', stock: 1 },
            { ref: 'gondola', name: 'Tombereau vert', look: 'gondola',
              w: 230, h: 100, z: 75, base: 130, color: '#2b7a4b', stock: 1 },
            { ref: 'tank', name: 'Citerne jaune', look: 'tank',
              w: 235, h: 95, z: 130, base: 130, color: '#f5a81c', stock: 1 }
        ]
    },

    // compositions vues sur les photos, de la tete a la queue ; mm/s
    trains: [
        { name: 'Marchandises', speed: 180,
          cars: ['loco-diesel', 'flat', 'gondola', 'tank'] },
        { name: 'Voyageurs SNCF', speed: 280,
          cars: ['loco-sncf', 'coach', 'coach'] }
    ],

    zone_colors: ['#1971c2', '#e8590c', '#2f9e44', '#9c36b5', '#e0a800',
                  '#0c8599', '#c2255c', '#5c940d', '#5f3dc4', '#a0522d']
};
