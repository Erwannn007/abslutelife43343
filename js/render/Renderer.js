import { CONFIG } from '../config.js';
import { Terrain } from './Terrain.js';
import { Grass } from './Grass.js';
import { Wind } from './Wind.js';
import { makeBuffer } from './raster.js';
import { headHeightOf, drawSprite } from './sprites/SpriteCache.js';
import { buildObjectArt, buildingArt, SeasonArt, VARIANTS as OBJ_VARIANTS, SWAY } from './objectArt.js';
import { OBJECTS } from '../world/objects.js';
import { hash } from './raster.js';
import { skyAt } from '../systems/Time.js';
import { SeasonMix } from './seasonMix.js';
import { Overview } from './Overview.js';
import { WarMarks } from './WarMarks.js';
import { FlatSprites, CHIBI_STYLE } from './flat/FlatSprites.js';
import { prefs } from '../core/prefs.js';

// au-delà de ce nombre de pixels de jeu à l'écran, on passe à la vue de carte
const OVERVIEW_PIXELS = 2800000;
const BORDER_CHUNK = 24; // frontières : morceaux de carte refaits et dessinés séparément
const OVERVIEW_TILE = 12; // pixels (CSS) de large d'une case à l'écran

const SEASON_TINT = [[255, 255, 255], [255, 255, 255], [255, 241, 220], [223, 230, 246]];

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
    this.objArt = buildObjectArt();
    this.seasonArt = new SeasonArt(this.objArt); // arbres fleuris, roux, nus et enneigés
    this.mix = new SeasonMix();                   // passage d'une saison à l'autre, case par case
    this.overview = new Overview();               // très dézoomé : carte du monde entier
    this.flat = new FlatSprites();                // sprites plats (réglage « Sprites : plats »)
    this.chibi = new FlatSprites(CHIBI_STYLE);    // sprites chibis (réglage « Sprites : chibis »)
    this.war = new WarMarks();                    // flèches d'armées, mêlées, sièges (lisibles de loin)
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
    this.mix.setWorld(world);
    this.terrain = new Terrain(world, this.mix);
    this.grass.setWorld(world);
  }

  render(game, t) {
    game.sprites.frame();
    const ctx = this.ctx, cam = this.camera, W = this.canvas.width, H = this.canvas.height;
    const z = cam.zoom * this.dpr;
    const bw = Math.ceil(W / z) + 2, bh = Math.ceil(H / z) + 2;
    // vue de carte dès qu'une case fait moins de OVERVIEW_TILE pixels à l'écran (façon WorldBox)
    this.mapView = !!this.world && (bw * bh > OVERVIEW_PIXELS || z * 32 < OVERVIEW_TILE * this.dpr);
    if (this.mapView) { this.renderOverview(game, t, z); return; }
    // en quittant la vue de carte : la fiche de royaume et ses masques s'en vont
    if (game.realmTip && game.realmTip.k) game.realmTip.clear();
    this.overview.dropFocus();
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
      this.mix.set(game.clock ? game.clock.seasonMix : { from: 1, to: 1, p: 0 });
      this.seasonArt.update(this.mix.from, this.mix.to);
      this.grass.setSeason(this.mix);
      b.setTransform(1, 0, 0, 1, -ix, -iy);
      this.terrain.draw(b, ix, iy, bw, bh, bw * bh > CONFIG.GRASS.maxPixels ? 0 : t);
      if (game.kingdoms && game.mode === 'play') this.drawBorders(b, game, ix, iy, bw, bh);
      game.effects.drawGround(b);
      this.drawScene(b, game, ix, iy, bw, bh, t);
      if (game.routeView && game.mode === 'play') this.drawRoutes(b, game, t);
      game.projectiles.draw(b, t);
      game.effects.drawWorld(b);
      if (game.cursorOn && game.cursor && game.tool && game.tool.radius && game.mode === 'play') this.drawCursor(b, game, t);
      this.drawBars(b, game);
      if (game.faith && game.mode === 'play') game.faith.drawBubbles(b, t); // bulles de prière
      b.setTransform(1, 0, 0, 1, 0, 0);
    }
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(this.buf, 0, 0, bw, bh, -(left - ix) * z, -(top - iy) * z, bw * z, bh * z);
    if (this.world && game.clock) this.drawSky(ctx, game, left, top, z, t);
    if (this.world && game.kingdoms && game.mode === 'play') { this.war.draw(ctx, game, this.world, left, top, z, this.dpr, false); this.drawLabels(ctx, game, left, top, z); }
    game.effects.drawScreen(ctx, (x, y) => [(x - left) * z, (y - top) * z], z, this.dpr);
  }

  // Vue de carte (très dézoomé) : l'image du monde entier, le ciel, les noms des capitales.
  renderOverview(game, t, z) {
    const ctx = this.ctx, cam = this.camera, W = this.canvas.width, H = this.canvas.height;
    const left = cam.x - W / (2 * z), top = cam.y - H / (2 * z);
    ctx.fillStyle = CONFIG.COLORS.void;
    ctx.fillRect(0, 0, W, H);
    this.overview.update(game, performance.now());
    this.overview.draw(ctx, game, left, top, z);
    // royaume survolé ou touché : éclairci, ses ennemis clignotent en rouge
    const tip = game.realmTip;
    if (tip && tip.k && !tip.k.fallen) this.overview.drawFocus(ctx, tip.k, tip.foes(tip.k), left, top, z, performance.now());
    else this.overview.dropFocus();
    // pas de nuit ni de météo sur la carte (lisible à toute heure, comme dans WorldBox)
    if (game.cursorOn && game.cursor && game.tool && game.tool.radius && game.mode === 'play') this.overview.drawCursor(ctx, game, left, top, z, t);
    if (game.kingdoms && game.mode === 'play') { this.war.draw(ctx, game, this.world, left, top, z, this.dpr, true); this.drawRealmNames(ctx, game, left, top, z); }
    if (game.effects.flashT > 0) { ctx.globalAlpha = (game.effects.flashT / 0.14) * 0.35; ctx.fillStyle = '#e6f4ff'; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1; }
  }

  // Territoires des royaumes : voile de la couleur du royaume, plus soutenu le long de la
  // frontière (deux bandes de cases), et frontière épaisse en escalier de pixels (2:1) avec un
  // liseré sombre qui la détache de n'importe quel sol. Recalculés quand le territoire change.
  drawBorders(b, game, ix, iy, bw, bh) {
    const w = this.world, W = w.w, H = w.h, N = W * H, CS = BORDER_CHUNK, CW = Math.ceil(W / CS), CH = Math.ceil(H / CS);
    if (this.bordersW !== w) { this.bordersW = w; this.bordersV = -1; this.bkid = null; this.bchunks = new Map(); }
    const now = performance.now();
    // refait au plus toutes les 0,4 s, et seulement les morceaux de carte qui ont changé
    if (this.bordersV !== w.ownerVersion && (!this.bkid || now - this.bordersT > 400)) {
      this.bordersV = w.ownerVersion;
      this.bordersT = now;
      const K = game.kingdoms, kid = new Array(N).fill(null), old = this.bkid;
      for (let i = 0; i < N; i++) if (w.owner[i]) kid[i] = K.kingdomAt(i % W, (i / W) | 0);
      const dirty = new Uint8Array(CW * CH);
      for (let i = 0; i < N; i++) {
        if (old && old[i] === kid[i]) continue;
        const tx = i % W, ty = (i / W) | 0; // une case touche aussi les bandes de ses voisines (2 cases)
        for (let cy = Math.max(0, (ty - 2) / CS | 0); cy <= Math.min(CH - 1, ((ty + 2) / CS) | 0); cy++)
          for (let cx = Math.max(0, (tx - 2) / CS | 0); cx <= Math.min(CW - 1, ((tx + 2) / CS) | 0); cx++) dirty[cy * CW + cx] = 1;
      }
      this.bkid = kid;
      // distance à la frontière (1 = case du bord, 2 = juste derrière)
      const band = new Uint8Array(N);
      const at = (tx, ty) => (tx < 0 || ty < 0 || tx >= W || ty >= H ? null : kid[ty * W + tx]);
      for (let ty = 0; ty < H; ty++) for (let tx = 0; tx < W; tx++) {
        const k = kid[ty * W + tx];
        if (k && (at(tx, ty - 1) !== k || at(tx + 1, ty) !== k || at(tx, ty + 1) !== k || at(tx - 1, ty) !== k)) band[ty * W + tx] = 1;
      }
      for (let i = 0; i < N; i++) if (kid[i] && !band[i] && (band[i - W] === 1 || band[i + 1] === 1 || band[i + W] === 1 || band[i - 1] === 1)) band[i] = 2;
      const tile = (P, sx, sy) => { P.moveTo(sx, sy); P.lineTo(sx + 16, sy + 8); P.lineTo(sx, sy + 16); P.lineTo(sx - 16, sy + 8); P.closePath(); };
      for (let ci = 0; ci < CW * CH; ci++) {
        if (!dirty[ci]) continue;
        const cx0 = (ci % CW) * CS, cy0 = ((ci / CW) | 0) * CS, byK = new Map();
        for (let ty = cy0; ty < Math.min(H, cy0 + CS); ty++) for (let tx = cx0; tx < Math.min(W, cx0 + CS); tx++) {
          const k = kid[ty * W + tx];
          if (!k) continue;
          let e = byK.get(k);
          if (!e) byK.set(k, (e = { k, fill: new Path2D(), b1: new Path2D(), b2: new Path2D(), line: new Path2D() }));
          const sx = (tx - ty) * 16, sy = (tx + ty) * 8 - w.level(tx, ty) * 8;
          tile(e.fill, sx, sy);
          const bd = band[ty * W + tx];
          if (bd === 1) tile(e.b1, sx, sy); else if (bd === 2) tile(e.b2, sx, sy);
          // bords : haut-droite (ty-1), bas-droite (tx+1), bas-gauche (ty+1), haut-gauche (tx-1)
          if (at(tx, ty - 1) !== k) for (let i = 0; i < 16; i += 2) e.line.rect(sx + i, sy + i / 2 + 1, 2, 2);
          if (at(tx + 1, ty) !== k) for (let i = 0; i < 16; i += 2) e.line.rect(sx + 14 - i, sy + 7 + i / 2, 2, 2);
          if (at(tx, ty + 1) !== k) for (let i = 0; i < 16; i += 2) e.line.rect(sx - i - 2, sy + 13 - i / 2, 2, 2);
          if (at(tx - 1, ty) !== k) for (let i = 0; i < 16; i += 2) e.line.rect(sx - 16 + i, sy + 9 - i / 2, 2, 2);
        }
        if (byK.size) this.bchunks.set(ci, [...byK.values()]); else this.bchunks.delete(ci);
      }
    }
    // seuls les morceaux à l'écran sont dessinés (bornes du losange d'un carré de CS cases)
    for (const [ci, list] of this.bchunks) {
      const cx0 = (ci % CW) * CS, cy0 = ((ci / CW) | 0) * CS, cx1 = cx0 + CS, cy1 = cy0 + CS;
      if ((cx1 - cy0) * 16 + 16 < ix || (cx0 - cy1) * 16 - 16 > ix + bw || (cx1 + cy1) * 8 + 16 < iy || (cx0 + cy0) * 8 - 40 > iy + bh) continue;
      for (const e of list) {
        b.fillStyle = e.k.color;
        b.globalAlpha = 0.2; b.fill(e.fill);
        b.globalAlpha = 0.14; b.fill(e.b2);
        b.globalAlpha = 0.28; b.fill(e.b1);
        // liseré sombre (un pixel plus bas), puis la frontière elle-même
        b.globalAlpha = 0.7; b.fillStyle = e.k.banner[0];
        b.translate(0, 1); b.fill(e.line); b.translate(0, -1);
        b.globalAlpha = 1; b.fillStyle = e.k.color;
        b.fill(e.line);
      }
    }
    b.globalAlpha = 1;
  }

  // Routes commerciales d'un royaume (onglet Commerce) : pointillés dorés qui défilent d'un
  // village à l'autre, plus épais quand la route est très fréquentée.
  drawRoutes(b, game, t) {
    const k = game.routeView, w = this.world;
    if (k.fallen) { game.routeView = null; return; }
    const P = (c) => [(c.tx - c.ty) * 16, (c.tx + c.ty + 1) * 8 - w.level(c.tx, c.ty) * 8 - 6];
    for (const r of game.trade.routesOf(k)) {
      const [x0, y0] = P(r.a), [x1, y1] = P(r.b), d = Math.hypot(x1 - x0, y1 - y0);
      if (d < 4) continue;
      const n = Math.floor(d / 8), sz = r.trips >= 6 ? 4 : 3, off = (t * 16) % 8;
      const foreign = r.a.kingdom !== r.b.kingdom;
      for (let i = 0; i <= n; i++) {
        const f = Math.min(1, (i * 8 + off) / d), x = Math.round(x0 + (x1 - x0) * f), y = Math.round(y0 + (y1 - y0) * f);
        b.fillStyle = '#3a2408'; b.fillRect(x - 1, y - 1, sz + 2, sz + 2);
        b.fillStyle = foreign ? '#ffe07a' : '#f4ecd8'; b.fillRect(x, y, sz, sz);
      }
      for (const [x, y] of [[x0, y0], [x1, y1]]) { b.fillStyle = '#3a2408'; b.fillRect(x - 3, y - 3, 7, 7); b.fillStyle = '#e0b23a'; b.fillRect(x - 2, y - 2, 5, 5); b.fillStyle = '#ffe07a'; b.fillRect(x - 2, y - 2, 2, 2); }
    }
  }

  // Aperçu du pinceau sous le doigt : les cases touchées (même disque que l'outil), voile clair
  // et contour en escalier 2:1 doré à liseré sombre, posé sur le relief de chaque case.
  drawCursor(b, game, t) {
    const w = this.world, r = game.tool.radius(game), R = r + 0.45;
    const x0 = Math.floor(game.cursor.x), y0 = Math.floor(game.cursor.y);
    const inside = (dx, dy) => dx * dx + dy * dy <= R * R && w.contains(x0 + dx, y0 + dy);
    const pulse = 0.14 + 0.06 * Math.sin(t * 6);
    // une arête de losange : 8 marches de 2 px, de (x, y) vers la droite (sens ±1 en y)
    const edge = (x, y, sy, col) => { b.fillStyle = col; for (let k = 0; k < 8; k++) b.fillRect(x + k * 2, y + k * sy, 2, 1); };
    const cells = [];
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (inside(dx, dy)) cells.push([dx, dy]);
    // voile
    b.globalAlpha = pulse;
    b.fillStyle = '#fff6d8';
    for (const [dx, dy] of cells) {
      const tx = x0 + dx, ty = y0 + dy, sx = (tx - ty) * 16, sy = (tx + ty) * 8 - w.level(tx, ty) * 8;
      for (let k = 0; k < 8; k++) b.fillRect(sx - 2 * k - 2, sy + k, 4 * k + 4, 1), b.fillRect(sx - 16 + 2 * k, sy + 8 + k, 32 - 4 * k, 1);
    }
    b.globalAlpha = 1;
    // contour : seulement les arêtes qui donnent sur une case hors du pinceau
    for (const pass of [0, 1]) {
      const col = pass ? '#ffe07a' : '#3a2408', o = pass ? 0 : 1;
      for (const [dx, dy] of cells) {
        const tx = x0 + dx, ty = y0 + dy, sx = (tx - ty) * 16, sy = (tx + ty) * 8 - w.level(tx, ty) * 8 + o;
        if (!inside(dx, dy - 1)) edge(sx, sy, 1, col);          // haut → droite
        if (!inside(dx - 1, dy)) edge(sx - 16, sy + 7, -1, col); // gauche → haut
        if (!inside(dx + 1, dy)) edge(sx, sy + 15, -1, col);     // bas → droite
        if (!inside(dx, dy + 1)) edge(sx - 16, sy + 8, 1, col);  // gauche → bas
      }
    }
  }

  // Plaques de nom au-dessus des villages (bannière du royaume) ; la capitale porte aussi le
  // nom du royaume. Dessinées à l'écran (lisibles à tout zoom), images gardées (LRU borné).
  // Vue de carte : un fanion par royaume, sur sa capitale, avec son nom et sa population.
  drawRealmNames(ctx, game, left, top, z) {
    const W = this.canvas.width, H = this.canvas.height, dpr = this.dpr, pop = new Map();
    for (const u of game.units) if (u.alive && u.home && u.home.kingdom) pop.set(u.home.kingdom, (pop.get(u.home.kingdom) || 0) + 1);
    // les plus peuplés d'abord ; un fanion qui en chevaucherait un autre n'est pas dessiné
    const placed = [], small = z * 32 < 6 * dpr, war = this.war.warring(game), u = Math.max(2, Math.round(dpr * 1.5));
    for (const [k, n] of [...pop].sort((a, b) => b[1] - a[1])) {
      const c = k.capital;
      if (k.fallen || !c || c.dead) continue;
      const sx = ((c.tx - c.ty) * 16 - left) * z, sy = ((c.tx + c.ty + 1) * 8 - top) * z - 6 * dpr;
      if (sx < -200 || sy < -60 || sx > W + 200 || sy > H + 80) continue;
      const img = small ? this.label(null, k.name, k, Math.round(7 * dpr), Math.round(7 * dpr)) : this.label(k.name, `${n} hab.`, k, Math.round(9 * dpr), Math.round(7 * dpr));
      const x = Math.round(sx - img.width / 2), y = Math.round(sy - img.height);
      if (placed.some((r) => x < r[2] && x + img.width > r[0] && y < r[3] && y + img.height > r[1])) continue;
      placed.push([x, y, x + img.width, y + img.height]);
      ctx.drawImage(img, x, y);
      if (war.has(k)) this.war.warFlag(ctx, x + img.width + 5 * u, y + img.height / 2 - u, u, W, H); // en guerre
    }
  }

  drawLabels(ctx, game, left, top, z) {
    const w = this.world, W = this.canvas.width, H = this.canvas.height, dpr = this.dpr;
    const far = z < 0.9 * dpr; // très dézoomé : seulement les capitales
    const war = this.war.warring(game), u = Math.max(2, Math.round(dpr * 1.5));
    for (const c of game.camps) {
      if (c.dead || !c.kingdom || c.kingdom.fallen) continue;
      const k = c.kingdom, cap = k.capital === c;
      if (far && !cap) continue;
      const sx = ((c.tx - c.ty) * 16 - left) * z, sy = ((c.tx + c.ty + 1) * 8 - w.level(c.tx, c.ty) * 8 - 46 - top) * z;
      if (sx < -200 || sy < -80 || sx > W + 200 || sy > H + 80) continue;
      const img = this.label(cap ? k.name : null, c.name, k, Math.round((cap ? 11 : 9) * dpr), Math.round(8 * dpr));
      ctx.drawImage(img, Math.round(sx - img.width / 2), Math.round(sy - img.height));
      if (cap && war.has(k)) this.war.warFlag(ctx, Math.round(sx + img.width / 2) + 5 * u, Math.round(sy - img.height / 2) - u, u, W, H);
    }
    // bandes errantes (systems/Bands.js) : un petit fanion à leurs couleurs au-dessus du groupe
    if (far || !game.bands) return;
    for (const b of game.bands.list) {
      if (b.members.length < 2 || b.hire) continue;
      const x = b.spot.x, y = b.spot.y, tx = Math.max(0, Math.min(w.w - 1, x | 0)), ty = Math.max(0, Math.min(w.h - 1, y | 0));
      const sx = ((x - y) * 16 - left) * z, sy = ((x + y) * 8 - w.level(tx, ty) * 8 - 34 - top) * z;
      if (sx < -200 || sy < -80 || sx > W + 200 || sy > H + 80) continue;
      const img = this.label(null, b.name, b, Math.round(7 * dpr), Math.round(7 * dpr));
      ctx.drawImage(img, Math.round(sx - img.width / 2), Math.round(sy - img.height));
    }
  }

  label(title, sub, k, size, size2) {
    const key = `${title}|${sub}|${k.color}|${size}`;
    let cache = this.labels;
    if (!cache) {
      cache = this.labels = new Map();
      // la police pixel arrive après coup : les plaques cuites avec la police de secours sont refaites
      if (document.fonts) document.fonts.addEventListener('loadingdone', () => { for (const o of cache.values()) o.width = o.height = 0; cache.clear(); });
    }
    let c = cache.get(key);
    if (c) { cache.delete(key); cache.set(key, c); return c; }
    const f1 = `700 ${size}px Silkscreen, monospace`, f2 = `700 ${size2}px Silkscreen, monospace`;
    c = document.createElement('canvas');
    let x = c.getContext('2d');
    x.font = f1; const w1 = title ? x.measureText(title).width : 0;
    x.font = title ? f2 : f1; const w2 = x.measureText(sub).width;
    const u = Math.max(2, Math.round(size / 6)), pad = u * 3;
    const tw = Math.ceil(Math.max(w1, w2) + pad * 2 + u * 2), th = Math.ceil((title ? size * 1.25 + size2 * 1.3 : size * 1.3) + pad * 1.2);
    c.width = tw; c.height = th + u * 3;
    x = c.getContext('2d');
    // fanion de tissu : bordure sombre, fond du royaume, liseré clair, pointe en bas
    const [dark, mid, base, light] = k.banner;
    x.fillStyle = dark; x.fillRect(0, 0, tw, th);
    x.fillRect(tw / 2 - u * 3, th, u * 6, u); x.fillRect(tw / 2 - u * 2, th + u, u * 4, u); x.fillRect(tw / 2 - u, th + u * 2, u * 2, u);
    x.fillStyle = mid; x.fillRect(u, u, tw - u * 2, th - u * 2);
    x.fillStyle = base; x.fillRect(u, u, tw - u * 2, u);
    x.fillStyle = light; x.fillRect(u * 2, u, tw - u * 4, Math.max(1, u / 2));
    x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round';
    const line = (str, font, y, col) => { x.font = font; x.lineWidth = u; x.strokeStyle = dark; x.strokeText(str, tw / 2, y); x.fillStyle = col; x.fillText(str, tw / 2, y); };
    if (title) { line(title, f1, u + pad * 0.5 + size * 0.62, '#ffe07a'); line(sub, f2, u + pad * 0.5 + size * 1.25 + size2 * 0.62, '#f4ecd8'); }
    else line(sub, f1, th / 2 + u * 0.3, '#f4ecd8');
    cache.set(key, c);
    if (cache.size > 80) { const o = cache.keys().next().value, old = cache.get(o); cache.delete(o); old.width = old.height = 0; }
    return c;
  }

  // Jour et nuit : teinte multipliée sur toute la scène, puis lucioles la nuit.
  drawSky(ctx, game, left, top, z, t) {
    const sky = skyAt(game.clock.dayFrac), m = game.clock.seasonMix;
    // lumière froide de l'hiver, dorée de l'automne (fondue d'une saison à l'autre)
    const A = SEASON_TINT[m.from], B = SEASON_TINT[m.to], k = m.p;
    const r = Math.round(A[0] + (B[0] - A[0]) * k), g = Math.round(A[1] + (B[1] - A[1]) * k), bl = Math.round(A[2] + (B[2] - A[2]) * k);
    const seasonTint = r + g + bl >= 765 ? null : `rgb(${r},${g},${bl})`;
    for (const tint of [seasonTint, sky.tint]) {
      if (!tint) continue;
      ctx.globalCompositeOperation = 'multiply';
      ctx.fillStyle = tint;
      ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
      ctx.globalCompositeOperation = 'source-over';
    }
    this.drawWeather(ctx, game, left, top, z, t);
    if (sky.night > 0.05) {
      // lueur des feux de camp
      ctx.globalCompositeOperation = 'lighter';
      // (un seul dégradé précalculé, redessiné à l'échelle : pas de dégradé neuf par maison)
      const fire = this.glow || (this.glow = makeGlow());
      const w = this.world, W = this.canvas.width, H = this.canvas.height;
      for (const c of game.camps) {
        const sx = ((c.tx - c.ty) * 16 - left) * z, sy = ((c.tx + c.ty + 1) * 8 - w.level(c.tx, c.ty) * 8 - 8 - top) * z;
        if (sx < -300 * z || sy < -300 * z || sx > W + 300 * z || sy > H + 300 * z) continue;
        const r = (34 + Math.sin(t * 9) * 2) * z;
        ctx.globalAlpha = 0.55 * sky.night;
        ctx.drawImage(fire, sx - r, sy - r, r * 2, r * 2);
        // fenêtres éclairées des maisons
        ctx.globalAlpha = 0.35 * sky.night;
        const hr = 20 * z;
        for (const h of c.buildings) {
          const hx = ((h.tx - h.ty) * 16 - left) * z, hy = ((h.tx + h.ty + 1) * 8 - w.level(h.tx, h.ty) * 8 - 6 - top) * z;
          if (hx < -hr || hy < -hr || hx > W + hr || hy > H + hr) continue;
          ctx.drawImage(fire, hx - hr, hy - hr, hr * 2, hr * 2);
        }
      }
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
      // lucioles au-dessus de l'herbe et des forêts (positions fixes dans le monde, qui dérivent)
      ctx.globalCompositeOperation = 'lighter';
      const tx0 = Math.max(0, Math.floor((left / 16 + top / 8) / 2) - 2), ty0 = Math.max(0, Math.floor((top / 8 - left / 16) / 2) - 30);
      let n = 0;
      // cases à lucioles, rangée par rangée (tirées une fois par monde, plus de 4900 tirages par image)
      if (this.fliesW !== w) {
        this.fliesW = w;
        this.flies = [];
        for (let ty = 0; ty < w.h; ty++) {
          const row = [];
          for (let tx = 0; tx < w.w; tx++) if (hash(tx, ty, 501) <= 0.05) row.push(tx, hash(tx, ty, 502) * 6.28);
          this.flies.push(row);
        }
      }
      for (let ty = ty0; ty < Math.min(w.h, ty0 + 70) && n < 60; ty++) {
        const row = this.flies[ty];
        for (let j = 0; j < row.length && n < 60; j += 2) {
          const tx = row[j];
          if (tx < tx0 || tx >= tx0 + 70 || !w.walkable(tx + 0.5, ty + 0.5)) continue;
          const ph = row[j + 1];
          const fx = tx + 0.5 + Math.sin(t * 0.7 + ph) * 0.6, fy = ty + 0.5 + Math.cos(t * 0.5 + ph) * 0.6;
          const sx = ((fx - fy) * 16 - left) * z, sy = ((fx + fy) * 8 - w.level(tx, ty) * 8 - 10 - Math.sin(t * 1.3 + ph) * 4 - top) * z;
          if (sx < 0 || sy < 0 || sx > W || sy > H) continue;
          // (couleurs fixes et transparence par globalAlpha : pas de chaîne « rgba(…) » à lire)
          const a = sky.night * (0.5 + 0.5 * Math.sin(t * 3 + ph));
          ctx.globalAlpha = a * 0.3; ctx.fillStyle = '#c8ff78';
          ctx.fillRect(sx - z * 2.5, sy - z * 2.5, z * 5, z * 5);
          ctx.globalAlpha = a * 0.6; ctx.fillStyle = '#e6ff96';
          ctx.fillRect(sx - z * 1.5, sy - z * 1.5, z * 3, z * 3);
          ctx.globalAlpha = a; ctx.fillStyle = '#ffffd2';
          ctx.fillRect(sx - z * 0.5, sy - z * 0.5, z, z);
          n++;
        }
      }
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    }
  }

  // Flocons de neige l'hiver, feuilles mortes à l'automne, pétales au printemps : des grains
  // accrochés au monde (ils suivent la caméra), qui tombent en dérivant avec le vent.
  // Pendant le fondu des saisons, les deux météos se croisent (la neige gagne, les feuilles cessent).
  drawWeather(ctx, game, left, top, z, t) {
    const m = game.clock.seasonMix;
    if (m.from === m.to) { this.weather(ctx, m.from, 1, left, top, z, t); return; }
    this.weather(ctx, m.from, 1 - m.p, left, top, z, t);
    this.weather(ctx, m.to, m.p, left, top, z, t);
  }

  weather(ctx, season, amount, left, top, z, t) {
    const W = this.canvas.width / z, H = this.canvas.height / z;
    const n = Math.round((season === 3 ? 170 : season === 2 ? 26 : season === 0 ? 22 : 0) * amount * Math.min(1.6, (W * H) / 180000));
    if (!n) return;
    const span = 1024, cols = season === 3 ? ['#ffffff', '#eef4ff', '#dfe8f8'] : season === 2 ? ['#d8752a', '#c84a22', '#e8b43a', '#a85a20'] : ['#ffd6e2', '#fff0f6', '#f6aac4'];
    const fall = season === 3 ? 22 : 14, drift = season === 3 ? 8 : 18, seed = 601 + season;
    // (couleur par couleur : une seule couleur à poser par série de grains)
    for (let ci = 0; ci < cols.length; ci++) for (let i = ci, first = true; i < n; i += cols.length) {
      const h1 = hash(i, 1, seed), h2 = hash(i, 2, seed), h3 = hash(i, 3, seed), sp = 0.6 + h3 * 0.8;
      const wx = h1 * span + t * drift * sp + Math.sin(t * 1.3 + i) * (season === 3 ? 3 : 7);
      const wy = h2 * span + t * fall * sp;
      const x = ((((wx - left) % span) + span) % span), y = ((((wy - top) % span) + span) % span);
      if (x > W || y > H) continue;
      if (first) { ctx.fillStyle = cols[ci]; first = false; }
      const big = season === 3 ? (h3 > 0.75 ? 2 : 1) : (Math.sin(t * 4 + i) > 0 ? 2 : 1); // les feuilles tournoient
      ctx.fillRect(Math.round(x) * z, Math.round(y) * z, big * z, (season === 3 ? big : 1) * z);
    }
  }

  // Ordre de dessin : diagonale par diagonale (x + y), touffes puis unités.
  drawScene(b, game, ix, iy, bw, bh, t) {
    const w = this.world, live = this.live, dead = this.dead;
    live.length = 0;
    dead.length = 0;
    for (const u of game.units) {
      if (u.aboard) continue; // en mer, à bord d'un navire
      const sx = u.sx, sy = u.sy;
      if (sx < ix - 40 || sx > ix + bw + 40 || sy < iy - 20 || sy > iy + bh + 60) continue;
      (u.alive ? live : dead).push(u);
    }
    // les animaux, triés avec les gens
    if (game.animals) for (const a of game.animals) {
      if (a.rider) continue; // monté : dessiné avec son cavalier
      const sx = a.sx, sy = a.sy;
      if (sx < ix - 40 || sx > ix + bw + 40 || sy < iy - 20 || sy > iy + bh + 60) continue;
      (a.alive ? live : dead).push(a);
    }
    // les navires (systems/Navy.js)
    if (game.boats) for (const o of game.boats) {
      const sx = o.sx, sy = o.sy;
      if (sx < ix - 60 || sx > ix + bw + 60 || sy < iy - 20 || sy > iy + bh + 60) continue;
      live.push(o);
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
    for (const u of live) {
      if (u.boat) continue;
      // sprites plats : êtres minuscules, ombre réduite
      const fk = (prefs.flat || (u.type && u.type.flatOnly)) && !u.passengers ? 0.55 : 1;
      if (fk < 1 && prefs.flat && prefs.chibi) continue; // chibis : l'ombre en bloc est dans le sprite
      if (u.animal) { const k = u.shadow * fk; b.drawImage(this.shadow, Math.round(u.sx - 8 * k), Math.round(u.sy - 3 * k), Math.round(16 * k), Math.round(7 * k)); }
      else if (fk < 1) b.drawImage(this.shadow, Math.round(u.sx) - 5, Math.round(u.sy) - 2, 10, 4);
      else b.drawImage(this.shadow, Math.round(u.sx) - 8, Math.round(u.sy) - 3);
    }

    const tufts = bw * bh < CONFIG.GRASS.maxPixels;
    // les objets hauts (arbres) dépassent vers le haut : on commence quelques diagonales plus tôt
    const d0 = Math.max(0, Math.floor(iy / 8) - 2), d1 = Math.min(w.w + w.h - 2, Math.ceil((iy + bh) / 8) + 20);
    let k = 0;
    for (let d = d0; d <= d1; d++) {
      const a = Math.max(0, d - (w.h - 1), Math.floor(((ix - 60) / 16 + d) / 2));
      const z = Math.min(w.w - 1, d, Math.ceil(((ix + bw + 60) / 16 + d) / 2));
      for (let tx = a; tx <= z; tx++) {
        const ty = d - tx;
        if (tufts) this.grass.draw(b, tx, ty, t);
        if (w.obj(tx, ty)) this.drawObject(b, tx, ty, t);
      }
      while (k < live.length && live[k].x + live[k].y < d + 1) this.drawUnit(b, game, live[k++]);
    }
    while (k < live.length) this.drawUnit(b, game, live[k++]);
  }

  // Objet du monde (arbre, rocher…) au centre de sa case, balancé par le vent.
  drawObject(b, tx, ty, t) {
    const o = OBJECTS[this.world.obj(tx, ty)], art = this.seasonArt.get(o.art, this.mix.seasonAt(tx, ty)) || (this.objArt[o.art] = buildingArt(o.art));
    const frames = art[(hash(tx, ty, 77) * OBJ_VARIANTS) | 0];
    const sx = (tx - ty) * 16, sy = (tx + ty + 1) * 8 - this.world.level(tx, ty) * 8;
    let f = 0;
    if (o.fire) f = Math.floor(t * 9) % frames.length; // flammes
    else if (frames.length > 1) {
      this.wind.sample(sx, sy, t, hash(tx, ty, 78) * 6.28);
      f = Math.max(0, Math.min(SWAY - 1, Math.round(this.wind.sway * 0.8 + 1)));
    }
    const s = frames[f];
    b.drawImage(s.img, sx - s.ox, sy - s.oy);
  }

  drawUnit(b, game, u) {
    const flat = prefs.flat || (u.type && u.type.flatOnly);
    const spr = (flat && (prefs.flat && prefs.chibi ? this.chibi : this.flat).forUnit(u)) || game.sprites.forUnit(u);
    // modèle détaillé : le cheval d'abord, le cavalier posé sur la selle
    let lift = 0;
    if (u.mount && u.alive && !flat) {
      const h = game.sprites.forUnit(u.mount);
      drawSprite(b, h, Math.round(u.sx) - h.ox, Math.round(u.sy - u.z) - h.oy, u.flash > 0);
      lift = 9;
    }
    let alpha = 1;
    if (!u.alive) {
      const left = CONFIG.UNITS.corpseTime - u.deadTime;
      if (left < 3) alpha = Math.max(0, left / 3);
    }
    b.globalAlpha = alpha;
    drawSprite(b, spr, Math.round(u.sx) - spr.ox, Math.round(u.sy - u.z) - spr.oy - lift, u.flash > 0);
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
      if ((u.animal || u.boat) && u.hp >= u.maxHp) continue; // un animal, un navire : juste sa vie quand il est blessé
      const headH = headHeightOf(u);
      const x = Math.round(u.sx) - 7, y = Math.round(u.sy - u.z) - headH - 6;
      // étoiles de niveau (1 à 5), toujours visibles
      if (!u.animal && !u.boat && (!zoomedOut || u === game.selected)) {
        // niveaux 1-5 : pastilles dorées ; 6-8 : pastilles rouges (rangs de légende)
        const legend = u.level > 5, n = legend ? u.level - 5 : u.level;
        const x0 = Math.round(u.sx) - Math.round(n * 2.5) + 1;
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
      b.fillStyle = (u.boat && u.kingdom && u.kingdom.color) || (u.home && u.home.kingdom && u.home.kingdom.color) || game.factionColor(u.faction);
      b.fillRect(x, y, wpx, 2);
    }
  }
}

// Halo orangé d'un feu (dégradé radial calculé une fois).
function makeGlow() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,170,70,1)');
  g.addColorStop(1, 'rgba(255,120,40,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, 64, 64);
  return c;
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
