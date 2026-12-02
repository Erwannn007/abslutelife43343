import { rand, pick } from '../core/rng.js';

// Particules (sang, étincelles, poussière) + textes flottants (dégâts).
export class Effects {
  constructor() {
    this.parts = [];
    this.texts = [];
  }

  clear() { this.parts.length = 0; this.texts.length = 0; }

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
    this.texts.push({ x: x + rand(-3, 3), y, str, color, big, life: big ? 1.1 : 0.85, max: big ? 1.1 : 0.85 });
  }

  update(dt) {
    const P = this.parts;
    for (let i = P.length - 1; i >= 0; i--) {
      const p = P[i];
      p.life -= dt;
      if (p.life <= 0) { P[i] = P[P.length - 1]; P.pop(); continue; }
      if (p.z > 0 || p.vz > 0) {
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
    const T = this.texts;
    for (let i = T.length - 1; i >= 0; i--) {
      const t = T[i];
      t.life -= dt;
      t.y -= 16 * dt;
      if (t.life <= 0) { T[i] = T[T.length - 1]; T.pop(); }
    }
  }

  drawWorld(b) {
    for (const p of this.parts) {
      b.globalAlpha = p.stain && p.z === 0 ? Math.min(1, p.life / 1.5) * 0.85 : Math.min(1, (p.life / p.max) * 2);
      b.fillStyle = p.color;
      b.fillRect(Math.round(p.x), Math.round(p.y - p.z), p.size, p.size);
    }
    b.globalAlpha = 1;
  }

  drawScreen(ctx, toScreen, z, dpr) {
    if (!this.texts.length) return;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    for (const t of this.texts) {
      const [sx, sy] = toScreen(t.x, t.y);
      const size = Math.round(Math.min(Math.max(z * 3, 11 * dpr), 18 * dpr) * (t.big ? 1.35 : 1));
      ctx.font = `700 ${size}px Silkscreen, monospace`;
      ctx.globalAlpha = Math.min(1, (t.life / t.max) * 2.5);
      ctx.lineWidth = Math.max(2, size * 0.28);
      ctx.strokeStyle = '#1a1320';
      ctx.strokeText(t.str, sx, sy);
      ctx.fillStyle = t.color;
      ctx.fillText(t.str, sx, sy);
    }
    ctx.globalAlpha = 1;
  }
}
