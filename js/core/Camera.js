import { clamp } from './rng.js';

// Caméra : (x, y) = centre en pixels de jeu (espace iso), zoom = pixels écran (CSS) par pixel de jeu.
export class Camera {
  constructor(cfg) {
    this.cfg = cfg;
    this.x = 0;
    this.y = 0;
    this.zoom = 2;
    this.vw = 1;
    this.vh = 1;
    this.bounds = null; // { x0, y0, x1, y1 }
    this.fvx = 0; // élan (px écran / s)
    this.fvy = 0;
    this.lastTick = 0;
  }

  // dézoom jusqu'à voir tout le monde (vue de carte au-delà de l'ancien dézoom, Renderer)
  get minZoom() {
    const base = Math.min(this.vw, this.vh) / this.cfg.viewMin, b = this.bounds;
    if (!b) return base;
    return Math.min(base, 0.95 * Math.min(this.vw / (b.x1 - b.x0), this.vh / (b.y1 - b.y0)));
  }
  get maxZoom() { return Math.min(this.vw, this.vh) / this.cfg.viewMax; }
  resetZoom() { this.zoom = Math.min(this.vw, this.vh) / this.cfg.viewDefault; }

  setViewport(w, h) {
    const first = this.vw === 1;
    this.vw = w;
    this.vh = h;
    if (first) this.resetZoom();
    this.zoom = clamp(this.zoom, this.minZoom, this.maxZoom);
    this.clamp();
  }

  setBounds(b) { this.bounds = b; this.clamp(); }
  centerOn(x, y) { this.x = x; this.y = y; this.glide = null; this.clamp(); }

  // Glisse en douceur jusqu'à (x, y) ; zoom : zoom voulu (rapproche seulement, null = garder).
  glideTo(x, y, zoom = null) {
    this.fvx = this.fvy = 0;
    this.glide = { x, y, zoom: zoom && zoom > this.zoom ? Math.min(zoom, this.maxZoom) : null };
  }

  screenToWorld(sx, sy) {
    return { x: this.x + (sx - this.vw / 2) / this.zoom, y: this.y + (sy - this.vh / 2) / this.zoom };
  }

  pan(dx, dy) {
    this.glide = null; // le joueur reprend la main
    this.x -= dx / this.zoom;
    this.y -= dy / this.zoom;
    this.clamp();
  }

  zoomAt(sx, sy, factor) {
    this.glide = null;
    const before = this.screenToWorld(sx, sy);
    this.zoom = clamp(this.zoom * factor, this.minZoom, this.maxZoom);
    const after = this.screenToWorld(sx, sy);
    this.x += before.x - after.x;
    this.y += before.y - after.y;
    this.clamp();
  }

  fling(vx, vy) {
    const max = 3000, sp = Math.hypot(vx, vy);
    const k = sp > max ? max / sp : 1;
    this.fvx = vx * k;
    this.fvy = vy * k;
  }

  stopFling() { this.fvx = 0; this.fvy = 0; }

  // Appelé à chaque image : fait glisser la caméra puis la freine.
  tick(t) {
    const dt = Math.min(0.05, t - (this.lastTick || t));
    this.lastTick = t;
    const g = this.glide;
    if (g) {
      const k = 1 - Math.exp(-6 * dt);
      this.x += (g.x - this.x) * k;
      this.y += (g.y - this.y) * k;
      if (g.zoom) this.zoom += (g.zoom - this.zoom) * k;
      this.clamp();
      if (Math.abs(g.x - this.x) + Math.abs(g.y - this.y) < 1 && (!g.zoom || Math.abs(g.zoom - this.zoom) < 0.01)) this.glide = null;
      return;
    }
    if (Math.abs(this.fvx) + Math.abs(this.fvy) < 5) { this.fvx = this.fvy = 0; return; }
    this.pan(this.fvx * dt, this.fvy * dt);
    const damp = Math.exp(-4.5 * dt);
    this.fvx *= damp;
    this.fvy *= damp;
  }

  clamp() {
    const b = this.bounds;
    if (!b) return;
    this.x = clamp(this.x, b.x0, b.x1);
    this.y = clamp(this.y, b.y0, b.y1);
  }
}
