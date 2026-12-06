import { UNIT_TYPES, MAX_LEVEL } from '../entities/unitTypes.js';
import { ICON_URL } from '../ui/theme.js';
import { SPECIES } from '../entities/Animal.js';
import { OBJECTS } from '../world/objects.js';
import { TILES, TILE_BY_KEY, MAX_LEVEL as MAX_HEIGHT } from '../world/tiles.js';
import { cropToContent } from '../render/pixel.js';
import { tileBuffer, waterBuffer } from '../render/tileArt.js';
import { hash } from '../render/raster.js';

// Outils de la barre du bas, rangés en catégories (façon WorldBox).
// Outil : { id, label, icon(game), paint, spacing?, type?, start/move/end(game, w, p) }
// Catégorie : { id, label, icon, tools }. « Regarder » est hors catégorie, toujours en tête.

// Outil « pinceau » : agit au toucher puis tous les `spacing` cases en glissant.
function brush(o) {
  return {
    paint: true, spacing: 0.7, last: null,
    ...o,
    start(game, w) { this.act(game, w); this.last = w; },
    move(game, w) {
      if (!this.last || Math.hypot(w.x - this.last.x, w.y - this.last.y) >= this.spacing) { this.act(game, w); this.last = w; }
    },
    end() { this.last = null; },
  };
}

// ---------------------------------------------------------------- peuples
function spawnTool(type) {
  return brush({
    id: `spawn:${type.id}`, label: type.name, type,
    icon: (game) => game.sprites.icon(type, game.spawnLevel),
    act(game, w) { game.spawnUnit(type.id, w.x, w.y); },
  });
}

// ---------------------------------------------------------------- animaux
const WILD = ['deer', 'boar', 'wolf', 'sheep', 'cow', 'horse', 'chicken'];
function animalTool(sp) {
  const p = SPECIES[sp].plural;
  return brush({
    id: `animal:${sp}`, label: p[0].toUpperCase() + p.slice(1), spacing: 1.1,
    icon: (game) => game.sprites.animalIcon(sp),
    act(game, w) { game.fauna.place(sp, w.x, w.y); },
  });
}

// ---------------------------------------------------------------- nature
const OBJ = Object.fromEntries(OBJECTS.filter(Boolean).map((o) => [o.key, o]));
const ICONS = new Map();
// Icône d'un objet du monde : son sprite (variante 0) rogné, gardé une fois fait.
function objIcon(game, key) {
  if (!ICONS.has(key)) {
    const art = game.renderer.objArt[key];
    ICONS.set(key, art ? cropToContent(art[0][0].img).toDataURL() : ICON_URL.erase);
  }
  return ICONS.get(key);
}
// Case libre où l'on peut faire pousser quelque chose (terre ferme, aucun objet).
function freeCell(world, w) {
  const tx = Math.floor(w.x), ty = Math.floor(w.y);
  if (!world.contains(tx, ty) || world.obj(tx, ty)) return null;
  if (!TILES[world.tile(tx, ty)].walk) return null;
  return [tx, ty];
}
// on évite d'enfermer quelqu'un dans un tronc ou un rocher
function occupied(game, tx, ty) {
  for (const o of game.grid.query(tx + 0.5, ty + 0.5, 1)) if (o.alive && Math.floor(o.x) === tx && Math.floor(o.y) === ty) return true;
  return false;
}
function plantTool(key, label) {
  const o = OBJ[key];
  return brush({
    id: `plant:${key}`, label, spacing: 1,
    icon: (game) => objIcon(game, key),
    act(game, w) {
      const c = freeCell(game.world, w);
      if (!c || (o.solid && occupied(game, c[0], c[1]))) return;
      game.world.setObj(c[0], c[1], o.id);
      const sx = (c[0] - c[1]) * 16, sy = (c[0] + c[1]) * 8 + 8 - game.world.groundZ(c[0] + 0.5, c[1] + 0.5);
      game.effects.bits(sx, sy, o.solid && !o.sway ? ['#9aa3b4', '#626b7c'] : ['#73b84d', '#a3d96f', '#6e4424'], 5);
    },
  });
}
// Défricher : enlève arbres, rochers, champs (jamais les bâtiments ni les remparts).
function clearTool() {
  return brush({
    id: 'clear', label: 'Défricher', spacing: 0.6,
    icon: () => ICON_URL.axe,
    act(game, w) {
      const W = game.world;
      for (let dy = -1; dy <= 0; dy++) for (let dx = -1; dx <= 0; dx++) {
        const tx = Math.floor(w.x + dx + 0.5), ty = Math.floor(w.y + dy + 0.5);
        if (!W.contains(tx, ty)) continue;
        const o = OBJECTS[W.obj(tx, ty)];
        if (!o || o.building || o.fire || /pile$/.test(o.key) || /^(wall|gate)/.test(o.key)) continue;
        W.setObj(tx, ty, 0);
        const sx = (tx - ty) * 16, sy = (tx + ty) * 8 + 8 - W.groundZ(tx + 0.5, ty + 0.5);
        game.effects.dust(sx, sy, 5);
      }
    },
  });
}

// ---------------------------------------------------------------- terrain (éditeur de carte)
// Taille du pinceau : rayon en cases (game.brushSize, choisi par le sélecteur de l'onglet).
export const BRUSH_SIZES = [1, 2, 3, 5, 8];
const T = TILE_BY_KEY;
// objets que l'éditeur ne touche jamais (villages, remparts, feux, tas)
const kept = (o) => o && (o.building || o.fire || /pile$/.test(o.key) || /^(wall|gate)/.test(o.key));

function tileIcon(key) {
  if (!ICONS.has(`t|${key}`)) {
    const t = T[key], buf = t.liquid ? waterBuffer(t, 0, 0) : tileBuffer(t, 0, 8, 1);
    const c = document.createElement('canvas');
    c.width = buf.w; c.height = buf.h;
    c.getContext('2d').putImageData(new ImageData(buf.data, buf.w, buf.h), 0, 0);
    ICONS.set(`t|${key}`, cropToContent(c).toDataURL());
  }
  return ICONS.get(`t|${key}`);
}

// Pinceau de terrain : chaque case du disque passe par `cell(game, tx, ty)` (une fois par trait :
// relever ne monte pas d'une marche à chaque image), puis les êtres pris dans l'eau sont
// ramenés au bord et l'habitat des bêtes est refait à la fin du trait.
function terrainTool(o) {
  return {
    paint: true, done: null, last: null, ...o,
    stroke(game, w) {
      const W = game.world, r = BRUSH_SIZES[game.brushSize] - 1, R = r + 0.45;
      const x0 = Math.floor(w.x), y0 = Math.floor(w.y);
      let wet = false;
      for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
        if (dx * dx + dy * dy > R * R) continue;
        const tx = x0 + dx, ty = y0 + dy;
        if (!W.contains(tx, ty)) continue;
        const i = ty * W.w + tx;
        if (this.done.has(i) || kept(OBJECTS[W.objs[i]])) continue;
        this.done.add(i);
        if (!this.cell(game, W, tx, ty, i)) continue;
        game.renderer.terrain.changed(tx, ty);
        game.renderer.grass.refresh(tx, ty);
        if (TILES[W.tiles[i]].liquid) wet = true;
      }
      if (wet) rescue(game, w.x, w.y, r + 1.5);
      this.last = w;
    },
    start(game, w) { this.done = new Set(); this.stroke(game, w); },
    move(game, w) {
      const step = Math.max(0.5, (BRUSH_SIZES[game.brushSize] - 1) * 0.5);
      if (!this.last || Math.hypot(w.x - this.last.x, w.y - this.last.y) >= step) this.stroke(game, w);
    },
    end(game) { this.done = null; this.last = null; game.fauna.habitat(); game.navy.scan(); },
  };
}
// les êtres restés dans l'eau regagnent la rive la plus proche
function rescue(game, x, y, r) {
  const W = game.world, back = (o) => {
    if (!o.alive || W.walkable(o.x, o.y)) return;
    const p = W.nearestWalkable(o.x, o.y, 8);
    if (p) { o.x = p.x; o.y = p.y; o.path = null; }
  };
  for (const o of game.grid.query(x, y, r)) back(o);
  for (const a of game.fauna.grid.query(x, y, r)) back(a);
}

// Peindre un sol : la terre sur l'eau monte à la première marche ; la forêt sème ses arbres.
function paintTool(key, label) {
  const t = T[key];
  return terrainTool({
    id: `terrain:${key}`, label, icon: () => tileIcon(key),
    cell(game, W, tx, ty, i) {
      const was = TILES[W.tiles[i]];
      const lv = t.liquid ? 0 : was.liquid ? 1 : W.levels[i];
      if (!W.paint(tx, ty, t.id, lv)) return false;
      if (key === 'forest' && !W.objs[i] && hash(tx, ty, W.seed + 31) < 0.4) W.setObj(tx, ty, (lv >= 3 || hash(tx, ty, 5) < 0.35 ? OBJ.pine : OBJ.oak).id);
      if (key === 'stone' && !W.objs[i] && hash(tx, ty, W.seed + 32) < 0.12) W.setObj(tx, ty, OBJ.rock.id);
      return true;
    },
  });
}

// Relever : l'océan devient eau, l'eau une plage, puis la terre monte d'une marche ;
// au sommet, la roche (montagne). Creuser fait l'inverse, jusqu'à l'océan.
function heightTool(up) {
  return terrainTool({
    id: up ? 'terrain:raise' : 'terrain:lower', label: up ? 'Relever (montagne)' : 'Creuser',
    icon: () => (up ? ICON_URL.mount : ICON_URL.dig),
    cell(game, W, tx, ty, i) {
      const id = W.tiles[i], lv = W.levels[i];
      if (up) {
        if (id === T.deep.id) return W.paint(tx, ty, T.water.id, 0);
        if (id === T.water.id) return W.paint(tx, ty, T.sand.id, 1);
        if (lv >= MAX_HEIGHT) return false;
        return W.paint(tx, ty, lv + 1 >= MAX_HEIGHT ? T.stone.id : id === T.sand.id && lv >= 1 ? T.grass.id : id, lv + 1);
      }
      if (id === T.deep.id) return false;
      if (id === T.water.id) return W.paint(tx, ty, T.deep.id, 0);
      if (lv <= 1) return W.paint(tx, ty, T.water.id, 0);
      return W.paint(tx, ty, id === T.stone.id && lv <= 3 ? T.grass.id : id, lv - 1);
    },
  });
}

// ---------------------------------------------------------------- pouvoirs
// Tous les êtres (individus et bêtes) dans un rayon, lus par les grilles spatiales.
function around(game, x, y, r, fn) {
  for (const o of game.grid.query(x, y, r)) if (o.alive && Math.hypot(o.x - x, o.y - y) <= r) fn(o);
  for (const a of game.fauna.grid.query(x, y, r)) if (a.alive && Math.hypot(a.x - x, a.y - y) <= r) fn(a);
}
const isoOf = (game, x, y) => [(x - y) * 16, (x + y) * 8 - game.world.groundZ(x, y)];

function lightning() {
  return brush({
    id: 'power:bolt', label: 'Foudre', spacing: 1.6,
    icon: () => ICON_URL.bolt,
    act(game, w) {
      const fx = game.effects, [sx, sy] = isoOf(game, w.x, w.y), R = 1.4;
      fx.bolt(sx, sy);
      fx.ring(sx, sy, R * 22, '#bfe3ff', 0.5);
      fx.ring(sx, sy, 10, '#ffffff', 0.3);
      fx.sparks(sx, sy, 14);
      fx.dust(sx, sy, 10);
      game.shake(5);
      around(game, w.x, w.y, R, (o) => {
        const n = Math.round(80 + o.maxHp * 0.75); // un héros robuste peut y survivre
        if (o.animal) { game.fauna.damage(o, n, null); return; }
        o.hp -= n;
        o.flash = 0.2;
        if (o.hp <= 0) game.combat.kill(o, null, { noKO: true });
      });
      // la foudre fend les arbres
      const tx = Math.floor(w.x), ty = Math.floor(w.y), W = game.world;
      if (W.contains(tx, ty)) {
        const o = OBJECTS[W.obj(tx, ty)];
        if (o && (o.key === 'oak' || o.key === 'pine' || o.key === 'sapling')) { W.setObj(tx, ty, OBJ.stump.id); fx.smoke(sx, sy - 8); }
      }
    },
  });
}

function blessing() {
  return brush({
    id: 'power:heal', label: 'Soin divin', spacing: 1.2,
    icon: () => ICON_URL.cross,
    act(game, w) {
      const fx = game.effects, [sx, sy] = isoOf(game, w.x, w.y);
      fx.ring(sx, sy, 44, '#9dffa8', 0.6);
      fx.sparkle(sx, sy, ['#9dffa8', '#e0ffd0', '#ffffff'], 14);
      around(game, w.x, w.y, 2, (o) => {
        if (o.hp >= o.maxHp) return;
        o.hp = o.maxHp;
        fx.sparkle(o.sx, o.sy, ['#9dffa8', '#e0ffd0'], 6);
      });
    },
  });
}

function fury() {
  return brush({
    id: 'power:fury', label: 'Fureur divine', spacing: 1.2,
    icon: () => ICON_URL.fist,
    act(game, w) {
      const fx = game.effects, [sx, sy] = isoOf(game, w.x, w.y);
      fx.ring(sx, sy, 44, '#ff4a3a', 0.6);
      let n = 0;
      for (const o of game.grid.query(w.x, w.y, 2)) {
        if (!o.alive || Math.hypot(o.x - w.x, o.y - w.y) > 2) continue;
        o.buff = { damage: 1.6, speed: 1.3, guard: 0, left: 12, color: '#ff4a3a' };
        fx.ember(o.sx, o.sy - 10, '#ff6a50');
        n++;
      }
      if (n) fx.text(sx, sy - 40, 'Fureur !', '#ff6a50', true);
    },
  });
}

function ascension() {
  return brush({
    id: 'power:up', label: 'Élévation', spacing: 1.2,
    icon: () => ICON_URL.up,
    act(game, w) {
      const fx = game.effects, [sx, sy] = isoOf(game, w.x, w.y);
      fx.ring(sx, sy, 40, '#ffe07a', 0.6);
      for (const o of game.grid.query(w.x, w.y, 1.6)) {
        if (!o.alive || o.role !== 'soldier' || o.level >= MAX_LEVEL || Math.hypot(o.x - w.x, o.y - w.y) > 1.6) continue;
        o.setLevel(o.level + 1);
        fx.levelUp(o.sx, o.sy);
        fx.text(o.sx, o.sy - 46, `${o.title} !`, '#ffe07a', true);
      }
    },
  });
}

function eraser() {
  return brush({
    id: 'erase', label: 'Gomme', spacing: 0.3,
    icon: () => ICON_URL.erase,
    act(game, w) { game.eraseAt(w.x, w.y, 0.7); },
  });
}

// ---------------------------------------------------------------- registre
export function buildCategories() {
  return [
    {
      id: 'terrain', label: 'Terrain', icon: 'mount', brush: true,
      tools: [
        paintTool('deep', 'Océan'), paintTool('water', 'Eau'), paintTool('sand', 'Sable'), paintTool('grass', 'Herbe'),
        paintTool('meadow', 'Prairie'), paintTool('forest', 'Forêt'), paintTool('stone', 'Roche'), heightTool(true), heightTool(false),
      ],
    },
    { id: 'peoples', label: 'Peuples', icon: 'crown', level: true, tools: Object.values(UNIT_TYPES).map(spawnTool) },
    { id: 'animals', label: 'Animaux', icon: 'paw', tools: WILD.map(animalTool) },
    {
      id: 'nature', label: 'Nature', icon: 'tree',
      tools: [
        plantTool('oak', 'Chêne'), plantTool('pine', 'Sapin'), plantTool('bush', 'Buisson'), plantTool('berries', 'Baies'),
        plantTool('rock', 'Rocher'), plantTool('iron', 'Filon de fer'), plantTool('gold', "Filon d'or"), clearTool(),
      ],
    },
    { id: 'powers', label: 'Pouvoirs', icon: 'bolt', tools: [lightning(), blessing(), fury(), ascension(), eraser()] },
  ];
}

export const PAN = {
  id: 'pan', label: 'Regarder', paint: false, icon: () => ICON_URL.pan,
  // toucher un soldat = afficher sa fiche
  start(game, w, p) { game.select(game.unitAt(p.x, p.y)); },
};
