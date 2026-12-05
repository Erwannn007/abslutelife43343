import { el } from './dom.js';
import { MAX_LEVEL } from '../entities/unitTypes.js';
import { ICON_URL } from './theme.js';

// Barre d'outils du bas : emplacements creusés dans une planche de bois,
// étiquette de parchemin pour l'outil choisi, et sélecteur de niveau.
export class Toolbar {
  constructor(game) {
    this.game = game;
    this.imgs = [];
    this.buttons = game.tools.map((tool) => {
      const img = el('img', { src: tool.icon(game), alt: tool.label });
      this.imgs.push([tool, img]);
      const b = el('button', { class: 'slot', onclick: () => this.select(tool) }, [img]);
      b.dataset.tool = tool.id;
      return b;
    });
    this.stars = el('div', { class: 'stars' });
    this.levelTxt = el('div');
    this.levelBtn = el('button', { class: 'slot level', onclick: () => this.cycleLevel() }, [el('div', {}, [this.stars, this.levelTxt])]);
    this.tag = el('div', { class: 'parch tool-tag' });
    this.root = el('div', { class: 'toolbar hidden' }, [
      this.tag,
      el('div', { class: 'wood hotbar' }, [...this.buttons, this.levelBtn]),
    ]);
    game.ui.append(this.root);
    this.select(game.tool);
    this.renderLevel();
  }

  cycleLevel() {
    this.game.spawnLevel = (this.game.spawnLevel + 1) % (MAX_LEVEL + 1); // 0 = villageois
    this.renderLevel();
    // les icônes des soldats montrent l'équipement du niveau choisi
    for (const [tool, img] of this.imgs) if (tool.type) img.src = tool.icon(this.game);
    this.renderTag();
  }

  renderLevel() {
    const n = this.game.spawnLevel;
    this.stars.replaceChildren(...(n ? Array.from({ length: n }, (_, i) => el('img', { src: ICON_URL.star, alt: '', class: i >= 5 ? 'legend' : '' })) : [el('img', { src: ICON_URL.home, alt: '' })]));
    this.levelTxt.textContent = n ? `Niv ${n}` : 'Villag.';
  }

  renderTag() {
    const t = this.game.tool;
    const n = this.game.spawnLevel;
    const lvl = t.type ? ` · ${n ? t.type.levels[n - 1].title : 'Villageois'}` : '';
    this.tag.textContent = `${t.label}${lvl}`;
  }

  select(tool) {
    // l'outil des animaux, touché une seconde fois : l'espèce suivante
    if (this.game.tool === tool && tool.cycle) {
      tool.cycle();
      for (const [t, img] of this.imgs) if (t === tool) img.src = tool.icon(this.game);
    }
    this.game.tool = tool;
    for (const b of this.buttons) b.classList.toggle('on', b.dataset.tool === tool.id);
    this.renderTag();
  }

  show() { this.root.classList.remove('hidden'); }
  hide() { this.root.classList.add('hidden'); }
}
