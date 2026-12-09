import { el } from './dom.js';
import { UNIT_TYPES } from '../entities/unitTypes.js';
import { CONFIG } from '../config.js';
import { ICON_URL } from './theme.js';
import { laws } from '../core/laws.js';
import { FACTIONS } from '../entities/factions.js';

// Haut de l'écran, comme WorldBox. À gauche : la date du monde (soleil ou lune), la
// population, la pause et la vitesse. À droite : guerres, royaumes et menu. Toucher la date déplie
// la liste des peuples présents avec leur nombre.
export class HUD {
  constructor(game) {
    this.game = game;
    this.counters = {};
    this.last = {};

    this.peoples = el('div', { class: 'panel peoples-pop hidden' }, Object.values(UNIT_TYPES).map((t) => {
      const num = el('b', { text: '0' });
      const name = el('span', { text: t.plural });
      name.style.color = FACTIONS[t.faction].color;
      const row = el('div', { class: 'people-row hidden' }, [el('img', { src: game.sprites.icon(t), alt: '' }), name, num]);
      this.counters[t.id] = { num, row };
      return row;
    }));

    this.clockImg = el('img', { src: ICON_URL.sun, alt: '' });
    this.clockTxt = el('b');
    this.popTxt = el('span', { text: '0' });
    this.dateTag = el('button', { class: 'panel world-date', onclick: () => this.peoples.classList.toggle('hidden') }, [
      this.clockImg,
      el('div', {}, [this.clockTxt, el('div', { class: 'world-pop' }, [el('img', { src: ICON_URL.people, alt: '' }), this.popTxt])]),
    ]);

    this.pauseImg = el('img', { src: ICON_URL.pause, alt: 'Pause' });
    this.pauseBtn = el('button', { class: 'btn', onclick: () => this.togglePause() }, [this.pauseImg]);
    this.speedTxt = el('b', { text: 'x1' });
    this.speedBtn = el('button', { class: 'btn', onclick: () => this.cycleSpeed() }, [el('img', { src: ICON_URL.fast, alt: 'Vitesse' }), this.speedTxt]);
    const menuBtn = el('button', { class: 'btn', onclick: () => game.openMenu() }, [el('img', { src: ICON_URL.menu, alt: 'Menu' })]);
    this.realmBtn = el('button', { class: 'btn', onclick: () => game.realms.toggle() }, [el('img', { src: ICON_URL.crown, alt: 'Royaumes' })]);
    this.warBtn = el('button', { class: 'btn', onclick: () => game.wars.toggle() }, [el('img', { src: ICON_URL.war, alt: 'Guerres' })]);
    // tes fidèles : le nombre de prières qui attendent ta réponse (systems/Faith.js)
    this.prayBadge = el('span', { class: 'hud-badge hidden', text: '0' });
    this.prayBtn = el('button', { class: 'btn pray-btn', title: 'Tes fidèles', onclick: () => game.faithPanel.toggle() }, [el('img', { src: ICON_URL.pray, alt: 'Prières' }), this.prayBadge]);

    this.root = el('div', { class: 'hud-top hidden' }, [
      el('div', { class: 'hud-left' }, [el('div', { class: 'hud-btns' }, [this.dateTag, this.pauseBtn, this.speedBtn]), this.peoples]),
      el('div', { class: 'hud-btns' }, [this.prayBtn, this.warBtn, this.realmBtn, menuBtn]),
    ]);
    game.ui.append(this.root);
    setInterval(() => this.refresh(), 250);
  }

  togglePause() {
    this.game.paused = !this.game.paused;
    this.pauseImg.src = this.game.paused ? ICON_URL.play : ICON_URL.pause;
    this.pauseBtn.classList.toggle('on', this.game.paused);
  }

  // remet les boutons d'accord avec la partie (après un chargement)
  sync() {
    this.pauseImg.src = this.game.paused ? ICON_URL.play : ICON_URL.pause;
    this.pauseBtn.classList.toggle('on', this.game.paused);
    this.speedTxt.textContent = `x${this.game.speed}`;
    this.speedBtn.classList.toggle('on', this.game.speed > 1);
    this.last = {};
  }

  cycleSpeed() {
    const list = CONFIG.SIM.speeds, i = (list.indexOf(this.game.speed) + 1) % list.length;
    this.game.speed = list[i];
    this.speedTxt.textContent = `x${this.game.speed}`;
    this.speedBtn.classList.toggle('on', this.game.speed > 1);
  }

  refresh() {
    if (this.root.classList.contains('hidden')) return;
    const clk = this.game.clock, label = clk.label();
    if (this.clockTxt.textContent !== label) this.clockTxt.textContent = label;
    const night = clk.isNight;
    if (night !== this.night) { this.night = night; this.clockImg.src = night ? ICON_URL.moon : ICON_URL.sun; }
    const n = {};
    let all = 0;
    for (const u of this.game.units) if (u.alive) { n[u.type.id] = (n[u.type.id] || 0) + 1; all++; }
    if (this.popTxt.textContent !== String(all)) this.popTxt.textContent = all;
    const np = this.game.faith.prayers().length;
    // loi du monde « Religion : non » : pas de bouton des prières
    if (this.prayBtn.classList.contains('hidden') === laws.faith) this.prayBtn.classList.toggle('hidden', !laws.faith);
    if (np !== this.lastPray) { this.lastPray = np; this.prayBadge.textContent = np; this.prayBadge.classList.toggle('hidden', !np); this.prayBtn.classList.toggle('praying', np > 0); }
    for (const [id, c] of Object.entries(this.counters)) {
      const v = n[id] || 0;
      if (v === this.last[id]) continue;
      c.num.textContent = v;
      c.row.classList.toggle('hidden', v === 0); // seulement les peuples présents
      this.last[id] = v;
    }
  }

  show() { this.root.classList.remove('hidden'); }
  hide() { this.root.classList.add('hidden'); this.peoples.classList.add('hidden'); }
}
