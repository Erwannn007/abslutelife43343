// Sprites des objets du monde (charte BRAINLESS) : arbres en grappes de sphères qui se
// balancent au vent (4 images), sapins à étages de rameaux, buissons, baies, rochers
// moussus, filons de fer et d'or. Plusieurs variantes par objet.
import { renderModel, ramp, hash, makeBuffer, outlineBuffer } from './raster.js';
import { buildingSprite } from './buildingArt.js';

const BARK = ramp('#2e1c10', '#553620', '#7a5233', '#9a6d45');
const LEAF = ramp('#1d4728', '#2d6a33', '#4a923d', '#7dc257');
const PINE = ramp('#123327', '#1c4c35', '#2a6843', '#448a52');
const BUSH = ramp('#1a4424', '#28622f', '#3f8a3a', '#69b14f');
const ROCK = ramp('#34373f', '#5a5f6b', '#838894', '#b1b6bf');
const MOSS = ramp('#2b4a23', '#3e6a2c', '#5a8c3a', '#86b356');
const IRON = [[110, 52, 30], [150, 74, 40], [190, 104, 58], [222, 140, 90]];
const GOLD = [[150, 110, 20], [210, 160, 40], [245, 205, 70], [255, 240, 150]];
const BERRY = [[120, 10, 30], [180, 20, 40], [225, 50, 60], [255, 120, 120]];

export const VARIANTS = 3;
export const SWAY = 4; // images de balancement

const raw = (buf, ox, oy) => ({ buf, ox, oy });

function toSprite({ buf, ox, oy }) {
  const c = document.createElement('canvas');
  c.width = buf.w;
  c.height = buf.h;
  c.getContext('2d').putImageData(new ImageData(buf.data, buf.w, buf.h), 0, 0);
  return { img: c, ox, oy };
}

const grain = (seed) => (p) => (hash(p.x, p.y, seed) < 0.15 ? Math.max(0, p.shade - 1) : hash(p.x, p.y, seed + 1) > 0.94 ? Math.min(3, p.shade + 1) : p.shade);

// ---- chêne : tronc effilé + houppier en grappe de 5 à 7 sphères
function oak(v, f) {
  const s = (f - 1) * 0.7, parts = [];
  const H = 14 + v * 2;
  parts.push({ a: [0, 0, 0], b: [s * 0.2, 0, H], r1: 1.9, r2: 1.2, ramp: BARK, group: 1, tex: grain(3) });
  const n = 5 + v;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + v, rr = 3.6 + hash(i, v, 1) * 1.6;
    const z = H + 2 + hash(i, v, 2) * 5;
    parts.push({ a: [Math.cos(a) * rr + s * (z / H), Math.sin(a) * rr * 0.8, z], r1: 4 + hash(i, v, 3) * 1.6, ramp: LEAF, group: 2, tex: grain(5) });
  }
  parts.push({ a: [s * 1.3, 0, H + 7], r1: 4.6, ramp: LEAF, group: 2, tex: grain(5) });
  return raw(renderModel(parts, { w: 100, h: 124, ox: 50, oy: 114, scale: 1.6 }), 50, 114);
}

// ---- sapin : tronc et 5 étages de rameaux tombants, plus sombres dessous
function pine(v, f) {
  const s = (f - 1) * 0.6, parts = [];
  const H = 26 + v * 3;
  parts.push({ a: [0, 0, 0], b: [0, 0, 6], r1: 1.4, ramp: BARK, group: 1 });
  for (let k = 0; k < 5; k++) {
    const z = 5 + k * (H - 6) / 5, R = 7.5 - k * 1.3, sw = s * (z / H);
    parts.push({ a: [sw, 0, z + 2.2], r1: R * 0.55, ramp: PINE, group: 2, tex: (p) => Math.max(0, grain(7)(p) - 1) });
    const m = 7 - Math.floor(k / 2);
    for (let i = 0; i < m; i++) {
      const a = (i / m) * Math.PI * 2 + k * 0.5 + v;
      parts.push({ a: [sw, 0, z + 2.6], b: [Math.cos(a) * R + sw, Math.sin(a) * R * 0.85, z], r1: 1.3, r2: 0.7, ramp: PINE, group: 2,
        tex: (p) => (p.t > 0.75 ? Math.min(3, p.shade + 1) : grain(7)(p)) });
    }
  }
  parts.push({ a: [s, 0, H], b: [s * 1.2, 0, H + 3.5], r1: 1.3, r2: 0.3, ramp: PINE, group: 2 });
  return raw(renderModel(parts, { w: 96, h: 140, ox: 48, oy: 130, scale: 1.5 }), 48, 130);
}

// ---- buisson (avec ou sans baies)
function bush(v, f, berries) {
  const s = (f - 1) * 0.3, parts = [];
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + v;
    parts.push({ a: [Math.cos(a) * 2 + s, Math.sin(a) * 1.6, 2.4 + (i % 2)], r1: 2.6 + hash(i, v, 9) * 0.8, ramp: BUSH, group: 1,
      tex: (p) => (berries && hash(p.x, p.y, 13) < 0.09 ? BERRY[p.shade > 1 ? 3 : 2] : grain(11)(p)) });
  }
  parts.push({ a: [s, 0, 4.2], r1: 2.8, ramp: BUSH, group: 1, tex: (p) => (berries && hash(p.x, p.y, 13) < 0.09 ? BERRY[3] : grain(11)(p)) });
  return raw(renderModel(parts, { w: 44, h: 38, ox: 22, oy: 30, scale: 1.25 }), 22, 30);
}

// ---- rocher (avec mousse, ou veines de minerai)
function rock(v, vein) {
  const parts = [];
  const n = 2 + (v % 3);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + v * 2;
    parts.push({ a: [Math.cos(a) * 2.2, Math.sin(a) * 1.8, 2.2 + hash(i, v, 21) * 1.5], r1: 3 + hash(i, v, 22) * 1.4, ramp: ROCK, group: i,
      tex: (p) => {
        if (vein && hash(p.x >> 1, p.y >> 1, 31 + v) < 0.22) return vein[Math.min(3, p.shade + (hash(p.x, p.y, 3) > 0.7 ? 1 : 0))];
        if (!vein && p.nz > 0.6 && p.ny < 0.2 && hash(p.x, p.y, 23) < 0.6) return MOSS[Math.min(3, p.shade)];
        return grain(25)(p);
      } });
  }
  return raw(renderModel(parts, { w: 52, h: 44, ox: 26, oy: 34, scale: 1.3 }), 26, 34);
}

// ---- cailloux (dessinés à la main)
function pebble(v) {
  const b = makeBuffer(16, 10);
  for (let i = 0; i < 3; i++) {
    const cx = 3 + i * 4 + Math.round(hash(i, v, 41) * 2), cy = 4 + Math.round(hash(i, v, 42) * 3);
    b.set(cx, cy, ROCK[2]); b.set(cx + 1, cy, ROCK[3]); b.set(cx, cy + 1, ROCK[1]); b.set(cx + 1, cy + 1, ROCK[1]);
  }
  return raw(outlineBuffer(b, 0.35), 8, 6);
}

// ---- souche et jeune pousse (les arbres repoussent)
function stump(v) {
  const parts = [{ a: [0, 0, 0], b: [0, 0, 2.2 + v * 0.3], r1: 1.9, r2: 1.7, ramp: BARK, group: 1,
    tex: (p) => (p.nz > 0.7 ? (Math.hypot(p.ex, p.ey) / p.r > 0.5 ? 3 : 2) : grain(3)(p)) }]; // cernes du bois
  return raw(renderModel(parts, { w: 24, h: 20, ox: 12, oy: 15, scale: 1.4 }), 12, 15);
}
function sapling(v, f) {
  const s = (f - 1) * 0.3;
  const parts = [{ a: [0, 0, 0], b: [s, 0, 6], r1: 0.6, r2: 0.4, ramp: BARK, group: 1 },
    { a: [s - 1, 0, 6.5], r1: 1.8, ramp: LEAF, group: 2, tex: grain(5) }, { a: [s + 1.2, 0.3, 7.4], r1: 1.6, ramp: LEAF, group: 2, tex: grain(5) }];
  return raw(renderModel(parts, { w: 30, h: 34, ox: 15, oy: 28, scale: 1.4 }), 15, 28);
}

// ---- blé, en 3 stades (dessiné à la main)
const WHEAT_G = ramp('#2f6b2c', '#468a37', '#5fa843', '#85c95a');
const WHEAT_Y = ramp('#7a5a1c', '#b08a30', '#d8b44e', '#f0d77a');
function wheat(stage, v, f) {
  const b = makeBuffer(26, 20), C = stage === 3 ? WHEAT_Y : WHEAT_G, H = [0, 3, 6, 9][stage], sway = (f - 1) * 0.6;
  for (let i = 0; i < 9; i++) {
    const bx = 3 + ((i * 2.6 + hash(i, v, 51) * 2) | 0), by = 13 + ((i * 7) % 5) - 2;
    for (let k = 0; k < H; k++) {
      const x = bx + Math.round(sway * (k / H) * (k / H) * 2);
      b.set(x, by - k, C[k > H - 3 && stage === 3 ? 3 : 1 + (k > H / 2 ? 1 : 0)]);
    }
    if (stage === 3) { const x = bx + Math.round(sway * 2); b.set(x - 1, by - H + 1, C[2]); b.set(x + 1, by - H + 2, C[2]); }
  }
  // sillons de terre
  for (let x = 2; x < 24; x++) for (const y of [14, 17]) if (hash(x, y, 52) < 0.7) b.set(x, y, [102, 67, 48]);
  return raw(outlineBuffer(b, 0.4), 13, 16);
}

// ---- feu de camp : cercle de pierres, bûches, flammes (3 images)
const FLAME = [[200, 40, 30], [255, 120, 40], [255, 200, 80], [255, 243, 176]];
function campfire(v, f) {
  const parts = [];
  for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI * 2; parts.push({ a: [Math.cos(a) * 3, Math.sin(a) * 3, 0.6], r1: 1.1, ramp: ROCK, group: i }); }
  parts.push({ a: [-2, -0.5, 1], b: [2, 0.6, 1.4], r1: 0.7, ramp: BARK, group: 10 }, { a: [-1, 1.8, 1.1], b: [1.2, -1.8, 1.5], r1: 0.7, ramp: BARK, group: 11 });
  const buf = renderModel(parts, { w: 40, h: 44, ox: 20, oy: 34, scale: 1.4 });
  // flammes dessinées à la main par-dessus
  const fl = makeBuffer(40, 44);
  for (let k = 0; k < 14; k++) {
    const x = 20 + Math.round(Math.sin(k * 1.7 + f * 2.1) * 3), h = 6 + ((hash(k, f, 61) * 10) | 0);
    for (let j = 0; j < h; j++) fl.set(x + Math.round(Math.sin(j * 0.7 + f + k) * 0.6), 31 - j, FLAME[Math.min(3, Math.floor((1 - j / h) * 3.2))]);
  }
  for (let i = 0; i < fl.data.length; i += 4) if (fl.data[i + 3]) { buf.data[i] = fl.data[i]; buf.data[i + 1] = fl.data[i + 1]; buf.data[i + 2] = fl.data[i + 2]; buf.data[i + 3] = 255; }
  return raw(buf, 20, 34);
}

// ---- tas de ressources du campement
function woodpile(v) {
  const parts = [];
  for (let r = 0; r < 3; r++) for (let i = 0; i < 3 - r; i++) {
    const x = (i - (2 - r) / 2) * 1.9, z = 1 + r * 1.6;
    parts.push({ a: [x, -2.6, z], b: [x, 2.6, z], r1: 0.9, ramp: BARK, group: r * 3 + i, tex: (p) => (p.t < 0.05 || p.t > 0.95 ? 3 : grain(3)(p)) });
  }
  return raw(renderModel(parts, { w: 40, h: 34, ox: 20, oy: 26, scale: 1.4 }), 20, 26);
}
function stonepile(v) {
  const parts = [];
  for (let i = 0; i < 6; i++) { const a = i * 2.1; parts.push({ a: [Math.cos(a) * (i < 5 ? 2 : 0), Math.sin(a) * (i < 5 ? 1.6 : 0), i < 5 ? 1 : 2.6], r1: 1.5, ramp: ROCK, group: i, tex: grain(25) }); }
  return raw(renderModel(parts, { w: 36, h: 30, ox: 18, oy: 22, scale: 1.4 }), 18, 22);
}
function foodpile(v) {
  const parts = [{ a: [0, 0, 0.3], b: [0, 0, 2.4], r1: 2.6, r2: 3, ramp: ramp('#4a3010', '#7a5420', '#a87a34', '#d0a050'), group: 1,
    tex: (p) => (((p.x + p.y) & 1) ? Math.max(0, p.shade - 1) : p.shade) }];
  for (let i = 0; i < 6; i++) { const a = i * 1.05; parts.push({ a: [Math.cos(a) * 1.6, Math.sin(a) * 1.4, 3.1], r1: 0.8, ramp: i % 2 ? BERRY : ramp('#7a5a1c', '#b08a30', '#d8b44e', '#f0d77a'), group: 2 }); }
  return raw(renderModel(parts, { w: 32, h: 30, ox: 16, oy: 22, scale: 1.4 }), 16, 22);
}

// Constructeurs bruts (buffers), utilisables aussi hors navigateur (outils de prévisualisation).
export const BUILDERS = { oak, pine, bush, rock, pebble, stump, sapling, wheat, campfire, woodpile, stonepile, foodpile, IRON, GOLD };

// Toutes les images : SPRITES[art][variante][image]
export function buildObjectArt() {
  const S = {};
  const range = (n, fn) => Array.from({ length: n }, (_, i) => toSprite(fn(i)));
  const set = (fn, frames = 1) => Array.from({ length: VARIANTS }, (_, v) => range(frames, (f) => fn(v, f)));
  S.oak = set(oak, SWAY);
  S.pine = set(pine, SWAY);
  S.bush = set((v, f) => bush(v, f, false), SWAY);
  S.berries = set((v, f) => bush(v, f, true), SWAY);
  S.rock = set((v) => rock(v, null));
  S.iron = set((v) => rock(v, IRON));
  S.gold = set((v) => rock(v, GOLD));
  S.pebble = set((v) => pebble(v));
  S.stump = set((v) => stump(v));
  S.sapling = set(sapling, SWAY);
  S.wheat1 = set((v) => wheat(1, v, 1));
  S.wheat2 = set((v, f) => wheat(2, v, f), SWAY);
  S.wheat3 = set((v, f) => wheat(3, v, f), SWAY);
  S.campfire = set(campfire, 3);
  S.woodpile = set((v) => woodpile(v));
  S.stonepile = set((v) => stonepile(v));
  S.foodpile = set((v) => foodpile(v));
  return S;
}

// Bâtiments : lourds à cuire, donc faits à la demande, la première fois qu'on en voit un.
// Les maisons du royaume ont deux toits (chaume, bardeaux).
export function buildingArt(art) {
  const one = [toSprite(buildingSprite(art, 0))];
  const two = art === 'house_knight' ? [toSprite(buildingSprite(art, 1))] : one;
  return Array.from({ length: VARIANTS }, (_, v) => (v % 2 ? two : one));
}
