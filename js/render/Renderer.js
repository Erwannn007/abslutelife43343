import { CONFIG } from '../config.js';
import { TerrainRenderer } from './TerrainRenderer.js';
import { GrassRenderer } from './GrassRenderer.js';
import { Wind } from './Wind.js';
import { PixelArt } from './pixel.js';
import { hash2 } from '../core/rng.js';
import { SPRITE, HEAD_HEIGHT } from './sprites/humanoid.js';

// Rendu "vrai pixel art" : la scène est dessinée en pixels monde dans un petit
// tampon, puis agrandie d'un bloc à l'écran sans lissage.
export class Renderer {
  constructor(canvas, camera) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.camera = camera;
    this.buf = document.createElement('canvas');
    this.b = this.buf.getContext('2d');
    this.wind = new Wind(CONFIG.WIND);
    this.grass = new GrassRenderer(this.wind);
    this.terrain = null;
    this.world = null;
    this.dpr = 1;
    this.live = [];
    this.dead = [];
    this.shadow = makeShadow();
    this.cliff = makeCliff();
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
    this.terrain = new TerrainRenderer(world);
    this.grass.setWorld(world);
  }

  render(game, t) {
    const ctx = this.ctx, cam = this.camera, W = this.canvas.width, H = this.canvas.height;
    const z = cam.zoom * this.dpr;
    const bw = Math.ceil(W / z) + 2, bh = Math.ceil(H / z) + 2;
    if (this.buf.width !== bw || this.buf.height !== bh) { this.buf.width = bw; this.buf.height = bh; }
    const b = this.b;
    b.imageSmoothingEnabled = false;
    const left = cam.x - W / (2 * z), top = cam.y - H / (2 * z);
    const ix = Math.floor(left), iy = Math.floor(top);

    b.setTransform(1, 0, 0, 1, 0, 0);
    b.fillStyle = CONFIG.COLORS.void;
    b.fillRect(0, 0, bw, bh);

    if (this.world) {
      b.setTransform(1, 0, 0, 1, -ix, -iy);
      this.terrain.draw(b, ix, iy, bw, bh);
      this.drawEdges(b, ix, bw);
      this.drawScene(b, game, ix, iy, bw, bh, t);
      game.effects.drawWorld(b);
      b.setTransform(1, 0, 0, 1, 0, 0);
    }

    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(this.buf, 0, 0, bw, bh, -(left - ix) * z, -(top - iy) * z, bw * z, bh * z);
    game.effects.drawScreen(ctx, (x, y) => [(x - left) * z, (y - top) * z], z, this.dpr);
  }

  drawEdges(b, ix, bw) {
    const w = this.world, cw = this.cliff.width;
    const x0 = Math.max(0, Math.floor(ix / cw) * cw), x1 = Math.min(w.pxW, ix + bw);
    for (let x = x0; x < x1; x += cw) {
      const sw = Math.min(cw, w.pxW - x);
      b.drawImage(this.cliff, 0, 0, sw, this.cliff.height, x, w.pxH, sw, this.cliff.height);
    }
    b.fillStyle = '#1d3b1f';
    b.fillRect(-1, 0, 1, w.pxH + this.cliff.height - 4);
    b.fillRect(w.pxW, 0, 1, w.pxH + this.cliff.height - 4);
    b.fillRect(0, -1, w.pxW, 1);
  }

  drawScene(b, game, ix, iy, bw, bh, t) {
    const T = CONFIG.TILE, w = this.world;
    const live = this.live, dead = this.dead;
    live.length = 0;
    dead.length = 0;
    for (const u of game.units) {
      if (u.x < ix - 24 || u.x > ix + bw + 24 || u.y < iy - 8 || u.y > iy + bh + 44) continue;
      (u.alive ? live : dead).push(u);
    }
    live.sort((a, c) => a.y - c.y);

    for (const u of dead) this.drawUnit(b, game, u);
    for (const u of live) b.drawImage(this.shadow, Math.round(u.x) - 7, Math.round(u.y) - 3);

    const tx0 = Math.max(0, Math.floor(ix / T) - 1), tx1 = Math.min(w.w - 1, Math.floor((ix + bw) / T) + 1);
    const ty0 = Math.max(0, Math.floor(iy / T)), ty1 = Math.min(w.h - 1, Math.floor((iy + bh + 10) / T));
    const density = this.camera.zoom < CONFIG.GRASS.lodZoom ? 1 : CONFIG.GRASS.tuftsPerTile;

    let k = 0;
    for (let ty = ty0; ty <= ty1; ty++) {
      this.grass.drawRow(b, ty, tx0, tx1, t, density);
      const rowEnd = (ty + 1) * T;
      while (k < live.length && live[k].y < rowEnd) this.drawUnit(b, game, live[k++]);
    }
    while (k < live.length) this.drawUnit(b, game, live[k++]);
  }

  drawUnit(b, game, u) {
    const spr = game.sprites.get(u.type, u.anim, u.dir, u.frame, u.flash > 0);
    let alpha = 1;
    if (!u.alive) {
      const left = CONFIG.UNITS.corpseTime - u.deadTime;
      if (left < 3) alpha = Math.max(0, left / 3);
    }
    const x = Math.round(u.x), y = Math.round(u.y - u.z);
    b.globalAlpha = alpha;
    b.drawImage(spr, x - SPRITE.AX, y - SPRITE.AY);
    b.globalAlpha = 1;
    if (u.alive && u.hp < u.maxHp) {
      const bx = x - 7, by = y - HEAD_HEIGHT - 8, wpx = Math.max(1, Math.round((u.hp / u.maxHp) * 12));
      b.fillStyle = '#1a1320';
      b.fillRect(bx - 1, by - 1, 14, 4);
      b.fillStyle = '#4a1d22';
      b.fillRect(bx, by, 12, 2);
      b.fillStyle = game.factionColor(u.faction);
      b.fillRect(bx, by, wpx, 2);
    }
  }
}

function makeShadow() {
  const art = new PixelArt(14, 6);
  for (let y = 0; y < 6; y++) {
    for (let x = 0; x < 14; x++) {
      const dx = (x - 6.5) / 7, dy = (y - 2.5) / 3;
      const d = dx * dx + dy * dy;
      if (d < 1) art.setRaw(x, y, [10, 25, 12, d < 0.45 ? 110 : 70]);
    }
  }
  return art.toCanvas();
}

// Falaise de terre visible sous le bord sud du monde (effet vue 3/4).
function makeCliff() {
  const W = 64, H = 16, art = new PixelArt(W, H);
  const dirt = ['#6e4a2c', '#7d5636', '#5e3e25', '#8a6340'];
  for (let x = 0; x < W; x++) {
    const lip = 1 + Math.floor(hash2(x, 0, 55) * 2.5);
    for (let y = 0; y < H; y++) {
      let c;
      if (y < lip) c = y === 0 ? '#2c5f2e' : '#24502a';
      else {
        const band = Math.floor((y + Math.sin(x * 0.35) * 1.2) / 3) % dirt.length;
        c = dirt[(band + (hash2(x, y, 56) < 0.15 ? 1 : 0)) % dirt.length];
        if (hash2(x, y, 57) < 0.05) c = '#4a311d';
        if (y >= H - 4) c = y >= H - 2 ? '#2a1c10' : '#3d2817';
      }
      art.setRaw(x, y, c);
    }
  }
  return art.toCanvas();
}
