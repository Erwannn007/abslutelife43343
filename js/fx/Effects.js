import { rand, pick } from '../core/rng.js';
import { drawSprite } from '../render/sprites/SpriteCache.js';

// Particules (sang, étincelles, poussière) + textes flottants (dégâts).
// Plafonds : en pleine bataille on garde l'essentiel (les plus anciennes particules cèdent
// la place), et chaque texte n'est dessiné qu'une fois dans un petit canvas réutilisé.
const MAX_PARTS = 1400;
const MAX_TEXTS = 40;
const TEXT_CACHE = 160;

export class Effects {
  constructor() {
    // la police pixel arrive après coup : les textes déjà dessinés avec la police de secours sont oubliés
    if (typeof document !== 'undefined' && document.fonts) document.fonts.addEventListener('loadingdone', () => this.textCache && this.textCache.clear());
    this.parts = [];
    this.texts = [];
    this.rings = [];
    this.ghosts = [];
    this.bolts = [];
    this.scorch = []; // brûlures au sol (foudre)
    this.beams = [];  // rayons de lumière (bénédiction)
    this.flashT = 0;  // éclair blanc sur tout l'écran
  }

  clear() { this.parts.length = 0; this.texts.length = 0; this.rings.length = 0; this.ghosts.length = 0; this.bolts.length = 0; this.scorch.length = 0; this.beams.length = 0; this.flashT = 0; }

  // Onde au sol (ellipse iso en pointillés qui s'étend et s'efface).
  ring(x, y, r, color, life = 0.4) { this.rings.push({ x, y, r, color, life, max: life }); }

  // Image rémanente d'un sprite (ruée du iaijutsu).
  ghost(spr, x, y) { this.ghosts.push({ spr, x, y, life: 0.25, max: 0.25 }); }

  // Éclair (pouvoir de la foudre) : ligne brisée du ciel au point touché, qui clignote.
  bolt(x, y, h = 170, burn = true) {
    const line = (x0, y0, x1, y1, n, wob) => {
      const pts = [[x0, y0]];
      for (let k = 1; k <= n; k++) pts.push(k === n ? [x1, y1] : [x0 + ((x1 - x0) * k) / n + rand(-wob, wob) * (1 - k / (n + 1)), y0 + ((y1 - y0) * k) / n]);
      return pts;
    };
    const pts = line(x + rand(-18, 18), y - h, x, y, 11, 11);
    // deux ou trois branches qui partent du tronc et s'éteignent dans le vide
    const branches = [];
    for (let i = 0, n = 2 + ((Math.random() * 2) | 0); i < n; i++) {
      const f = pts[2 + ((Math.random() * 6) | 0)], dx = rand(16, 34) * (Math.random() < 0.5 ? -1 : 1);
      branches.push(line(f[0], f[1], f[0] + dx, f[1] + rand(18, 40), 4, 6));
    }
    this.bolts.push({ pts, branches, life: 0.5, max: 0.5 });
    this.flashT = Math.max(this.flashT, 0.14);
    if (burn) {
      this.scorch.push({ x, y, seed: (Math.random() * 1e6) | 0, life: 8, max: 8 });
      if (this.scorch.length > 24) this.scorch.shift();
    }
  }

  // Rayon de lumière qui tombe du ciel (bénédiction) : colonne à deux tons qui s'élargit puis
  // s'efface, avec des grains d'or qui montent.
  beam(x, y, h = 150, color = '#ffe07a', light = '#fff6d8') {
    this.beams.push({ x, y, h, color, light, life: 1.1, max: 1.1 });
    this.sparkle(x, y, [color, light, '#ffffff'], 18);
  }

  // Étincelles qui montent (soin, montée de niveau…).
  sparkle(x, y, colors, n = 12) {
    for (let i = 0; i < n; i++) {
      const a = rand(0, Math.PI * 2), r = rand(2, 8);
      this.parts.push({
        x: x + Math.cos(a) * r, y: y + Math.sin(a) * r * 0.5, z: rand(0, 18), vx: 0, vy: 0, vz: rand(20, 45),
        life: rand(0.5, 0.9), max: 0.9, color: pick(colors), size: 1, stain: false, g: -10,
      });
    }
  }

  // Petit cœur de pixels qui monte (amour, mariage) : chaque pixel est une particule,
  // toutes avec le même mouvement pour garder la forme.
  heart(x, y, color = '#ec5a7a', z = 26) {
    const rows = ['.#.#.', '#####', '.###.', '..#..'];
    const vz = rand(14, 20), dx = rand(-4, 4), life = rand(1.1, 1.4);
    rows.forEach((r, j) => [...r].forEach((ch, i) => {
      if (ch !== '#') return;
      this.parts.push({ x: x + dx + i - 2, y, z: z - j, vx: 0, vy: 0, vz, life, max: life, color: j === 0 || (j === 1 && i === 1) ? '#ffc0d0' : color, size: 1, stain: false, g: 0 });
    }));
  }

  // Éclats qui sautent (copeaux de bois, éclats de pierre, baies…).
  bits(x, y, colors, n = 6) {
    for (let i = 0; i < n; i++) {
      this.parts.push({
        x: x + rand(-4, 4), y: y + rand(-2, 2), z: rand(4, 12), vx: rand(-22, 22), vy: rand(-8, 8), vz: rand(20, 60),
        life: rand(0.4, 0.8), max: 0.8, color: pick(colors), size: 1, stain: false, g: 220,
      });
    }
  }

  // Nuage de fumée (pas de l'ombre).
  smoke(x, y) {
    for (let i = 0; i < 16; i++) {
      this.parts.push({
        x: x + rand(-6, 6), y: y + rand(-3, 3), z: rand(0, 22), vx: rand(-12, 12), vy: rand(-4, 4), vz: rand(4, 18),
        life: rand(0.4, 0.8), max: 0.8, color: pick(['#2a2438', '#45405a', '#6a6480', '#1a1424']), size: 2, stain: false, g: -6,
      });
    }
  }

  // Braise d'aura (fureur, rage).
  ember(x, y, color) {
    this.parts.push({
      x: x + rand(-6, 6), y: y + rand(-2, 2), z: rand(0, 16), vx: rand(-4, 4), vy: 0, vz: rand(15, 35),
      life: rand(0.3, 0.6), max: 0.6, color, size: 1, stain: false, g: -20,
    });
  }

  // Montée de niveau : anneau doré + étincelles qui montent.
  levelUp(x, y) {
    this.ring(x, y, 26, '#ffe07a', 0.7);
    this.ring(x, y, 16, '#fff6d8', 0.5);
    for (let i = 0; i < 22; i++) {
      const a = rand(0, Math.PI * 2), r = rand(4, 11);
      this.parts.push({
        x: x + Math.cos(a) * r, y: y + Math.sin(a) * r * 0.5, z: rand(0, 20), vx: 0, vy: 0, vz: rand(25, 55),
        life: rand(0.6, 1.1), max: 1.1, color: pick(['#ffe07a', '#fff6d8', '#e0b23a', '#ffffff']), size: 1, stain: false, g: -10,
      });
    }
  }

  blood(x, y, nx, ny, n = 8) {
    for (let i = 0; i < n; i++) {
      this.parts.push({
        x, y, z: rand(10, 18),
        vx: nx * rand(15, 55) + rand(-18, 18), vy: ny * rand(15, 55) + rand(-18, 18), vz: rand(20, 75),
        life: rand(2.5, 5), max: 5, color: pick(['#b3131b', '#8a0d14', '#d8202a', '#6e0a10']),
        size: Math.random() < 0.25 ? 2 : 1, stain: true, g: 260,
      });
    }
  }

  sparks(x, y, n = 8) {
    for (let i = 0; i < n; i++) {
      this.parts.push({
        x, y, z: 0, vx: rand(-60, 60), vy: rand(-60, 60) * 0.5, vz: rand(10, 60),
        life: rand(0.2, 0.45), max: 0.45, color: pick(['#fff6c4', '#ffd34a', '#ffffff']),
        size: 1, stain: false, g: 200,
      });
    }
  }

  dust(x, y, n = 6) {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + rand(-0.3, 0.3);
      this.parts.push({
        x: x + Math.cos(a) * 3, y: y + Math.sin(a) * 1.5, z: 1,
        vx: Math.cos(a) * rand(18, 34), vy: Math.sin(a) * rand(8, 16), vz: rand(10, 28),
        life: rand(0.35, 0.6), max: 0.6, color: pick(['#a6cf7d', '#cfe6a8', '#8dbb67']),
        size: 1, stain: false, g: 90,
      });
    }
  }

  text(x, y, str, color, big = false) {
    if (this.texts.length >= MAX_TEXTS) {
      // trop de textes : le plus vieux petit texte cède sa place (les grands annoncent un événement)
      let k = -1;
      for (let i = 0; i < this.texts.length; i++) if (!this.texts[i].big && (k < 0 || this.texts[i].life < this.texts[k].life)) k = i;
      if (k < 0 && !big) return;
      if (k >= 0) { this.texts[k] = this.texts[this.texts.length - 1]; this.texts.pop(); }
    }
    this.texts.push({ x: x + rand(-3, 3), y, str, color, big, life: big ? 1.1 : 0.85, max: big ? 1.1 : 0.85 });
  }

  update(dt) {
    const P = this.parts;
    if (P.length > MAX_PARTS) P.splice(0, P.length - MAX_PARTS); // les plus anciennes s'en vont
    for (let i = P.length - 1; i >= 0; i--) {
      const p = P[i];
      p.life -= dt;
      if (p.life <= 0) { P[i] = P[P.length - 1]; P.pop(); continue; }
      if (p.z > 0 || p.vz > 0 || p.g < 0) {
        p.vz -= p.g * dt;
        p.z += p.vz * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        if (p.z <= 0) {
          p.z = 0;
          if (p.stain) { p.vx = p.vy = p.vz = 0; }
          else { p.vz = 0; p.vx *= 0.3; p.vy *= 0.3; }
        }
      }
    }
    for (let i = this.rings.length - 1; i >= 0; i--) if ((this.rings[i].life -= dt) <= 0) this.rings.splice(i, 1);
    for (let i = this.ghosts.length - 1; i >= 0; i--) if ((this.ghosts[i].life -= dt) <= 0) this.ghosts.splice(i, 1);
    for (let i = this.bolts.length - 1; i >= 0; i--) if ((this.bolts[i].life -= dt) <= 0) this.bolts.splice(i, 1);
    for (let i = this.scorch.length - 1; i >= 0; i--) if ((this.scorch[i].life -= dt) <= 0) this.scorch.splice(i, 1);
    for (let i = this.beams.length - 1; i >= 0; i--) if ((this.beams[i].life -= dt) <= 0) this.beams.splice(i, 1);
    if (this.flashT > 0) this.flashT = Math.max(0, this.flashT - dt);
    const T = this.texts;
    for (let i = T.length - 1; i >= 0; i--) {
      const t = T[i];
      t.life -= dt;
      t.y -= 16 * dt;
      if (t.life <= 0) { T[i] = T[T.length - 1]; T.pop(); }
    }
  }

  // sous la scène (les êtres et les arbres passent devant)
  drawGround(b) {
    // brûlures de la foudre : tache iso tramée (deux tons de terre brûlée) qui s'efface
    for (const sc of this.scorch) {
      b.globalAlpha = Math.min(1, sc.life / 2) * 0.8;
      for (let dy = -5; dy <= 5; dy++) for (let dx = -11; dx <= 11; dx++) {
        const d = (dx * dx) / 121 + (dy * dy) / 25;
        let h = Math.imul(sc.seed ^ Math.imul(dx + 64, 374761393) ^ Math.imul(dy + 64, 668265263), 1274126177);
        h = ((h ^ (h >>> 15)) >>> 0) / 4294967296;
        if (d > 1 || h < d * 0.9) continue;
        b.fillStyle = d < 0.35 && h > 0.4 ? '#1c140e' : '#3a2a1c';
        b.fillRect(Math.round(sc.x) + dx, Math.round(sc.y) + dy, 1, 1);
      }
    }
    b.globalAlpha = 1;
  }

  drawWorld(b) {
    for (const gh of this.ghosts) {
      b.globalAlpha = (gh.life / gh.max) * 0.45;
      drawSprite(b, gh.spr, Math.round(gh.x) - gh.spr.ox, Math.round(gh.y) - gh.spr.oy);
    }
    for (const r of this.rings) {
      const k = 1 - r.life / r.max, rad = r.r * (0.25 + 0.75 * k);
      b.globalAlpha = Math.min(1, (r.life / r.max) * 1.6);
      b.fillStyle = r.color;
      const n = Math.max(12, Math.round(rad * 1.2));
      for (let i = 0; i < n; i++) {
        if (i % 3 === 2) continue; // pointillés
        const a = (i / n) * Math.PI * 2;
        b.fillRect(Math.round(r.x + Math.cos(a) * rad), Math.round(r.y + Math.sin(a) * rad * 0.5), 1, 1);
      }
    }
    for (const be of this.beams) {
      const k = be.life / be.max, grow = Math.min(1, (1 - k) * 6), w = Math.max(1, Math.round(10 * grow * (0.6 + 0.4 * k)));
      const x0 = Math.round(be.x - w / 2), top = Math.round(be.y - be.h);
      b.globalAlpha = Math.min(1, k * 1.5) * 0.45;
      b.fillStyle = be.color;
      b.fillRect(x0 - 2, top, w + 4, be.h);
      b.globalAlpha = Math.min(1, k * 1.5) * 0.85;
      b.fillStyle = be.light;
      b.fillRect(x0 + 1, top, Math.max(1, w - 2), be.h);
      // tache de lumière au sol
      b.fillRect(x0 - 4, Math.round(be.y) - 1, w + 8, 3);
    }
    for (const bo of this.bolts) {
      const k = bo.life / bo.max;
      if (k < 0.55 && ((k * 24) | 0) % 2) continue; // clignote en s'éteignant
      b.globalAlpha = k > 0.7 ? 0.55 : 0.3;
      this.zigzag(b, bo.pts, 7, '#3d62a0'); // halo
      b.globalAlpha = 1;
      this.zigzag(b, bo.pts, 4, '#6fa8e8');
      for (const br of bo.branches) { this.zigzag(b, br, 2, '#6fa8e8'); this.zigzag(b, br, 1, '#e6f4ff'); }
      this.zigzag(b, bo.pts, 2, '#ffffff');
      // éclat au point d'impact
      if (k > 0.6) {
        const [x, y] = bo.pts[bo.pts.length - 1];
        b.fillStyle = '#b4d8ff'; b.fillRect(x - 7, y - 2, 15, 4); b.fillRect(x - 3, y - 4, 7, 8);
        b.fillStyle = '#ffffff'; b.fillRect(x - 4, y - 1, 9, 2); b.fillRect(x - 1, y - 3, 3, 6);
      }
    }
    for (const p of this.parts) {
      b.globalAlpha = p.stain && p.z === 0 ? Math.min(1, p.life / 1.5) * 0.85 : Math.min(1, (p.life / p.max) * 2);
      b.fillStyle = p.color;
      b.fillRect(Math.round(p.x), Math.round(p.y - p.z), p.size, p.size);
    }
    b.globalAlpha = 1;
  }

  // Ligne brisée en pixels pleins (sans anti-aliasing), épaisseur w.
  zigzag(b, pts, w, color) {
    b.fillStyle = color;
    const o = (w - 1) >> 1;
    for (let i = 1; i < pts.length; i++) {
      const [x0, y0] = pts[i - 1], [x1, y1] = pts[i], n = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))));
      for (let j = 0; j <= n; j++) b.fillRect(Math.round(x0 + ((x1 - x0) * j) / n) - o, Math.round(y0 + ((y1 - y0) * j) / n), w, 1);
    }
  }

  drawScreen(ctx, toScreen, z, dpr) {
    const W = ctx.canvas.width, H = ctx.canvas.height;
    if (this.flashT > 0) {
      ctx.globalAlpha = (this.flashT / 0.14) * 0.35;
      ctx.fillStyle = '#e6f4ff';
      ctx.fillRect(0, 0, W, H);
      ctx.globalAlpha = 1;
    }
    if (!this.texts.length) return;
    for (const t of this.texts) {
      const [sx, sy] = toScreen(t.x, t.y);
      if (sx < -200 || sy < -60 || sx > W + 200 || sy > H + 60) continue;
      const size = Math.round(Math.min(Math.max(z * 3, 11 * dpr), 18 * dpr) * (t.big ? 1.35 : 1));
      const c = this.textImage(t.str, t.color, size);
      ctx.globalAlpha = Math.min(1, (t.life / t.max) * 2.5);
      ctx.drawImage(c, Math.round(sx - c.width / 2), Math.round(sy - c.height / 2));
    }
    ctx.globalAlpha = 1;
  }

  // Texte avec son contour, dessiné une fois puis gardé (LRU borné, mémoire rendue).
  textImage(str, color, size) {
    const key = `${size}|${color}|${str}`;
    const cache = this.textCache || (this.textCache = new Map());
    let c = cache.get(key);
    if (c) { cache.delete(key); cache.set(key, c); return c; }
    const lw = Math.max(2, size * 0.28), font = `700 ${size}px Silkscreen, monospace`;
    c = document.createElement('canvas');
    let x = c.getContext('2d');
    x.font = font;
    c.width = Math.ceil(x.measureText(str).width + lw * 2 + 4);
    c.height = Math.ceil(size * 1.3 + lw * 2);
    x = c.getContext('2d');
    x.font = font;
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.lineJoin = 'round';
    x.lineWidth = lw;
    x.strokeStyle = '#1a1320';
    x.strokeText(str, c.width / 2, c.height / 2);
    x.fillStyle = color;
    x.fillText(str, c.width / 2, c.height / 2);
    cache.set(key, c);
    if (cache.size > TEXT_CACHE) {
      const k = cache.keys().next().value, old = cache.get(k);
      cache.delete(k);
      old.width = old.height = 0; // mémoire rendue (iPhone)
    }
    return c;
  }
}
