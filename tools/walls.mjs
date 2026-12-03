// Planche des remparts : un petit fort de chaque peuple (pans, tours d'angle, portes
// ouvertes au sud et à l'est, fermées au nord et à l'ouest), en PNG.
// usage : node tools/walls.mjs out.png [zoom] [rayon]   (depuis une copie {"type":"module"})
import { writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { buildingSprite, PEOPLES } from '../js/render/buildingArt.js';

const [out = 'walls.png', zArg, rArg] = process.argv.slice(2);
const Z = +(zArg || 2), R = +(rArg || 3);
const CW = (2 * R + 3) * 32, CH = (2 * R + 3) * 16 + 50;
const cols = 3, rows = Math.ceil(PEOPLES.length / cols);
const W = cols * CW, H = rows * CH, img = new Uint8ClampedArray(W * H * 4);
for (let i = 0; i < W * H; i++) img.set([96, 120, 64, 255], i * 4);
const cache = {};
const spr = (a) => cache[a] || (cache[a] = buildingSprite(a, 0));
PEOPLES.forEach((p, k) => {
  const cx = (k % cols) * CW + CW / 2, cy = Math.floor(k / cols) * CH + 40 + (R + 1) * 16;
  const tiles = [];
  for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
    if (Math.max(Math.abs(dx), Math.abs(dy)) !== R) continue;
    let art;
    if (Math.abs(dx) === R && Math.abs(dy) === R) art = `wall_${p}_c${(dx > 0 ? 1 : 0) + (dy > 0 ? 2 : 0)}`;
    else if (Math.abs(dy) === R) art = dx === 0 ? `${dy > 0 ? 'gate' : 'gatec'}_${p}_u` : `wall_${p}_u`;
    else art = dy === 0 ? `${dx > 0 ? 'gate' : 'gatec'}_${p}_v` : `wall_${p}_v`;
    tiles.push({ dx, dy, art });
  }
  tiles.sort((a, b) => a.dx + a.dy - (b.dx + b.dy));
  for (const t of tiles) {
    const { buf, ox, oy } = spr(t.art);
    const X0 = cx + (t.dx - t.dy) * 16 - ox, Y0 = cy + (t.dx + t.dy + 1) * 8 - oy;
    for (let j = 0; j < buf.h; j++) for (let i = 0; i < buf.w; i++) {
      const o = (j * buf.w + i) * 4; if (!buf.data[o + 3]) continue;
      const X = X0 + i, Y = Y0 + j; if (X < 0 || Y < 0 || X >= W || Y >= H) continue;
      img.set([buf.data[o], buf.data[o + 1], buf.data[o + 2], 255], (Y * W + X) * 4);
    }
  }
});
const w = W * Z, h = H * Z, raw = Buffer.alloc((w * 4 + 1) * h);
for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const s = ((((y / Z) | 0) * W) + ((x / Z) | 0)) * 4, d = y * (w * 4 + 1) + 1 + x * 4; raw[d] = img[s]; raw[d + 1] = img[s + 1]; raw[d + 2] = img[s + 2]; raw[d + 3] = 255; }
const crc = (b) => { let c, t = []; for (let n = 0; n < 256; n++) { c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } c = 0xffffffff; for (const x of b) c = t[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const chunk = (ty, d) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(ty), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]); };
const ih = Buffer.alloc(13); ih.writeUInt32BE(w, 0); ih.writeUInt32BE(h, 4); ih[8] = 8; ih[9] = 6;
writeFileSync(out, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ih), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]));
console.log(out, w, h);
