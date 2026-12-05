// Boucle à pas fixe pour la simulation, rendu à chaque frame.
export class Loop {
  constructor(step, maxSteps, update, render) {
    this.step = step;
    this.maxSteps = maxSteps;
    this.update = update;
    this.render = render;
    this.acc = 0;
    this.last = 0;
    this.running = false;
    this.lastDraw = 0;
    this.tick = this.tick.bind(this);
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.last = performance.now() / 1000;
    this.lastRaf = performance.now();
    requestAnimationFrame(this.tick);
    // filet de sécurité : si l'affichage ne cadence pas les images alors que la page
    // est visible (certains navigateurs/écrans), on avance avec un minuteur.
    setInterval(() => {
      if (document.visibilityState === 'visible' && performance.now() - this.lastRaf > 500) this.tick(performance.now(), true);
    }, 33);
  }

  tick(now, manual = false) {
    if (!this.running) return;
    if (!manual) this.lastRaf = performance.now();
    const t = now / 1000;
    const dt = Math.min(0.1, t - this.last);
    this.last = t;
    this.acc += dt;
    let n = 0;
    while (this.acc >= this.step && n < this.maxSteps) {
      this.update(this.step);
      this.acc -= this.step;
      n++;
    }
    if (n >= this.maxSteps) this.acc = 0;
    // écran à 120 Hz (iPhone Pro) : la simulation avance à 60 pas par seconde, on ne redessine
    // donc pas deux fois la même scène (moitié moins de travail, même fluidité)
    if (!manual && now - this.lastDraw < 1000 / 72) { requestAnimationFrame(this.tick); return; }
    this.lastDraw = now;
    this.render(t);
    if (!manual) requestAnimationFrame(this.tick);
  }
}
