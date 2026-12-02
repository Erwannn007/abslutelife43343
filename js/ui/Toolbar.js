import { el } from './dom.js';
import { MAX_LEVEL } from '../entities/unitTypes.js';

// Barre d'outils du bas (générée depuis la liste des outils)
// + bouton de niveau des soldats posés (NIV 1 → 5).
export class Toolbar {
  constructor(game) {
    this.game = game;
    this.imgs = [];
    this.buttons = game.tools.map((tool) => {
      const img = el('img', { src: tool.icon(game), alt: tool.label });
      this.imgs.push([tool, img]);
      const b = el('button', { class: 'px-btn tool', onclick: () => this.select(tool) }, [img, el('span', { text: tool.label })]);
      b.dataset.tool = tool.id;
      return b;
    });
    this.levelBtn = el('button', { class: 'px-btn tool level-btn', onclick: () => this.cycleLevel() });
    this.root = el('div', { class: 'toolbar hidden' }, [...this.buttons, this.levelBtn]);
    game.ui.append(this.root);
    this.select(game.tool);
    this.renderLevel();
  }

  cycleLevel() {
    this.game.spawnLevel = (this.game.spawnLevel % MAX_LEVEL) + 1;
    this.renderLevel();
    // les icônes des soldats montrent l'équipement du niveau choisi
    for (const [tool, img] of this.imgs) if (tool.type) img.src = tool.icon(this.game);
  }

  renderLevel() {
    const n = this.game.spawnLevel;
    const stars = n > 5 ? `<i class="legend">${'★'.repeat(n - 5)}</i>` : '★'.repeat(n);
    this.levelBtn.innerHTML = `<span class="lvl-stars">${stars}</span><span>Niv ${n}</span>`;
  }

  select(tool) {
    this.game.tool = tool;
    for (const b of this.buttons) b.classList.toggle('on', b.dataset.tool === tool.id);
  }

  show() { this.root.classList.remove('hidden'); }
  hide() { this.root.classList.add('hidden'); }
}
