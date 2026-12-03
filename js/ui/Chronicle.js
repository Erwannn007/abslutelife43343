import { el } from './dom.js';
import { ICON_URL } from './theme.js';
import { FACTIONS } from '../entities/factions.js';

// Chronique : les hauts faits du champ de bataille, sur des bandes de parchemin
// qui apparaissent puis s'effacent (victimes, grâces, retours, vengeances, surnoms…).
const MAX = 4;

export class Chronicle {
  constructor(game) {
    this.game = game;
    this.root = el('div', { class: 'chronicle hidden' });
    game.ui.append(this.root);

    game.bus.on('death', ({ victim, killer, executed }) => {
      if (!killer) return;
      this.add('skull', [this.who(killer), executed ? ' a achevé ' : ' a abattu ', this.who(victim)]);
    });
    game.bus.on('levelup', (u) => this.add('up', [this.who(u), ` devient ${u.title}`]));
    game.bus.on('life', (e) => {
      const u = e.u, f = u.persona.sex === 'female';
      switch (e.kind) {
        case 'birth': this.add('baby', ['Naissance de ', this.who(u), `, ${f ? 'fille' : 'fils'} de `, this.who(e.mother), ' et ', this.who(e.father)]); break;
        case 'arms': this.add('sword', [this.who(u), ` prend les armes à ${u.age} ans`]); break;
        case 'adult': this.add('up', [this.who(u), ` devient ${u.title.toLowerCase()}`]); break;
        case 'oldage': this.add('skull', [this.who(u), ` s'est éteint${f ? 'e' : ''} de vieillesse à ${u.age} ans`]); break;
        case 'camp': break; // annoncé par le royaume
      }
    });
    game.bus.on('realm', (e) => {
      const k = e.k, K = this.realm(k);
      switch (e.kind) {
        case 'kingdom': this.add('crown', [this.who(e.u), ' fonde ', K]); break;
        case 'king': this.add('crown', [this.who(e.u), ` devient ${k.kingTitle.toLowerCase()} de `, K]); break;
        case 'succession': this.add('crown', [this.who(e.u), ` succède à ${e.old.name} : ${k.kingTitle.toLowerCase()} de `, K]); break;
        case 'village': this.add('home', [`${e.c.place} devient un village de `, K]); break;
        case 'colony': this.add('home', [this.who(e.u), ` part fonder ${e.c.place} pour `, K]); break;
        case 'capital': this.add('home', [`${e.c.place} devient la capitale de `, K]); break;
        case 'fall': this.add('skull', [K, ' a disparu']); break;
      }
    });
    game.bus.on('slave', (e) => {
      const u = e.u, f = u && u.persona.sex === 'female', E = f ? 'e' : '';
      switch (e.kind) {
        case 'capture': this.add('chain', [this.who(e.a), ' a réduit ', this.who(e.t, true), ' en esclavage']); break;
        case 'raid': this.add('sword', [this.who(u), ` mène ${e.n} guerriers chasser des esclaves à ${e.target.name}`]); break;
        case 'raidback': this.add('chain', [`Les chasseurs de ${e.c.name} ramènent ${e.n} esclave${e.n > 1 ? 's' : ''}`]); break;
        case 'submit': this.add('chain', [this.who(u, true), ` s'est soumis${E} : ${f ? 'elle' : 'il'} rejoint ${e.c.name}`]); break;
        case 'escape': this.add('chain', [this.who(u, true), ` s'est évadé${E} de ${e.c.name}`]); break;
        case 'liberated': this.add('star', [this.who(e.by), ' a brisé les chaînes de ', this.who(u, true)]); break;
        case 'abandon': this.add('chain', [this.who(u, true), ' est libre : ses maîtres ont disparu']); break;
        case 'revolt': this.add('sword', [`Révolte ! ${e.n} esclaves se soulèvent à ${e.c.name}`]); break;
        case 'breaker': this.add('star', [this.who(u, true), ` est désormais « ${u.epithet} »`]); break;
      }
    });
    game.bus.on('legend', (e) => {
      switch (e.kind) {
        case 'spare': this.add('star', [this.who(e.a), ' a épargné ', this.who(e.t)]); break;
        case 'vanish': this.add('skull', [this.who(e.u), ', laissé pour mort, a disparu…']); break;
        case 'return':
          this.add('sword', e.foe
            ? [this.who(e.u), e.u.persona.sex === 'female' ? ' est revenue ! Elle veut la peau de ' : ' est revenu ! Il veut la peau de ', this.who(e.foe)]
            : [this.who(e.u), ` est revenu${e.u.persona.sex === 'female' ? 'e' : ''} d'entre les morts`]);
          break;
        case 'vengeance': this.add('sword', [this.who(e.u), ' s\'est vengé de ', this.who(e.t)]); break;
        case 'epithet': this.add('star', [this.who(e.u, true), ` est désormais appelé « ${e.u.epithet} »`]); break;
        case 'renown': this.add('up', [this.who(e.u), ` est désormais ${e.tier.toLowerCase()}`]); break;
      }
    });
  }

  who(u, plain = false) {
    const s = el('span', { text: plain ? u.name : u.displayName });
    s.style.color = FACTIONS[u.faction].ink;
    return s;
  }

  realm(k) {
    const s = el('span', { text: k.name });
    s.style.color = k.banner[1];
    return s;
  }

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
