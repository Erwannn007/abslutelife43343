// Contrôles tactiles (et souris), façon WorldBox :
//  - outil « Regarder »   : glisser 1 doigt = se déplacer (avec élan), toucher = fiche
//  - autre outil          : appuyer et glisser 1 doigt = peindre tout de suite (terrain,
//                           unités, nature…) ; doigt immobile = l'outil continue (relever…)
//  - pouvoirs (`tap`)     : toucher = lancer le pouvoir (foudre…), glisser 1 doigt = se
//                           déplacer, appui long puis glisser = en lancer tout le long
//  - 2 doigts             : se déplacer et zoomer, quel que soit l'outil (un trait commencé
//                           juste avant par le premier doigt est effacé)
//  - souris               : clic droit / molette enfoncée = se déplacer, molette = zoom,
//                           le pinceau suit la souris
const TAP_MOVE = 8;      // px avant de considérer que c'est un glissé
const PAINT_DELAY = 70;  // ms : laisse le temps au deuxième doigt d'un pincement d'arriver
const CANCEL_TIME = 260; // ms : un deuxième doigt avant ce délai efface le trait commencé
const HOLD_EVERY = 380;  // ms entre deux répétitions quand le doigt reste immobile
const HOLD_TIME = 320;   // ms d'appui long avant de peindre avec un pouvoir (`tap`)

export class Input {
  constructor(canvas, game) {
    this.canvas = canvas;
    this.game = game;
    this.ptrs = new Map();
    this.mode = null; // 'pending' | 'pan' | 'paint' | 'pinch'
    this.pinch = null;
    this.start = null;
    this.timer = null;
    this.holdTimer = null;
    this.paintT = 0;
    this.last = null; // dernier point du doigt qui peint
    this.vel = { x: 0, y: 0, t: 0 };

    canvas.addEventListener('pointerdown', (e) => this.down(e));
    canvas.addEventListener('pointermove', (e) => this.move(e));
    canvas.addEventListener('pointerup', (e) => this.up(e));
    canvas.addEventListener('pointercancel', (e) => this.up(e, true));
    canvas.addEventListener('pointerleave', (e) => {
      if (e.pointerType !== 'mouse' || this.ptrs.size) return;
      game.cursorOn = false;
      if (game.realmTip && !game.realmTip.pinned) game.realmTip.clear();
    });
    canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      game.camera.zoomAt(e.clientX, e.clientY, Math.exp(-e.deltaY * 0.0015));
    }, { passive: false });

    const block = (e) => e.preventDefault();
    canvas.addEventListener('touchstart', block, { passive: false });
    canvas.addEventListener('touchmove', block, { passive: false });
    document.addEventListener('gesturestart', block);
    document.addEventListener('gesturechange', block);
    document.addEventListener('contextmenu', block);
  }

  // l'outil peint dès qu'on glisse (sinon : glisser = se déplacer)
  get painter() { const t = this.game.tool; return t && t.paint && !t.tap; }
  get tapper() { const t = this.game.tool; return t && t.paint && t.tap; }

  pinchState() {
    const [a, b] = [...this.ptrs.values()];
    return { mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2, d: Math.hypot(a.x - b.x, a.y - b.y) || 1 };
  }

  clearTimers() {
    if (this.timer) clearTimeout(this.timer);
    if (this.holdTimer) clearInterval(this.holdTimer);
    this.timer = this.holdTimer = null;
  }

  // début du trait : l'outil agit au point de départ, puis se répète si le doigt reste immobile
  beginPaint(x, y) {
    this.clearTimers();
    this.mode = 'paint';
    this.paintT = performance.now();
    this.last = { x, y };
    this.game.cursorOn = true;
    this.game.useTool('start', x, y);
    if (navigator.vibrate) navigator.vibrate(8);
    this.holdTimer = setInterval(() => {
      if (this.mode === 'paint' && this.last) this.game.useTool('hold', this.last.x, this.last.y);
    }, HOLD_EVERY);
  }

  endPaint(x, y, cancel = false) {
    this.clearTimers();
    const tool = this.game.tool;
    if (cancel && tool && tool.cancel) this.game.useTool('cancel', x, y);
    else this.game.useTool('end', x, y);
    this.game.cursorOn = false;
    this.last = null;
  }

  down(e) {
    e.preventDefault();
    try { this.canvas.setPointerCapture(e.pointerId); } catch { /* rien */ }
    this.ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    this.game.camera.stopFling();

    if (this.ptrs.size === 1) {
      this.start = { x: e.clientX, y: e.clientY };
      this.vel = { x: 0, y: 0, t: performance.now() };
      this.clearTimers();
      // souris : bouton droit ou du milieu = se déplacer, même avec un outil
      if (e.pointerType === 'mouse' && e.button !== 0) { this.mode = 'pan'; return; }
      // flèche au bord de l'écran (WarMarks) : toucher = y aller, aucun outil n'agit
      const R = this.game.renderer, edge = R && R.war.edgeAt(e.clientX, e.clientY, R.dpr);
      if (edge) { this.mode = 'edge'; this.edge = edge; return; }
      this.mode = 'pending';
      if (this.painter || this.tapper) {
        this.timer = setTimeout(() => {
          if (this.mode !== 'pending') return;
          const p = [...this.ptrs.values()][0];
          this.beginPaint(p.x, p.y);
        }, this.tapper ? HOLD_TIME : e.pointerType === 'mouse' ? 0 : PAINT_DELAY);
      }
    } else if (this.ptrs.size === 2) {
      if (this.mode === 'paint') this.endPaint(e.clientX, e.clientY, performance.now() - this.paintT < CANCEL_TIME);
      this.clearTimers();
      this.mode = 'pinch';
      this.pinch = this.pinchState();
    }
  }

  move(e) {
    const p = this.ptrs.get(e.pointerId);
    if (!p) {
      // souris sans bouton : le pinceau montre où il va agir
      if (e.pointerType === 'mouse' && !this.ptrs.size && (this.painter || this.tapper)) {
        this.game.cursorOn = true;
        this.game.useTool('hover', e.clientX, e.clientY);
      }
      // vue de carte : survoler un royaume affiche sa fiche (ui/RealmTip.js)
      const R = this.game.renderer;
      if (e.pointerType === 'mouse' && !this.ptrs.size && R && R.mapView && this.game.realmTip && this.game.mode === 'play') this.game.realmTip.hover(e.clientX, e.clientY);
      return;
    }
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    p.x = e.clientX;
    p.y = e.clientY;
    const cam = this.game.camera;

    if (this.mode === 'edge' && Math.hypot(p.x - this.start.x, p.y - this.start.y) > TAP_MOVE) { this.mode = 'pan'; this.edge = null; }
    if (this.mode === 'pending' && Math.hypot(p.x - this.start.x, p.y - this.start.y) > TAP_MOVE) {
      if (this.painter) {
        // on glisse : le trait part du point touché et rattrape le doigt
        this.beginPaint(this.start.x, this.start.y);
      } else {
        this.clearTimers();
        this.mode = 'pan';
        cam.pan(p.x - this.start.x - dx, p.y - this.start.y - dy);
      }
    }
    if (this.mode === 'pan') {
      cam.pan(dx, dy);
      const now = performance.now(), dt = Math.max(1, now - this.vel.t);
      const k = 0.35;
      this.vel.x = this.vel.x * (1 - k) + (dx / dt) * 1000 * k;
      this.vel.y = this.vel.y * (1 - k) + (dy / dt) * 1000 * k;
      this.vel.t = now;
    } else if (this.mode === 'paint') {
      this.last = { x: e.clientX, y: e.clientY };
      this.game.useTool('move', e.clientX, e.clientY);
    } else if (this.mode === 'pinch' && this.ptrs.size >= 2) {
      const s = this.pinchState();
      cam.zoomAt(s.mx, s.my, s.d / this.pinch.d);
      cam.pan(s.mx - this.pinch.mx, s.my - this.pinch.my);
      this.pinch = s;
    }
  }

  up(e, cancelled = false) {
    if (!this.ptrs.has(e.pointerId)) return;
    this.ptrs.delete(e.pointerId);

    if (this.mode === 'edge' && !cancelled && this.edge) {
      const cam = this.game.camera;
      cam.glideTo(this.edge.wx, this.edge.wy - 10, (Math.min(cam.vw, cam.vh) / cam.cfg.viewDefault) * 0.6);
      this.edge = null;
    } else if (this.mode === 'pending' && !cancelled) {
      // simple tap : une seule utilisation de l'outil
      this.clearTimers();
      // vue de carte, outil « Regarder » : toucher un royaume = sa fiche (ui/RealmTip.js)
      const R = this.game.renderer, tip = this.game.realmTip;
      if (R && R.mapView && tip && this.game.tool === this.game.tools[0]) { tip.pick(e.clientX, e.clientY); }
      else this.game.useTool('start', e.clientX, e.clientY);
      if (!(R && R.mapView && tip && this.game.tool === this.game.tools[0])) this.game.useTool('end', e.clientX, e.clientY);
    } else if (this.mode === 'paint') {
      this.endPaint(e.clientX, e.clientY);
    } else if (this.mode === 'pan' && this.ptrs.size === 0) {
      if (performance.now() - this.vel.t < 80) this.game.camera.fling(this.vel.x, this.vel.y);
    }
    if (this.mode !== 'paint') this.clearTimers();

    if (this.ptrs.size === 0) {
      this.mode = null;
      if (e.pointerType !== 'mouse') this.game.cursorOn = false;
    } else if (this.mode === 'pinch' && this.ptrs.size === 1) {
      // le doigt qui reste déplace la carte (il ne se met pas à peindre)
      this.mode = 'pan';
      this.vel = { x: 0, y: 0, t: performance.now() };
    }
  }
}
