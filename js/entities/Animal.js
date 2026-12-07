// Animaux : sauvages (troupeaux, meutes) ou domestiques (rattachés à une colonie).
// Ce ne sont pas des Unit : ils ont leur propre système (systems/Fauna.js), mais se dessinent
// comme elles (gfx, anim, dir, frame, sx, sy) et sont triés avec elles dans la scène.
import { MODELS } from '../render/models/index.js';
import { animMeta, frameAt } from '../render/sprites/SpriteCache.js';
import { dir8 } from '../render/iso.js';

// Registre des espèces. Vitesses en cases par seconde ; shy = distance de fuite devant les gens ;
// game = gibier (chasseurs) ; tamable = se dresse (bergers) ; predator = dégâts de la morsure ;
// herd = taille des troupeaux sauvages ; life = espérance de vie (ans) ; litter = petits par portée ;
// product = ce que l'animal donne au berger (lait, œufs, laine), tous les `every` secondes.
export const SPECIES = {
  deer: { names: ['Cerf', 'Biche', 'Faon'], plural: 'cerfs', hp: 30, speed: 1.3, run: 4.4, shy: 5, game: true, herd: [3, 6], biomes: ['forest', 'meadow'], life: [10, 16], meat: 6, shadow: 1, litter: 1 },
  boar: { names: ['Sanglier', 'Laie', 'Marcassin'], plural: 'sangliers', hp: 48, speed: 1.1, run: 3.8, shy: 3.5, game: true, fierce: 5, herd: [2, 5], biomes: ['forest'], life: [9, 14], meat: 6, shadow: 0.9, litter: 3 },
  wolf: { names: ['Loup', 'Louve', 'Louveteau'], plural: 'loups', hp: 40, speed: 1.4, run: 4.6, shy: 3, predator: 7, herd: [2, 4], biomes: ['forest', 'stone'], life: [9, 14], meat: 2, shadow: 0.85, litter: 2, tameTo: 'dog' },
  dog: { names: ['Chien', 'Chienne', 'Chiot'], plural: 'chiens', hp: 42, speed: 1.6, run: 4.8, predator: 6, life: [11, 16], meat: 2, shadow: 0.8, litter: 2, domestic: true, max: 2 },
  sheep: { names: ['Bélier', 'Brebis', 'Agneau'], plural: 'moutons', hp: 22, speed: 0.9, run: 3.2, shy: 2.2, tamable: true, herd: [3, 7], biomes: ['meadow', 'stone', 'grass'], life: [9, 13], meat: 4, shadow: 0.85, litter: 1, max: 6,
    product: { res: 'wool', n: 2, every: 45, label: 'laine' } },
  cow: { names: ['Taureau', 'Vache', 'Veau'], plural: 'vaches', hp: 55, speed: 0.8, run: 3, shy: 2, tamable: true, herd: [2, 5], biomes: ['meadow', 'grass'], life: [12, 18], meat: 8, shadow: 1.2, litter: 1, max: 5,
    product: { res: 'food', n: 3, every: 35, female: true, label: 'lait' } },
  horse: { names: ['Étalon', 'Jument', 'Poulain'], plural: 'chevaux', hp: 50, speed: 1.2, run: 5.2, shy: 3, tamable: true, herd: [3, 6], biomes: ['meadow', 'grass'], life: [14, 22], meat: 6, shadow: 1.25, litter: 1, max: 4 },
  chicken: { names: ['Coq', 'Poule', 'Poussin'], plural: 'poules', hp: 6, speed: 0.8, run: 2.6, shy: 1.6, tamable: true, herd: [3, 6], biomes: ['grass', 'meadow'], life: [5, 8], meat: 1, shadow: 0.4, litter: 3, max: 8,
    product: { res: 'food', n: 2, every: 25, female: true, label: 'œufs' } },
};

let NEXT_ID = 1;
export function reserveAnimalIds(max) { if (max >= NEXT_ID) NEXT_ID = max + 1; }

const LOOKS = new Map();

export class Animal {
  // o = { male, age, coat, seed, camp, herd }
  constructor(species, x, y, o = {}) {
    this.id = NEXT_ID++;
    this.species = species;
    this.x = x; this.y = y; this.z = 0; this.gz = 0;
    this.vx = 0; this.vy = 0;
    this.dir = (Math.random() * 8) | 0;
    this.male = o.male ?? Math.random() < 0.45;
    this.age = o.age ?? 1 + Math.random() * 5;
    this.coat = o.coat ?? ((Math.random() * 8) | 0);
    this.seed = o.seed ?? ((Math.random() * 997) | 0);
    this.camp = o.camp || null;       // colonie qui l'élève (null : sauvage)
    this.herd = o.herd || 0;          // troupeau ou meute sauvage
    this.life = o.life ?? this.S.life[0] + Math.random() * (this.S.life[1] - this.S.life[0]);
    this.alive = true;
    this.deadTime = 0;
    this.flash = 0;
    this.state = 'idle';
    this.stateT = Math.random() * 3;
    this.think = Math.random() * 0.5;
    this.variant = null;
    this.anim = 'idle'; this.animTime = Math.random() * 2; this.animSpeed = 1; this.frame = 0;
    this.refresh();
    this.hp = this.maxHp;
    // champs posés plus tard (Fauna, métiers, chevaux de selle, rendu) : déclarés ici pour que
    // toutes les bêtes gardent la même « forme » d'objet (lecture des champs bien plus rapide)
    this.hx = this.hy = this._gc = this.goal = this.progD = this.progT = this._stall = this._pathT =
    this._gx = this._gy = this._path = this.hunter = this.side = this.target = this.chaseT = this.fed =
    this.hitDone = this.foe = this.foeT = this.follow = this.still = this.heldUntil = this.calmBy =
    this.caravan = this.mountFor = this.mountT = this.ready = this.remove = this.rider = this._lk =
    this._lkG = this._lkV = this._fD = this._fG = this._fH = this._fK = this._fL = this._fM = this._fV =
    this._fl = undefined;
  }

  get S() { return SPECIES[this.species]; }
  get animal() { return true; }
  get young() { return this.age < 1; }
  get tame() { return !!this.camp; }
  get sx() { return (this.x - this.y) * 16; }
  get sy() { return (this.x + this.y) * 8 - this.gz; }
  get shadow() { return this.S.shadow * this.gfx.scale; }
  get name() { const n = this.S.names; return this.young ? n[2] : this.male ? n[0] : n[1]; }

  // apparence (robe, âge, sexe, harnais des bêtes domestiques) ; vie maximale selon l'âge
  refresh() {
    // clé réduite à ce qui se voit (robe, petit, sexe, harnais, marque) : peu de sprites à cuire
    const M = MODELS[this.species], young = this.young, coat = this.coat % (M.coats || 1);
    const male = M.sexed ? this.male : false, tame = M.harness ? !!this.camp : false, seed = M.seeded ? this.seed % 2 : 0;
    const key = `${this.species}|${coat}|${young ? 1 : 0}|${male ? 1 : 0}|${tame ? 1 : 0}|${seed}`;
    let look = LOOKS.get(key);
    if (!look) { look = M.animalLook({ coat, young, male, tame, seed }); LOOKS.set(key, look); }
    this.gfx = { model: this.species, look, key, scale: look.scale };
    const r = this.maxHp ? this.hp / this.maxHp : 1;
    this.maxHp = Math.round(this.S.hp * (young ? 0.45 : 1));
    this.hp = Math.max(1, Math.round(this.maxHp * r));
  }

  setAnim(name, restart = false) {
    if (this.anim === name && !restart) return;
    this.anim = name; this.animTime = 0; this.frame = 0;
  }

  face(dx, dy) { if (dx || dy) this.dir = dir8(dx, dy); }

  // image de l'animation ; renvoie true quand une animation « une fois » est finie
  tick(dt) {
    if (this.flash > 0) this.flash -= dt;
    const meta = animMeta(this.gfx.model, this.anim);
    this.animTime += dt * this.animSpeed;
    const f = frameAt(meta, this.animTime);
    this.frame = f.index;
    return f.done;
  }
}
