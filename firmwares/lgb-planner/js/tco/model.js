/* ============================================================================
 *  MODÈLE — structure de l'environnement de travail et opérations.
 * ----------------------------------------------------------------------------
 *  État :  { grid: { cols, rows }, items: [ { uid, id, x, y, rot, addons } ],
 *            cuts, ids }
 *    cuts   : coupures de voie, ['3-4'] (numéros de tuiles voisines, triés)
 *    ids    : numéros uniques choisis, { signal: { 'port.feu': id }, detector: … }
 *    uid    : identifiant de l'instance (généré, non sauvegardé)
 *    id     : id de la tuile dans TCO_TILES (config.js)
 *    rot    : 0 | 90 | 180 | 270
 *    addons : { '1': idAddon, '3': idAddon } (coins de TCO.slots, optionnel)
 *
 *  App.model : fonctions pures (lecture, sérialisation, validation)
 *  App.ops   : opérations qui modifient l'état (annulables)
 * ========================================================================== */
(function (App) {
  'use strict';

  const G = TCO.grid;

  /* ------------------------------------------------ Définitions d'items -- */
  const defs = new Map();
  for (const d of TCO_TILES) {
    if (!Number.isInteger(d.id)) console.warn('[config] id non entier :', d);
    if (defs.has(d.id)) console.warn(`[config] id dupliqué : ${d.id}`);
    defs.set(d.id, d);
  }
  if (!defs.has(0)) defs.set(0, { id: 0, name: 'Inconnu', image: '', hidden: true });

  const getDef = (id) => defs.get(id) || defs.get(0);
  const hasDef = (id) => defs.has(id);

  /* ----------------------------------------------- Addons (coins 1, 3) -- */
  const addonDefs = new Map();
  for (const a of (typeof TCO_ADDONS !== 'undefined' ? TCO_ADDONS : [])) {
    if (addonDefs.has(a.id)) console.warn(`[config] id d'addon dupliqué : ${a.id}`);
    addonDefs.set(a.id, a);
  }
  const slotKeys = Object.keys(TCO.slots || {});
  const getAddonDef = (id) => addonDefs.get(id) || null;

  /** L'addon peut-il aller dans ce coin ? */
  function addonAllowed(addonId, slot) {
    const a = addonDefs.get(addonId);
    if (!a || !slotKeys.includes(String(slot))) return false;
    return !a.slots || a.slots.map(String).includes(String(slot));
  }

  /** Coins autorisés pour un addon (tous si non précisé). */
  const slotsFor = (addonId) => slotKeys.filter((k) => addonAllowed(addonId, k));

  /** Bouton (1, 2) ou feu (3 à 6) : une tuile porte au plus un de chaque. */
  const sameKind = (a, b) => a > 0 && b > 0 && (a <= 2) === (b <= 2);

  /** Copie propre : coins valides, addons connus, un feu et un bouton au plus. */
  function cleanAddons(raw, report) {
    const out = {};
    if (!raw || typeof raw !== 'object') return out;
    for (const [slot, value] of Object.entries(raw)) {
      const id = Number(value);
      const twin = Object.values(out).some((o) => sameKind(o, id));
      if (addonAllowed(id, slot) && !twin) out[slot] = id;
      else if (report) report.addons++;
    }
    return out;
  }
  const hasAddons = (it) => !!it.addons && Object.keys(it.addons).length > 0;

  /* ----------------------------------------------------------- Helpers -- */
  let seq = 0;
  const newUid = () => `u${Date.now().toString(36)}${(seq++).toString(36)}`;

  const toInt = (v, min, max, fallback) => {
    const n = Number(v);
    if (!Number.isFinite(n)) return fallback;
    return Math.min(max, Math.max(min, Math.round(n)));
  };

  const normRot = (r) => {
    const n = Number(r);
    if (!Number.isFinite(n)) return 0;
    return (((Math.round(n / 90) * 90) % 360) + 360) % 360;
  };

  /** Plus petit numéro de tuile libre (8 bits dans TcoLib, 255 = erreur). */
  function freeTid(items) {
    const used = new Set(items.map((i) => i.tid));
    let n = 1;
    while (used.has(n)) n++;
    return Math.min(n, 254);
  }

  /** Coupure entre deux tuiles, dans l'ordre des numéros. */
  const cutKey = (a, b) => (a < b ? `${a}-${b}` : `${b}-${a}`);

  /** Numéros uniques valides seulement. */
  function cleanIds(raw, port = (p) => p) {
    const out = { signal: {}, detector: {} };
    for (const kind of Object.keys(out)) {
      for (const [k, v] of Object.entries(raw?.[kind] || {})) {
        if (/^\d+\.\d+$/.test(k) && Number.isInteger(v) && v >= 0 && v < 255) {
          const [p, n] = k.split('.').map(Number);
          out[kind][`${port(p)}.${n}`] = v;
        }
      }
    }
    return out;
  }

  /** Liens vers le matériel : { sw, pw, sig: { coin: [port, feu] }, btn: { coin: id }, det: [[port, a, b]] } */
  function cleanLink(raw, port = (p) => p) {
    const out = {};
    const num = (v) => Number.isInteger(v) && v >= 0 && v < 255;
    if (!raw || typeof raw !== 'object') return out;
    if (num(raw.sw)) out.sw = port(raw.sw);
    if (num(raw.pw)) out.pw = port(raw.pw);
    for (const k of slotKeys) {
      const s = raw.sig?.[k];
      if (Array.isArray(s) && num(s[0]) && num(s[1])) (out.sig ||= {})[k] = [port(s[0]), s[1]];
      if (num(raw.btn?.[k])) (out.btn ||= {})[k] = raw.btn[k];
    }
    const det = Array.isArray(raw.det) ? raw.det.filter((d) => Array.isArray(d) && num(d[0]) && num(d[1])) : [];
    if (det.length) out.det = det.map((d) => [port(d[0]), d[1], num(d[2]) ? d[2] : null]);
    return out;
  }

  const createEmpty = () => ({
    grid: { cols: G.defaultCols, rows: G.defaultRows },
    items: [],
    cuts: [],
    ids: cleanIds(),
  });

  const inBounds = (s, x, y) =>
    Number.isInteger(x) && Number.isInteger(y) &&
    x >= 0 && y >= 0 && x < s.grid.cols && y < s.grid.rows;

  const itemAt   = (s, x, y) => s.items.find((i) => i.x === x && i.y === y) || null;
  const findItem = (s, uid) => s.items.find((i) => i.uid === uid) || null;

  /** Case libre : la plus proche de (fromX, fromY), ou la 1re en lecture. */
  function freeCell(s, fromX, fromY) {
    const near = Number.isInteger(fromX) && Number.isInteger(fromY);
    let best = null;
    let bestD = Infinity;
    for (let y = 0; y < s.grid.rows; y++) {
      for (let x = 0; x < s.grid.cols; x++) {
        if (itemAt(s, x, y)) continue;
        if (!near) return { x, y };
        const d = Math.abs(x - fromX) + Math.abs(y - fromY);
        if (d < bestD) { best = { x, y }; bestD = d; }
      }
    }
    return best;
  }

  const countOutside = (s, cols, rows) =>
    s.items.filter((i) => i.x >= cols || i.y >= rows).length;

  const itemsByUids = (s, uids) => {
    const set = new Set(uids);
    return s.items.filter((i) => set.has(i.uid));
  };

  /** Limite (dx, dy) pour que tout le groupe reste dans la grille. */
  function clampDelta(s, uids, dx, dy) {
    const sel = itemsByUids(s, uids);
    if (!sel.length) return { dx: 0, dy: 0 };
    const xs = sel.map((i) => i.x);
    const ys = sel.map((i) => i.y);
    return {
      dx: Math.max(-Math.min(...xs), Math.min(s.grid.cols - 1 - Math.max(...xs), dx)),
      dy: Math.max(-Math.min(...ys), Math.min(s.grid.rows - 1 - Math.max(...ys), dy)),
    };
  }

  /** Décalage le plus proche où une copie du groupe tient sur des cases libres. */
  function findGroupSlot(s, sel) {
    const occupied = new Set(s.items.map((i) => `${i.x},${i.y}`));
    const { cols, rows } = s.grid;
    const cands = [];
    for (let dy = -rows + 1; dy < rows; dy++) {
      for (let dx = -cols + 1; dx < cols; dx++) if (dx || dy) cands.push([dx, dy]);
    }
    const dist = ([dx, dy]) => Math.abs(dx) + Math.abs(dy);
    cands.sort((a, b) => dist(a) - dist(b) || b[0] - a[0] || b[1] - a[1]); // préfère droite, bas
    for (const [dx, dy] of cands) {
      if (sel.every((i) => inBounds(s, i.x + dx, i.y + dy) && !occupied.has(`${i.x + dx},${i.y + dy}`))) {
        return { dx, dy };
      }
    }
    return null;
  }

  /* ------------------------------------ Mutations (sur un brouillon) -- */
  const mutate = {
    place(d, id, x, y, rot = 0, addons = null) {
      if (!inBounds(d, x, y)) return false;
      d.items = d.items.filter((i) => !(i.x === x && i.y === y)); // remplace
      const uid = newUid();
      d.items.push({ uid, id, x, y, rot: normRot(rot), addons: cleanAddons(addons), tid: freeTid(d.items), link: {} });
      return uid;
    },
    /** Pose / retire (addonId null) un addon dans un coin. */
    setAddon(d, uids, slot, addonId) {
      const set = new Set(uids);
      let n = 0;
      for (const it of d.items) {
        if (!set.has(it.uid)) continue;
        const cur = (it.addons || {})[slot];
        if (addonId == null) {
          if (cur == null) continue;
          delete it.addons[slot];
        } else {
          if (!addonAllowed(addonId, slot) || cur === addonId) continue;
          // le même genre d'addon à l'autre coin : il change de coin, avec son lien
          const from = slotKeys.find((k) => k !== slot && sameKind((it.addons || {})[k], addonId));
          it.addons = { ...(it.addons || {}), [slot]: addonId };
          if (from) {
            delete it.addons[from];
            const key = addonId <= 2 ? 'btn' : 'sig';
            const links = it.link?.[key];
            if (links && links[from] !== undefined) {
              it.link[key] = { ...links, [slot]: links[from] };
              delete it.link[key][from];
            }
          }
        }
        n++;
      }
      return n > 0;
    },
    move(d, uid, x, y) {
      const it = findItem(d, uid);
      if (!it) return false;
      return mutate.moveMany(d, [uid], x - it.x, y - it.y);
    },
    /**
     * Décale un groupe de (dx, dy). Refusé si un item sortirait de la grille.
     * Les autres items qui occupent les cases d'arrivée glissent dans les
     * cases libérées par le groupe (pour 1 item, c'est un simple échange).
     */
    moveMany(d, uids, dx, dy) {
      if (!dx && !dy) return false;
      const set = new Set(uids);
      const sel = d.items.filter((i) => set.has(i.uid));
      if (!sel.length || !sel.every((i) => inBounds(d, i.x + dx, i.y + dy))) return false;
      const key = (x, y) => `${x},${y}`;
      const targets = new Set(sel.map((i) => key(i.x + dx, i.y + dy)));
      for (const o of d.items) {
        if (set.has(o.uid) || !targets.has(key(o.x, o.y))) continue;
        let x = o.x - dx;
        let y = o.y - dy;
        while (targets.has(key(x, y))) { x -= dx; y -= dy; }
        o.x = x; o.y = y;
      }
      for (const i of sel) { i.x += dx; i.y += dy; }
      return true;
    },
    rotate: (d, uid, delta) => mutate.rotateMany(d, [uid], delta),
    rotateMany(d, uids, delta) {
      const set = new Set(uids);
      let n = 0;
      for (const it of d.items) if (set.has(it.uid)) { it.rot = normRot(it.rot + delta); n++; }
      return n > 0;
    },
    remove: (d, uid) => mutate.removeMany(d, [uid]),
    removeMany(d, uids) {
      const set = new Set(uids);
      const n = d.items.length;
      // le numéro libéré peut resservir : ses coupures partent avec la tuile
      const gone = d.items.filter((i) => set.has(i.uid)).map((i) => String(i.tid));
      d.cuts = d.cuts.filter((k) => !k.split('-').some((t) => gone.includes(t)));
      d.items = d.items.filter((i) => !set.has(i.uid));
      return d.items.length !== n;
    },
    resize(d, cols, rows) {
      if (d.grid.cols === cols && d.grid.rows === rows) return false;
      d.grid = { cols, rows };
      d.items = d.items.filter((i) => inBounds(d, i.x, i.y));
      return true;
    },
  };

  /* ---------------------------------------- Sérialisation / chargement -- */
  function serialize(s) {
    return {
      format: TCO.fileFormat,
      version: TCO.fileVersion,
      savedAt: new Date().toISOString(),
      grid: { cols: s.grid.cols, rows: s.grid.rows },
      items: s.items
        .slice()
        .sort((a, b) => a.y - b.y || a.x - b.x)
        .map((i) => {
          const o = { id: i.id, x: i.x, y: i.y, rot: i.rot };
          if (hasAddons(i)) o.addons = { ...i.addons };
          o.tile = i.tid;
          if (Object.keys(i.link || {}).length) o.link = i.link;
          return o;
        }),
      cuts: s.cuts.map((k) => k.split('-').map(Number)),
      ids: s.ids,
      ports: TCO.portLayout,
    };
  }

  /**
   * Valide des données (objet JSON) et retourne { state, report }.
   * - id introuvable dans TCO_TILES → id 0   (report.unknown)
   * - hors grille / case en double → ignoré (report.dropped)
   * - addon inconnu ou coin invalide → retiré (report.addons)
   */
  function deserialize(data) {
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      throw new Error('Fichier invalide : un objet JSON est attendu.');
    }
    if (data.format && data.format !== TCO.fileFormat) {
      throw new Error(`Format non reconnu : "${data.format}".`);
    }
    if (Number(data.version) < TCO.fileVersion) {
      throw new Error(`Fichier de l'ancien système (version ${data.version}) : non compatible avec les tuiles 3×3.`);
    }
    const g = data.grid || {};
    const state = {
      grid: {
        cols: toInt(g.cols, G.min, G.max, G.defaultCols),
        rows: toInt(g.rows, G.min, G.max, G.defaultRows),
      },
      items: [],
    };
    const report = { unknown: 0, dropped: 0, addons: 0 };
    const taken = new Set();
    // panneau d'avant la numérotation du contrôleur : ports à convertir
    const port = data.ports === TCO.portLayout ? undefined : Ports.moved;

    for (const raw of Array.isArray(data.items) ? data.items : []) {
      if (!raw || typeof raw !== 'object') { report.dropped++; continue; }
      const x = Number(raw.x);
      const y = Number(raw.y);
      const key = `${x},${y}`;
      if (!inBounds(state, x, y) || taken.has(key)) { report.dropped++; continue; }
      let id = Number(raw.id);
      if (!Number.isInteger(id) || !hasDef(id)) { id = 0; report.unknown++; }
      taken.add(key);
      const tid = Number.isInteger(raw.tile) && raw.tile >= 0 && raw.tile < 255 &&
        !state.items.some((i) => i.tid === raw.tile) ? raw.tile : null;
      state.items.push({ uid: newUid(), id, x, y, rot: normRot(raw.rot), addons: cleanAddons(raw.addons, report), tid, link: cleanLink(raw.link, port) });
    }
    for (const i of state.items) i.tid ??= freeTid(state.items);
    state.ids = cleanIds(data.ids, port);
    // anciens fichiers : une coupure partout où l'alimentation change
    state.cuts = Array.isArray(data.cuts)
      ? [...new Set(data.cuts.filter((c) => Array.isArray(c) && c.length === 2 && c.every(Number.isInteger))
        .map(([a, b]) => cutKey(a, b)))]
      : App.board.joints(state.items).filter(([a, b]) => a.link.pw !== b.link.pw)
        .map(([a, b]) => cutKey(a.tid, b.tid));
    return { state, report };
  }

  App.model = {
    getDef, hasDef, getAddonDef, sameKind, addonAllowed, slotsFor, slotKeys, hasAddons, createEmpty, inBounds, itemAt, findItem, freeCell,
    cutKey, cleanIds, countOutside, itemsByUids, clampDelta, findGroupSlot,
    normRot, toInt, serialize, deserialize, mutate,
  };

  /* ------------------------------------------- Opérations (annulables) -- */
  const get = () => App.store.get();

  App.ops = {
    /** Pose un item (remplace ce qui occupe la case). Retourne l'uid. */
    place(id, x, y, rot = 0, addons = null) {
      let uid = null;
      App.store.commit('Ajouter', (d) => (uid = mutate.place(d, id, x, y, rot, addons)));
      return uid || null;
    },
    /** Pose (ou retire avec null) un addon dans un coin des tuiles données. */
    setAddon: (uids, slot, addonId) =>
      App.store.commit(addonId == null ? "Retirer l'addon" : "Poser l'addon",
        (d) => mutate.setAddon(d, uids, String(slot), addonId)),
    /** Addon lâché sur une case : crée une tuile vide si besoin. Retourne l'uid. */
    placeAddon(x, y, slot, addonId) {
      let uid = null;
      App.store.commit("Poser l'addon", (d) => {
        let it = itemAt(d, x, y);
        if (!it) {
          if (!mutate.place(d, TCO.defaultBaseId, x, y, 0)) return false;
          it = itemAt(d, x, y);
        }
        uid = it.uid;
        return mutate.setAddon(d, [uid], String(slot), addonId);
      });
      return uid;
    },
    /** Déplace ; si la case est occupée, les deux items sont échangés. */
    move: (uid, x, y) => App.store.commit('Déplacer', (d) => mutate.move(d, uid, x, y)),
    rotate: (uid, delta) => App.store.commit('Pivoter', (d) => mutate.rotate(d, uid, delta)),
    remove: (uid) => App.store.commit('Supprimer', (d) => mutate.remove(d, uid)),
    resize: (cols, rows) => App.store.commit('Taille de grille', (d) => mutate.resize(d, cols, rows)),
    duplicate(uid) {
      const s = get();
      const it = findItem(s, uid);
      if (!it) return null;
      const cell = freeCell(s, it.x, it.y);
      if (!cell) return null;
      return App.ops.place(it.id, cell.x, cell.y, it.rot, it.addons);
    },

    /* --- Groupes (sélection multiple) --- */
    moveMany: (uids, dx, dy) =>
      App.store.commit(uids.length > 1 ? 'Déplacer la sélection' : 'Déplacer',
        (d) => mutate.moveMany(d, uids, dx, dy)),
    rotateMany: (uids, delta) =>
      App.store.commit('Pivoter', (d) => mutate.rotateMany(d, uids, delta)),
    removeMany: (uids) =>
      App.store.commit(uids.length > 1 ? `Supprimer ${uids.length} items` : 'Supprimer',
        (d) => mutate.removeMany(d, uids)),
    /** Copie le groupe sur l'emplacement libre le plus proche. Retourne les nouveaux uids. */
    duplicateMany(uids) {
      if (uids.length === 1) { const u = App.ops.duplicate(uids[0]); return u ? [u] : null; }
      const s = get();
      const sel = itemsByUids(s, uids);
      const off = findGroupSlot(s, sel);
      if (!sel.length || !off) return null;
      const created = [];
      App.store.commit('Dupliquer', (d) => {
        for (const i of sel) created.push(mutate.place(d, i.id, i.x + off.dx, i.y + off.dy, i.rot, i.addons));
      });
      return created;
    },
    /** Modifie les liens ou le numéro : fn(item) sur chaque tuile donnée. */
    edit(uids, label, fn) {
      const set = new Set(uids);
      return App.store.commit(label, (d) => d.items.filter((i) => set.has(i.uid)).forEach((i) => fn(i)));
    },
    /** Change le numéro d'une tuile ; celle qui l'avait prend l'ancien. */
    renumber(uid, tid) {
      return App.store.commit('Numéro de tuile', (d) => {
        const it = findItem(d, uid);
        const other = d.items.find((i) => i.tid === tid);
        if (!it || it === other) return false;
        const old = it.tid;
        if (other) other.tid = old;
        it.tid = tid;
        const swap = (t) => (t === old ? tid : t === tid ? old : t);
        d.cuts = d.cuts.map((k) => cutKey(...k.split('-').map((t) => swap(Number(t)))));
        return true;
      });
    },
    /** Modifie les numéros uniques : fn(ids). */
    set_ids: (label, fn) => App.store.commit(label, (d) => { fn(d.ids); }),
    /** Coupe la voie entre deux tuiles voisines, ou la raccorde. */
    toggleCut(a, b) {
      const key = cutKey(a, b);
      const cut = get().cuts.includes(key);
      return App.store.commit(cut ? 'Raccorder la voie' : 'Couper la voie', (d) => {
        d.cuts = cut ? d.cuts.filter((k) => k !== key) : [...d.cuts, key];
      });
    },
    /** Remplace tout l'environnement (chargement, nouveau…). */
    replace(next, label = 'Remplacer') {
      return App.store.commit(label, (d) => {
        d.grid = next.grid; d.items = next.items; d.cuts = next.cuts || [];
        d.ids = next.ids || d.ids;
      });
    },
  };
})(window.Tco);
