import { godAs } from '../systems/Faith.js';
import { el } from './dom.js';
import { LEVEL_XP } from '../entities/unitTypes.js';
import { TRAITS } from '../entities/personality.js';
import { MOVES } from '../systems/moves.js';
import { RENOWN_TIERS, renownTier } from '../systems/Nemesis.js';
import { BAND_KINDS } from '../systems/Bands.js';
import { SCAR_LABELS } from '../render/models/common.js';
import { siblingsOf, FRIEND, RIVAL } from '../systems/Social.js';
import { AMBITIONS } from '../systems/Ambitions.js';

// Traits négatifs (pastille rouge), les autres sont positifs (verte).
const BAD = new Set(['frail', 'clumsy', 'slow']);
const UNIT_TYPES_PLURAL = (u) => u.type.plural.toLowerCase();
const k0 = (u) => { const k = u.home && u.home.kingdom; return k ? `${k.id}${k.captains.includes(u) ? 'c' : ''}` : '-'; };

// Rêves accomplis (fiche).
const ACHIEVED = { crown: 'la couronne', glory: 'la légende', chief: 'chef du village', found: 'son propre village', master: 'maître de son métier', family: 'une grande famille', freedom: 'la liberté', conquest: 'la conquête', prosper: 'un royaume prospère' };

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
  married: (n) => `A épousé ${n}`,
  heartbroken: (n) => `A eu le cœur brisé par ${n}`,
  divorced: (n) => `S'est séparé de ${n}`,
  betrayed: (n) => `Trahi par ${n}`,
  widowed: (n) => `A perdu ${n}, l'amour de sa vie`,
  lost_child: (n) => `A perdu son enfant, ${n}`,
  lost_parent: (n) => `A perdu son parent, ${n}`,
  lost_sibling: (n) => `A perdu ${n}, du même sang`,
  lost_friend: (n) => `A perdu son ami ${n}`,
  spouse_taken: (n) => `On lui a enlevé ${n}`,
  lost_sweetheart: (n) => `A perdu ${n}, son amour de jeunesse`,
  lost_love: (n) => `A perdu ${n}, qu'il aimait en secret`,
  faithful: (n) => `A juré fidélité à ${n}, par-delà la mort`,
  moved_on: (n) => `A fini par oublier ${n}`,
  forget_war: (n) => `Est parti à la guerre pour oublier ${n}`,
  eloped: (n) => `S'est enfui avec ${n}`,
  separated: (n) => `A été séparé de force de ${n}`,
  freed_for_love: (n) => `Affranchi par amour par ${n}`,
  dream_done: () => 'A réalisé le rêve de sa vie',
  dream_lost: () => 'A renoncé à son rêve',
  ousted_by: (n) => `Chassé de sa place de chef par ${n}`,
  adopted: (n) => `A recueilli ${n}, orphelin`,
};

// Fiche de l'individu sélectionné, fenêtre façon WorldBox : portrait, nom et surnom, grade,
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
    this.family = el('div', { class: 'card-family' });
    this.dream = el('div', { class: 'card-dream' });
    this.memory = el('div', { class: 'card-memory' });
    this.moves = el('div', { class: 'card-moves' });
    this.ribbon = el('div', { class: 'win-title' });
    this.root = el('div', { class: 'panel unit-card hidden' }, [
      this.ribbon,
      el('button', { class: 'card-close', text: '×', onclick: () => game.select(null) }),
      el('div', { class: 'card-head' }, [
        el('div', { class: 'pslot' }, [this.img]),
        el('div', {}, [el('div', { class: 'card-name' }, [this.faction, this.name]), this.epithet, this.title]),
      ]),
      this.chips,
      el('div', { class: 'card-bar' }, [el('label', { text: 'Vie' }), el('div', { class: 'bar' }, [this.hp]), this.hpText]),
      (this.xpRow = el('div', { class: 'card-bar' }, [el('label', { text: 'XP' }), el('div', { class: 'bar' }, [this.xp]), this.xpText])),
      el('div', { class: 'card-bar' }, [el('label', { text: 'Ren.' }), el('div', { class: 'bar' }, [this.rn]), this.rnText]),
      el('div', { class: 'card-info' }, [this.info, this.state]),
      this.bonds,
      this.dream,
      this.family,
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
    this.faction.style.background = (u.band && u.band.color) || (k && k.color) || this.game.factionColor(u.faction);
    this.name.textContent = u.clan ? `${u.name} ${u.clan}` : u.name;
    this.ribbon.textContent = (u.type && u.type.name) || 'Fiche';
    this.epithet.textContent = u.epithet ? `« ${u.epithet} »` : '';
    const rank = u.ruler ? `${u.ruler.kingTitle} · ` : u.band && u.band.leader === u ? `Chef${u.persona.sex === 'female' ? 'fe' : ''} de bande · ` : k && k.captains.includes(u) ? 'Capitaine · ' : u.home && u.home.chief === u ? 'Chef du village · ' : '';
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
    if (u.band) {
      const B = u.band, K = BAND_KINDS[B.kind];
      bonds.push(`${B.name} · ${K.label}${B.hire ? ` au service de ${B.hire.name}` : ''} · ${B.members.length} membre${B.members.length > 1 ? 's' : ''}`);
    } else if (u.outlaw) bonds.push('Hors-la-loi, sans foyer');
    if (u.raid) bonds.push(u.raid.kind === 'war' ? `En campagne contre ${u.raid.target.name}` : u.raid.kind === 'hunt' ? `Traque ${u.raid.target.name}` : u.raid.kind === 'pillage' ? `En pillage vers ${u.raid.target.name}` : `En chasse aux esclaves vers ${u.raid.target.name}`);
    if (u.duel) bonds.push(`En duel contre ${u.duel.displayName}`);
    if (k) bonds.push(`${k.name}${k.king && k.king !== u ? ` (${k.kingTitle.toLowerCase()} ${k.king.name})` : ''}`);
    // la foi : prêtre, prophète, élu de son dieu (systems/Faith.js)
    const god = k && k.faith ? k.faith.god : null;
    if (god && u.prophet) bonds.push(`${fem ? 'Prophétesse' : 'Prophète'} ${godAs(god, 'de')}`);
    else if (god && (u.deeds.graces || 0) >= 2) bonds.push(`${fem ? 'Élue' : 'Élu'} ${godAs(god, 'de')}`);
    if (god && u.priest) bonds.push(`Sert ${god}`);
    if (u.nemesis) bonds.push(`Ennemi juré : ${u.nemesis.displayName}`);
    if (u.sparedBy && !u.nemesis) bonds.push(`Doit la vie à ${u.sparedBy.displayName}`);
    this.bonds.textContent = bonds.join(' · ');
    this.renderFamily(u);
    // le rêve d'une vie
    const a = u.ambition, Y = this.game.clock.year;
    this.dream.textContent = a ? `Rêve : ${AMBITIONS[a.kind].label(u)}${Y - a.since >= 1 ? ` (depuis ${Y - a.since} an${Y - a.since > 1 ? 's' : ''})` : ''}`
      : u.achieved && u.achieved.length ? `Rêve accompli : ${u.achieved.length > 1 ? `${u.achieved.length} rêves` : ACHIEVED[u.achieved[0]] || 'oui'}` : '';
    this.memory.replaceChildren(...u.memory.slice(0, 3).map((m) => el('div', { text: `· ${MEMORY[m.kind] ? MEMORY[m.kind](m.name) : m.kind}` })));
    if (u.isCivilian) {
      // villageois : famille et campement plutôt que des coups
      const fam = [];
      const c = u.home;
      if (c) fam.push(`${c.name} · ${c.population}/${c.cap} hab. · bois ${c.stock.wood} · pierre ${c.stock.stone} · fer ${c.stock.iron} · or ${c.stock.gold} · nourriture ${c.stock.food}${c.stock.wool ? ` · laine ${c.stock.wool}` : ''}`);
      if (c && c._herd) fam.push(`Troupeau : ${this.game.fauna.herdLabel(c)}`);
      this.moves.textContent = fam.join(' — ');
    } else this.moves.textContent = u.moves.map((m) => MOVES[m].name).join(' · ');
  }

  // Famille et relations : chaque nom se touche pour ouvrir la fiche de la personne.
  renderFamily(u) {
    const g = this.game, f = u.persona.sex === 'female', rows = [];
    const link = (o) => {
      const gone = !o.alive && !o.ko;
      const s = el('span', { class: `card-link${gone ? ' gone' : ''}`, text: gone ? `${o.name} †` : o.name });
      if (!gone) s.onclick = () => { if (o.alive && !o.remove && g.units.includes(o)) g.select(o); };
      return s;
    };
    const row = (label, list, cls = '') => {
      if (!list.length) return;
      const parts = [el('b', { text: `${label} : ` })];
      list.forEach((o, i) => { if (i) parts.push(i === list.length - 1 && label !== 'Enfants' ? ' et ' : ', '); parts.push(typeof o === 'string' ? o : link(o)); });
      rows.push(el('div', { class: cls }, parts));
    };
    if (u.spouse) row(u.spouse.persona.sex === 'female' ? 'Épouse' : 'Mari', [u.spouse]);
    else if (u.widowOf && u.widowOf === u.faithfulTo) row(f ? 'Veuve fidèle de' : 'Veuf fidèle de', [u.widowOf]);
    else if (u.widowOf) row(f ? 'Veuve de' : 'Veuf de', [u.widowOf]);
    if (u.lover) row('Liaison secrète', [u.lover], 'secret');
    if (u.forbidden) row('Amour interdit', [u.forbidden], 'secret');
    if (u.longing) row(`Amour sans retour (chagrin ${Math.round((u.grief || 0) * 100)} %)`, [u.longing], 'secret');
    if (u.faithfulTo && u.faithfulTo !== u.widowOf) row('Fidèle pour toujours à', [u.faithfulTo]);
    else if (u.sweetheart && u.sweetheart !== u.spouse) row('Amour de jeunesse', [u.sweetheart]);
    else if (u.sweetheart && u.sweetheart === u.spouse) rows.push(el('div', { class: 'secret' }, ['Marié' + (f ? 'e' : '') + ' à son amour de jeunesse']));
    if (u.parents.length) row(u.bastard ? (f ? 'Bâtarde de' : 'Bâtard de') : f ? 'Fille de' : 'Fils de', u.parents);
    if (u.trueFather) row(u.bastard ? 'Vrai père (su de tous)' : 'Vrai père (secret)', [u.trueFather], 'secret');
    const sib = siblingsOf(u).filter((s) => s.alive);
    row('Frères et sœurs', sib.slice(0, 4));
    row('Enfants', u.children.slice(-6));
    if (u.bonds) {
      const alive = [...u.bonds].filter(([o]) => o.alive && o !== u.spouse && o !== u.lover && !u.parents.includes(o) && !u.children.includes(o) && !sib.includes(o));
      row('Amis', alive.filter(([, v]) => v >= FRIEND).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([o]) => o));
      row('Rivaux', alive.filter(([, v]) => v <= RIVAL).sort((a, b) => a[1] - b[1]).slice(0, 2).map(([o]) => o), 'rival');
    }
    this.family.replaceChildren(...rows);
  }

  familySig(u) {
    let fr = 0;
    if (u.bonds) for (const [o, v] of u.bonds) if (o.alive && (v >= FRIEND || v <= RIVAL)) fr = fr * 31 + o.id * (v > 0 ? 1 : 7);
    return `${u.forbidden && u.forbidden.id}|${u.longing && u.longing.id}|${Math.round((u.grief || 0) * 20)}|${u.faithfulTo && u.faithfulTo.id}|${u.sweetheart && u.sweetheart.id}|${u.spouse && u.spouse.id}|${u.lover && u.lover.id}|${u.widowOf && u.widowOf.id}|${!!u.bastard}|${fr}|${u.children.filter((c) => c.alive).length}`;
  }

  refresh() {
    const u = this.unit;
    if (!u) return;
    const c = u.home;
    const sig = `${!!u.duel}|${k0(u)}|${u.slave ? Math.round(u.slave.submission * 20) : '-'}|${!!u.raid}|${u.band ? u.band.id + (u.band.hire ? 'h' : '') + u.band.members.length : u.outlaw ? 'o' : ''}|${u.role}|${u.job}|${!!u.ruler}|${c && c.chief === u}|${c && c.name}|${u.children.length}|${c ? Object.values(c.stock).join(',') + c.population : ''}|${u.level}|${u.age}|${u.epithet}|${u.scars.length}|${u.memory.length}|${u.memory[0] && u.memory[0].t}|${u.nemesis && u.nemesis.id}|${this.familySig(u)}|${u.ambition ? u.ambition.kind + u.ambition.since : '-'}|${u.achieved ? u.achieved.length : 0}`;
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
