import { el } from './dom.js';

// Barre d'outils du bas (générée depuis la liste des outils).
export class Toolbar {
  constructor(game) {
    this.game = game;
    this.buttons = game.tools.map((tool) => {
      const b = el('button', { class: 'px-btn tool', onclick: () => this.select(tool) }, [
        el('img', { src: tool.icon(game), alt: tool.label }),
        el('span', { text: tool.label }),
      ]);
      b.dataset.tool = tool.id;
      return b;
    });
    this.root = el('div', { class: 'toolbar hidden' }, this.buttons);
    game.ui.append(this.root);
    this.select(game.tool);
  }

  select(tool) {
    this.game.tool = tool;
    for (const b of this.buttons) b.classList.toggle('on', b.dataset.tool === tool.id);
  }

  show() { this.root.classList.remove('hidden'); }
  hide() { this.root.classList.add('hidden'); }
}
