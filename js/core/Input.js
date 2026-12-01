// Gestion tactile + souris :
//  - 1 doigt : outil actif (caméra = déplacer, unité = poser, gomme = effacer)
//  - 2 doigts : pincer pour zoomer + glisser pour se déplacer (toujours)
//  - molette : zoom (ordinateur)
export class Input {
  constructor(canvas, game) {
    this.canvas = canvas;
    this.game = game;
    this.ptrs = new Map();
    this.mode = null;
    this.pinch = null;

    canvas.addEventListener('pointerdown', (e) => this.down(e));
    canvas.addEventListener('pointermove', (e) => this.move(e));
    canvas.addEventListener('pointerup', (e) => this.up(e));
    canvas.addEventListener('pointercancel', (e) => this.up(e));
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

  down(e) {
    e.preventDefault();
    try { this.canvas.setPointerCapture(e.pointerId); } catch { /* rien */ }
    this.ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (this.ptrs.size === 1) {
      if (this.game.tool && this.game.tool.paint) {
        this.mode = 'paint';
        this.game.useTool('start', e.clientX, e.clientY);
      } else {
        this.mode = 'pan';
      }
    } else if (this.ptrs.size === 2) {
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
    if (this.mode === 'pan') cam.pan(dx, dy);
    else if (this.mode === 'paint') this.game.useTool('move', e.clientX, e.clientY);
    else if (this.mode === 'pinch' && this.ptrs.size >= 2) {
      const s = this.pinchState();
      cam.zoomAt(s.mx, s.my, s.d / this.pinch.d);
      cam.pan(s.mx - this.pinch.mx, s.my - this.pinch.my);
      this.pinch = s;
    }
  }

  up(e) {
    if (!this.ptrs.has(e.pointerId)) return;
    this.ptrs.delete(e.pointerId);
    if (this.mode === 'paint') this.game.useTool('end', e.clientX, e.clientY);
    if (this.ptrs.size === 0) this.mode = null;
    else if (this.mode === 'pinch' && this.ptrs.size === 1) this.mode = 'pan';
  }
}
