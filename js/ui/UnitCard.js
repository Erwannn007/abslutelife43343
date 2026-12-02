import { el } from './dom.js';
import { LEVEL_XP } from '../entities/unitTypes.js';
import { MOVES } from '../systems/moves.js';

// Fiche du soldat sélectionné : nom, grade, niveau, vie, expérience, victimes, coups.
export class UnitCard {
  constructor(game) {
    this.game = game;
    this.unit = null;
    this.img = el('img', { class: 'card-img', alt: '' });
    this.name = el('div', { class: 'card-name' });
    this.title = el('div', { class: 'card-title' });
    this.hp = el('div', { class: 'bar-fill hp' });
    this.xp = el('div', { class: 'bar-fill xp' });
    this.hpText = el('span');
    this.xpText = el('span');
    this.info = el('div', { class: 'card-info' });
    this.moves = el('div', { class: 'card-moves' });
    this.persona = el('div', { class: 'card-persona' });
    this.root = el('div', { class: 'unit-card panel hidden' }, [
      el('button', { class: 'card-close', text: '×', onclick: () => game.select(null) }),
      el('div', { class: 'card-head' }, [this.img, el('div', {}, [this.name, this.title])]),
      this.persona,
      el('div', { class: 'card-bar' }, [el('label', { text: 'Vie' }), el('div', { class: 'bar' }, [this.hp]), this.hpText]),
      el('div', { class: 'card-bar' }, [el('label', { text: 'XP' }), el('div', { class: 'bar' }, [this.xp]), this.xpText]),
      this.info,
      this.moves,
    ]);
    game.ui.append(this.root);
    this.level = 0;
    setInterval(() => this.refresh(), 200);
  }

  show(u) {
    this.unit = u;
    this.level = 0;
    this.root.classList.toggle('hidden', !u);
    this.refresh();
  }

  refresh() {
    const u = this.unit;
    if (!u) return;
    if (!u.alive || u.remove) {
      this.title.textContent = 'Tombé au combat';
      this.hp.style.width = '0%';
      this.hpText.textContent = '0';
      if (u.deadTime > 4 || u.remove) this.game.select(null);
      return;
    }
    if (this.level !== u.level) {
      this.level = u.level;
      this.img.src = this.game.sprites.icon(u.type, u.level);
      this.name.textContent = u.name;
      this.title.textContent = `${u.title} · Niv ${u.level}`;
      const traits = u.traitLabels;
      this.persona.textContent = [u.temper.label, u.size.label !== 'Normal' ? u.size.label : null, ...traits].filter(Boolean).join(' · ');
      this.moves.textContent = u.moves.map((m) => MOVES[m].name).join(' · ');
    }
    this.hp.style.width = `${(u.hp / u.maxHp) * 100}%`;
    this.hpText.textContent = `${Math.ceil(u.hp)}/${u.maxHp}`;
    const next = u.nextXp;
    if (next == null) {
      this.xp.style.width = '100%';
      this.xpText.textContent = 'MAX';
    } else {
      const from = LEVEL_XP[u.level - 1];
      this.xp.style.width = `${((u.xp - from) / (next - from)) * 100}%`;
      this.xpText.textContent = `${Math.floor(u.xp)}/${next}`;
    }
    const s = u.stats;
    const mood = u.fleeing ? ' · EN FUITE' : u.raging ? ' · EN RAGE' : u.buff ? ' · FUREUR' : '';
    this.info.textContent = `Victimes ${u.kills}${mood} · Dégâts ${Math.round(s.damage[0])}-${Math.round(s.damage[1])} · Armure ${s.armor}`;
  }
}
