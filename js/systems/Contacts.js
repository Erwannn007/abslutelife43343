import { rand, pick } from '../core/rng.js';

// Connaissance des royaumes : on ne se fait la guerre, on ne s'allie, on ne commerce au loin
// qu'avec ceux que l'on connaît. Un royaume en découvre un autre :
//  - par la frontière : deux villages voisins sur la même île finissent par se rencontrer ;
//  - par ses explorateurs : un villageois part au loin (en navire si le royaume a un port),
//    passe de lieu en lieu et rapporte les royaumes qu'il a vus ;
//  - par le commerce : un marchand qui vend chez un inconnu les fait se connaître, et rapporte
//    parfois des récits sur les royaumes que ses clients connaissent (rumeurs) ;
//  - par les émissaires : un royaume envoie un ambassadeur à ceux qu'il connaît ; l'autre
//    apprend ainsi son existence, l'opinion monte, et l'émissaire peut proposer une alliance
//    ou la paix.
// k.known : Set des royaumes connus (sauvegardé). La connaissance n'est pas forcément
// réciproque (une rumeur), mais toute rencontre l'est.
const EXPLORE_TIME = 150;  // durée d'une expédition (s de jeu)
const ENVOY_TIME = 140;
const SIGHT = 9;           // un explorateur voit un village à cette distance

export class Contacts {
  constructor(game) {
    this.game = game;
    game.bus.on('newYear', () => this.year());
  }

  knows(a, b) { return !!(a && b && (a === b || (a.known && a.known.has(b)))); }
  // une relation existe dès que l'un des deux connaît l'autre
  linked(a, b) { return this.knows(a, b) || this.knows(b, a); }

  // a apprend l'existence de b (how : border, explorer, trade, rumor, envoy)
  learn(a, b, how, u = null, quiet = false) {
    if (!a || !b || a === b || a.fallen || b.fallen || this.knows(a, b)) return false;
    (a.known || (a.known = new Set())).add(b);
    if (!quiet) this.game.bus.emit('realm', { kind: 'contact', k: a, other: b, how, u });
    return true;
  }

  // rencontre réciproque (une seule annonce dans la chronique)
  meet(a, b, how, u = null) {
    const x = this.learn(a, b, how, u, true), y = this.learn(b, a, how, u, true);
    if (x || y) this.game.bus.emit('realm', { kind: 'contact', k: a, other: b, how, u, both: true });
    return x || y;
  }

  // ---------------------------------------------------------------- chaque année
  year() {
    const g = this.game, ks = g.kingdoms.alive, N = g.navy;
    // frontières : des villages proches sur la même île se rencontrent
    for (let i = 0; i < ks.length; i++) for (let j = i + 1; j < ks.length; j++) {
      const a = ks[i], b = ks[j];
      if (this.knows(a, b) && this.knows(b, a)) continue;
      let near = false;
      for (const s of a.settlements) {
        for (const t of b.settlements) {
          if (Math.hypot(s.x - t.x, s.y - t.y) < s.radius + t.radius + 14 && N.isleAt(s.x, s.y) === N.isleAt(t.x, t.y)) { near = true; break; }
        }
        if (near) break;
      }
      if (near) this.meet(a, b, 'border');
    }
    for (const k of ks) {
      if (!k.capital || k.capital.dead) continue;
      const busy = (kind) => k.members().some((m) => m.mission && m.mission.kind === kind);
      // un explorateur part de temps en temps (plus souvent s'il reste des royaumes inconnus)
      const unknown = ks.some((o) => o !== k && !this.knows(k, o));
      if (!busy('explore') && k.capital.population >= 6 && Math.random() < (unknown ? 0.55 : 0.15)) this.sendExplorer(k);
      // un émissaire vers un royaume connu, pas visité depuis longtemps
      if (!busy('envoy') && k.capital.population >= 6 && Math.random() < 0.5) {
        const Y = g.clock.year;
        const cand = [...(k.known || [])].filter((o) => !o.fallen && o.capital && !o.capital.dead && (Y - (g.diplomacy.rel(k, o).envoyY ?? -99)) >= 3);
        if (cand.length) this.sendEnvoy(k, pick(cand));
      }
    }
  }

  // un adulte du village capital, qui n'est ni le souverain, ni le chef, ni le dernier bâtisseur
  volunteer(k) {
    const c = k.capital, all = [...c.members].filter((m) => m.alive && m.role === 'civilian' && m.ageGroup === 'adult' && !m.slave && !m.mission && !m.runTo && m !== k.king && m !== c.chief && m.job !== 'merchant' && !m.load);
    const builders = all.filter((m) => m.job === 'builder').length;
    const ok = all.filter((m) => m.job !== 'builder' || builders > 1);
    if (!ok.length) return null;
    // les curieux et les audacieux d'abord
    return ok.sort((a, b) => (b.persona.traits.includes('brave') ? 1 : 0) - (a.persona.traits.includes('brave') ? 1 : 0) + Math.random() - 0.5)[0];
  }

  sendExplorer(k) {
    const u = this.volunteer(k);
    if (!u) return;
    const stop = this.waypoint(k, u);
    if (!stop) return;
    this.game.work.release(u);
    u.mission = { kind: 'explore', k, x: stop.x, y: stop.y, t: EXPLORE_TIME, stops: 0, leg: 'go', found: 0 };
    this.game.bus.emit('realm', { kind: 'explorer', k, u });
  }

  // Prochaine étape d'un explorateur : souvent sur les traces d'un royaume inconnu (fumées,
  // chemins, récits), sinon un lieu au hasard au loin ; au-delà de la mer s'il y a un port.
  waypoint(k, u) {
    const g = this.game, W = g.world, N = g.navy, home = N.isleAt(u.x, u.y);
    const reach = (x, y) => { const i = N.isleAt(x, y); return i && (i === home || N.canSail(k, home, x, y)); };
    if (Math.random() < 0.55) {
      const camps = g.camps.filter((c) => !c.dead && c.kingdom && c.kingdom !== k && !this.knows(k, c.kingdom) && reach(c.x, c.y));
      if (camps.length) { const c = pick(camps); return { x: c.x + rand(-4, 4), y: c.y + rand(-4, 4) }; }
    }
    for (let i = 0; i < 40; i++) {
      const a = rand(0, Math.PI * 2), d = rand(20, 70), x = u.x + Math.cos(a) * d, y = u.y + Math.sin(a) * d;
      if (x < 2 || y < 2 || x >= W.w - 2 || y >= W.h - 2 || !W.walkable(x, y) || !reach(x, y)) continue;
      return { x, y };
    }
    // petite île, pas de port : il longe les côtes de son île
    const coast = N.coast.get(home);
    if (coast && coast.length) {
      for (let i = 0; i < 12; i++) {
        const c = pick(coast), x = (c.i % W.w) + 0.5, y = Math.floor(c.i / W.w) + 0.5;
        if (Math.hypot(x - u.x, y - u.y) > 6 && W.walkable(x, y)) return { x, y };
      }
    }
    return null;
  }

  sendEnvoy(k, o) {
    const u = this.volunteer(k);
    if (!u) return;
    const N = this.game.navy, home = N.isleAt(u.x, u.y), c = o.capital;
    if (N.isleAt(c.x, c.y) !== home && !N.canSail(k, home, c.x, c.y)) return; // pas de port : pas d'ambassade au-delà de la mer
    this.game.work.release(u);
    this.game.diplomacy.rel(k, o).envoyY = this.game.clock.year;
    u.mission = { kind: 'envoy', k, to: o, x: c.x, y: c.y, t: ENVOY_TIME, leg: 'go' };
    this.game.bus.emit('realm', { kind: 'envoy_go', k, other: o, u });
  }

  // ---------------------------------------------------------------- en route (AISystem)
  step(u, dt) {
    const g = this.game, M = u.mission, k = M.k;
    M.t -= dt;
    if (!u.home || u.home.dead || !k || k.fallen || M.t < -60) { this.done(u); return; }
    // l'explorateur regarde autour de lui (une fois par seconde)
    if (M.kind === 'explore' && (u._seeT = (u._seeT || 0) - dt) <= 0) {
      u._seeT = 1;
      for (const c of g.camps) {
        if (c.dead || !c.kingdom || c.kingdom === k || this.knows(k, c.kingdom)) continue;
        if (Math.hypot(c.x - u.x, c.y - u.y) > SIGHT + c.radius) continue;
        // il est vu, lui aussi : la rencontre est réciproque
        if (this.meet(k, c.kingdom, 'explorer', u)) { M.found++; g.effects.text(u.sx, u.sy - 40, `${c.kingdom.name} !`, '#bfe3ff', true); }
      }
    }
    const arrived = g.work.goTo(u, M.x, M.y, M.kind === 'envoy' ? 2.2 : 1.6) || (u.noPath && Math.hypot(M.x - u.x, M.y - u.y) > 3);
    if (!arrived && M.t > 0) return;
    if (M.leg === 'back') { this.done(u); return; }
    if (M.kind === 'envoy' && M.t > 0) this.embassy(u, M);
    if (M.kind === 'explore' && M.t > 0 && M.stops < 2) {
      const s = this.waypoint(k, u);
      if (s) { M.stops++; M.x = s.x; M.y = s.y; u.noPath = false; return; }
    }
    // retour au village
    if (M.kind === 'explore' && !M.told) { M.told = true; g.bus.emit('realm', { kind: 'explored', k, u, n: M.found }); }
    const p = u.home.dropPoint(g.world, u);
    M.leg = 'back'; M.x = p.x; M.y = p.y; M.t = Math.max(M.t, 60); u.noPath = false;
  }

  // L'émissaire est reçu : on se connaît désormais, l'opinion monte ; il propose la paix
  // (en guerre) ou une alliance (bonne entente).
  embassy(u, M) {
    const g = this.game, a = M.k, b = M.to, D = g.diplomacy;
    if (!b || b.fallen) return;
    this.meet(a, b, 'envoy', u);
    const r = D.rel(a, b);
    r.opinion = Math.min(100, r.opinion + (a.faction === b.faction ? 14 : 9));
    let result = 'welcome';
    if (r.state === 'war') {
      const years = g.clock.year - r.since;
      if (years >= 1 && Math.random() < 0.3 + Math.min(0.4, r.losses * 0.03)) { D.peace(r); result = 'peace'; }
      else result = 'refused';
    } else if (r.state === 'peace' && r.opinion > 30 && Math.random() < 0.35) {
      r.state = 'alliance'; r.since = g.clock.year; result = 'alliance';
      D.emit('alliance', { a, b });
    } else if (r.opinion < -40 && Math.random() < 0.25) result = 'insult';
    if (result === 'insult') r.opinion = Math.max(-100, r.opinion - 15);
    g.effects.text(u.sx, u.sy - 40, result === 'peace' ? 'Paix !' : result === 'alliance' ? 'Alliance !' : result === 'refused' ? 'Refusé' : result === 'insult' ? 'Outrage !' : 'Bienvenue', '#ffe07a', true);
    g.bus.emit('realm', { kind: 'envoy', k: a, other: b, u, result });
  }

  done(u) {
    u.mission = null;
    u.noPath = false;
  }

  // ---------------------------------------------------------------- commerce
  // Un marchand de a vend chez b : les deux royaumes se connaissent ; parfois il rapporte
  // le récit d'un royaume que b connaît et que a ignore.
  traded(a, b, u) {
    if (!a || !b || a === b) return;
    this.meet(a, b, 'trade', u);
    if (Math.random() < 0.3) {
      const others = [...(b.known || [])].filter((o) => o !== a && !o.fallen && !this.knows(a, o));
      if (others.length) this.learn(a, pick(others), 'rumor', u);
    }
  }
}
