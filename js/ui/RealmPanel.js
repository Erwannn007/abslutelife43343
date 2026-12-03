import { el } from './dom.js';
import { bannerURL } from './theme.js';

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
    const sig = ks.map((k) => `${k.id}:${k.population}:${k.slaves().length}:${k.settlements.length}:${k.king && k.king.id}:${k.settlements.map((s) => s.buildings.length + s.name).join()}`).join('|') + (this.open && this.open.id);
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
    if (this.open !== k) return box;
    const towns = k.settlements.map((c) => el('div', { class: 'realm-town', onclick: (e) => { e.stopPropagation(); this.goTo(c); } }, [
      el('b', { text: `${c === k.capital ? '♛ ' : ''}${c.name}` }),
      el('span', { text: ` ${c.population}/${c.cap} · ${c.count('house')} maisons${c.site ? ' · chantier' : ''} · bois ${c.stock.wood} · pierre ${c.stock.stone} · vivres ${c.stock.food}` }),
    ]));
    return el('div', {}, [box, el('div', { class: 'parch realm-towns' }, towns)]);
  }
}
