// Métiers des villageois (registre). anim = animation de travail ; weight = fréquence.
export const JOBS = {
  lumberjack: { label: ['Bûcheron', 'Bûcheronne'], anim: 'chop', weight: 22 },
  gatherer: { label: ['Cueilleur', 'Cueilleuse'], anim: 'gather', weight: 18 },
  farmer: { label: ['Paysan', 'Paysanne'], anim: 'hoe', weight: 18 },
  miner: { label: ['Mineur', 'Mineuse'], anim: 'mine', weight: 15 },
  fisher: { label: ['Pêcheur', 'Pêcheuse'], anim: 'fish', weight: 12 },
  builder: { label: ['Bâtisseur', 'Bâtisseuse'], anim: 'hammer', weight: 15 },
  hunter: { label: ['Chasseur', 'Chasseuse'], anim: 'attack', weight: 10 },   // épieu : cerfs et sangliers
  herder: { label: ['Berger', 'Bergère'], anim: 'gather', weight: 12 },       // dresse, soigne et garde les bêtes
  merchant: { label: ['Marchand', 'Marchande'], anim: 'gather', weight: 0 },  // caravanes (systems/Trade.js), jamais tiré au hasard
};

export const AGE_LABEL = { child: ['Enfant', 'Enfant'], elder: ['Ancien', 'Ancienne'] };

export const ADULT_AT = 7;    // âge adulte (ans)
export const ELDER_AT = 55;   // âge où l'on devient ancien

export function rollJob(counts = {}) {
  // favorise les métiers peu représentés dans le campement
  const entries = Object.entries(JOBS).map(([k, j]) => [k, j.weight / (1 + (counts[k] || 0))]);
  let r = Math.random() * entries.reduce((s, e) => s + e[1], 0);
  for (const [k, w] of entries) if ((r -= w) <= 0) return k;
  return 'gatherer';
}
