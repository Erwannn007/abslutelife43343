// Planche des bâtiments (maison, grande salle, chantier) de chaque peuple, en PNG.
// usage : [P=roman,ottoman] [PORTS=1] node tools/buildings.mjs out.png [zoom]   (depuis une copie {"type":"module"})
import { writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { buildingSprite, PEOPLES } from '../js/render/buildingArt.js';

const [out = 'buildings.png', zArg] = process.argv.slice(2);
const Z = +(zArg || 3), CW = 100, CH = 110;
const ONLY = process.env.P ? process.env.P.split(',') : PEOPLES; // P=roman,ottoman : ces peuples seulement (+ marché, rempart)
const arts = process.env.PORTS // PORTS=1 : les ports de chaque peuple, dans les 4 sens
  ? ONLY.flatMap((p) => [0, 1, 2, 3].map((o) => `port_${p}_${o}`))
  : process.env.P
  ? ONLY.flatMap((p) => [`house_${p}`, `house_${p}:1`, `hall_${p}`, `market_${p}`, `wall_${p}_c2`, `gatec_${p}_u`])
  : [...PEOPLES.flatMap((p) => [`house_${p}`, `house_${p}:1`, `hall_${p}`]), 'site'];
const cols = process.env.PORTS ? 4 : 3, rows = Math.ceil(arts.length / cols);
const W = cols * CW, H = rows * CH, img = new Uint8ClampedArray(W * H * 4);
for (let i = 0; i < W * H; i++) img.set([96, 120, 64, 255], i * 4);
arts.forEach((a, k) => {
  const [art, v] = a.split(':');
  const { buf, ox, oy } = buildingSprite(art, +(v || 0));
  const X0 = (k % cols) * CW + CW / 2 - ox, Y0 = Math.floor(k / cols) * CH + CH - 12 - oy;
  for (let j = 0; j < buf.h; j++) for (let i = 0; i < buf.w; i++) {
    const o = (j * buf.w + i) * 4; if (!buf.data[o + 3]) continue;
    const X = X0 + i, Y = Y0 + j; if (X < 0 || Y < 0 || X >= W || Y >= H) continue;
    img.set([buf.data[o], buf.data[o + 1], buf.data[o + 2], 255], (Y * W + X) * 4);
  }
});
const w = W * Z, h = H * Z, raw = Buffer.alloc((w * 4 + 1) * h);
for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const s = ((((y / Z) | 0) * W) + ((x / Z) | 0)) * 4, d = y * (w * 4 + 1) + 1 + x * 4; raw[d] = img[s]; raw[d + 1] = img[s + 1]; raw[d + 2] = img[s + 2]; raw[d + 3] = 255; }
const crc = (b) => { let c, t = []; for (let n = 0; n < 256; n++) { c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } c = 0xffffffff; for (const x of b) c = t[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const chunk = (ty, d) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(ty), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]); };
const ih = Buffer.alloc(13); ih.writeUInt32BE(w, 0); ih.writeUInt32BE(h, 4); ih[8] = 8; ih[9] = 6;
writeFileSync(out, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ih), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]));
console.log(out, w, h);
