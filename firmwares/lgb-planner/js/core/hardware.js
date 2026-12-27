// Cartes simulees. Memes ordres et memes reponses que le firmware Switches
// (motor.cpp, light_signal.cpp) et que packets.hpp. Le firmware des
// alimentations n'existe pas encore : elles suivent packets.hpp.

const Packets = {
    device: { NONE: 0, SWITCH: 1, POWER: 2, TCO: 3 },
    order: { MOVE_PLUS: 0, MOVE_MINUS: 1, SET_MOTOR_BOUNDS: 2,
             SET_MOTOR_SPEED: 3, SET_LIGHT_BRIGHTNESS: 4, CHANGE_LIGHT: 5,
             SET_POWER_LEVEL: 6 },
    fetch: { RAIL_SWITCH_STATUS: 0, POWER_DETECTOR: 1, INFARED_DETECTOR: 2 },
    info: { PLUS: 0, MINUS: 1, MOVING: 2, HAVE_TRAIN: 3, NO_TRAIN: 4,
            ERROR: 5 },
    status: { IDLE: 0, OK: 1, ERROR: 2, CHECKSUM_ERROR: 3, INVALID_ERROR: 4,
              UNKNOWN_COMMAND_ERROR: 5 },
    // DEV30 et DEV60 ont la meme valeur dans packets.hpp
    light: { RED: 0x00800000, GREEN: 0x00400000, WARN: 0x00080000,
             WHITE: 0x00100000, DEV60: 0x00200000 },
    name(table, value)
    {
        return Object.keys(this[table]).find(k => this[table][k] === value) ||
               String(value);
    }
};

const Hardware = {
    boards: new Map(),   // port : carte
    now: 0,              // ms depuis l'allumage
    version: 0,          // change quand il faut redessiner
    log: [],
    full: 32767,         // niveau maximal, entier 16 bits signe

    // lampes dans l'ordre de light_signal.cpp
    lamps: ['RED', 'GREEN', 'WARN', 'WHITE', 'DEV60'],
    lamp_names: ['rouge', 'vert', 'jaune', 'blanc', 'double jaune'],

    fresh_switch()
    {
        const lamp = () => ({ level: 0, start: 0, time: 0, delay: 0,
                              want: false, blink: false, on: false });
        return ({ type: Packets.device.SWITCH, low: 18, high: 90, speed: 2,
                  angle: 90, state: 0, target: 0, wait: 0,
                  signals: [5, 4, 4].map(n => Array.from({ length: n },
                                                         lamp)) });
    },

    fresh_power: () => ({ type: Packets.device.POWER, level: 0,
                          occupied: false, sensors: [] }),

    // suit les cartes posees sur le plan
    sync()
    {
        const seen = new Set();
        for (const e of Ports.boards())
        {
            const motor = Ports.kind(e) === 'motor';
            let board = this.boards.get(e.port);
            if (board?.id !== e.id)
            {
                // une carte garde son etat si seul son port change
                board = [...this.boards.values()].find(b => b.id === e.id) ||
                    (motor ? this.fresh_switch() : this.fresh_power());
            }
            Object.assign(board, { id: e.id, piece: motor ? e.piece : null });
            if (!motor)
                board.room = Model.def(e.ref).sensors ?? 32;
            seen.add([e.port, board]);
        }
        this.boards = new Map(seen);
        this.version++;
    },

    // etat au demarrage : moteurs en PLUS, tout eteint
    reset()
    {
        this.boards.clear();
        this.now = 0;
        this.log.length = 0;
        this.sync();
    },

    note(text, level = 'info')
    {
        this.log.push({ ms: this.now, text, level });
        if (this.log.length > 300) this.log.splice(0, 100);
        App.emit('log');
    },

    // ---- ordres, comme Device::order() ----

    order(port, type, value = 0, source = '')
    {
        const { order: O, status: S } = Packets;
        const result = this.execute(port, type, value >>> 0);
        const extra = type === O.SET_POWER_LEVEL ? ` ${(value << 16) >> 16}`
            : type === O.CHANGE_LIGHT ? ` feu ${value >>> 24}, ` +
                (this.lamps.filter(n => value & Packets.light[n])
                    .join(' + ') || 'éteint')
            : type > O.MOVE_MINUS ? ` ${value}` : '';
        const bad = result !== S.OK && result !== S.IDLE;
        this.note(`${source}port ${port} : ${Packets.name('order', type)}` +
            `${extra} → ${Packets.name('status', result)}`,
            bad ? 'warn' : 'info');
        this.version++;
        return result;
    },

    execute(port, type, value)
    {
        const { order: O, status: S, device: D } = Packets;
        const b = this.boards.get(port);
        if (!b) return S.ERROR;
        if (b.type === D.POWER)
        {
            if (type !== O.SET_POWER_LEVEL) return S.UNKNOWN_COMMAND_ERROR;
            b.level = (value << 16) >> 16;
            return S.OK;
        }
        switch (type)
        {
        case O.MOVE_PLUS:
        case O.MOVE_MINUS:
            if (b.state === 2) return S.INVALID_ERROR;
            if (b.state === type) return S.IDLE;
            b.target = type;
            return S.OK;
        case O.SET_MOTOR_BOUNDS:
        {
            const low = value & 0xff, high = (value >>> 8) & 0xff;
            if (low >= high) return S.INVALID_ERROR;
            Object.assign(b, { low, high });
            return S.OK;
        }
        case O.SET_MOTOR_SPEED:
            if (!value) return S.INVALID_ERROR;
            b.speed = value;
            return S.OK;
        case O.CHANGE_LIGHT:
        {
            const lamps = b.signals[value >>> 24];
            if (!lamps) return S.INVALID_ERROR;
            lamps.forEach((lamp, i) =>
            {
                const want = !!(value & Packets.light[this.lamps[i]]);
                if (want && !lamp.want) lamp.delay = lamp.level ? 0 : 200;
                else if (!want) lamp.delay = 0;
                lamp.want = want;
                lamp.blink = i === 4 && want;
            });
            return S.OK;
        }
        default: return S.UNKNOWN_COMMAND_ERROR;
        }
    },

    // ---- questions, comme Device::fetch() ----

    fetch(port, type, value = 0)
    {
        const { fetch: F, info: I, device: D } = Packets;
        const b = this.boards.get(port);
        const seen = train => train ? I.HAVE_TRAIN : I.NO_TRAIN;
        if (b?.type === D.SWITCH && type === F.RAIL_SWITCH_STATUS)
            return b.state;
        if (b?.type === D.POWER && type === F.POWER_DETECTOR)
            return seen(b.occupied);
        if (b?.type === D.POWER && type === F.INFARED_DETECTOR &&
            value < b.room) return seen(b.sensors[value]);
        return I.ERROR;
    },

    // ---- temps ----

    step(ms)
    {
        this.flash = Math.max(100, App.state.settings.flash_period);
        const until = this.now + ms;
        for (; this.now + 10 <= until; this.now += 10)
            for (const b of this.boards.values())
            {
                if (b.type !== Packets.device.SWITCH) continue;
                for (const lamps of b.signals)
                    for (const lamp of lamps) this.heat(lamp);
                if (!((this.now + 10) % 50)) this.turn(b);
            }
    },

    // Motor::Update(), 20 fois par seconde
    turn(b)
    {
        if (b.state === b.target) return;
        b.angle += b.target === 0 ? b.speed : -b.speed;
        const old = b.state;
        if (b.angle <= b.low || b.angle >= b.high)
        {
            b.angle = Math.max(b.low, Math.min(b.high, b.angle));
            b.state = b.target;
        }
        else b.state = 2;
        if (old !== b.state) this.version++;
    },

    // LightSignal::Update(), 100 fois par seconde ; niveau de 0 a 1
    heat(lamp)
    {
        if (!lamp.want && !lamp.level && !lamp.on) return;
        lamp.delay = Math.max(0, lamp.delay - 10);
        const on = lamp.want && !lamp.delay &&
            (!lamp.blink || this.now % this.flash < this.flash / 2);
        if (!on && lamp.on) Object.assign(lamp, { start: lamp.level,
                                                  time: 0 });
        lamp.on = on;
        const old = lamp.level;
        if (on)
        {
            const step = (1 - old) * 0.1;
            lamp.level = step > 0.004 ? old + step : 1;
        }
        else
        {
            lamp.time += 10;
            lamp.level = lamp.time >= 500 ? 0
                : lamp.start * (500 - lamp.time) / 500 * 150 /
                  (150 + lamp.time);
        }
        if (old !== lamp.level) this.version++;
    },

    // ---- lecture par le plan et la 3D ----

    board_of(id)
    {
        return [...this.boards.values()].find(b => b.id === id);
    },

    // aiguille droite ? selon le servo, puis le boitier manuel
    is_straight(piece)
    {
        const b = [...this.boards.values()].find(o => o.piece === piece);
        if (b) return b.angle >= (b.low + b.high) / 2;
        return !Model.drive_of(piece)?.minus;
    },

    // les cinq niveaux de lampe d'un feu pose
    lights(e)
    {
        const b = this.board_of(App.report.wiring.host.get(e.id));
        return b?.signals?.[e.channel]?.map(l => l.level) || [];
    }
};
