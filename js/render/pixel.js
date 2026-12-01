// Outils de dessin pixel par pixel (pour générer tout le pixel art par code).

const COLOR_CACHE = new Map();

export function rgba(c) {
  if (c == null) return null;
  if (typeof c !== 'string') return c;
  let v = COLOR_CACHE.get(c);
  if (!v) {
    let h = c.slice(1);
    if (h.length === 3) h = [...h].map((x) => x + x).join('');
    const n = parseInt(h.slice(0, 6), 16);
    const a = h.length === 8 ? parseInt(h.slice(6, 8), 16) : 255;
    v = [(n >> 16) & 255, (n >> 8) & 255, n & 255, a];
    COLOR_CACHE.set(c, v);
  }
  return v;
}

export class PixelArt {
  constructor(w, h) {
    this.w = w;
    this.h = h;
    this.data = new Uint8ClampedArray(w * h * 4);
    this.ox = 0; // décalage appliqué à set() (coordonnées "logiques")
    this.oy = 0;
  }

  alphaRaw(x, y) {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return 0;
    return this.data[(y * this.w + x) * 4 + 3];
  }

  setRaw(x, y, c) {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    const v = rgba(c);
    if (!v) return;
    const d = this.data, i = (y * this.w + x) * 4;
    if (v[3] >= 255 || d[i + 3] === 0) {
      d[i] = v[0]; d[i + 1] = v[1]; d[i + 2] = v[2]; d[i + 3] = v[3];
      return;
    }
    const a = v[3] / 255, ea = d[i + 3] / 255, oa = a + ea * (1 - a);
    d[i] = (v[0] * a + d[i] * ea * (1 - a)) / oa;
    d[i + 1] = (v[1] * a + d[i + 1] * ea * (1 - a)) / oa;
    d[i + 2] = (v[2] * a + d[i + 2] * ea * (1 - a)) / oa;
    d[i + 3] = oa * 255;
  }

  set(x, y, c) { this.setRaw(Math.round(x) + this.ox, Math.round(y) + this.oy, c); }

  setIfEmpty(x, y, c) {
    const rx = Math.round(x) + this.ox, ry = Math.round(y) + this.oy;
    if (this.alphaRaw(rx, ry) === 0) this.setRaw(rx, ry, c);
  }

  rect(x, y, w, h, c) {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, c);
  }

  hline(x0, x1, y, c) {
    const a = Math.min(x0, x1), b = Math.max(x0, x1);
    for (let x = a; x <= b; x++) this.set(x, y, c);
  }

  vline(x, y0, y1, c) {
    const a = Math.min(y0, y1), b = Math.max(y0, y1);
    for (let y = a; y <= b; y++) this.set(x, y, c);
  }

  line(x0, y0, x1, y1, c) {
    x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
    const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0);
    const sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
    let err = dx + dy;
    for (;;) {
      this.set(x0, y0, c);
      if (x0 === x1 && y0 === y1) break;
      const e2 = 2 * err;
      if (e2 >= dy) { err += dy; x0 += sx; }
      if (e2 <= dx) { err += dx; y0 += sy; }
    }
  }

  // Contour sombre autour de tous les pixels opaques (look pixel art lisible).
  outline(c) {
    const w = this.w, h = this.h, src = new Uint8Array(w * h);
    for (let i = 0; i < w * h; i++) src[i] = this.data[i * 4 + 3] > 0 ? 1 : 0;
    const v = rgba(c);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (src[y * w + x]) continue;
        if ((x > 0 && src[y * w + x - 1]) || (x < w - 1 && src[y * w + x + 1]) ||
            (y > 0 && src[(y - 1) * w + x]) || (y < h - 1 && src[(y + 1) * w + x])) {
          this.setRaw(x, y, v);
        }
      }
    }
  }

  // Rotation (plus proche voisin) autour d'un point en coordonnées brutes.
  rotated(deg, cx, cy, shiftX = 0, shiftY = 0) {
    const out = new PixelArt(this.w, this.h);
    out.ox = this.ox; out.oy = this.oy;
    const r = (-deg * Math.PI) / 180, c = Math.cos(r), s = Math.sin(r);
    const d = this.data, o = out.data;
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) {
        const dx = x - shiftX - cx, dy = y - shiftY - cy;
        const sx = Math.round(c * dx - s * dy + cx), sy = Math.round(s * dx + c * dy + cy);
        if (sx < 0 || sy < 0 || sx >= this.w || sy >= this.h) continue;
        const si = (sy * this.w + sx) * 4, di = (y * this.w + x) * 4;
        o[di] = d[si]; o[di + 1] = d[si + 1]; o[di + 2] = d[si + 2]; o[di + 3] = d[si + 3];
      }
    }
    return out;
  }

  toCanvas(flipX = false) {
    const c = document.createElement('canvas');
    c.width = this.w; c.height = this.h;
    const ctx = c.getContext('2d');
    ctx.putImageData(new ImageData(new Uint8ClampedArray(this.data), this.w, this.h), 0, 0);
    if (!flipX) return c;
    const f = document.createElement('canvas');
    f.width = this.w; f.height = this.h;
    const fx = f.getContext('2d');
    fx.translate(this.w, 0);
    fx.scale(-1, 1);
    fx.drawImage(c, 0, 0);
    return f;
  }
}

// Version unie d'un sprite (flash blanc quand on est touché, etc.).
export function silhouette(canvas, color) {
  const c = document.createElement('canvas');
  c.width = canvas.width; c.height = canvas.height;
  const ctx = c.getContext('2d');
  ctx.drawImage(canvas, 0, 0);
  ctx.globalCompositeOperation = 'source-in';
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, c.width, c.height);
  return c;
}

// Dessin depuis un motif texte : chaque caractère = une couleur de la palette.
export function fromAscii(rows, palette) {
  const art = new PixelArt(Math.max(...rows.map((r) => r.length)), rows.length);
  rows.forEach((row, y) => [...row].forEach((ch, x) => { if (palette[ch]) art.set(x, y, palette[ch]); }));
  return art;
}

// Découpe un canvas à la boîte englobante de ses pixels opaques (+ marge), en carré.
export function cropToContent(canvas, pad = 1) {
  const ctx = canvas.getContext('2d');
  const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
  let x0 = canvas.width, y0 = canvas.height, x1 = -1, y1 = -1;
  for (let y = 0; y < canvas.height; y++) {
    for (let x = 0; x < canvas.width; x++) {
      if (data[(y * canvas.width + x) * 4 + 3]) {
        if (x < x0) x0 = x; if (x > x1) x1 = x;
        if (y < y0) y0 = y; if (y > y1) y1 = y;
      }
    }
  }
  if (x1 < 0) return canvas;
  const w = x1 - x0 + 1, h = y1 - y0 + 1, s = Math.max(w, h) + pad * 2;
  const out = document.createElement('canvas');
  out.width = s; out.height = s;
  out.getContext('2d').drawImage(canvas, x0, y0, w, h, Math.floor((s - w) / 2), Math.floor((s - h) / 2), w, h);
  return out;
}
