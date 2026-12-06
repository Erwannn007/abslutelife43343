// Navire : transporte des colons, des marchands ou une armée d'une île à l'autre
// (systems/Navy.js). Comme les animaux, il se dessine comme une unité (gfx, anim, dir,
// frame, sx, sy) et se trie avec elles dans la scène. Les navires ne sont pas sauvegardés :
// au chargement, les passagers sont remis à terre.
import { MODELS } from '../render/models/index.js';
import { animMeta, frameAt } from '../render/sprites/SpriteCache.js';
import { dir8 } from '../render/iso.js';

const LOOKS = new Map();
let NEXT_ID = 1;

export const BOAT_KINDS = {
  war: { name: 'Navire de guerre', hp: 160 },
  trade: { name: 'Navire marchand', hp: 90 },
  colony: { name: 'Navire de colons', hp: 90 },
};

export class Boat {
  constructor(x, y, trip, kingdom, faction, banner) {
    this.id = NEXT_ID++;
    this.x = x; this.y = y; this.z = 0;
    this.trip = trip;            // { key, ex, ey, ew, lx, ly, lw, … } (Navy.trip)
    this.kingdom = kingdom;      // royaume à qui il appartient (null : sans royaume)
    this.faction = faction;
    this.banner = banner;        // rampe hex de la voile
    this.passengers = [];
    this.path = [];
    this.state = 'dock';         // dock (attend ses passagers) | sail | back | sink
    this.wait = 0;               // départ quand l'attente est finie
    this.idleT = 0;              // à quai sans personne : il finit par être démonté
    this.alive = true;
    this.flash = 0;
    this.dir = (Math.random() * 8) | 0;
    this.anim = 'idle'; this.animTime = Math.random() * 2; this.animSpeed = 1; this.frame = 0;
    this.setKind('colony');
  }

  get boat() { return true; }
  get sx() { return (this.x - this.y) * 16; }
  get sy() { return (this.x + this.y) * 8 + 3; }
  get name() { return BOAT_KINDS[this.kind].name; }

  // usage : voile, cargaison et solidité de la coque
  // cannon : canons de fer aux bords (navires de guerre d'un royaume qui a la poudre)
  setKind(kind, cannon = this.cannon) {
    this.kind = kind;
    this.cannon = !!cannon && kind === 'war';
    const key = `boat|${kind}|${this.banner.join()}|${this.cannon ? 1 : 0}`;
    let look = LOOKS.get(key);
    if (!look) { look = MODELS.boat.boatLook({ kind, banner: this.banner, cannon: this.cannon }); LOOKS.set(key, look); }
    this.gfx = { model: 'boat', look, key, scale: look.scale };
    const r = this.maxHp ? this.hp / this.maxHp : 1;
    this.maxHp = BOAT_KINDS[kind].hp;
    this.hp = Math.max(1, Math.round(this.maxHp * r));
  }

  setAnim(name, restart = false) {
    if (this.anim === name && !restart) return;
    this.anim = name; this.animTime = 0; this.frame = 0;
  }

  face(dx, dy) { if (dx || dy) this.dir = dir8(dx, dy); }

  tick(dt) {
    if (this.flash > 0) this.flash -= dt;
    const meta = animMeta('boat', this.anim);
    this.animTime += dt * this.animSpeed;
    const f = frameAt(meta, this.animTime);
    this.frame = f.index;
    return f.done;
  }
}
