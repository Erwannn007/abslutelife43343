import { el } from './dom.js';
import { CONFIG } from '../config.js';
import { TEX } from './theme.js';

// Écran titre : panneau de bois, parchemin des tailles de monde, bouton de mousse.
export class MainMenu {
  constructor(game) {
    this.game = game;
    this.size = CONFIG.DEFAULT_SIZE;

    this.sizeBtns = Object.entries(CONFIG.WORLD_SIZES).map(([key, s], i) => {
      const b = el('button', { class: 'slot size-btn', onclick: () => this.select(key) }, [
        el('img', { src: TEX[`map${i}`], alt: '' }),
        s.label,
        el('small', { text: `${s.w}×${s.h}` }),
      ]);
      b.dataset.size = key;
      return b;
    });

    this.resumeBtn = el('button', { class: 'wbtn', text: 'Reprendre', onclick: () => this.hide() });

    this.root = el('div', { class: 'menu-screen' }, [
      el('div', { class: 'wood menu' }, [
        el('div', { class: 'logo', html: 'ABSOLUTE<br>LIFE' }),
        el('p', { class: 'sub', text: 'Crée ton monde et regarde-le vivre' }),
        el('div', { class: 'parch' }, [
          el('div', { class: 'label', text: 'Taille du monde' }),
          el('div', { class: 'sizes' }, this.sizeBtns),
        ]),
        el('div', { class: 'menu-actions' }, [
          el('button', { class: 'wbtn moss', text: 'Créer le monde', onclick: () => game.newWorld(this.size) }),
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
