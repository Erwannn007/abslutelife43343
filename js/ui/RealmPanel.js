import { el } from './dom.js';
import { bannerURL } from './theme.js';
import { RELATION_LABEL } from '../systems/Diplomacy.js';

// Panneau des royaumes (bouton couronne) : bannière, nom, souverain, villages, habitants,
// soldats. Toucher un royaume déplie ses villages ; toucher un village y amène la caméra ;
// toucher le souverain ouvre sa fiche.
export class RealmPanel {
  constructor(game) {
    this.game = game;
    this.open = null;   // royaume déplié
    this.list = el('div', { class: 'realm-list' });
    this.root = el('div', { class: 'wood realm-panel hidden' }, [
      el('div', { class: 'realm-head' }, [el('b', { text: 'Royaumes' }), el('button', { class: 'card-close', text: '×', onclick: () => this.hide() })]),
      this.list,
    ]);
    game.ui.append(this.root);
    this.sig = '';
    setInterval(() => this.refresh(), 1000);
  }

  toggle() { this.root.classList.contains('hidden') ? this.show() : this.hide(); }
  show() { this.root.classList.remove('hidden'); this.sig = ''; this.refresh(); }
  hide() { this.root.classList.add('hidden'); }

  goTo(c) {
    const w = this.game.world;
    this.game.camera.centerOn((c.tx - c.ty) * 16, (c.tx + c.ty + 1) * 8 - w.level(c.tx, c.ty) * 8);
  }

  refresh() {
    if (this.root.classList.contains('hidden')) return;
    const ks = this.game.kingdoms.alive.sort((a, b) => b.population - a.population);
    const rels = [...this.game.diplomacy.rels.values()].map((r) => r.state[0] + Math.round(r.opinion / 10)).join('');
    const sig = rels + ks.map((k) => `${k.id}:${k.population}:${k.slaves().length}:${k.captains.map((c) => c.id).join('.')}:${k.settlements.length}:${k.king && k.king.id}:${k.settlements.map((s) => s.buildings.length + s.name).join()}`).join('|') + (this.open && this.open.id);
    if (sig === this.sig) return;
    this.sig = sig;
    if (!ks.length) { this.list.replaceChildren(el('div', { class: 'parch realm-empty', text: 'Aucun royaume. Posez des villageois (niveau « Villag. ») pour en fonder un.' })); return; }
    this.list.replaceChildren(...ks.map((k) => this.row(k)));
  }

  row(k) {
    const members = k.members(), soldiers = members.filter((m) => m.role === 'soldier').length, slaves = k.slaves().length;
    const flag = el('div', { class: 'realm-flag' });
    flag.style.backgroundImage = `url("${bannerURL(k.banner)}")`;
    const king = k.king && k.king.alive
      ? el('a', { class: 'realm-king', text: `${k.kingTitle} ${k.king.name}${k.king.clan ? ' ' + k.king.clan : ''}`, onclick: (e) => { e.stopPropagation(); this.game.select(k.king); this.goTo(k.king.home || k.capital); } })
      : el('span', { class: 'realm-king', text: 'Trône vacant' });
    const name = el('div', { class: 'realm-name', text: k.name });
    name.style.color = k.banner[1];
    const box = el('div', { class: 'parch realm', onclick: () => { this.open = this.open === k ? null : k; this.sig = ''; this.refresh(); } }, [
      flag,
      el('div', { class: 'realm-body' }, [
        name, king,
        el('div', { class: 'realm-stats', text: `${k.settlements.length} ${k.settlements.length > 1 ? 'colonies' : 'colonie'} · ${members.length} hab. · ${soldiers} soldats${slaves ? ` · ${slaves} esclaves` : ''} · fondé en l'an ${k.founded}` }),
      ]),
    ]);
    // relations : la guerre d'abord, puis les alliances, puis la méfiance
    const rel = this.game.diplomacy.relationsOf(k).sort((a, b) => (a.state === 'war' ? -2 : a.state === 'alliance' ? -1 : 0) - (b.state === 'war' ? -2 : b.state === 'alliance' ? -1 : 0));
    const war = rel.some((r) => r.state === 'war');
    if (war) box.classList.add('at-war');
    if (this.open !== k) return box;
    const towns = k.settlements.map((c) => el('div', { class: 'realm-town', onclick: (e) => { e.stopPropagation(); this.goTo(c); } }, [
      el('b', { text: `${c === k.capital ? '♛ ' : ''}${c.name}` }),
      el('span', { text: ` ${c.population}/${c.cap}${c.chief && c.chief.alive && c.chief !== k.king ? ` · chef ${c.chief.name}` : ''} · ${c.count('house')} maisons${c.site ? ' · chantier' : ''} · bois ${c.stock.wood} · pierre ${c.stock.stone} · vivres ${c.stock.food}${c.stock.wool ? ` · laine ${c.stock.wool}` : ''}${c._herd ? ` · ${this.game.fauna.herdLabel(c)}` : ''}` }),
    ]));
    // tableau de hiérarchie : souverain, capitaines (avec leurs rivalités), chefs de village
    const face = (u, title, big = false) => {
      const sub = [title, u.epithet ? `« ${u.epithet} »` : '', u.nemesis && u.nemesis.alive ? `ennemi juré : ${u.nemesis.name}` : ''].filter(Boolean).join(' · ');
      return el('div', { class: `realm-face${big ? ' big' : ''}`, onclick: (e) => { e.stopPropagation(); this.game.select(u); this.goTo(u.home || k.capital); } }, [
        el('div', { class: 'slot' }, [el('img', { src: this.game.sprites.iconOf(u), alt: '' })]),
        el('div', {}, [el('b', { text: u.name }), el('div', { class: 'realm-sub', text: sub })]),
      ]);
    };
    const board = [];
    if (k.king && k.king.alive) board.push(face(k.king, k.kingTitle, true));
    const caps = k.captains.filter((c) => c.alive);
    if (caps.length) board.push(el('div', { class: 'realm-caps' }, caps.map((c) => face(c, `Capitaine · niv ${c.level}`))));
    const relLines = rel.map((r) => {
      const line = el('div', { class: `realm-rel ${r.state}` }, [
        el('b', { text: r.state === 'peace' && r.opinion < -20 ? 'Méfiance' : RELATION_LABEL[r.state] }),
        ' avec ', el('span', { text: r.other.name }), ` (opinion ${r.opinion > 0 ? '+' : ''}${Math.round(r.opinion)})`,
      ]);
      line.querySelector('span').style.color = r.other.banner[1];
      return line;
    });
    return el('div', {}, [box, el('div', { class: 'parch realm-towns' }, [
      el('div', { class: 'realm-board' }, board),
      ...(relLines.length ? [el('div', { class: 'realm-title', text: 'Relations' }), ...relLines] : []),
      el('div', { class: 'realm-title', text: 'Villages' }),
      ...towns,
    ])]);
  }
}
