// Sauvegarde d'un monde (façon WorldBox) : tout l'état de la partie dans un petit paquet
// binaire compressé.
//
//  - La carte (sols, relief, objets, réserves, territoires) part en tableaux d'octets bruts.
//  - Les individus, colonies et royaumes sont décrits champ par champ par un encodeur
//    générique : un lien vers un autre individu / colonie / royaume devient son numéro,
//    un objet partagé (une campagne militaire suivie par toute une armée) n'est écrit
//    qu'une fois. Un champ ajouté plus tard au jeu est donc sauvegardé sans rien changer ici ;
//    seuls les états passagers (cible du moment, chemin, image d'animation…) sont laissés.
//  - Les défunts dont un vivant se souvient (parents, ennemi juré, ancien maître) restent en
//    « fantôme » réduit : nom, clan, peuple. Les ancêtres plus lointains ne sont pas gardés,
//    sinon les sauvegardes grossiraient à chaque génération.
//  - Les animaux sont écrits à part (systems/Fauna.js : espèce, position, âge, robe, colonie).
//  - Les nombres à virgule sont arrondis au millième et les valeurs vides omises, puis le
//    tout est compressé (gzip) : un grand monde bien peuplé tient en quelques dizaines de Ko.
import { Unit, reserveUnitIds } from '../entities/Unit.js';
import { Camp, reserveCampIds } from '../entities/Camp.js';
import { Kingdom, reserveKingdomIds } from '../entities/Kingdom.js';
import { UNIT_TYPES } from '../entities/unitTypes.js';
import { useName } from '../entities/names.js';
import { World } from '../world/World.js';
import { animMeta } from '../render/sprites/SpriteCache.js';

export const SAVE_VERSION = 1;
const MAGIC = 0x414c5331; // « ALS1 »

// États passagers d'un individu : recalculés ou repris à zéro au chargement.
const UNIT_SKIP = new Set([
  'type', 'gfx', 'variant', 'stats', 'maxHp', 'move', 'task', 'path', 'pathGoal', 'pathGX', 'pathGY', 'pathT',
  'progT', 'progD', 'noPath', 'target', 'lastAttacker', 'fearFrom', 'feared', 'dashDir', 'buff', 'bleed',
  'wx', 'wy', 'wxD', 'wxT', 'wanderT', 'backHome', 'siegeOn', 'wallTarget', 'koChoice', 'pendingKO', 'steerSide',
  'flash', 'anim', 'animTime', 'animSpeed', 'frame', 'vx', 'vy', 'vz', 'kx', 'ky', 'cooldown', 'retarget',
  'moveCd', 'hitIdx', 'state', 'still', 'shoutT', 'fleeT', 'fleeing', 'raging', 'cheer', 'backoff', 'sinceHit',
  'morale', 'taskWait', 'stuckT', 'taunted', 'remove', 'z', 'aboard', 'mount',
]);
const CAMP_SKIP = new Set(['type', 'shores', 'rite']);
const KINGDOM_SKIP = new Set(['type']);
// ce qu'on garde d'un défunt dont un vivant se souvient
const GHOST = ['id', 'name', 'epithet', 'epithetRank', 'epithetId', 'clan', 'persona', 'role', 'job', 'level', 'age', 'renown', 'kills', 'scars', 'oldAge', 'civSeed', 'lifespan'];

const unitNumMap = (m) => { for (const [k, x] of m) if (!(k instanceof Unit) || typeof x !== 'number') return false; return true; };
const isPlain = (v) => { const p = Object.getPrototypeOf(v); return p === Object.prototype || p === null; };
const round = (v) => (Number.isInteger(v) ? v : Math.round(v * 1000) / 1000);

// ---------------------------------------------------------------- encodage
class Encoder {
  // counts : nombre de fois où chaque objet ordinaire est rencontré (première passe) ;
  // seuls ceux qui servent plusieurs fois reçoivent un numéro.
  constructor(active, counts = null) {
    this.counting = !counts;
    this.counts = counts || new Map();
    this.active = active;        // individus présents (vivants, morts récents, disparus qui reviendront)
    this.seen = new Map();       // entité -> true (déjà mise en file)
    this.queue = [];             // [genre, entité]
    this.objs = new Map();       // objet ordinaire déjà écrit -> numéro (objets partagés)
    this.nextObj = 1;
    this.blobs = [];
    this.warned = new Set();
  }

  entity(kind, e) {
    if (!this.seen.has(e)) { this.seen.set(e, true); this.queue.push([kind, e]); }
    return kind === 'u' ? { $u: e.id } : kind === 'c' ? { $c: e.id } : { $k: e.id };
  }

  val(v) {
    if (v === null || v === undefined || typeof v === 'function') return undefined;
    if (typeof v === 'number') return Number.isFinite(v) ? round(v) : undefined;
    if (typeof v !== 'object') return v;
    if (v instanceof Unit) return this.entity('u', v);
    if (v instanceof Camp) return this.entity('c', v);
    if (v instanceof Kingdom) return this.entity('k', v);
    if (ArrayBuffer.isView(v)) { this.blobs.push(v); return { $b: this.blobs.length - 1 }; }
    if (Array.isArray(v)) return v.map((x) => { const e = this.val(x); return e === undefined ? null : e; });
    if (v instanceof Set) return { $s: [...v].map((x) => this.val(x) ?? null) };
    // opinions (individu → nombre) : liste plate « numéro, valeur entière », bien plus courte
    if (v instanceof Map && v.size && unitNumMap(v)) {
      const out = [];
      for (const [k, x] of v) { this.entity('u', k); out.push(k.id, Math.round(x)); }
      return { $mu: out };
    }
    if (v instanceof Map) return { $m: [...v].map(([k, x]) => [this.val(k) ?? null, this.val(x) ?? null]) };
    if (!isPlain(v)) {
      const n = v.constructor && v.constructor.name;
      if (!this.warned.has(n)) { this.warned.add(n); console.warn('Sauvegarde : objet ignoré', n); }
      return undefined;
    }
    // objet ordinaire ; s'il est partagé (une campagne suivie par toute une armée), il est
    // écrit une fois puis désigné par son numéro
    if (this.counting) {
      const n = this.counts.get(v) || 0;
      this.counts.set(v, n + 1);
      if (n) return undefined;
    } else if (this.counts.get(v) > 1) {
      const id = this.objs.get(v);
      if (id) return { $o: id };
      this.objs.set(v, this.nextObj);
      const out = { $id: this.nextObj++ };
      for (const k in v) { const e = this.val(v[k]); if (e !== undefined && e !== false) out[k] = e; }
      return out;
    }
    const out = {};
    for (const k in v) { const e = this.val(v[k]); if (e !== undefined && e !== false) out[k] = e; }
    return out;
  }

  fields(obj, skip) {
    const out = {};
    for (const k in obj) {
      if (skip.has(k) || k.charCodeAt(0) === 95) continue; // « _ » : caches du rendu
      const e = this.val(obj[k]);
      if (e === undefined || e === false || (Array.isArray(e) && !e.length)) continue;
      out[k] = e;
    }
    return out;
  }

  unit(u) {
    if (!this.active.has(u)) {
      // fantôme : juste de quoi se souvenir de lui
      const g = { g: 1, t: u.type.id };
      for (const k of GHOST) { const v = u[k]; if (v != null && v !== false) g[k] = typeof v === 'object' ? JSON.parse(JSON.stringify(v)) : typeof v === 'number' ? round(v) : v; }
      return g;
    }
    const f = this.fields(u, UNIT_SKIP);
    f.t = u.type.id;
    f.st = u.ko ? 'ko' : u.alive ? 'idle' : 'dead';
    return f;
  }

  camp(c) { const f = this.fields(c, CAMP_SKIP); f.t = c.type.id; return f; }
  kingdom(k) { const f = this.fields(k, KINGDOM_SKIP); f.t = k.type.id; return f; }

  // Une fois les systèmes écrits, toutes les entités rencontrées, dans l'ordre.
  drain() {
    const out = [];
    for (let i = 0; i < this.queue.length; i++) {
      const [kind, e] = this.queue[i];
      out.push([kind, kind === 'u' ? this.unit(e) : kind === 'c' ? this.camp(e) : this.kingdom(e)]);
    }
    return out;
  }
}

// État complet de la partie → { meta, bytes }.
export function serialize(game) {
  const active = new Set(game.units);
  for (const r of game.nemesis.returning) active.add(r.u);
  const counter = new Encoder(active);
  encodeDoc(game, counter);
  counter.drain();
  const E = new Encoder(active, counter.counts);
  const doc = encodeDoc(game, E);
  doc.ents = E.drain();
  // conteneur : MAGIC, taille du JSON, JSON, puis les tableaux bruts (taille + octets)
  const json = new TextEncoder().encode(JSON.stringify(doc));
  let size = 8 + json.length;
  for (const b of E.blobs) size += 4 + b.byteLength;
  const bytes = new Uint8Array(size), dv = new DataView(bytes.buffer);
  dv.setUint32(0, MAGIC);
  dv.setUint32(4, json.length);
  bytes.set(json, 8);
  let o = 8 + json.length;
  for (const b of E.blobs) {
    dv.setUint32(o, b.byteLength);
    bytes.set(new Uint8Array(b.buffer, b.byteOffset, b.byteLength), o + 4);
    o += 4 + b.byteLength;
  }
  return { bytes, meta: describe(game) };
}

function encodeDoc(game, E) {
  const w = game.world, cam = game.camera;
  // d'abord les listes qui font vivre le monde (l'ordre des entités en découle)
  return {
    v: SAVE_VERSION,
    world: {
      w: w.w, h: w.h, seed: w.seed,
      tiles: E.val(w.tiles), levels: E.val(w.levels), objs: E.val(w.objs), objHp: E.val(w.objHp), owner: E.val(w.owner),
      road: E.val(w.road), pave: E.val(w.pave),
    },
    time: round(game.time),
    clock: { t: round(game.clock.t), day: game.clock.day, year: game.clock.year },
    // le cadrage en pixels de jeu visibles (indépendant de la taille de l'écran)
    camera: { x: round(cam.x), y: round(cam.y), view: round(Math.min(cam.vw, cam.vh) / cam.zoom) },
    units: game.units.map((u) => E.val(u)),
    camps: game.camps.map((c) => E.val(c)),
    kingdoms: game.kingdoms.list.map((k) => E.val(k)),
    rels: [...game.diplomacy.rels.values()].map((r) => E.val(r)),
    returning: game.nemesis.returning.map((r) => E.val(r)),
    bands: game.bands.list.map((b) => E.val(b)),
    ruins: game.bands.ruins.map((r) => E.val(r)),
    growing: E.val(new Map(game.work.growing)),
    fauna: game.fauna.encode(E), // troupeaux, meutes, bêtes des villages
    timers: { pop: round(game.population.t), popN: game.population.n || 0, king: round(game.kingdoms.t), dip: round(game.diplomacy.t), sl: round(game.slavery.t) },
    speed: game.speed,
  };
}

// Résumé affiché dans la liste des sauvegardes.
export function describe(game) {
  let pop = 0;
  for (const u of game.units) if (u.alive || u.ko) pop++;
  const ks = game.kingdoms.alive;
  const top = ks.slice().sort((a, b) => b.population - a.population)[0];
  return {
    v: SAVE_VERSION,
    w: game.world.w, h: game.world.h,
    year: game.clock.year,
    pop,
    kingdoms: ks.length,
    top: top ? top.name : null,
    date: Date.now(),
  };
}

// ---------------------------------------------------------------- décodage
class Decoder {
  constructor(blobs) {
    this.blobs = blobs;
    this.units = new Map();
    this.camps = new Map();
    this.kingdoms = new Map();
    this.objs = new Map();
  }

  val(v) {
    if (v === null || typeof v !== 'object') return v;
    if (Array.isArray(v)) return v.map((x) => this.val(x));
    if ('$u' in v) return this.units.get(v.$u) || null;
    if ('$c' in v) return this.camps.get(v.$c) || null;
    if ('$k' in v) return this.kingdoms.get(v.$k) || null;
    if ('$o' in v) return this.objs.get(v.$o) || null;
    if ('$b' in v) return this.blobs[v.$b];
    if ('$s' in v) return new Set(v.$s.map((x) => this.val(x)));
    if ('$mu' in v) {
      const m = new Map(), a = v.$mu;
      for (let i = 0; i < a.length; i += 2) { const u = this.units.get(a[i]); if (u) m.set(u, a[i + 1]); }
      return m;
    }
    if ('$m' in v) return new Map(v.$m.map(([k, x]) => [this.val(k), this.val(x)]));
    const out = {};
    if (v.$id) this.objs.set(v.$id, out); // enregistré avant ses enfants (liens croisés)
    for (const k in v) if (k !== '$id') out[k] = this.val(v[k]);
    return out;
  }

  assign(obj, rec, skip = null) {
    for (const k in rec) if (!skip || !skip.has(k)) obj[k] = this.val(rec[k]);
  }
}

function blobsOf(bytes) {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (dv.getUint32(0) !== MAGIC) throw new Error('Ce fichier n\'est pas une sauvegarde d\'Absolute Life');
  const jl = dv.getUint32(4);
  const doc = JSON.parse(new TextDecoder().decode(bytes.subarray(8, 8 + jl)));
  const raw = [];
  let o = 8 + jl;
  while (o < bytes.length) {
    const n = dv.getUint32(o);
    raw.push(bytes.slice(o + 4, o + 4 + n)); // copie : un tampon à elle, bien aligné
    o += 4 + n;
  }
  return { doc, raw };
}

// Recrée la partie à partir d'un paquet (le monde courant est remplacé).
export function deserialize(game, bytes) {
  const { doc, raw } = blobsOf(bytes);
  if (doc.v > SAVE_VERSION) throw new Error('Sauvegarde faite par une version plus récente du jeu');
  const W = doc.world;
  // tableaux de la carte, retypés
  const typed = (i, T) => (i && '$b' in i ? new T(raw[i.$b].buffer) : null);
  const world = new World(W.w, W.h, W.seed);
  world.tiles = typed(W.tiles, Uint8Array);
  world.levels = typed(W.levels, Uint8Array);
  // anciennes sauvegardes : un octet par case (les objets au-delà de 255 y étaient perdus)
  const ob = W.objs && '$b' in W.objs ? raw[W.objs.$b] : null;
  world.objs = ob && ob.byteLength === W.w * W.h ? Uint16Array.from(new Uint8Array(ob.buffer, ob.byteOffset, ob.byteLength)) : typed(W.objs, Uint16Array);
  world.objHp = typed(W.objHp, Uint8Array);
  world.owner = typed(W.owner, Uint16Array);
  if (W.road) { world.road = typed(W.road, Uint8Array); world.pave = typed(W.pave, Uint8Array); }
  game.loadWorld(world);

  const D = new Decoder(raw);
  // 1) toutes les entités existent avant qu'on relie quoi que ce soit
  let maxU = 0, maxC = 0, maxK = 0;
  for (const [kind, r] of doc.ents) {
    if (kind === 'u') {
      const type = UNIT_TYPES[r.t] || UNIT_TYPES.knight;
      const sex = r.persona && r.persona.sex;
      const u = new Unit(type, r.x || 0, r.y || 0, 1, { role: r.role || 'soldier', job: r.job || null, sex, age: r.age || 0 });
      u.id = r.id;
      D.units.set(r.id, u);
      if (r.id > maxU) maxU = r.id;
    } else if (kind === 'c') {
      const c = Object.create(Camp.prototype);
      c.type = UNIT_TYPES[r.t] || UNIT_TYPES.knight;
      D.camps.set(r.id, c);
      if (r.id > maxC) maxC = r.id;
    } else {
      const k = Object.create(Kingdom.prototype);
      k.type = UNIT_TYPES[r.t] || UNIT_TYPES.knight;
      D.kingdoms.set(r.id, k);
      if (r.id > maxK) maxK = r.id;
    }
  }
  reserveUnitIds(maxU);
  reserveCampIds(maxC);
  reserveKingdomIds(maxK);

  // 2) les objets ordinaires partagés sont décodés dans l'ordre où ils ont été écrits
  const units = doc.units.map((x) => D.val(x));
  const camps = doc.camps.map((x) => D.val(x));
  const kingdoms = doc.kingdoms.map((x) => D.val(x));
  const rels = doc.rels.map((x) => D.val(x));
  const returning = doc.returning.map((x) => D.val(x));
  const bands = (doc.bands || []).map((x) => D.val(x));
  const ruins = (doc.ruins || []).map((x) => D.val(x));
  const growing = D.val(doc.growing);

  // 3) le contenu de chaque entité, dans l'ordre exact de l'écriture (objets partagés)
  const skipT = new Set(['t', 'st', 'g']);
  for (const [kind, r] of doc.ents) {
    if (kind === 'u') restoreUnit(D.units.get(r.id), r, D, skipT);
    else if (kind === 'c') {
      const c = D.camps.get(r.id);
      // valeurs par défaut d'une colonie (au cas où un champ manque dans une vieille sauvegarde)
      Object.assign(c, { stock: { wood: 0, stone: 0, iron: 0, gold: 0, food: 0 }, members: new Set(), piles: {}, buildings: [], site: null, built: 0, kingdom: null, chief: null, walls: null, siege: false, dead: false, founder: '' });
      D.assign(c, r, skipT);
      c.faction = c.type.faction;
      useName(c.place);
    } else {
      const k = D.kingdoms.get(r.id);
      Object.assign(k, { settlements: [], king: null, founded: 0, kings: [], player: false, policy: {}, fallen: false, captains: [] });
      D.assign(k, r, skipT);
      k.faction = k.type.faction;
      k._bonus = null;
    }
  }
  // 3 bis) les vivants une fois leur royaume relu : la vie dépend de ses techniques (médecine, acier)
  for (const [kind, r] of doc.ents) {
    if (kind !== 'u' || r.g || r.hp == null) continue;
    const u = D.units.get(r.id);
    u.setLevel(u.level || 1);
    u.hp = Math.min(u.maxHp, r.hp);
  }

  // 4) les systèmes
  game.time = doc.time || 0;
  Object.assign(game.clock, doc.clock);
  game.units = units.filter(Boolean);
  game.camps = camps.filter(Boolean);
  game.kingdoms.list = kingdoms.filter(Boolean);
  for (const c of D.camps.values()) game.kingdoms.register(c);
  game.diplomacy.rels.clear();
  game.diplomacy.gen++;
  for (const r of rels) if (r && r.a && r.b) game.diplomacy.rels.set(r.a.id < r.b.id ? r.a.id * 65536 + r.b.id : r.b.id * 65536 + r.a.id, r);
  game.nemesis.returning = returning.filter((r) => r && r.u);
  game.bands.list = bands.filter((b) => b && b.members);
  game.bands.ruins = ruins.filter((r) => r && r.tiles);
  game.bands.nextId = game.bands.list.reduce((m, b) => Math.max(m, b.id + 1), 1);
  game.work.growing = growing instanceof Map ? growing : new Map();
  game.fauna.decode(doc.fauna, D);
  const T = doc.timers || {};
  game.population.t = T.pop || 0; game.population.n = T.popN || 0;
  game.kingdoms.t = T.king || 0; game.diplomacy.t = T.dip || 0; game.slavery.t = T.sl || 0;
  world.ownerVersion++;
  if (doc.camera) {
    const cam = game.camera;
    if (doc.camera.view) cam.zoom = Math.max(cam.minZoom, Math.min(cam.maxZoom, Math.min(cam.vw, cam.vh) / doc.camera.view));
    cam.centerOn(doc.camera.x, doc.camera.y);
  }
  if (doc.speed) game.speed = doc.speed;
  return doc;
}

function restoreUnit(u, r, D, skipT) {
  if (r.g) {
    // fantôme : un défunt dont on se souvient
    D.assign(u, r, skipT);
    u.alive = false;
    u.remove = true;
    u.deadTime = 1e9;
    u.ruler = null;
    u.home = null;
    u.setLevel(u.level || 1);
    u.refreshVariant();
    u.state = 'dead';
    return;
  }
  const hp = r.hp;
  D.assign(u, r, skipT);
  // apparence, statistiques et équipement recalculés à partir de la personnalité et du niveau
  u.setLevel(u.level || 1);
  u.hp = Math.min(u.maxHp, hp ?? u.maxHp);
  u.refreshVariant();
  u.z = 0;
  if (r.st === 'ko') { u.alive = false; u.ko = true; u.state = 'ko'; u.setAnim('ko', true); }
  else if (r.st === 'dead') {
    u.alive = false; u.ko = false; u.state = 'dead';
    u.setAnim(u.oldAge ? 'ko' : 'die', true);
    u.animTime = 99; // déjà à terre
    const meta = animMeta(u.gfx.model, u.anim);
    u.frame = Math.max(0, meta.frames - 1);
  } else { u.alive = true; u.ko = false; u.state = 'idle'; u.setAnim('idle'); }
}
