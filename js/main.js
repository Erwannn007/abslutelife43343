import { Game } from './core/Game.js';
import { installTheme } from './ui/theme.js';

installTheme(); // textures de l'interface, avant de construire les écrans

const game = new Game(document.getElementById('game'), document.getElementById('ui'));
game.boot();
window.__game = game; // pratique pour déboguer

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
