import { el } from './dom.js';
import { ICON_URL } from './theme.js';
import { laws, setLaw, resetLaws, LAW_GROUPS, LAW_LIST, changedLaws } from '../core/laws.js';

// Lois du monde (façon WorldBox) : une fenêtre de curseurs et d'interrupteurs, par familles
// (Vie, Royaumes, Guerre, Foi). Ouverte depuis le menu ; chaque changement agit tout de suite
// (les systèmes lisent `laws` à chaque pas) et reste gardé sur l'appareil (core/laws.js).
const fmt = (v) => (v === 0 ? 'aucune' : `×${String(v).replace('.', ',')}`);

export class WorldLaws {
  constructor(game) {
    this.game = game;
    this.paints = [];
    this.tab = LAW_GROUPS[0].id;
    this.tabs = el('div', { class: 'laws-tabs' });
    this.list = el('div', { class: 'laws-list' });
    this.root = el('div', { class: 'menu-screen save-screen laws-screen hidden' }, [
      el('div', { class: 'panel save-panel laws-panel' }, [
        el('div', { class: 'realm-head' }, [el('b', { text: 'Lois du monde' }), el('button', { class: 'card-close', text: '×', onclick: () => this.close() })]),
        this.tabs,
        this.list,
        el('div', { class: 'menu-row laws-foot' }, [
          el('button', { class: 'btn', text: 'Par défaut', onclick: () => { resetLaws(); this.render(); } }),
          el('button', { class: 'btn green', text: '‹ Retour', onclick: () => this.close() }),
        ]),
      ]),
    ]);
    game.ui.append(this.root);
  }

  open() {
    this.root.classList.remove('hidden');
    this.game.menu.hide();
    this.render();
  }

  close() {
    this.hide();
    this.game.menu.show(this.game.mode === 'play');
  }

  hide() { this.root.classList.add('hidden'); }

  render() {
    // onglets : une famille de lois chacun, avec le nombre de lois changées
    this.tabs.replaceChildren(...LAW_GROUPS.map((G) => {
      const n = G.laws.filter((l) => laws[l.id] !== l.def).length;
      return el('button', { class: `btn laws-tab${G.id === this.tab ? ' on' : ''}`, onclick: () => { this.tab = G.id; this.render(); } }, [
        el('img', { src: ICON_URL[G.icon], alt: '' }), G.label, n ? el('span', { class: 'laws-dot', text: String(n) }) : null,
      ].filter(Boolean));
    }));
    const G = LAW_GROUPS.find((x) => x.id === this.tab);
    this.list.replaceChildren(...G.laws.map((l) => this.row(l)));
    this.list.scrollTop = 0;
  }

  row(l) {
    const val = el('span', { class: 'laws-val' });
    const line = el('div', { class: 'inset laws-row' });
    const paint = () => {
      const v = laws[l.id];
      line.classList.toggle('changed', v !== l.def);
      if (l.bool) { val.textContent = v ? 'oui' : 'non'; val.classList.toggle('off', !v); return; }
      val.textContent = fmt(v);
      val.classList.toggle('off', v === 0);
      lo.disabled = l.steps.indexOf(v) <= 0;
      hi.disabled = l.steps.indexOf(v) >= l.steps.length - 1;
    };
    const step = (d) => { const i = l.steps.indexOf(laws[l.id]); setLaw(l.id, l.steps[Math.max(0, Math.min(l.steps.length - 1, i + d))]); paint(); this.paintTabs(); };
    const lo = el('button', { class: 'btn laws-step', text: '−', onclick: () => step(-1) });
    const hi = el('button', { class: 'btn laws-step', text: '+', onclick: () => step(1) });
    const ctrl = l.bool
      ? el('button', { class: 'btn laws-toggle', onclick: () => { setLaw(l.id, !laws[l.id]); paint(); this.paintTabs(); } }, [val])
      : el('div', { class: 'laws-ctrl' }, [lo, val, hi]);
    line.append(el('div', { class: 'laws-text' }, [el('b', { text: l.label }), el('small', { text: l.desc })]), ctrl);
    paint();
    return line;
  }

  // pastilles des onglets (nombre de lois changées) sans tout refaire
  paintTabs() {
    LAW_GROUPS.forEach((G, i) => {
      const b = this.tabs.children[i], n = G.laws.filter((l) => laws[l.id] !== l.def).length;
      let dot = b.querySelector('.laws-dot');
      if (!n) { if (dot) dot.remove(); return; }
      if (!dot) b.append((dot = el('span', { class: 'laws-dot' })));
      dot.textContent = String(n);
    });
    this.game.menu.paintLaws && this.game.menu.paintLaws();
  }
}

export { LAW_LIST, changedLaws };
