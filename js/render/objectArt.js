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
// saisons : 0 printemps, 1 été (sprites de base), 2 automne, 3 hiver
const SNOW = ramp('#8e9ab4', '#bcc6da', '#dde4f0', '#fbfdff');
const LEAF_SPRING = ramp('#245a2c', '#3a8038', '#5aa846', '#8cd264');
const AUTUMN = [ramp('#5a2a0e', '#94461a', '#c86a24', '#ec9a3c'), ramp('#4a1010', '#7e1e18', '#b03424', '#dc5a3a'), ramp('#5a4a10', '#947a1c', '#c8a42c', '#ecd05a')];
const BLOSSOM = [[255, 214, 226], [255, 240, 246], [246, 170, 196]];
const BUSH_AUTUMN = ramp('#4a2a10', '#7a4418', '#a86424', '#d08a3a');
// neige posée sur le dessus des formes (normale vers le haut), avec un bord irrégulier
const snowy = (t0, k = 0.45) => (p) => (p.nz * 0.9 - p.ny * 0.5 > k + hash(p.x, p.y, 97) * 0.25 ? SNOW[Math.min(3, p.shade + 1)] : t0 ? t0(p) : p.shade);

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
function oak(v, f, season = 1) {
  const s = (f - 1) * 0.7, parts = [];
  const H = 14 + v * 2;
  if (season === 3) {
    // hiver : branches nues, neige sur le dessus
    const bark = snowy(grain(3), 0.55);
    parts.push({ a: [0, 0, 0], b: [s * 0.2, 0, H + 2], r1: 1.9, r2: 1, ramp: BARK, group: 1, tex: grain(3) });
    const n = 5 + v;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + v, z0 = H - 3 + hash(i, v, 2) * 5, rr = 5 + hash(i, v, 1) * 2.5;
      const end = [Math.cos(a) * rr + s * 0.6, Math.sin(a) * rr * 0.8, z0 + 5 + hash(i, v, 4) * 4];
      parts.push({ a: [s * 0.15, 0, z0], b: end, r1: 0.75, r2: 0.35, ramp: BARK, group: 2, tex: bark });
      const a2 = a + (hash(i, v, 5) - 0.5) * 1.4;
      parts.push({ a: end, b: [end[0] + Math.cos(a2) * 2.4, end[1] + Math.sin(a2) * 2, end[2] + 2.4], r1: 0.35, r2: 0.2, ramp: BARK, group: 2, tex: bark });
    }
    return raw(renderModel(parts, { w: 100, h: 124, ox: 50, oy: 114, scale: 1.6 }), 50, 114);
  }
  parts.push({ a: [0, 0, 0], b: [s * 0.2, 0, H], r1: 1.9, r2: 1.2, ramp: BARK, group: 1, tex: grain(3) });
  const n = 5 + v;
  // printemps : vert tendre et fleurs ; automne : chaque grappe roussit à sa façon
  const leaf = (i) => (season === 2 ? AUTUMN[(hash(i, v, 8) * 3 + v) % 3 | 0] : season === 0 ? LEAF_SPRING : LEAF);
  const tex = season === 0 ? (p) => (hash(p.x, p.y, 9) < 0.1 ? BLOSSOM[(hash(p.x, p.y, 10) * 3) | 0] : grain(5)(p)) : grain(5);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + v, rr = 3.6 + hash(i, v, 1) * 1.6;
    const z = H + 2 + hash(i, v, 2) * 5;
    parts.push({ a: [Math.cos(a) * rr + s * (z / H), Math.sin(a) * rr * 0.8, z], r1: (4 + hash(i, v, 3) * 1.6) * (season === 2 ? 0.92 : 1), ramp: leaf(i), group: 2, tex });
  }
  parts.push({ a: [s * 1.3, 0, H + 7], r1: 4.6, ramp: leaf(n), group: 2, tex });
  return raw(renderModel(parts, { w: 100, h: 124, ox: 50, oy: 114, scale: 1.6 }), 50, 114);
}

// ---- sapin : tronc et 5 étages de rameaux tombants, plus sombres dessous
function pine(v, f, season = 1) {
  const s = (f - 1) * 0.6, parts = [], sn = season === 3;
  const H = 26 + v * 3;
  parts.push({ a: [0, 0, 0], b: [0, 0, 6], r1: 1.4, ramp: BARK, group: 1 });
  for (let k = 0; k < 5; k++) {
    const z = 5 + k * (H - 6) / 5, R = 7.5 - k * 1.3, sw = s * (z / H);
    parts.push({ a: [sw, 0, z + 2.2], r1: R * 0.55, ramp: PINE, group: 2, tex: sn ? snowy((p) => Math.max(0, grain(7)(p) - 1), 0.5) : (p) => Math.max(0, grain(7)(p) - 1) });
    const m = 7 - Math.floor(k / 2);
    for (let i = 0; i < m; i++) {
      const a = (i / m) * Math.PI * 2 + k * 0.5 + v;
      const t0 = (p) => (p.t > 0.75 ? Math.min(3, p.shade + 1) : grain(7)(p));
      parts.push({ a: [sw, 0, z + 2.6], b: [Math.cos(a) * R + sw, Math.sin(a) * R * 0.85, z], r1: 1.3, r2: 0.7, ramp: PINE, group: 2, tex: sn ? snowy(t0, 0.3) : t0 });
    }
  }
  parts.push({ a: [s, 0, H], b: [s * 1.2, 0, H + 3.5], r1: 1.3, r2: 0.3, ramp: PINE, group: 2, tex: sn ? snowy(null, 0.3) : undefined });
  return raw(renderModel(parts, { w: 96, h: 140, ox: 48, oy: 130, scale: 1.5 }), 48, 130);
}

// ---- buisson (avec ou sans baies)
function bush(v, f, berries, season = 1) {
  const s = (f - 1) * 0.3, parts = [], C0 = season === 2 ? BUSH_AUTUMN : BUSH;
  const t0 = (p) => (berries && hash(p.x, p.y, 13) < 0.09 ? BERRY[p.shade > 1 ? 3 : 2] : season === 0 && hash(p.x, p.y, 14) < 0.06 ? BLOSSOM[1] : grain(11)(p));
  const tex = season === 3 ? snowy(t0, 0.35) : t0;
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + v;
    parts.push({ a: [Math.cos(a) * 2 + s, Math.sin(a) * 1.6, 2.4 + (i % 2)], r1: 2.6 + hash(i, v, 9) * 0.8, ramp: C0, group: 1, tex });
  }
  parts.push({ a: [s, 0, 4.2], r1: 2.8, ramp: C0, group: 1, tex });
  return raw(renderModel(parts, { w: 44, h: 38, ox: 22, oy: 30, scale: 1.25 }), 22, 30);
}

// ---- rocher (avec mousse, ou veines de minerai)
function rock(v, vein, season = 1) {
  const parts = [], sn = season === 3;
  const n = 2 + (v % 3);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + v * 2;
    parts.push({ a: [Math.cos(a) * 2.2, Math.sin(a) * 1.8, 2.2 + hash(i, v, 21) * 1.5], r1: 3 + hash(i, v, 22) * 1.4, ramp: ROCK, group: i,
      tex: (p) => {
        if (vein && hash(p.x >> 1, p.y >> 1, 31 + v) < 0.22) return vein[Math.min(3, p.shade + (hash(p.x, p.y, 3) > 0.7 ? 1 : 0))];
        if (sn && p.nz > 0.55 && p.ny < 0.3) return SNOW[Math.min(3, p.shade + 1)];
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
function sapling(v, f, season = 1) {
  const s = (f - 1) * 0.3, L = season === 2 ? AUTUMN[v % 3] : season === 0 ? LEAF_SPRING : LEAF;
  const parts = [{ a: [0, 0, 0], b: [s, 0, 6], r1: 0.6, r2: 0.4, ramp: BARK, group: 1 }];
  if (season === 3) parts.push({ a: [s, 0, 6], b: [s + 1.4, 0, 7.6], r1: 0.35, r2: 0.2, ramp: BARK, group: 1, tex: snowy(null, 0.4) }, { a: [s, 0, 5], b: [s - 1.4, 0.3, 6.6], r1: 0.3, r2: 0.2, ramp: BARK, group: 1, tex: snowy(null, 0.4) });
  else parts.push({ a: [s - 1, 0, 6.5], r1: 1.8, ramp: L, group: 2, tex: grain(5) }, { a: [s + 1.2, 0.3, 7.4], r1: 1.6, ramp: L, group: 2, tex: grain(5) });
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

// ---- ruines d'un village mort : pans de murs écroulés, poutres calcinées, blocs tombés
// (big : grande salle ; wall : simple éboulis de rempart)
const CHAR = ramp('#1a120c', '#2e2016', '#4a3424', '#64482e');
function ruin(v, big, wall) {
  const parts = [], s = big ? 1.5 : 1;
  const stone = (p) => (p.nz > 0.6 && p.ny < 0.2 && hash(p.x, p.y, 61 + v) < 0.35 ? MOSS[Math.min(3, p.shade)] : grain(25 + v)(p));
  if (wall) {
    for (let i = 0; i < 5; i++) {
      const x = (i - 2) * 2.2 + (hash(i, v, 71) - 0.5), z = 0.8 + hash(i, v, 72) * 1.6;
      parts.push({ a: [x, (hash(i, v, 73) - 0.5) * 2, z], r1: 1.1 + hash(i, v, 74) * 0.8, ramp: ROCK, group: i, tex: stone });
    }
    return raw(renderModel(parts, { w: 44, h: 32, ox: 22, oy: 24, scale: 1.3 }), 22, 24);
  }
  // deux pans de murs en équerre, cassés à des hauteurs différentes
  const half = 3.6 * s;
  const walls = [[[-half, -half], [half, -half]], [[-half, -half], [-half, half]]];
  walls.forEach(([a, b], w) => {
    const n = big ? 4 : 3;
    for (let i = 0; i < n; i++) {
      const t0 = i / n, t1 = (i + 1) / n, h = (2 + hash(i, v + w * 7, 81) * (big ? 7 : 5)) * (i === n - 1 ? 0.5 : 1);
      const x0 = a[0] + (b[0] - a[0]) * t0, y0 = a[1] + (b[1] - a[1]) * t0, x1 = a[0] + (b[0] - a[0]) * t1, y1 = a[1] + (b[1] - a[1]) * t1;
      for (let z = 0.8; z < h; z += 1.6) parts.push({ a: [x0, y0, z], b: [x1, y1, z], r1: 0.95, ramp: ROCK, group: w * 10 + i, tex: stone });
    }
  });
  // poutre noircie tombée en travers, blocs au sol
  parts.push({ a: [-half + 1, -half + 1, 3.5 * s], b: [half - 1, half * 0.4, 0.6], r1: 0.6, ramp: CHAR, group: 30, tex: grain(5) });
  for (let i = 0; i < (big ? 6 : 4); i++) {
    const a = hash(i, v, 91) * Math.PI * 2, d = 1 + hash(i, v, 92) * half;
    parts.push({ a: [Math.cos(a) * d, Math.sin(a) * d, 0.7], r1: 0.7 + hash(i, v, 93) * 0.6, ramp: ROCK, group: 40 + i, tex: stone });
  }
  const W = big ? 80 : 60, H = big ? 70 : 52;
  return raw(renderModel(parts, { w: W, h: H, ox: W / 2, oy: H - 12, scale: 1.3 }), W / 2, H - 12);
}

// ---- foi : autel de pierre à vasque de bronze et flamme sacrée (3 images) ; sanctuaire :
// pierre levée coiffée d'or, cercle de petites pierres
const MARBLE = ramp('#5e5a66', '#8e8a96', '#c4c0c8', '#eeeaf0');
const BRONZE = ramp('#4a2a10', '#8a5420', '#c08038', '#e8b060');
const HOLY = [[255, 246, 216], [255, 224, 122], [255, 196, 70], [255, 255, 255]];
function altar(v, f) {
  const parts = [];
  const stone = grain(41 + v);
  // socle en deux gradins
  for (const [x, y] of [[-2.2, -2.2], [2.2, -2.2], [-2.2, 2.2], [2.2, 2.2], [0, 0]]) parts.push({ a: [x * 1.1, y * 1.1, 0.8], r1: 1.6, ramp: ROCK, group: 1, tex: stone });
  parts.push({ a: [-2, 0, 2.2], b: [2, 0, 2.2], r1: 1.5, ramp: MARBLE, group: 2, tex: stone }, { a: [0, -2, 2.2], b: [0, 2, 2.2], r1: 1.5, ramp: MARBLE, group: 2, tex: stone });
  parts.push({ a: [0, 0, 3.2], b: [0, 0, 4.4], r1: 0.7, r2: 0.6, ramp: MARBLE, group: 3 });
  // vasque
  parts.push({ a: [-1.2, 0, 5.2], b: [1.2, 0, 5.2], r1: 1.2, ramp: BRONZE, group: 4 });
  const SC = 1.7, buf = renderModel(parts, { w: 40, h: 50, ox: 20, oy: 38, scale: SC });
  // flamme sacrée dorée, dessinée à la main
  const fl = makeBuffer(40, 50), top = 38 - Math.round(6.4 * SC);
  for (let k = 0; k < 9; k++) {
    const x = 20 + Math.round(Math.sin(k * 1.9 + f * 2.3) * 2.5), h = 6 + ((hash(k, f, 63 + v) * 8) | 0);
    for (let j = 0; j < h; j++) fl.set(x + Math.round(Math.sin(j * 0.8 + f + k) * 0.6), top - j, HOLY[Math.min(3, Math.floor((1 - j / h) * 3.2))]);
  }
  for (let i = 0; i < fl.data.length; i += 4) if (fl.data[i + 3]) { buf.data[i] = fl.data[i]; buf.data[i + 1] = fl.data[i + 1]; buf.data[i + 2] = fl.data[i + 2]; buf.data[i + 3] = 255; }
  return raw(buf, 20, 38);
}
const GILT = ramp('#6b4a10', '#b0851e', '#e0b23a', '#ffe07a');
function shrine(v) {
  const parts = [], stone = (p) => (p.nz > 0.6 && hash(p.x, p.y, 51 + v) < 0.3 ? MOSS[Math.min(3, p.shade)] : grain(47 + v)(p));
  // pierre levée effilée, coiffe d'or
  parts.push({ a: [0, 0, 0.5], b: [0.3, 0, 10], r1: 2, r2: 1.2, ramp: MARBLE, group: 1, tex: grain(43 + v) });
  parts.push({ a: [0.35, 0, 11.2], r1: 1.35, ramp: GILT, group: 2 });
  // bande gravée dorée
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; parts.push({ a: [0.15 + Math.cos(a) * 1.6, Math.sin(a) * 1.6, 5.6], r1: 0.45, ramp: GILT, group: 3 }); }
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2 + v; parts.push({ a: [Math.cos(a) * 3.4, Math.sin(a) * 3, 0.5], r1: 0.75, ramp: ROCK, group: 10 + i, tex: stone }); }
  return raw(renderModel(parts, { w: 40, h: 56, ox: 20, oy: 44, scale: 1.6 }), 20, 44);
}

// Constructeurs bruts (buffers), utilisables aussi hors navigateur (outils de prévisualisation).
export const BUILDERS = { oak, pine, bush, rock, pebble, stump, sapling, wheat, campfire, woodpile, stonepile, foodpile, ruin, altar, shrine, IRON, GOLD };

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
  S.ruin_s = set((v) => ruin(v, false, false));
  S.ruin_l = set((v) => ruin(v, true, false));
  S.ruin_w = set((v) => ruin(v, false, true));
  S.altar = set(altar, 3);
  S.shrine = set((v) => shrine(v));
  return S;
}

// ---- saisons : les sprites qui changent (le reste vient de buildObjectArt, l'été)
// Chaque saison est cuite par petits morceaux (quelques ms par image) pendant la précédente,
// puis chaque objet bascule avec sa case pendant le fondu ; deux saisons en mémoire au plus.
const SEASONAL = {
  0: { oak: [oak, SWAY], bush: [(v, f, s) => bush(v, f, false, s), SWAY], berries: [(v, f, s) => bush(v, f, true, s), SWAY], sapling: [sapling, SWAY] },
  1: {},
  2: { oak: [oak, SWAY], bush: [(v, f, s) => bush(v, f, false, s), SWAY], berries: [(v, f, s) => bush(v, f, true, s), SWAY], sapling: [sapling, SWAY] },
  3: {
    oak: [oak, SWAY], pine: [pine, SWAY], bush: [(v, f, s) => bush(v, f, false, s), SWAY], berries: [(v, f, s) => bush(v, f, true, s), SWAY], sapling: [sapling, SWAY],
    rock: [(v, f, s) => rock(v, null, s), 1], iron: [(v, f, s) => rock(v, IRON, s), 1], gold: [(v, f, s) => rock(v, GOLD, s), 1],
  },
};

function seasonSet(season) {
  const jobs = [], arts = {};
  for (const [art, [fn, frames]] of Object.entries(SEASONAL[season])) {
    arts[art] = Array.from({ length: VARIANTS }, () => new Array(frames));
    for (let v = 0; v < VARIANTS; v++) for (let f = 0; f < frames; f++) jobs.push([art, v, f, fn]);
  }
  return { season, jobs, arts, done: !jobs.length };
}

function stepSet(set, ms) {
  const end = performance.now() + ms;
  while (set.jobs.length && performance.now() < end) {
    const [art, v, f, fn] = set.jobs.pop();
    set.arts[art][v][f] = toSprite(fn(v, f, set.season));
  }
  set.done = !set.jobs.length;
}

function releaseSet(set) {
  if (!set) return;
  for (const a of Object.values(set.arts)) for (const fr of a) for (const s of fr) if (s) { s.img.width = 0; s.img.height = 0; }
}

export class SeasonArt {
  constructor(base) { this.base = base; this.cur = null; this.next = null; }

  // À chaque image : saisons du fondu (from → to). `cur` = saison de départ ; `next` = celle
  // d'arrivée (cuite d'avance pendant la saison, plus vite pendant le fondu).
  update(from, to, ms = 3) {
    if (!this.cur) { this.cur = seasonSet(from); stepSet(this.cur, 1e9); }
    if (this.cur.season !== from) {
      // le fondu est fini : la saison d'arrivée devient la saison en cours
      if (!this.next || this.next.season !== from) { releaseSet(this.next); this.next = seasonSet(from); }
      stepSet(this.next, ms * 3);
      if (this.next.done) { releaseSet(this.cur); this.cur = this.next; this.next = null; }
      return;
    }
    const ns = from === to ? (from + 1) & 3 : to;
    if (!this.next || this.next.season !== ns) { releaseSet(this.next); this.next = seasonSet(ns); }
    if (!this.next.done) stepSet(this.next, from === to ? ms : ms * 2);
  }

  // image d'un objet dans une saison (celle de départ tant que l'autre n'est pas prête)
  get(art, season = this.cur && this.cur.season) {
    const n = this.next, set = n && n.done && n.season === season ? n : this.cur;
    return (set && set.arts[art]) || this.base[art];
  }
}

// Bâtiments : lourds à cuire, donc faits à la demande, la première fois qu'on en voit un.
// Les maisons du royaume ont deux toits (chaume, bardeaux).
export function buildingArt(art) {
  const one = [toSprite(buildingSprite(art, 0))];
  const two = art === 'house_knight' ? [toSprite(buildingSprite(art, 1))] : one;
  return Array.from({ length: VARIANTS }, (_, v) => (v % 2 ? two : one));
}
