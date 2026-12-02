import { clamp } from './rng.js';

// Caméra : (x, y) = centre en pixels monde, zoom = pixels écran (CSS) par pixel monde.
export class Camera {
  constructor(cfg) {
    this.cfg = cfg;
    this.x = 0;
    this.y = 0;
    this.zoom = cfg.defaultZoom;
    this.vw = 1;
    this.vh = 1;
    this.bw = 0;
    this.bh = 0;
    this.fvx = 0; // élan (px écran / s)
    this.fvy = 0;
    this.lastTick = 0;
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
    if (Math.abs(this.fvx) + Math.abs(this.fvy) < 5) { this.fvx = this.fvy = 0; return; }
    this.pan(this.fvx * dt, this.fvy * dt);
    const damp = Math.exp(-4.5 * dt);
    this.fvx *= damp;
    this.fvy *= damp;
  }

  setViewport(w, h) { this.vw = w; this.vh = h; this.clamp(); }
  setBounds(w, h) { this.bw = w; this.bh = h; this.clamp(); }

  centerOn(x, y) { this.x = x; this.y = y; this.clamp(); }

  screenToWorld(sx, sy) {
    return { x: this.x + (sx - this.vw / 2) / this.zoom, y: this.y + (sy - this.vh / 2) / this.zoom };
  }

  worldToScreen(wx, wy) {
    return { x: (wx - this.x) * this.zoom + this.vw / 2, y: (wy - this.y) * this.zoom + this.vh / 2 };
  }

  pan(dx, dy) {
    this.x -= dx / this.zoom;
    this.y -= dy / this.zoom;
    this.clamp();
  }

  zoomAt(sx, sy, factor) {
    const before = this.screenToWorld(sx, sy);
    this.zoom = clamp(this.zoom * factor, this.cfg.minZoom, this.cfg.maxZoom);
    const after = this.screenToWorld(sx, sy);
    this.x += before.x - after.x;
    this.y += before.y - after.y;
    this.clamp();
  }

  clamp() {
    if (!this.bw) return;
    this.x = clamp(this.x, 0, this.bw);
    this.y = clamp(this.y, 0, this.bh + 16);
  }
}
