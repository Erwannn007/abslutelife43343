// Les coups. Chaque coup = une animation + ses impacts (image où ça frappe).
//  hits : [{ f: image, mult: multiplicateur de dégâts, aoe?: rayon (tuiles) autour du soldat,
//           knock?: recul, crit?: chance de critique, shock?: onde de choc }]
//  cd   : temps de recharge propre au coup (s)
//  dash : ruée pendant l'animation { from, to (images), speed (tuiles/s) }
//  reach: portée pour lancer le coup (sinon la portée normale)
//  speed: vitesse de l'animation ; self: coup lancé sur soi (soin, fureur)
//  hit.heal : soin { self, allies (en % de vie), r } ; hit.buff : bonus { damage, speed, dur }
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
};
