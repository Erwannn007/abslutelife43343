// Thème de l'interface façon WorldBox : fenêtres d'ardoise bleu nuit, boutons de pouvoir,
// onglets, rubans de titre, bannières de tissu, en pixel art généré par code
// (mêmes rampes de 4 tons et même grain que le monde). Les textures sont posées en
// variables CSS (--tex-*) et utilisées en border-image / background dans style.css.
import { makeBuffer, outlineBuffer, hash, ramp, hex } from '../render/raster.js';
import { lonLat, isLand } from '../world/europe.js';

export const P = 2; // pixels écran (CSS) par pixel d'interface

export const PAL = {
  WOOD: ramp('#3d2614', '#5e3d22', '#86593a', '#a87a52'),
  DARKWOOD: ramp('#1e120a', '#2e1c10', '#45301c', '#5e4228'),
  PARCH: ramp('#b09a72', '#d2c19a', '#e9dcb8', '#f8efd4'),
  GOLD: ramp('#6b4a10', '#b0851e', '#e0b23a', '#ffe07a'),
  IRON: ramp('#2a2e36', '#4a505c', '#7a828f', '#b4bac4'),
  MOSS: ramp('#1f3d1c', '#2f6b2c', '#468a37', '#6fb34a'),
  BLUE: ramp('#14213c', '#2a4474', '#3d62a0', '#5d88c8'),
  RED: ramp('#3a0a10', '#8a1626', '#c42838', '#ec5a5e'),
  SLATE: ramp('#1c1c1f', '#26262a', '#323237', '#46464d'),
  NIGHT: ramp('#121214', '#18181b', '#202024', '#2b2b30'),
  STEEL: ramp('#36363c', '#52525a', '#7a7a84', '#b0b0ba'),
  BTN: ramp('#2a2a30', '#44444c', '#5c5c66', '#8a8a96'),
  GREEN: ramp('#173a1a', '#2a6a2a', '#3c8c34', '#6fc04e'),
  INK: hex('#07090d'),
};

function toURL(buf, s = P) {
  const c = document.createElement('canvas');
  c.width = buf.w * s;
  c.height = buf.h * s;
  const x = c.getContext('2d');
  x.imageSmoothingEnabled = false;
  const src = document.createElement('canvas');
  src.width = buf.w;
  src.height = buf.h;
  src.getContext('2d').putImageData(new ImageData(buf.data, buf.w, buf.h), 0, 0);
  x.drawImage(src, 0, 0, c.width, c.height);
  return c.toDataURL();
}

// Distance au bord + coin arrondi d'un pixel.
function edge(x, y, n, m = n) {
  return Math.min(x, y, n - 1 - x, m - 1 - y);
}
function cut(x, y, n, m = n, r = 1) {
  const cx = Math.min(x, n - 1 - x), cy = Math.min(y, m - 1 - y);
  return cx + cy < r;
}

// ---------------------------------------------------------------- matières façon WorldBox
// Fenêtres en ardoise bleu nuit, liseré clair en haut à gauche, contour d'encre ;
// boutons de pouvoir creusés (cadre doré quand choisi) ; boutons bombés bleus, verts, rouges.

// Cadre de fenêtre (24x24, découpe 8).
function panelFrame(R = PAL.SLATE, rim = PAL.STEEL) {
  const N = 24, b = makeBuffer(N, N);
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      if (cut(x, y, N, N, 2)) continue;
      const e = edge(x, y, N), tl = x + y < N - 1, h = hash(x, y, 71);
      let c;
      if (e === 0 || (e === 1 && cut(x, y, N, N, 3))) c = PAL.INK;
      else if (e === 1) c = rim[tl ? 3 : 1];
      else if (e === 2) c = rim[tl ? 2 : 0];
      else if (e === 3) c = PAL.INK;
      else c = R[h < 0.12 ? 1 : 2];
      b.set(x, y, c);
    }
  }
  return b;
}

// Encart creusé (fond des listes et des sections) : 16x16, découpe 5.
function insetFrame(R = PAL.SLATE) {
  const N = 16, b = makeBuffer(N, N);
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      if (cut(x, y, N)) continue;
      const e = edge(x, y, N), tl = x + y < N - 1, h = hash(x, y, 73);
      let c;
      if (e === 0) c = tl ? PAL.INK : R[3];
      else if (e === 1) c = tl ? R[0] : R[1];
      else c = R[h < 0.1 ? 0 : 1];
      b.set(x, y, c);
    }
  }
  return b;
}

// Grain de remplissage répétable (32x32), très discret.
function tile(R, seed, s0 = 2) {
  const N = 32, b = makeBuffer(N, N);
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const h = hash(x, y, seed);
      let s = s0;
      if (h < 0.08) s = s0 - 1; else if (h > 0.97) s = Math.min(3, s0 + 1);
      b.set(x, y, R[s]);
    }
  }
  return b;
}

// Bouton de pouvoir (20x20, découpe 6). on = cadre doré du pouvoir choisi.
function powerSlot(on) {
  const N = 20, b = makeBuffer(N, N), R = PAL.SLATE, G = PAL.GOLD;
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      if (cut(x, y, N, N, 2)) continue;
      const e = edge(x, y, N), tl = x + y < N - 1, h = hash(x, y, 21);
      let c;
      if (e === 0 || (e === 1 && cut(x, y, N, N, 3))) c = PAL.INK;
      else if (e === 1) c = on ? PAL.RED[tl ? 3 : 2] : PAL.STEEL[tl ? 3 : 1];
      else if (e === 2) c = on ? PAL.RED[tl ? 2 : 1] : PAL.STEEL[tl ? 1 : 0];
      else if (e === 3) c = PAL.INK;
      else c = on ? PAL.NIGHT[h < 0.15 ? 2 : 3] : PAL.NIGHT[h < 0.15 ? 0 : 1];
      b.set(x, y, c);
    }
  }
  return b;
}

// Bouton bombé (16x16, découpe 5). down = enfoncé.
function button(R, down) {
  const N = 16, b = makeBuffer(N, N);
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      if (cut(x, y, N, N, 2)) continue;
      const e = edge(x, y, N), h = hash(x, y, 33);
      let c;
      if (e === 0 || (e === 1 && cut(x, y, N, N, 3))) c = PAL.INK;
      else if (!down && y <= 2) c = R[3];
      else if (!down && N - 1 - y <= 3) c = R[0];
      else if (down && y <= 2) c = R[0];
      else c = R[h < 0.12 ? 1 : 2];
      b.set(x, y, c);
    }
  }
  return b;
}

// Onglet au-dessus de la barre de pouvoirs (16x16, découpe 5, sans bord bas).
function tabFrame(on) {
  const N = 16, b = makeBuffer(N, N), R = on ? PAL.RED : PAL.SLATE;
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      if (y < 4 && cut(x, y, N, N, 2)) continue;
      const ex = Math.min(x, N - 1 - x), e = Math.min(ex, y), h = hash(x, y, 37);
      let c;
      if (e === 0 || (e === 1 && y < 4 && cut(x, y, N, N, 3))) c = PAL.INK;
      else if (e === 1) c = on ? PAL.RED[3] : PAL.STEEL[x < N / 2 ? 2 : 1];
      else c = R[h < 0.12 ? 1 : 2];
      b.set(x, y, c);
    }
  }
  return b;
}

// Ruban de titre des fenêtres (16x12, découpe 5).
function ribbon() {
  const W = 16, H = 12, b = makeBuffer(W, H), R = PAL.NIGHT, G = PAL.GOLD;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (cut(x, y, W, H, 2)) continue;
      const e = edge(x, y, W, H), h = hash(x, y, 39);
      let c;
      if (e === 0 || (e === 1 && cut(x, y, W, H, 3))) c = PAL.INK;
      else if (e === 1) c = G[y < H / 2 ? 3 : 1];
      else c = R[h < 0.12 ? 2 : 3];
      b.set(x, y, c);
    }
  }
  return b;
}

// Bannière de faction : tissu suspendu à une hampe, bas en queue d'aronde.
function banner(R) {
  const W = 24, H = 32, b = makeBuffer(W, H);
  for (let x = 1; x < W - 1; x++) { b.set(x, 1, PAL.WOOD[3]); b.set(x, 2, PAL.WOOD[1]); }
  for (const kx of [0, W - 2]) { b.set(kx, 1, PAL.GOLD[3]); b.set(kx + 1, 1, PAL.GOLD[2]); b.set(kx, 2, PAL.GOLD[1]); b.set(kx + 1, 2, PAL.GOLD[1]); }
  for (let x = 3; x < W - 3; x++) {
    const bottom = H - 2 - Math.round(4 * (1 - Math.abs(x - (W - 1) / 2) / ((W - 6) / 2)));
    for (let y = 3; y <= bottom; y++) {
      const h = hash(x, y, 51);
      let s = x < 8 ? 3 : x > W - 9 ? 1 : 2;
      if (h < 0.1) s = Math.max(0, s - 1);
      let c = R[s];
      if (x === 4 || x === W - 5 || y >= bottom - 1) c = PAL.GOLD[y >= bottom - 1 ? 2 : 3]; // galon doré
      b.set(x, y, c);
    }
  }
  return outlineBuffer(b, 0.3);
}

// Losange d'herbe isométrique (aperçu des tailles de monde).
function isoMap(k) {
  const W = 34, H = 26, b = makeBuffer(W, H), G = PAL.MOSS;
  const hw = 6 + k * 5, hh = hw / 2, cx = 17, cy = 10;
  const inside = (x, y) => Math.abs(x - cx) / hw + Math.abs(y - cy) / hh <= 1;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (inside(x, y)) b.set(x, y, G[hash(x, y, 61) < 0.15 ? 1 : hash(x, y, 62) > 0.9 ? 3 : 2]);
      else if (y > cy && (inside(x, y - 1) || inside(x, y - 2) || inside(x, y - 3))) b.set(x, y, PAL.WOOD[x < cx ? 2 : 1]); // flanc de terre
    }
  }
  return outlineBuffer(b, 0.3);
}

// Petite carte iso d'un type de monde (menu) : continent, archipel, plaine, océan.
function kindMap(kind) {
  const W = 34, H = 22, b = makeBuffer(W, H), G = PAL.MOSS, SEA = ramp('#163a6a', '#1d4b82', '#2c64a3', '#6fa9dc');
  const SAND = ramp('#c9b06c', '#dfc98a', '#ecdca2', '#f6ebbf');
  const cx = 17, cy = 9, hw = 16, hh = 8;
  const d = (x, y) => Math.abs(x - cx) / hw + Math.abs(y - cy) / hh;
  const land = (x, y) => {
    const n = hash(x >> 1, y >> 1, 71) * 0.25, e = d(x, y);
    if (kind === 'ocean') return false;
    if (kind === 'flat') return e < 0.78;
    if (kind === 'europe') {
      // la même carte que le jeu, vue dans le losange (le nord en haut)
      const S = 100, u = (x - cx) / hw, v = (y - cy) / hh;
      const tx = ((u + v) * 0.3 + 0.5) * S, ty = ((v - u) * 0.3 + 0.5) * S; // vue resserrée sur l'Europe
      const [lon, lat] = lonLat(S, tx, ty);
      return isLand(lon, lat);
    }
    if (kind === 'islands') return [[10, 7, 4], [22, 6, 5], [17, 12, 4], [26, 11, 3]].some(([ix, iy, r]) => Math.hypot((x - ix) / 2, y - iy) < r * 0.6 + n * 2);
    return e + n < 0.82;
  };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (d(x, y) <= 1) {
      if (land(x, y)) b.set(x, y, land(x, y + 1) || d(x, y + 1) > 1 ? G[hash(x, y, 61) < 0.15 ? 1 : hash(x, y, 62) > 0.9 ? 3 : 2] : SAND[2]);
      else b.set(x, y, SEA[hash(x, y, 63) < 0.12 ? 3 : hash(x, y, 64) < 0.2 ? 1 : 2]);
    } else if (y > cy && (d(x, y - 1) <= 1 || d(x, y - 2) <= 1)) b.set(x, y, PAL.WOOD[x < cx ? 2 : 1]);
  }
  return outlineBuffer(b, 0.3);
}

// ---------------------------------------------------------------- icônes
const ICONS = {
  pause: ['.##.##.', '.##.##.', '.##.##.', '.##.##.', '.##.##.', '.##.##.', '.##.##.'],
  play: ['.#.....', '.##....', '.###...', '.####..', '.###...', '.##....', '.#.....'],
  fast: ['#...#....', '##..##...', '###.###..', '########.', '###.###..', '##..##...', '#...#....'],
  menu: ['.......', '#######', '.......', '#######', '.......', '#######', '.......'],
  pan: ['....#....', '...###...', '....#....', '.#..#..#.', '#########', '.#..#..#.', '....#....', '...###...', '....#....'],
  erase: ['#.....#', '##...##', '.##.##.', '..###..', '.##.##.', '##...##', '#.....#'],
  star: ['...#...', '...#...', '#######', '.#####.', '..###..', '.##.##.', '.#...#.'],
  skull: ['.#####.', '#######', '#.##.##', '#..#..#', '#######', '.#.#.#.', '.#####.'],
  sword: ['......#', '.....#.', '....#..', '#..#...', '.##....', '.##....', '#..#...'],
  up: ['...#...', '..###..', '.#####.', '#######', '..###..', '..###..', '..###..'],
  sun: ['#..#..#', '.#...#.', '..###..', '###.###', '..###..', '.#...#.', '#..#..#'],
  moon: ['..###..', '.##....', '##.....', '##.....', '##.....', '.##....', '..###..'],
  home: ['...#...', '..###..', '.#####.', '#######', '.#.#.#.', '.#.#.#.', '.#####.'],
  baby: ['..##...', '.####..', '..##...', '.####..', '#.##.#.', '..##...', '.#..#..'],
  crown: ['#..#..#', '##.#.##', '#######', '#######', '.#####.', '.......', '.#####.'],
  chain: ['.##....', '#..#...', '#..##..', '.##..#.', '...#..#', '....#.#', '.....#.'],
  heart: ['.##.##.', '#######', '#######', '.#####.', '..###..', '...#...', '.......'],
  paw: ['.#...#.', '##.#.##', '.#####.', '..###..', '.#####.', '.#####.', '..###..'],
  scroll: ['.#####.', '#.....#', '.#####.', '.#...#.', '.#####.', '#.....#', '.#####.'],
  coin: ['..###..', '.#####.', '##.#.##', '##.#.##', '##.#.##', '.#####.', '..###..'],
  cart: ['.......', '#######', '#######', '.#####.', '.......', '.#...#.', '#.#.#.#'],
  road: ['#..#..#', '#.....#', '#..#..#', '#.....#', '#..#..#', '#.....#', '#..#..#'],
  tree: ['..###..', '.#####.', '#######', '#######', '.#####.', '...+...', '..+++..'],
  bolt: ['....##.', '...##..', '..##...', '.#####.', '...##..', '..##...', '.##....'],
  cross: ['..###..', '..###..', '#######', '#######', '#######', '..###..', '..###..'],
  fist: ['.#.#.#.', '#######', '#######', '#######', '.######', '.#####.', '..####.'],
  boat: ['...#...', '...##..', '...###.', '...#...', '#######', '.#####.', '..###..'],
  mount: ['...#...', '..###..', '..####.', '.#####.', '.######', '#######', '#######'],
  dig: ['...+...', '...+...', '...+...', '.#####.', '.#####.', '..###..', '...#...'],
  brush: ['.....##', '....###', '...###.', '..+##..', '.++#...', '+++....', '++.....'],
  undo: ['..#....', '.##....', '#######', '.##...#', '..#...#', '......#', '..####.'],
  flat: ['.......', '.......', '#######', '#######', '+++++++', '+++++++', '.......'],
  smooth: ['.......', '.......', '..###..', '.#####.', '#######', '+++++++', '.......'],
  axe: ['.###...', '#####..', '######.', '.####..', '..#.+..', '.....+.', '......+'],
  back: ['..#....', '.##....', '#######', '.##...#', '..#...#', '......#', '...###.'],
  war: ['#.......#', '##.....##', '.##...##.', '..##.##..', '...###...', '..#.#.#..', '.##...##.', '##.....##', '#.......#'],
  people: ['.##...##.', '####.####', '.##...##.', '.........', '###...###', '####.####', '####.####'],
  close: ['#.....#', '##...##', '.##.##.', '..###..', '.##.##.', '##...##', '#.....#'],
  save: ['######.', '#+++#.#', '#+++#.#', '#######', '#.....#', '#.###.#', '#######'],
  pray: ['...#...', '..#.#..', '..#.#..', '.##.##.', '.##.##.', '###.###', '.#...#.'],
  grace: ['#.###.#', '..###..', '..###..', '..###..', '.#####.', '#######', '.#####.'],
  temple: ['...#...', '.#####.', '#######', '.#.#.#.', '.#.#.#.', '.#.#.#.', '#######'],
};
const ICON_COLORS = {
  pause: '#f8efd4', play: '#f8efd4', fast: '#f8efd4', menu: '#f8efd4', pan: '#f8efd4',
  erase: '#ec5a5e', star: '#ffe07a', skull: '#f8efd4', sword: '#dfe5ee', up: '#ffe07a', sun: '#ffd34a', moon: '#cfe0ff', home: '#ffb347', baby: '#ffb0c8', crown: '#ffd34a', chain: '#9aa1ae', heart: '#ec5a7a', paw: '#d0a050', scroll: '#bfe3ff', coin: '#ffd34a', cart: '#c89a62', road: '#c8ae8a', tree: '#73b84d', bolt: '#bfe3ff', cross: '#9dffa8', fist: '#ff6a50', axe: '#dfe5ee', mount: '#9ea3ac', boat: '#cc9e68', dig: '#9aa3b4', brush: '#e0b23a', undo: '#f8efd4', flat: '#73b84d', smooth: '#86c75a', people: '#ffd9a8', close: '#f8efd4', back: '#ffffff', war: '#dfe5ee', save: '#8ab4ff', pray: '#ffe07a', grace: '#fff0a8', temple: '#f0e8dc',
};

function icon(name) {
  const rows = ICONS[name], w = rows[0].length + 2, h = rows.length + 2, b = makeBuffer(w, h);
  const col = hex(ICON_COLORS[name]);
  const wood = hex('#946036'); // '+' : manche, tronc
  rows.forEach((r, y) => [...r].forEach((ch, x) => { if (ch === '#') b.set(x + 1, y + 1, col); else if (ch === '+') b.set(x + 1, y + 1, wood); }));
  return outlineBuffer(b, 0.2);
}

export const ICON_URL = {};
const BANNERS = new Map();

// Bannière de tissu aux couleurs d'une faction (rampe de 4 couleurs hex), mise en cache.
export function bannerURL(hexes) {
  const key = hexes.join();
  if (!BANNERS.has(key)) BANNERS.set(key, toURL(banner(ramp(...hexes))));
  return BANNERS.get(key);
}
export const TEX = {};

// Construit toutes les textures et les expose au CSS.
export function installTheme() {
  const root = document.documentElement.style;
  const set = (name, buf, s) => { TEX[name] = toURL(buf, s); root.setProperty(`--tex-${name}`, `url("${TEX[name]}")`); };
  set('panel', panelFrame());
  set('panel-gold', panelFrame(PAL.SLATE, PAL.GOLD));
  set('inset', insetFrame());
  set('panel-tile', tile(PAL.SLATE, 3, 2));
  set('inset-tile', tile(PAL.SLATE, 5, 1));
  set('night-tile', tile(PAL.NIGHT, 9, 1));
  set('pslot', powerSlot(false));
  set('pslot-on', powerSlot(true));
  set('btn', button(PAL.BTN, false));
  set('btn-down', button(PAL.BTN, true));
  set('btn-green', button(PAL.GREEN, false));
  set('btn-green-down', button(PAL.GREEN, true));
  set('btn-red', button(PAL.RED, false));
  set('btn-red-down', button(PAL.RED, true));
  set('tab', tabFrame(false));
  set('tab-on', tabFrame(true));
  set('ribbon', ribbon());

  for (let k = 0; k < 3; k++) TEX[`map${k}`] = toURL(isoMap(k));
  for (const k of ['continent', 'islands', 'flat', 'ocean', 'europe']) TEX[`kind-${k}`] = toURL(kindMap(k));
  for (const name of Object.keys(ICONS)) ICON_URL[name] = toURL(icon(name), 3);
  root.setProperty('--icon-close', `url("${ICON_URL.close}")`);
}
