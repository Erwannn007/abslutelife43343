// Boucle à pas fixe pour la simulation, rendu à chaque frame.
//
// Quand l'appareil peine (des milliers d'êtres en x3), on ne s'enfonce pas : avant, chaque
// image en retard lançait jusqu'à 6 pas de simulation pour rattraper, l'image suivante était
// donc encore plus lente, et ainsi de suite (de 40 à 8 images/s). Maintenant :
//  - le temps d'un pas est mesuré (moyenne glissante) ;
//  - on ne dépense pas plus de BUDGET ms de simulation par image : au-delà, plusieurs pas sont
//    fusionnés en un pas plus long (jusqu'à MERGE fois, et jamais plus de MAX_DT de jeu) ;
//  - s'il reste du retard, il est oublié : le monde ralentit un peu au lieu de figer l'écran.
const BUDGET = 11;     // ms de simulation au plus par image
const MERGE = 4;       // pas fusionnés au plus
const MAX_DT = 0.1;    // s de jeu au plus par pas (vitesse comprise)

export class Loop {
  constructor(step, maxSteps, update, render, speed = () => 1) {
    this.step = step;
    this.maxSteps = maxSteps;
    this.update = update;
    this.render = render;
    this.speed = speed;   // vitesse du jeu (x1, x2, x3) : borne la longueur d'un pas fusionné
    this.cost = 2;        // ms par pas de simulation (moyenne glissante)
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
    const need = Math.floor(this.acc / this.step);
    if (need > 0) {
      // combien de pas peut-on se permettre, et de quelle longueur
      const afford = Math.max(1, Math.floor(BUDGET / Math.max(0.05, this.cost)));
      const maxMerge = Math.max(1, Math.min(MERGE, Math.floor(MAX_DT / (this.step * Math.max(1, this.speed())) + 1e-9)));
      const merge = Math.min(maxMerge, Math.max(1, Math.ceil(need / afford)));
      const calls = Math.min(Math.ceil(need / merge), afford, this.maxSteps);
      const t0 = performance.now();
      let done = 0;
      for (let i = 0; i < calls; i++) {
        const m = Math.min(merge, need - done);
        if (m <= 0) break;
        this.update(this.step * m);
        done += m;
        if (performance.now() - t0 > BUDGET * 1.5) break; // un pas bien plus long que prévu
      }
      const spent = performance.now() - t0;
      // coût d'un pas « simple » (un pas fusionné coûte à peu près autant qu'un pas normal)
      const per = spent / Math.max(1, Math.ceil(done / merge));
      this.cost += (per - this.cost) * 0.2;
      this.acc -= done * this.step;
      // retard restant : oublié (le jeu ralentit plutôt que de s'enliser)
      if (this.acc > this.step * merge * 2) this.acc = 0;
    }
    // écran à 120 Hz (iPhone Pro) : la simulation avance à 60 pas par seconde, on ne redessine
    // donc pas deux fois la même scène (moitié moins de travail, même fluidité)
    if (!manual && now - this.lastDraw < 1000 / 72) { requestAnimationFrame(this.tick); return; }
    this.lastDraw = now;
    this.render(t);
    if (!manual) requestAnimationFrame(this.tick);
  }
}
