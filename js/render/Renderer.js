import { CONFIG } from '../config.js';
import { Terrain } from './Terrain.js';
import { Grass } from './Grass.js';
import { Wind } from './Wind.js';
import { makeBuffer } from './raster.js';
import { headHeightOf } from './sprites/SpriteCache.js';

// Rendu pixel art : la scène est dessinée en pixels de jeu dans un petit tampon
// (projection iso), puis agrandie d'un bloc à l'écran sans lissage.
export class Renderer {
  constructor(canvas, camera) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.camera = camera;
    this.buf = document.createElement('canvas');
    this.b = this.buf.getContext('2d');
    this.wind = new Wind(CONFIG.WIND);
    this.grass = new Grass(this.wind);
    this.terrain = null;
    this.world = null;
    this.dpr = 1;
    this.live = [];
    this.dead = [];
    this.shadow = makeShadow();
  }

  resize() {
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = window.innerWidth, h = window.innerHeight;
    this.canvas.width = Math.round(w * this.dpr);
    this.canvas.height = Math.round(h * this.dpr);
    this.camera.setViewport(w, h);
  }

  setWorld(world) {
    this.world = world;
    this.terrain = new Terrain(world);
    this.grass.setWorld(world);
  }

  render(game, t) {
    const ctx = this.ctx, cam = this.camera, W = this.canvas.width, H = this.canvas.height;
    const z = cam.zoom * this.dpr;
    const bw = Math.ceil(W / z) + 2, bh = Math.ceil(H / z) + 2;
    if (this.buf.width !== bw || this.buf.height !== bh) { this.buf.width = bw; this.buf.height = bh; }
    const b = this.b;
    b.imageSmoothingEnabled = false;
    const sh = game.shakeAmt || 0;
    const left = cam.x - W / (2 * z) + (Math.random() - 0.5) * sh, top = cam.y - H / (2 * z) + (Math.random() - 0.5) * sh;
    const ix = Math.floor(left), iy = Math.floor(top);

    b.setTransform(1, 0, 0, 1, 0, 0);
    b.fillStyle = CONFIG.COLORS.void;
    b.fillRect(0, 0, bw, bh);
    if (this.world) {
      b.setTransform(1, 0, 0, 1, -ix, -iy);
      this.terrain.draw(b, ix, iy, bw, bh);
      this.drawScene(b, game, ix, iy, bw, bh, t);
      game.projectiles.draw(b, t);
      game.effects.drawWorld(b);
      this.drawBars(b, game);
      b.setTransform(1, 0, 0, 1, 0, 0);
    }
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(this.buf, 0, 0, bw, bh, -(left - ix) * z, -(top - iy) * z, bw * z, bh * z);
    game.effects.drawScreen(ctx, (x, y) => [(x - left) * z, (y - top) * z], z, this.dpr);
  }

  // Ordre de dessin : diagonale par diagonale (x + y), touffes puis unités.
  drawScene(b, game, ix, iy, bw, bh, t) {
    const w = this.world, live = this.live, dead = this.dead;
    live.length = 0;
    dead.length = 0;
    for (const u of game.units) {
      const sx = (u.x - u.y) * 16, sy = (u.x + u.y) * 8;
      if (sx < ix - 40 || sx > ix + bw + 40 || sy < iy - 20 || sy > iy + bh + 60) continue;
      (u.alive ? live : dead).push(u);
    }
    live.sort((a, c) => a.x + a.y - (c.x + c.y));
    dead.sort((a, c) => a.x + a.y - (c.x + c.y));

    for (const u of dead) this.drawUnit(b, game, u);
    // étoiles qui tournent au-dessus des soldats K.O.
    for (const u of dead) {
      if (!u.ko) continue;
      for (let i = 0; i < 3; i++) {
        const a = t * 4 + (i * Math.PI * 2) / 3;
        b.fillStyle = i ? '#ffe07a' : '#fff6d8';
        b.fillRect(Math.round(u.sx + Math.cos(a) * 6), Math.round(u.sy - 14 + Math.sin(a) * 2), 1, 1);
      }
    }
    const sel = game.selected;
    if (sel && sel.alive) this.drawSelection(b, sel, t);
    for (const u of live) b.drawImage(this.shadow, Math.round((u.x - u.y) * 16) - 8, Math.round((u.x + u.y) * 8) - 3);

    const tufts = bw * bh < CONFIG.GRASS.maxPixels;
    const d0 = Math.max(0, Math.floor(iy / 8) - 1), d1 = Math.min(w.w + w.h - 2, Math.ceil((iy + bh) / 8) + 3);
    let k = 0;
    for (let d = d0; d <= d1; d++) {
      if (tufts) {
        const a = Math.max(0, d - (w.h - 1), Math.floor(((ix - 24) / 16 + d) / 2));
        const z = Math.min(w.w - 1, d, Math.ceil(((ix + bw + 24) / 16 + d) / 2));
        for (let tx = a; tx <= z; tx++) this.grass.draw(b, tx, d - tx, t);
      }
      while (k < live.length && live[k].x + live[k].y < d + 1) this.drawUnit(b, game, live[k++]);
    }
    while (k < live.length) this.drawUnit(b, game, live[k++]);
  }

  drawUnit(b, game, u) {
    const spr = game.sprites.get(u.type, u.level, u.anim, u.dir, u.frame, u.flash > 0, u.persona.size, u.variant);
    let alpha = 1;
    if (!u.alive) {
      const left = CONFIG.UNITS.corpseTime - u.deadTime;
      if (left < 3) alpha = Math.max(0, left / 3);
    }
    b.globalAlpha = alpha;
    b.drawImage(spr.img, Math.round((u.x - u.y) * 16) - spr.ox, Math.round((u.x + u.y) * 8 - u.z) - spr.oy);
    b.globalAlpha = 1;
  }

  // Anneau doré pulsé sous le soldat sélectionné.
  drawSelection(b, u, t) {
    const cx = Math.round(u.sx), cy = Math.round(u.sy), r = 9 + Math.sin(t * 6) * 0.8;
    b.fillStyle = '#ffe07a';
    for (let i = 0; i < 28; i++) {
      const a = (i / 28) * Math.PI * 2;
      b.fillRect(Math.round(cx + Math.cos(a) * r), Math.round(cy + Math.sin(a) * r * 0.5), 1, 1);
    }
  }

  drawBars(b, game) {
    const zoomedOut = this.camera.zoom < Math.min(this.camera.vw, this.camera.vh) / 420;
    for (const u of this.live) {
      const headH = headHeightOf(u);
      const x = Math.round((u.x - u.y) * 16) - 7, y = Math.round((u.x + u.y) * 8 - u.z) - headH - 6;
      // étoiles de niveau (1 à 5), toujours visibles
      if (!zoomedOut || u === game.selected) {
        // niveaux 1-5 : pastilles dorées ; 6-8 : pastilles rouges (rangs de légende)
        const legend = u.level > 5, n = legend ? u.level - 5 : u.level;
        const x0 = Math.round((u.x - u.y) * 16) - Math.round(n * 2.5) + 1;
        for (let i = 0; i < n; i++) {
          b.fillStyle = '#2a1c08';
          b.fillRect(x0 + i * 5 - 1, y - 6, 4, 4);
          b.fillStyle = legend ? '#ff4a4a' : u.level === 5 ? '#fff6d8' : '#ffd54a';
          b.fillRect(x0 + i * 5, y - 5, 2, 2);
        }
      }
      if (u.hp >= u.maxHp) continue;
      const wpx = Math.max(1, Math.round((u.hp / u.maxHp) * 14));
      b.fillStyle = '#14101c';
      b.fillRect(x - 1, y - 1, 16, 4);
      b.fillStyle = '#4a1d22';
      b.fillRect(x, y, 14, 2);
      b.fillStyle = game.factionColor(u.faction);
      b.fillRect(x, y, wpx, 2);
    }
  }
}

function makeShadow() {
  const buf = makeBuffer(16, 7);
  for (let y = 0; y < 7; y++) {
    for (let x = 0; x < 16; x++) {
      const dx = (x - 7.5) / 8, dy = (y - 3) / 3.5;
      if (dx * dx + dy * dy < 1) buf.set(x, y, [20, 50, 20], 90);
    }
  }
  const c = document.createElement('canvas');
  c.width = 16;
  c.height = 7;
  c.getContext('2d').putImageData(new ImageData(buf.data, 16, 7), 0, 0);
  return c;
}
