// Le temps qui passe : jours (cycle jour / nuit), saisons et années (âge des habitants).
// Le temps suit la vitesse du jeu (x1, x2, x3) et s'arrête en pause.
export const DAY = 120;          // secondes de jeu pour un jour complet (jour / nuit)
export const YEAR = 60;          // secondes de jeu pour une année (âge, naissances)
const START = DAY * 0.3;         // la partie commence le matin, au premier jour du printemps

// Quatre saisons par an (15 s chacune). Pas de famine : l'hiver ralentit la nature
// (rien ne pousse, les champs dorment), le printemps la relance et fait naître les petits.
export const SEASONS = [
  { key: 'spring', name: 'Printemps', grow: 0.6 },   // pousse plus vite
  { key: 'summer', name: 'Été', grow: 1 },
  { key: 'autumn', name: 'Automne', grow: 1.3 },
  { key: 'winter', name: 'Hiver', grow: 0 },        // rien ne pousse
];
export const WINTER = 3, SPRING = 0, AUTUMN = 2, SUMMER = 1;

// Réglages du joueur (gardés sur l'appareil, valables pour toutes les parties) :
// saisons figées en été, et/ou plein jour permanent.
const PREFS = 'absolutelife.prefs';
function loadPrefs() {
  try { return { seasons: true, dayNight: true, ...JSON.parse(localStorage.getItem(PREFS) || '{}') }; } catch { return { seasons: true, dayNight: true }; }
}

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
    const p = loadPrefs();
    this.seasons = p.seasons !== false;   // false : toujours l'été (pas d'hiver, rien de saisonnier)
    this.dayNight = p.dayNight !== false; // false : toujours le plein jour
    this.reset();
  }

  setPref(key, on) {
    this[key] = !!on;
    try { localStorage.setItem(PREFS, JSON.stringify({ seasons: this.seasons, dayNight: this.dayNight })); } catch { /* stockage indisponible */ }
  }

  reset() {
    this.t = START; // on commence le matin, au printemps
    this.day = 1;
    this.year = 1;
  }

  // sans cycle jour / nuit : midi en permanence (les jours sont toujours comptés)
  get dayFrac() { return this.dayNight ? (this.t % DAY) / DAY : 0.5; }
  // avancée dans l'année (0 = premier jour du printemps) et saison en cours
  get yearFrac() { const y = (this.t - START) % YEAR; return (y < 0 ? y + YEAR : y) / YEAR; }
  get season() { return this.seasons ? Math.min(3, (this.yearFrac * 4) | 0) : SUMMER; }
  get seasonFrac() { return this.seasons ? this.yearFrac * 4 - this.season : 0.5; }
  // fondu des visuels autour du changement de saison : { from, to, p } (p de 0 à 1)
  get seasonMix() {
    if (!this.seasons) return { from: SUMMER, to: SUMMER, p: 0 };
    const f = this.yearFrac * 4, s = Math.min(3, f | 0), fr = f - s, B = 0.2;
    if (fr > 1 - B) return { from: s, to: (s + 1) & 3, p: (fr - (1 - B)) / (2 * B) };
    if (fr < B) return { from: (s + 3) & 3, to: s, p: (fr + B) / (2 * B) };
    return { from: s, to: s, p: 0 };
  }
  get isWinter() { return this.season === WINTER; }
  get isNight() { if (!this.dayNight) return false; const f = this.dayFrac; return f < 0.25 || f > 0.8; }

  update(dt) {
    const d0 = Math.floor(this.t / DAY), y0 = Math.floor((this.t - START) / YEAR), s0 = this.season;
    this.t += dt;
    if (Math.floor(this.t / DAY) > d0) { this.day++; this.game.bus.emit('newDay', this.day); }
    if (this.season !== s0) this.game.bus.emit('newSeason', this.season);
    if (Math.floor((this.t - START) / YEAR) > y0) {
      this.year++;
      for (const u of this.game.units) if (u.alive || u.ko) u.age++;
      this.game.bus.emit('newYear', this.year);
    }
  }

  label() { return this.seasons ? `An ${this.year} · ${SEASONS[this.season].name}` : `An ${this.year}`; }
}
