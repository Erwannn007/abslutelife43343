import { el } from './dom.js';
import { driveOf } from '../entities/drives.js';
import { bannerURL, ICON_URL } from './theme.js';
import { RELATION_LABEL } from '../systems/Diplomacy.js';
import { AGES, TECHS, TECH_KEYS } from '../entities/tech.js';
import { GOODS } from '../systems/Trade.js';
import { courtTab, courtSig } from './Court.js';
import { faithTab, faithSig } from './Faith.js';

// Panneau des royaumes (bouton couronne). Chaque royaume : bannière, nom, âge, souverain,
// chiffres, et la recherche en cours. Toucher un royaume le déplie en trois onglets :
//  - Royaume  : souverain, relations, villages (toucher un village y amène la caméra) ;
//  - Cour     : tableau de hiérarchie façon Nemesis (ui/Court.js) ;
//  - Savoir   : frise des âges, recherche en cours, toutes les techniques par âge (toucher
//               une technique affiche ce qu'elle change) ;
//  - Commerce : bilan, caravanes en route (toucher : suivre le marchand), routes
//               commerciales (toucher : voir les deux villages), réseau de routes, et un
//               bouton pour afficher les routes commerciales sur la carte.
const TABS = [['realm', 'Royaume', 'crown'], ['court', 'Cour', 'star'], ['faith', 'Foi', 'pray'], ['tech', 'Savoir', 'scroll'], ['trade', 'Commerce', 'coin']];

export class RealmPanel {
  constructor(game) {
    this.game = game;
    this.open = null;     // royaume déplié
    this.tab = 'realm';
    this.techSel = null;  // technique dont on lit la description
    this.list = el('div', { class: 'realm-list' });
    this.root = el('div', { class: 'panel realm-panel hidden' }, [
      el('div', { class: 'realm-head' }, [el('b', { text: 'Royaumes' }), el('button', { class: 'card-close', text: '×', onclick: () => this.hide() })]),
      this.list,
    ]);
    game.ui.append(this.root);
    this.sig = '';
    setInterval(() => this.refresh(), 1000);
  }

  toggle() { this.root.classList.contains('hidden') ? this.show() : this.hide(); }
  show() { if (this.game.wars) this.game.wars.hide(); if (this.game.faithPanel) this.game.faithPanel.hide(); this.root.classList.remove('hidden'); this.sig = ''; this.refresh(); }
  // ouvre le panneau déplié sur un royaume, à un onglet (fenêtre de la foi)
  openOn(k, tab = 'realm') { this.open = k; this.tab = tab; this.techSel = null; this.show(); }
  hide() { this.root.classList.add('hidden'); this.game.routeView = null; }

  goTo(c) {
    const w = this.game.world;
    this.game.camera.centerOn((c.tx - c.ty) * 16, (c.tx + c.ty + 1) * 8 - w.level(c.tx, c.ty) * 8);
  }

  goToXY(x, y) { this.game.camera.centerOn((x - y) * 16, (x + y) * 8); }

  redraw() { this.sig = ''; this.refresh(); }

  refresh() {
    if (this.root.classList.contains('hidden')) return;
    const g = this.game, ks = g.kingdoms.alive.sort((a, b) => b.population - a.population);
    const rels = [...g.diplomacy.rels.values()].map((r) => r.state[0] + Math.round(r.opinion / 10)).join('');
    const sig = rels + ks.map((k) => `${k.id}:${k.population}:${k.slaves().length}:${k.captains.map((c) => c.id).join('.')}:${k.settlements.length}:${k.king && k.king.id}:${k.settlements.map((s) => s.buildings.length + s.name).join()}:${k.age}:${(k.techs || []).length}:${k.research}:${Math.floor((k.lore || 0) / Math.max(1, (TECHS[k.research] || { cost: 10 }).cost) * 20)}`).join('|')
      + (this.open ? `${this.open.id}${this.tab}${this.techSel}${this.tab === 'trade' ? this.tradeSig(this.open) : ''}${this.tab === 'court' ? courtSig(g, this.open) : ''}${this.tab === 'faith' ? faithSig(g, this.open) : ''}${this.tab === 'realm' ? this.open.settlements.map((s) => Object.values(s.stock).join('.')).join() : ''}` : '') + (g.routeView ? g.routeView.id : '');
    if (sig === this.sig) return;
    this.sig = sig;
    if (!ks.length) { this.list.replaceChildren(el('div', { class: 'inset realm-empty', text: 'Aucun royaume. Posez des villageois (niveau « Villag. ») pour en fonder un.' })); return; }
    if (this.open && this.open.fallen) this.open = null;
    this.list.replaceChildren(...ks.map((k) => this.row(k)));
  }

  tradeSig(k) { return `${k.tradeY}:${this.game.trade.caravans(k).length}:${k.tradeGold}`; }

  // ---------------------------------------------------------------- ligne d'un royaume
  row(k) {
    const g = this.game, members = k.members(), soldiers = members.filter((m) => m.role === 'soldier').length, slaves = k.slaves().length;
    const flag = el('div', { class: 'realm-flag' });
    flag.style.backgroundImage = `url("${bannerURL(k.banner)}")`;
    const king = k.king && k.king.alive
      ? el('a', { class: 'realm-king', text: `${k.kingTitle} ${k.king.name}${k.king.clan ? ' ' + k.king.clan : ''}`, onclick: (e) => { e.stopPropagation(); g.select(k.king); this.goTo(k.king.home || k.capital); } })
      : el('span', { class: 'realm-king', text: 'Trône vacant' });
    const name = el('div', { class: 'realm-name' }, [el('span', { text: k.name }), this.ageBadge(k)]);
    name.firstChild.style.color = k.banner[3];
    const box = el('div', { class: 'inset realm', onclick: () => { this.open = this.open === k ? null : k; this.techSel = null; if (!this.open) g.routeView = null; this.redraw(); } }, [
      flag,
      el('div', { class: 'realm-body' }, [
        name, king,
        el('div', { class: 'realm-stats', text: `${k.settlements.length} ${k.settlements.length > 1 ? 'colonies' : 'colonie'} · ${members.length} hab. · ${soldiers} soldats${slaves ? ` · ${slaves} esclaves` : ''} · connaît ${[...(k.known || [])].filter((o) => !o.fallen).length} royaume${[...(k.known || [])].filter((o) => !o.fallen).length > 1 ? 's' : ''}` }),
        el('div', { class: 'realm-sub realm-drive', text: `Envie : ${driveOf(k.type).desc}` }),
        this.researchBar(k, true),
      ]),
    ]);
    const rel = g.diplomacy.relationsOf(k).sort((a, b) => (a.state === 'war' ? -2 : a.state === 'alliance' ? -1 : 0) - (b.state === 'war' ? -2 : b.state === 'alliance' ? -1 : 0));
    if (rel.some((r) => r.state === 'war')) box.classList.add('at-war');
    if (this.open !== k) return box;
    const tabs = el('div', { class: 'realm-tabs' }, TABS.map(([id, label, icon]) => el('button', {
      class: `realm-tab${this.tab === id ? ' on' : ''}`,
      onclick: (e) => { e.stopPropagation(); this.tab = id; this.techSel = null; this.redraw(); },
    }, [el('img', { src: ICON_URL[icon], alt: '' }), label])));
    const body = this.tab === 'tech' ? this.techTab(k) : this.tab === 'trade' ? this.tradeTab(k) : this.tab === 'court' ? courtTab(this, k) : this.tab === 'faith' ? faithTab(this, k) : this.realmTab(k, rel);
    return el('div', {}, [box, tabs, el('div', { class: 'inset realm-towns' }, body)]);
  }

  ageBadge(k) {
    const A = AGES[k.age || 0], b = el('span', { class: 'age-badge', text: A.short });
    b.style.background = A.col;
    return b;
  }

  // barre de la recherche en cours (compacte dans la ligne du royaume)
  researchBar(k, small = false) {
    const T = TECHS[k.research];
    if (!T) return el('div', { class: 'realm-sub', text: (k.techs || []).length === TECH_KEYS.length ? 'Tout le savoir du monde est connu' : '' });
    const p = Math.min(1, (k.lore || 0) / T.cost);
    const fill = el('div', { class: 'bar-fill' });
    fill.style.width = `${Math.round(p * 100)}%`;
    return el('div', { class: `research${small ? ' small' : ''}` }, [
      el('img', { src: ICON_URL.scroll, alt: '' }),
      el('span', { text: small ? T.name : `Recherche : ${T.name}` }),
      el('div', { class: 'bar' }, [fill]),
    ]);
  }

  // ---------------------------------------------------------------- onglet Royaume
  realmTab(k, rel) {
    const g = this.game;
    const face = (u, title, big = false) => {
      const sub = [title, u.epithet ? `« ${u.epithet} »` : '', u.nemesis && u.nemesis.alive ? `ennemi juré : ${u.nemesis.name}` : ''].filter(Boolean).join(' · ');
      return el('div', { class: `realm-face${big ? ' big' : ''}`, onclick: (e) => { e.stopPropagation(); g.select(u); this.goTo(u.home || k.capital); } }, [
        el('div', { class: 'pslot' }, [el('img', { src: g.sprites.iconOf(u), alt: '' })]),
        el('div', {}, [el('b', { text: u.name }), el('div', { class: 'realm-sub', text: sub })]),
      ]);
    };
    const board = [];
    if (k.king && k.king.alive) board.push(face(k.king, k.kingTitle, true));
    board.push(el('button', { class: 'btn court-open', text: 'Voir la cour et ses intrigues', onclick: (e) => { e.stopPropagation(); this.tab = 'court'; this.redraw(); } }));
    const relLines = rel.map((r) => {
      const line = el('div', { class: `realm-rel ${r.state}` }, [
        el('b', { text: r.state === 'peace' && r.opinion < -20 ? 'Méfiance' : RELATION_LABEL[r.state] }),
        ' avec ', el('span', { text: r.other.name }), ` (opinion ${r.opinion > 0 ? '+' : ''}${Math.round(r.opinion)})`,
      ]);
      line.querySelector('span').style.color = r.other.banner[3];
      return line;
    });
    const towns = k.settlements.map((c) => el('div', { class: 'realm-town', onclick: (e) => { e.stopPropagation(); this.goTo(c); } }, [
      el('b', { text: `${c === k.capital ? '♛ ' : ''}${c.name}` }),
      el('span', { text: ` ${c.population}/${c.cap}${c.chief && c.chief.alive && c.chief !== k.king ? ` · chef ${c.chief.name}` : ''} · ${c.count('house')} maisons${c.count('market') ? ' · marché' : ''}${c.site ? ' · chantier' : ''}` }),
      el('div', { class: 'realm-stock' }, this.stock(c)),
    ]));
    return [
      el('div', { class: 'realm-board' }, board),
      ...(relLines.length ? [el('div', { class: 'realm-title', text: 'Relations' }), ...relLines] : []),
      el('div', { class: 'realm-title', text: 'Villages' }),
      ...towns,
    ];
  }

  stock(c) {
    const S = c.stock, out = [];
    for (const [res, label] of [['food', 'vivres'], ['wood', 'bois'], ['stone', 'pierre'], ['iron', 'fer'], ['gold', 'or'], ['wool', 'laine']]) {
      if (!S[res] && res !== 'food') continue;
      out.push(el('span', { class: `res res-${res}`, text: `${label} ${Math.floor(S[res] || 0)}` }));
    }
    if (c._herd) out.push(el('span', { class: 'res', text: this.game.fauna.herdLabel(c) }));
    return out;
  }

  // ---------------------------------------------------------------- onglet Savoir
  techTab(k) {
    const g = this.game, age = k.age || 0, techs = k.techs || [];
    // frise des âges
    const strip = el('div', { class: 'age-strip' }, AGES.map((A, i) => {
      const when = (k.ages || []).find((a) => a.age === i);
      const node = el('div', { class: `age-node${i < age ? ' past' : i === age ? ' now' : ''}` }, [
        el('div', { class: 'age-dot' }), el('span', { text: A.short }),
      ]);
      node.firstChild.style.background = i <= age ? A.col : '';
      node.title = when ? `${A.name} : an ${when.year}` : A.name;
      return node;
    }));
    const A = AGES[age], nowCount = techs.filter((t) => TECHS[t].age === age).length;
    const head = el('div', { class: 'tech-head' }, [
      el('b', { text: A.name }),
      el('span', { text: age < AGES.length - 1 ? ` · ${nowCount}/${A.need} techniques pour l'âge suivant` : ' · le sommet' }),
      el('div', { class: 'realm-sub', text: `Savoir : ${g.tech.rate(k).toFixed(1)} par an · ${techs.length}/${TECH_KEYS.length} techniques` }),
    ]);
    const sel = this.techSel && TECHS[this.techSel];
    const detail = sel ? el('div', { class: 'tech-detail' }, [
      el('b', { text: sel.name }), ` (${AGES[sel.age].short}) — ${sel.desc}`,
      sel.needs ? el('div', { class: 'realm-sub', text: `Il faut : ${sel.needs.map((n) => TECHS[n].name).join(', ')}` }) : '',
      el('div', { class: 'realm-sub', text: techs.includes(this.techSel) ? 'Connue' : k.research === this.techSel ? `En recherche · ${Math.floor(k.lore)}/${sel.cost}` : `Coût : ${sel.cost} de savoir` }),
    ]) : el('div', { class: 'realm-sub tech-hint', text: 'Touchez une technique pour voir ce qu\'elle change.' });
    // toutes les techniques, par âge
    const rows = AGES.map((Ag, i) => el('div', { class: 'tech-row' }, [
      el('div', { class: 'tech-age', text: Ag.short }),
      el('div', { class: 'tech-chips' }, TECH_KEYS.filter((key) => TECHS[key].age === i).map((key) => {
        const T = TECHS[key], known = techs.includes(key), cur = k.research === key;
        const open = !known && T.age <= age && (!T.needs || T.needs.every((n) => techs.includes(n)));
        const chip = el('button', {
          class: `tech-chip${known ? ' known' : cur ? ' cur' : open ? ' open' : ' locked'}${this.techSel === key ? ' sel' : ''}`,
          text: T.name,
          onclick: (e) => { e.stopPropagation(); this.techSel = this.techSel === key ? null : key; this.redraw(); },
        });
        if (cur) { const f = el('div', { class: 'chip-fill' }); f.style.width = `${Math.round(Math.min(1, k.lore / T.cost) * 100)}%`; chip.prepend(f); }
        return chip;
      })),
    ]));
    return [strip, head, this.researchBar(k), detail, ...rows];
  }

  // ---------------------------------------------------------------- onglet Commerce
  tradeTab(k) {
    const g = this.game, T = g.trade, out = [];
    const wheel = g.tech.has(k, 'wheel');
    out.push(el('div', { class: 'trade-sum' }, [
      el('div', {}, [el('img', { src: ICON_URL.coin, alt: '' }), el('b', { text: ` ${Math.round(k.tradeY || 0)}` }), ' échangés cette année', el('span', { class: 'realm-sub', text: ` (l'an dernier ${Math.round(k.tradeLast || 0)})` })]),
      el('div', {}, [el('img', { src: ICON_URL.star, alt: '' }), el('b', { text: ` ${k.tradeGold || 0}` }), " pièces d'or gagnées en tout"]),
    ]));
    if (!wheel) out.push(el('div', { class: 'tech-hint', text: 'Ce royaume ne connaît pas encore la roue : pas de marchands.' }));
    // caravanes en route
    const cars = T.caravans(k);
    out.push(el('div', { class: 'realm-title', text: `Caravanes en route (${cars.length})` }));
    for (const m of cars) {
      const t = m.task, goods = Object.entries(m.cargo || {}).map(([r, n]) => `${n} ${GOODS[r] ? GOODS[r].name : r}`).join(', ') || 'à vide';
      out.push(el('div', { class: 'realm-town', onclick: (e) => { e.stopPropagation(); g.select(m); this.goToXY(m.x, m.y); } }, [
        el('img', { class: 'inline-ic', src: ICON_URL.cart, alt: '' }),
        el('b', { text: ` ${m.name}` }),
        el('span', { text: t.leg === 'go' ? ` → ${t.dest.name}` : ` ← retour à ${m.home.name}` }),
        el('div', { class: 'realm-sub', text: `${goods}${t.horse && t.horse.alive ? ' · cheval de bât' : ''}` }),
      ]));
    }
    // routes commerciales
    const routes = T.routesOf(k);
    out.push(el('div', { class: 'realm-title', text: `Routes commerciales (${routes.length})` }));
    if (!routes.length) out.push(el('div', { class: 'realm-sub', text: wheel ? 'Pas encore de voyage.' : '—' }));
    for (const r of routes.slice(0, 10)) {
      const other = r.b.kingdom !== k ? r.b : r.a.kingdom !== k ? r.a : null;
      const line = el('div', { class: 'realm-town', onclick: (e) => { e.stopPropagation(); this.goToXY((r.a.x + r.b.x) / 2, (r.a.y + r.b.y) / 2); g.routeView = k; this.redraw(); } }, [
        el('b', { text: `${r.a.name} ⇄ ${r.b.name}` }),
        el('div', { class: 'realm-sub', text: `${r.trips} voyage${r.trips > 1 ? 's' : ''} · ${Math.round(r.value)} échangés · dernier en l'an ${r.year}${other ? ` · ${other.kingdom.name}` : ''}` }),
      ]);
      if (other) line.querySelector('.realm-sub').style.color = other.kingdom.banner[3];
      out.push(line);
    }
    // réseau de routes
    const [, trails, roads, paved] = g.roads.stats(k);
    out.push(el('div', { class: 'realm-title', text: 'Routes du royaume' }));
    out.push(el('div', { class: 'road-stats' }, [
      el('img', { class: 'inline-ic', src: ICON_URL.road, alt: '' }),
      ` ${trails} sentiers · ${roads} chemins · ${paved} pavées`,
      g.tech.has(k, 'roads') ? '' : el('div', { class: 'realm-sub', text: 'Les chaussées (âge du bronze) paveront les chemins.' }),
    ]));
    const on = g.routeView === k;
    out.push(el('button', {
      class: `btn route-btn${on ? ' on' : ''}`,
      text: on ? 'Cacher les routes commerciales' : 'Voir les routes commerciales',
      onclick: (e) => { e.stopPropagation(); g.routeView = on ? null : k; this.redraw(); },
    }));
    return out;
  }
}
