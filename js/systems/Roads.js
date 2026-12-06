import { TRAIL, ROAD, BUILT } from '../world/World.js';

// Les routes naissent des passages (World.wear, appelé quand on marche) : sentier, puis chemin
// battu, puis route pavée sur les terres d'un royaume qui connaît les chaussées. Chaque année,
// l'herbe reprend un peu sur ce qu'on n'emprunte plus (une chaussée ne disparaît pas).
export class Roads {
  constructor(game) {
    this.game = game;
    game.bus.on('newYear', () => this.year());
  }

  year() {
    const g = this.game, w = g.world;
    if (!w) return;
    // villages d'une ancienne partie : on trace leurs rues une fois
    for (const c of g.camps) if (!c.dead && !c.streets) { c.streets = true; for (const b of c.buildings) if (b.kind !== 'wall' && b.kind !== 'gate') this.street(c, b.tx, b.ty); }
    const R = w.road, P = w.pave, n = R.length, paveBy = new Map();
    for (let i = 0; i < n; i++) {
      const v = R[i];
      if (!v) continue;
      const s0 = w.roadStage(i);
      let nv = v >= BUILT ? v : v - Math.max(3, Math.round(v * 0.15)); // une route tracée ne s'efface pas
      if (P[i] && nv < ROAD) nv = ROAD;
      R[i] = nv < 0 ? 0 : nv;
      // chaussées : le royaume de la case connaît la technique
      if (!P[i] && R[i] >= ROAD && w.owner[i]) {
        const own = w.owner[i];
        let ok = paveBy.get(own);
        if (ok == null) {
          const c = g.kingdoms.byId.get(own);
          ok = !!(c && !c.dead && g.tech.has(c.kingdom, 'roads'));
          paveBy.set(own, ok);
        }
        if (ok) P[i] = 1;
      }
      if (w.roadStage(i) !== s0) w.touch(i);
    }
  }

  // Rue d'un nouveau bâtiment jusqu'au feu du village.
  street(c, tx, ty) {
    const w = this.game.world, p = w.findPath(tx + 0.5, ty + 0.5, c.x, c.y, 900);
    if (p && p.length) w.layRoad(p.slice(0, -1));
  }

  // Route commerciale entre deux villages (tracée au deuxième voyage).
  link(a, b) {
    const w = this.game.world, p = w.findPath(a.x, a.y, b.x, b.y, 9000);
    if (p && p.length > 2) w.layRoad(p.slice(1, -1));
  }

  // nombre de cases de chaque palier (panneau des royaumes, statistiques)
  stats(k) {
    const g = this.game, w = g.world, out = [0, 0, 0, 0];
    for (let i = 0; i < w.road.length; i++) {
      if (w.road[i] < TRAIL) continue;
      const c = g.kingdoms.byId.get(w.owner[i]);
      if (k && (!c || c.kingdom !== k)) continue;
      out[w.roadStage(i)]++;
    }
    return out;
  }
}
