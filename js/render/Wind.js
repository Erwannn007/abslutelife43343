import { valueNoise } from '../core/rng.js';

// Champ de vent : une brise permanente + des rafales qui traversent la prairie.
// sample() écrit le résultat dans this.sway / this.gust (pas d'allocation).
export class Wind {
  constructor(cfg) {
    this.cfg = cfg;
    this.cx = Math.cos(cfg.angle);
    this.cy = Math.sin(cfg.angle);
    this.sway = 0;
    this.gust = 0;
  }

  sample(x, y, t, phase = 0) {
    const c = this.cfg;
    const u = x * this.cx + y * this.cy;
    const band = Math.sin((u - t * c.speed) * c.bandScale);
    const patch = valueNoise(x * 0.008 - t * 0.05, y * 0.008 + t * 0.02, 77);
    let g = band > 0 ? band * band * band : 0;
    g *= 0.25 + patch * 1.1;
    this.gust = g;
    this.sway = Math.sin(t * 2.1 + phase + u * 0.045) * c.breeze + g * c.strength;
  }
}
