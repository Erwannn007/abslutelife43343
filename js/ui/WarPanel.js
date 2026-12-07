import { el } from './dom.js';
import { bannerURL, ICON_URL } from './theme.js';

// Fenêtre des guerres (bouton épées, en haut à droite), façon WorldBox :
// - le bouton « Vue guerre » : la carte s'assombrit et ne montre que les guerres
//   (une flèche par campagne, sièges, vraies batailles ; voir render/WarMarks.js) ;
// - les guerres en cours : qui attaque qui, depuis quand, forces en présence (soldats),
//   morts et villages pris de chaque camp, qui a l'avantage. Toucher une guerre : vue guerre
//   sur cette guerre seulement (game.warFocus) et caméra sur le front ;
// - les dernières guerres terminées, avec leur vainqueur.
// Quand la vue guerre est active, une étiquette rouge en haut à droite permet de la quitter.
export class WarPanel {
  constructor(game) {
    this.game = game;
    this.viewBtn = el('button', { class: 'btn war-view', onclick: () => this.setView(!game.warView) });
    this.focusRow = el('div', { class: 'war-focus hidden' });
    this.list = el('div', { class: 'realm-list' });
    this.root = el('div', { class: 'panel realm-panel war-panel hidden' }, [
      el('div', { class: 'realm-head' }, [el('b', { text: 'Guerres' }), el('button', { class: 'card-close', text: '×', onclick: () => this.hide() })]),
      this.viewBtn,
      this.focusRow,
      this.list,
    ]);
    this.pillTxt = el('span');
    this.pill = el('button', { class: 'war-pill hidden', onclick: () => this.setView(false) }, [
      el('img', { src: ICON_URL.war, alt: '' }), this.pillTxt, el('img', { class: 'x', src: ICON_URL.close, alt: 'Quitter' }),
    ]);
    game.ui.append(this.root, this.pill);
    this.sig = '';
    setInterval(() => this.refresh(), 1000);
  }

  get isOpen() { return !this.root.classList.contains('hidden'); }
  toggle() { this.isOpen ? this.hide() : this.show(); }
  show() { this.game.realms.hide(); this.root.classList.remove('hidden'); this.sig = ''; this.refresh(); }
  hide() { this.root.classList.add('hidden'); }

  setView(on, focus = null) {
    const g = this.game;
    g.warView = on;
    g.warFocus = on ? focus : null;
    this.sig = '';
    this.refresh();
  }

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
    this.setView(true, r);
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
    // étiquette de la vue guerre
    if (g.warFocus && g.warFocus.state !== 'war') g.warFocus = null;
    this.pill.classList.toggle('hidden', !g.warView || g.mode !== 'play');
    this.pillTxt.textContent = g.warFocus ? `${g.warFocus.a.name} / ${g.warFocus.b.name}` : 'Vue guerre';
    if (!this.isOpen) return;
    const wars = this.wars(), D = g.diplomacy;
    const sig = `${g.warView}|${g.warFocus ? g.warFocus.a.id + '-' + g.warFocus.b.id : ''}|${(D.past || []).length}|` + wars.map((r) => `${r.a.id}-${r.b.id}:${JSON.stringify(r.dead || {})}:${JSON.stringify(r.taken || {})}:${D.power(r.a)}:${D.power(r.b)}`).join('|') + g.clock.year;
    if (sig === this.sig) return;
    this.sig = sig;
    this.viewBtn.textContent = g.warView ? 'Vue guerre : activée' : 'Vue guerre : désactivée';
    this.viewBtn.classList.toggle('green', g.warView);
    if (g.warFocus) {
      this.focusRow.replaceChildren('Seulement : ', this.name(g.warFocus.a), ' contre ', this.name(g.warFocus.b), ' ',
        el('button', { class: 'btn war-all', text: 'Tout montrer', onclick: () => this.setView(true) }));
      this.focusRow.classList.remove('hidden');
    } else this.focusRow.classList.add('hidden');

    const rows = [];
    rows.push(el('div', { class: 'realm-title', text: `Guerres en cours (${wars.length})` }));
    if (!wars.length) rows.push(el('div', { class: 'inset realm-empty', text: 'Aucune guerre : le monde est en paix.' }));
    for (const r of wars.sort((x, y) => (y.losses || 0) - (x.losses || 0))) rows.push(this.row(r));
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
    const focused = g.warFocus === r;
    return el('div', { class: `inset war-row${focused ? ' on' : ''}`, onclick: () => this.goTo(r) }, [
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
