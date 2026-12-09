import { el } from './dom.js';
import { bannerURL, ICON_URL } from './theme.js';
import { BAND_KINDS } from '../systems/Bands.js';

// Fenêtre des guerres (bouton épées, en haut à droite), façon WorldBox :
// - les guerres en cours : qui attaque qui, depuis quand, forces en présence (soldats),
//   morts et villages pris de chaque camp, qui a l'avantage. Toucher une guerre : caméra sur
//   le front ;
// - les dernières guerres terminées, avec leur vainqueur.
export class WarPanel {
  constructor(game) {
    this.game = game;
    this.list = el('div', { class: 'realm-list' });
    this.root = el('div', { class: 'panel realm-panel war-panel hidden' }, [
      el('div', { class: 'realm-head' }, [el('b', { text: 'Guerres' }), el('button', { class: 'card-close', text: '×', onclick: () => this.hide() })]),
      this.list,
    ]);
    game.ui.append(this.root);
    this.sig = '';
    setInterval(() => this.refresh(), 1000);
  }

  get isOpen() { return !this.root.classList.contains('hidden'); }
  toggle() { this.isOpen ? this.hide() : this.show(); }
  show() { this.game.realms.hide(); if (this.game.faithPanel) this.game.faithPanel.hide(); this.root.classList.remove('hidden'); this.sig = ''; this.refresh(); }
  hide() { this.root.classList.add('hidden'); }

  wars() {
    const D = this.game.diplomacy;
    return [...D.rels.values()].filter((r) => r.state === 'war' && !r.a.fallen && !r.b.fallen && this.game.contacts.linked(r.a, r.b));
  }

  // le front d'une guerre : la plus grosse campagne, sinon un village assiégé, sinon la capitale visée
  front(r) {
    const g = this.game, w = g.world;
    let best = null;
    for (const e of g.renderer.war.camps) if (e.r.kind === 'war' && (e.r.k === r.a || e.r.k === r.b) && (!best || e.n > best.n)) best = e;
    if (best) return { x: best.x, y: best.y };
    const def = r.attacker === r.a ? r.b : r.a, c = def.capital || def.settlements[0];
    if (!c) return null;
    return { x: (c.tx - c.ty) * 16, y: (c.tx + c.ty + 1) * 8 - w.level(c.tx, c.ty) * 8 };
  }

  goTo(r) {
    const p = this.front(r);
    if (p) this.game.camera.glideTo(p.x, p.y);
    this.hide();
  }

  name(k) {
    const s = el('span', { text: k.name });
    s.style.color = k.banner[3];
    return s;
  }

  flag(k) {
    const f = el('div', { class: 'realm-flag' });
    f.style.backgroundImage = `url("${bannerURL(k.banner)}")`;
    return f;
  }

  refresh() {
    const g = this.game;
    if (!this.isOpen) return;
    const wars = this.wars(), D = g.diplomacy;
    const sig = `${(D.past || []).length}|` + wars.map((r) => `${r.a.id}-${r.b.id}:${JSON.stringify(r.dead || {})}:${JSON.stringify(r.taken || {})}:${D.power(r.a)}:${D.power(r.b)}`).join('|') + g.clock.year
      + '|' + g.bands.list.map((b) => `${b.id}${b.mode}${b.members.length}${b.hire ? b.hire.id : ''}${b.kind}`).join(',') + g.bands.ruins.length;
    if (sig === this.sig) return;
    this.sig = sig;

    const rows = [];
    rows.push(el('div', { class: 'realm-title', text: `Guerres en cours (${wars.length})` }));
    if (!wars.length) rows.push(el('div', { class: 'inset realm-empty', text: 'Aucune guerre : le monde est en paix.' }));
    for (const r of wars.sort((x, y) => (y.losses || 0) - (x.losses || 0))) rows.push(this.row(r));
    // bandes errantes (systems/Bands.js) : toucher une bande = caméra sur elle
    const bands = g.bands.list;
    if (bands.length) {
      rows.push(el('div', { class: 'realm-title', text: `Bandes errantes (${bands.length})` }));
      for (const b of bands) rows.push(this.bandRow(b));
    }
    if (g.bands.ruins.length) rows.push(el('div', { class: 'realm-sub war-ruins', text: `Ruines : ${g.bands.ruins.map((r) => r.name).join(', ')}` }));
    const past = (D.past || []).filter((p) => p.a && p.b);
    if (past.length) {
      rows.push(el('div', { class: 'realm-title', text: 'Guerres terminées' }));
      for (const p of past.slice(0, 8)) {
        rows.push(el('div', { class: 'war-past' }, [
          this.name(p.a), ' – ', this.name(p.b),
          el('span', { class: 'realm-sub', text: ` · an ${p.since} à ${p.end} · ` }),
          p.winner ? el('span', {}, ['vainqueur : ', this.name(p.winner)]) : el('span', { class: 'realm-sub', text: 'match nul' }),
        ]));
      }
    }
    this.list.replaceChildren(...rows);
  }

  bandRow(b) {
    const g = this.game, K = BAND_KINDS[b.kind];
    const doing = b.hire ? ['au service de ', this.name(b.hire)]
      : b.mode === 'raid' && b.target ? [`attaque ${b.target.name}`]
      : b.mode === 'settle' ? ['cherche une terre où s\'établir']
      : b.mode === 'lair' && b.lair ? [`gagne les ruines de ${b.lair.name}`]
      : [b.lair ? `rôde autour des ruines de ${b.lair.name}` : 'erre'];
    const flag = el('div', { class: 'realm-flag' });
    flag.style.backgroundImage = `url("${bannerURL(b.banner)}")`;
    const name = el('b', { text: b.name });
    name.style.color = b.color;
    const lead = b.leader;
    return el('div', { class: 'inset war-row band-row', onclick: () => {
      const x = b.spot.x, y = b.spot.y;
      g.camera.glideTo((x - y) * 16, (x + y) * 8);
      if (lead && lead.alive) g.select(lead);
      this.hide();
    } }, [
      el('div', { class: 'war-sides' }, [
        flag,
        el('div', { class: 'war-mid' }, [
          name,
          el('div', { class: 'realm-sub', text: `${K.label} · ${b.members.length} membre${b.members.length > 1 ? 's' : ''}${lead ? ` · chef : ${lead.name}` : ''}` }),
          el('div', { class: 'realm-sub' }, doing),
        ]),
      ]),
    ]);
  }

  row(r) {
    const g = this.game, D = g.diplomacy, y = g.clock.year;
    const att = r.attacker === r.b ? r.b : r.a, def = att === r.a ? r.b : r.a;
    const pa = D.power(att), pd = D.power(def), dead = r.dead || {}, taken = r.taken || {};
    const da = dead[att.id] || 0, dd = dead[def.id] || 0, ta = taken[att.id] || 0, td = taken[def.id] || 0;
    // avantage : villages pris, pertes infligées, forces restantes
    const score = (ta - td) * 10 + (dd - da) + (pa - pd) * 0.5;
    const lead = Math.abs(score) < 3 ? null : score > 0 ? att : def;
    const bar = el('div', { class: 'war-bar' }, [el('i'), el('i')]);
    const share = pa + pd ? pa / (pa + pd) : 0.5;
    bar.children[0].style.cssText = `width:${Math.round(share * 100)}%;background:${att.color}`;
    bar.children[1].style.cssText = `width:${100 - Math.round(share * 100)}%;background:${def.color}`;
    const years = y - r.since;
    return el('div', { class: 'inset war-row', onclick: () => this.goTo(r) }, [
      el('div', { class: 'war-sides' }, [
        this.flag(att),
        el('div', { class: 'war-mid' }, [
          el('div', { class: 'war-names' }, [this.name(att), el('img', { src: ICON_URL.war, alt: 'contre' }), this.name(def)]),
          el('div', { class: 'realm-sub', text: `Déclarée en l'an ${r.since}${years > 0 ? ` (${years} an${years > 1 ? 's' : ''})` : ''}` }),
        ]),
        this.flag(def),
      ]),
      bar,
      el('div', { class: 'war-stats' }, [
        el('span', { text: `${pa} soldats` }), el('span', { class: 'mid', text: 'forces' }), el('span', { text: `${pd} soldats` }),
        el('span', { text: `${da} morts` }), el('span', { class: 'mid', text: 'pertes' }), el('span', { text: `${dd} morts` }),
        el('span', { text: `${ta} pris` }), el('span', { class: 'mid', text: 'villages' }), el('span', { text: `${td} pris` }),
      ]),
      el('div', { class: 'war-lead' }, lead ? ['Avantage : ', this.name(lead)] : ['Issue indécise']),
    ]);
  }
}
