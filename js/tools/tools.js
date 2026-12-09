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

// Outil « pinceau » : agit au toucher puis tous les `spacing` cases en glissant (les points
// sautés quand le doigt va vite sont rattrapés le long du trait). `reach` : rayon montré.
function brush(o) {
  return {
    paint: true, spacing: 0.7, reach: 0, last: null,
    ...o,
    radius() { return this.reach; },
    start(game, w) { this.act(game, w); this.last = w; },
    move(game, w) {
      const a = this.last;
      if (!a) { this.start(game, w); return; }
      const d = Math.hypot(w.x - a.x, w.y - a.y);
      if (d < this.spacing) return;
      const n = Math.min(12, Math.floor(d / this.spacing));
      for (let k = 1; k <= n; k++) {
        const f = (k * this.spacing) / d;
        this.last = { x: a.x + (w.x - a.x) * f, y: a.y + (w.y - a.y) * f };
        this.act(game, this.last);
      }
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
      if (o.sway) game.faith.onPlant(c[0] + 0.5, c[1] + 0.5); // la terre qui donne : un signe pour ceux qui ont faim
    },
  });
}
// Défricher : enlève arbres, rochers, champs (jamais les bâtiments ni les remparts).
function clearTool() {
  return brush({
    id: 'clear', label: 'Défricher', spacing: 0.6, reach: 1,
    icon: () => ICON_URL.axe,
    act(game, w) {
      const W = game.world;
      for (let dy = -1; dy <= 0; dy++) for (let dx = -1; dx <= 0; dx++) {
        const tx = Math.floor(w.x + dx + 0.5), ty = Math.floor(w.y + dy + 0.5);
        if (!W.contains(tx, ty)) continue;
        const o = OBJECTS[W.obj(tx, ty)];
        if (!o || o.building || o.fire || o.holy || /pile$/.test(o.key) || /^(wall|gate)/.test(o.key)) continue;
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
const kept = (o) => o && (o.building || o.fire || o.holy || /pile$/.test(o.key) || /^(wall|gate)/.test(o.key));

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

// Pinceau de terrain : chaque case du disque passe par `cell(game, W, tx, ty, i)` une fois par
// trait (relever ne monte pas d'une marche à chaque image ; les outils `repeat` recommencent
// tant que le doigt reste appuyé : `hold`). L'état d'avant le trait est gardé pour l'annuler,
// les êtres pris dans l'eau sont ramenés au bord et l'habitat des bêtes est refait à la fin.
const UNDO_MAX = 30;
const brushR = (game) => BRUSH_SIZES[game.brushSize] - 1;

function terrainTool(o) {
  return {
    paint: true, terrain: true, done: null, snap: null, last: null, ...o,
    radius(game) { return brushR(game); },
    stroke(game, w) {
      const W = game.world, r = brushR(game), R = r + 0.45;
      const x0 = Math.floor(w.x), y0 = Math.floor(w.y);
      let wet = false;
      for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
        if (dx * dx + dy * dy > R * R) continue;
        const tx = x0 + dx, ty = y0 + dy;
        if (!W.contains(tx, ty)) continue;
        const i = ty * W.w + tx;
        if (this.done.has(i) || kept(OBJECTS[W.objs[i]])) continue;
        this.done.add(i);
        if (!this.snap.has(i)) this.snap.set(i, [W.tiles[i], W.levels[i], W.objs[i], W.road[i], W.pave[i]]);
        if (!this.cell(game, W, tx, ty, i)) continue;
        game.renderer.terrain.changed(tx, ty);
        game.renderer.grass.refresh(tx, ty);
        if (TILES[W.tiles[i]].liquid) wet = true;
      }
      if (wet) rescue(game, w.x, w.y, r + 1.5);
      this.last = w;
    },
    start(game, w) {
      this.done = new Set();
      this.snap = new Map();
      this.t0 = performance.now();
      if (this.begin) this.begin(game, w);
      this.stroke(game, w);
    },
    // le trait suit le doigt sans trou, même quand il glisse vite
    move(game, w) {
      if (!this.done) { this.start(game, w); return; }
      const a = this.last, step = Math.max(0.5, brushR(game) * 0.5);
      const d = Math.hypot(w.x - a.x, w.y - a.y);
      if (d < step) return;
      const n = Math.ceil(d / step);
      for (let k = 1; k <= n; k++) this.stroke(game, { x: a.x + (w.x - a.x) * (k / n), y: a.y + (w.y - a.y) * (k / n) });
    },
    // doigt immobile : relever, creuser, adoucir continuent (une marche de plus)
    hold(game, w) {
      if (!this.repeat || !this.done) return;
      this.done.clear();
      this.stroke(game, w);
    },
    end(game) {
      if (!this.done) return;
      if (this.snap.size) {
        const W = game.world, u = W._undo || (W._undo = []);
        u.push(this.snap);
        if (u.length > UNDO_MAX) u.shift();
        if (game.toolbar) game.toolbar.renderUndo();
      }
      this.done = this.snap = this.last = null;
      game.fauna.habitat();
      game.navy.scan();
    },
    // trait commencé par erreur (un deuxième doigt arrive pour bouger la carte) : effacé
    cancel(game) {
      if (!this.done) return;
      restore(game, this.snap);
      this.done = this.snap = this.last = null;
    },
  };
}

// Remet des cases dans l'état gardé (annulation), sans toucher aux villages bâtis depuis.
function restore(game, snap) {
  const W = game.world;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [i, s] of snap) {
    const tx = i % W.w, ty = (i - tx) / W.w;
    if (kept(OBJECTS[W.objs[i]])) continue;
    W.paint(tx, ty, s[0], s[1]);
    if (W.objs[i] !== s[2]) W.setObj(tx, ty, s[2]);
    if (W.road[i] !== s[3] || W.pave[i] !== s[4]) { W.road[i] = s[3]; W.pave[i] = s[4]; W.touch(i); }
    game.renderer.terrain.changed(tx, ty);
    game.renderer.grass.refresh(tx, ty);
    x0 = Math.min(x0, tx); y0 = Math.min(y0, ty); x1 = Math.max(x1, tx); y1 = Math.max(y1, ty);
  }
  if (x1 >= x0) rescue(game, (x0 + x1 + 1) / 2, (y0 + y1 + 1) / 2, Math.hypot(x1 - x0, y1 - y0) / 2 + 2);
  game.fauna.habitat();
  game.navy.scan();
}

// Bouton « Annuler » de l'onglet Terrain : défait le dernier trait.
export function undoTerrain(game) {
  const u = game.world && game.world._undo;
  if (!u || !u.length) return false;
  restore(game, u.pop());
  if (game.toolbar) game.toolbar.renderUndo();
  return true;
}
export const undoCount = (game) => (game.world && game.world._undo ? game.world._undo.length : 0);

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
    id: up ? 'terrain:raise' : 'terrain:lower', label: up ? 'Relever (montagne)' : 'Creuser', repeat: true,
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

// Aplanir : tout le trait prend la hauteur de la case touchée en premier (sur l'eau : de l'eau).
function flattenTool() {
  return terrainTool({
    id: 'terrain:flat', label: 'Aplanir', icon: () => ICON_URL.flat,
    begin(game, w) {
      const W = game.world, tx = Math.floor(w.x), ty = Math.floor(w.y);
      const i = W.contains(tx, ty) ? ty * W.w + tx : -1;
      this.lv = i < 0 ? 1 : W.levels[i];
      this.wet = i >= 0 && TILES[W.tiles[i]].liquid;
    },
    cell(game, W, tx, ty, i) {
      const was = TILES[W.tiles[i]];
      if (this.wet) return was.liquid ? false : W.paint(tx, ty, T.water.id, 0);
      if (was.liquid) return W.paint(tx, ty, this.lv <= 1 ? T.sand.id : T.grass.id, this.lv);
      return W.paint(tx, ty, this.lv >= MAX_HEIGHT ? T.stone.id : W.tiles[i], this.lv);
    },
  });
}

// Adoucir : chaque case de terre se rapproche d'une marche de la hauteur moyenne autour d'elle
// (falaises abruptes changées en pentes douces) ; l'eau ne bouge pas.
function smoothTool() {
  return terrainTool({
    id: 'terrain:smooth', label: 'Adoucir', icon: () => ICON_URL.smooth, repeat: true,
    cell(game, W, tx, ty, i) {
      if (TILES[W.tiles[i]].liquid) return false;
      let sum = 0, n = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        if (!W.contains(tx + dx, ty + dy)) continue;
        const j = (ty + dy) * W.w + tx + dx;
        sum += TILES[W.tiles[j]].liquid ? 0.5 : W.levels[j];
        n++;
      }
      const lv = W.levels[i], want = Math.max(1, Math.round(sum / n));
      if (want === lv) return false;
      const nl = lv + Math.sign(want - lv), id = W.tiles[i];
      return W.paint(tx, ty, nl >= MAX_HEIGHT ? T.stone.id : id === T.stone.id && nl <= 2 ? T.grass.id : id, nl);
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
    id: 'power:bolt', tap: true, label: 'Foudre', spacing: 1.6, reach: 1,
    icon: () => ICON_URL.bolt,
    act(game, w) {
      const fx = game.effects, [sx, sy] = isoOf(game, w.x, w.y), R = 1.4;
      const tx0 = Math.floor(w.x), ty0 = Math.floor(w.y);
      fx.bolt(sx, sy, 170, game.world.contains(tx0, ty0) && !TILES[game.world.tile(tx0, ty0)].liquid);
      fx.ring(sx, sy, R * 22, '#bfe3ff', 0.5);
      fx.ring(sx, sy, 10, '#ffffff', 0.3);
      fx.sparks(sx, sy, 14);
      fx.dust(sx, sy, 10);
      game.shake(5);
      const hit = [];
      around(game, w.x, w.y, R, (o) => {
        const n = Math.round(80 + o.maxHp * 0.75); // un héros robuste peut y survivre
        if (o.animal) { game.fauna.damage(o, n, null); return; }
        hit.push(o);
        game.faith.mark(o); // son royaume et ce qu'il faisait, lus avant qu'il tombe
        o.hp -= n;
        o.flash = 0.2;
        if (o.hp <= 0) game.combat.kill(o, null, { noKO: true });
      });
      game.faith.onBolt(w.x, w.y, hit); // colère divine pour les uns, signe de faveur pour leurs ennemis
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
    id: 'power:heal', tap: true, label: 'Soin divin', spacing: 1.2, reach: 2,
    icon: () => ICON_URL.cross,
    act(game, w) {
      const fx = game.effects, [sx, sy] = isoOf(game, w.x, w.y);
      fx.ring(sx, sy, 44, '#9dffa8', 0.6);
      fx.sparkle(sx, sy, ['#9dffa8', '#e0ffd0', '#ffffff'], 14);
      const touched = [];
      around(game, w.x, w.y, 2, (o) => {
        if (!o.animal) touched.push(o);
        if (o.hp >= o.maxHp) return;
        o.hp = o.maxHp;
        fx.sparkle(o.sx, o.sy, ['#9dffa8', '#e0ffd0'], 6);
      });
      game.faith.onHeal(w.x, w.y, touched); // miséricorde
    },
  });
}

function fury() {
  return brush({
    id: 'power:fury', tap: true, label: 'Fureur divine', spacing: 1.2, reach: 2,
    icon: () => ICON_URL.fist,
    act(game, w) {
      const fx = game.effects, [sx, sy] = isoOf(game, w.x, w.y);
      fx.ring(sx, sy, 44, '#ff4a3a', 0.6);
      const got = [];
      for (const o of game.grid.query(w.x, w.y, 2)) {
        if (!o.alive || Math.hypot(o.x - w.x, o.y - w.y) > 2) continue;
        o.buff = { damage: 1.6, speed: 1.3, guard: 0, left: 12, color: '#ff4a3a' };
        fx.ember(o.sx, o.sy - 10, '#ff6a50');
        got.push(o);
      }
      if (got.length) fx.text(sx, sy - 40, 'Fureur !', '#ff6a50', true);
      game.faith.onFury(w.x, w.y, got); // le dieu aime la guerre
    },
  });
}

function ascension() {
  return brush({
    id: 'power:up', tap: true, label: 'Élévation', spacing: 1.2, reach: 1,
    icon: () => ICON_URL.up,
    act(game, w) {
      const fx = game.effects, [sx, sy] = isoOf(game, w.x, w.y);
      fx.ring(sx, sy, 40, '#ffe07a', 0.6);
      const got = [];
      for (const o of game.grid.query(w.x, w.y, 1.6)) {
        if (!o.alive || o.role !== 'soldier' || o.level >= MAX_LEVEL || Math.hypot(o.x - w.x, o.y - w.y) > 1.6) continue;
        o.setLevel(o.level + 1);
        fx.levelUp(o.sx, o.sy);
        fx.text(o.sx, o.sy - 46, `${o.title} !`, '#ffe07a', true);
        got.push(o);
      }
      game.faith.onRaise(w.x, w.y, got);
    },
  });
}

// Bénédiction : un rayon de lumière. Ce que faisaient les bénis plaît au dieu (ils le croient :
// la guerre, le travail, les offrandes, les sacrifices, les enfants…), ils sont un peu soignés,
// et deux bénédictions font un élu. Touché, celui qui prie sait que le dieu l'entend.
function grace() {
  return brush({
    id: 'power:grace', tap: true, label: 'Bénédiction', spacing: 1.4, reach: 1,
    icon: () => ICON_URL.grace,
    act(game, w) {
      const fx = game.effects, [sx, sy] = isoOf(game, w.x, w.y);
      fx.beam(sx, sy, 150);
      fx.ring(sx, sy, 34, '#ffe07a', 0.7);
      const got = [];
      for (const o of game.grid.query(w.x, w.y, 1.5)) {
        if (!o.alive || Math.hypot(o.x - w.x, o.y - w.y) > 1.5) continue;
        o.hp = Math.min(o.maxHp, o.hp + o.maxHp * 0.3);
        fx.sparkle(o.sx, o.sy, ['#ffe07a', '#fff6d8'], 5);
        got.push(o);
      }
      game.faith.onGrace(w.x, w.y, got);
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
      id: 'terrain', label: 'Terrain', icon: 'mount', brush: true, groups: [7, 4],
      tools: [
        paintTool('deep', 'Océan'), paintTool('water', 'Eau'), paintTool('sand', 'Sable'), paintTool('grass', 'Herbe'),
        paintTool('meadow', 'Prairie'), paintTool('forest', 'Forêt'), paintTool('stone', 'Roche'), heightTool(true), heightTool(false), flattenTool(), smoothTool(),
      ],
    },
    { id: 'peoples', label: 'Peuples', icon: 'crown', level: true, tools: Object.values(UNIT_TYPES).map(spawnTool) },
    { id: 'animals', label: 'Animaux', icon: 'paw', tools: WILD.map(animalTool) },
    {
      id: 'nature', label: 'Nature', icon: 'tree', groups: [4, 3, 1],
      tools: [
        plantTool('oak', 'Chêne'), plantTool('pine', 'Sapin'), plantTool('bush', 'Buisson'), plantTool('berries', 'Baies'),
        plantTool('rock', 'Rocher'), plantTool('iron', 'Filon de fer'), plantTool('gold', "Filon d'or"), clearTool(),
      ],
    },
    { id: 'powers', label: 'Pouvoirs', icon: 'bolt', tools: [lightning(), grace(), blessing(), fury(), ascension(), eraser()] },
  ];
}

export const PAN = {
  id: 'pan', label: 'Regarder', paint: false, icon: () => ICON_URL.pan,
  // toucher un soldat = afficher sa fiche
  start(game, w, p) { game.select(game.unitAt(p.x, p.y)); },
};
