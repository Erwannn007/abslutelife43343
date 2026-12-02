// Les coups. Chaque coup = une animation + ses impacts (image où ça frappe).
//  hits : [{ f: image, mult: multiplicateur de dégâts, aoe?: rayon (tuiles) autour du soldat,
//           knock?: recul, crit?: chance de critique, shock?: onde de choc }]
//  cd   : temps de recharge propre au coup (s)
//  dash : ruée pendant l'animation { from, to (images), speed (tuiles/s) }
//  reach: portée pour lancer le coup (sinon la portée normale)
export const MOVES = {
  slash:  { name: 'Taille', anim: 'attack', hits: [{ f: 3, mult: 1 }] },
  slash2: { name: 'Revers', anim: 'attack2', hits: [{ f: 3, mult: 1.1 }] },
  combo:  { name: 'Enchaînement', anim: 'combo', hits: [{ f: 3, mult: 0.85 }, { f: 5, mult: 0.95 }], cdMult: 1.35 },
  spin:   { name: 'Tourbillon', anim: 'spin', hits: [{ f: 4, mult: 1.15, aoe: 1.35, knock: 5 }], cd: 4, needNear: 2 },
  smite:  { name: 'Frappe divine', anim: 'special', hits: [{ f: 4, mult: 2.2, aoe: 1.8, knock: 9, shock: true }], cd: 9 },
  iai:    { name: 'Iaijutsu', anim: 'special', hits: [{ f: 4, mult: 2.6, crit: 0.6 }], cd: 8, dash: { from: 0, to: 4, speed: 8 }, reach: 3.2 },
};
