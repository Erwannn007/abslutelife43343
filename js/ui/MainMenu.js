import { el } from './dom.js';
import { CONFIG } from '../config.js';

// Écran titre : choix de la taille du monde.
export class MainMenu {
  constructor(game) {
    this.game = game;
    this.size = CONFIG.DEFAULT_SIZE;

    this.sizeBtns = Object.entries(CONFIG.WORLD_SIZES).map(([key, s]) => {
      const b = el('button', { class: 'px-btn size-btn', onclick: () => this.select(key) },
        [s.label, el('small', { text: `${s.w}×${s.h}` })]);
      b.dataset.size = key;
      return b;
    });

    this.resumeBtn = el('button', { class: 'px-btn', text: 'Reprendre', onclick: () => this.hide() });

    this.root = el('div', { class: 'menu-screen' }, [
      el('div', { class: 'panel menu' }, [
        el('h1', { class: 'title', html: 'ABSOLUTE<br>LIFE' }),
        el('p', { class: 'sub', text: 'Crée ton monde et regarde-le vivre' }),
        el('div', { class: 'label', text: 'Taille du monde' }),
        el('div', { class: 'sizes' }, this.sizeBtns),
        el('div', { class: 'menu-actions' }, [
          el('button', { class: 'px-btn primary', text: 'Créer le monde', onclick: () => game.newWorld(this.size) }),
          this.resumeBtn,
        ]),
      ]),
    ]);
    game.ui.append(this.root);
    this.select(this.size);
  }

  select(key) {
    this.size = key;
    for (const b of this.sizeBtns) b.classList.toggle('on', b.dataset.size === key);
  }

  show(canResume = false) {
    this.resumeBtn.classList.toggle('hidden', !canResume);
    this.root.classList.remove('hidden');
  }

  hide() { this.root.classList.add('hidden'); }
}
