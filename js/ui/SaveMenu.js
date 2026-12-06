import { el } from './dom.js';
import { listSaves, deleteSave } from '../core/Storage.js';
import { SAVE_VERSION } from '../systems/Save.js';

// Mondes sauvegardés (façon WorldBox) : la sauvegarde automatique et 6 emplacements, chacun
// avec la miniature de sa carte, l'année, la population, les royaumes et le poids.
// Mode « load » (écran titre) : toucher un monde le charge. Mode « save » (en partie) :
// toucher un emplacement y range le monde (un second toucher confirme s'il est occupé).
export const SLOTS = ['auto', 1, 2, 3, 4, 5, 6];
const SIZE_LABEL = (w) => (w <= 48 ? 'Petit' : w <= 96 ? 'Moyen' : w <= 160 ? 'Grand' : 'Immense');

export class SaveMenu {
  constructor(game) {
    this.game = game;
    this.mode = 'load';
    this.armed = null;   // emplacement en attente de confirmation (écraser / supprimer)
    this.title = el('b');
    this.msg = el('div', { class: 'save-msg' });
    this.list = el('div', { class: 'save-list' });
    this.root = el('div', { class: 'menu-screen save-screen hidden' }, [
      el('div', { class: 'wood save-panel' }, [
        el('div', { class: 'realm-head' }, [this.title, el('button', { class: 'card-close', text: '×', onclick: () => this.close() })]),
        this.list,
        this.msg,
        el('button', { class: 'wbtn save-back', text: '‹ Retour', onclick: () => this.close() }),
      ]),
    ]);
    game.ui.append(this.root);
  }

  async open(mode) {
    this.mode = mode;
    this.armed = null;
    this.title.textContent = mode === 'save' ? 'Sauvegarder le monde' : 'Mondes sauvegardés';
    this.msg.textContent = '';
    this.root.classList.remove('hidden');
    this.game.menu.hide();
    await this.refresh();
  }

  close() {
    this.hide();
    this.game.menu.show(this.game.mode === 'play');
  }

  hide() { this.root.classList.add('hidden'); }

  async refresh() {
    const saves = await listSaves();
    this.byslot = new Map(saves.map((s) => [s.slot, s]));
    // en mode sauvegarde, l'emplacement automatique n'est pas proposé
    const slots = this.mode === 'save' ? SLOTS.filter((s) => s !== 'auto') : SLOTS.filter((s) => s !== 'auto' || this.byslot.has('auto'));
    this.list.replaceChildren(...slots.map((s) => this.row(s, this.byslot.get(s))));
    const total = saves.reduce((n, s) => n + (s.size || 0), 0);
    if (!this.msg.textContent) this.msg.textContent = saves.length ? `${saves.length} monde${saves.length > 1 ? 's' : ''} · ${ko(total)} en tout` : '';
  }

  row(slot, s) {
    const label = slot === 'auto' ? 'Sauvegarde auto' : `Emplacement ${slot}`;
    if (!s) {
      return el('div', { class: `parch save-row empty${this.mode === 'save' ? '' : ' off'}`, onclick: () => this.mode === 'save' && this.save(slot) }, [
        el('div', { class: 'save-thumb' }),
        el('div', { class: 'save-body' }, [el('div', { class: 'save-slot', text: label }), el('div', { class: 'save-name', text: this.mode === 'save' ? 'Libre : toucher pour sauvegarder' : 'Libre' })]),
      ]);
    }
    const armed = this.armed && this.armed.slot === slot;
    const thumb = el('img', { class: 'save-thumb', src: s.thumb || '', alt: '' });
    const del = el('button', { class: 'save-del', text: armed && this.armed.what === 'delete' ? 'Effacer ?' : '×', onclick: (e) => { e.stopPropagation(); this.remove(slot); } });
    const old = (s.v || 0) > SAVE_VERSION;
    const line = `An ${s.year} · ${s.pop} hab. · ${s.kingdoms} royaume${s.kingdoms > 1 ? 's' : ''}`;
    const sub = `${SIZE_LABEL(s.w)} · ${ko(s.size)} · ${when(s.date)}`;
    const what = armed && this.armed.what === 'save' ? 'Toucher encore pour écraser' : null;
    return el('div', { class: `parch save-row${armed ? ' armed' : ''}${old ? ' off' : ''}`, onclick: () => (this.mode === 'save' ? this.save(slot) : this.load(slot)) }, [
      thumb,
      el('div', { class: 'save-body' }, [
        el('div', { class: 'save-slot', text: label }),
        el('div', { class: 'save-name', text: s.name || 'Monde' }),
        el('div', { class: 'save-stats', text: what || line }),
        el('div', { class: 'save-stats dim', text: old ? 'Version plus récente du jeu' : sub }),
      ]),
      del,
    ]);
  }

  async save(slot) {
    if (this.byslot.has(slot) && !(this.armed && this.armed.slot === slot && this.armed.what === 'save')) {
      this.armed = { slot, what: 'save' };
      return this.refresh();
    }
    this.armed = null;
    this.msg.textContent = 'Sauvegarde…';
    try {
      const t0 = performance.now();
      const rec = await this.game.saveWorld(slot);
      this.msg.textContent = rec ? `Monde sauvegardé (${ko(rec.size)}, ${Math.round(performance.now() - t0)} ms)` : 'Rien à sauvegarder';
    } catch (e) {
      console.error(e);
      this.msg.textContent = `Échec : ${e.message || e}`;
    }
    await this.refresh();
  }

  async load(slot) {
    this.msg.textContent = 'Chargement…';
    try {
      await this.game.loadSaved(slot);
    } catch (e) {
      console.error(e);
      this.msg.textContent = `Impossible de charger : ${e.message || e}`;
    }
  }

  async remove(slot) {
    if (!(this.armed && this.armed.slot === slot && this.armed.what === 'delete')) {
      this.armed = { slot, what: 'delete' };
      return this.refresh();
    }
    this.armed = null;
    await deleteSave(slot);
    this.msg.textContent = 'Monde effacé';
    await this.refresh();
  }
}

function ko(n) { return n >= 1048576 ? `${(n / 1048576).toFixed(1)} Mo` : `${Math.max(1, Math.round((n || 0) / 1024))} Ko`; }

function when(t) {
  if (!t) return '';
  const d = new Date(t), now = new Date();
  const hm = `${d.getHours()}h${String(d.getMinutes()).padStart(2, '0')}`;
  if (d.toDateString() === now.toDateString()) return `aujourd'hui ${hm}`;
  return `${d.getDate()}/${d.getMonth() + 1} ${hm}`;
}
