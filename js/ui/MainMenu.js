import { el } from './dom.js';
import { CONFIG } from '../config.js';
import { TEX } from './theme.js';
import { listSaves } from '../core/Storage.js';
import { WORLD_KINDS } from '../world/generator.js';
import { prefs, setPref, spriteStyle, setSpriteStyle } from '../core/prefs.js';
import { changedLaws } from '../core/laws.js';

// Écran titre : panneau de bois, parchemin des tailles de monde, bouton de mousse.
export class MainMenu {
  constructor(game) {
    this.game = game;
    this.size = CONFIG.DEFAULT_SIZE;

    this.sizeBtns = Object.entries(CONFIG.WORLD_SIZES).map(([key, s], i) => {
      const b = el('button', { class: 'pslot size-btn', onclick: () => this.select(key) }, [
        el('img', { src: TEX[`map${Math.min(i, 2)}`], alt: '' }),
        s.label,
        el('small', { text: `${s.w}×${s.h}` }),
      ]);
      b.dataset.size = key;
      return b;
    });

    // type de monde : généré, ou vierge pour le modeler soi-même (onglet Terrain)
    this.kind = 'continent';
    this.kindBtns = Object.entries(WORLD_KINDS).map(([key, k]) => {
      const b = el('button', { class: 'pslot size-btn kind-btn', onclick: () => this.pick(key) }, [el('img', { src: TEX[`kind-${key}`], alt: '' }), k.label]);
      b.dataset.kind = key;
      return b;
    });

    this.resumeBtn = el('button', { class: 'btn', text: 'Reprendre', onclick: () => this.hide() });
    // la dernière partie (sauvegarde auto), comme dans WorldBox
    this.continueBtn = el('button', { class: 'btn green hidden', onclick: () => game.saves.load('auto') });
    this.saveBtn = el('button', { class: 'btn', text: 'Sauvegarder', onclick: () => game.saves.open('save') });
    this.loadBtn = el('button', { class: 'btn', text: 'Mondes sauvegardés', onclick: () => game.saves.open('load') });

    // réglages : saisons, cycle jour / nuit (gardés sur l'appareil)
    const toggle = (key, label, yes = 'oui', no = 'non') => {
      const b = el('button', { class: 'btn', onclick: () => { setPref(key, !prefs[key]); paint(); } });
      const paint = () => { const on = prefs[key]; b.textContent = `${label} : ${on ? yes : no}`; b.classList.toggle('on', !on); };
      paint();
      return b;
    };
    this.prefRow = el('div', { class: 'menu-row' }, [toggle('seasons', 'Saisons'), toggle('dayNight', 'Jour et nuit')]);
    // style des sprites, trois au choix : plats → chibis → détaillés
    const STYLES = [['flat', 'plats'], ['chibi', 'chibis'], ['detailed', 'détaillés']];
    const styleBtn = el('button', { class: 'btn', onclick: () => {
      const i = STYLES.findIndex(([k]) => k === spriteStyle());
      setSpriteStyle(STYLES[(i + 1) % STYLES.length][0]); paintStyle();
    } });
    const paintStyle = () => { const st = spriteStyle(); styleBtn.textContent = `Sprites : ${STYLES.find(([k]) => k === st)[1]}`; styleBtn.classList.toggle('on', st === 'detailed'); };
    paintStyle();
    this.spriteRow = el('div', { class: 'menu-row' }, [styleBtn, toggle('heralds', 'Annonces')]);

    // lois du monde : curseurs et interrupteurs (ui/WorldLaws.js), avec le nombre de lois changées
    this.lawsBtn = el('button', { class: 'btn laws-btn', onclick: () => game.laws.open() });
    this.paintLaws = () => { const n = changedLaws(); this.lawsBtn.textContent = n ? `Lois du monde · ${n} changée${n > 1 ? 's' : ''}` : 'Lois du monde'; this.lawsBtn.classList.toggle('on', n > 0); };
    this.paintLaws();

    this.root = el('div', { class: 'menu-screen' }, [
      el('div', { class: 'panel menu' }, [
        el('div', { class: 'logo', html: 'ABSOLUTE<br>LIFE' }),
        el('p', { class: 'sub', text: 'Crée ton monde et regarde-le vivre' }),
        el('div', { class: 'inset' }, [
          el('div', { class: 'label', text: 'Taille du monde' }),
          el('div', { class: 'sizes four' }, this.sizeBtns),
          el('div', { class: 'label kinds-label', text: 'Type de monde' }),
          el('div', { class: 'sizes kinds' }, this.kindBtns),
        ]),
        el('div', { class: 'menu-actions' }, [
          this.continueBtn,
          el('button', { class: 'btn green', text: 'Créer le monde', onclick: () => game.newWorld(this.size, this.kind) }),
          this.resumeBtn,
          el('div', { class: 'menu-row' }, [this.saveBtn, this.loadBtn]),
          this.lawsBtn,
          this.prefRow,
          this.spriteRow,
        ]),
      ]),
    ]);
    game.ui.append(this.root);
    this.select(this.size);
    this.pick(this.kind);
  }

  // une carte réelle (Europe) n'existe qu'en certaines tailles : les autres sont grisées
  pick(key) {
    this.kind = key;
    for (const b of this.kindBtns) b.classList.toggle('on', b.dataset.kind === key);
    const only = WORLD_KINDS[key].sizes;
    for (const b of this.sizeBtns) {
      const s = CONFIG.WORLD_SIZES[b.dataset.size], n = only && only[b.dataset.size];
      b.disabled = !!only && !n;
      b.querySelector('small').textContent = n ? `${n}×${n}` : `${s.w}×${s.h}`;
    }
    if (only && !only[this.size]) this.select(Object.keys(only)[0]);
  }

  select(key) {
    const only = WORLD_KINDS[this.kind] && WORLD_KINDS[this.kind].sizes;
    if (only && !only[key]) return;
    this.size = key;
    for (const b of this.sizeBtns) b.classList.toggle('on', b.dataset.size === key);
  }

  show(canResume = false) {
    this.paintLaws();
    this.resumeBtn.classList.toggle('hidden', !canResume);
    this.saveBtn.classList.toggle('hidden', !canResume);
    this.continueBtn.classList.add('hidden');
    this.root.classList.remove('hidden');
    // écran titre : « Continuer » si une partie a été gardée automatiquement
    if (!canResume) listSaves().then((all) => {
      const a = all.find((s) => s.slot === 'auto');
      if (!a || this.game.mode === 'play') return;
      this.continueBtn.textContent = `Continuer · an ${a.year}`;
      this.continueBtn.classList.remove('hidden');
    });
  }

  hide() { this.root.classList.add('hidden'); }
}
