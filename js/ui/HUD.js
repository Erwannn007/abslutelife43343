import { el } from './dom.js';
import { UNIT_TYPES } from '../entities/unitTypes.js';
import { CONFIG } from '../config.js';
import { ICON_URL, bannerURL } from './theme.js';
import { FACTIONS } from '../entities/factions.js';

// Barre du haut : bannières de faction (soldats vivants), pause, vitesse, menu.
export class HUD {
  constructor(game) {
    this.game = game;
    this.counters = {};
    this.last = {};

    const banners = el('div', { class: 'banners' }, Object.values(UNIT_TYPES).map((t) => {
      const num = el('span', { text: '0' });
      const b = el('div', { class: 'banner hidden', title: t.plural }, [el('img', { src: game.sprites.icon(t), alt: t.name }), num]);
      b.style.backgroundImage = `url("${bannerURL(FACTIONS[t.faction].banner)}")`;
      this.counters[t.id] = { num, b };
      return b;
    }));

    this.pauseImg = el('img', { src: ICON_URL.pause, alt: 'Pause' });
    this.pauseBtn = el('button', { class: 'wbtn', onclick: () => this.togglePause() }, [this.pauseImg]);
    this.speedTxt = el('b', { text: 'x1' });
    this.speedBtn = el('button', { class: 'wbtn', onclick: () => this.cycleSpeed() }, [el('img', { src: ICON_URL.fast, alt: 'Vitesse' }), this.speedTxt]);
    const menuBtn = el('button', { class: 'wbtn', onclick: () => game.openMenu() }, [el('img', { src: ICON_URL.menu, alt: 'Menu' })]);
    this.realmBtn = el('button', { class: 'wbtn', onclick: () => game.realms.toggle() }, [el('img', { src: ICON_URL.crown, alt: 'Royaumes' })]);

    // horloge : soleil ou lune, année et jour
    this.clockImg = el('img', { src: ICON_URL.sun, alt: '' });
    this.clockTxt = el('span');
    this.clockTag = el('div', { class: 'parch clock' }, [this.clockImg, this.clockTxt]);
    this.root = el('div', { class: 'hud-top hidden' }, [
      banners,
      el('div', { class: 'hud-right' }, [el('div', { class: 'hud-btns' }, [this.realmBtn, this.pauseBtn, this.speedBtn, menuBtn]), this.clockTag]),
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
    const clk = this.game.clock;
    this.clockTxt.textContent = clk.label();
    const night = clk.isNight;
    if (night !== this.night) { this.night = night; this.clockImg.src = night ? ICON_URL.moon : ICON_URL.sun; }
    const n = {};
    for (const u of this.game.units) if (u.alive) n[u.type.id] = (n[u.type.id] || 0) + 1;
    for (const [id, c] of Object.entries(this.counters)) {
      const v = n[id] || 0;
      if (v !== this.last[id]) {
        c.num.textContent = v;
        c.b.classList.toggle('hidden', v === 0); // seulement les peuples présents
        c.b.classList.remove('bump');
        void c.b.offsetWidth; // relance l'animation
        c.b.classList.add('bump');
        this.last[id] = v;
      }
    }
  }

  show() { this.root.classList.remove('hidden'); }
  hide() { this.root.classList.add('hidden'); }
}
