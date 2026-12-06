// Les coups. Chaque coup = une animation + ses impacts (image où ça frappe).
//  hits : [{ f: image, mult: multiplicateur de dégâts, aoe?: rayon (tuiles) autour du soldat,
//           knock?: recul, crit?: chance de critique, shock?: onde de choc }]
//  cd   : temps de recharge propre au coup (s)
//  dash : ruée pendant l'animation { from, to (images), speed (tuiles/s) }
//  reach: portée pour lancer le coup (sinon la portée normale)
//  speed: vitesse de l'animation ; self: coup lancé sur soi (soin, fureur)
//  hit.heal : soin { self, allies (en % de vie), r } ; hit.buff : bonus { damage, speed, dur, r? (alliés) }
//  hit.fear : terreur { r, dur } ; hit.bleed : saignement { dur } ; hit.projectile : tir { kind, count, spread, speed, aoe, mult, arc }
//  blink : se téléporte dans le dos de la cible ; minDist : distance minimale pour lancer (tirs)
export const MOVES = {
  slash:  { name: 'Taille', anim: 'attack', hits: [{ f: 3, mult: 1 }] },
  slash2: { name: 'Revers', anim: 'attack2', hits: [{ f: 3, mult: 1.1 }] },
  combo:  { name: 'Enchaînement', anim: 'combo', hits: [{ f: 3, mult: 0.85 }, { f: 5, mult: 0.95 }], cdMult: 1.35 },
  spin:   { name: 'Tourbillon', anim: 'spin', hits: [{ f: 4, mult: 1.15, aoe: 1.35, knock: 5 }], cd: 4, needNear: 2 },
  smite:  { name: 'Frappe divine', anim: 'special', hits: [{ f: 4, mult: 2.2, aoe: 1.8, knock: 9, shock: true }], cd: 9 },
  iai:    { name: 'Iaijutsu', anim: 'special', hits: [{ f: 4, mult: 2.6, crit: 0.6 }], cd: 8, dash: { from: 0, to: 4, speed: 8 }, reach: 3.2 },
  // niveaux 6 à 8
  charge:    { name: 'Charge', anim: 'charge', hits: [{ f: 4, mult: 1.6, knock: 11 }], cd: 10, dash: { from: 0, to: 4, speed: 7 }, reach: 4 },
  rally:     { name: 'Ralliement', anim: 'cast', hits: [{ f: 3, heal: { self: 0.3, allies: 0.2, r: 3 } }], cd: 16, self: true },
  judgement: { name: 'Jugement', anim: 'special', hits: [{ f: 4, mult: 3, aoe: 2.8, knock: 13, shock: true }], cd: 11 },
  flurry:    { name: 'Mille lames', anim: 'combo', speed: 1.7, hits: [{ f: 2, mult: 0.7 }, { f: 3, mult: 0.7 }, { f: 5, mult: 0.75 }, { f: 6, mult: 0.8 }], cd: 6 },
  tempest:   { name: 'Tempête', anim: 'spin', speed: 1.2, hits: [{ f: 3, mult: 1.1, aoe: 1.9, knock: 6 }, { f: 6, mult: 1.2, aoe: 1.9, knock: 6 }], cd: 7, needNear: 1 },
  oni:       { name: 'Fureur oni', anim: 'cast', hits: [{ f: 3, buff: { damage: 1.5, speed: 1.3, dur: 8 } }], cd: 20, self: true },

  // ---- villageois : il se défend comme il peut
  brawl: { name: 'Coup', anim: 'attack', hits: [{ f: 3, mult: 1 }] },

  // ---- Nemesis : coup de grâce sur un vaincu à terre
  execute: { name: 'Coup de grâce', anim: 'attack', hits: [{ f: 3, execute: true }] },

  // ---- siège : on cogne le rempart (Kingdoms.hitWall)
  siege: { name: 'Assaut', anim: 'attack', hits: [{ f: 3, wall: true }] },

  // ---- Gobelins : vifs et sournois
  stab:       { name: 'Coup de dague', anim: 'attack', hits: [{ f: 3, mult: 1 }] },
  gash:       { name: 'Entaille', anim: 'attack2', hits: [{ f: 3, mult: 1.1 }] },
  pounce:     { name: 'Bond', anim: 'leap', hits: [{ f: 4, mult: 1.6 }], cd: 5, dash: { from: 1, to: 4, speed: 6 }, reach: 2.8 },
  bomb:       { name: 'Bombe', anim: 'throw', hits: [{ f: 3, projectile: { kind: 'bomb', count: 1, speed: 5, aoe: 1.2, mult: 1.4, arc: true } }], cd: 5, reach: 6, minDist: 1.6 },
  frenzy:     { name: 'Frénésie', anim: 'combo', speed: 1.3, hits: [{ f: 2, mult: 0.6 }, { f: 4, mult: 0.6 }, { f: 5, mult: 0.7 }], cd: 5 },
  hex:        { name: 'Maléfice', anim: 'cast', hits: [{ f: 3, projectile: { kind: 'bolt', count: 1, speed: 7, mult: 1.7 } }], cd: 4, reach: 6.5, minDist: 1.2 },
  shadowstep: { name: "Pas de l'ombre", anim: 'attack', blink: true, hits: [{ f: 3, mult: 2.2, crit: 0.5 }], cd: 8, reach: 5, minDist: 1.5 },
  barrage:    { name: 'Pluie de bombes', anim: 'throw', hits: [{ f: 3, projectile: { kind: 'bomb', count: 3, spread: 1.3, speed: 5, aoe: 1.3, mult: 1.5, arc: true } }], cd: 9, reach: 6.5, minDist: 1.6 },

  // ---- Orcs : brutaux
  smash:     { name: 'Écrasement', anim: 'attack', hits: [{ f: 3, mult: 1.1, knock: 5 }] },
  sweep:     { name: 'Balayage', anim: 'attack2', hits: [{ f: 3, mult: 0.9, aoe: 1.25, knock: 5 }] },
  cleave:    { name: 'Fendoir', anim: 'combo', hits: [{ f: 3, mult: 0.9 }, { f: 5, mult: 1, aoe: 1.2 }], cdMult: 1.3 },
  warcry:    { name: 'Cri de guerre', anim: 'cast', hits: [{ f: 3, buff: { damage: 1.3, speed: 1.15, dur: 7, r: 3.5 } }], cd: 15, self: true },
  stomp:     { name: 'Piétinement', anim: 'special', hits: [{ f: 4, mult: 1.6, aoe: 1.9, knock: 9, shock: true }], cd: 9 },
  axethrow:  { name: 'Hache lancée', anim: 'throw', hits: [{ f: 3, projectile: { kind: 'axe', count: 1, speed: 8, mult: 1.9 } }], cd: 6, reach: 6.5, minDist: 1.6 },
  whirlwind: { name: 'Tourbillon de fer', anim: 'spin', hits: [{ f: 3, mult: 1.1, aoe: 1.6, knock: 6 }, { f: 6, mult: 1.2, aoe: 1.6, knock: 7 }], cd: 7, needNear: 1 },
  rampage:   { name: 'Saccage', anim: 'charge', hits: [{ f: 4, mult: 2.2, knock: 14 }], cd: 9, dash: { from: 0, to: 4, speed: 7.5 }, reach: 4.5 },

  // ---- Hommes-ours : force brute et terreur
  swipe:     { name: 'Coup de patte', anim: 'attack', hits: [{ f: 3, mult: 1, knock: 5 }] },
  bite:      { name: 'Morsure', anim: 'attack2', hits: [{ f: 3, mult: 1.25 }] },
  maul:      { name: 'Déchiquetage', anim: 'combo', hits: [{ f: 3, mult: 0.9 }, { f: 5, mult: 1 }], cdMult: 1.3 },
  roar:      { name: 'Rugissement', anim: 'cast', hits: [{ f: 3, fear: { r: 2.6, dur: 2.5 } }], cd: 12, self: true },
  slam:      { name: 'Frappe au sol', anim: 'special', hits: [{ f: 4, mult: 1.9, aoe: 2, knock: 10, shock: true }], cd: 9 },
  gallop:    { name: 'Galop', anim: 'charge', hits: [{ f: 4, mult: 2, knock: 12 }], cd: 8, dash: { from: 0, to: 4, speed: 8 }, reach: 5 },
  rend:      { name: 'Lacération', anim: 'attack', hits: [{ f: 3, mult: 1.1, bleed: { dur: 5 } }], cd: 5 },
  ancestral: { name: 'Fureur ancestrale', anim: 'cast', hits: [{ f: 3, buff: { damage: 1.4, speed: 1.2, dur: 8 }, heal: { self: 0.25, allies: 0.1, r: 3 } }], cd: 18, self: true },

  // ---- Romains : discipline, bouclier et glaive
  thrust:    { name: 'Estoc', anim: 'attack', hits: [{ f: 3, mult: 1.05 }] },
  bash:      { name: 'Coup de bouclier', anim: 'attack2', hits: [{ f: 3, mult: 0.85, knock: 8 }] },
  pilum:     { name: 'Pilum', anim: 'throw', hits: [{ f: 3, projectile: { kind: 'pilum', count: 1, speed: 9, mult: 1.9 } }], cd: 6, reach: 6.5, minDist: 1.6 },
  testudo:   { name: 'Tortue', anim: 'cast', hits: [{ f: 3, buff: { damage: 1, speed: 0.85, guard: 0.45, dur: 7, r: 3, label: 'Tortue !', color: '#e0b23a' } }], cd: 16, self: true },
  imperium:  { name: 'Gloire de Rome', anim: 'special', hits: [{ f: 4, mult: 2.8, aoe: 2.4, knock: 12, shock: true }], cd: 10 },

  // ---- Ottomans : sabre courbe, mousquets et marche guerrière
  kilij:     { name: 'Coup de kilij', anim: 'attack', hits: [{ f: 3, mult: 1 }] },
  tufek:     { name: 'Tüfek', anim: 'throw', hits: [{ f: 3, projectile: { kind: 'shot', count: 1, speed: 16, mult: 2 } }], cd: 5, reach: 7, minDist: 1.5 },
  mehter:    { name: 'Marche mehter', anim: 'cast', hits: [{ f: 3, buff: { damage: 1.25, speed: 1.2, dur: 7, r: 3.5, label: 'Mehter !', color: '#46d080' } }], cd: 15, self: true },
  volley:    { name: 'Salve', anim: 'throw', hits: [{ f: 3, projectile: { kind: 'shot', count: 3, spread: 0.9, speed: 16, mult: 1.5 } }], cd: 8, reach: 7.5, minDist: 1.5 },
  conquest:  { name: 'Fetih', anim: 'special', hits: [{ f: 4, mult: 2.7, aoe: 1.6, knock: 12 }], cd: 9, dash: { from: 0, to: 4, speed: 8 }, reach: 4.5 },
  // ---- Peuples des sprites plats (Vikings, Elfes, Nains, Lézards, Égyptiens, Mongols, Morts-vivants, Démons, Insectes)
  arrow:      { name: 'Flèche', anim: 'throw', hits: [{ f: 3, projectile: { kind: 'arrow', count: 1, speed: 13, mult: 1.5 } }], cd: 2.5, reach: 7.5, minDist: 1.4 },
  arrowrain:  { name: 'Pluie de flèches', anim: 'throw', hits: [{ f: 3, projectile: { kind: 'arrow', count: 5, spread: 1.5, speed: 13, mult: 1.2 } }], cd: 9, reach: 8, minDist: 1.4 },
  horsebow:   { name: 'Tir monté', anim: 'throw', hits: [{ f: 3, projectile: { kind: 'arrow', count: 1, speed: 15, mult: 1.5 } }], cd: 1.5, reach: 7.5, minDist: 1.2 },
  parthian:   { name: 'Tir parthe', anim: 'throw', hits: [{ f: 3, projectile: { kind: 'arrow', count: 3, spread: 0.8, speed: 15, mult: 1.2 } }], cd: 4.5, reach: 7.5, minDist: 1 },
  crossbow:   { name: 'Carreau', anim: 'throw', hits: [{ f: 3, projectile: { kind: 'arrow', count: 1, speed: 16, mult: 2.1 } }], cd: 5, reach: 7, minDist: 1.5 },
  berserk:    { name: 'Berserk', anim: 'cast', hits: [{ f: 3, buff: { damage: 1.5, speed: 1.25, guard: 1.2, dur: 8, label: 'Berserk !', color: '#ec5a5e' } }], cd: 16, self: true },
  shieldwall: { name: 'Mur de boucliers', anim: 'cast', hits: [{ f: 3, buff: { damage: 1, speed: 0.9, guard: 0.5, dur: 7, r: 3, label: 'Mur de boucliers !', color: '#9aa3b4' } }], cd: 16, self: true },
  ragnarok:   { name: 'Ragnarök', anim: 'special', hits: [{ f: 4, mult: 2.8, aoe: 2.2, knock: 12, shock: true }], cd: 10 },
  grove:      { name: 'Bénédiction du bosquet', anim: 'cast', hits: [{ f: 3, heal: { self: 0.25, allies: 0.2, r: 3.5, label: 'Bosquet !' } }], cd: 15, self: true },
  starfall:   { name: 'Chute d’étoiles', anim: 'cast', hits: [{ f: 3, projectile: { kind: 'bolt', count: 4, spread: 1.6, speed: 6, aoe: 1.3, mult: 1.6, arc: true } }], cd: 10, reach: 7.5, minDist: 1.5 },
  runes:      { name: 'Runes de fer', anim: 'cast', hits: [{ f: 3, buff: { damage: 1.3, speed: 1, guard: 0.7, dur: 8, r: 3, label: 'Runes !', color: '#6fa8e8' } }], cd: 16, self: true },
  quake:      { name: 'Fracas de la montagne', anim: 'special', hits: [{ f: 4, mult: 2.6, aoe: 2.4, knock: 12, shock: true }], cd: 10 },
  tailwhip:   { name: 'Coup de queue', anim: 'attack2', hits: [{ f: 3, mult: 0.9, aoe: 1.3, knock: 7 }], cd: 4 },
  venom:      { name: 'Morsure venimeuse', anim: 'attack', hits: [{ f: 3, mult: 1.1, bleed: { dur: 6 } }], cd: 5 },
  coldblood:  { name: 'Sang-froid', anim: 'cast', hits: [{ f: 3, buff: { damage: 1.4, speed: 1.2, dur: 8, r: 3, label: 'Sang-froid !', color: '#62a45a' } }], cd: 16, self: true },
  curse:      { name: 'Malédiction d’Anubis', anim: 'cast', hits: [{ f: 3, fear: { r: 2.8, dur: 2.5 } }], cd: 12, self: true },
  sunwrath:   { name: 'Colère de Rê', anim: 'special', hits: [{ f: 4, mult: 2.8, aoe: 2.4, knock: 12, shock: true }], cd: 10 },
  feint:      { name: 'Fuite simulée', anim: 'charge', hits: [{ f: 4, mult: 1.8, knock: 9 }], cd: 8, dash: { from: 0, to: 4, speed: 9 }, reach: 5 },
  horde:      { name: 'Déferlante de la horde', anim: 'cast', hits: [{ f: 3, buff: { damage: 1.35, speed: 1.35, dur: 8, r: 4, label: 'Horde !', color: '#e0b23a' } }], cd: 16, self: true },
  drain:      { name: 'Drain de vie', anim: 'attack', hits: [{ f: 3, mult: 1.2, heal: { self: 0.15, allies: 0, r: 0.1, label: 'Drain !' } }], cd: 5 },
  deathbolt:  { name: 'Trait de mort', anim: 'cast', hits: [{ f: 3, projectile: { kind: 'soul', count: 1, speed: 7, mult: 1.8 } }], cd: 4, reach: 6.5, minDist: 1.2 },
  dread:      { name: 'Effroi', anim: 'cast', hits: [{ f: 3, fear: { r: 3, dur: 3 } }], cd: 12, self: true },
  souls:      { name: 'Tempête d’âmes', anim: 'cast', hits: [{ f: 3, projectile: { kind: 'soul', count: 4, spread: 1.4, speed: 7, mult: 1.5 } }], cd: 9, reach: 7, minDist: 1.2 },
  bloodart:   { name: 'Art démoniaque', anim: 'cast', hits: [{ f: 3, projectile: { kind: 'blood', count: 1, speed: 9, mult: 1.8 } }], cd: 5, reach: 6.5, minDist: 1.2 },
  regen:      { name: 'Régénération', anim: 'cast', hits: [{ f: 3, heal: { self: 0.4, allies: 0, r: 0.1, label: 'Régénération !' } }], cd: 12, self: true },
  moonblades: { name: 'Lames de lune', anim: 'cast', hits: [{ f: 3, projectile: { kind: 'blood', count: 5, spread: 1.6, speed: 10, mult: 1.3 } }], cd: 9, reach: 7, minDist: 1.2 },
  whips:      { name: 'Fouets de chair', anim: 'spin', speed: 1.3, hits: [{ f: 3, mult: 1.3, aoe: 2.2, knock: 8 }, { f: 6, mult: 1.4, aoe: 2.2, knock: 9 }], cd: 7, needNear: 1 },
  sting:      { name: 'Dard', anim: 'attack', hits: [{ f: 3, mult: 1.2, bleed: { dur: 5 } }], cd: 4 },
  acid:       { name: 'Jet d’acide', anim: 'throw', hits: [{ f: 3, projectile: { kind: 'acid', count: 1, speed: 6, aoe: 1.1, mult: 1.5, arc: true } }], cd: 5, reach: 6.5, minDist: 1.4 },
  swarm:      { name: 'Appel de l’essaim', anim: 'cast', hits: [{ f: 3, buff: { damage: 1.3, speed: 1.3, dur: 8, r: 4, label: 'Essaim !', color: '#9cc54a' } }], cd: 16, self: true },
  tailstrike: { name: 'Queue royale', anim: 'special', hits: [{ f: 4, mult: 3.2, crit: 0.5, aoe: 1.6, knock: 14, shock: true }], cd: 9 },
};
