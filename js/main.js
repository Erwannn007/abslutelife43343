import { Game } from './core/Game.js';
import { installTheme } from './ui/theme.js';

installTheme(); // textures de l'interface, avant de construire les écrans

const game = new Game(document.getElementById('game'), document.getElementById('ui'));
game.boot();
window.__game = game; // pratique pour déboguer

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}

// #demo : monde prêt avec une bataille (pour tester l'affichage rapidement).
if (location.hash === '#demo') {
  game.newWorld('small');
  const c = 24;
  for (let i = 0; i < 6; i++) {
    game.spawnUnit('knight', c - 3 + (i % 2), c - 2 + i * 0.9, 1 + i);
    game.spawnUnit('samurai', c + 1 + i * 0.9, c - 4 + (i % 2), 2 + i);
  }
  game.camera.centerOn(-12, c * 16 - 8);
  setTimeout(() => game.select(game.units.find((u) => u.alive && u.level >= 5)), 2500);
}
