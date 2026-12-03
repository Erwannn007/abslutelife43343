// Le temps qui passe : jours (cycle jour / nuit) et années (âge des habitants).
// Le temps suit la vitesse du jeu (x1, x2, x3) et s'arrête en pause.
export const DAY = 120;          // secondes de jeu pour un jour complet
export const DAYS_PER_YEAR = 4;  // un an = 4 jours (8 min à x1)

// Teinte du ciel au fil de la journée (0 = minuit, 0.5 = midi), multipliée sur la scène.
const SKY = [
  [0.0, [62, 72, 140]],
  [0.2, [70, 80, 150]],
  [0.27, [255, 170, 150]],   // aube
  [0.34, [255, 255, 255]],
  [0.7, [255, 255, 255]],
  [0.77, [255, 160, 120]],   // crépuscule
  [0.84, [80, 88, 160]],
  [1.0, [62, 72, 140]],
];

export function skyAt(frac) {
  let i = 0;
  while (i < SKY.length - 2 && frac > SKY[i + 1][0]) i++;
  const [a, ca] = SKY[i], [b, cb] = SKY[i + 1];
  const u = Math.max(0, Math.min(1, (frac - a) / (b - a)));
  const c = ca.map((v, k) => Math.round(v + (cb[k] - v) * u));
  const white = c.every((v) => v >= 254);
  const night = Math.max(0, Math.min(1, (200 - c[1]) / 120));
  return { tint: white ? null : `rgb(${c[0]},${c[1]},${c[2]})`, night };
}

export class Time {
  constructor(game) {
    this.game = game;
    this.reset();
  }

  reset() {
    this.t = DAY * 0.3; // on commence le matin
    this.day = 1;
    this.year = 1;
  }

  get dayFrac() { return (this.t % DAY) / DAY; }
  get isNight() { const f = this.dayFrac; return f < 0.25 || f > 0.8; }

  update(dt) {
    const before = Math.floor(this.t / DAY);
    this.t += dt;
    const now = Math.floor(this.t / DAY);
    if (now > before) {
      this.day++;
      this.game.bus.emit('newDay', this.day);
      if ((this.day - 1) % DAYS_PER_YEAR === 0) {
        this.year++;
        for (const u of this.game.units) if (u.alive || u.ko) u.age++;
        this.game.bus.emit('newYear', this.year);
      }
    }
  }

  label() {
    const d = ((this.day - 1) % DAYS_PER_YEAR) + 1;
    return `An ${this.year} · Jour ${d}`;
  }
}
