import { rand, pick } from '../core/rng.js';
import { MOVES } from './moves.js';
import { renownTier } from './Nemesis.js';

// Cerveau des soldats. Chacun se bat selon son tempérament :
//  - lâche : fuit quand il est blessé ou débordé, revient une fois remis
//  - prudent : recule après chaque coup et attend sa recharge
//  - sanguinaire : s'acharne sur les plus faibles ; enragé : poursuit celui qui l'a frappé
//  - courageux : ne fuit jamais ; calme : ne fuit qu'au tout dernier moment
// Puis il choisit un coup selon son niveau (coups débloqués, recharges, ennemis autour).
export class AISystem {
  constructor(game) { this.game = game; this.qa = []; this.qb = []; this.qc = []; this.frame = 0; }

  // un esclave n'est la cible de personne (ses maîtres le gardent, les siens veulent le libérer)
  // (sauf l'esclave qu'on envoie en première ligne : lui, on le frappe)
  // (et jamais l'être aimé en secret, même dans le camp d'en face)
  isEnemy(u, o) { return o.alive && !o.escaping && !(o.slave && !o.front) && o !== u && o !== u.forbidden && o.z <= 0 && this.game.diplomacy.hostile(u, o); }

  findEnemy(u) {
    const T = u.temper;
    // vengeance : l'ennemi juré passe avant tout, où qu'il soit (sur la même île : la mer
    // ne se franchit qu'en navire, avec une campagne)
    const N = this.game.navy, isle = N.isleAt(u.x, u.y);
    const reach = (o) => o.alive && !o.aboard && (!isle || N.isleAt(o.x, o.y) === isle);
    if (u.nemesis && reach(u.nemesis) && !u.nemesis.escaping && !u.nemesis.remove) return u.nemesis;
    if (T.vengeful && u.lastAttacker && reach(u.lastAttacker)) return u.lastAttacker;
    if (u.duel && reach(u.duel)) return u.duel; // duel pour le trône
    const home = u.home, grid = this.game.grid;
    // on ne regarde que là où un ennemi peut compter (grille spatiale) : autour du village
    // visé pour une chasse, dans un rayon de 10 à 12 cases sinon ; seul un soldat sans village
    // regarde plus loin (32 cases), et seulement s'il ne trouve personne près de lui
    let pool;
    if (u.raid) {
      const tg = u.raid.target;
      pool = grid.query(tg.x, tg.y, tg.radius + 4, this.qa);
      for (const o of grid.query(u.x, u.y, 4, this.qb)) pool.push(o);
      if (u.lastAttacker) pool.push(u.lastAttacker);
    } else if (home && !home.dead && home.kingdom && !u.rebel) {
      // garde d'un village : seuls comptent les intrus sur son territoire (liste faite une fois
      // pour tout le village, au lieu que chaque garde passe tout le village en revue) et qui
      // l'a frappé ; les haines personnelles (ennemi juré, duel) sont vues plus haut
      const L = this.intruders(home), qa = this.qa;
      qa.length = 0;
      for (let i = 0; i < L.length; i++) qa.push(L[i]);
      if (u.lastAttacker) qa.push(u.lastAttacker);
      return this.pickEnemy(u, qa);
    } else {
      // d'abord tout près : un ennemi à moins de r1 bat forcément ceux qui sont plus loin
      // (score = distance, sauf le sanguinaire qui regarde jusqu'à 7 cases)
      const r1 = T.targetWeak ? 7 : 4;
      const near = this.pickEnemy(u, grid.query(u.x, u.y, r1, this.qa));
      if (near && this.bestScore <= r1) return near;
      pool = grid.query(u.x, u.y, u.rebel ? 12 : home ? 10 : 12, this.qa);
    }
    let best = this.pickEnemy(u, pool);
    if (!best && !u.raid && !u.rebel && !home && !u.band) best = this.pickEnemy(u, grid.query(u.x, u.y, 32, this.qa)); // (jamais tout le monde)
    return best;
  }

  // Étrangers sur le territoire d'un village (hors de son royaume), revus quatre fois par seconde.
  intruders(c) {
    const now = this.game.time;
    if (c._inT > now && c._inK === c.kingdom) return c._in;
    const L = c._in || (c._in = []), k = c.kingdom, R = c.radius + 2, D = this.game.diplomacy;
    L.length = 0;
    const near = this.game.grid.query(c.x, c.y, R, this.qc);
    for (let i = 0; i < near.length; i++) {
      const o = near[i];
      if (!o.alive || D.kOf(o) === k) continue;
      const ex = o.x - c.x, ey = o.y - c.y;
      if (ex * ex + ey * ey <= R * R) L.push(o);
    }
    c._inT = now + 0.25;
    c._inK = k;
    return L;
  }

  pickEnemy(u, pool) {
    const T = u.temper, home = u.home, N = this.game.navy, W = this.game.world, isle = N.isleAt(u.x, u.y);
    let best = null, bestScore = Infinity;
    // les filtres de distance (peu coûteux) passent avant la question « est-ce un ennemi ? »
    // (diplomatie), et le rayon du territoire n'est lu qu'une fois
    const tg = u.raid ? u.raid.target : null, last = u.lastAttacker;
    const tgR = tg ? tg.radius + 4 : 0, guard = !tg && !u.rebel && home && !home.dead, homeR = guard ? home.radius + 2 : 0;
    for (let i = 0; i < pool.length; i++) {
      const o = pool[i];
      if (!o.alive || o === u || o.aboard) continue;
      const ddx = o.x - u.x, ddy = o.y - u.y, d = Math.sqrt(ddx * ddx + ddy * ddy);
      // un soldat qui a un village le défend : il ne frappe que les intrus sur son territoire
      // ou qui l'attaquent
      if (tg) {
        // campagne ou chasse : on ne s'intéresse qu'aux gens du village visé (et à qui nous attaque)
        if (o !== last && d > 4) { const ex = o.x - tg.x, ey = o.y - tg.y; if (ex * ex + ey * ey > tgR * tgR) continue; }
      } else if (u.rebel) {
        if (d > 12) continue; // révoltés : ils frappent leurs anciens maîtres autour d'eux
      } else if (home) {
        if (d > 10) continue;
        if (guard && o !== last) { const ex = o.x - home.x, ey = o.y - home.y; if (ex * ex + ey * ey > homeR * homeR) continue; }
      }
      if (isle && W.isle[(o.y | 0) * W.w + (o.x | 0)] !== isle) continue; // de l'autre côté de l'eau
      if (u.slave && o.faction === u.slave.origin) continue; // un esclave ne fuit pas ses libérateurs
      if (!this.isEnemy(u, o)) continue;
      // remparts fermés : ceux de l'autre côté sont hors d'atteinte ; à l'abri, on ne sort pas
      if (tg) { if (tg.walls && tg.walls.sealed && d > 1.6 && this.game.kingdoms.inside(o, tg) !== this.game.kingdoms.inside(u, tg)) continue; }
      else if (!u.rebel && home && home.walls && home.walls.sealed && d > 1.6 && this.game.kingdoms.inside(u, home) !== this.game.kingdoms.inside(o, home)) continue;
      // sanguinaire : préfère une proie blessée proche à un ennemi en pleine forme
      let score = T.targetWeak && d < 7 ? d * 0.4 + (o.hp / o.maxHp) * 6 : d;
      if (o.isCivilian) score += T.targetWeak ? 1 : 4; // les soldats visent d'abord les soldats
      // il se jette sur qui s'en prend à sa famille
      const ot = o.target;
      if (ot && ot !== u && ot.parents && (ot === u.spouse || ot.parents.includes(u) || u.parents.includes(ot))) score -= 4;
      if (score < bestScore) { bestScore = score; best = o; }
    }
    this.bestScore = bestScore;
    return best;
  }

  count(u, r, enemies) {
    let n = 0;
    const near = this.game.grid.query(u.x, u.y, r, this.qc), r2 = r * r;
    for (let i = 0; i < near.length; i++) {
      const o = near[i], dx = o.x - u.x, dy = o.y - u.y;
      if (o === u || !o.alive || dx * dx + dy * dy > r2) continue;
      if (enemies ? this.isEnemy(u, o) : !this.game.diplomacy.hostile(u, o)) n++;
    }
    return n;
  }

  enemiesNear(u, r) { return this.count(u, r, true); }

  alliesHurt(u, r) {
    for (const o of this.game.grid.query(u.x, u.y, r)) {
      if (o !== u && o.alive && !this.game.diplomacy.hostile(u, o) && o.hp / o.maxHp < 0.6) return true;
    }
    return false;
  }

  // Coup à lancer maintenant (ou null si rien d'adapté à cette distance).
  chooseMove(u, dist) {
    const moves = u.moves, range = u.stats.range;
    // coups spéciaux (avec recharge), du plus puissant au plus simple
    for (let i = moves.length - 1; i >= 0; i--) {
      const name = moves[i], m = MOVES[name];
      if (!m.cd || !u.moveReady(name)) continue;
      if (m.self) {
        const h = m.hits[0];
        if (h.fear) { if (this.enemiesNear(u, h.fear.r) >= 2 || (u.hp / u.maxHp < 0.6 && dist < 2)) return name; continue; }
        if (h.buff && dist < 3) return name;
        if (h.heal && (u.hp / u.maxHp < 0.6 || this.alliesHurt(u, h.heal.r))) return name;
        continue;
      }
      if (m.reach) { if (dist <= m.reach && dist > Math.max(range * 0.6, m.minDist || 0)) return name; continue; }
      if (dist > range) continue;
      const aoe = m.hits[0].aoe;
      if (!aoe || this.enemiesNear(u, aoe) >= (m.needNear || 1)) return name;
    }
    if (dist > range) return null;
    const basic = moves.filter((m) => !MOVES[m].cd);
    if (basic.includes('combo') && Math.random() < 0.4) return 'combo';
    return pick(basic);
  }

  shout(u, text, color) {
    if (u.shoutT > 0) return;
    u.shoutT = 4;
    this.game.effects.text(u.sx, u.sy - 40, text, color);
  }

  update(dt) {
    this.dt = dt;
    this.frame = (this.frame + 1) | 0;
    const odd = this.frame & 1;
    for (const u of this.game.units) {
      if (!u.alive || u.z > 0 || u.aboard) continue; // à bord : le navire le porte
      u.cooldown -= dt;
      u.retarget -= dt;
      if (u.state === 'attack' || u.state === 'hurt' || u.state === 'cheer') { u.vx = u.vy = 0; continue; }
      // la Reine des fourmis ne bouge pas : elle frappe ce qui l'approche (systems/Peoples.js)
      if (u.queen) { this.queen(u); continue; }
      // relevé après un K.O. : il fuit en boitant vers le bord du monde (et reviendra)
      if (u.escaping) { this.escape(u); continue; }
      // libéré ou évadé : il rentre chez les siens (en évitant ses anciens maîtres)
      if (u.runTo) { this.runHome(u); continue; }
      // explorateur, émissaire : en mission au loin (systems/Contacts.js)
      if (u.mission) { this.game.contacts.step(u, dt); continue; }
      // ---- villageois : fuir le danger, sinon travailler
      if (u.isCivilian && !u.front) {
        // hors danger, un villageois ne réfléchit qu'un pas sur deux (avec un pas double) : il
        // garde sa vitesse entre-temps, le mouvement reste fluide, l'IA coûte moitié moins
        if ((u.id & 1) === odd && !(u.feared > 0)) continue;
        const dt2 = dt * 2;
        if (u.feared > 0 && u.fearFrom && u.fearFrom.alive) {
          const dx = u.x - u.fearFrom.x, dy = u.y - u.fearFrom.y, d = Math.hypot(dx, dy) || 1;
          u.vx = (dx / d) * u.stats.speed * 1.1;
          u.vy = (dy / d) * u.stats.speed * 1.1;
          u.face(dx, dy);
          u.setState('walk');
          continue;
        }
        if (u.feared <= 0 && u.retarget <= 0) {
          u.retarget = rand(0.3, 0.6);
          // un villageois ne fuit qu'un ennemi à moins de 5 cases : inutile de passer tout le
          // village en revue (le coût grandissait avec le carré de la population)
          const e = this.pickEnemy(u, this.game.grid.query(u.x, u.y, 5, this.qa));
          if (e && Math.hypot(e.x - u.x, e.y - u.y) < 5) { u.feared = 1.5; u.fearFrom = e; this.game.work.release(u); continue; }
        }
        this.game.work.think(u, u.feared > 0 ? dt : dt2);
        continue;
      }
      // soldat au repos (ni adversaire, ni campagne, ni peur) : comme les villageois, il ne
      // réfléchit qu'un pas sur deux, avec un pas double (il garde sa vitesse entre-temps)
      let dtU = dt;
      if (!u.target && !u.raid && !u.pendingKO && !u.fleeing && !(u.feared > 0) && !(u.cheer > 0) && u.retarget > 0) {
        if ((u.id & 1) === odd) continue;
        dtU = dt * 2;
      }
      // un vaincu à ses pieds : l'achever ou l'épargner
      if (u.pendingKO) {
        const v = u.pendingKO;
        if (!v.ko || v.remove) { u.pendingKO = null; }
        else {
          if (!u.koChoice) u.koChoice = this.game.nemesis.decide(u, v);
          if (u.koChoice === 'spare') { this.game.nemesis.spare(u, v); u.pendingKO = null; u.koChoice = null; }
          else if (u.koChoice === 'capture') {
            // il va lui passer les fers
            const dx = v.x - u.x, dy = v.y - u.y, d = Math.hypot(dx, dy) || 1;
            u.face(dx, dy);
            if (d > 0.9) { u.vx = (dx / d) * u.stats.speed; u.vy = (dy / d) * u.stats.speed; u.setState('walk'); }
            else { this.game.slavery.capture(u, v); u.pendingKO = null; u.koChoice = null; u.vx = u.vy = 0; u.setState('idle'); }
            continue;
          }
          else {
            const dx = v.x - u.x, dy = v.y - u.y, d = Math.hypot(dx, dy) || 1;
            u.face(dx, dy);
            u.target = v;
            if (d > 0.9) { u.vx = (dx / d) * u.stats.speed; u.vy = (dy / d) * u.stats.speed; u.setState('walk'); }
            else { u.startMove('execute', this.game); u.pendingKO = null; u.koChoice = null; }
            continue;
          }
        }
      }
      // ---- renommée : de temps en temps, il jauge ceux qui l'entourent
      if (u.retarget <= 0) {
        // moral : une légende alliée à côté donne du cœur à l'ouvrage
        // (seuls les redoutés comptent : la renommée est lue avant la diplomatie)
        let best = 0;
        const near = this.game.grid.query(u.x, u.y, 3.5, this.qb);
        for (let i = 0; i < near.length; i++) {
          const o = near[i];
          if (o.renown < 120 || o === u || !o.alive) continue;
          const tier = renownTier(o);
          if (tier > best && Math.abs(o.x - u.x) <= 3 && Math.abs(o.y - u.y) <= 3 && !this.game.diplomacy.hostile(u, o)) best = tier;
        }
        u.morale = best >= 2 ? 1 + 0.08 * best : 1;
        // peur : un ennemi redouté ou légendaire fait fuir ceux qui en ont la possibilité
        if (u.temper.flee > 0 && u.feared <= 0 && !u.fleeing) {
          const mine = renownTier(u);
          for (let i = 0; i < near.length; i++) {
            const o = near[i];
            if (o.renown < 120 || !this.isEnemy(u, o)) continue;
            const tier = renownTier(o);
            if (tier >= 2 && tier > mine && o.level >= u.level && Math.random() < 0.35 * tier) {
              u.feared = 2.5;
              u.fearFrom = o;
              this.shout(u, `C'est ${o.displayName} !`, '#c8a0ff');
              break;
            }
          }
        }
      }
      // terrifié (rugissement) : il fuit celui qui lui a fait peur
      if (u.feared > 0 && u.fearFrom && u.fearFrom.alive) {
        const dx = u.x - u.fearFrom.x, dy = u.y - u.fearFrom.y, d = Math.hypot(dx, dy) || 1;
        u.vx = (dx / d) * u.stats.speed * 1.15;
        u.vy = (dy / d) * u.stats.speed * 1.15;
        u.face(dx, dy);
        u.setState('walk');
        continue;
      }
      // célèbre sa victime s'il n'a plus d'ennemi au contact
      if (u.cheer > 0 && !u.fleeing) {
        if (this.enemiesNear(u, 2.2) === 0 && Math.random() < 0.65) { u.startCheer(); continue; }
        u.cheer = 0;
      }
      const T = u.temper, speed = u.stats.speed * u.speedMul, hpr = u.hp / u.maxHp;

      // ---- fuite (au moins 3 s une fois décidée, pour ne pas hésiter sans arrêt)
      // (débordé ? jugé au plus quatre fois par seconde : deux recherches autour de lui)
      const now = this.game.time;
      const outnumbered = () => {
        if (!T.outnumbered) return false;
        if (u._onT > now) return u._on;
        u._onT = now + 0.25;
        return (u._on = this.enemiesNear(u, 2.5) >= this.count(u, 2.5, false) + 3);
      };
      u.fleeT = (u.fleeT || 0) - dtU;
      u.shoutT = (u.shoutT || 0) - dtU;
      if (u.fleeing) {
        if (u.fleeT <= 0) {
          const safe = this.enemiesNear(u, 6) === 0;
          if (safe || (hpr > (T.flee || 0) + 0.25 && !outnumbered())) {
            u.fleeing = false;
            if (!safe) this.shout(u, 'Je reviens !', '#bfe3ff');
          }
        }
      } else if ((T.flee && hpr < T.flee) || outnumbered()) {
        u.fleeing = true;
        u.fleeT = 3;
        u.target = null;
        u.deeds.flees++;
        this.game.nemesis.checkEpithet(u);
        this.shout(u, 'Fuyez !', '#cfd6e4');
      }
      if (u.fleeing) {
        // celui qu'on fuit : revu quatre fois par seconde
        if (!(u._feT > now) || !u._fe || !u._fe.alive) { u._fe = this.findEnemy(u); u._feT = now + 0.25; }
        const e = u._fe;
        if (e) {
          const dx = u.x - e.x, dy = u.y - e.y, d = Math.hypot(dx, dy) || 1;
          u.vx = (dx / d) * speed * 1.1;
          u.vy = (dy / d) * speed * 1.1;
          u.face(dx, dy);
          u.setState('walk');
          continue;
        }
      }

      // ---- cible
      // sans adversaire, on ne regarde autour qu'au rythme de `retarget` (pas à chaque pas :
      // des dizaines de gardes au repos coûtaient plus cher que toute une bataille)
      if (u.retarget <= 0 || (u.target && !u.target.alive)) {
        u.target = this.findEnemy(u);
        u.retarget = rand(0.4, 0.8);
        // déjà au contact : il garde son adversaire un peu plus longtemps avant de regarder ailleurs
        const tg = u.target;
        if (tg) { const ex = tg.x - u.x, ey = tg.y - u.y, rr = u.stats.range + 0.8; if (ex * ex + ey * ey < rr * rr) u.retarget = rand(1.2, 2); }
      }
      const t = u.target;
      if (!t && u.raid && u.raid.kind === 'war' && this.siege(u)) continue;
      if (!t && u.raid) { this.marchTo(u, u.raid.target.x, u.raid.target.y, 2.5); continue; }
      if (!t && u.band) { this.game.bands.steer(u); continue; } // bande errante : elle suit son but (systems/Bands.js)
      if (!t && u.raid === null && u.home && u.rebel == null && Math.hypot(u.x - u.home.x, u.y - u.home.y) > 9) { this.marchTo(u, u.home.x, u.home.y, 3); continue; }
      if (!t) { this.wander(u, dtU); continue; }
      const dx = t.x - u.x, dy = t.y - u.y, d = Math.hypot(dx, dy) || 1;
      u.face(dx, dy);
      // retrouvailles avec l'ennemi juré
      if (t === u.nemesis && !u.taunted && d < 5) {
        u.taunted = true;
        u.shoutT = 0;
        this.shout(u, pick([`Tu te souviens de moi, ${t.name} ?`, "Tu aurais dû m'achever !", `${t.name} ! Je suis revenu pour toi.`]), '#ff8a6a');
      }

      // ---- archer (Mongols, elfes) : garde ses distances, recule en tirant face à un adversaire au corps à corps
      if (u.type.archer && !u.raging && this.kite(u, t, d, dx, dy, speed)) continue;

      // ---- prudent : recule après un coup, attend sa recharge hors de portée
      if (u.backoff > 0 || (T.backoff && u.cooldown > 0.35 && d < u.stats.range * 1.6)) {
        if (d < u.stats.range * 1.8) {
          u.vx = (-dx / d) * speed * 0.6;
          u.vy = (-dy / d) * speed * 0.6;
          u.setState('walk');
        } else { u.vx = u.vy = 0; u.setState('idle'); }
        continue;
      }

      const move = u.cooldown <= 0 ? this.chooseMove(u, d) : null;
      if (move) { u.startMove(move, this.game); continue; }
      if (d > u.stats.range) {
        // un rempart entre nous : on le contourne (par la porte ou la brèche)
        const W = u.raid ? u.raid.target : u.home;
        // (ou un obstacle : feu, maison, rocher) : on le contourne par un chemin
        if ((W && W.walls && d > 2 && this.game.kingdoms.inside(u, W) !== this.game.kingdoms.inside(t, W)) || this.blocked(u, t, d)) { this.game.work.goTo(u, t.x, t.y, u.stats.range * 0.9); continue; }
        u.vx = (dx / d) * speed;
        u.vy = (dy / d) * speed;
        u.setState('walk');
      } else {
        u.vx = u.vy = 0;
        u.setState('idle');
      }
    }
  }

  // Archer : trop près d'un fantassin, il recule (au plus 1,6 s d'affilée, puis il se bat) ;
  // à bonne distance, il attend que son arc soit prêt au lieu de charger.
  kite(u, t, d, dx, dy, speed) {
    const dt = this.dt, close = t.stats && t.stats.range < 2 && !(t.type && t.type.archer);
    if (close && d < 3 && (u._kite || 0) < 1.6) {
      u._kite = (u._kite || 0) + dt;
      u.vx = (-dx / d) * speed; u.vy = (-dy / d) * speed;
      u.setState('walk');
      return true;
    }
    if (d >= 3) u._kite = Math.max(0, (u._kite || 0) - dt * 0.6);
    if (d < 3 || d > 7.5 || u.cooldown > 0.2) return false;
    // un tir à l'arc bientôt prêt : on l'attend sur place
    for (const name of u.moves) {
      const m = MOVES[name];
      if (!m.reach || m.self) continue;
      if (u.moveReady(name)) return false;
      if ((u.moveCd[name] || 0) < 1.2) { u.vx = u.vy = 0; u.setState('idle'); return true; }
    }
    return false;
  }

  queen(u) {
    u.vx = u.vy = 0;
    let t = u.target;
    if (!t || !t.alive || Math.hypot(t.x - u.x, t.y - u.y) > u.stats.range + 1) {
      t = u.target = this.pickEnemy(u, this.game.grid.query(u.x, u.y, 2.2, this.qa));
    }
    if (!t) { if (u.state !== 'idle') u.setState('idle'); return; }
    const dx = t.x - u.x, dy = t.y - u.y, d = Math.hypot(dx, dy) || 1;
    u.face(dx, dy);
    const move = u.cooldown <= 0 && d <= u.stats.range + 0.6 ? this.chooseMove(u, Math.min(d, u.stats.range)) : null;
    if (move) u.startMove(move, this.game);
    else if (u.state !== 'idle') u.setState('idle');
  }

  // Un obstacle entre lui et sa cible ? (quelques points sur la ligne droite)
  // (regardé au plus 4 fois par seconde : la réponse change peu d'un pas à l'autre)
  blocked(u, t, d) {
    const now = this.game.time;
    if (u._blkT > now && u._blkO === t) return u._blk;
    u._blkT = now + 0.25;
    u._blkO = t;
    const w = this.game.world, n = Math.min(8, Math.ceil(d * 2));
    for (let i = 1; i < n; i++) { const k = i / n; if (!w.walkable(u.x + (t.x - u.x) * k, u.y + (t.y - u.y) * k)) return (u._blk = true); }
    return (u._blk = false);
  }

  // Siège : remparts fermés, l'assaillant va cogner le pan le plus proche (ou la porte).
  siege(u) {
    const T = u.raid.target, K = this.game.kingdoms;
    if (!T.walls || !T.walls.sealed || K.inside(u, T)) { u.siegeOn = null; return false; }
    let s = u.siegeOn;
    if (!s || s.c !== T || !K.wallStands(s)) {
      // aucun pan à attaquer : on ne refait pas le tour du rempart à chaque pas (1 s)
      if (u._siegeNo > this.game.time) return false;
      s = u.siegeOn = K.siegeSpot(T, u);
      if (!s) { u._siegeNo = this.game.time + 1; return false; }
    }
    const d = Math.hypot(s.x - u.x, s.y - u.y);
    if (d > 0.5) { this.game.work.goTo(u, s.x, s.y, 0.4); return true; }
    u.vx = u.vy = 0;
    u.face(s.t.tx + 0.5 - u.x, s.t.ty + 0.5 - u.y);
    if (u.cooldown <= 0) { u.wallTarget = s; u.target = null; u.startMove('siege', this.game); }
    else u.setState('idle');
    return true;
  }

  // Marche décidée vers un point (chasse, retour au village), en suivant un chemin.
  marchTo(u, x, y, near) {
    if (Math.hypot(x - u.x, y - u.y) < near) { this.wander(u, this.dt); return; }
    this.game.work.goTo(u, x, y, near);
  }

  // Libéré ou évadé : il rejoint son village (ou un lieu sûr), puis y reprend sa vie.
  runHome(u) {
    const r = u.runTo;
    r.t -= this.dt;
    const arrived = Math.hypot(r.x - u.x, r.y - u.y) < 1.5;
    if (arrived || r.t <= 0) {
      u.runTo = null;
      if (r.elope) { this.game.social.arrive(u, r.elope); return; } // amants en fuite
      if (r.found || r.follow) { this.game.ambitions.arrive(u, r.follow || null); return; } // partis fonder un village
      if (r.camp && !r.camp.dead) { u.home = r.camp; r.camp.members.add(u); }
      else this.game.assignHome(u, u.isCivilian);
      // plus de foyer où rentrer (village détruit) : il erre, hors-la-loi (systems/Bands.js)
      if (!u.home && u.ageGroup !== 'child' && !u.band) { u.outlaw = true; u.outlawWhy = r.why === 'slave' || u.formerSlave ? 'slave' : 'exile'; u.outlawT = this.game.time; }
      return;
    }
    this.game.work.goTo(u, r.x, r.y, 1.2);
    u.vx *= 1.15; u.vy *= 1.15; // il presse le pas
  }

  // Relevé après un K.O. : il s'éloigne en boitant des ennemis, puis disparaît (et reviendra).
  escape(u) {
    u.escapeT -= this.game.ai.dt || 1 / 60;
    if (u.escapeT <= 0) { this.game.nemesis.vanish(u); return; }
    const e = this.findEnemy(u) || u.koBy;
    let dx = 1, dy = 0;
    if (e) { dx = u.x - e.x; dy = u.y - e.y; const d = Math.hypot(dx, dy) || 1; dx /= d; dy /= d; }
    u.vx = dx * u.stats.speed * 0.7;
    u.vy = dy * u.stats.speed * 0.7;
    u.face(dx, dy);
    u.setState('walk');
  }

  wander(u, dt) {
    u.wanderT -= dt;
    if (u.wanderT <= 0) {
      // un soldat qui a un campement patrouille autour
      // (jusqu'aux limites du territoire : la garde fait sa ronde, elle ne reste pas plantée au feu)
      const c = u.home, cx = c ? c.x : u.x, cy = c ? c.y : u.y, r = c ? Math.max(5, c.radius) : 3;
      if (Math.random() < 0.2) { u.wx = null; u.wanderT = rand(0.8, 2); }
      else {
        // un point où l'on peut se tenir (pas dans une maison ni dans un arbre)
        u.wx = null;
        for (let k = 0; k < 6 && u.wx == null; k++) {
          const x = cx + rand(-r, r), y = cy + rand(-r, r);
          if (this.game.world.walkable(x, y)) { u.wx = x; u.wy = y; }
        }
        u.wanderT = rand(2, 4);
      }
    }
    if (u.wx != null) {
      const dx = u.wx - u.x, dy = u.wy - u.y, d = Math.hypot(dx, dy);
      // arrivé, ou bloqué contre un obstacle (il n'avance plus) : il s'arrête là
      if (u.wxD == null || d < u.wxD - 0.1) { u.wxD = d; u.wxT = 0; } else u.wxT = (u.wxT || 0) + dt;
      if (d < 0.3 || u.wxT > 1) { u.wx = null; u.wxD = null; u.vx = u.vy = 0; u.setState('idle'); return; }
      const sp = u.stats.speed * 0.4;
      u.vx = (dx / d) * sp;
      u.vy = (dy / d) * sp;
      u.face(dx, dy);
      u.setState('walk');
    } else {
      u.vx = u.vy = 0;
      u.setState('idle');
    }
  }
}
