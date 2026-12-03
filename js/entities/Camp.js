import { OBJ } from '../world/objects.js';

let NEXT_CAMP = 1;

// Campement : un feu de camp autour duquel des villageois d'un même peuple vivent,
// rapportent leurs ressources et font naître leurs enfants.
// C'est la graine d'un futur village (étape 4 : villages et royaumes).
export class Camp {
  constructor(type, tx, ty, founder) {
    this.id = NEXT_CAMP++;
    this.type = type;
    this.faction = type.faction;
    this.tx = tx;
    this.ty = ty;
    this.x = tx + 0.5;
    this.y = ty + 0.5;
    this.name = `Camp de ${founder.name}`;
    this.stock = { wood: 0, stone: 0, iron: 0, gold: 0, food: 6 };
    this.members = new Set();
    this.piles = {};        // ressource -> case du tas { tx, ty }
    this.cap = 12;          // population maximale (les maisons l'augmenteront)
    this.built = 0;         // travail des bâtisseurs (servira aux constructions)
  }

  get population() { let n = 0; for (const u of this.members) if (u.alive || u.ko) n++; return n; }

  // Où se tient-on pour déposer : à côté du feu.
  dropPoint() { return { x: this.x + 0.9, y: this.y + 0.9 }; }

  // Pose le feu de camp, et les tas à côté au fil des dépôts.
  place(world) { world.setObj(this.tx, this.ty, OBJ.campfire); }

  deposit(world, res, n) {
    this.stock[res] = (this.stock[res] || 0) + n;
    const pileFor = { wood: 'woodpile', stone: 'stonepile', iron: 'stonepile', gold: 'stonepile', food: 'foodpile' }[res];
    if (!pileFor || this.piles[pileFor]) return;
    // première fois : on pose le tas sur une case libre autour du feu
    const spots = [[1, 0], [0, 1], [-1, 0], [0, -1], [1, -1], [-1, 1], [1, 1], [-1, -1]];
    for (const [dx, dy] of spots) {
      const tx = this.tx + dx, ty = this.ty + dy;
      if (tx < 0 || ty < 0 || tx >= world.w || ty >= world.h) continue;
      if (!world.walkable(tx + 0.5, ty + 0.5) || world.obj(tx, ty)) continue;
      if (Object.values(this.piles).some((p) => p.tx === tx && p.ty === ty)) continue;
      world.setObj(tx, ty, OBJ[pileFor]);
      this.piles[pileFor] = { tx, ty };
      return;
    }
  }
}
