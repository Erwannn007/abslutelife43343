import { OBJ } from '../world/objects.js';
import { placeName } from './names.js';
import { TICK } from '../core/tick.js';

let NEXT_CAMP = 1;
export function reserveCampIds(max) { NEXT_CAMP = Math.max(NEXT_CAMP, max + 1); }

// Ce que coûte chaque bâtiment (pris dans le stock) et le travail des bâtisseurs.
export const BUILDINGS = {
  house: { name: 'Maison', cost: { wood: 8 }, work: 5, cap: 4 },             // du bois seulement : les villages poussent vite
  hall: { name: 'Grande salle', cost: { wood: 14, stone: 4 }, work: 10, cap: 6 },
  wall: { name: 'Rempart', cost: { wood: 2, stone: 1 }, work: 2, cap: 0 },
  gate: { name: 'Porte', cost: { wood: 4 }, work: 3, cap: 0 },
  market: { name: 'Marché', cost: { wood: 10, stone: 6 }, work: 7, cap: 0 },   // commerce (technique « Marché »)
  port: { name: 'Port', cost: { wood: 14, stone: 4 }, work: 8, cap: 0 },       // navires (systems/Navy.js)
};
const BASE_CAP = 8;

// Campement → village : un feu de camp autour duquel des villageois d'un même peuple vivent,
// rapportent leurs ressources et font naître leurs enfants. Les bâtisseurs y élèvent des
// maisons (qui logent plus de monde) puis une grande salle : le campement devient un village.
// Chaque colonie appartient à un royaume et règne sur un territoire autour d'elle.
export class Camp {
  constructor(type, tx, ty, founder) {
    this.id = NEXT_CAMP++;
    this.type = type;
    this.faction = type.faction;
    this.tx = tx;
    this.ty = ty;
    this.x = tx + 0.5;
    this.y = ty + 0.5;
    this.place = placeName(type.id);  // nom du lieu (le village le portera)
    this.founder = founder ? founder.name : '';
    this.stock = { wood: 0, stone: 0, iron: 0, gold: 0, food: 6 };
    this.members = new Set();
    this.piles = {};        // ressource -> case du tas { tx, ty }
    this.buildings = [];    // { kind, tx, ty }
    this.site = null;       // chantier en cours { kind, tx, ty, work, need }
    this.built = 0;         // travail des bâtisseurs
    this.kingdom = null;
    this.chief = null;      // chef du village (le souverain dans la capitale)
    this.walls = null;      // remparts { R, ring, hp, sealed, done } (systems/Kingdoms.js)
    this.siege = false;     // portes fermées : une armée ennemie est aux portes
    this.dead = false;
    // champs posés plus tard par les systèmes : déclarés ici, même « forme » d'objet pour tous
    this._in = this._inT = this._inK = this._pT = this._pN = this._pop = this._rT = this._rN = this._rP = this._vil = this._cap =
    this._bvT = this._bvN = this._r = this._ct = this.shores = this._herd = this._sex =
    this._horses = this.tamed = this._pillT = this._full = this._wolvesY = this._landed =
    this.streets = this.badSpots = this.routes = this.betrayed = this.raidCd = this._blocked =
    this.altar = this.priest = this.rite = this._riteT = undefined; // foi : autel, prêtre, rite en cours
  }

  // (gardés le temps d'un pas de simulation, ou jusqu'à ce qu'un bâtiment s'ajoute :
  //  lus des milliers de fois par pas par les soldats qui gardent le territoire)
  get isVillage() {
    if (this._bvT !== TICK.n || this._bvN !== this.buildings.length) this.cacheBuildings();
    return this._vil;
  }
  get name() { return this.isVillage ? this.place : `Camp de ${this.place}`; }
  count(kind) { let n = 0; for (const b of this.buildings) if (b.kind === kind) n++; return n; }
  get cap() {
    if (this._bvT !== TICK.n || this._bvN !== this.buildings.length) this.cacheBuildings();
    return this._cap;
  }
  cacheBuildings() {
    let vil = false, cap = BASE_CAP;
    for (const b of this.buildings) { if (b.kind === 'hall') vil = true; cap += BUILDINGS[b.kind].cap; }
    this._vil = vil; this._cap = cap; this._bvT = TICK.n; this._bvN = this.buildings.length;
  }
  // rayon du territoire (cases) : grandit avec les bâtiments
  get radius() {
    const pop = this.population;
    if (this._rT === TICK.n && this._rN === this.buildings.length && this._rP === pop) return this._r;
    this._rT = TICK.n; this._rN = this.buildings.length; this._rP = pop;
    return (this._r = Math.min(10, 3 + this.buildings.length * 0.6 + (this.isVillage ? 1.5 : 0) + Math.min(2, pop * 0.08)));
  }

  // habitants vivants (ou K.O.) ; recompté à chaque pas, ou quand quelqu'un arrive ou s'en va
  get population() {
    if (this._pT === TICK.n && this._pN === this.members.size) return this._pop;
    let n = 0;
    for (const u of this.members) if (u.alive || u.ko) n++;
    this._pT = TICK.n; this._pN = this.members.size;
    return (this._pop = n);
  }

  // Où se tient-on pour déposer : à côté du feu.
  // (le côté libre le plus proche de celui qui arrive : les tas et les maisons bouchent les autres)
  dropPoint(world, from) {
    let best = null;
    for (const [dx, dy] of [[0.9, 0.9], [0.9, 0], [0, 0.9], [-0.9, 0], [0, -0.9], [-0.9, 0.9], [0.9, -0.9], [-0.9, -0.9]]) {
      const x = this.x + dx, y = this.y + dy;
      if (world && !world.walkable(x, y)) continue;
      const d = from ? Math.hypot(x - from.x, y - from.y) : 0;
      if (!best || d < best.d) best = { x, y, d };
    }
    return best || { x: this.x + 0.9, y: this.y + 0.9 };
  }

  // Pose le feu de camp, et les tas à côté au fil des dépôts.
  settle(world) { world.setObj(this.tx, this.ty, OBJ.campfire); }

  canAfford(kind) {
    const c = BUILDINGS[kind].cost;
    return Object.entries(c).every(([r, n]) => (this.stock[r] || 0) >= n);
  }

  pay(kind) { for (const [r, n] of Object.entries(BUILDINGS[kind].cost)) this.stock[r] -= n; }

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
