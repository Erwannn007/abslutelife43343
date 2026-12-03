// Aperçu d'un monde généré en PNG, sans navigateur : relief, eau, falaises, objets.
// usage : node tools/worldview.mjs <taille> <sortie.png> [graine] [zoom de sortie (défaut 1)]
//         (lancer depuis une copie avec un package.json {"type":"module"})
import { writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { generateWorld } from '../js/world/generator.js';
import { TILES } from '../js/world/tiles.js';
import { OBJECTS } from '../js/world/objects.js';
import { tileBuffer, waterBuffer } from '../js/render/tileArt.js';
import { BUILDERS } from '../js/render/objectArt.js';
import { hash } from '../js/render/raster.js';

const [size = '48', out = 'world.png', seedArg, zoomArg] = process.argv.slice(2);
const n = +size, seed = seedArg ? +seedArg : 12345, Z = +(zoomArg || 1);
const world = generateWorld(n, n, seed);
const W = n * 32 + 64, H = n * 16 + 160, img = new Uint8ClampedArray(W * H * 4);
for (let i = 0; i < W * H; i++) { img[i * 4] = 11; img[i * 4 + 1] = 19; img[i * 4 + 2] = 16; img[i * 4 + 3] = 255; }
const OX = n * 16 + 32, OY = 80;
const blit = (buf, x, y) => {
  for (let j = 0; j < buf.h; j++) for (let i = 0; i < buf.w; i++) {
    const o = (j * buf.w + i) * 4;
    if (!buf.data[o + 3]) continue;
    const X = x + i, Y = y + j;
    if (X < 0 || Y < 0 || X >= W || Y >= H) continue;
    const q = (Y * W + X) * 4;
    img[q] = buf.data[o]; img[q + 1] = buf.data[o + 1]; img[q + 2] = buf.data[o + 2];
  }
};
const tileCache = new Map(), objCache = new Map();
// eau d'abord, puis la terre et les objets diagonale par diagonale
for (let ty = 0; ty < n; ty++) for (let tx = 0; tx < n; tx++) {
  const t = TILES[world.tile(tx, ty)];
  if (t.liquid) blit(waterBuffer(t, 0, (hash(tx, ty, 1) * 8) | 0), OX + (tx - ty) * 16 - 16, OY + (tx + ty) * 8 + 3);
}
for (let d = 0; d <= 2 * (n - 1); d++) {
  for (let tx = Math.max(0, d - n + 1); tx <= Math.min(n - 1, d); tx++) {
    const ty = d - tx, id = world.tile(tx, ty), t = TILES[id];
    const lv = world.level(tx, ty), sx = OX + (tx - ty) * 16, sy = OY + (tx + ty) * 8 - lv * 8;
    if (!t.liquid) {
      const v = (hash(tx, ty, world.seed) * 8) | 0, side = lv * 8 + (tx === n - 1 || ty === n - 1 ? 15 : 0);
      const key = `${id}|${v}|${side}`;
      if (!tileCache.has(key)) tileCache.set(key, tileBuffer(t, v, side));
      blit(tileCache.get(key), sx - 16, sy);
    }
    const o = OBJECTS[world.obj(tx, ty)];
    if (o) {
      const v = (hash(tx, ty, 77) * 3) | 0, key = `${o.art}|${v}`;
      if (!objCache.has(key)) {
        const B = BUILDERS;
        objCache.set(key, o.art === 'oak' ? B.oak(v, 1) : o.art === 'pine' ? B.pine(v, 1) : o.art === 'bush' ? B.bush(v, 1, false)
          : o.art === 'berries' ? B.bush(v, 1, true) : o.art === 'rock' ? B.rock(v, null) : o.art === 'iron' ? B.rock(v, B.IRON)
          : o.art === 'gold' ? B.rock(v, B.GOLD) : B.pebble(v));
      }
      const s = objCache.get(key);
      blit(s.buf, sx - s.ox, sy + 8 - s.oy);
    }
  }
}
// agrandissement éventuel + encodage PNG
const OW = W * Z, OH = H * Z, outImg = Buffer.alloc(OW * OH * 4);
for (let y = 0; y < OH; y++) for (let x = 0; x < OW; x++) {
  const s = (((y / Z) | 0) * W + ((x / Z) | 0)) * 4, q = (y * OW + x) * 4;
  outImg[q] = img[s]; outImg[q + 1] = img[s + 1]; outImg[q + 2] = img[s + 2]; outImg[q + 3] = 255;
}
const crc = (b) => { let c = ~0; for (const x of b) { c ^= x; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1)); } return ~c >>> 0; };
const chunk = (t, d) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]); };
const raw = Buffer.alloc((OW * 4 + 1) * OH);
for (let y = 0; y < OH; y++) outImg.copy(raw, y * (OW * 4 + 1) + 1, y * OW * 4, (y + 1) * OW * 4);
const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(OW, 0); ihdr.writeUInt32BE(OH, 4); ihdr[8] = 8; ihdr[9] = 6;
writeFileSync(out, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]));
const counts = {};
for (let i = 0; i < n * n; i++) { counts[TILES[world.tiles[i]].key] = (counts[TILES[world.tiles[i]].key] || 0) + 1; const o = OBJECTS[world.objs[i]]; if (o) counts[o.key] = (counts[o.key] || 0) + 1; }
console.log('ok', out, OW, 'x', OH, JSON.stringify(counts));
