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
  const c = 24, types = ['knight', 'samurai', 'goblin', 'orc', 'bear'];
  types.forEach((t, k) => {
    const a = (k / types.length) * Math.PI * 2;
    for (let i = 0; i < 3; i++) game.spawnUnit(t, c + Math.cos(a) * 4 + i * 0.6, c + Math.sin(a) * 4 + i * 0.4, 2 + ((i * 3 + k) % 7));
  });
  game.camera.centerOn(0, c * 16);
  setTimeout(() => game.select(game.units.find((u) => u.alive && u.type.id === 'bear')), 3000);
}
