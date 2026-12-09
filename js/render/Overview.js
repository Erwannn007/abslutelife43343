import { TILES } from '../world/tiles.js';
import { OBJECTS } from '../world/objects.js';
import { hash, hex } from './raster.js';

// Vue de carte (très dézoomé, jusqu'à voir tout le monde, l'Europe entière) : le monde est
// dessiné une fois dans une image en losange iso, une case = un petit losange plein (relief en
// marches, flancs plus sombres, forêts, territoires des royaumes), puis agrandie sans lissage.
// Refaite quand le terrain ou les frontières changent (au plus toutes les 1,5 s) et de temps en
// temps (arbres coupés, villages). Mémoire bornée : ~1/4 de pixel de jeu, 1/8 sur les immenses
// mondes ; rendue (width = height = 0) quand le monde change.

export class Overview {
  constructor() {
    this.canvas = null;
    this.world = null;
    this.key = -1;
    this.built = 0;
    this.focus = null; // { key, hl, foe } : masques du royaume survolé et de ses ennemis
  }

  // échelle de l'image (pixels d'image par pixel de jeu)
  scaleFor(world) { return (world.w + world.h) * 16 / 4 <= 2400 ? 1 / 4 : 1 / 8; }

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
    const w = game.world, s = this.scaleFor(w), tw = 32 * s, th = 16 * s, lh = 8 * s;
    const W = Math.ceil((w.w + w.h) * 16 * s) + 2, H = Math.ceil((w.w + w.h) * 8 * s + 4 * 8 * s) + 2;
    this.s = s;
    this.ox = w.h * 16 * s; // x image de la case (0, 0)
    this.oy = 4 * 8 * s;    // marge pour le relief le plus haut
    if (!this.canvas) {
      this.canvas = document.createElement('canvas');
      this.canvas.width = W;
      this.canvas.height = H;
      this.ctx = this.canvas.getContext('2d');
    }
    const img = this.ctx.createImageData(W, H), d = img.data;
    const kcol = new Map(), K = game.kingdoms;
    const put = (x, y, r, g, b) => {
      if (x < 0 || y < 0 || x >= W || y >= H) return;
      const p = (y * W + x) * 4;
      d[p] = r; d[p + 1] = g; d[p + 2] = b; d[p + 3] = 255;
    };
    // largeur de chaque rangée du petit losange
    const rows = [];
    for (let k = 0; k < th; k++) rows.push(Math.max(2, Math.round(tw * (k < th / 2 ? (k + 1) / (th / 2) : (th - k) / (th / 2)))));
    // royaume de chaque case, pour le voile et la frontière (façon WorldBox : liseré vif)
    const kid = new Array(w.w * w.h).fill(null);
    if (K) for (let i = 0; i < w.w * w.h; i++) if (w.owner[i]) { const k = K.kingdomAt(i % w.w, (i / w.w) | 0); if (k && !k.fallen && k.color) kid[i] = k; }
    this.kid = kid;
    if (this.focus) this.focus.key = '';
    const kAt = (x, y) => (x < 0 || y < 0 || x >= w.w || y >= w.h ? null : kid[y * w.w + x]);
    // diagonale par diagonale : les cases de devant recouvrent celles de derrière
    for (let dsum = 0; dsum <= w.w + w.h - 2; dsum++) {
      for (let tx = Math.max(0, dsum - w.h + 1); tx <= Math.min(w.w - 1, dsum); tx++) {
        const ty = dsum - tx, i = ty * w.w + tx, t = TILES[w.tiles[i]], o = OBJECTS[w.objs[i]], lv = w.levels[i];
        const g = hash(tx, ty, 17);
        let c = t.top[g < 0.15 ? 1 : g > 0.93 ? 3 : 2];
        if (o && (o.art === 'oak' || o.art === 'pine')) c = t.top[0];
        let r = c[0], gg = c[1], b = c[2];
        const k = kid[i];
        if (k) {
          let kc = kcol.get(k.color);
          if (!kc) kcol.set(k.color, (kc = hex(k.color)));
          const edge = kAt(tx + 1, ty) !== k || kAt(tx - 1, ty) !== k || kAt(tx, ty + 1) !== k || kAt(tx, ty - 1) !== k;
          if (edge) { r = kc[0] * 0.9 + 25; gg = kc[1] * 0.9 + 25; b = kc[2] * 0.9 + 25; }      // frontière vive
          else if (o && o.building) { r = kc[0] * 0.55; gg = kc[1] * 0.55; b = kc[2] * 0.55; } // maisons : le royaume en sombre
          else { const a2 = 0.38; r += (kc[0] - r) * a2; gg += (kc[1] - gg) * a2; b += (kc[2] - b) * a2; }
        } else if (o && o.building) { r = 150; gg = 104; b = 64; }
        const cx = Math.round(this.ox + (tx - ty) * 16 * s), cy = Math.round(this.oy + (tx + ty) * 8 * s - lv * lh);
        // flanc (falaise) : le losange répété vers le bas en plus sombre, puis le dessus
        const side = t.side ? t.side[1] : null, sh = Math.round(lv * lh);
        if (side) for (let j = sh; j >= 1; j--) for (let k = th >> 1; k < th; k++) {
          const rw = rows[k], x0 = cx - (rw >> 1);
          for (let x = x0; x < x0 + rw; x++) { const dk = x < cx ? 0.62 : 0.85; put(x, cy + k + j, side[0] * dk, side[1] * dk, side[2] * dk); }
        }
        for (let k = 0; k < th; k++) {
          const rw = rows[k], x0 = cx - (rw >> 1);
          for (let x = x0; x < x0 + rw; x++) put(x, cy + k, r, gg, b);
        }
      }
    }
    this.ctx.putImageData(img, 0, 0);
  }

  // Dessine la carte dans le canevas de l'écran (left, top : coin haut gauche en pixels de jeu).
  draw(ctx, game, left, top, z) {
    const s = this.s, k = z / s;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(this.canvas, Math.round((-this.ox / s - left) * z), Math.round((-this.oy / s - top) * z), Math.round(this.canvas.width * k), Math.round(this.canvas.height * k));
    // les êtres = un point (une case à l'écran, 2 pixels au moins), comme dans WorldBox :
    // couleur du royaume pour les gens, brun clair pour les bêtes, bois pour les navires
    const W = ctx.canvas.width, H = ctx.canvas.height, R = Math.max(2, Math.min(7, Math.round(z * 16)));
    const dot = (sx, sy, col, r = R) => {
      if (sx < -r || sy < -r || sx > W + r || sy > H + r) return;
      const x = Math.round(sx - r / 2), y = Math.round(sy - r);
      ctx.fillStyle = '#1c140e'; ctx.fillRect(x - 1, y - 1, r + 2, r + 2);
      ctx.fillStyle = col; ctx.fillRect(x, y, r, r);
    };
    for (const a of game.animals) if (a.alive) dot((a.sx - left) * z, (a.sy - top) * z, '#d8b07a', Math.max(2, R - 1));
    for (const bt of game.boats || []) if (bt.alive !== false) dot((bt.sx - left) * z, (bt.sy - top) * z, '#cc9e68', R + 2);
    for (const u of game.units) {
      if (!u.alive || u.aboard) continue;
      const kg = u.band ? u.band.hire || u.band : u.home && u.home.kingdom;
      dot((u.sx - left) * z, (u.sy - top) * z, kg && kg.color ? kg.color : '#f4ecd8');
    }
  }

  // Royaume choisi (k) éclairci, ses ennemis (foes) en rouge qui clignote lentement.
  // Masques à la taille de l'image de carte, refaits quand le choix ou la carte change.
  drawFocus(ctx, k, foes, left, top, z, now) {
    if (!this.canvas || !this.kid) return;
    const key = `${k.id}|${foes.map((o) => o.id).join('.')}`;
    let F = this.focus;
    if (!F) {
      const mk = () => { const c = document.createElement('canvas'); c.width = this.canvas.width; c.height = this.canvas.height; return c; };
      F = this.focus = { key: '', hl: mk(), foe: mk() };
    }
    if (F.key !== key || F.hl.width !== this.canvas.width || F.hl.height !== this.canvas.height) {
      F.key = key;
      F.hl.width = F.foe.width = this.canvas.width;
      F.hl.height = F.foe.height = this.canvas.height;
      this.paintMask(F.hl, (q) => q === k, [255, 255, 255]);
      const fs = new Set(foes);
      this.paintMask(F.foe, (q) => fs.has(q), [236, 40, 48]);
    }
    const s = this.s, kz = z / s;
    const x = Math.round((-this.ox / s - left) * z), y = Math.round((-this.oy / s - top) * z), W = Math.round(this.canvas.width * kz), H = Math.round(this.canvas.height * kz);
    ctx.imageSmoothingEnabled = false;
    ctx.globalAlpha = 0.28;
    ctx.drawImage(F.hl, x, y, W, H);
    if (foes.length) {
      ctx.globalAlpha = 0.12 + 0.5 * (0.5 - 0.5 * Math.cos((now / 1800) * Math.PI * 2)); // lent : une pulsation toutes les 1,8 s
      ctx.drawImage(F.foe, x, y, W, H);
    }
    ctx.globalAlpha = 1;
  }

  paintMask(cv, test, col) {
    const w = this.world, s = this.s, tw = 32 * s, th = 16 * s, lh = 8 * s, W = cv.width, H = cv.height;
    const c2 = cv.getContext('2d'), img = c2.createImageData(W, H), d = img.data;
    for (let ty = 0; ty < w.h; ty++) for (let tx = 0; tx < w.w; tx++) {
      const i = ty * w.w + tx, q = this.kid[i];
      if (!q || !test(q)) continue;
      const cx = Math.round(this.ox + (tx - ty) * 16 * s), cy = Math.round(this.oy + (tx + ty) * 8 * s - w.levels[i] * lh);
      for (let r = 0; r < th; r++) {
        const rw = Math.max(2, Math.round(tw * (r < th / 2 ? (r + 1) / (th / 2) : (th - r) / (th / 2)))), x0 = cx - (rw >> 1), yy = cy + r;
        if (yy < 0 || yy >= H) continue;
        for (let x = Math.max(0, x0); x < Math.min(W, x0 + rw); x++) { const p = (yy * W + x) * 4; d[p] = col[0]; d[p + 1] = col[1]; d[p + 2] = col[2]; d[p + 3] = 255; }
      }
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
