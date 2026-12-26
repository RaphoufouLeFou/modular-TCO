/* TCO Émulateur
 * - TcoLib compilée en WebAssembly (tco.wasm, voir build.sh) = le vrai code du contrôleur
 * - matériel simulé : panneau, aiguillages, modules d'alimentation, capteurs, trains
 * - le site du contrôleur (mêmes fichiers que l'ESP32) dans des « téléphones »
 */
(() => {
  'use strict';

  /* ================================================================ CONSTANTES */
  const SITE = '../../Controleur/main/data_folder/';
  const STORE = 'tco.emu.v1';
  const SWITCH_TRAVEL = 900;   // ms simulées
  const DEVICE_DELAY = 30;     // réponse d'un appareil (ms simulées)
  const NET_DELAY = 8;         // réseau Wi-Fi (ms réelles)
  const TRAIN_SPEED = 2;       // cases/s à pleine puissance
  const TRAIN_LENGTH = 1.6;    // cases
  const LEVEL_MAX = 32767;
  const STEP = 20;             // pas de simulation (ms)

  // packets.hpp
  const DEVICE = { SWITCH: 1, POWER: 2 };
  const INFO = { PLUS: 0, MINUS: 1, MOVING: 2, ERROR: 5 };
  const ORDER_NAMES = ['MOVE_PLUS', 'MOVE_MINUS'];
  // tco.hpp
  const POS = { Straight: 0, Diverging: 1, Moving: 2, Error: 3, Unknown: 4 };
  const POS_NAMES = ['direct', 'dévié', 'en mouvement', 'erreur', 'inconnu'];
  const NONE = 4;              // Side::None
  const LOG_LEVELS = ['debug', 'info', 'warning', 'error'];
  const WARN_NAMES = ['ID en double', 'zone : modules mélangés', 'zone sans module', 'module partagé',
    'coupure obsolète', 'bouton noir hors aiguillage', 'bouton vert sans signal', 'signal sans sens',
    'sens du signal hors voie', 'aiguillage sans port'];

  const TYPES = ['blank', 'line', 'angle', 'switch', 'switch-mirror'];
  const TYPE_NAMES = ['Vide', 'Droite', 'Angle', 'Aiguillage', 'Aiguillage miroir'];
  const ADDONS = [null, 'signal', 'btn-green', 'btn-black'];
  const ADDON_NAMES = ['—', 'Signal', 'Bouton vert', 'Bouton noir'];
  const CORNERS = ['tr', 'tl', 'br', 'bl'];
  const CORNER_NAMES = ['Haut droit', 'Haut gauche', 'Bas droit', 'Bas gauche'];
  const CORNER_POS = { tl: [0, 0], tr: [60, 0], bl: [0, 60], br: [60, 60] };
  const ORI_NAMES = ['Nord', 'Sud', 'Est', 'Ouest'];
  const ORI_TURNS = [0, 2, 1, 3];   // Orientation -> quarts de tour horaires
  const TURNS_ORI = [0, 2, 1, 3];   // quarts de tour -> Orientation
  const SIDE_MID = [[50, 0], [100, 50], [50, 100], [0, 50]];
  const SIDE_D = [[0, -1], [1, 0], [0, 1], [-1, 0]];
  const LIGHT = ['#5d636b', '#ff3b30', '#ffffff', '#ffc400'];
  const SIG = { r0: '#5b2320', r1: '#ff3b30', g0: '#1f4a2a', g1: '#2fd35a' };
  const COLORS = ['#e6194b', '#4363d8', '#f58231', '#911eb4', '#3cb44b', '#f032e6'];

  /* ================================================================ OUTILS */
  const $ = (q) => document.querySelector(q);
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
  const enc = new TextEncoder(), dec = new TextDecoder();
  const opposite = (d) => (d + 2) & 3;
  const rotate = (d, k) => (d + k) & 3;
  const pkey = (x, y) => x + ',' + y;
  function rotPt(x, y, k) { for (let i = 0; i < k; i++) [x, y] = [100 - y, x]; return [x, y]; }
  const fmtTime = (ms) => {
    const t = Math.floor(ms / 100), m = Math.floor(t / 600);
    return String(m).padStart(2, '0') + ':' + String(Math.floor(t / 10) % 60).padStart(2, '0') + '.' + (t % 10);
  };

  /* iiiiiiii tttt uu ll rr bb oo xxxx yyyy 00 */
  function decode(w) {
    w >>>= 0;
    return {
      id: w >>> 24, type: (w >>> 20) & 15,
      addons: [(w >>> 18) & 3, (w >>> 16) & 3, (w >>> 14) & 3, (w >>> 12) & 3],
      ori: (w >>> 10) & 3, x: (w >>> 6) & 15, y: (w >>> 2) & 15,
    };
  }
  const encode = (t) => ((t.id << 24) | (t.type << 20) | (t.addons[0] << 18) | (t.addons[1] << 16)
    | (t.addons[2] << 14) | (t.addons[3] << 12) | (t.ori << 10) | (t.x << 6) | (t.y << 2)) >>> 0;
  const turns = (t) => ORI_TURNS[t.ori];
  const isSwitch = (t) => t.type === 3 || t.type === 4;

  /* ================================================================ ÉTAT */
  const W = {
    board: [],            // panneau physique (cases)
    defaultBoard: [],     // carte par défaut (mots), donnée au contrôleur à begin()
    nvs: '',              // config stockée (NVS simulée)
    lights: new Map(),    // id case -> état (appels HAL)
    devices: new Map(),   // port -> appareil simulé
    trains: [],
    sensors: new Map(),   // "module:capteur" -> actif
    now: 0, running: true, speed: 1,
    wifi: true, chains: true,
    tool: 'panel', pane: 'devices', showIds: false,
    sel: null,            // case sélectionnée (éditeur)
    selTrain: null,
    phones: 1,
  };
  let CFG = new Map();    // config analysée : id -> { sw, z, sd, det }
  let lib = null;         // dernier emu_state()
  const byPos = new Map();
  const byId = new Map();

  /* ================================================================ JOURNAL */
  const LOG = [];
  const logFilter = { up: true, down: true, hal: true, lib: true, dev: true, ping: false };
  let logDirty = false;
  function log(kind, text, client) {
    LOG.push({ t: W.now, kind, text, client });
    if (LOG.length > 600) LOG.splice(0, LOG.length - 500);
    logDirty = true;
  }

  /* ================================================================ WEBASSEMBLY */
  let X = null;           // exports
  let depth = 0;          // appels en cours dans le wasm
  const mem = () => X.memory.buffer;
  const str = (p, n) => dec.decode(new Uint8Array(mem(), p, n).slice());
  function cstr(p) {
    const b = new Uint8Array(mem());
    let e = p;
    while (b[e]) e++;
    return dec.decode(b.slice(p, e));
  }
  function call(name, ...args) {
    if (depth) { schedule(0, () => call(name, ...args)); return; } // jamais de réentrance
    depth++;
    try { return X[name](...args); } catch (e) { log('err', name + ' : ' + e.message); console.error(e); } finally { depth--; }
  }
  function putText(text) {
    const b = enc.encode(text);
    const p = X.emu_text_buffer(b.length);
    const v = new Uint8Array(mem(), p, b.length + 1);
    v.set(b); v[b.length] = 0;
    return b.length;
  }
  function putWords(words) {
    const p = X.emu_words_buffer(words.length);
    new Uint32Array(mem(), p, Math.max(words.length, 1)).set(words);
    return words.length;
  }

  function wasi() {
    const view = () => new DataView(mem());
    const out = [];
    const known = {
      fd_write(fd, iovs, n, written) {
        const d = view(); let total = 0;
        for (let i = 0; i < n; i++) {
          const p = d.getUint32(iovs + 8 * i, true), l = d.getUint32(iovs + 8 * i + 4, true);
          out.push(str(p, l)); total += l;
        }
        const text = out.join(''); out.length = 0;
        if (text.trim()) log('lib', text.trim());
        d.setUint32(written, total, true);
        return 0;
      },
      environ_sizes_get(a, b) { const d = view(); d.setUint32(a, 0, true); d.setUint32(b, 0, true); return 0; },
      args_sizes_get(a, b) { const d = view(); d.setUint32(a, 0, true); d.setUint32(b, 0, true); return 0; },
      clock_time_get(id, prec, out) { view().setBigUint64(out, BigInt(Math.round(W.now)) * 1000000n, true); return 0; },
      random_get(p, n) { crypto.getRandomValues(new Uint8Array(mem(), p, n)); return 0; },
      proc_exit(code) { throw new Error('la bibliothèque a quitté (' + code + ')'); },
    };
    return new Proxy(known, { get: (o, k) => o[k] || (() => 52) }); // ENOSYS
  }

  const hal = {
    set_tile_lights(tile, state) {
      W.lights.set(tile, state);
      styleTile(tile);
      log('hal', `set_tile_lights(${tile}, ${state})`);
    },
    move_switch(port, order) {
      log('hal', `move_switch(${port}, ${ORDER_NAMES[order] || order})`);
      schedule(0, () => switchOrder(port, order));
    },
    set_power_level(port, level) {
      log('hal', `set_power_level(${port}, ${level})`);
      const d = W.devices.get(port);
      if (d && d.type === 'power') d.level = level;
    },
    save_config(p, n) {
      W.nvs = str(p, n);
      log('hal', `save_config(${n} octets)`);
      schedule(0, () => { parseConfig(); syncDevices(true); render(); });
      save();
      return 1;
    },
    send(client, p, n) {
      const text = str(p, n);
      for (const so of sockets.values()) if (client === -1 || so.id === client) so.deliver(text);
    },
    log(level, p, n) { log('lib', `[${LOG_LEVELS[level] || level}] ${str(p, n)}`); },
  };

  async function loadWasm() {
    const r = await fetch('tco.wasm');
    if (!r.ok) throw new Error('tco.wasm introuvable : lancez build.sh');
    const { instance } = await WebAssembly.instantiate(await r.arrayBuffer(), { wasi_snapshot_preview1: wasi(), emu: hal });
    X = instance.exports;
    X._initialize();
  }
  function readState() {
    if (!X) return;
    try { lib = JSON.parse(cstr(call('emu_state'))); } catch (e) { lib = null; }
  }

  /* ================================================================ HORLOGE */
  const queue = [];
  let seq = 0;
  function schedule(ms, fn) { queue.push({ t: W.now + ms, n: seq++, fn }); }
  function runDue() {
    for (;;) {
      let best = -1;
      for (let i = 0; i < queue.length; i++) {
        const q = queue[i];
        if (q.t <= W.now && (best < 0 || q.t < queue[best].t || (q.t === queue[best].t && q.n < queue[best].n))) best = i;
      }
      if (best < 0) return;
      queue.splice(best, 1)[0].fn();
    }
  }
  function advance(ms) {
    while (ms > 0) {
      const d = Math.min(STEP, ms);
      ms -= d;
      W.now += d;
      runDue();
      moveTrains(d);
      updateSensors();
      call('emu_tick', W.now >>> 0);
    }
  }

  /* ================================================================ CONNEXIONS DU SITE */
  const sockets = new Map();
  let nextClient = 1;
  class EmuSocket {
    constructor() {
      this.id = nextClient++;
      this.readyState = 0;
      this.onopen = this.onmessage = this.onclose = this.onerror = null;
      sockets.set(this.id, this);
      setTimeout(() => {
        if (!W.wifi || !X) { this.fail(); return; }
        this.readyState = 1;
        log('dev', 'téléphone connecté', this.id);
        if (this.onopen) this.onopen({});
        call('emu_client_connected', this.id);
      }, 40);
    }
    send(text) {
      if (this.readyState !== 1) return;
      if (logFilter.ping || !text.includes('"ping"')) log('up', text, this.id);
      setTimeout(() => {
        if (this.readyState !== 1) return;
        call('emu_client_message', this.id, putText(text));
      }, NET_DELAY);
    }
    deliver(text) {
      if (this.readyState !== 1) return;
      log('down', text, this.id);
      setTimeout(() => { if (this.readyState === 1 && this.onmessage) this.onmessage({ data: text }); }, NET_DELAY);
    }
    close() {
      if (this.readyState > 1) return;
      this.readyState = 3;
      sockets.delete(this.id);
      call('emu_client_disconnected', this.id);
      setTimeout(() => this.onclose && this.onclose({}), 0);
    }
    fail() {
      const open = this.readyState === 1;
      this.readyState = 3;
      sockets.delete(this.id);
      if (open) call('emu_client_disconnected', this.id);
      setTimeout(() => { if (this.onerror) this.onerror({}); if (this.onclose) this.onclose({}); }, 0);
    }
  }
  window.TcoEmulatorSocket = EmuSocket;   // lu par app.js dans l'iframe
  const dropClients = () => [...sockets.values()].forEach((so) => so.fail());

  /* ================================================================ CONFIG ET APPAREILS */
  function parseConfig() {
    CFG = new Map();
    let m = null;
    try { m = JSON.parse(W.nvs || '{}'); } catch (_) { /* config illisible */ }
    for (const o of (m && m.tiles) || []) {
      if (!Number.isInteger(o.id)) continue;
      const z = Number.isInteger(o.z) && o.z >= 0 ? o.z : -1;
      CFG.set(o.id, {
        sw: Number.isInteger(o.sw) && o.sw >= 0 ? o.sw : -1, z,
        sd: Array.isArray(o.sd) ? o.sd : [-1, -1, -1, -1],
        det: (Array.isArray(o.det) ? o.det : []).filter(Array.isArray)
          .map((d) => (d.length >= 3 ? d.slice(0, 3) : [z, d[0], d[1]])),
      });
    }
  }
  const cfgOf = (id) => CFG.get(id) || { sw: -1, z: -1, sd: [-1, -1, -1, -1], det: [] };

  function newDevice(type) {
    return { type, online: true, pos: 'PLUS', moving: null, fault: false, level: 0, override: null, occupied: false };
  }
  /* Branche un appareil pour chaque port cité dans la config. */
  function syncDevices(report) {
    const want = new Map();
    for (const c of CFG.values()) {
      if (c.sw >= 0 && !want.has(c.sw)) want.set(c.sw, 'switch');
      if (c.z >= 0 && !want.has(c.z)) want.set(c.z, 'power');
      for (const d of c.det) if (d[0] >= 0 && !want.has(d[0])) want.set(d[0], 'power');
    }
    for (const [port, type] of want) {
      if (W.devices.has(port)) continue;
      W.devices.set(port, newDevice(type));
      log('dev', `${type === 'switch' ? 'aiguillage' : 'module'} branché sur le port ${port}`);
      if (report) reportDevice(port);
    }
  }
  function reportDevice(port) {
    const d = W.devices.get(port);
    call('emu_on_device_status', port, d.type === 'switch' ? DEVICE.SWITCH : DEVICE.POWER, d.online ? 1 : 0);
    if (!d.online) return;
    if (d.type === 'switch') call('emu_on_switch_status', port, switchInfo(d));
    else call('emu_on_zone_occupied', port, d.occupied ? 1 : 0);
  }
  const switchInfo = (d) => (d.fault ? INFO.ERROR : d.moving ? INFO.MOVING : d.pos === 'PLUS' ? INFO.PLUS : INFO.MINUS);

  function switchOrder(port, order) {
    const d = W.devices.get(port);
    if (!d || d.type !== 'switch' || !d.online) { log('dev', `aiguillage ${port} : pas de réponse`); return; }
    if (d.fault) { schedule(DEVICE_DELAY, () => call('emu_on_switch_status', port, INFO.ERROR)); return; }
    const target = order === 0 ? 'PLUS' : 'MINUS';
    if (d.pos === target && !d.moving) { schedule(DEVICE_DELAY, () => call('emu_on_switch_status', port, switchInfo(d))); return; }
    d.moving = { target, until: W.now + SWITCH_TRAVEL };
    schedule(DEVICE_DELAY, () => call('emu_on_switch_status', port, INFO.MOVING));
    schedule(SWITCH_TRAVEL, () => {
      if (!d.moving || d.moving.target !== target) return;
      d.pos = target; d.moving = null;
      log('dev', `aiguillage ${port} : ${target === 'PLUS' ? 'direct' : 'dévié'}`);
      if (d.online && !d.fault) call('emu_on_switch_status', port, switchInfo(d));
    });
  }

  /* Position réelle de l'aiguillage d'une case (pour les trains). */
  function physPos(t) {
    if (!isSwitch(t)) return POS.Straight;
    const d = W.devices.get(cfgOf(t.id).sw);
    if (!d || d.type !== 'switch') return POS.Straight;
    if (d.fault) return POS.Error;
    if (d.moving) return POS.Moving;
    return d.pos === 'PLUS' ? POS.Straight : POS.Diverging;
  }
  function powerLevel(tileId) {
    const d = W.devices.get(cfgOf(tileId).z);
    if (!d || d.type !== 'power' || !d.online) return 0;
    return d.override != null ? d.override : d.level;
  }

  /* ================================================================ PANNEAU PHYSIQUE */
  const words = () => W.board.map(encode);
  function indexBoard() {
    byPos.clear(); byId.clear();
    for (const t of W.board) { byPos.set(pkey(t.x, t.y), t); byId.set(t.id, t); }
  }
  function boardChanged() {
    indexBoard();
    W.trains = W.trains.filter((tr) => tr.cells.every((c) => { const t = byId.get(c.id); return t && t.x === c.x && t.y === c.y; }));
    if (W.chains) sendBoard();
    render();
    save();
  }
  function sendBoard() {
    const w = W.chains ? words() : [];
    log('dev', W.chains ? `chaînes TCO : ${w.length} cases` : 'chaînes TCO : rien (carte par défaut)');
    call('emu_on_board', putWords(w));
  }

  /* ================================================================ TRAINS */
  function exitOf(t, entry) { return X.emu_tile_exit(encode(t), entry, physPos(t)); }
  function addTrain(t) {
    const sides = X.emu_tile_sides(encode(t));
    for (let e = 0; e < 4; e++) {
      if (!(sides & (1 << e))) continue;
      const ex = exitOf(t, e);
      if (ex === NONE) continue;
      const tr = { id: Date.now() % 100000, color: COLORS[W.trains.length % COLORS.length], cells: [{ id: t.id, x: t.x, y: t.y, entry: e, exit: ex }], p: 0.5, facing: 1, blocked: '' };
      W.trains.push(tr);
      W.selTrain = tr.id;
      log('dev', `train posé sur la case ${t.id}`);
      save();
      return;
    }
  }
  const headDist = (tr) => tr.cells.length - 1 + tr.p;
  const tailDist = (tr) => Math.max(0, headDist(tr) - TRAIN_LENGTH);
  function reverseTrain(tr) {
    const tail = tailDist(tr), i = Math.min(Math.floor(tail), tr.cells.length - 1), q = tail - i;
    tr.cells = tr.cells.slice(i).reverse().map((c) => ({ ...c, entry: c.exit, exit: c.entry }));
    tr.p = 1 - q;
    tr.facing = -tr.facing;
  }
  function moveTrains(ms) {
    for (const tr of W.trains) {
      const head = tr.cells[tr.cells.length - 1];
      let v = (powerLevel(head.id) / LEVEL_MAX) * TRAIN_SPEED * tr.facing;
      if (v < 0) { reverseTrain(tr); v = -v; }
      tr.speed = v;
      if (!v) continue;
      tr.p += (v * ms) / 1000;
      tr.blocked = '';
      while (tr.p >= 1) {
        const last = tr.cells[tr.cells.length - 1];
        const [dx, dy] = SIDE_D[last.exit];
        const t = byPos.get(pkey(last.x + dx, last.y + dy));
        const entry = opposite(last.exit);
        const ex = t ? exitOf(t, entry) : NONE;
        if (ex === NONE) { tr.p = 1; tr.blocked = t ? 'aiguillage / voie' : 'fin de voie'; break; }
        tr.cells.push({ id: t.id, x: t.x, y: t.y, entry, exit: ex });
        tr.p -= 1;
      }
      const drop = Math.floor(tailDist(tr));
      if (drop > 0) tr.cells.splice(0, Math.min(drop, tr.cells.length - 1));
    }
  }

  /* Occupation (détection de courant des modules) et capteurs infrarouges. */
  function updateSensors() {
    const covered = new Set();
    for (const tr of W.trains) for (let i = Math.floor(tailDist(tr)); i < tr.cells.length; i++) covered.add(tr.cells[i].id);

    for (const [port, d] of W.devices) {
      if (d.type !== 'power') continue;
      let occ = false;
      for (const id of covered) if (cfgOf(id).z === port) occ = true;
      if (occ !== d.occupied) {
        d.occupied = occ;
        log('dev', `module ${port} : ${occ ? 'occupé' : 'libre'}`);
        if (d.online) call('emu_on_zone_occupied', port, occ ? 1 : 0);
      }
    }

    const active = new Map();
    for (const [id, c] of CFG) {
      const t = byId.get(id);
      if (!t || !c.det.length) continue;
      for (const [m, a, b] of c.det) {
        for (const [sensor, f] of [[a, 1 / 3], [b, 2 / 3]]) {
          if (sensor < 0) continue;
          const key = m + ':' + sensor;
          if (!active.get(key)) active.set(key, sensorCovered(t, f));
        }
      }
    }
    for (const [key, on] of active) {
      if ((W.sensors.get(key) || false) === on) continue;
      W.sensors.set(key, on);
      const [m, sensor] = key.split(':').map(Number);
      const d = W.devices.get(m);
      log('dev', `capteur ${sensor} (module ${m}) : ${on ? 'train' : 'libre'}`);
      if (d && d.online) call('emu_on_sensor', m, sensor, on ? 1 : 0);
    }
  }
  /* Capteur A au tiers, B aux deux tiers, depuis l'extrémité Ouest du dessin (Nord pour un angle). */
  function sensorCovered(t, f) {
    const k = turns(t);
    const start = rotate(t.type === 2 ? 0 : 3, k), points = rotate(1, k);
    for (const tr of W.trains) {
      const tail = tailDist(tr), head = headDist(tr);
      tr.cells.forEach((c, i) => {
        if (c.id !== t.id) return;
        const d = c.entry === start || (c.exit !== start && c.exit === points) ? f : 1 - f;
        if (i + d >= tail && i + d <= head) tr._hit = true;
      });
      if (tr._hit) { tr._hit = false; return true; }
    }
    return false;
  }

  /* ================================================================ RENDU */
  const L = { board: $('#board'), tiles: $('#l-tiles'), trains: $('#l-trains'), over: $('#l-over'), area: $('#area'), seams: $('#seams') };
  const tileEls = new Map();
  const pressed = new Map();

  async function loadSymbols() {
    const list = TYPES.map((t) => ['t-' + t, SITE + 'tiles/' + t + '.svg'])
      .concat(ADDONS.filter(Boolean).map((a) => ['a-' + a, SITE + 'addons/' + a + '.svg']));
    for (const [id, url] of list) {
      const r = await fetch(url);
      const root = new DOMParser().parseFromString(await r.text(), 'image/svg+xml').documentElement;
      const sym = s('symbol', { id, viewBox: root.getAttribute('viewBox') || '0 0 100 100' });
      for (const c of [...root.childNodes]) sym.append(document.importNode(c, true));
      $('#defs').append(sym);
    }
  }

  function tileNode(t, thumb) {
    const k = turns(t);
    const g = s('g', thumb ? null : { transform: `translate(${t.x * 100} ${t.y * 100})` });
    const r = s('g', k ? { transform: `rotate(${k * 90} 50 50)` } : null,
      s('use', { href: '#t-' + (TYPES[t.type] || 'blank'), width: 100, height: 100 }));
    g.append(r);
    CORNERS.forEach((c, i) => {
      const a = t.addons[i];
      if (!a) return;
      const [x, y] = CORNER_POS[c];
      r.append(s('use', { href: '#a-' + ADDONS[a], x, y, width: 40, height: 40, 'data-c': i }));
    });
    if (!thumb) styleNode(g, t);
    return g;
  }
  function styleNode(g, t) {
    const v = W.lights.get(t.id) || 0, st = g.style, sd = cfgOf(t.id).sd;
    st.setProperty('--l1', LIGHT[v & 3]);
    st.setProperty('--l2', LIGHT[(v >> 2) & 3]);
    for (const u of g.querySelectorAll('use[data-c]')) {
      const c = +u.dataset.c, asp = (v >> (4 + 2 * c)) & 3;
      u.style.setProperty('--sr', asp & 1 ? SIG.r1 : SIG.r0);
      u.style.setProperty('--sg', asp & 2 ? SIG.g1 : SIG.g0);
      if (u.getAttribute('href') === '#a-signal') {
        const d = sd[c], cx = +u.getAttribute('x') + 20, cy = +u.getAttribute('y') + 20;
        const a = d >= 0 ? (((d + 1) % 4) * 90 - turns(t) * 90 + 360) % 360 : 0;
        if (a) u.setAttribute('transform', `rotate(${a} ${cx} ${cy})`); else u.removeAttribute('transform');
      }
    }
  }
  function styleTile(id) {
    const g = tileEls.get(id), t = byId.get(id);
    if (g && t) styleNode(g, t);
  }

  function bounds() {
    let x0 = 16, y0 = 16, x1 = 0, y1 = 0;
    for (const t of W.board) { x0 = Math.min(x0, t.x); y0 = Math.min(y0, t.y); x1 = Math.max(x1, t.x + 1); y1 = Math.max(y1, t.y + 1); }
    if (!W.board.length) { x0 = 0; y0 = 0; x1 = 10; y1 = 5; }
    if (W.tool === 'edit') { x0 = Math.max(0, x0 - 1); y0 = Math.max(0, y0 - 1); x1 = Math.min(16, x1 + 1); y1 = Math.min(16, y1 + 1); }
    return { x0, y0, x1, y1 };
  }

  function render() {
    const b = bounds(), m = 30;
    L.board.setAttribute('viewBox', `${b.x0 * 100 - m} ${b.y0 * 100 - m} ${(b.x1 - b.x0) * 100 + 2 * m} ${(b.y1 - b.y0) * 100 + 2 * m}`);
    for (const r of [L.area, L.seams]) {
      r.setAttribute('x', b.x0 * 100); r.setAttribute('y', b.y0 * 100);
      r.setAttribute('width', (b.x1 - b.x0) * 100); r.setAttribute('height', (b.y1 - b.y0) * 100);
    }
    L.area.style.display = W.tool === 'edit' ? '' : 'none';
    tileEls.clear();
    L.tiles.replaceChildren(...W.board.map((t) => { const g = tileNode(t); tileEls.set(t.id, g); return g; }));
    renderOver();
    renderTrains();
    renderInspector();
    $('#hint').textContent = {
      panel: 'Appuyez sur les boutons verts et noirs du panneau.',
      trains: 'Cliquez une voie libre pour poser un train, un train pour le choisir.',
      edit: 'Cliquez une case vide pour en poser une, une case pour la modifier.',
    }[W.tool];
  }

  function renderOver() {
    const o = [];
    if (W.tool === 'edit' && W.sel) {
      const [x, y] = W.sel.split(',').map(Number);
      o.push(s('rect', { class: byPos.has(W.sel) ? 'sel-ring' : 'ghost', x: x * 100 + 3, y: y * 100 + 3, width: 94, height: 94, rx: 5 }));
    }
    for (const b of pressed.values()) o.push(s('circle', { class: 'press', cx: b.cx, cy: b.cy, r: 17 }));
    if (W.showIds) {
      for (const t of W.board) {
        const c = cfgOf(t.id), parts = [];
        if (c.z >= 0) parts.push('m' + c.z);
        if (c.sw >= 0) parts.push('a' + c.sw);
        o.push(s('g', { class: 'ids' }, s('text', { x: t.x * 100 + 6, y: t.y * 100 + 18 }, '#' + t.id),
          parts.length ? s('text', { x: t.x * 100 + 6, y: t.y * 100 + 94 }, parts.join(' ')) : null));
      }
    }
    L.over.replaceChildren(...o);
  }

  function cellPoint(c, d) {
    const [ax, ay] = SIDE_MID[c.entry], [bx, by] = SIDE_MID[c.exit];
    return [c.x * 100 + ax + (bx - ax) * d, c.y * 100 + ay + (by - ay) * d];
  }
  function renderTrains() {
    L.trains.replaceChildren(...W.trains.map((tr) => {
      const tail = tailDist(tr), head = headDist(tr), pts = [];
      const i0 = Math.min(Math.floor(tail), tr.cells.length - 1);
      pts.push(cellPoint(tr.cells[i0], tail - i0));
      for (let i = i0 + 1; i < tr.cells.length; i++) pts.push(cellPoint(tr.cells[i], 0));
      const hp = cellPoint(tr.cells[tr.cells.length - 1], head - (tr.cells.length - 1));
      pts.push(hp);
      return s('g', { class: 'train' + (tr.id === W.selTrain ? ' sel' : '') },
        s('polyline', { class: 'train-line', stroke: tr.color, points: pts.map((p) => p.join(',')).join(' ') }),
        s('circle', { class: 'train-head', cx: hp[0], cy: hp[1], r: 11, fill: tr.color }));
    }));
  }

  /* ================================================================ INTERACTIONS */
  function toBoard(e) {
    const pt = L.board.createSVGPoint();
    pt.x = e.clientX; pt.y = e.clientY;
    return pt.matrixTransform(L.board.getScreenCTM().inverse());
  }
  L.board.addEventListener('pointerdown', (e) => {
    const p = toBoard(e), cx = Math.floor(p.x / 100), cy = Math.floor(p.y / 100);
    if (cx < 0 || cy < 0 || cx > 15 || cy > 15) return;
    const t = byPos.get(pkey(cx, cy));
    if (W.tool === 'panel') {
      if (!t) return;
      const k = turns(t);
      const [ux, uy] = rotPt(p.x - t.x * 100, p.y - t.y * 100, (4 - k) & 3);
      const c = (uy < 50 ? 't' : 'b') + (ux < 50 ? 'l' : 'r'), i = CORNERS.indexOf(c);
      if (t.addons[i] !== 2 && t.addons[i] !== 3) return;
      const [bx, by] = rotPt(CORNER_POS[c][0] + 20, CORNER_POS[c][1] + 20, k);
      L.board.setPointerCapture(e.pointerId);
      pressed.set(e.pointerId, { id: t.id, i, cx: t.x * 100 + bx, cy: t.y * 100 + by });
      log('dev', `bouton case ${t.id} (${CORNER_NAMES[i].toLowerCase()}) enfoncé`);
      call('emu_on_panel_button', t.id, i, 1);
      renderOver();
    } else if (W.tool === 'trains') {
      if (!t) return;
      const tr = W.trains.find((x) => x.cells.some((c) => c.id === t.id));
      if (tr) W.selTrain = tr.id === W.selTrain ? null : tr.id;
      else if (t.type) addTrain(t);
      renderTrains();
      paneStructure = '';
    } else {
      W.sel = pkey(cx, cy);
      if (!t) placeTile(cx, cy);
      else render();
    }
  });
  function release(e) {
    const b = pressed.get(e.pointerId);
    if (!b) return;
    pressed.delete(e.pointerId);
    log('dev', `bouton case ${b.id} relâché`);
    call('emu_on_panel_button', b.id, b.i, 0);
    renderOver();
  }
  L.board.addEventListener('pointerup', release);
  L.board.addEventListener('pointercancel', release);

  /* ================================================================ ÉDITEUR */
  let paletteType = 1;
  function freeId() {
    for (let i = 1; i < 255; i++) if (!byId.has(i)) return i;
    return -1;
  }
  function placeTile(x, y) {
    const id = freeId();
    if (id < 0) return;
    W.board.push({ id, type: paletteType, ori: 0, x, y, addons: [0, 0, 0, 0] });
    boardChanged();
  }
  function selTile() { return W.sel ? byPos.get(W.sel) : null; }

  function renderInspector() {
    const box = $('#inspector');
    box.hidden = W.tool !== 'edit';
    if (box.hidden) return;
    const t = selTile();
    const palette = h('div', { class: 'palette' }, TYPES.map((name, i) => h('button', {
      class: (t ? t.type : paletteType) === i ? 'on' : '', title: TYPE_NAMES[i],
      onclick: () => { paletteType = i; if (t) { t.type = i; boardChanged(); } else renderInspector(); },
    }, s('svg', { viewBox: '0 0 100 100' }, s('use', { href: '#t-' + name, width: 100, height: 100 })))));
    const kids = [h('h3', null, t ? `Case #${t.id} · x ${t.x}, y ${t.y}` : 'Nouvelle case'), palette];
    if (t) {
      const id = h('input', { type: 'number', min: 0, max: 254, value: t.id });
      id.addEventListener('change', () => {
        const v = +id.value;
        if (Number.isInteger(v) && v >= 0 && v < 255 && !byId.has(v)) { t.id = v; boardChanged(); } else id.value = t.id;
      });
      kids.push(h('div', { class: 'field' }, h('span', null, 'ID'), id));
      kids.push(h('div', { class: 'field' }, h('span', null, 'Orientation'), h('strong', null, ORI_NAMES[t.ori]),
        h('button', { class: 'btn small', onclick: () => { t.ori = TURNS_ORI[(turns(t) + 1) & 3]; boardChanged(); } }, 'Tourner ↻')));
      CORNERS.forEach((c, i) => {
        const sel = h('select', null, ADDON_NAMES.map((n, a) => h('option', { value: a, selected: t.addons[i] === a }, n)));
        sel.addEventListener('change', () => { t.addons[i] = +sel.value; boardChanged(); });
        kids.push(h('div', { class: 'field' }, h('span', null, CORNER_NAMES[i]), sel));
      });
      const c = cfgOf(t.id);
      kids.push(h('p', { class: 'muted' }, 'Config (site) : ',
        [c.z >= 0 ? 'module ' + c.z : 'sans module', isSwitch(t) ? (c.sw >= 0 ? 'aiguillage ' + c.sw : 'sans port') : null,
          c.det.length ? c.det.length + ' détecteur(s)' : null].filter(Boolean).join(' · ')));
      kids.push(h('button', { class: 'btn danger', onclick: () => { W.board.splice(W.board.indexOf(t), 1); boardChanged(); } }, 'Supprimer la case'));
    }
    kids.push(h('hr', { style: 'border:0;border-top:1px solid var(--border);margin:10px 0' }),
      h('button', {
        class: 'btn small', title: 'Carte utilisée par le contrôleur quand les chaînes ne répondent pas',
        onclick: () => { W.defaultBoard = words(); save(); log('dev', `carte par défaut : ${W.defaultBoard.length} cases (prise en compte au redémarrage)`); },
      }, 'Définir comme carte par défaut'));
    box.replaceChildren(...kids);
  }

  document.addEventListener('keydown', (e) => {
    if (e.target.closest('input, select, textarea')) return;
    if (e.key === ' ') { e.preventDefault(); setRunning(!W.running); }
    const t = W.tool === 'edit' && selTile();
    if (!t) return;
    if (e.key === 'r' || e.key === 'R') { t.ori = TURNS_ORI[(turns(t) + 1) & 3]; boardChanged(); }
    if (e.key === 'Delete' || e.key === 'Backspace') { W.board.splice(W.board.indexOf(t), 1); boardChanged(); }
  });

  /* ================================================================ PANNEAUX DU BAS */
  let paneStructure = '';
  const pane = $('#pane');

  function refreshPane(force) {
    readState();
    const sig = W.pane + '|' + [...W.devices.keys()].join(',') + '|' + W.trains.map((t) => t.id).join(',') + '|' + W.selTrain;
    if (force || sig !== paneStructure) { paneStructure = sig; buildPane(); }
    for (const el of pane.querySelectorAll('[data-v]')) {
      const v = VALUES[el.dataset.v.split(':')[0]](el.dataset.v.split(':').slice(1));
      if (typeof v === 'object' && v) { if (el.innerHTML !== v.html) el.innerHTML = v.html; }
      else if (el.textContent !== String(v)) el.textContent = v;
    }
    if (W.pane === 'log' && logDirty) renderLog();
  }

  const pill = (cls, text) => ({ html: `<span class="pill ${cls}">${text}</span>` });
  const libSwitch = (port) => lib && lib.switches.find((x) => x[0] === port);
  const libPower = (port) => lib && lib.powers.find((x) => x[0] === port);
  const VALUES = {
    swPhys: ([p]) => { const d = W.devices.get(+p); return d.fault ? pill('bad', 'panne') : d.moving ? pill('warn', '→ ' + (d.moving.target === 'PLUS' ? 'direct' : 'dévié')) : pill('ok', d.pos === 'PLUS' ? 'direct' : 'dévié'); },
    swLib: ([p]) => { const x = libSwitch(+p); return x ? POS_NAMES[x[1]] + (x[2] ? '' : ' · hors ligne') + (x[3] ? ' · verrouillé' : '') : '—'; },
    pwLevel: ([p]) => { const x = libPower(+p); return x ? x[1] : '—'; },
    pwOcc: ([p]) => ({ html: `<span class="dot${W.devices.get(+p).occupied ? ' on' : ''}"></span>` }),
    pwEff: ([p]) => { const d = W.devices.get(+p); return d.override != null ? d.override : d.level; },
    trTile: ([i]) => { const tr = W.trains.find((x) => x.id === +i); return tr ? '#' + tr.cells[tr.cells.length - 1].id : ''; },
    trSpeed: ([i]) => { const tr = W.trains.find((x) => x.id === +i); return tr ? (tr.speed || 0).toFixed(2) + ' c/s' : ''; },
    trState: ([i]) => { const tr = W.trains.find((x) => x.id === +i); return tr ? (tr.blocked ? pill('warn', 'bloqué : ' + tr.blocked) : tr.speed ? pill('ok', 'roule') : pill('', 'arrêt')) : ''; },
    libSource: () => ['aucune', 'par défaut', 'chaînes TCO'][lib ? lib.source : 0],
    libJson: () => (lib ? JSON.stringify({ switches: lib.switches, powers: lib.powers, zones: lib.zones, routes: lib.routes }, null, 0) : ''),
    libWarn: () => (lib && lib.warnings.length ? lib.warnings.map((w) => `${WARN_NAMES[w[0]] || w[0]}${w[1] !== 255 ? ' (case ' + w[1] + ')' : ''}`).join(' · ') : 'aucun'),
    libCfg: () => (lib && lib.config ? JSON.stringify(lib.config, null, 1) : ''),
  };
  const tilesOfPort = (port, key) => [...CFG].filter(([, c]) => (key === 'z' ? c.z === port || c.det.some((d) => d[0] === port) : c.sw === port)).map(([id]) => '#' + id).join(' ') || '—';

  function toggle(checked, fn, title) {
    const i = h('input', { type: 'checkbox', checked });
    i.addEventListener('change', () => fn(i.checked));
    return h('label', { class: 'toggle', title }, i);
  }

  function buildPane() {
    document.querySelectorAll('#tabs button').forEach((b) => b.classList.toggle('on', b.dataset.p === W.pane));
    if (W.pane === 'devices') {
      const sw = [...W.devices].filter(([, d]) => d.type === 'switch');
      const pw = [...W.devices].filter(([, d]) => d.type === 'power');
      pane.replaceChildren(h('div', { class: 'cols' },
        h('div', null, h('h4', null, 'Aiguillages'), sw.length ? h('table', null,
          h('tr', null, ['Port', 'Cases', 'Réel', 'Vu par la bibliothèque', 'En ligne', 'Panne', 'À la main'].map((x) => h('th', null, x))),
          sw.map(([port, d]) => h('tr', null,
            h('td', { class: 'num' }, port), h('td', { class: 'num' }, tilesOfPort(port, 'sw')),
            h('td', { 'data-v': 'swPhys:' + port }), h('td', { 'data-v': 'swLib:' + port }),
            h('td', null, toggle(d.online, (v) => { d.online = v; if (!v) d.moving = null; log('dev', `aiguillage ${port} ${v ? 'en ligne' : 'hors ligne'}`); reportDevice(port); })),
            h('td', null, toggle(d.fault, (v) => { d.fault = v; d.moving = null; log('dev', `aiguillage ${port} ${v ? 'en panne' : 'réparé'}`); if (d.online) call('emu_on_switch_status', port, switchInfo(d)); })),
            h('td', null, h('button', {
              class: 'btn small', title: 'Bouge l\'aiguillage sans passer par le contrôleur',
              onclick: () => { d.pos = d.pos === 'PLUS' ? 'MINUS' : 'PLUS'; d.moving = null; log('dev', `aiguillage ${port} bougé à la main`); if (d.online) call('emu_on_switch_status', port, switchInfo(d)); },
            }, 'Basculer'))))) : h('p', { class: 'muted' }, 'Aucun : donnez un port à un aiguillage dans le site.')),
        h('div', null, h('h4', null, 'Modules d\'alimentation'), pw.length ? h('table', null,
          h('tr', null, ['Port', 'Cases', 'Niveau commandé', 'Forcer (test)', 'Appliqué', 'Occupé', 'En ligne'].map((x) => h('th', null, x))),
          pw.map(([port, d]) => {
            const range = h('input', { type: 'range', min: -100, max: 100, step: 5, value: d.override != null ? Math.round((d.override / LEVEL_MAX) * 100) : 0, disabled: d.override == null });
            range.addEventListener('input', () => { d.override = Math.round((+range.value / 100) * LEVEL_MAX); save(); });
            return h('tr', null,
              h('td', { class: 'num' }, port), h('td', { class: 'num' }, tilesOfPort(port, 'z')),
              h('td', { class: 'num', 'data-v': 'pwLevel:' + port }),
              h('td', null, toggle(d.override != null, (v) => { d.override = v ? Math.round((+range.value / 100) * LEVEL_MAX) : null; range.disabled = !v; save(); }, 'Remplace le niveau commandé par la bibliothèque'), ' ', range),
              h('td', { class: 'num', 'data-v': 'pwEff:' + port }), h('td', { 'data-v': 'pwOcc:' + port }),
              h('td', null, toggle(d.online, (v) => { d.online = v; log('dev', `module ${port} ${v ? 'en ligne' : 'hors ligne'}`); reportDevice(port); })));
          })) : h('p', { class: 'muted' }, 'Aucun : donnez un module aux cases dans le site (zones).'))));
    } else if (W.pane === 'trains') {
      pane.replaceChildren(W.trains.length ? h('table', null,
        h('tr', null, ['', 'Tête', 'Vitesse', 'État', ''].map((x) => h('th', null, x))),
        W.trains.map((tr) => h('tr', { style: tr.id === W.selTrain ? 'background:var(--accent-soft)' : '' },
          h('td', null, h('span', { class: 'dot', style: 'background:' + tr.color })),
          h('td', { class: 'num', 'data-v': 'trTile:' + tr.id }), h('td', { class: 'num', 'data-v': 'trSpeed:' + tr.id }),
          h('td', { 'data-v': 'trState:' + tr.id }),
          h('td', null,
            h('button', { class: 'btn small', onclick: () => { reverseTrain(tr); tr.facing = -tr.facing; renderTrains(); } }, 'Faire demi-tour'), ' ',
            h('button', { class: 'btn small danger', onclick: () => { W.trains.splice(W.trains.indexOf(tr), 1); renderTrains(); save(); } }, 'Retirer')))))
        : h('p', { class: 'muted' }, 'Aucun train. Outil « Trains » puis cliquez une voie.'),
      h('p', { class: 'muted' }, 'Un train roule avec le niveau du module de la zone sous sa tête (signe = sens). Il s\'arrête en fin de voie ou sur un aiguillage en mouvement.'));
    } else if (W.pane === 'lib') {
      pane.replaceChildren(h('div', { class: 'cols' },
        h('div', null, h('h4', null, 'Carte utilisée'), h('p', { 'data-v': 'libSource' }),
          h('h4', null, 'Avertissements'), h('p', { 'data-v': 'libWarn' }),
          h('h4', null, 'État interne'), h('pre', { class: 'json', 'data-v': 'libJson' })),
        h('div', null, h('h4', null, 'Config (Board::get_config)'), h('pre', { class: 'json', 'data-v': 'libCfg' }))));
    } else {
      const f = (k, label) => toggle(logFilter[k], (v) => { logFilter[k] = v; renderLog(); }, label);
      pane.replaceChildren(h('div', { class: 'log-tools' },
        ...[['up', 'Site → contrôleur'], ['down', 'Contrôleur → site'], ['hal', 'HAL'], ['lib', 'Bibliothèque'], ['dev', 'Matériel'], ['ping', 'ping/pong']]
          .map(([k, l]) => h('span', null, f(k, l), ' ', l)),
        h('button', { class: 'btn small', onclick: () => { LOG.length = 0; renderLog(); } }, 'Effacer')),
      h('div', { class: 'log', id: 'log' }));
      renderLog();
    }
  }

  const KIND = { up: ['k-up', '↑ site'], down: ['k-down', '↓ site'], hal: ['k-hal', 'HAL'], lib: ['k-lib', 'lib'], dev: ['k-dev', 'matériel'], err: ['k-err', 'erreur'] };
  function renderLog() {
    logDirty = false;
    const box = $('#log');
    if (!box) return;
    const stick = pane.scrollTop + pane.clientHeight >= pane.scrollHeight - 30;
    const rows = LOG.filter((e) => (logFilter[e.kind] !== false) && (logFilter.ping || !/"t":"p[io]ng"/.test(e.text))).slice(-300);
    box.replaceChildren(...rows.map((e) => h('div', { class: 'log-row' }, h('span', { class: 't' }, fmtTime(e.t)),
      h('span', { class: 'k ' + KIND[e.kind][0] }, KIND[e.kind][1] + (e.client ? ' ' + e.client : '')), h('span', null, e.text))));
    if (stick) pane.scrollTop = pane.scrollHeight;
  }

  /* ================================================================ TÉLÉPHONES */
  let phoneSeq = 0;
  function addPhone() {
    const n = ++phoneSeq;
    const frame = h('iframe', { src: SITE + 'index.html', title: 'Téléphone ' + n });
    const box = h('div', { class: 'phone' },
      h('div', { class: 'phone-bar' }, h('span', null, 'Téléphone ' + n), h('span', { class: 'spacer' }),
        h('button', { title: 'Recharger', onclick: () => frame.contentWindow.location.reload() }, '↻'),
        h('button', { title: 'Fermer', onclick: () => { box.remove(); W.phones = $('#phones').children.length; save(); } }, '✕')),
      frame);
    $('#phones').append(box);
    W.phones = $('#phones').children.length;
  }

  /* ================================================================ COMMANDES */
  const ICON_PLAY = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M7 5v14l12-7z"/></svg>';
  const ICON_PAUSE = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M6 5h4v14H6zM14 5h4v14h-4z"/></svg>';
  function setRunning(v) {
    W.running = v;
    $('#run').innerHTML = v ? ICON_PAUSE : ICON_PLAY;
  }

  function boot() {
    dropClients();
    queue.length = 0;
    pressed.clear();
    parseConfig();
    syncDevices(false);
    call('emu_reset');
    const n = putText(W.nvs);
    call('emu_begin', W.now >>> 0, n, putWords(W.defaultBoard));
    log('dev', `contrôleur démarré (${W.defaultBoard.length} cases par défaut)`);
    for (const port of W.devices.keys()) reportDevice(port);
    if (W.chains) sendBoard();
    for (const [key, on] of W.sensors) if (on) { const [m, x] = key.split(':').map(Number); call('emu_on_sensor', m, x, 1); }
  }

  function initUi() {
    setRunning(true);
    $('#run').addEventListener('click', () => setRunning(!W.running));
    $('#speed').addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      W.speed = +b.dataset.s;
      document.querySelectorAll('#speed button').forEach((x) => x.classList.toggle('on', x === b));
    });
    $('#step').addEventListener('click', () => advance(100));
    $('#wifi').addEventListener('change', (e) => {
      W.wifi = e.target.checked;
      log('dev', W.wifi ? 'Wi-Fi rétabli' : 'Wi-Fi coupé');
      if (!W.wifi) dropClients();
      save();
    });
    $('#chains').checked = W.chains;
    $('#chains').addEventListener('change', (e) => { W.chains = e.target.checked; sendBoard(); save(); });
    $('#reboot').addEventListener('click', boot);
    $('#tools').addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      W.tool = b.dataset.t;
      document.querySelectorAll('#tools button').forEach((x) => x.classList.toggle('on', x === b));
      render();
    });
    $('#show-ids').addEventListener('change', (e) => { W.showIds = e.target.checked; renderOver(); });
    $('#tabs').addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (b) { W.pane = b.dataset.p; refreshPane(true); }
    });
    $('#add-phone').addEventListener('click', () => { addPhone(); save(); });
    $('#export').addEventListener('click', () => {
      const a = h('a', { href: URL.createObjectURL(new Blob([JSON.stringify(snapshot(), null, 1)], { type: 'application/json' })), download: 'tco-emulateur.json' });
      a.click();
    });
    $('#import').addEventListener('change', async (e) => {
      const f = e.target.files[0];
      if (!f) return;
      try { restore(JSON.parse(await f.text())); boardChanged(); boot(); } catch (err) { log('err', 'import : ' + err.message); }
    });
    $('#factory').addEventListener('click', () => {
      if (!confirm('Remplacer le plateau, la config et les trains par l\'exemple ?')) return;
      sample().then((o) => { restore(o); indexBoard(); render(); boot(); });
    });
  }

  /* ================================================================ SAUVEGARDE */
  function snapshot() {
    return {
      board: words(), defaultBoard: W.defaultBoard, nvs: W.nvs, wifi: W.wifi, chains: W.chains, phones: W.phones,
      devices: [...W.devices].map(([port, d]) => [port, { type: d.type, online: d.online, pos: d.pos, fault: d.fault, override: d.override }]),
      trains: W.trains.map((tr) => ({ id: tr.id, color: tr.color, cells: tr.cells, p: tr.p, facing: tr.facing })),
    };
  }
  function restore(o) {
    W.board = (o.board || []).map(decode);
    W.defaultBoard = o.defaultBoard || [];
    W.nvs = o.nvs || '';
    W.wifi = o.wifi !== false;
    W.chains = o.chains !== false;
    W.phones = o.phones || 1;
    W.devices = new Map((o.devices || []).map(([port, d]) => [port, Object.assign(newDevice(d.type), d)]));
    W.trains = (o.trains || []).filter((tr) => tr.cells && tr.cells.length);
    W.sensors.clear();
    W.lights.clear();
    parseConfig();
  }
  let saveT = 0;
  function save() {
    clearTimeout(saveT);
    saveT = setTimeout(() => {
      try { localStorage.setItem(STORE, JSON.stringify(snapshot())); } catch (_) { /* stockage indisponible */ }
    }, 300);
  }
  setInterval(save, 3000); // positions des trains

  /* ================================================================ EXEMPLE */
  const DEFAULT_BOARD = '../../Controleur/main/default_board.hpp'; // même fichier que l'ESP32

  async function sample() {
    const text = await (await fetch(DEFAULT_BOARD)).text();
    const body = text.slice(text.indexOf('DEFAULT_BOARD[]'), text.indexOf('};'));
    const words = (body.match(/0x[0-9a-fA-F]{8}/g) || []).map((x) => parseInt(x, 16) >>> 0);

    // config du plateau par défaut (IDs de cases = default_board.hpp)
    const cfg = new Map();
    const c = (id) => { if (!cfg.has(id)) cfg.set(id, { id }); return cfg.get(id); };
    const zones = {
      5: [1, 2, 3, 4, 5],                   // voie du haut
      6: [10, 11, 12, 13, 14],              // voie du milieu
      7: [18, 19, 20, 21, 22, 23],          // évitement
      8: [6, 7, 15, 24, 26, 35],            // côté droit
      9: [28, 29, 30, 31, 32, 33, 34],      // voie du bas
      10: [27, 25, 16, 17, 8, 9],           // côté gauche
    };
    for (const [port, list] of Object.entries(zones)) for (const id of list) c(id).z = +port;
    c(6).sw = 1; c(9).sw = 2; c(17).sw = 3; c(24).sw = 4;
    // add-ons : a = IDs, sd = sens protégé (0 N, 1 E, 2 S, 3 O), ordre des coins du mot
    c(2).a = [1, -1, -1, -1]; c(2).sd = [3, -1, -1, -1];
    c(5).a = [-1, 2, -1, -1]; c(5).sd = [-1, 1, -1, -1];
    c(10).a = [3, -1, -1, -1]; c(10).sd = [3, -1, -1, -1];
    c(13).a = [-1, 4, -1, -1]; c(13).sd = [-1, 1, -1, -1];
    c(18).a = [5, -1, -1, -1]; c(18).sd = [3, -1, -1, -1];
    c(23).a = [-1, 6, -1, -1]; c(23).sd = [-1, 1, -1, -1];
    c(25).a = [-1, -1, 7, -1]; c(25).sd = [-1, -1, 0, -1];
    c(26).a = [8, -1, -1, -1]; c(26).sd = [0, -1, -1, -1];
    c(3).a = [-1, 11, -1, -1]; c(4).a = [12, -1, -1, -1];
    c(11).a = [-1, 13, -1, -1]; c(12).a = [14, -1, -1, -1];
    c(19).a = [-1, 15, -1, -1]; c(22).a = [16, -1, -1, -1];
    c(27).a = [-1, 17, -1, -1]; c(35).a = [-1, -1, 18, -1];
    c(6).a = [-1, 21, -1, -1]; c(9).a = [-1, 22, -1, -1];
    c(17).a = [-1, 23, -1, -1]; c(24).a = [-1, 24, -1, -1];
    c(3).det = [[5, 1, 2]]; c(11).det = [[6, 1, 2]]; c(20).det = [[7, 1, 2]]; c(31).det = [[9, 1, 2]];
    const nvs = JSON.stringify({
      t: 'cfg', v: 2, tiles: [...cfg.values()].sort((a, b) => a.id - b.id),
      cuts: [[5, 6], [6, 14], [23, 24], [34, 35], [27, 28], [17, 18], [9, 10], [1, 9]],
    });

    const level = Math.round(0.3 * LEVEL_MAX);
    return {
      board: words, defaultBoard: words, nvs, chains: true, wifi: true, phones: 1,
      devices: [...[1, 2, 3, 4].map((p) => [p, { type: 'switch' }]),
        ...[5, 6, 7, 8, 9, 10].map((p) => [p, { type: 'power', override: level }])],
      trains: [{ id: 1, color: COLORS[0], cells: [{ id: 29, x: 2, y: 4, entry: 3, exit: 1 }], p: 0.5, facing: 1 }],
    };
  }

  /* ================================================================ BOUCLE */
  let last = performance.now(), paneT = 0;
  function frame(ts) {
    const dt = Math.min(100, ts - last);
    last = ts;
    if (W.running) advance(dt * W.speed); else runDue();
    $('#clock').textContent = fmtTime(W.now);
    if (W.trains.length) renderTrains();
    if (ts - paneT > 250) { paneT = ts; refreshPane(false); }
    requestAnimationFrame(frame);
  }

  async function start() {
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem(STORE)); } catch (_) { /* rien */ }
    initUi();
    try {
      restore(saved && saved.board ? saved : await sample());
      indexBoard();
      $('#wifi').checked = W.wifi;
      $('#chains').checked = W.chains;
      await loadSymbols();
      await loadWasm();
    } catch (e) {
      log('err', e.message);
      $('#hint').textContent = e.message;
      W.pane = 'log';
      refreshPane(true);
      return;
    }
    render();
    boot();
    for (let i = 0; i < Math.max(1, W.phones); i++) addPhone();
    refreshPane(true);
    requestAnimationFrame(frame);
  }
  start();
})();
