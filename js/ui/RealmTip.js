import { el } from './dom.js';
import { bannerURL } from './theme.js';
import { fromIso } from '../render/iso.js';

// Fiche d'un royaume en vue de carte (très dézoomé), façon WorldBox : survoler un territoire
// à la souris, ou le toucher, affiche une petite fiche (bannière, nom, souverain, chiffres,
// guerres) près du doigt. Le royaume choisi est éclairci sur la carte et les royaumes en
// guerre contre lui clignotent lentement en rouge (Renderer.renderOverview → Overview.drawFocus).
// Toucher la fiche ouvre le panneau des royaumes déplié sur lui. Hors vue de carte : rien.
export class RealmTip {
  constructor(game) {
    this.game = game;
    this.k = null;       // royaume montré
    this.pinned = false; // choisi au doigt (reste jusqu'au prochain toucher) plutôt que survolé
    this.root = el('div', { class: 'panel realm-tip hidden', onclick: () => this.details() });
    game.ui.append(this.root);
    this.x = this.y = 0;
    setInterval(() => { if (this.k) this.render(); }, 1000);
  }

  // royaume sous un point de l'écran (pixels CSS)
  at(sx, sy) {
    const g = this.game, w = g.world;
    if (!w || !g.kingdoms) return null;
    const p = g.camera.screenToWorld(sx, sy);
    let q = fromIso(p.x, p.y);
    for (let i = 0; i < 3; i++) q = fromIso(p.x, p.y + w.groundZ(q.x, q.y));
    const tx = Math.floor(q.x), ty = Math.floor(q.y);
    if (tx < 0 || ty < 0 || tx >= w.w || ty >= w.h || !w.owner[ty * w.w + tx]) return null;
    const k = g.kingdoms.kingdomAt(tx, ty);
    return k && !k.fallen ? k : null;
  }

  // souris sans bouton
  hover(sx, sy) {
    if (this.pinned) return;
    this.show(this.at(sx, sy), sx, sy);
  }

  // toucher / clic : épingle la fiche (ou la retire hors des territoires)
  pick(sx, sy) {
    const k = this.at(sx, sy);
    this.pinned = !!k;
    this.show(k, sx, sy);
  }

  show(k, sx, sy) {
    this.x = sx; this.y = sy;
    if (k !== this.k) { this.k = k; this.render(); }
    if (k) this.place();
  }

  clear() {
    if (!this.k && !this.pinned) return;
    this.k = null;
    this.pinned = false;
    this.root.classList.add('hidden');
  }

  // ennemis en guerre ouverte contre k
  foes(k) {
    const out = [];
    if (!k) return out;
    for (const r of this.game.diplomacy.rels.values()) {
      if (r.state !== 'war') continue;
      const o = r.a === k ? r.b : r.b === k ? r.a : null;
      if (o && !o.fallen) out.push(o);
    }
    return out;
  }

  details() {
    const g = this.game, k = this.k;
    if (!k) return;
    g.realms.open = k;
    g.realms.tab = 'realm';
    g.realms.show();
    this.clear();
  }

  render() {
    const k = this.k;
    if (!k || k.fallen) { this.k = null; this.root.classList.add('hidden'); return; }
    const members = k.members(), soldiers = members.filter((m) => m.role === 'soldier').length;
    const flag = el('div', { class: 'realm-flag' });
    flag.style.backgroundImage = `url("${bannerURL(k.banner)}")`;
    const name = el('b', { class: 'tip-name', text: k.name });
    name.style.color = k.banner[3];
    const king = k.king && k.king.alive ? `${k.kingTitle} ${k.king.name}` : 'Trône vacant';
    const foes = this.foes(k);
    const war = foes.length
      ? el('div', { class: 'tip-war' }, [el('span', { text: 'En guerre : ' }), ...foes.flatMap((o, i) => { const s = el('span', { text: o.name }); s.style.color = o.banner[3]; return i ? [el('span', { text: ', ' }), s] : [s]; })])
      : el('div', { class: 'tip-peace', text: 'En paix' });
    this.root.replaceChildren(
      el('div', { class: 'tip-head' }, [flag, el('div', {}, [name, el('div', { class: 'tip-sub', text: king })])]),
      el('div', { class: 'tip-sub', text: `${k.settlements.length} ${k.settlements.length > 1 ? 'villages' : 'village'} · ${members.length} hab. · ${soldiers} soldats` }),
      war,
      el('div', { class: 'tip-more', text: this.pinned ? 'Toucher la fiche : détails' : 'Clic : épingler la fiche' }),
    );
    this.root.classList.remove('hidden');
    this.place();
  }

  // près du pointeur, sans sortir de l'écran
  place() {
    const r = this.root, W = innerWidth, H = innerHeight;
    const w = r.offsetWidth, h = r.offsetHeight;
    let x = this.x + 16, y = this.y + 16;
    if (x + w > W - 6) x = this.x - w - 16;
    if (y + h > H - 170) y = this.y - h - 16;
    r.style.left = `${Math.max(6, x)}px`;
    r.style.top = `${Math.max(60, y)}px`;
  }
}
