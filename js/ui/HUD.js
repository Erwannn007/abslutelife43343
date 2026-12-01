import { el } from './dom.js';
import { UNIT_TYPES } from '../entities/unitTypes.js';
import { CONFIG } from '../config.js';

// Barre du haut : compteurs d'unités vivantes, pause, vitesse, menu.
export class HUD {
  constructor(game) {
    this.game = game;
    this.counters = {};

    const counts = el('div', { class: 'counts' }, Object.values(UNIT_TYPES).map((t) => {
      const num = el('span', { text: '0' });
      this.counters[t.id] = num;
      return el('div', { class: 'count', title: t.plural }, [el('img', { src: game.sprites.icon(t), alt: t.name }), num]);
    }));

    this.pauseBtn = el('button', { class: 'px-btn', text: 'II', onclick: () => this.togglePause() });
    this.speedBtn = el('button', { class: 'px-btn', text: 'x1', onclick: () => this.cycleSpeed() });
    const menuBtn = el('button', { class: 'px-btn', text: 'Menu', onclick: () => game.openMenu() });

    this.root = el('div', { class: 'hud-top hidden' }, [counts, el('div', { class: 'hud-btns' }, [this.pauseBtn, this.speedBtn, menuBtn])]);
    game.ui.append(this.root);
    setInterval(() => this.refresh(), 250);
  }

  togglePause() {
    this.game.paused = !this.game.paused;
    this.pauseBtn.textContent = this.game.paused ? '▶' : 'II';
    this.pauseBtn.classList.toggle('on', this.game.paused);
  }

  cycleSpeed() {
    const list = CONFIG.SIM.speeds, i = (list.indexOf(this.game.speed) + 1) % list.length;
    this.game.speed = list[i];
    this.speedBtn.textContent = `x${this.game.speed}`;
  }

  refresh() {
    if (this.root.classList.contains('hidden')) return;
    const n = {};
    for (const u of this.game.units) if (u.alive) n[u.type.id] = (n[u.type.id] || 0) + 1;
    for (const [id, span] of Object.entries(this.counters)) span.textContent = n[id] || 0;
  }

  show() { this.root.classList.remove('hidden'); }
  hide() { this.root.classList.add('hidden'); }
}
