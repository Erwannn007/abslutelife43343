import { el } from './dom.js';
import { LEVEL_XP } from '../entities/unitTypes.js';
import { TRAITS } from '../entities/personality.js';
import { MOVES } from '../systems/moves.js';

// Traits négatifs (pastille rouge), les autres sont positifs (verte).
const BAD = new Set(['frail', 'clumsy', 'slow']);

// Fiche du soldat sélectionné, sur parchemin : portrait, nom, grade, personnalité,
// vie, expérience, état, coups connus.
export class UnitCard {
  constructor(game) {
    this.game = game;
    this.unit = null;
    this.img = el('img', { class: 'card-img', alt: '' });
    this.faction = el('span', { class: 'card-faction' });
    this.name = el('span');
    this.title = el('div', { class: 'card-title' });
    this.chips = el('div', { class: 'chips' });
    this.hp = el('div', { class: 'bar-fill hp' });
    this.xp = el('div', { class: 'bar-fill xp' });
    this.hpText = el('span');
    this.xpText = el('span');
    this.state = el('span', { class: 'card-state' });
    this.info = el('div', { class: 'card-info' });
    this.moves = el('div', { class: 'card-moves' });
    this.root = el('div', { class: 'parch unit-card hidden' }, [
      el('button', { class: 'card-close', text: '×', onclick: () => game.select(null) }),
      el('div', { class: 'card-head' }, [
        el('div', { class: 'slot' }, [this.img]),
        el('div', {}, [el('div', { class: 'card-name' }, [this.faction, this.name]), this.title]),
      ]),
      this.chips,
      el('div', { class: 'card-bar' }, [el('label', { text: 'Vie' }), el('div', { class: 'bar' }, [this.hp]), this.hpText]),
      el('div', { class: 'card-bar' }, [el('label', { text: 'XP' }), el('div', { class: 'bar' }, [this.xp]), this.xpText]),
      el('div', { class: 'card-info' }, [this.info, this.state]),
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

  renderStatic(u) {
    this.img.src = this.game.sprites.icon(u.type, u.level);
    this.faction.style.background = this.game.factionColor(u.faction);
    this.name.textContent = u.name;
    this.title.textContent = `${u.title} · Niv ${u.level}`;
    const chips = [el('span', { class: 'chip temper', text: u.temper.label })];
    if (u.persona.size !== 'normal') chips.push(el('span', { class: 'chip size', text: u.size.label }));
    for (const t of u.persona.traits) chips.push(el('span', { class: `chip ${BAD.has(t) ? 'bad' : 'good'}`, text: TRAITS[t].label }));
    this.chips.replaceChildren(...chips);
    this.moves.textContent = u.moves.map((m) => MOVES[m].name).join(' · ');
  }

  refresh() {
    const u = this.unit;
    if (!u) return;
    if (this.level !== u.level) { this.level = u.level; this.renderStatic(u); }
    if (!u.alive || u.remove) {
      this.state.textContent = ' · Tombé au combat';
      this.hp.style.width = '0%';
      this.hpText.textContent = '0';
      if (u.deadTime > 4 || u.remove) this.game.select(null);
      return;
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
    this.info.textContent = `Victimes ${u.kills} · Dégâts ${Math.round(s.damage[0])}-${Math.round(s.damage[1])} · Armure ${s.armor}`;
    this.state.textContent = u.fleeing ? ' · En fuite' : u.raging ? ' · En rage' : u.buff ? ' · Fureur' : '';
  }
}
