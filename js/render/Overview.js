import { TILES } from '../world/tiles.js';
import { OBJECTS } from '../world/objects.js';
import { hash, hex } from './raster.js';

// Vue de carte (très dézoomé, jusqu'à voir tout le monde, l'Europe entière) : le monde est
// dessiné une fois dans une petite image « à plat » (une case = SUB × SUB pixels, rangées = ty,
// colonnes = tx), puis posée en iso par une transformation affine du canevas sans lissage : chaque
// case devient un losange 2:1 exact, sans trou ni chevauchement, quel que soit le zoom (avant :
// petits losanges dessinés à la main, de 4 ou 8 px, en hexagones crénelés qui scintillaient).
// Relief par ombrage (bord éclairé en haut à gauche, ombre en bas à droite là où le sol descend),
// forêts sombres, territoires voilés à liseré vif d'un demi-pixel de case. Refaite quand le terrain
// ou les frontières changent (au plus toutes les 1,5 s) et de temps en temps (arbres, villages).
// Mémoire : (w × SUB) × (h × SUB) pixels, rendue (width = height = 0) quand le monde change.

const SUB = 2;

export class Overview {
  constructor() {
    this.canvas = null;
    this.world = null;
    this.key = -1;
    this.built = 0;
    this.focus = null; // { key, hl, foe } : masques (une case = un pixel) du royaume survolé et de ses ennemis
  }

  stamp(world) {
    let v = world.ownerVersion * 7919;
    for (let i = 0; i < world.ver.length; i++) v = (v + world.ver[i] * (i + 1)) | 0;
    return v;
  }

  update(game, now) {
    const w = game.world;
    if (w !== this.world) {
      if (this.canvas) this.canvas.width = this.canvas.height = 0;
      this.canvas = null;
      this.world = w;
      this.key = -1;
    }
    const key = this.stamp(w);
    if (this.canvas && ((key === this.key && now - this.built < 8000) || now - this.built < 1500)) return;
    this.key = key;
    this.built = now;
    this.build(game);
  }

  build(game) {
    const w = game.world, W = w.w * SUB, H = w.h * SUB;
    if (!this.canvas) {
      this.canvas = document.createElement('canvas');
      this.canvas.width = W;
      this.canvas.height = H;
      this.ctx = this.canvas.getContext('2d');
    }
    const img = this.ctx.createImageData(W, H), d = img.data;
    const kcol = new Map(), K = game.kingdoms;
    // royaume de chaque case, pour le voile et la frontière (façon WorldBox : liseré vif)
    const kid = new Array(w.w * w.h).fill(null);
    if (K) for (let i = 0; i < w.w * w.h; i++) if (w.owner[i]) { const k = K.kingdomAt(i % w.w, (i / w.w) | 0); if (k && !k.fallen && k.color) kid[i] = k; }
    this.kid = kid;
    if (this.focus) this.focus.key = '';
    const kAt = (x, y) => (x < 0 || y < 0 || x >= w.w || y >= w.h ? null : kid[y * w.w + x]);
    const lvAt = (x, y, l) => (x < 0 || y < 0 || x >= w.w || y >= w.h ? l : w.levels[y * w.w + x]);
    const wet = (x, y) => x >= 0 && y >= 0 && x < w.w && y < w.h && TILES[w.tiles[y * w.w + x]].liquid;
    for (let ty = 0; ty < w.h; ty++) for (let tx = 0; tx < w.w; tx++) {
      const i = ty * w.w + tx, t = TILES[w.tiles[i]], o = OBJECTS[w.objs[i]], lv = w.levels[i];
      const tree = o && (o.art === 'oak' || o.art === 'pine'), k = kid[i];
      let kc = null;
      if (k) { kc = kcol.get(k.color); if (!kc) kcol.set(k.color, (kc = hex(k.color))); }
      // voisins : la lumière vient d'en haut à gauche (tx - 1 et ty - 1 à l'écran)
      const upX = lvAt(tx - 1, ty, lv) < lv, upY = lvAt(tx, ty - 1, lv) < lv;
      const dnX = lvAt(tx + 1, ty, lv) < lv, dnY = lvAt(tx, ty + 1, lv) < lv;
      const eX0 = kc && kAt(tx - 1, ty) !== k, eX1 = kc && kAt(tx + 1, ty) !== k;
      const eY0 = kc && kAt(tx, ty - 1) !== k, eY1 = kc && kAt(tx, ty + 1) !== k;
      const shore = !t.liquid && (wet(tx - 1, ty) || wet(tx + 1, ty) || wet(tx, ty - 1) || wet(tx, ty + 1));
      for (let sy = 0; sy < SUB; sy++) for (let sx = 0; sx < SUB; sx++) {
        const px = tx * SUB + sx, py = ty * SUB + sy;
        const g = hash(tx, ty, 17), g2 = hash(px, py, 5); // ton par case, petit grain par pixel
        let c = t.top[g < 0.14 || g2 < 0.06 ? 1 : g > 0.93 || g2 > 0.97 ? 3 : 2];
        if (tree) c = t.top[g2 < 0.6 ? 0 : 1];
        else if (t.liquid && !shore && g2 > 0.985) c = t.top[3];
        let r = c[0], gg = c[1], b = c[2];
        // relief : un peu plus clair en hauteur, bord haut éclairé, bord bas dans l'ombre
        let L = 1 + lv * 0.045;
        if ((sx === 0 && upX) || (sy === 0 && upY)) L += 0.16;
        if ((sx === SUB - 1 && dnX) || (sy === SUB - 1 && dnY)) L -= 0.3;
        r *= L; gg *= L; b *= L;
        if (kc) {
          const edge = (sx === 0 && eX0) || (sx === SUB - 1 && eX1) || (sy === 0 && eY0) || (sy === SUB - 1 && eY1);
          if (edge) { r = kc[0] * 0.9 + 25; gg = kc[1] * 0.9 + 25; b = kc[2] * 0.9 + 25; }           // frontière vive
          else if (o && o.building) { r = kc[0] * 0.5; gg = kc[1] * 0.5; b = kc[2] * 0.5; }          // maisons : le royaume en sombre
          else { const a2 = 0.36; r += (kc[0] - r) * a2; gg += (kc[1] - gg) * a2; b += (kc[2] - b) * a2; }
        } else if (o && o.building) { r = 150; gg = 104; b = 64; }
        const p = (py * W + px) * 4;
        d[p] = r; d[p + 1] = gg; d[p + 2] = b; d[p + 3] = 255;
      }
    }
    this.ctx.putImageData(img, 0, 0);
  }

  // pose une image « à plat » (n pixels par case) en iso dans le canevas de l'écran
  place(ctx, cv, n, left, top, z) {
    const a = (16 * z) / n, c = (8 * z) / n;
    ctx.setTransform(a, c, -a, c, -left * z, -top * z);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(cv, 0, 0);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }

  // Dessine la carte dans le canevas de l'écran (left, top : coin haut gauche en pixels de jeu).
  draw(ctx, game, left, top, z) {
    this.place(ctx, this.canvas, SUB, left, top, z);
    // les êtres = un point posé sur le sol de la carte (une case à l'écran, 2 pixels au moins),
    // comme dans WorldBox : couleur du royaume pour les gens, brun clair pour les bêtes, bois pour les navires
    const W = ctx.canvas.width, H = ctx.canvas.height, R = Math.max(2, Math.min(6, Math.round(z * 10)));
    const dot = (x, y, col, r = R) => {
      const sx = ((x - y) * 16 - left) * z, sy = ((x + y) * 8 - top) * z;
      if (sx < -r || sy < -r || sx > W + r || sy > H + r) return;
      const px = Math.round(sx - r / 2), py = Math.round(sy - r / 2);
      ctx.fillStyle = '#1c140e'; ctx.fillRect(px - 1, py - 1, r + 2, r + 2);
      ctx.fillStyle = col; ctx.fillRect(px, py, r, r);
    };
    for (const a of game.animals) if (a.alive) dot(a.x, a.y, '#d8b07a', Math.max(2, R - 1));
    for (const bt of game.boats || []) if (bt.alive !== false) dot(bt.x, bt.y, '#cc9e68', R + 2);
    for (const u of game.units) {
      if (!u.alive || u.aboard) continue;
      const kg = u.band ? u.band.hire || u.band : u.home && u.home.kingdom;
      dot(u.x, u.y, kg && kg.color ? kg.color : '#f4ecd8');
    }
  }

  // Aperçu du pinceau sur la carte (à plat) : cases voilées, contour doré sur les arêtes du bord.
  // Dessiné en coordonnées de cases (une case = un carré 1 × 1) par la même transformation iso.
  drawCursor(ctx, game, left, top, z, t) {
    const w = this.world, r = game.tool.radius(game), R = r + 0.45;
    const x0 = Math.floor(game.cursor.x), y0 = Math.floor(game.cursor.y);
    const inside = (dx, dy) => dx * dx + dy * dy <= R * R && w.contains(x0 + dx, y0 + dy);
    const a = 16 * z, c = 8 * z, e = Math.min(0.45, 2.5 / c); // trait : ~2,5 pixels d'écran
    ctx.setTransform(a, c, -a, c, -left * z, -top * z);
    ctx.globalAlpha = 0.2 + 0.08 * Math.sin(t * 6);
    ctx.fillStyle = '#fff6d8';
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (inside(dx, dy)) ctx.fillRect(x0 + dx, y0 + dy, 1, 1);
    ctx.globalAlpha = 1;
    for (const [col, k] of [['#3a2408', 1.8], ['#ffe07a', 1]]) {
      ctx.fillStyle = col;
      const f = e * k;
      for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
        if (!inside(dx, dy)) continue;
        const x = x0 + dx, y = y0 + dy;
        if (!inside(dx, dy - 1)) ctx.fillRect(x, y, 1, f);
        if (!inside(dx, dy + 1)) ctx.fillRect(x, y + 1 - f, 1, f);
        if (!inside(dx - 1, dy)) ctx.fillRect(x, y, f, 1);
        if (!inside(dx + 1, dy)) ctx.fillRect(x + 1 - f, y, f, 1);
      }
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }

  // Royaume choisi (k) éclairci, ses ennemis (foes) en rouge qui clignote lentement.
  // Masques à la taille de l'image de carte, refaits quand le choix ou la carte change.
  drawFocus(ctx, k, foes, left, top, z, now) {
    if (!this.canvas || !this.kid) return;
    const key = `${k.id}|${foes.map((o) => o.id).join('.')}`;
    let F = this.focus;
    if (!F) {
      const mk = () => { const c = document.createElement('canvas'); c.width = this.world.w; c.height = this.world.h; return c; };
      F = this.focus = { key: '', hl: mk(), foe: mk() };
    }
    if (F.key !== key || F.hl.width !== this.world.w || F.hl.height !== this.world.h) {
      F.key = key;
      F.hl.width = F.foe.width = this.world.w;
      F.hl.height = F.foe.height = this.world.h;
      this.paintMask(F.hl, (q) => q === k, [255, 255, 255]);
      const fs = new Set(foes);
      this.paintMask(F.foe, (q) => fs.has(q), [236, 40, 48]);
    }
    ctx.globalAlpha = 0.28;
    this.place(ctx, F.hl, 1, left, top, z);
    if (foes.length) {
      ctx.globalAlpha = 0.12 + 0.5 * (0.5 - 0.5 * Math.cos((now / 1800) * Math.PI * 2)); // lent : une pulsation toutes les 1,8 s
      this.place(ctx, F.foe, 1, left, top, z);
    }
    ctx.globalAlpha = 1;
  }

  paintMask(cv, test, col) {
    const w = this.world, c2 = cv.getContext('2d'), img = c2.createImageData(w.w, w.h), d = img.data;
    for (let i = 0; i < w.w * w.h; i++) {
      const q = this.kid[i];
      if (!q || !test(q)) continue;
      const p = i * 4; d[p] = col[0]; d[p + 1] = col[1]; d[p + 2] = col[2]; d[p + 3] = 255;
    }
    c2.putImageData(img, 0, 0);
  }

  dropFocus() {
    if (!this.focus) return;
    this.focus.hl.width = this.focus.hl.height = this.focus.foe.width = this.focus.foe.height = 0;
    this.focus = null;
  }

  release() {
    this.dropFocus();
    if (this.canvas) this.canvas.width = this.canvas.height = 0;
    this.canvas = null;
    this.world = null;
  }
}
