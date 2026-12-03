// Moteur de volumes (repris de BRAINLESS, buildings.js) : les capsules et sphères ne savent pas
// faire des murs droits ; ici, chaque pixel lance un rayon isométrique dans de petits volumes
// (boîtes, toits à deux pans, cônes, cylindres, ellipsoïdes, capsules). Même charte : 4 tons par
// matière, lumière en haut à gauche, grain par hash, lignes internes, contour sel-out.
//
// Repère : u = x du monde (bas-droite à l'écran), v = y du monde (bas-gauche), z = haut.
// 16 unités = 1 tuile. Écran : sx = u - v, sy = (u + v) / 2 - z.
import { hash, makeBuffer, outlineBuffer } from './raster.js';

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => v / 16 - 0.5);
export const nrm = (x, y, z) => { const l = Math.hypot(x, y, z) || 1; return [x / l, y / l, z / l]; };
const L = nrm(-0.25, 0.55, 0.8); // lumière : vers -u, +v et le haut

export const box = (u0, u1, v0, v1, z0, z1, ramp, mat) => ({ box: true, b: [u0, u1, v0, v1, z0, z1], ramp, mat });

export function cylinder(cu, cv, r, z0, z1, ramp, mat, { bulge = 0 } = {}) {
  const rAt = (z) => r + bulge * Math.sin((Math.PI * (z - z0)) / (z1 - z0));
  const R = r + Math.max(0, bulge);
  return {
    b: [cu - R, cu + R, cv - R, cv + R, z0, z1], ramp, mat,
    inside(u, v, z) { return z >= z0 && z <= z1 && Math.hypot(u - cu, v - cv) <= rAt(z); },
    normal(u, v, z) {
      if (z1 - z < 0.3) return [0, 0, 1];
      const du = u - cu, dv = v - cv, d = Math.hypot(du, dv) || 1;
      return [du / d, dv / d, 0];
    },
  };
}

// Cône (toit de hutte) : rayon r à la base z0, pointe en z1.
export function cone(cu, cv, r, z0, z1, ramp, mat, thick = 2.4) {
  return {
    b: [cu - r, cu + r, cv - r, cv + r, z0 - thick, z1], ramp, mat,
    inside(u, v, z) {
      const d = Math.hypot(u - cu, v - cv);
      if (d > r) return false;
      const top = z0 + (z1 - z0) * (1 - d / r);
      return z <= top && z >= top - thick;
    },
    normal(u, v) {
      const du = u - cu, dv = v - cv, d = Math.hypot(du, dv) || 1, k = (z1 - z0) / r;
      if (r - d < 0.3) return nrm(du / d, dv / d, 0.2);
      return nrm((du / d) * k, (dv / d) * k, 1);
    },
  };
}

export function ellipsoid(cu, cv, cz, a, b, c, ramp, mat, zmin = 0) {
  return {
    b: [cu - a, cu + a, cv - b, cv + b, Math.max(zmin, cz - c), cz + c], ramp, mat,
    inside(u, v, z) {
      if (z < zmin) return false;
      const x = (u - cu) / a, y = (v - cv) / b, w = (z - cz) / c;
      return x * x + y * y + w * w <= 1;
    },
    normal(u, v, z) { return nrm((u - cu) / (a * a), (v - cv) / (b * b), (z - cz) / (c * c)); },
  };
}

export function capsule(A, B, r, ramp, mat) {
  const d = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], l2 = d[0] * d[0] + d[1] * d[1] + d[2] * d[2] || 1;
  const near = (u, v, z) => {
    let t = ((u - A[0]) * d[0] + (v - A[1]) * d[1] + (z - A[2]) * d[2]) / l2;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    return [A[0] + d[0] * t, A[1] + d[1] * t, A[2] + d[2] * t];
  };
  return {
    b: [Math.min(A[0], B[0]) - r, Math.max(A[0], B[0]) + r, Math.min(A[1], B[1]) - r, Math.max(A[1], B[1]) + r, Math.min(A[2], B[2]) - r, Math.max(A[2], B[2]) + r],
    ramp, mat,
    inside(u, v, z) { const p = near(u, v, z); return (u - p[0]) ** 2 + (v - p[1]) ** 2 + (z - p[2]) ** 2 <= r * r; },
    normal(u, v, z) { const p = near(u, v, z); return nrm(u - p[0], v - p[1], z - p[2]); },
  };
}

// Toit à deux pans (coque d'épaisseur `thick`), faîtage le long de `axis` ('u' ou 'v').
export function gable({ axis, a0, a1, c = 0, hw, zb, rh, thick = 2.2, ramp, kind = 'thatch' }) {
  const k = rh / hw;
  const split = (u, v) => (axis === 'u' ? [u, v - c] : [v, u - c]);
  return {
    b: axis === 'u' ? [a0, a1, c - hw, c + hw, zb - thick, zb + rh] : [c - hw, c + hw, a0, a1, zb - thick, zb + rh],
    ramp,
    inside(u, v, z) {
      const [a, w] = split(u, v);
      if (a < a0 || a > a1) return false;
      const d = Math.abs(w);
      if (d > hw) return false;
      const top = zb + rh * (1 - d / hw);
      return z <= top && z >= top - thick;
    },
    normal(u, v) {
      const [a, w] = split(u, v), sg = w < 0 ? -1 : 1;
      if (a1 - a < 0.35) return axis === 'u' ? [1, 0, 0] : [0, 1, 0];
      if (hw - Math.abs(w) < 0.3) return axis === 'u' ? [0, sg, 0.2] : [sg, 0, 0.2];
      return nrm(axis === 'u' ? 0 : sg * k, axis === 'u' ? sg * k : 0, 1);
    },
    mat: roofMat(kind, { axis, hw, c }),
  };
}

// Pignon : le triangle de mur sous le toit.
export function gableWall({ axis, a0, a1, c = 0, hw, zb, rh, thick = 2.2, wall, w, ramp, mat }) {
  return {
    b: axis === 'u' ? [a0, a1, c - w, c + w, wall - 0.5, zb + rh] : [c - w, c + w, a0, a1, wall - 0.5, zb + rh],
    ramp, mat,
    inside(u, v, z) {
      const a = axis === 'u' ? u : v, d = Math.abs((axis === 'u' ? v : u) - c);
      if (a < a0 || a > a1 || d > w || z < wall - 0.5) return false;
      return z <= zb + rh * (1 - d / hw) - thick * 0.7;
    },
  };
}

// Toit en pyramide (tour, pagode).
export function pyramid(hw, zb, rh, thick, ramp, cu = 0, cv = 0) {
  const k = rh / hw;
  return {
    b: [cu - hw, cu + hw, cv - hw, cv + hw, zb - thick, zb + rh], ramp,
    inside(u, v, z) {
      const d = Math.max(Math.abs(u - cu), Math.abs(v - cv));
      if (d > hw) return false;
      const top = zb + rh * (1 - d / hw);
      return z <= top && z >= top - thick;
    },
    normal(u, v) {
      const du = u - cu, dv = v - cv;
      if (Math.abs(du) >= Math.abs(dv)) return hw - Math.abs(du) < 0.3 ? [Math.sign(du), 0, 0.2] : nrm(Math.sign(du) * k, 0, 1);
      return hw - Math.abs(dv) < 0.3 ? [0, Math.sign(dv), 0.2] : nrm(0, Math.sign(dv) * k, 1);
    },
    mat(q) {
      const d = Math.max(Math.abs(q.u - cu), Math.abs(q.v - cv));
      const row = Math.floor((hw - d) / 1.8), fr = (hw - d) / 1.8 - row;
      if (fr < 0.35) return Math.max(0, q.shade - 1);
      const r = hash(Math.floor((q.u + q.v) / 2.4), row, 31);
      return r < 0.15 ? Math.max(0, q.shade - 1) : r > 0.9 ? Math.min(3, q.shade + 1) : q.shade;
    },
  };
}

// Texture des pans de toit selon la matière : chaume, tuiles, ardoise, bardeaux, peaux.
export function roofMat(kind, R) {
  return (q) => {
    const [a, w] = R.axis === 'u' ? [q.u, q.v - R.c] : [q.v, q.u - R.c];
    if (q.n[2] < 0.3) return Math.max(0, q.shade - 1);
    const d = Math.abs(w), down = R.hw - d;
    let s = q.shade;
    if (d < 1.1) return Math.max(0, s - 1); // faîtage
    if (kind === 'thatch') {
      const row = Math.floor(down / 2.6), fr = down / 2.6 - row;
      if (fr < 0.3) return Math.max(0, s - 1);
      const r = hash(Math.floor(a * 1.4), row, 7);
      if (r < 0.2) s--; else if (r > 0.9) s++;
    } else if (kind === 'tile') {
      const row = Math.floor(down / 2), fr = down / 2 - row;
      if (fr < 0.4) return Math.max(0, s - 1);
      if ((((a + (row & 1) * 1.5) % 3) + 3) % 3 < 0.55) s--;
    } else if (kind === 'hide') {
      // peaux tendues, coutures
      if ((((a * 0.5) % 3) + 3) % 3 < 0.3) return Math.max(0, s - 1);
      if (hash(q.x, q.y, 9) < 0.12) s--;
    } else {
      const sz = kind === 'slate' ? 1.8 : 2.2, row = Math.floor(down / sz), fr = down / sz - row;
      if (fr < 0.35) return Math.max(0, s - 1);
      if ((((a + (row & 1) * sz * 0.55) % (sz * 1.1)) + sz * 1.1) % (sz * 1.1) < 0.45) s--;
      const r = hash(Math.floor(a / (sz * 1.1)), row, 13);
      if (r < 0.15) s--; else if (r > 0.9) s++;
    }
    return Math.max(0, Math.min(3, s));
  };
}

const faceOf = (n) => (n[2] > 0.6 ? 't' : Math.abs(n[1]) >= Math.abs(n[0]) ? 'l' : 'r');

function classify(P, u, v, z) {
  for (const e of [0.2, 0.45, 0.9, 1.6]) {
    if (!P.inside(u, v, z + e)) return [0, 0, 1];
    if (!P.inside(u, v + e, z)) return [0, 1, 0];
    if (!P.inside(u + e, v, z)) return [1, 0, 0];
  }
  return [0, 0, 1];
}

// Rend une liste de volumes en buffer pixel, recadré et détouré : { buf, ox, oy }.
export function renderSolids(prims, W = 96, H = 120, OX = 48, OY = 92) {
  const n = W * H;
  const data = new Uint8ClampedArray(n * 4);
  const depth = new Float32Array(n).fill(-1e9);
  const pid = new Int16Array(n).fill(-1);
  const q = { u: 0, v: 0, z: 0, n: null, face: 't', shade: 0, x: 0, y: 0 };
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const sx = x + 0.5 - OX, sy = y + 0.5 - OY;
      let best = -1e9, bp = -1, bu = 0, bv = 0, bz = 0, bn = null;
      for (let i = 0; i < prims.length; i++) {
        const P = prims[i], b = P.b;
        const hi = Math.min(2 * b[1] - sx, 2 * b[3] + sx, 2 * (b[5] + sy));
        const lo = Math.max(2 * b[0] - sx, 2 * b[2] + sx, 2 * (b[4] + sy));
        if (hi < lo || hi <= best) continue;
        if (P.box) {
          best = hi; bp = i;
          bn = hi === 2 * (b[5] + sy) ? [0, 0, 1] : hi === 2 * b[3] + sx ? [0, 1, 0] : [1, 0, 0];
          bu = (hi + sx) / 2; bv = (hi - sx) / 2; bz = hi / 2 - sy;
          continue;
        }
        for (let s = hi; s >= lo && s > best; s -= 0.25) {
          const u = (s + sx) / 2, v = (s - sx) / 2, z = s / 2 - sy;
          if (P.inside(u, v, z)) {
            best = s; bp = i; bu = u; bv = v; bz = z;
            bn = P.normal ? P.normal(u, v, z) : classify(P, u, v, z);
            break;
          }
        }
      }
      if (bp < 0) continue;
      const P = prims[bp], idx = y * W + x;
      const lit = bn[0] * L[0] + bn[1] * L[1] + bn[2] * L[2] + BAYER[(y & 3) * 4 + (x & 3)] * 0.16;
      q.u = bu; q.v = bv; q.z = bz; q.n = bn; q.face = faceOf(bn); q.x = x; q.y = y;
      q.shade = lit < -0.45 ? 0 : lit < 0.25 ? 1 : lit < 0.7 ? 2 : 3;
      let res = P.mat ? P.mat(q) : q.shade;
      if (typeof res === 'number' && !P.smooth) {
        const r = hash(x, y, bp * 7 + 1);
        if (r < 0.08) res = Math.max(0, res - 1); else if (r > 0.965) res = Math.min(3, res + 1);
      }
      const col = typeof res === 'number' ? P.ramp[Math.max(0, Math.min(3, res))] : res;
      const o = idx * 4;
      data[o] = col[0]; data[o + 1] = col[1]; data[o + 2] = col[2]; data[o + 3] = 255;
      depth[idx] = best; pid[idx] = bp;
    }
  }
  // lignes internes : un voisin passe nettement devant
  const src = new Uint8ClampedArray(data);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x;
    if (pid[i] < 0) continue;
    const chk = (j) => pid[j] >= 0 && (pid[j] !== pid[i] ? depth[j] > depth[i] + 3 : depth[j] > depth[i] + 8);
    if ((y > 0 && chk(i - W)) || (x > 0 && chk(i - 1)) || (x < W - 1 && chk(i + 1))) {
      const o = i * 4;
      data[o] = src[o] * 0.55; data[o + 1] = src[o + 1] * 0.55; data[o + 2] = src[o + 2] * 0.55;
    }
  }
  // recadrage (+1 px pour le contour) et contour sel-out
  let x0 = W, y0 = H, x1 = -1, y1 = -1;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (!data[(y * W + x) * 4 + 3]) continue;
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
  }
  x0 = Math.max(0, x0 - 1); y0 = Math.max(0, y0 - 1); x1 = Math.min(W - 1, x1 + 1); y1 = Math.min(H - 1, y1 + 1);
  const w = x1 - x0 + 1, h = y1 - y0 + 1, img = makeBuffer(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const s = ((y + y0) * W + x + x0) * 4, d = (y * w + x) * 4;
    for (let k = 0; k < 4; k++) img.data[d + k] = data[s + k];
  }
  outlineBuffer(img, 0.3);
  return { buf: img, ox: OX - x0, oy: OY - y0 };
}
