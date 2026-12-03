// Registre des objets posés sur les cases : arbres, buissons, rochers, filons…
//  solid : bloque le passage ; res : ressources qu'on en tirera (étape des métiers)
//  art   : famille de sprites (render/objectArt.js) ; sway : se balance au vent
export const OBJECTS = [
  null, // 0 = rien
  { id: 1, key: 'oak', name: 'Chêne', art: 'oak', solid: true, sway: true, res: { wood: 6 } },
  { id: 2, key: 'pine', name: 'Sapin', art: 'pine', solid: true, sway: true, res: { wood: 5 } },
  { id: 3, key: 'bush', name: 'Buisson', art: 'bush', solid: false, sway: true, res: {} },
  { id: 4, key: 'berries', name: 'Buisson de baies', art: 'berries', solid: false, sway: true, res: { food: 4 } },
  { id: 5, key: 'rock', name: 'Rocher', art: 'rock', solid: true, res: { stone: 5 } },
  { id: 6, key: 'pebble', name: 'Cailloux', art: 'pebble', solid: false, res: { stone: 1 } },
  { id: 7, key: 'iron', name: 'Filon de fer', art: 'iron', solid: true, res: { iron: 5, stone: 2 } },
  { id: 8, key: 'gold', name: "Filon d'or", art: 'gold', solid: true, res: { gold: 3, stone: 2 } },
];

export const OBJ = Object.fromEntries(OBJECTS.filter(Boolean).map((o) => [o.key, o.id]));
