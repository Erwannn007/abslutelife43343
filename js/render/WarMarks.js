import { makeBuffer, outlineBuffer } from './raster.js';

// Marques de guerre façon WorldBox, dessinées à l'écran (taille fixe, lisibles de très loin) :
// - une flèche en chevrons, couleur du royaume, de chaque armée en campagne vers sa cible,
//   avec un écusson (épées croisées + nombre de guerriers) sur l'armée ;
// - chasses aux esclaves : flèche plus fine avec une chaîne ;
// - village assiégé : flammes et anneau rouge qui bat ;
// - mêlées : épées croisées sur fond d'éclat rouge, tenues 2 s après le dernier coup ;
// - vue de carte : fil pointillé rouge entre les capitales en guerre ;
// - hors de l'écran : flèches au bord (sièges, grandes mêlées, armées en marche), à toutes les
//   distances de zoom sauf la vue de carte ; les toucher fait glisser la caméra (`edgeAt`).
// Pixel art : tout est fait de blocs (aucun trait lissé), contour sombre.

const PAL = {
  w: [223, 229, 238], s: [154, 163, 180], d: [98, 107, 124], g: [224, 178, 58], y: [255, 224, 122],
  b: [110, 68, 36], r: [196, 40, 56], R: [236, 90, 94], o: [255, 150, 50], f: [255, 224, 122], k: [138, 22, 38],
  c: [154, 163, 180], C: [98, 107, 124],
};
const ART = {
  swords: [
    'w.........w',
    'ws.......sw',
    '.ws.....sw.',
    '..ws...sw..',
    '...ws.sw...',
    '....wsw....',
    '...gswsg...',
    '..g.sg.sg..',
    '.bb.g...bb.',
    'bb.......bb',
    'b.........b',
  ],
  flame0: [
    '....r....',
    '...rr..r.',
    '..rRr.rr.',
    '.rRoRrRr.',
    '.rRooRRr.',
    'rRofyoRRr',
    'rRoyfyoRr',
    'rRofffoRr',
    '.rRoyoRr.',
    '..rrrrr..',
  ],
  flame1: [
    '..r......',
    '..rr..r..',
    '.rRr.rRr.',
    '.rRRrRor.',
    'rRooRooRr',
    'rRoyoyoRr',
    'rRofyfoRr',
    'rRoyffoRr',
    '.rRoyoRr.',
    '..rrrrr..',
  ],
  chain: [
    '.cc......',
    'c..c.....',
    'c..Ccc...',
    '.cCc..c..',
    '...c..Ccc',
    '....cCc..c',
    '......c..c',
    '.......cc.',
  ],
};

function bake(name) {
  const rows = ART[name], w = Math.max(...rows.map((r) => r.length)) + 2, h = rows.length + 2, b = makeBuffer(w, h);
  rows.forEach((row, y) => [...row].forEach((ch, x) => { if (PAL[ch]) b.set(x + 1, y + 1, PAL[ch]); }));
  outlineBuffer(b, 0.28);
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  c.getContext('2d').putImageData(new ImageData(b.data, w, h), 0, 0);
  return c;
}

const BATTLE_CELL = 6;   // cases : regroupement des mêlées
const BATTLE_HOLD = 2;   // secondes : une mêlée reste marquée après le dernier coup
// Flèches de bord : zone libre de l'écran (px CSS : HUD en haut, barre d'outils en bas)
const EDGE = { top: 70, bottom: 160, side: 20 };
const EDGE_MAX = 7;        // flèches au plus
const EDGE_BATTLE = 3;     // combattants pour signaler une mêlée
const EDGE_ARMY = 3;       // guerriers pour signaler une armée en marche

export class WarMarks {
  constructor() {
    this.icons = null;
    this.battles = new Map(); // cellule → { x, y, n, seen }
    this.scanT = 0;
    this.edges = [];   // flèches de bord dessinées : { x, y, r (px du canvas), wx, wy (pixels iso) }
    this.camps = [];   // campagnes (gardées entre deux relevés quand les marques sont effacées)
  }

  icon(name) {
    if (!this.icons) this.icons = {};
    return this.icons[name] || (this.icons[name] = bake(name));
  }

  // Royaumes actuellement en guerre (pour l'icône sur les fanions).
  warring(game) {
    const out = new Set(), D = game.diplomacy;
    if (!D) return out;
    for (const r of D.rels.values()) if (r.state === 'war' && !r.a.fallen && !r.b.fallen) { out.add(r.a); out.add(r.b); }
    return out;
  }

  // Mêlées : individus aux prises avec un ennemi d'un autre royaume, regroupés par cellules.
  scan(game, now) {
    const kOf = (u) => (u.home && u.home.kingdom) || u.faction;
    for (const u of game.units) {
      const t = u.target;
      if (!u.alive || u.aboard || !t || !t.alive || !t.home || kOf(t) === kOf(u)) continue;
      if (Math.abs(t.x - u.x) > 3 || Math.abs(t.y - u.y) > 3) continue;
      const key = Math.floor(u.x / BATTLE_CELL) * 4096 + Math.floor(u.y / BATTLE_CELL);
      let b = this.battles.get(key);
      if (!b) this.battles.set(key, (b = { sx: 0, sy: 0, n: 0, x: 0, y: 0, cnt: 0, seen: now, scan: -1 }));
      if (b.scan !== now) { b.scan = now; b.sx = 0; b.sy = 0; b.n = 0; }
      b.sx += u.sx; b.sy += u.sy; b.n++;
      b.seen = now;
    }
    for (const [key, b] of this.battles) {
      if (b.scan === now) { b.x = b.sx / b.n; b.y = b.sy / b.n; b.cnt = b.n; }
      if (now - b.seen > BATTLE_HOLD) this.battles.delete(key);
    }
  }

  // Campagnes en cours : armée (centre des guerriers à terre ou de leurs navires) et cible.
  campaigns(game) {
    const m = new Map();
    for (const u of game.units) {
      const r = u.raid;
      if (!u.alive || !r || r.over || !r.target || r.target.dead) continue;
      let e = m.get(r);
      if (!e) m.set(r, (e = { r, x: 0, y: 0, n: 0 }));
      const p = u.aboard || u;
      e.x += p.sx; e.y += p.sy; e.n++;
    }
    return [...m.values()].map((e) => ({ ...e, x: e.x / e.n, y: e.y / e.n }));
  }

  // left, top : coin haut gauche (pixels de jeu) ; z : pixels écran par pixel de jeu.
  draw(ctx, game, world, left, top, z, dpr, overview) {
    this.edges.length = 0;
    if (!game.diplomacy) return;
    const now = game.time || 0;
    // proche : on voit déjà la bataille, les marques s'effacent
    const tile = (z * 32) / dpr;
    const fade = overview ? 1 : Math.max(0, Math.min(1, (64 - tile) / 36));
    const fresh = now - this.scanT > 0.3 || now < this.scanT;
    if (fresh) { this.scanT = now; this.scan(game, now); }
    const u = Math.max(2, Math.round(dpr * 1.5)); // un bloc de pixel art à l'écran
    const W = ctx.canvas.width, H = ctx.canvas.height;
    const S = (x, y) => [(x - left) * z, (y - top) * z];
    const P = (c) => S((c.tx - c.ty) * 16, (c.tx + c.ty + 1) * 8 - world.level(c.tx, c.ty) * 8);
    const pulse = 0.5 + 0.5 * Math.sin(performance.now() / 180);
    // campagnes : à chaque image quand les marques se voient, sinon au rythme des relevés
    if (fade > 0.02 || fresh) this.camps = this.campaigns(game);
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    if (!overview) this.drawEdges(ctx, world, left, top, z, dpr, u, W, H, pulse);
    if (fade <= 0.02) { ctx.restore(); return; }
    ctx.globalAlpha = fade;

    // fils rouges entre capitales en guerre (vue de carte)
    if (overview) {
      for (const r of game.diplomacy.rels.values()) {
        if (r.state !== 'war' || r.a.fallen || r.b.fallen || !r.a.capital || !r.b.capital || r.a.capital.dead || r.b.capital.dead) continue;
        const [x0, y0] = P(r.a.capital), [x1, y1] = P(r.b.capital);
        this.line(ctx, x0, y0, x1, y1, u, 1, '#c42838', '#2a0a0e', 0, 0.55, W, H, 3, 3);
      }
    }

    // flèches des campagnes
    const camps = this.camps;
    for (const e of camps) {
      const r = e.r, war = r.kind === 'war' || r.kind === 'pillage', k = r.kind === 'war' ? r.k : r.from && r.from.kingdom; // raid viking : comme une armée
      const col = (k && k.color) || '#c42838';
      const [ax, ay] = S(e.x, e.y), [tx, ty] = P(r.target);
      const d = Math.hypot(tx - ax, ty - ay), gap = 14 * u;
      if (d > gap * 2) {
        const f0 = (8 * u) / d, f1 = 1 - gap / d;
        const x0 = ax + (tx - ax) * f0, y0 = ay + (ty - ay) * f0, x1 = ax + (tx - ax) * f1, y1 = ay + (ty - ay) * f1;
        this.line(ctx, x0, y0, x1, y1, u, war ? 2 : 1, col, '#1c140e', performance.now() / 1000 * (war ? 10 : 7), 1, W, H, 4, 2);
        this.head(ctx, x1, y1, (tx - ax) / d, (ty - ay) / d, u, war ? 1 : 0.7, col);
      }
      if (war) this.badge(ctx, ax, ay - 10 * u, u, k, e.n, W, H);
      else this.stamp(ctx, this.icon('chain'), ax, ay - 8 * u, u, W, H);
    }

    // villages assiégés : anneau rouge qui bat + flammes
    const hit = new Set();
    const sacked = new Set(); // pillé par les Vikings : flammes comme pendant un siège
    for (const e of camps) if (e.r.kind === 'war' || e.r.kind === 'pillage') { hit.add(e.r.target); if (e.r.sacked) sacked.add(e.r.target); }
    for (const c of hit) {
      if (c.dead) continue;
      const [cx, cy] = P(c);
      if (cx < -80 || cy < -80 || cx > W + 80 || cy > H + 80) continue;
      const R = Math.max(10 * u, c.radius * 16 * z), on = c.siege || sacked.has(c);
      ctx.globalAlpha = fade * (on ? 0.6 + 0.4 * pulse : 0.45 + 0.3 * pulse);
      this.ring(ctx, cx, cy, R, R / 2, u, on ? '#ec5a5e' : '#c42838');
      ctx.globalAlpha = fade;
      if (on) this.stamp(ctx, this.icon(Math.floor(performance.now() / 160) % 2 ? 'flame1' : 'flame0'), cx, cy - R / 2 - 2 * u, u, W, H);
    }

    // mêlées
    for (const b of this.battles.values()) {
      if (!b.cnt) continue;
      const [bx, by] = S(b.x, b.y);
      if (bx < -60 || by < -60 || bx > W + 60 || by > H + 60) continue;
      const big = b.cnt >= 6, s = big ? u + Math.max(1, u >> 1) : u;
      ctx.globalAlpha = fade * (0.35 + 0.35 * pulse);
      this.burst(ctx, bx, by - 6 * s, (big ? 10 : 8) * s, u);
      ctx.globalAlpha = fade;
      this.stamp(ctx, this.icon('swords'), bx, by - 6 * s, s, W, H);
    }
    ctx.restore();
  }

  // ---- flèches au bord de l'écran : ce qui se passe hors du champ
  drawEdges(ctx, world, left, top, z, dpr, u, W, H, pulse) {
    const S = (x, y) => [(x - left) * z, (y - top) * z];
    const iso = (c) => [(c.tx - c.ty) * 16, (c.tx + c.ty + 1) * 8 - world.level(c.tx, c.ty) * 8];
    const x0 = EDGE.side * dpr, x1 = W - EDGE.side * dpr, y0 = EDGE.top * dpr, y1 = H - EDGE.bottom * dpr;
    if (x1 - x0 < 60 || y1 - y0 < 60) return;
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    const cand = [];
    // sièges et villages mis à sac
    const seen = new Set();
    for (const e of this.camps) {
      const r = e.r, c = r.target;
      if ((r.kind !== 'war' && r.kind !== 'pillage') || c.dead || seen.has(c) || !(c.siege || r.sacked)) continue;
      seen.add(c);
      const [wx, wy] = iso(c);
      cand.push({ kind: 'siege', wx, wy, pri: 300 });
    }
    // grandes mêlées
    for (const b of this.battles.values()) if (b.cnt >= EDGE_BATTLE) cand.push({ kind: 'battle', wx: b.x, wy: b.y, pri: 200 + b.cnt, big: b.cnt >= 6 });
    // armées en marche
    for (const e of this.camps) {
      if ((e.r.kind !== 'war' && e.r.kind !== 'pillage') || e.n < EDGE_ARMY) continue;
      const k = e.r.kind === 'war' ? e.r.k : e.r.from && e.r.from.kingdom;
      cand.push({ kind: 'army', wx: e.x, wy: e.y, pri: 100 + e.n, k, n: e.n });
    }
    if (!cand.length) return;
    cand.sort((a, b) => b.pri - a.pri);
    u += Math.max(1, u >> 1); // plus gros que les marques sur la carte : il faut les toucher du doigt
    const min = 24 * u, R = 12 * u;
    for (const c of cand) {
      const [sx, sy] = S(c.wx, c.wy);
      if (sx > x0 && sx < x1 && sy > y0 && sy < y1) continue; // à l'écran
      // point du bord sur la droite centre → cible
      const dx = sx - cx, dy = sy - cy;
      const t = Math.min(dx ? ((dx > 0 ? x1 : x0) - cx) / dx : Infinity, dy ? ((dy > 0 ? y1 : y0) - cy) / dy : Infinity);
      const d = Math.hypot(dx, dy), ux = dx / d, uy = dy / d;
      const ex = cx + dx * t - ux * R, ey = cy + dy * t - uy * R; // le centre de la plaque, en retrait du bord
      if (this.edges.some((o) => Math.abs(o.x - ex) < min && Math.abs(o.y - ey) < min)) continue;
      this.edges.push({ x: ex, y: ey, r: R + 6 * u, wx: c.wx, wy: c.wy });
      this.edgeMark(ctx, c, ex, ey, ux, uy, u, W, H, pulse);
      if (this.edges.length >= EDGE_MAX) break;
    }
  }

  // une flèche de bord : plaque (icône) + pointe vers la cible
  edgeMark(ctx, c, x, y, ux, uy, u, W, H, pulse) {
    const col = c.kind === 'army' ? (c.k && c.k.color) || '#c42838' : c.kind === 'siege' ? '#ff9632' : '#ec5a5e';
    const bob = Math.round(pulse * 2) * u; // la pointe bat vers le bord
    this.head(ctx, x + ux * (10 * u + bob), y + uy * (10 * u + bob), ux, uy, u, 1.1, col);
    if (c.kind === 'army') { this.badge(ctx, x, y, u, c.k, c.n, W, H); return; }
    // plaque sombre en losange, puis l'icône
    // (plaque et éclat dessinés une fois par taille, puis recopiés)
    const P = this.plate(u), o = P.half, px = Math.round(x / u) * u - o, py = Math.round(y / u) * u - o;
    ctx.drawImage(P.plate, px, py);
    const a0 = ctx.globalAlpha;
    ctx.globalAlpha = a0 * (0.55 + 0.45 * pulse);
    ctx.drawImage(P.burst, px, py);
    ctx.globalAlpha = a0;
    if (c.kind === 'siege') this.stamp(ctx, this.icon(Math.floor(performance.now() / 160) % 2 ? 'flame1' : 'flame0'), x, y - u, u, W, H);
    else this.stamp(ctx, this.icon('swords'), x, y, u, W, H);
  }

  plate(u) {
    const M = this.plates || (this.plates = new Map());
    let P = M.get(u);
    if (P) return P;
    const r = 8 * u, half = r + 2 * u, mk = () => { const c = document.createElement('canvas'); c.width = c.height = half * 2 + u; return c; };
    const plate = mk(), burst = mk(), a = plate.getContext('2d');
    a.fillStyle = '#1c140e';
    for (let yy = -r - u; yy <= r + u; yy += u) {
      const w = r + u - Math.abs(yy);
      a.fillRect(Math.round((half - w) / u) * u, Math.round((half + yy) / u) * u, Math.round((w * 2) / u) * u + u, u);
    }
    this.burst(burst.getContext('2d'), half, half, r, u);
    M.set(u, (P = { plate, burst, half }));
    return P;
  }

  // flèche de bord sous le point (px CSS) ou null : { wx, wy } en pixels iso
  edgeAt(px, py, dpr) {
    const x = px * dpr, y = py * dpr;
    let best = null, bd = Infinity;
    for (const e of this.edges) {
      const d = Math.hypot(e.x - x, e.y - y);
      if (d < e.r && d < bd) { bd = d; best = e; }
    }
    return best;
  }

  // icône centrée en (x, y), agrandie d'un facteur entier
  stamp(ctx, img, x, y, s, W, H) {
    const w = img.width * s, h = img.height * s;
    if (x + w < 0 || y + h < 0 || x - w > W || y - h > H) return;
    ctx.drawImage(img, Math.round(x - w / 2), Math.round(y - h / 2), w, h);
  }

  // trait en blocs (épaisseur n blocs), pointillé qui avance avec la phase
  line(ctx, x0, y0, x1, y1, u, n, col, dark, phase, alpha, W, H, on, off) {
    const d = Math.hypot(x1 - x0, y1 - y0), steps = Math.floor(d / u);
    if (!steps) return;
    const a0 = ctx.globalAlpha;
    ctx.globalAlpha = a0 * alpha;
    const per = on + off, sh = ((phase % per) + per) % per;
    for (const pass of [0, 1]) {
      ctx.fillStyle = pass ? col : dark;
      const sz = (n + (pass ? 0 : 2)) * u, o = pass ? 0 : u;
      for (let i = 0; i <= steps; i++) {
        if ((((i - sh) % per) + per) % per >= on) continue;
        const f = i / steps, x = Math.round(x0 + (x1 - x0) * f - (n * u) / 2) - o, y = Math.round(y0 + (y1 - y0) * f - (n * u) / 2) - o;
        if (x < -sz || y < -sz || x > W || y > H) continue;
        ctx.fillRect(x, y, sz, sz);
      }
    }
    ctx.globalAlpha = a0;
  }

  // pointe de flèche : dessinée une fois par direction (64 directions), taille et couleur, puis
  // recopiée (des centaines de blocs par pointe, à chaque image, coûtaient un tiers du rendu)
  head(ctx, x, y, dx, dy, u, k, col) {
    const N = 64, ai = ((Math.round((Math.atan2(dy, dx) / (Math.PI * 2)) * N) % N) + N) % N;
    const key = `${ai}|${u}|${k}|${col}`;
    let H = this.heads || (this.heads = new Map()), c = H.get(key);
    if (!c) {
      const a = (ai / N) * Math.PI * 2, L = 7 * u * k, half = Math.ceil((L + 3 * u) / u) * u;
      c = document.createElement('canvas');
      c.width = c.height = half * 2;
      // même grille de blocs qu'à l'écran : la pointe est dessinée autour du centre du canevas
      this.headBlocks(c.getContext('2d'), half, half, Math.cos(a), Math.sin(a), u, k, col);
      H.set(key, c);
      if (H.size > 160) { const o = H.keys().next().value, old = H.get(o); H.delete(o); old.width = old.height = 0; }
    }
    const half = c.width / 2;
    ctx.drawImage(c, Math.round((x - half) / u) * u, Math.round((y - half) / u) * u);
  }

  // pointe de flèche pleine (blocs), contour sombre
  headBlocks(ctx, x, y, dx, dy, u, k, col) {
    const L = 7 * u * k, Wd = 5 * u * k, nx = -dy, ny = dx;
    const tip = [x + dx * L, y + dy * L], a = [x + nx * Wd, y + ny * Wd], b = [x - nx * Wd, y - ny * Wd];
    const minX = Math.min(tip[0], a[0], b[0]) - 2 * u, maxX = Math.max(tip[0], a[0], b[0]) + 2 * u;
    const minY = Math.min(tip[1], a[1], b[1]) - 2 * u, maxY = Math.max(tip[1], a[1], b[1]) + 2 * u;
    const side = (p, q, px, py) => (q[0] - p[0]) * (py - p[1]) - (q[1] - p[1]) * (px - p[0]);
    const inside = (px, py, g) => {
      const s1 = side(tip, a, px, py), s2 = side(a, b, px, py), s3 = side(b, tip, px, py);
      const e = g * u * L; // marge pour le contour
      return (s1 >= -e && s2 >= -e && s3 >= -e) || (s1 <= e && s2 <= e && s3 <= e);
    };
    for (const pass of [0, 1]) {
      ctx.fillStyle = pass ? col : '#1c140e';
      for (let py = Math.floor(minY / u) * u; py <= maxY; py += u) for (let px = Math.floor(minX / u) * u; px <= maxX; px += u) {
        if (inside(px + u / 2, py + u / 2, pass ? 0 : 1.1)) ctx.fillRect(px, py, u, u);
      }
    }
  }

  // anneau iso (ellipse 2:1) en blocs
  ring(ctx, cx, cy, rx, ry, u, col) {
    const n = Math.max(16, Math.round((rx * 2 * Math.PI) / (u * 1.5)));
    for (const pass of [0, 1]) {
      ctx.fillStyle = pass ? col : '#2a0a0e';
      const s = pass ? u : u * 2, o = pass ? 0 : u / 2;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        ctx.fillRect(Math.round((cx + Math.cos(a) * rx) / u) * u - o, Math.round((cy + Math.sin(a) * ry) / u) * u - o, s, s);
      }
    }
  }

  // éclat rouge derrière les épées d'une mêlée (losange en blocs)
  burst(ctx, cx, cy, r, u) {
    ctx.fillStyle = '#c42838';
    for (let y = -r; y <= r; y += u) {
      const w = r - Math.abs(y);
      ctx.fillRect(Math.round((cx - w) / u) * u, Math.round((cy + y) / u) * u, Math.round((w * 2) / u) * u + u, u);
    }
    ctx.fillStyle = '#ec5a5e';
    const r2 = r * 0.55;
    for (let y = -r2; y <= r2; y += u) {
      const w = r2 - Math.abs(y);
      ctx.fillRect(Math.round((cx - w) / u) * u, Math.round((cy + y) / u) * u, Math.round((w * 2) / u) * u + u, u);
    }
  }

  // écusson d'armée : bannière du royaume, épées croisées, nombre de guerriers
  badge(ctx, x, y, u, k, n, W, H) {
    if (x < -60 || y < -60 || x > W + 60 || y > H + 60) return;
    const [dark, mid, base, light] = k && k.banner ? k.banner : ['#4a0c14', '#8a1626', '#c42838', '#ec5a5e'];
    const bw = 15 * u, bh = 15 * u, x0 = Math.round(x - bw / 2), y0 = Math.round(y - bh / 2);
    ctx.fillStyle = '#1c140e'; ctx.fillRect(x0 - u, y0 - u, bw + 2 * u, bh + 2 * u);
    ctx.fillRect(x0 + 4 * u, y0 + bh + u, bw - 8 * u, u); ctx.fillRect(x0 + 6 * u, y0 + bh + 2 * u, bw - 12 * u, u);
    ctx.fillStyle = dark; ctx.fillRect(x0, y0, bw, bh);
    ctx.fillStyle = mid; ctx.fillRect(x0 + u, y0 + u, bw - 2 * u, bh - 2 * u);
    ctx.fillStyle = base; ctx.fillRect(x0 + u, y0 + u, bw - 2 * u, u);
    ctx.fillStyle = light; ctx.fillRect(x0 + 2 * u, y0 + u, bw - 4 * u, Math.max(1, u >> 1));
    ctx.fillStyle = mid; ctx.fillRect(x0 + 4 * u, y0 + bh, bw - 8 * u, u); ctx.fillRect(x0 + 6 * u, y0 + bh + u, bw - 12 * u, u);
    this.stamp(ctx, this.icon('swords'), x, y, u, W, H);
    // nombre de guerriers, à droite
    const fs = Math.round(5 * u);
    ctx.font = `700 ${fs}px Silkscreen, monospace`;
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
    ctx.lineWidth = u; ctx.strokeStyle = '#1c140e';
    const tx = x0 + bw + 2 * u, ty = y0 + bh / 2;
    ctx.strokeText(String(n), tx, ty);
    ctx.fillStyle = '#ffe07a'; ctx.fillText(String(n), tx, ty);
  }

  // petite icône « en guerre » à côté d'un fanion
  warFlag(ctx, x, y, u, W, H) { this.stamp(ctx, this.icon('swords'), x, y, u, W, H); }

  release() {
    if (this.icons) for (const c of Object.values(this.icons)) c.width = c.height = 0;
    this.icons = null;
    if (this.heads) for (const c of this.heads.values()) c.width = c.height = 0;
    this.heads = null;
    if (this.plates) for (const P of this.plates.values()) P.plate.width = P.plate.height = P.burst.width = P.burst.height = 0;
    this.plates = null;
    this.battles.clear();
    this.edges.length = 0;
    this.camps = [];
  }
}
