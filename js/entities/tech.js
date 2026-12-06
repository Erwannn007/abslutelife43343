// Âges et technologies des royaumes (registre). Chaque royaume amasse du savoir chaque année
// (systems/Tech.js) et découvre les techniques de son âge ; quand il en maîtrise assez, il
// passe à l'âge suivant. Les effets sont lus par les autres systèmes avec `tech.has(k, clé)`
// ou à travers `k.bonus` (dégâts, vie, niveau des recrues…).

// icon : icône pixel (ui/theme.js) ; col : couleur de l'âge dans l'interface
export const AGES = [
  { key: 'stone', name: 'Âge de pierre', short: 'Pierre', col: '#a7acb5', need: 3 },
  { key: 'bronze', name: 'Âge du bronze', short: 'Bronze', col: '#d88a4a', need: 3 },
  { key: 'iron', name: 'Âge du fer', short: 'Fer', col: '#9aa3b4', need: 3 },
  { key: 'steel', name: "Âge de l'acier", short: 'Acier', col: '#bfe3ff', need: 3 },
  { key: 'gold', name: "Âge d'or", short: 'Or', col: '#ffe07a', need: 99 },
];

// age : âge où elle se découvre ; cost : savoir ; needs : techniques préalables
// fx : effets (lus par k.bonus) ; desc : ce que ça change, dit simplement
export const TECHS = {
  // ---- âge de pierre
  agriculture: { age: 0, name: 'Agriculture', cost: 10, desc: 'Le blé pousse 25 % plus vite.', fx: { grow: 0.75 } },
  wheel: { age: 0, name: 'La roue', cost: 12, desc: 'Marchands et caravanes : les villages commercent.' },
  husbandry: { age: 0, name: 'Élevage', cost: 10, desc: 'Troupeaux 40 % plus grands.', fx: { herd: 1.4 } },
  masonry: { age: 0, name: 'Taille de la pierre', cost: 12, desc: 'Les bâtisseurs vont 30 % plus vite.', fx: { build: 0.7 } },
  // ---- âge du bronze
  bronze: { age: 1, name: 'Bronze', cost: 26, desc: 'Armes de bronze : +10 % de dégâts, recrues de niveau 2.', fx: { atk: 1.1, recruit: 2 } },
  market: { age: 1, name: 'Marché', cost: 24, needs: ['wheel'], desc: 'Les villages bâtissent un marché : un marchand de plus, gains +50 %.' },
  roads: { age: 1, name: 'Chaussées', cost: 22, needs: ['wheel'], desc: 'Les routes sont pavées : on y marche 35 % plus vite.' },
  writing: { age: 1, name: 'Écriture', cost: 26, desc: 'Le savoir progresse 30 % plus vite.', fx: { lore: 1.3 } },
  // ---- âge du fer
  iron: { age: 2, name: 'Fer', cost: 46, needs: ['bronze'], desc: 'Armes de fer : +15 % de dégâts, recrues de niveau 3.', fx: { atk: 1.15, recruit: 3 } },
  fortify: { age: 2, name: 'Fortifications', cost: 42, needs: ['masonry'], desc: 'Remparts 50 % plus solides.', fx: { wall: 1.5 } },
  coinage: { age: 2, name: 'Monnaie', cost: 42, needs: ['market'], desc: "Le commerce rapporte 50 % d'or en plus.", fx: { gold: 1.5 } },
  medicine: { age: 2, name: 'Médecine', cost: 46, desc: '+10 % de vie, on vit plus vieux.', fx: { hp: 1.1, life: 8 } },
  // ---- âge de l'acier
  steel: { age: 3, name: 'Acier', cost: 76, needs: ['iron'], desc: "Lames d'acier : +20 % de dégâts, +10 % de vie, recrues de niveau 4.", fx: { atk: 1.2, hp: 1.1, recruit: 4 } },
  cartography: { age: 3, name: 'Cartographie', cost: 66, desc: 'Caravanes et colons vont 60 % plus loin.', fx: { range: 1.6 } },
  banking: { age: 3, name: 'Banque', cost: 70, needs: ['coinage'], desc: "L'or des coffres nourrit le savoir.", fx: { bank: 1 } },
  gunpowder: { age: 3, name: 'Poudre à canon', cost: 80, needs: ['iron'], desc: 'Canons : les navires de guerre tirent des boulets, les ports se défendent seuls.', fx: { guns: 1 } },
  engineering: { age: 3, name: 'Génie', cost: 70, needs: ['fortify'], desc: 'Béliers : les remparts ennemis tombent deux fois plus vite.', fx: { siege: 2 } },
  // ---- âge d'or
  legend: { age: 4, name: 'Légendes', cost: 120, needs: ['steel'], desc: 'Héros : recrues de niveau 5, +10 % de dégâts.', fx: { atk: 1.1, recruit: 5 } },
  renaissance: { age: 4, name: 'Renaissance', cost: 110, desc: 'Naissances +30 %, savoir +30 %.', fx: { births: 1.3, lore: 1.3 } },
};

export const TECH_KEYS = Object.keys(TECHS);

// Goûts des peuples (poids de choix des recherches) : les orcs forgent, les humains
// commercent, les gobelins bricolent, les hommes-ours élèvent et bâtissent.
export const CULTURE = {
  knight: { gunpowder: 1.2, market: 1.6, wheel: 1.4, writing: 1.4, coinage: 1.5, roads: 1.3, fortify: 1.3, banking: 1.4 },
  samurai: { bronze: 1.4, iron: 1.5, steel: 1.8, writing: 1.5, masonry: 1.3, legend: 1.5 },
  goblin: { gunpowder: 1.7, wheel: 1.8, market: 1.5, coinage: 1.5, engineering: 1.6, cartography: 1.4 },
  orc: { bronze: 1.8, iron: 1.8, steel: 1.6, engineering: 1.5, husbandry: 1.3, writing: 0.6, banking: 0.6 },
  roman: { roads: 2, masonry: 1.6, engineering: 1.8, fortify: 1.5, writing: 1.4, iron: 1.3, steel: 1.2 },
  ottoman: { gunpowder: 2, market: 1.6, coinage: 1.6, banking: 1.4, steel: 1.5, engineering: 1.5, medicine: 1.4, cartography: 1.3 },
  viking: { cartography: 2, iron: 1.6, husbandry: 1.3, steel: 1.3, fortify: 0.7 },
  elf: { agriculture: 1.6, medicine: 1.8, writing: 1.6, legend: 1.8, gunpowder: 0.3, engineering: 0.8 },
  dwarf: { masonry: 2, iron: 1.8, steel: 2, fortify: 1.8, engineering: 1.6, coinage: 1.5, banking: 1.4 },
  lizard: { agriculture: 1.4, medicine: 1.5, masonry: 1.3, legend: 1.4, gunpowder: 0.6 },
  egypt: { masonry: 2, writing: 1.8, agriculture: 1.6, engineering: 1.6, medicine: 1.3, legend: 1.3 },
  mongol: { husbandry: 2.2, cartography: 1.6, iron: 1.4, roads: 0.7, masonry: 0.6 },
  undead: { iron: 1.6, steel: 1.5, legend: 1.8, fortify: 1.4, agriculture: 0.5, market: 0.3, coinage: 0.4, banking: 0.3 },
  demon: { legend: 2, steel: 1.4, medicine: 1.2, market: 0.6 },
  insect: { agriculture: 1.8, masonry: 1.5, husbandry: 1.4, engineering: 1.4, writing: 0.5, banking: 0.4 },
  bear: { husbandry: 1.8, agriculture: 1.5, masonry: 1.4, fortify: 1.4, medicine: 1.4 },
};

// Bonus cumulés d'un ensemble de techniques
export function bonusOf(techs) {
  const b = { atk: 1, hp: 1, grow: 1, herd: 1, build: 1, lore: 1, wall: 1, gold: 1, range: 1, siege: 1, births: 1, life: 0, recruit: 1, bank: 0, guns: 0 };
  for (const key of techs) {
    const fx = TECHS[key] && TECHS[key].fx;
    if (!fx) continue;
    for (const [k, v] of Object.entries(fx)) {
      if (k === 'recruit') b.recruit = Math.max(b.recruit, v);
      else if (k === 'life' || k === 'bank' || k === 'guns') b[k] += v;
      else b[k] *= v;
    }
  }
  return b;
}
