import { el } from './dom.js';
import { LEVEL_XP } from '../entities/unitTypes.js';
import { TRAITS } from '../entities/personality.js';
import { MOVES } from '../systems/moves.js';
import { RENOWN_TIERS, renownTier } from '../systems/Nemesis.js';
import { SCAR_LABELS } from '../render/models/common.js';

// Traits négatifs (pastille rouge), les autres sont positifs (verte).
const BAD = new Set(['frail', 'clumsy', 'slow']);
const UNIT_TYPES_PLURAL = (u) => u.type.plural.toLowerCase();
const k0 = (u) => { const k = u.home && u.home.kingdom; return k ? `${k.id}${k.captains.includes(u) ? 'c' : ''}` : '-'; };

// Souvenirs, racontés en une ligne.
const MEMORY = {
  killed: (n) => `A tué ${n}`,
  ko_by: (n) => `Mis à terre par ${n}`,
  spared_by: (n) => `Épargné par ${n}`,
  spared: (n) => `A épargné ${n}`,
  returned: () => "Revenu d'entre les morts",
  avenged: (n) => `S'est vengé de ${n}`,
  enslaved_by: (n) => `Réduit en esclavage par ${n}`,
  enslaved: (n) => `A enchaîné ${n}`,
  freed_by: (n) => `Libéré par ${n}`,
  escaped: () => "S'est évadé",
  submitted: () => 'S\'est soumis à ses maîtres',
};

// Fiche de l'individu sélectionné, sur parchemin : portrait, nom et surnom, grade,
// renommée, personnalité, cicatrices, vie, expérience, ennemi juré, souvenirs, coups.
export class UnitCard {
  constructor(game) {
    this.game = game;
    this.unit = null;
    this.img = el('img', { class: 'card-img', alt: '' });
    this.faction = el('span', { class: 'card-faction' });
    this.name = el('span');
    this.epithet = el('div', { class: 'card-epithet' });
    this.title = el('div', { class: 'card-title' });
    this.chips = el('div', { class: 'chips' });
    this.hp = el('div', { class: 'bar-fill hp' });
    this.xp = el('div', { class: 'bar-fill xp' });
    this.rn = el('div', { class: 'bar-fill renown' });
    this.hpText = el('span');
    this.xpText = el('span');
    this.rnText = el('span');
    this.state = el('span', { class: 'card-state' });
    this.info = el('div', { class: 'card-info' });
    this.bonds = el('div', { class: 'card-bonds' });
    this.memory = el('div', { class: 'card-memory' });
    this.moves = el('div', { class: 'card-moves' });
    this.root = el('div', { class: 'parch unit-card hidden' }, [
      el('button', { class: 'card-close', text: '×', onclick: () => game.select(null) }),
      el('div', { class: 'card-head' }, [
        el('div', { class: 'slot' }, [this.img]),
        el('div', {}, [el('div', { class: 'card-name' }, [this.faction, this.name]), this.epithet, this.title]),
      ]),
      this.chips,
      el('div', { class: 'card-bar' }, [el('label', { text: 'Vie' }), el('div', { class: 'bar' }, [this.hp]), this.hpText]),
      (this.xpRow = el('div', { class: 'card-bar' }, [el('label', { text: 'XP' }), el('div', { class: 'bar' }, [this.xp]), this.xpText])),
      el('div', { class: 'card-bar' }, [el('label', { text: 'Ren.' }), el('div', { class: 'bar' }, [this.rn]), this.rnText]),
      el('div', { class: 'card-info' }, [this.info, this.state]),
      this.bonds,
      this.memory,
      this.moves,
    ]);
    game.ui.append(this.root);
    this.sig = '';
    setInterval(() => this.refresh(), 200);
  }

  show(u) {
    this.unit = u;
    this.sig = '';
    this.root.classList.toggle('hidden', !u);
    this.refresh();
  }

  renderStatic(u) {
    this.img.src = this.game.sprites.iconOf(u);
    const k = u.home && u.home.kingdom;
    this.faction.style.background = (k && k.color) || this.game.factionColor(u.faction);
    this.name.textContent = u.clan ? `${u.name} ${u.clan}` : u.name;
    this.epithet.textContent = u.epithet ? `« ${u.epithet} »` : '';
    const rank = u.ruler ? `${u.ruler.kingTitle} · ` : k && k.captains.includes(u) ? 'Capitaine · ' : u.home && u.home.chief === u ? 'Chef du village · ' : '';
    this.title.textContent = rank + (u.isCivilian ? `${u.title} · ${u.age} ans` : `${u.title} · Niv ${u.level} · ${u.age} ans`);
    this.xpRow.classList.toggle('hidden', u.isCivilian);
    const fem = u.persona.sex === 'female';
    const chips = [
      el('span', { class: 'chip size', text: fem ? 'Femme' : 'Homme' }),
      el('span', { class: 'chip temper', text: u.temper.label }),
    ];
    if (u.persona.size !== 'normal') chips.push(el('span', { class: 'chip size', text: u.size.label }));
    for (const t of u.persona.traits) chips.push(el('span', { class: `chip ${BAD.has(t) ? 'bad' : 'good'}`, text: TRAITS[t].label }));
    for (const s of u.scars) chips.push(el('span', { class: 'chip scar', text: SCAR_LABELS[s] }));
    this.chips.replaceChildren(...chips);
    const bonds = [];
    if (u.slave) bonds.push(`Esclave à ${u.slave.master.name} depuis l'an ${u.slave.since} · soumission ${Math.round(u.slave.submission * 100)} %`);
    if (u.formerSlave) bonds.push(`Ancien esclave de ${u.formerSlave.place}`);
    if (u.converted) bonds.push(`Né chez les ${UNIT_TYPES_PLURAL(u)}`);
    if (u.raid) bonds.push(u.raid.kind === 'war' ? `En campagne contre ${u.raid.target.name}` : `En chasse aux esclaves vers ${u.raid.target.name}`);
    if (u.duel) bonds.push(`En duel contre ${u.duel.displayName}`);
    if (k) bonds.push(`${k.name}${k.king && k.king !== u ? ` (${k.kingTitle.toLowerCase()} ${k.king.name})` : ''}`);
    if (u.nemesis) bonds.push(`Ennemi juré : ${u.nemesis.displayName}`);
    if (u.sparedBy && !u.nemesis) bonds.push(`Doit la vie à ${u.sparedBy.displayName}`);
    this.bonds.textContent = bonds.join(' · ');
    this.memory.replaceChildren(...u.memory.slice(0, 3).map((m) => el('div', { text: `· ${MEMORY[m.kind] ? MEMORY[m.kind](m.name) : m.kind}` })));
    if (u.isCivilian) {
      // villageois : famille et campement plutôt que des coups
      const fam = [];
      if (u.parents.length) fam.push(`Parents : ${u.parents.map((p) => p.name).join(' et ')}`);
      if (u.children.length) fam.push(`Enfants : ${u.children.map((c) => c.name).join(', ')}`);
      const c = u.home;
      if (c) fam.push(`${c.name} · ${c.population}/${c.cap} hab. · bois ${c.stock.wood} · pierre ${c.stock.stone} · fer ${c.stock.iron} · or ${c.stock.gold} · nourriture ${c.stock.food}`);
      this.moves.textContent = fam.join(' — ');
    } else this.moves.textContent = u.moves.map((m) => MOVES[m].name).join(' · ');
  }

  refresh() {
    const u = this.unit;
    if (!u) return;
    const c = u.home;
    const sig = `${!!u.duel}|${k0(u)}|${u.slave ? Math.round(u.slave.submission * 20) : '-'}|${!!u.raid}|${u.role}|${u.job}|${!!u.ruler}|${c && c.chief === u}|${c && c.name}|${u.children.length}|${c ? Object.values(c.stock).join(',') + c.population : ''}|${u.level}|${u.age}|${u.epithet}|${u.scars.length}|${u.memory.length}|${u.memory[0] && u.memory[0].t}|${u.nemesis && u.nemesis.id}`;
    if (sig !== this.sig) { this.sig = sig; this.renderStatic(u); }
    if (u.remove || (!u.alive && !u.ko)) {
      this.state.textContent = u.remove ? ' · Disparu' : ' · Tombé au combat';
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
    const k = renownTier(u), lo = RENOWN_TIERS[k].at, hi = RENOWN_TIERS[k + 1] ? RENOWN_TIERS[k + 1].at : lo;
    this.rn.style.width = hi > lo ? `${((u.renown - lo) / (hi - lo)) * 100}%` : '100%';
    this.rnText.textContent = RENOWN_TIERS[k].label;
    const s = u.stats;
    this.info.textContent = `Victimes ${u.kills} · Dégâts ${Math.round(s.damage[0])}-${Math.round(s.damage[1])} · Armure ${s.armor}`;
    this.state.textContent = u.ko ? ' · À terre' : u.escaping ? ' · Fuit, blessé' : u.fleeing ? ' · En fuite' : u.raging ? ' · En rage' : u.buff ? ' · Fureur' : '';
  }
}
