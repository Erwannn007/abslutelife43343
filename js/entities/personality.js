// Personnalité d'un soldat : tempérament (comportement), taille et traits (stats).
// Tout est tiré au hasard à la naissance ; chaque entrée est facile à ajuster ou compléter.
import { pick } from '../core/rng.js';

// Tempérament = comment il se bat.
//  flee        : fuit sous ce % de vie (0 = jamais)
//  outnumbered : fuit aussi quand il est débordé (trop d'ennemis autour)
//  rageAt      : entre en rage sous ce % de vie (dégâts et vitesse en hausse)
//  backoff     : recule après chaque coup, attend sa recharge avant de revenir
//  targetWeak  : vise les plus faibles ; vengeful : poursuit celui qui l'a frappé
//  braveBonus  : dégâts en plus quand il est en infériorité numérique
export const TEMPERAMENTS = {
  brave:   { label: 'Courageux',   weight: 3, flee: 0, braveBonus: 1.25, damage: 1.05 },
  coward:  { label: 'Lâche',       weight: 2, flee: 0.5, outnumbered: true, speed: 1.1, dodge: 0.05 },
  berserk: { label: 'Enragé',      weight: 2, flee: 0, rageAt: 0.45, cooldown: 0.85, vengeful: true, armor: -1 },
  calm:    { label: 'Calme',       weight: 3, flee: 0.12, cooldown: 1.1, crit: 0.1, block: 0.1 },
  careful: { label: 'Prudent',     weight: 2, flee: 0.3, backoff: true, dodge: 0.08 },
  cruel:   { label: 'Sanguinaire', weight: 2, flee: 0.1, targetWeak: true, damage: 1.1 },
};

// Taille : change le sprite (échelle) et les stats.
export const SIZES = {
  small:  { label: 'Petit',   weight: 2, scale: 0.88, hp: 0.85, damage: 0.9, speed: 1.12, dodge: 0.06, mass: 0.8 },
  normal: { label: 'Normal',  weight: 6, scale: 1, hp: 1, damage: 1, speed: 1, mass: 1 },
  big:    { label: 'Grand',   weight: 2, scale: 1.12, hp: 1.15, damage: 1.12, speed: 0.93, mass: 1.25 },
  giant:  { label: 'Colosse', weight: 0.6, scale: 1.28, hp: 1.45, damage: 1.3, speed: 0.82, mass: 1.7, dodge: -0.05 },
};
export const SIZE_KEYS = Object.keys(SIZES);

// Traits : bonus / défauts de stats (0 à 2 par soldat).
export const TRAITS = {
  strong:   { label: 'Fort',      damage: 1.2 },
  tough:    { label: 'Robuste',   hp: 1.2 },
  swift:    { label: 'Vif',       speed: 1.15, cooldown: 0.9 },
  precise:  { label: 'Précis',    crit: 0.12 },
  agile:    { label: 'Agile',     dodge: 0.1 },
  hardy:    { label: 'Coriace',   armor: 2 },
  frail:    { label: 'Fragile',   hp: 0.85 },
  clumsy:   { label: 'Maladroit', damage: 0.9, crit: -0.08 },
  slow:     { label: 'Lent',      speed: 0.85 },
  gifted:   { label: 'Doué',      xp: 1.4 },  // apprend plus vite
};

function weighted(table) {
  const entries = Object.entries(table);
  let r = Math.random() * entries.reduce((s, [, v]) => s + (v.weight ?? 1), 0);
  for (const [k, v] of entries) if ((r -= v.weight ?? 1) <= 0) return k;
  return entries[0][0];
}

export function rollPersonality() {
  const traits = [];
  const n = Math.random() < 0.25 ? 0 : Math.random() < 0.6 ? 1 : 2;
  const keys = Object.keys(TRAITS);
  while (traits.length < n) { const t = pick(keys); if (!traits.includes(t)) traits.push(t); }
  return { sex: Math.random() < 0.5 ? 'male' : 'female', temper: weighted(TEMPERAMENTS), size: weighted(SIZES), traits };
}

// Applique taille + tempérament + traits à des stats de base.
export function applyPersonality(stats, p) {
  const s = { ...stats, crit: 0, xp: 1 };
  const mods = [SIZES[p.size], TEMPERAMENTS[p.temper], ...p.traits.map((t) => TRAITS[t])];
  for (const m of mods) {
    if (m.hp) s.hp *= m.hp;
    if (m.damage) s.damage = [s.damage[0] * m.damage, s.damage[1] * m.damage];
    if (m.speed) s.speed *= m.speed;
    if (m.cooldown) s.cooldown *= m.cooldown;
    if (m.mass) s.mass *= m.mass;
    if (m.armor) s.armor = Math.max(0, s.armor + m.armor);
    if (m.dodge) s.dodge = Math.max(0, (s.dodge || 0) + m.dodge);
    if (m.block && s.block) s.block += m.block;
    if (m.crit) s.crit += m.crit;
    if (m.xp) s.xp *= m.xp;
  }
  if (p.sex === 'female') { s.hp *= 0.94; s.speed *= 1.04; s.dodge = (s.dodge || 0) + 0.03; s.mass *= 0.9; }
  s.hp = Math.round(s.hp);
  return s;
}
