import { CONFIG } from '../config.js';
import { EventBus } from './EventBus.js';
import { Loop } from './Loop.js';
import { Camera } from './Camera.js';
import { Input } from './Input.js';
import { rand } from './rng.js';
import { generateWorld } from '../world/generator.js';
import { Renderer } from '../render/Renderer.js';
import { SpriteCache } from '../render/sprites/SpriteCache.js';
import { Effects } from '../fx/Effects.js';
import { Unit } from '../entities/Unit.js';
import { UNIT_TYPES } from '../entities/unitTypes.js';
import { FACTIONS } from '../entities/factions.js';
import { SpatialGrid } from '../systems/SpatialGrid.js';
import { AISystem } from '../systems/AISystem.js';
import { CombatSystem } from '../systems/CombatSystem.js';
import { PhysicsSystem } from '../systems/PhysicsSystem.js';
import { buildTools } from '../tools/tools.js';
import { MainMenu } from '../ui/MainMenu.js';
import { HUD } from '../ui/HUD.js';
import { Toolbar } from '../ui/Toolbar.js';

// Chef d'orchestre : possède le monde, les unités, les systèmes et l'interface.
export class Game {
  constructor(canvas, ui) {
    this.canvas = canvas;
    this.ui = ui;
    this.bus = new EventBus();
    this.camera = new Camera(CONFIG.CAMERA);
    this.renderer = new Renderer(canvas, this.camera);
    this.sprites = new SpriteCache();
    this.effects = new Effects();
    this.grid = new SpatialGrid(32);
    this.ai = new AISystem(this);
    this.combat = new CombatSystem(this);
    this.physics = new PhysicsSystem(this);
    this.world = null;
    this.units = [];
    this.mode = 'menu'; // 'menu' (aperçu en fond) | 'play'
    this.paused = false;
    this.speed = 1;
    this.time = 0;
    this.tools = buildTools();
    this.tool = this.tools[0];
    this.input = new Input(canvas, this);
    this.loop = new Loop(CONFIG.SIM.step, CONFIG.SIM.maxSteps, (dt) => this.update(dt), (t) => { this.camera.tick(t); this.renderer.render(this, t); });
  }

  boot() {
    this.menu = new MainMenu(this);
    this.hud = new HUD(this);
    this.toolbar = new Toolbar(this);
    const onResize = () => this.renderer.resize();
    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', () => setTimeout(onResize, 200));
    onResize();
    this.startPreview();
    this.loop.start();
  }

  loadWorld(world) {
    this.world = world;
    this.units = [];
    this.effects.clear();
    this.renderer.setWorld(world);
    this.camera.setBounds(world.pxW, world.pxH);
    this.camera.centerOn(world.pxW / 2, world.pxH / 2);
  }

  // Monde d'ambiance derrière le menu, avec une petite bataille.
  startPreview() {
    this.mode = 'menu';
    this.loadWorld(generateWorld(48, 48));
    this.camera.zoom = 3;
    this.previewT = 0.5;
    this.hud.hide();
    this.toolbar.hide();
    this.menu.show(false);
  }

  newWorld(sizeKey) {
    const s = CONFIG.WORLD_SIZES[sizeKey];
    this.loadWorld(generateWorld(s.w, s.h));
    this.mode = 'play';
    this.paused = false;
    this.camera.zoom = CONFIG.CAMERA.defaultZoom;
    this.menu.hide();
    this.hud.show();
    this.toolbar.show();
  }

  openMenu() { this.menu.show(this.mode === 'play'); }

  factionColor(id) { return (FACTIONS[id] && FACTIONS[id].color) || '#ffffff'; }

  spawnUnit(typeId, x, y) {
    if (!this.world || !this.world.containsPx(x, y)) return null;
    const u = new Unit(UNIT_TYPES[typeId], x, y);
    this.units.push(u);
    this.bus.emit('spawn', u);
    return u;
  }

  eraseAt(x, y, r) {
    for (const u of this.units) if (Math.hypot(u.x - x, u.y - y) < r) u.remove = true;
  }

  useTool(phase, sx, sy) {
    const fn = this.tool && this.tool[phase];
    if (fn) fn.call(this.tool, this, this.camera.screenToWorld(sx, sy));
  }

  update(dt) {
    if (!this.world) return;
    if (this.mode === 'menu') this.updatePreview(dt);
    if (this.paused) return;
    dt *= this.speed;
    this.time += dt;
    this.grid.rebuild(this.units);
    this.ai.update(dt);
    for (const u of this.units) u.update(dt, this);
    this.physics.update(dt);
    this.effects.update(dt);
    this.units = this.units.filter((u) => !u.remove && !(!u.alive && u.deadTime > CONFIG.UNITS.corpseTime));
  }

  updatePreview(dt) {
    const cx = this.world.pxW / 2, cy = this.world.pxH / 2;
    this.camera.centerOn(cx + Math.sin(this.time * 0.1) * 30, cy + Math.cos(this.time * 0.08) * 20);
    let alive = 0;
    for (const u of this.units) if (u.alive) alive++;
    if (alive <= 1) {
      this.previewT -= dt;
      if (this.previewT <= 0) {
        for (let i = 0; i < 3; i++) {
          this.spawnUnit('knight', cx - 70 + rand(-10, 10), cy - 20 + i * 18);
          this.spawnUnit('samurai', cx + 70 + rand(-10, 10), cy - 20 + i * 18);
        }
        this.previewT = 3;
      }
    }
  }
}
