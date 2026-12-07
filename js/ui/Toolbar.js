import { el } from './dom.js';
import { MAX_LEVEL } from '../entities/unitTypes.js';
import { ICON_URL } from './theme.js';
import { BRUSH_SIZES, undoTerrain, undoCount } from '../tools/tools.js';

// Barre de pouvoirs du bas, copiée de WorldBox : bande anthracite sur toute la largeur, onglets
// d'icônes centrés posés dessus (rouge = ouvert), gros bouton rouge « retour » à gauche (revient à
// « Regarder »), pouvoirs sur deux rangées rangés par familles (`groups` de la catégorie).
// Le pouvoir choisi est rappelé sur le bord gauche de l'écran, avec une croix rouge pour le lâcher.
// Le sélecteur de niveau n'apparaît qu'avec les peuples, la taille du pinceau qu'avec le terrain.
export class Toolbar {
  constructor(game) {
    this.game = game;
    this.cats = game.toolCats;
    this.slots = new Map(); // outil → { btn, img }
    const slot = (tool) => {
      const img = el('img', { src: tool.icon(game), alt: tool.label });
      const btn = el('button', { class: 'pslot', onclick: () => this.select(tool) }, [img]);
      // survol à la souris : le nom du pouvoir s'affiche tant que le pointeur reste dessus
      btn.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') this.renderTag(tool, true); });
      btn.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') this.tag.classList.add('hidden'); });
      this.slots.set(tool, { btn, img });
      return btn;
    };
    this.pages = new Map(this.cats.map((c) => [c, c.tools.map(slot)]));

    this.stars = el('div', { class: 'stars' });
    this.levelTxt = el('div');
    this.levelBtn = el('button', { class: 'pslot level', onclick: () => this.cycleLevel() }, [el('div', {}, [this.stars, this.levelTxt])]);

    // taille du pinceau (onglet Terrain) : un carré qui grandit
    this.dot = el('div', { class: 'brush-dot' });
    this.brushTxt = el('div');
    this.brushBtn = el('button', { class: 'pslot level brush', onclick: () => this.cycleBrush() }, [el('div', {}, [this.dot, this.brushTxt])]);

    // annuler le dernier trait de terrain
    this.undoTxt = el('div');
    this.undoBtn = el('button', { class: 'pslot level undo', title: 'Annuler le dernier trait', onclick: () => undoTerrain(game) }, [
      el('div', {}, [el('img', { src: ICON_URL.undo, alt: '' }), this.undoTxt]),
    ]);

    this.tabs = new Map(this.cats.map((c) => {
      const b = el('button', { class: 'tool-tab', title: c.label, onclick: () => this.open(c) }, [el('img', { src: ICON_URL[c.icon], alt: c.label })]);
      return [c, b];
    }));
    this.tag = el('div', { class: 'panel tool-tag hidden' });
    this.page = el('div', { class: 'tool-page' });
    // gros bouton rouge à gauche (comme WorldBox) : lâcher le pouvoir, revenir à « Regarder »
    this.back = el('button', { class: 'back-btn', title: 'Regarder', onclick: () => this.select(game.tools[0]) }, [el('img', { src: ICON_URL.back, alt: 'Retour' })]);
    // rappel du pouvoir choisi, sur le bord gauche, avec sa croix rouge
    this.curImg = el('img', { alt: '' });
    this.current = el('div', { class: 'tool-current hidden' }, [
      el('div', { class: 'pslot on' }, [this.curImg]),
      el('button', { class: 'tool-cancel', onclick: () => this.select(game.tools[0]) }, [el('img', { src: ICON_URL.close, alt: 'Annuler' })]),
    ]);
    this.root = el('div', { class: 'toolbar hidden' }, [
      this.tag,
      this.current,
      el('div', { class: 'tool-tabs' }, [...this.tabs.values()]),
      el('div', { class: 'hotbar' }, [this.back, this.page]),
    ]);
    game.ui.append(this.root);
    this.open(this.cats[0]);
    this.select(game.tool);
    this.renderLevel();
    this.renderBrush();
    this.renderUndo();
  }

  renderUndo() {
    const n = undoCount(this.game);
    this.undoTxt.textContent = n ? `Annuler ${n}` : 'Annuler';
    this.undoBtn.disabled = !n;
  }

  cycleBrush() {
    this.game.brushSize = (this.game.brushSize + 1) % BRUSH_SIZES.length;
    this.renderBrush();
  }

  renderBrush() {
    const n = BRUSH_SIZES[this.game.brushSize], px = 6 + n * 3;
    this.dot.style.width = this.dot.style.height = `${px}px`;
    this.brushTxt.textContent = `Pinceau ${n}`;
  }

  // Ouvre une catégorie (la planche montre ses outils).
  open(cat) {
    this.cat = cat;
    for (const [c, b] of this.tabs) b.classList.toggle('on', c === cat);
    // la taille du pinceau d'abord (la planche du terrain défile)
    if (cat.brush) this.renderUndo();
    // pouvoirs en familles (cat.groups = tailles), sur deux rangées, comme WorldBox
    const tools = this.pages.get(cat), groups = [];
    if (cat.brush) groups.push([this.brushBtn, this.undoBtn]);
    if (cat.level) groups.push([this.levelBtn]);
    let i = 0;
    for (const n of cat.groups || [tools.length]) { groups.push(tools.slice(i, i + n)); i += n; }
    if (i < tools.length) groups.push(tools.slice(i));
    this.page.replaceChildren(...groups.filter((g) => g.length).map((g) => el('div', { class: 'tool-group' }, g)));
    this.page.scrollLeft = 0;
  }

  cycleLevel() {
    this.game.spawnLevel = (this.game.spawnLevel + 1) % (MAX_LEVEL + 1); // 0 = villageois
    this.renderLevel();
    // les icônes des soldats montrent l'équipement du niveau choisi
    for (const [tool, s] of this.slots) if (tool.type) s.img.src = tool.icon(this.game);
    if (this.game.tool.type) this.curImg.src = this.game.tool.icon(this.game);
    this.renderTag();
  }

  renderLevel() {
    const n = this.game.spawnLevel;
    this.stars.replaceChildren(...(n ? Array.from({ length: n }, (_, i) => el('img', { src: ICON_URL.star, alt: '', class: i >= 5 ? 'legend' : '' })) : [el('img', { src: ICON_URL.home, alt: '' })]));
    this.levelTxt.textContent = n ? `Niv ${n}` : 'Villag.';
  }

  renderTag(t = this.game.tool, hover = false) {
    const n = this.game.spawnLevel;
    const lvl = t.type ? ` · ${n ? t.type.levels[n - 1].title : 'Villageois'}` : '';
    const cat = this.cats.find((c) => c.tools.includes(t));
    this.tag.textContent = `${cat ? `${cat.label} · ` : ''}${t.label}${lvl}`;
    // infobulle façon WorldBox : elle apparaît au choix d'un outil puis s'efface
    this.tag.classList.remove('hidden', 'pop');
    void this.tag.offsetWidth;
    this.tag.classList.add('pop');
    clearTimeout(this.tagTimer);
    if (!hover) this.tagTimer = setTimeout(() => this.tag.classList.add('hidden'), 2600);
  }

  select(tool) {
    this.game.tool = tool;
    for (const [t, s] of this.slots) s.btn.classList.toggle('on', t === tool);
    const pan = tool === this.game.tools[0];
    this.back.classList.toggle('on', pan);
    this.current.classList.toggle('hidden', pan);
    if (!pan) this.curImg.src = tool.icon(this.game);
    if (pan) { this.tag.classList.add('hidden'); return; }
    this.renderTag();
  }

  show() { this.root.classList.remove('hidden'); }
  hide() { this.root.classList.add('hidden'); }
}
