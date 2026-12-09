import { CONFIG } from '../config.js';
import { EventBus } from './EventBus.js';
import { TICK } from './tick.js';
import { prefs } from './prefs.js';
import { Loop } from './Loop.js';
import { Camera } from './Camera.js';
import { Input } from './Input.js';
import { rand } from './rng.js';
import { generateWorld, WORLD_KINDS } from '../world/generator.js';
import { Navy } from '../systems/Navy.js';
import { Contacts } from '../systems/Contacts.js';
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
import { Projectiles } from '../systems/Projectiles.js';
import { Nemesis } from '../systems/Nemesis.js';
import { Time } from '../systems/Time.js';
import { WorkSystem } from '../systems/Work.js';
import { Population } from '../systems/Population.js';
import { Kingdoms } from '../systems/Kingdoms.js';
import { Slavery } from '../systems/Slavery.js';
import { Social } from '../systems/Social.js';
import { Ambitions } from '../systems/Ambitions.js';
import { Fauna } from '../systems/Fauna.js';
import { Diplomacy } from '../systems/Diplomacy.js';
import { Tech } from '../systems/Tech.js';
import { Trade } from '../systems/Trade.js';
import { Roads } from '../systems/Roads.js';
import { Peoples } from '../systems/Peoples.js';
import { Faith } from '../systems/Faith.js';
import { Camp } from '../entities/Camp.js';
import { rollJob } from '../entities/jobs.js';
import { MAX_LEVEL as MAX_HEIGHT } from '../world/tiles.js';
import { buildCategories, PAN } from '../tools/tools.js';
import { fromIso } from '../render/iso.js';
import { MainMenu } from '../ui/MainMenu.js';
import { HUD } from '../ui/HUD.js';
import { Toolbar } from '../ui/Toolbar.js';
import { UnitCard } from '../ui/UnitCard.js';
import { Chronicle } from '../ui/Chronicle.js';
import { RealmPanel } from '../ui/RealmPanel.js';
import { Bands } from '../systems/Bands.js';
import { RealmTip } from '../ui/RealmTip.js';
import { WarPanel } from '../ui/WarPanel.js';
import { FaithPanel } from '../ui/Faith.js';
import { SaveMenu } from '../ui/SaveMenu.js';
import { WorldLaws } from '../ui/WorldLaws.js';
import { serialize, deserialize } from '../systems/Save.js';
import { writeSave, readSave, askPersistence } from './Storage.js';
import { worldThumb } from '../render/minimap.js';
import { LEVEL_XP, MAX_LEVEL } from '../entities/unitTypes.js';
import { scaleOf, headHeightOf } from '../render/sprites/SpriteCache.js';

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
    this.grid = new SpatialGrid(2);
    this.ai = new AISystem(this);
    this.combat = new CombatSystem(this);
    this.physics = new PhysicsSystem(this);
    this.projectiles = new Projectiles(this);
    this.nemesis = new Nemesis(this);
    this.clock = new Time(this); // jours, nuits, années
    this.work = new WorkSystem(this);
    this.population = new Population(this);
    this.kingdoms = new Kingdoms(this); // villages, territoires, souverains
    this.slavery = new Slavery(this);   // captures, chasses aux esclaves, destins
    this.diplomacy = new Diplomacy(this); // relations, guerres, conquêtes, duels, sécessions
    this.social = new Social(this);       // opinions, amour, mariages, liaisons, deuils
    this.ambitions = new Ambitions(this); // rêves personnels (couronne, gloire, village…)
    this.peoples = new Peoples(this);     // dons des peuples : morts relevés, démons et soleil
    this.fauna = new Fauna(this);
    this.tech = new Tech(this);       // âges et techniques des royaumes
    this.trade = new Trade(this);     // marchands et caravanes
    this.contacts = new Contacts(this); // explorateurs, émissaires : qui connaît qui
    this.navy = new Navy(this);       // îles, ports, navires, batailles navales
    this.bands = new Bands(this);     // bandes errantes (brigands, mercenaires, nomades) et ruines
    this.faith = new Faith(this);     // la foi : le joueur est leur dieu (prières, rites, croyances)
    this.roads = new Roads(this);     // usure et pavage des routes         // animaux sauvages et domestiques, chasse, élevage
    this.animals = [];
    this.camps = [];
    this.world = null;
    this.units = [];
    this.mode = 'menu'; // 'menu' (aperçu en fond) | 'play'
    this.paused = false;
    this.speed = 1;
    this.time = 0;
    this.spawnLevel = 0;   // 0 = villageois, 1 à 8 = soldats de ce niveau
    this.brushSize = 1;    // pinceau du terrain : indice dans BRUSH_SIZES (rayon 2)
    this.cursor = null;    // point du monde sous le doigt (ou la souris) qui peint
    this.cursorOn = false; // aperçu du pinceau visible
    this.selected = null;  // soldat suivi (fiche)
    this.shakeAmt = 0;
    this.toolCats = buildCategories();
    this.tools = [PAN, ...this.toolCats.flatMap((c) => c.tools)]; // liste à plat
    this.tool = PAN;
    this.input = new Input(canvas, this);
    this.loop = new Loop(CONFIG.SIM.step, CONFIG.SIM.maxSteps, (dt) => this.update(dt), (t) => { this.camera.tick(t); this.renderer.render(this, t); }, () => this.speed);
  }

  boot() {
    this.menu = new MainMenu(this);
    this.hud = new HUD(this);
    this.toolbar = new Toolbar(this);
    this.card = new UnitCard(this);
    this.chronicle = new Chronicle(this);
    this.realms = new RealmPanel(this);
    this.realmTip = new RealmTip(this); // fiche d'un royaume en vue de carte
    this.wars = new WarPanel(this);   // fenêtre des guerres et vue guerre
    this.faithPanel = new FaithPanel(this); // tes fidèles : prières et religions
    this.saves = new SaveMenu(this);
    this.laws = new WorldLaws(this);
    this.setupAutosave();
    const onResize = () => this.renderer.resize();
    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', () => setTimeout(onResize, 200));
    onResize();
    this.startPreview();
    // sprites détaillés cuits d'avance, seulement si on les affiche (en « Sprites : plats », le
    // réglage par défaut, c'était des centaines de rendus 3D inutiles au lancement ; s'il change
    // de réglage en cours de partie, ils sont cuits à la demande, par petits morceaux)
    if (!prefs.flat) {
      const detailed = Object.values(UNIT_TYPES).filter((t) => !t.flatOnly); // les peuples « plats » n'ont pas de modèle détaillé
      this.sprites.prewarm(detailed);
      // les autres niveaux, plus tard et en douceur
      setTimeout(() => { if (!prefs.flat) this.sprites.prewarm(detailed, [2, 3, 4, 5, 6, 7, 8], ['idle', 'walk']); }, 4000);
    }
    this.loop.start();
    // écran de chargement : on le retire dès que la première image est dessinée
    const hideBoot = () => {
      const boot = document.getElementById('boot');
      if (boot && !boot.classList.contains('gone')) { boot.classList.add('gone'); setTimeout(() => boot.remove(), 600); }
    };
    requestAnimationFrame(() => requestAnimationFrame(hideBoot));
    setTimeout(hideBoot, 1500);
  }

  loadWorld(world) {
    this.world = world;
    this.units = [];
    this.selected = null;
    this.effects.clear();
    this.camps = [];
    this.kingdoms.clear();
    this.diplomacy.clear();
    this.work.clear();
    this.projectiles.clear();
    this.nemesis.clear();
    this.peoples.reset();
    this.bands.clear();
    if (this.realmTip) this.realmTip.clear();
    this.renderer.setWorld(world);
    this.grid.resize(world.w, world.h);
    this.fauna.reset(world);
    this.navy.reset(world);
    if (!world.kind || !WORLD_KINDS[world.kind].blank) this.fauna.populate(); // monde vierge : sans bêtes
    // limites de la caméra = boîte du losange du monde (en pixels iso)
    this.camera.setBounds({ x0: -world.h * 16, x1: world.w * 16, y0: -MAX_HEIGHT * 8, y1: (world.w + world.h) * 8 + 16 });
    this.clock.reset();
    this.camera.centerOn((world.w - world.h) * 8, (world.w + world.h) * 4);
  }

  // Monde d'ambiance derrière le menu, avec une petite bataille.
  startPreview() {
    this.mode = 'menu';
    this.loadWorld(generateWorld(24, 24));
    this.camera.resetZoom();
    this.previewT = 0.5;
    this.hud.hide();
    this.realms.hide();
    if (this.wars) this.wars.hide();
    if (this.faithPanel) this.faithPanel.hide();
    this.toolbar.hide();
    this.chronicle.hide();
    this.menu.show(false);
  }

  newWorld(sizeKey, kind = 'continent') {
    const s = CONFIG.WORLD_SIZES[sizeKey], K = WORLD_KINDS[kind];
    const n = K && K.sizes ? K.sizes[sizeKey] || Object.values(K.sizes)[0] : 0; // carte réelle : taille à elle
    this.loadWorld(generateWorld(n || s.w, n || s.h, undefined, kind));
    this.camera.resetZoom();
    this.speed = 1;
    this.enterPlay();
  }

  enterPlay() {
    this.mode = 'play';
    this.paused = false;
    this.menu.hide();
    this.saves.hide();
    this.laws.hide();
    this.hud.show();
    this.hud.sync();
    this.toolbar.show();
    this.chronicle.clear();
    this.chronicle.show();
    this.lastAutosave = performance.now();
  }

  // ---------------------------------------------------------------- sauvegardes
  // Le monde entier, compressé, dans un emplacement (1 à 6, ou 'auto').
  async saveWorld(slot) {
    if (this.mode !== 'play' || !this.world || this.saving) return null;
    this.saving = true;
    try {
      const { bytes, meta } = serialize(this);
      const w = this.world;
      const thumb = worldThumb(w, (i) => { const c = this.kingdoms.byId.get(w.owner[i]); return c && !c.dead && c.kingdom ? c.kingdom.color : null; });
      meta.name = meta.top || `Monde de l'an ${meta.year}`;
      askPersistence();
      return await writeSave(slot, meta, bytes, thumb);
    } finally { this.saving = false; }
  }

  async loadSaved(slot) {
    const bytes = await readSave(slot);
    this.selected = null;
    this.card.show(null);
    this.realms.hide();
    this.wars.hide();
    this.faithPanel.hide();
    deserialize(this, bytes);
    this.navy.reset(this.world); // îles et mers ; personne n'est resté en mer
    this.enterPlay();
  }

  // Sauvegarde automatique : toutes les 2 minutes de partie, et quand l'appli passe en
  // arrière-plan (sur iPhone, le système peut la fermer sans prévenir).
  setupAutosave() {
    const AUTO_EVERY = 120000;
    const auto = () => {
      if (this.mode !== 'play' || !this.world || this.saving) return;
      if (!this.units.length && !this.camps.length) return; // monde vide : rien à garder
      this.lastAutosave = performance.now();
      this.saveWorld('auto').catch((e) => console.warn('Sauvegarde auto impossible', e));
    };
    setInterval(() => { if (!this.paused && document.visibilityState === 'visible' && performance.now() - (this.lastAutosave || 0) > AUTO_EVERY) auto(); }, 5000);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && performance.now() - (this.lastAutosave || 0) > 15000) auto(); });
    window.addEventListener('pagehide', () => { if (performance.now() - (this.lastAutosave || 0) > 15000) auto(); });
  }

  openMenu() { this.menu.show(this.mode === 'play'); }

  factionColor(id) { return (FACTIONS[id] && FACTIONS[id].color) || '#ffffff'; }

  // level 0 = un villageois (métier tiré au sort), 1 à 8 = un soldat de ce niveau.
  spawnUnit(typeId, x, y, level = this.spawnLevel) {
    if (!this.world || !this.world.contains(x, y)) return null;
    // on ne pose personne dans l'eau ni dans un arbre : la case praticable la plus proche
    const spot = this.world.nearestWalkable(x, y, 2);
    if (!spot) return null;
    x = spot.x;
    y = spot.y;
    const type = UNIT_TYPES[typeId];
    let u;
    if (level === 0) {
      const camp = this.campNear(type.faction, x, y, 12);
      const counts = {};
      if (camp) for (const m of camp.members) if (m.alive && m.job) counts[m.job] = (counts[m.job] || 0) + 1;
      u = new Unit(type, x, y, 1, { role: 'civilian', job: rollJob(counts) });
    } else u = new Unit(type, x, y, level);
    u.gz = this.world.groundZ(x, y);
    this.units.push(u);
    this.assignHome(u, level === 0);
    this.bus.emit('spawn', u);
    this.peoples.spawned(u); // un cavalier mongol arrive en selle
    return u;
  }

  campNear(faction, x, y, r) {
    let best = null, bd = r;
    for (const c of this.camps) {
      if (c.faction !== faction) continue;
      const d = Math.hypot(c.x - x, c.y - y);
      if (d < bd) { bd = d; best = c; }
    }
    return best;
  }

  // Rattache un individu au campement de son peuple le plus proche ; un villageois isolé
  // en fonde un nouveau (feu de camp) là où il se trouve.
  assignHome(u, found = u.isCivilian) {
    let c = this.campNear(u.faction, u.x, u.y, 12);
    if (!c && found && u.isCivilian && u.ageGroup === 'adult') c = this.foundCamp(u);
    if (c) { u.home = c; c.members.add(u); this.kingdoms.giveClan(u); }
  }

  foundCamp(u) {
    const w = this.world;
    for (let r = 0; r <= 4; r++) {
      for (let k = 0; k < Math.max(1, r * 8); k++) {
        const a = (k / Math.max(1, r * 8)) * Math.PI * 2, tx = Math.floor(u.x + Math.cos(a) * r), ty = Math.floor(u.y + Math.sin(a) * r);
        if (tx < 2 || ty < 2 || tx >= w.w - 2 || ty >= w.h - 2 || w.obj(tx, ty) || !w.walkable(tx + 0.5, ty + 0.5)) continue;
        const c = new Camp(u.type, tx, ty, u);
        c.settle(w);
        this.camps.push(c);
        this.bus.emit('life', { kind: 'camp', u, camp: c });
        this.kingdoms.found(c, u);
        return c;
      }
    }
    return null;
  }

  eraseAt(x, y, r) {
    for (const u of this.units) if (Math.hypot(u.x - x, u.y - y) < r) u.remove = true;
    for (const a of this.animals) if (Math.hypot(a.x - x, a.y - y) < r) a.remove = true;
  }

  useTool(phase, sx, sy) {
    const fn = this.tool && this.tool[phase];
    if (!fn && phase !== 'hover') return;
    const p = this.camera.screenToWorld(sx, sy);
    // le point touché est sur le relief : on corrige par la hauteur du sol (quelques itérations),
    // sauf en vue de carte, qui est à plat (Overview)
    let w = fromIso(p.x, p.y);
    if (!this.renderer.mapView) for (let i = 0; i < 3 && this.world; i++) w = fromIso(p.x, p.y + this.world.groundZ(w.x, w.y));
    this.cursor = w; // aperçu du pinceau (Renderer.drawCursor)
    if (fn) fn.call(this.tool, this, w, p);
  }

  // Soldat vivant sous un point écran (pixels iso), le plus en avant d'abord.
  unitAt(px, py) {
    let best = null;
    for (const u of this.units) {
      if (!u.alive || u.aboard) continue;
      const k = scaleOf(u);
      const dx = px - u.sx, top = u.sy - u.z - headHeightOf(u) - 2;
      if (Math.abs(dx) <= 9 * k && py >= top && py <= u.sy + 4 && (!best || u.x + u.y > best.x + best.y)) best = u;
    }
    return best;
  }

  select(u) {
    this.selected = u;
    this.card.show(u);
  }

  // Expérience : chaque dégât rapporte, tuer rapporte beaucoup. Montée de niveau automatique.
  giveXp(u, amount) {
    if (u.role !== 'soldier') return;
    if (!u.alive || u.level >= MAX_LEVEL) return;
    u.xp += amount;
    while (u.level < MAX_LEVEL && u.xp >= LEVEL_XP[u.level]) {
      u.setLevel(u.level + 1);
      this.nemesis.addRenown(u, 5);
      this.effects.levelUp(u.sx, u.sy);
      this.effects.text(u.sx, u.sy - 46, `${u.title} !`, '#ffe07a', true);
      this.bus.emit('levelup', u);
    }
  }

  shake(n) { this.shakeAmt = Math.max(this.shakeAmt, n); }

  update(dt) {
    if (!this.world) return;
    if (this.mode === 'menu') this.updatePreview(dt);
    if (this.paused) return;
    dt *= this.speed;
    this.time += dt;
    TICK.n++;
    this.pathBudget = 10; // chemins A* calculés au plus par pas de simulation
    this.clock.update(dt);
    this.grid.rebuild(this.units);
    this.ai.update(dt);
    for (const u of this.units) u.update(dt, this);
    this.physics.update(dt);
    this.projectiles.update(dt);
    this.nemesis.update(dt);
    this.effects.update(dt);
    this.shakeAmt = Math.max(0, this.shakeAmt - dt * 30);
    this.work.update(dt);
    this.fauna.update(dt);
    this.kingdoms.update(dt);
    this.tech.update(dt);
    this.trade.update(dt);
    this.population.update(dt);
    this.slavery.update(dt);
    this.diplomacy.update(dt);
    this.social.update(dt);
    this.peoples.update(dt);
    this.faith.update(dt);
    this.bands.update(dt);
    this.navy.update(dt); // après les déplacements : les passagers suivent leur navire
    // on retire les disparus et les corps oubliés, sur place (pas de nouveau tableau à chaque pas)
    const U = this.units, ct = CONFIG.UNITS.corpseTime;
    let n = 0;
    for (let i = 0; i < U.length; i++) { const u = U[i]; if (!u.remove && (u.alive || u.deadTime <= ct)) U[n++] = u; }
    U.length = n;
  }

  updatePreview(dt) {
    const cx = this.world.w / 2, cy = this.world.h / 2;
    this.camera.centerOn((cx - cy) * 16 + Math.sin(this.time * 0.1) * 30, (cx + cy) * 8 + Math.cos(this.time * 0.08) * 20);
    let alive = 0;
    for (const u of this.units) if (u.alive) alive++;
    if (alive <= 1) {
      this.previewT -= dt;
      if (this.previewT <= 0) {
        for (let i = 0; i < 3; i++) {
          this.spawnUnit('knight', cx - 3 + rand(-0.5, 0.5), cy + i * 1.2, 3);
          this.spawnUnit('samurai', cx + 1 + i * 1.2, cy - 3 + rand(-0.5, 0.5), 3);
        }
        this.previewT = 3;
      }
    }
  }
}
