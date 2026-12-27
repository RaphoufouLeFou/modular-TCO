// Lames des aiguillages : position de 0 (droit) a 1 (devie) et forme.
// En marche pilotee elles suivent le servo de la carte, sinon le boitier
// manuel ou la voie prise par le dernier train.

const Points = {
    now: new Map(),      // rail : position affichee
    taken: new Map(),    // rail : voie prise en marche libre
    first: 12, last: 150, // debut et talon des lames, mm depuis la pointe
    gap: 8,              // ouverture de la lame ecartee, mm
    version: 0,

    list()
    {
        return App.state.pieces.filter(
            p => Model.def(p.ref).shape === 'turnout');
    },

    board(id)
    {
        return [...Hardware.boards.values()].find(b => b.piece === id);
    },

    goal(id)
    {
        if (Drive.on)
        {
            const b = this.board(id);
            if (b) return (b.high - b.angle) / (b.high - b.low);
        }
        else if (this.taken.has(id)) return this.taken.get(id);
        return Model.drive_of(id)?.minus ? 1 : 0;
    },

    // avance vers la position voulue ; renvoie true si une lame bouge
    step(dt)
    {
        let busy = false;
        for (const { id } of this.list())
        {
            const goal = this.goal(id), old = this.now.get(id) ?? goal;
            // le servo donne deja le mouvement exact
            const most = Drive.on && this.board(id) ? 1 : dt / 0.35;
            const next = old + Math.max(-most, Math.min(most, goal - old));
            if (next !== goal) busy = true;
            if (this.now.get(id) === next) continue;
            this.now.set(id, next);
            this.version++;
        }
        return busy;
    },

    at(id)
    {
        return this.now.get(id) ?? this.goal(id);
    },

    // les deux lames : chemin, cote du rail et decalage selon la position
    blades(shape)
    {
        const hand = Math.sign(shape.paths[1].k);
        return [
            { path: shape.paths[0], side: hand,
              shift: t => -hand * this.gap * t },
            { path: shape.paths[1], side: -hand,
              shift: t => hand * this.gap * (1 - t) }
        ];
    },

    // decalage a s mm de la pointe : la lame pivote sur son talon
    bend(shift, s)
    {
        return shift * Math.max(0, (this.last - s) / (this.last - this.first));
    }
};
