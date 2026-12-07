// Icônes de l'app (pixel art 64×64 dans le style du jeu, agrandi) : le monde vu de l'espace,
// continents aux couleurs du terrain (tuiles du jeu) et quatre royaumes.
// usage : node tools/make_icons.mjs   (lancer depuis une copie avec un package.json {"type":"module"})
import { writeFileSync, mkdirSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { hash, hex, makeBuffer, outlineBuffer } from '../js/render/raster.js';
import { TILES } from '../js/world/tiles.js';
import { C } from '../js/render/models/common.js';

const N = 64;
const R = (...h) => h.map(hex);
const T = (k) => TILES.find((t) => t.key === k);
const lerpC = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const bayer = (x, y) => (BAYER[(y & 3) * 4 + (x & 3)] + 0.5) / 16;

function draw() {
  const c = makeBuffer(N, N);
  // ciel de nuit en bandes tramées, avec grain
  const NIGHT = R('#0b0f1e', '#141a30', '#222c4e', '#34416e');
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const t = (y / N) * (NIGHT.length - 1), i = Math.floor(t);
    let col = NIGHT[Math.min(NIGHT.length - 1, i + (t - i > bayer(x, y) ? 1 : 0))];
    const h = hash(x, y, 101);
    if (h < 0.1) col = lerpC(col, [0, 0, 0], 0.1); else if (h > 0.95) col = lerpC(col, [255, 255, 255], 0.08);
    c.set(x, y, col);
  }
  for (let i = 0; i < 40; i++) c.set((hash(i, 1, 12) * N) | 0, (hash(i, 2, 12) * N) | 0, hash(i, 3, 12) < 0.3 ? [255, 240, 190] : [200, 214, 255]);
  // la planète
  const L = makeBuffer(N, N), cx = 32, cy = 32, r = 25;
  const noise = (x, y) => {
    let v = 0, a = 1, f = 1 / 9;
    for (let k = 0; k < 4; k++) {
      const X = x * f, Y = y * f, x0 = Math.floor(X), y0 = Math.floor(Y), fx = X - x0, fy = Y - y0;
      const s = (i, j) => hash(x0 + i, y0 + j, 40 + k), sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
      v += a * ((s(0, 0) * (1 - sx) + s(1, 0) * sx) * (1 - sy) + (s(0, 1) * (1 - sx) + s(1, 1) * sx) * sy);
      a *= 0.5; f *= 2;
    }
    return v / 1.875;
  };
  const KING = [C.LACQ, C.BLUE, R('#5a3a0a', '#9c7218', '#d8ac34', '#fff0a0'), C.PURPLE];
  const kq = (a, b) => (a > 34 ? 1 : 0) + (b > 31 ? 2 : 0); // quatre royaumes
  for (let y = cy - r; y <= cy + r; y++) for (let x = cx - r; x <= cx + r; x++) {
    const dx = (x + 0.5 - cx) / r, dy = (y + 0.5 - cy) / r, d2 = dx * dx + dy * dy;
    if (d2 > 1) continue;
    const nz = Math.sqrt(1 - d2), light = -dx * 0.55 - dy * 0.6 + nz * 0.6; // lumière en haut à gauche
    const u = (dx / (nz + 0.6)) * 16 + 30, v = (dy / (nz + 0.6)) * 16 + 30; // « posé » sur la sphère
    const h = noise(u, v);
    let s = light > 0.75 ? 3 : light > 0.35 ? 2 : light > 0 ? 1 : 0;
    if (light > 0.35 && light < 0.45 && bayer(x, y) < 0.5) s--;
    s = Math.max(0, s);
    let col = T(h < 0.5 ? 'deep' : h < 0.53 ? 'sand' : h < 0.62 ? 'grass' : h < 0.7 ? 'forest' : 'stone').top[s];
    if (h >= 0.53) {
      // territoire : voile de la couleur du royaume, frontière vive
      const kk = kq(u, v), K = KING[kk];
      col = kq(u + 0.7, v) !== kk || kq(u, v + 0.7) !== kk ? K[3] : lerpC(col, K[2], 0.22);
    }
    if (d2 > 0.86) col = lerpC(col, [140, 198, 238], 0.35); // atmosphère
    L.set(x, y, col);
  }
  for (const [x, y, rr] of [[22, 20, 4], [26, 19, 3], [40, 40, 4], [44, 42, 3], [36, 14, 3]]) {
    for (let yy = Math.floor(y - rr); yy <= y + rr; yy++) for (let xx = Math.floor(x - rr); xx <= x + rr; xx++) {
      const ex = (xx + 0.5 - x) / rr, ey = (yy + 0.5 - y) / (rr * 0.5);
      if (ex * ex + ey * ey <= 1) L.set(xx, yy, [240, 246, 255]);
    }
  }
  outlineBuffer(L, 0.35); // contour sel-out
  for (let i = 0; i < N * N; i++) if (L.data[i * 4 + 3]) for (let k = 0; k < 3; k++) c.data[i * 4 + k] = L.data[i * 4 + k];
  return c;
}

// agrandissement au plus proche voisin, PNG opaque (RGB)
function png(c, size, path) {
  const crcT = []; for (let n = 0; n < 256; n++) { let k = n; for (let j = 0; j < 8; j++) k = k & 1 ? 0xedb88320 ^ (k >>> 1) : k >>> 1; crcT[n] = k >>> 0; }
  const crc = (b) => { let k = ~0; for (const x of b) k = crcT[(k ^ x) & 255] ^ (k >>> 8); return ~k >>> 0; };
  const chunk = (t, d) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]); const cc = Buffer.alloc(4); cc.writeUInt32BE(crc(td)); return Buffer.concat([l, td, cc]); };
  const raw = Buffer.alloc((size * 3 + 1) * size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const s = (Math.floor((y * N) / size) * N + Math.floor((x * N) / size)) * 4, q = y * (size * 3 + 1) + 1 + x * 3;
    raw[q] = c.data[s]; raw[q + 1] = c.data[s + 1]; raw[q + 2] = c.data[s + 2];
  }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4); ihdr[8] = 8; ihdr[9] = 2;
  writeFileSync(path, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]));
}

const out = process.env.OUT || join(dirname(fileURLToPath(import.meta.url)), '..', 'icons');
mkdirSync(out, { recursive: true });
const c = draw();
for (const s of [180, 192, 512]) png(c, s, join(out, `icon-${s}.png`));
console.log('ok', out);
