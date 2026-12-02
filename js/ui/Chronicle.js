import { el } from './dom.js';
import { ICON_URL } from './theme.js';

// Chronique : les hauts faits du champ de bataille, sur des bandes de parchemin
// qui apparaissent puis s'effacent (victimes, montées de grade).
const MAX = 4;

export class Chronicle {
  constructor(game) {
    this.game = game;
    this.root = el('div', { class: 'chronicle hidden' });
    game.ui.append(this.root);
    game.bus.on('death', ({ victim, killer }) => {
      if (!killer) return;
      this.add('skull', [this.who(killer), ' a abattu ', this.who(victim)]);
    });
    game.bus.on('levelup', (u) => this.add('up', [this.who(u), ` devient ${u.title}`]));
  }

  who(u) { return el('span', { class: u.faction, text: u.name }); }

  add(icon, parts) {
    if (this.root.classList.contains('hidden')) return;
    const line = el('div', { class: 'parch chron' }, [el('img', { src: ICON_URL[icon], alt: '' }), ...parts]);
    this.root.prepend(line);
    while (this.root.children.length > MAX) this.root.lastChild.remove();
    setTimeout(() => line.remove(), 7000);
  }

  clear() { this.root.replaceChildren(); }
  show() { this.root.classList.remove('hidden'); }
  hide() { this.root.classList.add('hidden'); }
}
