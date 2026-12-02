// Contrôles tactiles (et souris) :
//  - glisser 1 doigt      : se déplacer sur la carte (avec élan au lâcher)
//  - pincer 2 doigts      : zoomer (et se déplacer en même temps)
//  - tap                  : utiliser l'outil (poser une unité, gommer…)
//  - appui long + glisser : peindre avec l'outil (poser une rangée d'unités)
//  - molette              : zoom (ordinateur)
const TAP_MOVE = 8;      // px avant de considérer que c'est un glissé
const HOLD_TIME = 320;   // ms pour l'appui long

export class Input {
  constructor(canvas, game) {
    this.canvas = canvas;
    this.game = game;
    this.ptrs = new Map();
    this.mode = null; // 'pending' | 'pan' | 'paint' | 'pinch'
    this.pinch = null;
    this.start = null;
    this.holdTimer = null;
    this.vel = { x: 0, y: 0, t: 0 };

    canvas.addEventListener('pointerdown', (e) => this.down(e));
    canvas.addEventListener('pointermove', (e) => this.move(e));
    canvas.addEventListener('pointerup', (e) => this.up(e));
    canvas.addEventListener('pointercancel', (e) => this.up(e, true));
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

  pinchState() {
    const [a, b] = [...this.ptrs.values()];
    return { mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2, d: Math.hypot(a.x - b.x, a.y - b.y) || 1 };
  }

  clearHold() {
    if (this.holdTimer) clearTimeout(this.holdTimer);
    this.holdTimer = null;
  }

  down(e) {
    e.preventDefault();
    try { this.canvas.setPointerCapture(e.pointerId); } catch { /* rien */ }
    this.ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    this.game.camera.stopFling();

    if (this.ptrs.size === 1) {
      this.mode = 'pending';
      this.start = { x: e.clientX, y: e.clientY };
      this.vel = { x: 0, y: 0, t: performance.now() };
      this.clearHold();
      const tool = this.game.tool;
      if (tool && tool.paint) {
        this.holdTimer = setTimeout(() => {
          if (this.mode !== 'pending') return;
          this.mode = 'paint';
          const p = [...this.ptrs.values()][0];
          this.game.useTool('start', p.x, p.y);
          if (navigator.vibrate) navigator.vibrate(15);
        }, HOLD_TIME);
      }
    } else if (this.ptrs.size === 2) {
      this.clearHold();
      if (this.mode === 'paint') this.game.useTool('end', e.clientX, e.clientY);
      this.mode = 'pinch';
      this.pinch = this.pinchState();
    }
  }

  move(e) {
    const p = this.ptrs.get(e.pointerId);
    if (!p) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    p.x = e.clientX;
    p.y = e.clientY;
    const cam = this.game.camera;

    if (this.mode === 'pending' && Math.hypot(p.x - this.start.x, p.y - this.start.y) > TAP_MOVE) {
      this.clearHold();
      this.mode = 'pan';
      cam.pan(p.x - this.start.x - dx, p.y - this.start.y - dy);
    }
    if (this.mode === 'pan') {
      cam.pan(dx, dy);
      const now = performance.now(), dt = Math.max(1, now - this.vel.t);
      const k = 0.35;
      this.vel.x = this.vel.x * (1 - k) + (dx / dt) * 1000 * k;
      this.vel.y = this.vel.y * (1 - k) + (dy / dt) * 1000 * k;
      this.vel.t = now;
    } else if (this.mode === 'paint') {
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
    this.clearHold();

    if (this.mode === 'pending' && !cancelled) {
      // simple tap : une seule utilisation de l'outil
      this.game.useTool('start', e.clientX, e.clientY);
      this.game.useTool('end', e.clientX, e.clientY);
    } else if (this.mode === 'paint') {
      this.game.useTool('end', e.clientX, e.clientY);
    } else if (this.mode === 'pan' && this.ptrs.size === 0) {
      if (performance.now() - this.vel.t < 80) this.game.camera.fling(this.vel.x, this.vel.y);
    }

    if (this.ptrs.size === 0) this.mode = null;
    else if (this.mode === 'pinch' && this.ptrs.size === 1) {
      this.mode = 'pan';
      this.vel = { x: 0, y: 0, t: performance.now() };
    }
  }
}
