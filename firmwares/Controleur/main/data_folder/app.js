/* ============================================================================
 *  TCO — interface web servie par le contrôleur (ESP32), aucune dépendance
 *  Communication : WebSocket /ws, messages JSON (voir README.md).
 * ========================================================================== */
(() => {
  'use strict';

  /* ================================================================ CONFIG */
  const qs = new URLSearchParams(location.search);
  const C = {
    ws: qs.get('ws') || (location.protocol === 'https:' ? 'wss://' : 'ws://') + (location.host || '192.168.4.1') + '/ws',
    cell: 64,            // taille d'une case à 100 % (px)
    minZoom: 0.25,
    maxZoom: 6,
    idMax: 255,          // valeur max des IDs (accessoires, aiguillages, modules, détecteurs)
    maxDetectors: 4,     // détecteurs par case
    // Orientation (enum North, South, East, West) -> rotation horaire du SVG de base.
    // Les SVG de base sont dessinés en « North ».
    rot: [0, 180, 90, 270],
    addonsRotate: true,  // true : les coins des add-ons tournent avec la case
    pingMs: 4000,        // ping applicatif
    deadMs: 10000,       // sans message pendant ce délai = connexion morte
    sendDelay: 350,      // regroupement des modifications avant envoi (ms)
  };

  const TYPES = ['blank', 'line', 'angle', 'switch', 'switch-mirror']; // index = Type (4 bits)
  const TYPE_NAMES = ['Vide', 'Droite', 'Angle', 'Aiguillage', 'Aiguillage miroir'];
  const ADDONS = [null, 'signal', 'btn-green', 'btn-black'];
  const ADDON_NAMES = ['Aucun', 'Signal', 'Bouton vert', 'Bouton noir'];
  const CORNERS = ['tr', 'tl', 'br', 'bl'];             // ordre dans le mot 32 bits (u, l, r, b)
  const CORNER_POS = { tl: [0, 0], tr: [60, 0], bl: [0, 60], br: [60, 60] };
  const CORNER_NAMES = { tl: 'haut gauche', tr: 'haut droit', bl: 'bas gauche', br: 'bas droit' };
  const ORI_NAMES = ['Nord', 'Sud', 'Est', 'Ouest'];
  const SIDE_NAMES = ['Vers le nord', 'Vers l’est', 'Vers le sud', 'Vers l’ouest']; // Side : N, E, S, W
  const LIGHT = ['#5d636b', '#ff3b30', '#ffffff', '#ffc400'];   // Off, Red, White, Yellow
  const LIGHT_NAMES = ['Éteint', 'Rouge', 'Blanc', 'Jaune'];
  const YELLOW = 3;           // jaune : uniquement sur les aiguillages = direction actuelle
  const SIG = { r0: '#5b2320', r1: '#ff3b30', g0: '#1f4a2a', g1: '#2fd35a' };
  // Extrémités de voie par type, orientation North. Côtés : 0 N, 1 E, 2 S, 3 W
  const PORTS = [[], [3, 1], [0, 1], [3, 1, 0], [3, 1, 2]];
  const isSwitch = (t) => t.type === 3 || t.type === 4;
  const SIDE_D = [[0, -1], [1, 0], [0, 1], [-1, 0]];
  const ZONE_PAL = ['#e6194b', '#3cb44b', '#4363d8', '#f58231', '#911eb4', '#0fa3b1',
    '#f032e6', '#9a6324', '#469990', '#808000', '#b8002e', '#1a237e'];

  /* ================================================================ HELPERS */
  const $ = (s) => document.querySelector(s);
  const SVGNS = 'http://www.w3.org/2000/svg';
  function mk(ns, tag, attrs, kids) {
    const n = ns ? document.createElementNS(ns, tag) : document.createElement(tag);
    if (attrs) for (const k in attrs) {
      const v = attrs[k];
      if (v == null || v === false) continue;
      if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
      else if (k === 'class' && !ns) n.className = v;
      else n.setAttribute(k, v === true ? '' : v);
    }
    for (const c of kids.flat(9)) if (c != null && c !== false) n.append(c instanceof Node ? c : String(c));
    return n;
  }
  const h = (t, a, ...k) => mk(null, t, a, k);
  const s = (t, a, ...k) => mk(SVGNS, t, a, k);
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const pkey = (x, y) => x + y * 16;
  const jkey = (a, b) => (a < b ? a + '-' + b : b + '-' + a);
  const isMobile = () => matchMedia('(max-width: 760px), (max-height: 500px)').matches;

  const ICONS = {
    x: '<path d="M6 6l12 12M18 6L6 18"/>',
    menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
    grid: '<rect x="3" y="3" width="18" height="18" rx="1"/><path d="M9 3v18M15 3v18M3 9h18M3 15h18"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
    eye: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    layers: '<path d="M12 3l9 5-9 5-9-5z"/><path d="M3 13l9 5 9-5"/>',
    'zoom-in': '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4M8 11h6M11 8v6"/>',
    'zoom-out': '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4M8 11h6"/>',
    fit: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    trash: '<path d="M4 7h16"/><path d="M9 7V4h6v3"/><path d="M6 7l1 13h10l1-13"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    moon: '<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/>',
    hand: '<path d="M8 13V6a1.5 1.5 0 0 1 3 0v5M11 11V4.5a1.5 1.5 0 0 1 3 0V11M14 11V5.5a1.5 1.5 0 0 1 3 0V12M17 10a1.5 1.5 0 0 1 3 0v4a7 7 0 0 1-7 7h-1a7 7 0 0 1-5.6-2.8L3.6 15a1.5 1.5 0 0 1 2.3-1.9L8 15"/>',
  };
  function icon(name) {
    const e = h('span', { class: 'icon', 'aria-hidden': 'true' });
    e.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" ' +
      'stroke-linecap="round" stroke-linejoin="round">' + ICONS[name] + '</svg>';
    return e;
  }

  function toast(msg, type = 'info', ms = 2600) {
    const t = h('div', { class: 'toast toast-' + type, role: 'status' }, msg);
    $('#toasts').append(t);
    requestAnimationFrame(() => t.classList.add('show'));
    setTimeout(() => { t.classList.remove('show'); setTimeout(() => t.remove(), 250); }, ms);
  }

  /* ================================================================ MODÈLE */
  const S = {
    tiles: [], byId: new Map(), byPos: new Map(),
    bounds: { x0: 0, y0: 0, x1: 1, y1: 1 },
    lights: new Map(),                      // id -> état (voir README)
    cfg: { tiles: new Map(), cuts: new Set() },
    joints: [], zones: [], zoneOf: new Map(),
    mode: 'run', sel: null, selZone: null,  // selZone = id d'une case de la zone
    online: false, received: false,
  };

  /* iiiiiiii tttt uu ll rr bb oo xxxx yyyy 00 */
  function decode(w) {
    w = (typeof w === 'string' ? parseInt(w) : w) >>> 0;
    return {
      id: w >>> 24, type: (w >>> 20) & 15,
      addons: [(w >>> 18) & 3, (w >>> 16) & 3, (w >>> 14) & 3, (w >>> 12) & 3], // tr, tl, br, bl
      ori: (w >>> 10) & 3, x: (w >>> 6) & 15, y: (w >>> 2) & 15,
    };
  }
  const rotK = (t) => ((C.rot[t.ori] / 90) | 0) & 3;
  const ports = (t) => (PORTS[t.type] || []).map((p) => (p + rotK(t)) & 3);
  const VC = ['tl', 'tr', 'br', 'bl'];      // sens horaire
  const visCorner = (c, k) => (C.addonsRotate ? VC[(VC.indexOf(c) + k) & 3] : c);
  function rotPt(x, y, k) { for (let i = 0; i < k; i++) [x, y] = [100 - y, x]; return [x, y]; }

  const blankCfg = () => ({ a: [-1, -1, -1, -1], sd: [-1, -1, -1, -1], sw: -1, z: -1, det: [] }); // det: [module, A, B]
  const tc = (id) => S.cfg.tiles.get(id) || blankCfg();
  function tcw(id) { let c = S.cfg.tiles.get(id); if (!c) S.cfg.tiles.set(id, (c = blankCfg())); return c; }

  function idv(v) { return Number.isInteger(v) && v >= 0 && v <= C.idMax ? v : -1; }
  function parseCfg(m) {
    const tiles = new Map();
    for (const o of m.tiles || []) {
      if (!o || !Number.isInteger(o.id)) continue;
      const a = Array.isArray(o.a) ? o.a : [], sd = Array.isArray(o.sd) ? o.sd : [], z = idv(o.z);
      tiles.set(o.id, {
        a: [0, 1, 2, 3].map((i) => idv(a[i])),
        sd: [0, 1, 2, 3].map((i) => (Number.isInteger(sd[i]) && sd[i] >= 0 && sd[i] < 4 ? sd[i] : -1)),
        sw: idv(o.sw), z,
        // v1 : [A, B], module = zone de la case
        det: Array.isArray(o.det) ? o.det.filter(Array.isArray).map((d) => (d.length >= 3
          ? [idv(d[0]), idv(d[1]), idv(d[2])] : [z, idv(d[0]), idv(d[1])])) : [],
      });
    }
    const cuts = new Set();
    for (const c of m.cuts || []) if (Array.isArray(c) && c.length === 2) cuts.add(jkey(c[0], c[1]));
    return { tiles, cuts };
  }
  /* Sérialisation canonique (triée) : sert aussi à comparer deux configs. */
  function cfgWire(cfg) {
    const tiles = [];
    for (const id of [...cfg.tiles.keys()].sort((a, b) => a - b)) {
      const c = cfg.tiles.get(id), o = { id };
      if (c.a.some((v) => v >= 0)) o.a = c.a;
      if (c.sd.some((v) => v >= 0)) o.sd = c.sd;
      if (c.sw >= 0) o.sw = c.sw;
      if (c.z >= 0) o.z = c.z;
      if (c.det.length) o.det = c.det;
      if (Object.keys(o).length > 1) tiles.push(o);
    }
    const cuts = [...cfg.cuts].map((k) => k.split('-').map(Number)).sort((p, q) => p[0] - q[0] || p[1] - q[1]);
    return JSON.stringify({ t: 'cfg', v: 2, tiles, cuts });
  }

  function setTiles(words) {
    S.tiles = []; S.byId.clear(); S.byPos.clear();
    let dup = 0;
    for (const w of words) {
      const t = decode(w), k = pkey(t.x, t.y);
      const old = S.byPos.get(k);
      if (old) { S.tiles.splice(S.tiles.indexOf(old), 1); S.byId.delete(old.id); }
      if (S.byId.has(t.id)) dup++;
      S.tiles.push(t); S.byId.set(t.id, t); S.byPos.set(k, t);
    }
    if (dup) toast(dup + ' case(s) avec un ID en double', 'error', 4000);
    const b = { x0: 15, y0: 15, x1: 1, y1: 1 };
    for (const t of S.tiles) {
      b.x0 = Math.min(b.x0, t.x); b.y0 = Math.min(b.y0, t.y);
      b.x1 = Math.max(b.x1, t.x + 1); b.y1 = Math.max(b.y1, t.y + 1);
    }
    if (!S.tiles.length) Object.assign(b, { x0: 0, y0: 0 });
    S.bounds = b;
    if (S.sel != null && !S.byId.has(S.sel)) S.sel = null;
    if (S.selZone != null && !S.byId.has(S.selZone)) S.selZone = null;
    S.received = true;
    rebuildGraph();
    renderTiles();
    if (!V.user) fit();
    renderPanel();
    updateBanner();
  }

  /* Jonctions = paires de cases adjacentes reliées par la voie (seuls endroits où couper). */
  function rebuildGraph() {
    S.joints = [];
    for (const t of S.tiles) {
      const p = ports(t);
      for (const side of [1, 2]) {
        if (!p.includes(side)) continue;
        const n = S.byPos.get(pkey(t.x + SIDE_D[side][0], t.y + SIDE_D[side][1]));
        if (!n || !ports(n).includes((side + 2) & 3)) continue;
        S.joints.push({
          a: t.id, b: n.id, k: jkey(t.id, n.id), v: side === 1,
          x: side === 1 ? t.x * 100 + 100 : t.x * 100 + 50,
          y: side === 1 ? t.y * 100 + 50 : t.y * 100 + 100,
        });
      }
    }
    computeZones();
  }

  /* Zones = composantes connexes de la voie, sans traverser les coupures. */
  function computeZones() {
    const par = new Map();
    const find = (a) => { while (par.get(a) !== a) { par.set(a, par.get(par.get(a))); a = par.get(a); } return a; };
    const track = S.tiles.filter((t) => t.type).sort((p, q) => p.y - q.y || p.x - q.x);
    track.forEach((t) => par.set(t.id, t.id));
    for (const j of S.joints) {
      if (S.cfg.cuts.has(j.k)) continue;
      const ra = find(j.a), rb = find(j.b);
      if (ra !== rb) par.set(rb, ra);
    }
    const groups = new Map();
    for (const t of track) {
      const r = find(t.id);
      if (!groups.has(r)) groups.set(r, []);
      groups.get(r).push(t);
    }
    S.zones = []; S.zoneOf.clear();
    for (const tiles of groups.values()) {
      const idx = S.zones.length, counts = new Map();
      let cx = 0, cy = 0, unset = 0;
      for (const t of tiles) {
        S.zoneOf.set(t.id, idx);
        const z = tc(t.id).z;
        if (z < 0) unset++; else counts.set(z, (counts.get(z) || 0) + 1);
        cx += t.x; cy += t.y;
      }
      cx /= tiles.length; cy /= tiles.length;
      let pid = -1, best = 0;
      for (const [z, c] of counts) if (c > best) { pid = z; best = c; }
      let label = tiles[0], ld = Infinity;
      for (const t of tiles) { const d = (t.x - cx) ** 2 + (t.y - cy) ** 2; if (d < ld) { ld = d; label = t; } }
      S.zones.push({ idx, tiles, pid, mixed: counts.size > 1 || (pid >= 0 && unset > 0), color: ZONE_PAL[idx % ZONE_PAL.length], label });
    }
    const seen = new Map();
    for (const z of S.zones) if (z.pid >= 0) seen.set(z.pid, (seen.get(z.pid) || 0) + 1);
    for (const z of S.zones) z.dup = z.pid >= 0 && seen.get(z.pid) > 1;
  }
  const zoneOfTile = (id) => S.zones[S.zoneOf.get(id)];

  /* ================================================================ SYMBOLES SVG */
  async function loadSymbols() {
    const list = TYPES.map((t) => ['t-' + t, 'tiles/' + t + '.svg'])
      .concat(ADDONS.filter(Boolean).map((a) => ['a-' + a, 'addons/' + a + '.svg']));
    const defs = $('#defs');
    for (const [id, url] of list) {      // séquentiel : ménage le serveur du contrôleur
      try {
        const r = await fetch(url);
        if (!r.ok) throw new Error(r.status);
        const root = new DOMParser().parseFromString(await r.text(), 'image/svg+xml').documentElement;
        const sym = s('symbol', { id, viewBox: root.getAttribute('viewBox') || '0 0 100 100' });
        for (const c of [...root.childNodes]) sym.append(document.importNode(c, true));
        defs.append(sym);
      } catch (e) {
        console.warn('SVG introuvable :', url, e);
      }
    }
  }

  /* ================================================================ RENDU */
  const L = { tiles: $('#l-tiles'), over: $('#l-over'), cam: $('#cam'), bg: $('#gridbg'), lines: $('#gridlines') };
  const tileEls = new Map();

  function tileNode(t, thumb) {
    const k = rotK(t);
    const g = s('g', thumb ? null : { transform: `translate(${t.x * 100} ${t.y * 100})` });
    const r = s('g', k ? { transform: `rotate(${k * 90} 50 50)` } : null,
      s('use', { href: '#t-' + (TYPES[t.type] || 'blank'), width: 100, height: 100 }));
    g.append(r);
    CORNERS.forEach((c, i) => {
      const a = t.addons[i];
      if (!a) return;
      const [x, y] = CORNER_POS[c];
      (C.addonsRotate ? r : g).append(s('use', { href: '#a-' + ADDONS[a], x, y, width: 40, height: 40, 'data-c': i }));
    });
    styleNode(g, t);
    return g;
  }

  function styleNode(g, t) {
    const st = g.style;
    const z = S.mode === 'zones' && t.type ? zoneOfTile(t.id) : null;
    if (S.mode === 'zones') {
      if (z) st.setProperty('--trk', z.color); else st.removeProperty('--trk');
      st.setProperty('--l1', 'rgba(255,255,255,.45)');
      st.setProperty('--l2', 'rgba(255,255,255,.45)');
    } else {
      const v = S.lights.get(t.id) || 0;
      st.removeProperty('--trk');
      st.setProperty('--l1', LIGHT[v & 3]);
      st.setProperty('--l2', LIGHT[(v >> 2) & 3]);
    }
    const v = S.mode !== 'zones' ? S.lights.get(t.id) || 0 : 0;
    const sd = tc(t.id).sd;
    for (const u of g.querySelectorAll('use[data-c]')) {
      // signal dessiné vert -> rouge vers le sens protégé (symbole de base : vers l'Ouest)
      if (u.getAttribute('href') === '#a-signal') {
        const d = sd[u.dataset.c], cx = +u.getAttribute('x') + 20, cy = +u.getAttribute('y') + 20;
        const a = d >= 0 ? (((d + 1) % 4) * 90 - (C.addonsRotate ? rotK(t) * 90 : 0) + 360) % 360 : 0;
        if (a) u.setAttribute('transform', `rotate(${a} ${cx} ${cy})`); else u.removeAttribute('transform');
      }
      const asp = (v >> (4 + 2 * u.dataset.c)) & 3;
      u.style.setProperty('--sr', asp & 1 ? SIG.r1 : SIG.r0);
      u.style.setProperty('--sg', asp & 2 ? SIG.g1 : SIG.g0);
    }
  }
  function styleTile(t) { const g = tileEls.get(t.id); if (g) styleNode(g, t); }
  const restyleAll = () => S.tiles.forEach(styleTile);

  function renderTiles() {
    tileEls.clear();
    L.tiles.replaceChildren(...S.tiles.map((t) => { const g = tileNode(t); tileEls.set(t.id, g); return g; }));
    const b = S.bounds;
    for (const [k, v] of Object.entries({ x: b.x0 * 100, y: b.y0 * 100, width: (b.x1 - b.x0) * 100, height: (b.y1 - b.y0) * 100 }))
      for (const r of [L.bg, L.lines]) r.setAttribute(k, v);
    renderOver();
  }

  function bar(j, w, len, cls) {
    return s('rect', {
      class: cls, rx: cls === 'cut' ? 3 : 0,
      x: j.v ? j.x - w / 2 : j.x - len / 2, y: j.v ? j.y - len / 2 : j.y - w / 2,
      width: j.v ? w : len, height: j.v ? len : w,
    });
  }

  function renderOver() {
    const o = [], zm = S.mode === 'zones';
    if (S.mode === 'use') {               // mode Utiliser : uniquement les cases (+ boutons enfoncés)
      for (const b of pressed.values()) o.push(s('circle', { class: 'btn-press', cx: b.cx, cy: b.cy, r: 17 }));
      L.over.replaceChildren(...o);
      return;
    }
    if (zm && S.selZone != null) {
      const z = zoneOfTile(S.selZone);
      if (z) for (const t of z.tiles) o.push(s('rect', { class: 'sel-zone', x: t.x * 100 + 2, y: t.y * 100 + 2, width: 96, height: 96, rx: 4 }));
    }
    for (const j of S.joints) {
      const cut = S.cfg.cuts.has(j.k);
      if (zm) o.push(cut ? bar(j, 9, 36, 'cut') : s('circle', { class: 'jn', cx: j.x, cy: j.y, r: 8 }));
      else if (cut) o.push(bar(j, 5, 16, 'gap'));
    }
    for (const t of S.tiles) {
      const n = tc(t.id).det.length;
      if (!n) continue;
      const [x, y] = rotPt(50, 84, rotK(t));
      o.push(s('g', { class: 'det-badge', transform: `translate(${t.x * 100 + x} ${t.y * 100 + y})` },
        s('rect', { x: -12, y: -8, width: 24, height: 16, rx: 8 }),
        s('text', null, n > 1 ? 'D' + n : 'D')));
    }
    if (zm) {
      for (const z of S.zones) {
        const t = z.label, txt = z.pid >= 0 ? String(z.pid) : '?';
        const w = 22 + txt.length * 12;
        o.push(s('g', { class: 'zl', transform: `translate(${t.x * 100 + 50} ${t.y * 100 + 50})` },
          s('rect', { x: -w / 2, y: -16, width: w, height: 32, rx: 16, fill: z.color }),
          s('text', null, txt)));
      }
    } else if (S.sel != null && S.byId.has(S.sel)) {
      const t = S.byId.get(S.sel);
      o.push(s('rect', { class: 'sel-ring', x: t.x * 100 + 3, y: t.y * 100 + 3, width: 94, height: 94, rx: 5 }));
    }
    L.over.replaceChildren(...o);
  }

  /* ================================================================ VUE (déplacer / zoomer) */
  const ws = $('#ws');
  const V = { s: C.cell / 100, tx: 0, ty: 0, user: false, saved: null };
  const minS = C.minZoom * C.cell / 100, maxS = C.maxZoom * C.cell / 100;
  let raf = 0;
  function applyView() {
    if (raf) return;
    raf = requestAnimationFrame(() => {
      raf = 0;
      L.cam.setAttribute('transform', `matrix(${V.s} 0 0 ${V.s} ${V.tx} ${V.ty})`);
      $('#zoom-label').textContent = Math.round(V.s * 10000 / C.cell) + ' %';
    });
  }
  function zoomAt(f, px, py) {
    const ns = clamp(V.s * f, minS, maxS);
    f = ns / V.s;
    V.tx = px - (px - V.tx) * f; V.ty = py - (py - V.ty) * f; V.s = ns; V.user = true; V.saved = null;
    applyView();
  }
  function fit() {
    const r = ws.getBoundingClientRect(), b = S.bounds;
    if (!r.width || !r.height) return;
    const w = (b.x1 - b.x0) * 100, hh = (b.y1 - b.y0) * 100, pad = 16, bottom = 60;
    V.s = clamp(Math.min((r.width - 2 * pad) / w, (r.height - pad - bottom) / hh), minS, maxS);
    V.tx = (r.width - w * V.s) / 2 - b.x0 * 100 * V.s;
    V.ty = pad + (r.height - pad - bottom - hh * V.s) / 2 - b.y0 * 100 * V.s;
    V.user = false; V.saved = null;
    applyView();
  }
  /* Mobile : amène la case sélectionnée dans la partie visible à droite du panneau. */
  function revealTile(t) {
    const sb = $('#sidebar').getBoundingClientRect(), r = ws.getBoundingClientRect();
    const covered = isMobile() && $('#app').classList.contains('panel-open') ? sb.width : 0;
    const cx = (t.x * 100 + 50) * V.s + V.tx, cs = 100 * V.s;
    if (cx - cs / 2 >= covered && cx + cs / 2 <= r.width) return;
    if (!V.saved) V.saved = { tx: V.tx, ty: V.ty, s: V.s, user: V.user };
    V.tx += covered + (r.width - covered) / 2 - cx;
    V.user = true;
    applyView();
  }

  const ptrs = new Map();
  let G = null; // geste en cours
  const local = (e) => { const r = ws.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  function startPan(p) { G = { type: 'pan', x0: p.x, y0: p.y, tx: V.tx, ty: V.ty }; }
  function startPinch() {
    V.saved = null;
    const [a, b] = [...ptrs.values()];
    G = { type: 'pinch', d: Math.hypot(a.x - b.x, a.y - b.y) || 1, mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2, s: V.s, tx: V.tx, ty: V.ty };
  }
  ws.addEventListener('pointerdown', (e) => {
    if (e.target.closest('.view-controls, .banner')) return;
    if (e.pointerType === 'mouse' && e.button !== 0 && e.button !== 1) return;
    ws.setPointerCapture(e.pointerId);
    const p = local(e);
    if (S.mode === 'use') {               // un doigt posé sur un bouton = bouton enfoncé (pas de déplacement)
      const b = buttonAt(p);
      if (b) { pressButton(e.pointerId, b); return; }
    }
    ptrs.set(e.pointerId, p);
    if (ptrs.size === 1) G = { type: e.button === 1 ? 'pan-wait' : 'tap', x0: p.x, y0: p.y, tx: V.tx, ty: V.ty };
    else if (ptrs.size === 2) startPinch();
  });
  ws.addEventListener('pointermove', (e) => {
    if (!ptrs.has(e.pointerId) || !G) return;
    const p = local(e);
    ptrs.set(e.pointerId, p);
    if ((G.type === 'tap' || G.type === 'pan-wait') && Math.hypot(p.x - G.x0, p.y - G.y0) > 8) { G.type = 'pan'; V.saved = null; }
    if (G.type === 'pan') {
      V.tx = G.tx + p.x - G.x0; V.ty = G.ty + p.y - G.y0; V.user = true;
      ws.classList.add('panning');
      applyView();
    } else if (G.type === 'pinch' && ptrs.size >= 2) {
      const [a, b] = [...ptrs.values()];
      const ns = clamp(G.s * Math.hypot(a.x - b.x, a.y - b.y) / G.d, minS, maxS);
      const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
      V.tx = mx - (G.mx - G.tx) * (ns / G.s); V.ty = my - (G.my - G.ty) * (ns / G.s); V.s = ns; V.user = true;
      applyView();
    }
  });
  function endPtr(e) {
    if (pressed.has(e.pointerId)) { releaseButton(e.pointerId); return; }
    if (!ptrs.has(e.pointerId)) return;
    ptrs.delete(e.pointerId);
    if (G && G.type === 'tap' && !ptrs.size && e.type === 'pointerup') onTap(local(e));
    if (ptrs.size === 1 && G && G.type === 'pinch') startPan([...ptrs.values()][0]);
    if (!ptrs.size) { G = null; ws.classList.remove('panning'); }
  }
  ws.addEventListener('pointerup', endPtr);
  ws.addEventListener('pointercancel', endPtr);
  ws.addEventListener('wheel', (e) => {
    e.preventDefault();
    const p = local(e), d = e.deltaMode === 1 ? e.deltaY * 30 : e.deltaY;
    zoomAt(Math.exp(-d * (e.ctrlKey ? 0.01 : 0.0025)), p.x, p.y);
  }, { passive: false });
  ws.addEventListener('contextmenu', (e) => e.preventDefault());
  new ResizeObserver(() => (V.user ? applyView() : fit())).observe(ws);

  function onTap(p) {
    if (S.mode === 'use') return;         // mode Utiliser : seuls les boutons réagissent
    const wx = (p.x - V.tx) / V.s, wy = (p.y - V.ty) / V.s;
    const t = S.byPos.get(pkey(Math.floor(wx / 100), Math.floor(wy / 100)));
    const inside = wx >= 0 && wy >= 0 && wx < 1600 && wy < 1600;
    if (S.mode === 'zones') {
      const r = clamp(22 / V.s, 26, 45);
      let best = null, bd = r * r;
      for (const j of S.joints) { const d = (j.x - wx) ** 2 + (j.y - wy) ** 2; if (d < bd) { bd = d; best = j; } }
      if (best) return toggleCut(best);
      selectZone(t && inside && t.type ? t.id : null);
    } else {
      select(t && inside ? t.id : null);
    }
  }

  /* ================================================================ BOUTONS (mode Utiliser) */
  const pressed = new Map();              // pointerId -> bouton enfoncé
  /* Bouton (add-on vert ou noir) sous le point : tout le quart de case du coin est cliquable. */
  function buttonAt(p) {
    const wx = (p.x - V.tx) / V.s, wy = (p.y - V.ty) / V.s;
    const t = S.byPos.get(pkey(Math.floor(wx / 100), Math.floor(wy / 100)));
    if (!t || wx < 0 || wy < 0) return null;
    const k = C.addonsRotate ? rotK(t) : 0;
    const [ux, uy] = rotPt(wx - t.x * 100, wy - t.y * 100, (4 - k) & 3); // repère de la case
    const c = (uy < 50 ? 't' : 'b') + (ux < 50 ? 'l' : 'r');
    const i = CORNERS.indexOf(c), a = t.addons[i];
    if (a !== 2 && a !== 3) return null;
    const [cx, cy] = rotPt(CORNER_POS[c][0] + 20, CORNER_POS[c][1] + 20, k);
    return { t, i, cx: t.x * 100 + cx, cy: t.y * 100 + cy };
  }
  function sendButton(b, down) {
    return send({ t: 'btn', tile: b.t.id, c: b.i, id: tc(b.t.id).a[b.i], p: down ? 1 : 0 });
  }
  function pressButton(pid, b) {
    if (!S.online) { toast('Hors ligne : contrôleur injoignable', 'error'); return; }
    pressed.set(pid, b);
    sendButton(b, true);
    if (navigator.vibrate) navigator.vibrate(15);
    renderOver();
  }
  function releaseButton(pid) {
    const b = pressed.get(pid);
    pressed.delete(pid);
    sendButton(b, false);
    renderOver();
  }

  /* ================================================================ ACTIONS */
  function select(id) {
    S.sel = id;
    renderOver();
    renderPanel();
    if (id != null && isMobile()) { setPanel(true); revealTile(S.byId.get(id)); }
  }
  function selectZone(id) {
    S.selZone = id;
    renderOver();
    renderPanel();
    if (id != null && isMobile()) setPanel(true);
  }
  function setMode(m) {
    if (S.mode === m) return;
    S.mode = m;
    try { localStorage.setItem('tco.mode', m); } catch (_) { /* navigation privée */ }
    document.querySelectorAll('#modes button').forEach((b) => b.classList.toggle('active', b.dataset.mode === m));
    $('#app').classList.toggle('mode-use', m === 'use');
    if (m === 'use') setPanel(false);
    for (const pid of [...pressed.keys()]) releaseButton(pid);
    restyleAll();
    renderOver();
    renderPanel();
    if (m === 'zones' && isMobile()) {
      setPanel(false);
      toast('Touchez une jonction ○ pour couper / raccorder');
    }
  }
  function setPanel(open) {
    $('#app').classList.toggle('panel-open', open);
    if (!open && V.saved) { Object.assign(V, V.saved); V.saved = null; applyView(); } // annule revealTile
  }

  function guardOnline() {
    if (S.online) return true;
    toast('Hors ligne : modification impossible', 'error');
    return false;
  }
  function toggleCut(j) {
    if (!guardOnline()) return;
    if (S.cfg.cuts.has(j.k)) S.cfg.cuts.delete(j.k); else S.cfg.cuts.add(j.k);
    if (navigator.vibrate) navigator.vibrate(12);
    configChanged();
  }
  function setZoneId(z, v) {
    for (const t of z.tiles) tcw(t.id).z = v;
    configChanged();
  }
  /* Après toute modification locale de la config. */
  function configChanged() {
    computeZones();
    restyleAll();
    renderOver();
    renderPanel();
    queueSend();
  }

  /* ================================================================ PANNEAU DE GAUCHE */
  const sb = $('#sidebar');
  let lightsBox = null;

  function renderPanel() {
    const f = document.activeElement;
    const fk = f && sb.contains(f) ? f.dataset.k : null;
    const caret = fk ? f.selectionStart : null;
    lightsBox = null;
    const t = S.sel != null ? S.byId.get(S.sel) : null;
    sb.replaceChildren(...[].concat(S.mode === 'zones' ? zonePanel() : t ? tilePanel(t) : idlePanel()));
    if (fk) {
      const n = sb.querySelector(`[data-k="${fk}"]`);
      if (n) { n.focus({ preventScroll: true }); try { n.setSelectionRange(caret, caret); } catch (_) { /* ignore */ } }
    }
  }

  function head(thumb, title, sub) {
    return h('div', { class: 'panel-head' }, thumb,
      h('div', { class: 'panel-title' }, h('h2', null, title), sub ? h('p', null, sub) : null),
      h('button', { class: 'icon-btn', 'aria-label': 'Fermer', onclick: closePanel }, icon('x')));
  }
  function closePanel() {
    if (isMobile()) setPanel(false);
    if (S.mode === 'zones') selectZone(null); else select(null);
  }
  function section(title, ...kids) { return h('div', { class: 'section' }, h('h3', null, title), ...kids); }
  function thumbOf(t) {
    return h('div', { class: 'thumb' }, s('svg', { viewBox: '0 0 100 100' }, tileNode(t, true)));
  }
  function miniSym(id, vb) {
    return s('svg', { class: 'mini', viewBox: vb }, s('use', { href: '#' + id, width: vb === '0 0 40 40' ? 40 : 100, height: vb === '0 0 40 40' ? 40 : 100 }));
  }

  function parseId(str) {
    str = str.trim();
    if (str === '') return -1;
    if (!/^\d+$/.test(str)) return NaN;
    const n = +str;
    return n <= C.idMax ? n : NaN;
  }
  function idInput(key, value, onSet, label) {
    const inp = h('input', {
      class: 'input', type: 'text', inputmode: 'numeric', pattern: '[0-9]*', autocomplete: 'off',
      maxlength: String(C.idMax).length, placeholder: '—', value: value >= 0 ? value : '',
      'data-k': key, 'aria-label': label, disabled: !S.online,
    });
    inp.addEventListener('input', () => {
      const v = parseId(inp.value);
      inp.classList.toggle('invalid', Number.isNaN(v));
      if (!Number.isNaN(v)) onSet(v);
    });
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') inp.blur(); });
    return inp;
  }

  function idlePanel() {
    return [
      head(h('div', { class: 'brand-mark' }, icon('grid')), 'TCO', `${S.tiles.length} cases · ${S.zones.length} zones`),
      h('div', { class: 'panel-empty' }, icon('hand'),
        h('p', null, S.received ? 'Touchez une case pour afficher ses réglages.' : 'En attente des cases du contrôleur…')),
      section('Légende', h('div', { class: 'lights' },
        LIGHT.map((c, i) => h('span', { class: 'light-chip' }, h('span', { class: 'lamp', style: 'background:' + c }),
          i === YELLOW ? 'Jaune : direction de l’aiguillage' : LIGHT_NAMES[i])))),
    ];
  }

  function lightChips(t) {
    const v = S.lights.get(t.id) || 0;
    const names = isSwitch(t) ? ['Voie directe', 'Voie déviée'] : ['Voie'];
    const chips = names.map((n, i) => {
      const l = (v >> (2 * i)) & 3;
      return h('span', { class: 'light-chip' }, h('span', { class: 'lamp', style: 'background:' + LIGHT[l] }), n + ' : ' + LIGHT_NAMES[l]);
    });
    if (isSwitch(t)) chips.unshift(h('p', { class: 'dir' }, 'Direction : ', h('b', null, switchDir(v))));
    return chips;
  }
  /* La direction de l'aiguillage n'est pas transmise : elle se lit sur le feu jaune. */
  function switchDir(v) {
    const d = (v & 3) === YELLOW, b = ((v >> 2) & 3) === YELLOW;
    return d && !b ? 'voie directe' : b && !d ? 'voie déviée' : 'inconnue';
  }
  function refreshLights() {
    const t = S.byId.get(S.sel);
    if (lightsBox && t) lightsBox.replaceChildren(...lightChips(t));
    const th = sb.querySelector('.thumb g');
    if (th && t) styleNode(th, t);
  }

  function tilePanel(t) {
    const c = tc(t.id), k = rotK(t), out = [];
    out.push(head(thumbOf(t), 'Case ' + t.id, `${TYPE_NAMES[t.type] || 'Type ' + t.type} · ${ORI_NAMES[t.ori]} · x ${t.x}, y ${t.y}`));

    if (t.type) {
      lightsBox = h('div', { class: 'lights' }, lightChips(t));
      out.push(section('État', lightsBox));
    }

    const rows = [];
    CORNERS.forEach((cn, i) => {
      const a = t.addons[i];
      if (!a) return;
      rows.push(h('div', { class: 'row' }, miniSym('a-' + ADDONS[a], '0 0 40 40'),
        h('div', { class: 'row-label' }, ADDON_NAMES[a], h('small', null, 'Coin ' + CORNER_NAMES[visCorner(cn, k)])),
        idInput('a' + i, c.a[i], (v) => { tcw(t.id).a[i] = v; queueSend(); }, 'ID ' + ADDON_NAMES[a])));
      if (a === 1) {
        const sel = h('select', { class: 'input select', 'data-k': 'sd' + i, disabled: !S.online, 'aria-label': 'Sens protégé' },
          h('option', { value: -1 }, '—'),
          ports(t).sort((p, q) => p - q).map((p) => h('option', { value: p, selected: c.sd[i] === p }, SIDE_NAMES[p])));
        sel.addEventListener('change', () => { tcw(t.id).sd[i] = +sel.value; configChanged(); });
        rows.push(h('div', { class: 'row sub' }, h('div', { class: 'row-label' }, 'Sens protégé',
          h('small', null, 'Le signal est dessiné vert → rouge dans ce sens')), sel));
      }
    });
    out.push(section('Accessoires', rows.length ? rows : h('p', { class: 'empty' }, 'Aucun accessoire sur cette case.')));

    if (isSwitch(t)) {
      out.push(section('Aiguillage', h('div', { class: 'row' }, miniSym('t-' + TYPES[t.type], '0 0 100 100'),
        h('div', { class: 'row-label' }, 'ID de l’aiguillage'),
        idInput('sw', c.sw, (v) => { tcw(t.id).sw = v; queueSend(); }, 'ID de l’aiguillage'))));
    }

    if (t.type) {
      const z = zoneOfTile(t.id);
      out.push(section('Zone d’alimentation',
        h('div', { class: 'row' }, h('span', { class: 'swatch', style: 'background:' + z.color }),
          h('div', { class: 'row-label' }, z.pid >= 0 ? 'Module ' + z.pid : 'Sans module',
            h('small', null, z.tiles.length + ' case(s) reliée(s)'))),
        h('button', { class: 'btn wide', onclick: () => { S.selZone = t.id; setMode('zones'); selectZone(t.id); } },
          icon('layers'), 'Éditer les zones')));
    }

    const dets = c.det.map((d, i) => h('div', { class: 'det' },
      h('div', { class: 'det-head' }, h('span', { class: 'det-name' }, 'Détecteur ' + (i + 1)),
        h('button', {
          class: 'icon-btn danger', 'aria-label': 'Supprimer', disabled: !S.online,
          onclick: () => { tcw(t.id).det.splice(i, 1); configChanged(); },
        }, icon('trash'))),
      h('div', { class: 'det-ids' },
        h('label', null, 'Module', idInput('d' + i + 'm', d[0], (v) => { tcw(t.id).det[i][0] = v; queueSend(); }, 'Module')),
        h('label', null, 'A', idInput('d' + i + 'a', d[1], (v) => { tcw(t.id).det[i][1] = v; queueSend(); }, 'Capteur A')),
        h('label', null, 'B', idInput('d' + i + 'b', d[2], (v) => { tcw(t.id).det[i][2] = v; queueSend(); }, 'Capteur B')))));
    out.push(section('Détecteurs',
      dets.length ? dets : h('p', { class: 'empty' }, 'Aucun détecteur. Chaque détecteur = 2 capteurs (A puis B) lus par un module.'),
      c.det.length < C.maxDetectors ? h('button', {
        class: 'btn wide', disabled: !S.online,
        onclick: () => {
          if (!guardOnline()) return;
          const n = tcw(t.id).det.push([tc(t.id).z, -1, -1]); // module : celui de la zone par défaut
          configChanged();
          const inp = sb.querySelector(`[data-k="d${n - 1}a"]`);
          if (inp) inp.focus();
        },
      }, icon('plus'), 'Ajouter un détecteur') : null));
    return out;
  }

  function zonePanel() {
    const out = [head(h('div', { class: 'brand-mark' }, icon('layers')), 'Éditeur de zones',
      `${S.zones.length} zone(s) · ${S.joints.filter((j) => S.cfg.cuts.has(j.k)).length} coupure(s)`)];
    out.push(h('div', { class: 'section' }, h('div', { class: 'hint-box' },
      'Touchez une jonction ', h('b', null, '○'), ' pour couper ou raccorder la voie. ',
      'Touchez une zone pour lui donner l’ID de son module d’alimentation.')));

    const z = S.selZone != null ? zoneOfTile(S.selZone) : null;
    if (z) {
      const warn = [];
      if (z.dup) warn.push(h('p', { class: 'warn-box' }, 'Cet ID est aussi utilisé par une autre zone.'));
      if (z.mixed) warn.push(h('p', { class: 'warn-box' }, 'Les cases de cette zone ont des IDs différents. ',
        z.pid >= 0 ? h('button', { class: 'btn wide', disabled: !S.online, onclick: () => guardOnline() && setZoneId(z, z.pid) }, 'Appliquer ' + z.pid + ' à toute la zone') : null));
      out.push(section('Zone sélectionnée',
        h('div', { class: 'row' }, h('span', { class: 'swatch big', style: 'background:' + z.color }),
          h('div', { class: 'row-label' }, 'Zone ' + (z.idx + 1), h('small', null, z.tiles.length + ' case(s)')),
          idInput('zid', z.pid, (v) => setZoneId(zoneOfTile(S.selZone), v), 'ID du module')),
        h('p', { class: 'muted' }, 'ID du module d’alimentation'), warn));
    }

    out.push(section('Toutes les zones', S.zones.length ? h('ul', { class: 'zone-list' }, S.zones.map((zz) =>
      h('li', {
        class: 'zone-row' + (z === zz ? ' selected' : ''),
        onclick: () => { selectZone(zz.label.id); revealTile(zz.label); },
      },
      h('span', { class: 'swatch', style: 'background:' + zz.color }),
      h('span', { class: 'row-label' }, zz.pid >= 0 ? 'Module ' + zz.pid : 'Sans module'),
      zz.dup || zz.mixed || zz.pid < 0 ? h('span', { class: 'bad', title: 'À vérifier' }, '!') : null,
      h('span', { class: 'meta' }, zz.tiles.length + ' case(s)')))) : h('p', { class: 'empty' }, 'Aucune voie.')));
    return out;
  }

  /* ================================================================ RÉSEAU (WebSocket) */
  let sock = null, lastRx = 0, retry = 0, reT = 0, sendT = 0, ackT = 0, lastSent = null, sendPending = false;

  function setStatus(state, text) {
    const el = $('#status');
    el.dataset.state = state;
    el.querySelector('.status-text').textContent = text;
    el.title = text;
  }
  function updateBanner() {
    const b = $('#banner');
    let msg = null, info = false;
    if (!S.online) msg = 'Contrôleur injoignable — reconnexion…';
    else if (S.received && !S.tiles.length) { msg = 'Aucune case détectée par le contrôleur'; info = true; }
    b.hidden = !msg;
    b.textContent = msg || '';
    b.classList.toggle('info', info);
  }
  function send(o) {
    if (sock && sock.readyState === 1) { sock.send(typeof o === 'string' ? o : JSON.stringify(o)); return true; }
    return false;
  }

  /* Dans l'émulateur (iframe), la page parente fournit la connexion. */
  function emulatorSocket() {
    try { return window.parent !== window && window.parent.TcoEmulatorSocket; } catch (_) { return null; }
  }

  function connect() {
    clearTimeout(reT);
    setStatus('busy', 'Connexion…');
    let so;
    try { so = new (emulatorSocket() || WebSocket)(C.ws); } catch (_) { scheduleReconnect(); return; }
    sock = so;
    so.onopen = () => {
      retry = 0; lastRx = Date.now(); S.online = true;
      setStatus('ok', 'Connecté');
      send({ t: 'get' });
      updateBanner();
      renderPanel();
    };
    so.onmessage = (e) => {
      lastRx = Date.now();
      if (typeof e.data !== 'string') return;
      let m;
      try { m = JSON.parse(e.data); } catch (_) { return; }
      const fn = handlers[m && m.t];
      if (fn) fn(m);
    };
    so.onclose = () => dropped(so);
    so.onerror = () => { /* onclose suit */ };
  }
  function dropped(so) {
    if (so !== sock) return;
    so.onclose = so.onmessage = so.onopen = null;
    try { so.close(); } catch (_) { /* ignore */ }
    sock = null;
    pressed.clear();
    const was = S.online;
    S.online = false;
    clearTimeout(sendT); clearTimeout(ackT); sendPending = false;
    setStatus('error', 'Hors ligne');
    updateBanner();
    if (was) renderPanel();
    scheduleReconnect();
  }
  function scheduleReconnect() {
    clearTimeout(reT);
    reT = setTimeout(connect, Math.min(5000, 400 * 2 ** retry++));
  }
  setInterval(() => {
    if (!sock || sock.readyState !== 1) return;
    if (Date.now() - lastRx > C.deadMs) dropped(sock); else send({ t: 'ping' });
  }, C.pingMs);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { for (const pid of [...pressed.keys()]) releaseButton(pid); return; }
    if (!sock) connect();
    else if (sock.readyState === 1 && Date.now() - lastRx > C.pingMs * 1.5) send({ t: 'ping' });
  });

  function queueSend() {
    setStatus('busy', 'Envoi…');
    clearTimeout(sendT);
    sendPending = true;
    sendT = setTimeout(() => {
      sendPending = false;
      const txt = cfgWire(S.cfg);
      if (!send(txt)) return;
      lastSent = txt;
      clearTimeout(ackT);
      ackT = setTimeout(() => { setStatus('error', 'Non confirmé'); toast('Le contrôleur n’a pas confirmé la configuration', 'error'); }, 3000);
    }, C.sendDelay);
  }

  const handlers = {
    tiles(m) { setTiles(Array.isArray(m.d) ? m.d : []); },
    lights(m) {
      if (m.all) S.lights.clear();
      let selHit = !!m.all;
      for (const e of m.d || []) {
        if (!Array.isArray(e)) continue;
        S.lights.set(e[0], e[1] >>> 0);
        const t = S.byId.get(e[0]);
        if (t && S.mode !== 'zones') styleTile(t);
        if (e[0] === S.sel) selHit = true;
      }
      if (m.all && S.mode !== 'zones') restyleAll();
      if (selHit) refreshLights();
    },
    cfg(m) {
      const inc = parseCfg(m), txt = cfgWire(inc);
      if (txt === cfgWire(S.cfg)) {            // confirmation (ou rien de nouveau)
        clearTimeout(ackT);
        if (!sendPending) setStatus('ok', 'Connecté');
        return;
      }
      if (txt === lastSent) return;            // écho d'un envoi plus ancien : la version locale suit
      // Changement venant d'ailleurs (autre téléphone, contrôleur) : il remplace la version locale.
      clearTimeout(sendT); clearTimeout(ackT); sendPending = false;
      setStatus('ok', 'Connecté');
      S.cfg = inc;
      computeZones();
      restyleAll();
      renderOver();
      renderPanel();
    },
    msg(m) { toast(String(m.m || ''), m.err ? 'error' : 'info', 3500); },
    pong() { /* lastRx déjà mis à jour */ },
  };

  /* ================================================================ DÉMARRAGE */
  function initChrome() {
    $('#brand-mark').append(icon('grid'));
    const tb = $('#btn-theme');
    const isDark = () => (document.documentElement.dataset.theme || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')) === 'dark';
    const drawTheme = () => { tb.replaceChildren(icon(isDark() ? 'sun' : 'moon')); tb.title = isDark() ? 'Thème clair' : 'Thème sombre'; };
    tb.addEventListener('click', () => {
      const t = isDark() ? 'light' : 'dark';
      document.documentElement.dataset.theme = t;
      try { localStorage.setItem('tco.theme', t); } catch (_) { /* navigation privée */ }
      drawTheme();
    });
    matchMedia('(prefers-color-scheme: dark)').addEventListener('change', drawTheme);
    drawTheme();
    $('#btn-panel').append(icon('menu'));
    $('#btn-panel').addEventListener('click', () => setPanel(!$('#app').classList.contains('panel-open')));
    const [use, run, zones] = document.querySelectorAll('#modes button');
    use.append(icon('hand'), h('span', null, 'Utiliser'));
    run.append(icon('gear'), h('span', null, 'Réglages'));
    zones.append(icon('layers'), h('span', null, 'Zones'));
    $('#modes').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) setMode(b.dataset.mode); });
    const vc = $('#vc'), zb = vc.querySelectorAll('.icon-btn');
    zb[0].append(icon('zoom-out')); zb[1].append(icon('zoom-in')); zb[2].append(icon('fit'));
    vc.addEventListener('click', (e) => {
      const b = e.target.closest('[data-z]');
      if (!b) return;
      const r = ws.getBoundingClientRect();
      if (b.dataset.z === 'fit') fit();
      else zoomAt(b.dataset.z === 'in' ? 1.25 : 0.8, r.width / 2, r.height / 2);
    });
    document.addEventListener('keydown', (e) => {
      if (e.target.closest && e.target.closest('input')) return;
      const r = ws.getBoundingClientRect();
      if (e.key === 'Escape') closePanel();
      else if (e.key === '+' || e.key === '=') zoomAt(1.25, r.width / 2, r.height / 2);
      else if (e.key === '-') zoomAt(0.8, r.width / 2, r.height / 2);
      else if (e.key === '0') fit();
      else if (e.key === '1') setMode('use');
      else if (e.key === '2') setMode('run');
      else if (e.key === '3') setMode('zones');
    });
  }

  initChrome();
  let startMode = 'use';
  try { startMode = localStorage.getItem('tco.mode') || 'use'; } catch (_) { /* ignore */ }
  setMode(['use', 'run', 'zones'].includes(startMode) ? startMode : 'use');
  renderPanel();
  updateBanner();
  loadSymbols().then(connect);
})();
