// Registre des objets posés sur les cases : arbres, buissons, rochers, filons…
//  solid : bloque le passage (sauf pass : arbres, rochers, filons, qu'on traverse comme dans WorldBox) ; res : ressources qu'on en tirera (étape des métiers)
//  art   : famille de sprites (render/objectArt.js) ; sway : se balance au vent
export const OBJECTS = [
  null, // 0 = rien
  { id: 1, key: 'oak', name: 'Chêne', art: 'oak', solid: true, pass: true, sway: true, res: { wood: 6 } },
  { id: 2, key: 'pine', name: 'Sapin', art: 'pine', solid: true, pass: true, sway: true, res: { wood: 5 } },
  { id: 3, key: 'bush', name: 'Buisson', art: 'bush', solid: false, sway: true, res: {} },
  { id: 4, key: 'berries', name: 'Buisson de baies', art: 'berries', solid: false, sway: true, res: { food: 4 } },
  { id: 5, key: 'rock', name: 'Rocher', art: 'rock', solid: true, pass: true, res: { stone: 5 } },
  { id: 6, key: 'pebble', name: 'Cailloux', art: 'pebble', solid: false, res: { stone: 1 } },
  { id: 7, key: 'iron', name: 'Filon de fer', art: 'iron', solid: true, pass: true, res: { iron: 5, stone: 2 } },
  { id: 8, key: 'gold', name: "Filon d'or", art: 'gold', solid: true, pass: true, res: { gold: 3, stone: 2 } },
  // ---- cycle de la nature et des champs
  { id: 9, key: 'stump', name: 'Souche', art: 'stump', solid: false, res: {} },
  { id: 10, key: 'sapling', name: 'Jeune pousse', art: 'sapling', solid: false, sway: true, res: {} },
  { id: 11, key: 'wheat1', name: 'Blé semé', art: 'wheat1', solid: false, res: {} },
  { id: 12, key: 'wheat2', name: 'Blé en herbe', art: 'wheat2', solid: false, sway: true, res: {} },
  { id: 13, key: 'wheat3', name: 'Blé mûr', art: 'wheat3', solid: false, sway: true, res: { food: 3 } },
  // ---- campement
  { id: 14, key: 'campfire', name: 'Feu de camp', art: 'campfire', solid: true, fire: true, res: {} },
  { id: 15, key: 'woodpile', name: 'Tas de bois', art: 'woodpile', solid: true, res: {} },
  { id: 16, key: 'stonepile', name: 'Tas de pierres', art: 'stonepile', solid: true, res: {} },
  { id: 17, key: 'foodpile', name: 'Réserve de nourriture', art: 'foodpile', solid: true, res: {} },
  // ---- villages (sprites cuits à la demande, render/buildingArt.js)
  { id: 18, key: 'site', name: 'Chantier', art: 'site', solid: true, building: true, res: {} },
];

// Maison et grande salle de chaque peuple : house_knight, hall_orc…
// Les peuples d'origine d'abord ; un peuple ajouté plus tard reçoit tous ses objets en fin de liste
// (addPeople), pour que les numéros des sauvegardes ne bougent jamais.
const FIRST = ['knight', 'samurai', 'goblin', 'orc', 'bear'];
const SECOND = ['roman', 'ottoman'];
// peuples des sprites plats : tous leurs objets (maisons, remparts, marché, ports) après les ports
const THIRD = ['viking', 'elf', 'dwarf', 'lizard', 'egypt', 'mongol', 'undead', 'demon', 'insect'];
export const PEOPLES = [...FIRST, ...SECOND, ...THIRD];
// grandes salles plus larges qu'une case (pyramides, montagne des nains) : foot = 1, les 8
// cases autour bloquent aussi le passage (sinon on marche sur l'image du bâtiment)
const BIG_HALL = new Set(['dwarf', 'lizard', 'egypt']);
function addBase(people) {
  for (const [kind, name] of [['house', 'Maison'], ['hall', 'Grande salle']]) {
    const id = OBJECTS.length, key = `${kind}_${people}`;
    OBJECTS.push({ id, key, name, art: key, solid: true, building: true, kind, people, res: {}, foot: kind === 'hall' && BIG_HALL.has(people) ? 1 : 0 });
  }
  // remparts : pans de mur (u = le long de x, v = le long de y), tours d'angle (c0..c3),
  // portes ouvertes (on y passe) et fermées (pendant un siège)
  for (const o of ['u', 'v', 'c0', 'c1', 'c2', 'c3']) {
    const key = `wall_${people}_${o}`;
    OBJECTS.push({ id: OBJECTS.length, key, name: 'Rempart', art: key, solid: true, building: true, wall: true, kind: 'wall', people, res: {} });
  }
  for (const o of ['u', 'v']) {
    for (const [st, solid] of [['gate', false], ['gatec', true]]) {
      const key = `${st}_${people}_${o}`;
      OBJECTS.push({ id: OBJECTS.length, key, name: solid ? 'Porte fermée' : 'Porte', art: key, solid, building: true, wall: true, gate: true, kind: 'gate', people, res: {} });
    }
  }
}
const addMarket = (people) => OBJECTS.push({ id: OBJECTS.length, key: `market_${people}`, name: 'Marché', art: `market_${people}`, solid: true, building: true, kind: 'market', people, res: {} });
for (const people of FIRST) addBase(people);
for (const people of FIRST) addMarket(people); // marchés : ajoutés après coup
// nouveaux peuples (Romains, Ottomans…) : toujours en fin de liste
for (const people of SECOND) { addBase(people); addMarket(people); }
// ports (ponton tourné vers l'eau : 0 +x, 1 -x, 2 +y, 3 -y) : ajoutés après tout le reste
const addPorts = (people) => { for (let o = 0; o < 4; o++) OBJECTS.push({ id: OBJECTS.length, key: `port_${people}_${o}`, name: 'Port', art: `port_${people}_${o}`, solid: true, building: true, kind: 'port', people, res: {} }); };
for (const people of [...FIRST, ...SECOND]) addPorts(people);
// troisième vague : un peuple à la fois, tout en fin de liste (les numéros d'avant ne bougent pas)
for (const people of THIRD) { addBase(people); addMarket(people); addPorts(people); }
// ruines des villages morts (systems/Bands.js) : on les traverse comme des rochers ; en fin de liste
for (const [key, name] of [['ruin_s', 'Ruine'], ['ruin_l', 'Grande ruine'], ['ruin_w', 'Éboulis']]) {
  OBJECTS.push({ id: OBJECTS.length, key, name, art: key, solid: true, pass: true, ruin: true, res: {} });
}

// foi (systems/Faith.js) : autel du village (flamme sacrée) et sanctuaire là où le dieu a répondu ;
// en fin de liste. L'autel bloque (comme le feu de camp), on traverse le sanctuaire.
OBJECTS.push({ id: OBJECTS.length, key: 'altar', name: 'Autel', art: 'altar', solid: true, fire: true, holy: true, res: {} });
OBJECTS.push({ id: OBJECTS.length, key: 'shrine', name: 'Sanctuaire', art: 'shrine', solid: true, pass: true, holy: true, res: {} });

// Ce que chaque métier récolte (clés d'objets), et ce que ça rapporte.
export const HARVEST = {
  lumberjack: ['oak', 'pine'],
  miner: ['rock', 'iron', 'gold'],
  gatherer: ['berries'],
  farmer: ['wheat3'],
};

export const OBJ = Object.fromEntries(OBJECTS.filter(Boolean).map((o) => [o.key, o.id]));
