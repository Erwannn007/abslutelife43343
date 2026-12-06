import { UNIT_TYPES } from '../entities/unitTypes.js';
import { Unit } from '../entities/Unit.js';

// Dons propres à certains peuples (ceux des sprites plats) :
//  - morts-vivants : ne naissent pas (FERTILITY 0) ; ceux qu'ils tuent se relèvent parmi eux ;
//  - démons : se régénèrent la nuit, brûlent au soleil (sans cycle jour / nuit : rien).
// Un passage toutes les 0,5 s sur les individus de ces peuples (aucune boucle par individu).
const STEP = 0.5;
const RAISE_DELAY = 2.5;   // secondes avant que le cadavre se relève
const RAISE_MAX = 40;      // relevés en attente au plus

export class Peoples {
  constructor(game) {
    this.game = game;
    this.t = 0;
    this.raising = [];     // { u (cadavre), by (camp), t }
    game.bus.on('death', (e) => this.onDeath(e));
  }

  reset() { this.raising.length = 0; }

  onDeath({ victim, killer }) {
    if (!killer || !victim || victim.species || killer.type.id !== 'undead' || victim.type.id === 'undead') return;
    const home = killer.home && !killer.home.dead ? killer.home : null;
    if (!home || this.raising.length >= RAISE_MAX) return;
    // plus le mort-vivant est puissant (nécromancien, liche), plus le mort se relève sûrement
    if (Math.random() > 0.3 + killer.level * 0.08) return;
    this.raising.push({ u: victim, by: home, t: RAISE_DELAY });
  }

  update(dt) {
    const g = this.game;
    for (let i = this.raising.length - 1; i >= 0; i--) {
      const r = this.raising[i];
      if ((r.t -= dt) > 0) continue;
      this.raising.splice(i, 1);
      if (!r.u.remove && !r.u.alive && !r.by.dead) this.raise(r.u, r.by);
    }
    if ((this.t += dt) < STEP) return;
    const step = this.t;
    this.t = 0;
    const clock = g.clock;
    if (!clock.dayNight) return;
    const night = clock.isNight, fx = g.effects;
    for (const u of g.units) {
      if (!u.alive || u.type.id !== 'demon' || u.aboard) continue;
      if (night) {
        if (u.hp < u.maxHp) {
          u.hp = Math.min(u.maxHp, u.hp + u.maxHp * 0.03 * step);
          if (Math.random() < 0.25) fx.sparkle(u.sx, u.sy - 6, ['#ff6a50', '#d02030'], 3);
        }
      } else if (u.hp > u.maxHp * 0.35) {
        // le soleil les ronge, sans les achever : ils attendent la nuit
        u.hp -= u.maxHp * 0.01 * step;
        if (Math.random() < 0.3) fx.ember(u.sx, u.sy - 10, '#ffb347');
      }
    }
  }

  // Le cadavre se relève en squelette au service du village du nécromancien.
  raise(corpse, camp) {
    const g = this.game, type = UNIT_TYPES.undead;
    const u = new Unit(type, corpse.x, corpse.y, Math.max(1, Math.min(3, corpse.level || 1)), { sex: corpse.persona && corpse.persona.sex });
    u.gz = g.world.groundZ(u.x, u.y);
    u.home = camp;
    camp.members.add(u);
    g.kingdoms.giveClan(u);
    g.units.push(u);
    corpse.remove = true;
    g.effects.ring(u.sx || (u.x - u.y) * 16, u.sy || (u.x + u.y) * 8, 18, '#4ae08a', 0.6);
    g.effects.text((u.x - u.y) * 16, (u.x + u.y) * 8 - 30, 'Se relève !', '#7affb0');
    g.bus.emit('spawn', u);
    g.bus.emit('life', { kind: 'raised', u, c: camp, from: corpse });
  }
}
