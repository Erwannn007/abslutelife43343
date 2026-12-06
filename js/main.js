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
  // un campement de chaque peuple, quelques villageois, et des soldats pour animer la carte
  game.newWorld('small');
  const w = game.world, types = ['knight', 'samurai', 'roman', 'ottoman', 'goblin', 'orc', 'bear'];
  types.forEach((t, k) => {
    const a = (k / types.length) * Math.PI * 2, cx = w.w / 2 + Math.cos(a) * 14, cy = w.h / 2 + Math.sin(a) * 14;
    for (let i = 0; i < 5; i++) game.spawnUnit(t, cx + (i % 3) * 0.8, cy + Math.floor(i / 3) * 0.8, 0);
    game.spawnUnit(t, cx + 1, cy - 1, 2);
  });
  // de quoi bâtir tout de suite : maisons et grande salle apparaissent en quelques instants
  for (const c of game.camps) Object.assign(c.stock, { wood: 40, stone: 16, food: 14 });
  const c = game.camps[0];
  if (c) game.camera.centerOn((c.x - c.y) * 16, (c.x + c.y) * 8 - 20);
  setTimeout(() => game.select(game.units.find((u) => u.isCivilian && u.job === 'lumberjack') || game.units[0]), 3000);
}
