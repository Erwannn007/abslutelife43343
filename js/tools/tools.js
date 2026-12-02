import { UNIT_TYPES } from '../entities/unitTypes.js';
import { ICON_URL } from '../ui/theme.js';

// Outils de la barre du bas. Chaque outil : { id, label, icon(), paint, start/move/end(game, worldPos) }

function spawnTool(type) {
  return {
    id: `spawn:${type.id}`,
    label: type.name,
    paint: true,
    spacing: 0.7,
    last: null,
    icon: (game) => game.sprites.icon(type, game.spawnLevel),
    type,
    start(game, w) { game.spawnUnit(type.id, w.x, w.y); this.last = w; },
    move(game, w) {
      if (!this.last || Math.hypot(w.x - this.last.x, w.y - this.last.y) >= this.spacing) {
        game.spawnUnit(type.id, w.x, w.y);
        this.last = w;
      }
    },
    end() { this.last = null; },
  };
}

export function buildTools() {
  return [
    {
      id: 'pan', label: 'Regarder', paint: false, icon: () => ICON_URL.pan,
      // toucher un soldat = afficher sa fiche
      start(game, w, p) { game.select(game.unitAt(p.x, p.y)); },
    },
    ...Object.values(UNIT_TYPES).map(spawnTool),
    {
      id: 'erase', label: 'Gomme', paint: true, icon: () => ICON_URL.erase,
      start(game, w) { game.eraseAt(w.x, w.y, 0.7); },
      move(game, w) { game.eraseAt(w.x, w.y, 0.7); },
    },
  ];
}
