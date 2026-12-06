// Sprites « plats » (style simulateur de dieu) : minuscules (un adulte ~10 px), une seule
// vue (trois quarts face pour les gens, profil pour les bêtes) tournée vers la droite et
// retournée en miroir pour la gauche, quelques images par animation, aplats de couleur,
// contour sombre, proportions d'adulte (tête de 3 px), 8 tenues par peuple (LEVELS).
// Dessinés pixel par pixel dans un buffer (makeBuffer) ; un pixel de dessin
// = un pixel de jeu (les cases font 32 × 16 : les êtres sont petits devant le monde).
// JS pur (aucun canvas ici) : utilisable par tools/flatsheet.mjs sans navigateur.
import { makeBuffer, outlineBuffer, hash, ramp } from '../raster.js';
import { C } from '../models/common.js';

export const FW = 22, FH = 24, AX = 10, AY = 21; // cadre de dessin, pieds en (AX, AY)

// ---------------------------------------------------------------- animations
// images et cadence des boucles ; `once` : avancée lue sur l'animation du modèle détaillé
export const FLAT_ANIMS = {
  idle: { frames: 2, fps: 2 },
  walk: { frames: 4, fps: 8 },
  attack: { frames: 3, fps: 9, once: true },
  cheer: { frames: 2, fps: 4 },
  hurt: { frames: 1, fps: 1, once: true },
  die: { frames: 2, fps: 6, once: true },
  ko: { frames: 2, fps: 6, once: true },
  chop: { frames: 3, fps: 6 },
  mine: { frames: 3, fps: 6 },
  hammer: { frames: 2, fps: 8 },
  hoe: { frames: 2, fps: 4 },
  gather: { frames: 2, fps: 3 },
  fish: { frames: 2, fps: 2 },
  carry: { frames: 4, fps: 8 },
  play: { frames: 2, fps: 5 },
  // bêtes
  run: { frames: 4, fps: 12 },
  eat: { frames: 2, fps: 2 },
  sleep: { frames: 1, fps: 1 },
};
// noms d'animations des modèles détaillés → animation plate
const ALIAS = {
  attack2: 'attack', combo: 'attack', spin: 'attack', special: 'attack', charge: 'walk', cast: 'cheer',
  throw: 'attack', leap: 'attack', siege: 'attack', block: 'idle', taunt: 'cheer', sit: 'idle',
};
export function flatAnim(name) {
  if (FLAT_ANIMS[name]) return name;
  return ALIAS[name] || 'idle';
}

// ---------------------------------------------------------------- outils de dessin
const rgb = (c) => c;
function P(b) {
  const px = (x, y, c) => { if (c) b.set(Math.round(x), Math.round(y), rgb(c)); };
  const rect = (x, y, w, h, c) => { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) px(x + i, y + j, c); };
  const line = (x0, y0, x1, y1, col) => {
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
    for (let i = 0; i <= n; i++) px(x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n, typeof col === 'function' ? col(i, n) : col);
  };
  const clear = (x, y) => { x = Math.round(x); y = Math.round(y); if (x >= 0 && y >= 0 && x < b.w && y < b.h) b.data[(y * b.w + x) * 4 + 3] = 0; };
  return { px, rect, line, clear };
}

// ---------------------------------------------------------------- peuples
// Vue de trois quarts face (tournée vers la droite), proportions d'adulte (pas de grosse tête) :
// tête 3 px, torse 4 px, jambes 4 px. Lumière en haut à gauche : colonne gauche claire, droite sombre.
const MORPH = {
  human: { hw: 3, hh: 3, tw: 4, th: 4, leg: 4, aw: 1 },
  child: { hw: 3, hh: 3, tw: 3, th: 3, leg: 2, aw: 1 },
  goblin: { hw: 3, hh: 3, tw: 4, th: 3, leg: 2, aw: 1, hunch: 1 },
  orc: { hw: 3, hh: 3, tw: 6, th: 5, leg: 3, aw: 1, hunch: 1, low: 1 },
  bear: { hw: 4, hh: 3, tw: 6, th: 5, leg: 3, aw: 1, hunch: 1, low: 1 },
};
const PEOPLE = {
  knight: { morph: 'human', skin: C.SKIN, culture: 'west' },
  samurai: { morph: 'human', skin: ramp('#7a4a30', '#b07a52', '#d8a274', '#f0c494'), culture: 'east' },
  roman: { morph: 'human', skin: ramp('#704028', '#a86a46', '#d4986c', '#eebc90'), culture: 'rome' },
  ottoman: { morph: 'human', skin: ramp('#5e3420', '#965a38', '#c4825a', '#e2a67c'), culture: 'ottoman' },
  goblin: { morph: 'goblin', skin: C.GOBLIN },
  orc: { morph: 'orc', skin: C.ORC },
  bear: { morph: 'bear', skin: C.FUR },
};
const HAIRS = [C.HAIR, ramp('#1a1210', '#2a1e18', '#3a2a20', '#4e3a2c'), ramp('#6e4a18', '#a2762a', '#c89a3e', '#e6c060'), ramp('#4a1a0e', '#7a2e16', '#a4461e', '#c8642e')];
const GREY = ramp('#6a6a70', '#9a9aa2', '#c4c4cc', '#e6e6ee');
const PANTS = [C.LEATHER, ramp('#2a2a34', '#3e3e4e', '#585868', '#727284'), ramp('#3a2e1c', '#5a4a2c', '#7a6640', '#9a8456')];
const BRONZE = ramp('#4a2e12', '#86561e', '#c08a36', '#e8bc66');
const GREEN = ramp('#14301a', '#24502c', '#3a7a40', '#62a45a');
const BAN = 'ban'; // couleur du royaume

// Équipement des 8 niveaux de chaque peuple (un niveau = une tenue bien à lui).
//  helm : none cap helm great galea jingasa kabuto band fez turban bigturban bork spike pot horned skull hood laurel
//  crest : plume trans horns feather spikes oni ; body : tunic mail tabard plates cuirass lacq robe bare vest fur
//  w : arme (sword greatsword gladius katana scimitar spear dagger club axe cleaver hammer staff claw bomb scepter)
const H = (o) => o;
const LEVELS = {
  knight: [
    H({ helm: 'cap', helmCol: C.LEATHER, body: 'tunic', legs: C.LEATHER, w: 'sword', len: 3, wCol: C.IRON }),
    H({ helm: 'helm', helmCol: C.IRON, body: 'mail', bodyCol: C.IRON, legs: C.LEATHER, shield: 'round', w: 'sword', len: 4, wCol: C.IRON }),
    H({ helm: 'great', helmCol: C.STEEL, body: 'tabard', bodyCol: C.IRON, legs: C.IRON, shield: 'kite', w: 'sword', len: 4 }),
    H({ helm: 'great', helmCol: C.STEEL, crest: 'plume', crestCol: C.PLUME, body: 'tabard', bodyCol: C.STEEL, legs: C.STEEL, shield: 'kite', w: 'sword', len: 5 }),
    H({ helm: 'great', helmCol: C.SILVER, crest: 'plume', crestCol: C.CREAM, body: 'cuirass', bodyCol: C.SILVER, legs: C.SILVER, cape: BAN, shield: 'kite', w: 'sword', len: 5, wCol: C.SILVER }),
    H({ helm: 'great', helmCol: C.BLACKSTEEL, crest: 'plume', crestCol: C.PLUME, body: 'plates', bodyCol: C.BLACKSTEEL, legs: C.BLACKSTEEL, cape: C.RED, w: 'greatsword', len: 6 }),
    H({ helm: 'great', helmCol: C.STEEL, crest: 'plume', crestCol: C.GOLD, body: 'cuirass', bodyCol: C.STEEL, trim: C.GOLD, legs: C.STEEL, cape: C.ROYAL, shield: 'kite', w: 'sword', len: 6, glow: 1 }),
    H({ helm: 'great', helmCol: C.GOLDARM, crest: 'spikes', crestCol: C.GOLD, body: 'cuirass', bodyCol: C.GOLDARM, trim: C.GOLD, legs: C.GOLDARM, cape: C.PURPLE, longCape: 1, w: 'greatsword', len: 7, glow: 1 }),
  ],
  samurai: [
    H({ helm: 'jingasa', helmCol: C.STRAW, body: 'tunic', legs: C.INDIGO, w: 'spear', len: 7 }),
    H({ helm: 'jingasa', helmCol: C.BLACK, body: 'lacq', bodyCol: C.LACQ, legs: C.INDIGO, w: 'katana', len: 5 }),
    H({ helm: 'band', body: 'lacq', bodyCol: C.LACQ, trim: BAN, legs: C.LACQ, w: 'katana', len: 5 }),
    H({ helm: 'kabuto', helmCol: C.BLACK, body: 'lacq', bodyCol: C.LACQ, trim: BAN, legs: C.LACQ, w: 'katana', len: 5, flag: 1 }),
    H({ helm: 'kabuto', helmCol: C.BLACK, crest: 'horns', crestCol: C.GOLD, body: 'lacq', bodyCol: C.LACQ, trim: C.GOLD, legs: C.LACQ, sode: 1, w: 'katana', len: 6, flag: 1 }),
    H({ helm: 'kabuto', helmCol: C.BLACK, crest: 'horns', crestCol: C.GOLD, body: 'lacq', bodyCol: C.BLACK, trim: C.GOLD, legs: C.BLACK, sode: 1, mask: C.LACQ, cape: BAN, w: 'katana', len: 6 }),
    H({ helm: 'kabuto', helmCol: C.PEARL, crest: 'horns', crestCol: C.GOLD, body: 'lacq', bodyCol: C.PEARL, trim: C.LACQ, legs: C.INDIGO, sode: 1, w: 'katana', len: 7, glow: 1 }),
    H({ helm: 'kabuto', helmCol: C.LACQ, crest: 'oni', crestCol: C.GOLD, body: 'lacq', bodyCol: C.BLACK, trim: C.LACQ, legs: C.BLACK, sode: 1, mask: C.LACQ, oni: 1, cape: C.LACQ, w: 'katana', len: 7, glow: 2 }),
  ],
  roman: [
    H({ helm: 'none', body: 'tunic', legs: null, skirt: C.LEATHER, w: 'spear', len: 6 }),
    H({ helm: 'galea', helmCol: BRONZE, body: 'tunic', legs: null, skirt: C.LEATHER, shield: 'scutum', w: 'gladius', len: 3 }),
    H({ helm: 'galea', helmCol: C.IRON, body: 'mail', bodyCol: C.IRON, legs: null, skirt: C.LEATHER, shield: 'scutum', w: 'gladius', len: 3 }),
    H({ helm: 'galea', helmCol: C.STEEL, crest: 'plume', crestCol: C.PLUME, body: 'plates', bodyCol: C.STEEL, legs: null, skirt: C.LEATHER, shield: 'scutum', w: 'gladius', len: 3 }),
    H({ helm: 'galea', helmCol: C.STEEL, crest: 'trans', crestCol: C.PLUME, body: 'mail', bodyCol: C.STEEL, medals: 1, legs: null, skirt: C.RED, cape: C.RED, shield: 'scutum', w: 'gladius', len: 4 }),
    H({ helm: 'galea', helmCol: BRONZE, crest: 'trans', crestCol: C.CREAM, body: 'cuirass', bodyCol: BRONZE, legs: null, skirt: C.CREAM, cape: C.RED, w: 'gladius', len: 4 }),
    H({ helm: 'galea', helmCol: C.GOLD, crest: 'plume', crestCol: C.CREAM, body: 'cuirass', bodyCol: C.GOLDARM, legs: null, skirt: C.RED, cape: C.ROYAL, longCape: 1, w: 'gladius', len: 4, glow: 1 }),
    H({ helm: 'laurel', helmCol: C.GOLD, body: 'cuirass', bodyCol: C.GOLDARM, trim: C.PURPLE, legs: null, skirt: C.PURPLE, cape: C.PURPLE, longCape: 1, w: 'gladius', len: 4, glow: 1 }),
  ],
  ottoman: [
    H({ helm: 'fez', helmCol: C.RED, body: 'tunic', legs: C.CREAM, w: 'spear', len: 6 }),
    H({ helm: 'bork', helmCol: C.CREAM, body: 'robe', legs: C.CREAM, w: 'scimitar', len: 4 }),
    H({ helm: 'spike', helmCol: C.STEEL, body: 'mail', bodyCol: C.IRON, legs: C.RED, shield: 'round', w: 'scimitar', len: 4 }),
    H({ helm: 'turban', helmCol: C.CREAM, crest: 'feather', crestCol: C.CREAM, body: 'robe', trim: C.GOLD, legs: C.CREAM, w: 'scimitar', len: 5 }),
    H({ helm: 'spike', helmCol: C.GOLD, body: 'plates', bodyCol: C.STEEL, legs: C.RED, cape: GREEN, shield: 'round', w: 'scimitar', len: 5 }),
    H({ helm: 'bigturban', helmCol: C.CREAM, crest: 'feather', crestCol: C.PLUME, body: 'robe', trim: C.GOLD, legs: C.RED, cape: C.RED, w: 'scimitar', len: 5 }),
    H({ helm: 'bigturban', helmCol: C.CREAM, crest: 'feather', crestCol: C.GOLD, body: 'robe', bodyCol: C.PEARL, trim: C.GOLD, legs: C.CREAM, cape: GREEN, longCape: 1, w: 'scimitar', len: 5, glow: 1 }),
    H({ helm: 'bigturban', helmCol: C.PEARL, crest: 'feather', crestCol: C.GOLD, jewel: 1, body: 'robe', bodyCol: C.GOLDARM, trim: C.LACQ, legs: C.RED, cape: C.CREAM, longCape: 1, w: 'scimitar', len: 6, glow: 1 }),
  ],
  goblin: [
    H({ helm: 'none', body: 'bare', w: 'dagger', len: 2 }),
    H({ helm: 'cap', helmCol: C.LEATHER, body: 'vest', bodyCol: C.LEATHER, w: 'spear', len: 5 }),
    H({ helm: 'pot', helmCol: C.RUST, body: 'vest', bodyCol: C.LEATHER, shield: 'buckler', w: 'spear', len: 5 }),
    H({ helm: 'cap', helmCol: C.LEATHER, body: 'vest', bodyCol: C.RUST, w: 'bomb', len: 1 }),
    H({ helm: 'horned', helmCol: C.RUST, body: 'mail', bodyCol: C.RUST, w: 'sword', len: 4, wCol: C.RUST }),
    H({ helm: 'hood', helmCol: C.PURPLE, body: 'robe', bodyCol: C.PURPLE, necklace: 1, w: 'staff', len: 6, staffTop: C.BONE, glowEyes: C.HEX }),
    H({ helm: 'horned', helmCol: C.BLACKSTEEL, crest: 'spikes', crestCol: C.RUST, body: 'plates', bodyCol: C.BLACKSTEEL, cape: C.FUR, w: 'axe', len: 4, glow: 2 }),
    H({ helm: 'none', crest: 'spikes', crestCol: C.GOLD, body: 'plates', bodyCol: C.GOLDARM, cape: C.PURPLE, longCape: 1, w: 'scepter', len: 5, glow: 2 }),
  ],
  orc: [
    H({ helm: 'none', body: 'bare', w: 'club', len: 4 }),
    H({ helm: 'none', body: 'bare', strap: C.LEATHER, necklace: 1, w: 'club', len: 5, spiked: 1 }),
    H({ helm: 'helm', helmCol: C.IRON, body: 'bare', strap: C.LEATHER, pad: C.IRON, w: 'axe', len: 4 }),
    H({ helm: 'horned', helmCol: C.IRON, body: 'bare', paint: C.RED, strap: C.LEATHER, w: 'axe', len: 5, big: 1, w2: 'axe' }),
    H({ helm: 'horned', helmCol: C.BLACKSTEEL, body: 'plates', bodyCol: C.IRON, pad: C.BLACKSTEEL, w: 'axe', len: 5, big: 1 }),
    H({ helm: 'skull', helmCol: C.BONE, body: 'plates', bodyCol: C.BLACKSTEEL, pad: C.BLACKSTEEL, cape: C.FUR, w: 'cleaver', len: 5 }),
    H({ helm: 'horned', helmCol: C.BLACKSTEEL, crest: 'spikes', crestCol: C.BONE, body: 'plates', bodyCol: C.BLACKSTEEL, trim: C.RED, pad: C.BLACKSTEEL, paint: C.RED, cape: C.RED, w: 'axe', len: 6, big: 1, glow: 2 }),
    H({ helm: 'horned', helmCol: C.GOLDARM, crest: 'spikes', crestCol: C.GOLD, body: 'plates', bodyCol: C.BLACKSTEEL, trim: C.GOLD, pad: C.GOLDARM, cape: C.LACQ, longCape: 1, w: 'axe', len: 7, big: 1, glow: 2, glowEyes: C.REDEYE }),
  ],
  bear: [
    H({ helm: 'none', body: 'bare', w: 'claw', len: 1 }),
    H({ helm: 'none', body: 'bare', strap: C.LEATHER, w: 'club', len: 4 }),
    H({ helm: 'none', body: 'bare', strap: C.LEATHER, necklace: 1, paint: C.BLUE, w: 'club', len: 5, spiked: 1 }),
    H({ helm: 'none', body: 'vest', bodyCol: C.LEATHER, paint: C.RED, w: 'axe', len: 5, big: 1 }),
    H({ helm: 'helm', helmCol: C.IRON, body: 'vest', bodyCol: C.IRON, pad: C.IRON, shield: 'round', w: 'hammer', len: 5 }),
    H({ helm: 'skull', helmCol: C.BONE, body: 'bare', necklace: 1, cape: C.FUR_WHITE, w: 'staff', len: 6, staffTop: C.BONE, glowEyes: C.GLOW }),
    H({ helm: 'horned', helmCol: C.IRON, body: 'plates', bodyCol: C.IRON, pad: C.STEEL, cape: C.FUR_WHITE, w: 'hammer', len: 6, big: 1, glow: 1 }),
    H({ helm: 'none', crest: 'spikes', crestCol: C.GOLD, body: 'plates', bodyCol: C.GOLDARM, pad: C.GOLDARM, cape: C.ROYAL, longCape: 1, w: 'hammer', len: 6, big: 1, glow: 1, glowEyes: C.EMBER }),
  ],
};
const JOB_TOOL = { lumberjack: 'axe', miner: 'pick', farmer: 'hoe', builder: 'hammer', fisher: 'rod', hunter: 'spear', herder: 'staff' };

// villageois, esclaves : une « tenue » au même format que les niveaux des soldats
function civSpec(d, pe) {
  const slave = d.role === 'slave', human = pe.morph === 'human', elder = d.age === 'elder', fem = d.fem && human;
  const s = { helm: 'none', body: human ? 'tunic' : 'bare', legs: PANTS[d.seed % PANTS.length], w: JOB_TOOL[d.job] || (elder ? 'cane' : null), len: d.job === 'fisher' || d.job === 'hunter' ? 6 : d.job === 'herder' ? 5 : 4, wCol: C.STEEL, civ: 1 };
  if (!human) { s.body = slave ? 'vest' : 'bare'; s.strap = slave ? null : C.LEATHER; }
  if (fem) s.body = 'robe';
  if (slave) { s.bodyCol = C.RAGS; s.legs = C.RAGS_DARK; s.trim = C.RAGS_DARK; s.chains = 1; if (fem) s.body = 'robe'; return s; }
  switch (d.culture) {
    case 'east': if (d.job === 'farmer' || d.job === 'fisher') { s.helm = 'jingasa'; s.helmCol = C.STRAW; } else if (!fem) s.helm = 'topknot'; s.legs = C.INDIGO; break;
    case 'rome': s.body = 'robe'; s.bodyCol = C.CREAM; s.stripe = 1; break;
    case 'ottoman': if (fem) { s.helm = 'scarf'; s.helmCol = C.CREAM; } else { s.helm = 'fez'; s.helmCol = C.RED; } s.legs = C.CREAM; break;
    default: if (d.job === 'farmer' && !fem) { s.helm = 'cap'; s.helmCol = C.STRAW; }
  }
  if (d.job === 'builder' || d.job === 'miner') s.apron = C.LEATHER;
  return s;
}

// pose d'une image : jambe levée (-1 arrière, 1 avant), affaissement, saut,
// main avant / arrière (décalage depuis l'épaule), angle de l'arme (0 = vers l'avant, -90 = levée)
function poseOf(anim, f, thrust) {
  const p = { lift: 0, bob: 0, hop: 0, hand: [0, 3], back: [0, 3], ang: -80, up2: false, crouch: 0 };
  switch (anim) {
    case 'idle': p.bob = f; break;
    case 'walk': case 'carry':
      p.lift = [-1, 0, 1, 0][f]; p.bob = f & 1 ? 0 : 1; p.hand = [[1, 2], [0, 3], [-1, 3], [0, 3]][f]; p.back = [[-1, 3], [0, 3], [1, 2], [0, 3]][f]; p.ang = -70;
      if (anim === 'carry') p.up2 = true;
      break;
    case 'attack':
      if (thrust) { p.hand = [[-1, 2], [2, 1], [1, 2]][f]; p.ang = [0, 0, 10][f]; }
      else { p.hand = [[0, -2], [2, -1], [2, 2]][f]; p.ang = [-140, -25, 40][f]; }
      p.lift = [0, 1, 0][f];
      break;
    case 'cheer': p.hand = [0, -3 + f]; p.back = [0, -3 + f]; p.ang = -90; p.hop = f ? 0 : 1; break;
    case 'hurt': p.hand = [-1, 2]; p.ang = -120; p.crouch = 1; break;
    case 'chop': p.hand = [[0, -2], [1, 0], [2, 2]][f]; p.ang = [-135, -60, 30][f]; break;
    case 'mine': p.hand = [[0, -2], [1, 0], [2, 2]][f]; p.ang = [-120, -40, 50][f]; break;
    case 'hammer': p.hand = [[1, 0], [2, 2]][f]; p.ang = [-90, 10][f]; p.crouch = 1; break;
    case 'hoe': p.hand = [[1, 1], [1, 3]][f]; p.ang = [-50, 50][f]; break;
    case 'gather': p.crouch = 2; p.hand = [[1, 3], [1, 2]][f]; p.back = [0, 3]; p.ang = 70; break;
    case 'fish': p.hand = [1, 1]; p.ang = -40; break;
    case 'play': p.hop = f ? 2 : 0; p.hand = [0, f ? -3 : 2]; p.back = [0, f ? -3 : 2]; break;
  }
  return p;
}

// Dessine un être debout dans b (pieds au milieu de AX-1 et AX, sur la ligne AY).
function figure(b, d, anim, f) {
  const { px, rect, line } = P(b);
  const pe = PEOPLE[d.type] || PEOPLE.knight, child = d.age === 'child', elder = d.age === 'elder';
  const human = pe.morph === 'human', base = MORPH[pe.morph];
  // enfants : plus petits (les peuples non humains gardent leur carrure, en réduit)
  const M = !child ? base : human ? MORPH.child : { ...base, th: Math.max(2, base.th - 2), leg: Math.max(2, base.leg - 1), tw: Math.max(3, base.tw - 2), low: 0 };
  const soldier = d.role === 'soldier', fem = d.fem && human;
  const ban = d.banner, skin = pe.skin, hair = elder ? GREY : HAIRS[d.seed % HAIRS.length];
  const sp = soldier ? LEVELS[d.type][Math.max(0, Math.min(7, d.level - 1))] : civSpec(d, pe);
  const col = (c, def) => (c === BAN ? ban : c || def);
  const bodyCol = col(sp.bodyCol, human ? ban : skin), trim = col(sp.trim, C.LEATHER), legs = col(sp.legs, human ? C.LEATHER : skin);
  const ps = poseOf(anim, f, sp.w === 'spear');
  if (d.load && (anim === 'walk' || anim === 'idle')) ps.up2 = true;

  // ombrage d'un bloc : base, rangée du haut claire, colonne gauche claire, colonne droite sombre
  const block = (x, y, w, h, R) => {
    rect(x, y, w, h, R[2]);
    if (w > 1) line(x + w - 1, y, x + w - 1, y + h - 1, R[1]);
    line(x, y, x + w - 2, y, R[3]);
  };

  // repères (du bas vers le haut)
  const yF = AY - ps.hop;
  const down = Math.min(M.leg - 1, ps.crouch + ps.bob);
  const yT1 = yF - M.leg + down, yT0 = yT1 - M.th + 1;
  const stoop = (elder ? 1 : 0) + (M.hunch || 0);
  const yH1 = yT0 - 1 + (M.low || 0) + (elder ? 1 : 0), yH0 = yH1 - M.hh + 1;
  const tx0 = AX - (M.tw >> 1), tx1 = tx0 + M.tw - 1;
  const hx0 = AX - 1 + stoop - (M.hw > 3 ? 1 : 0) + (M.tw >= 6 ? 0 : 0), hx1 = hx0 + M.hw - 1;
  const shL = [tx0 - 1, yT0 + 1], shR = [tx1 + 1, yT0 + 1];
  const capeC = sp.cape ? col(sp.cape) : null;

  // cape (derrière), étendard dans le dos
  if (capeC) {
    const yb = sp.longCape ? yF - 1 : yT1 + 1;
    line(tx0 - 1, yT0, tx0 - 1, yb, capeC[2]);
    line(tx0 - 2, yT0 + 2, tx0 - 2, yb, capeC[1]);
    if (sp.longCape) px(tx0 - 3, yb, capeC[1]);
  }
  if (sp.flag) {
    line(tx0, yT0, tx0, yH0 - 3, C.WOOD[1]);
    rect(tx0 - 2, yH0 - 3, 2, 3, ban[2]); px(tx0 - 2, yH0 - 3, ban[3]); px(tx0 - 1, yH0 - 1, ban[1]);
  }
  // bras arrière
  let bh = [shL[0] + ps.back[0], shL[1] + ps.back[1] - 1];
  if (ps.up2) bh = [tx0, yH0 - 1];
  const sleeveB = sp.body === 'bare' || sp.body === 'vest' ? skin : sp.body === 'tabard' || sp.body === 'cuirass' || sp.body === 'plates' ? col(sp.legs && sp.legs !== BAN ? sp.legs : null, bodyCol) : bodyCol;
  line(shL[0], shL[1], bh[0], bh[1], sleeveB[1]);
  px(bh[0], bh[1], skin[1]);

  // jambes (deux colonnes, la jambe levée raccourcit) et chaussures ; jambes nues des Romains
  const legX = M.tw >= 6 ? [AX - 2, AX + 1] : [AX - 1, AX];
  const legCol = sp.legs === null ? skin : legs;
  legX.forEach((x, i) => {
    const up = (ps.lift === -1 && i === 0) || (ps.lift === 1 && i === 1) ? 1 : 0;
    for (let y = yT1 + 1; y <= yF - up; y++) px(x, y, y === yF - up ? C.SHOE[i ? 2 : 1] : legCol[i ? 2 : 1]);
    if (sp.legs === null && yF - up - 1 > yT1) px(x, yF - up - 1, C.LEATHER[2]); // lanières de sandales
    if (M.tw >= 6) px(x + (i ? -1 : 1), yT1 + 1, legCol[1]);
  });
  // corps
  const th = yT1 - yT0 + 1, tw = M.tw;
  switch (sp.body) {
    case 'tunic': block(tx0, yT0, tw, th, bodyCol); break;
    case 'robe': block(tx0, yT0, tw, th, bodyCol); for (let y = yT1 + 1; y < yF; y++) { rect(tx0, y, tw, 1, bodyCol[2]); px(tx1, y, bodyCol[1]); } if (sp.trim) line(tx0 + 1, yT0, tx0 + 1, yF - 1, trim[3]); break;
    case 'mail': for (let y = yT0; y <= yT1; y++) for (let x = tx0; x <= tx1; x++) px(x, y, bodyCol[(x + y) & 1 ? 2 : 1]); line(tx0, yT0, tx1 - 1, yT0, bodyCol[3]); break;
    case 'tabard': block(tx0, yT0, tw, th, bodyCol); rect(tx0 + 1, yT0 + 1, Math.max(1, tw - 2), th - 1, ban[2]); px(tx0 + 1, yT0 + 1, ban[3]); break;
    case 'plates': for (let y = yT0; y <= yT1; y++) { rect(tx0, y, tw, 1, bodyCol[(y - yT0) & 1 ? 1 : 2]); px(tx0, y, bodyCol[3]); } break;
    case 'cuirass': block(tx0, yT0, tw, th, bodyCol); px(tx0 + 1, yT0 + 1, bodyCol[3]); px(tx1 - 1, yT0 + 2, bodyCol[1]); break;
    case 'lacq': for (let y = yT0; y <= yT1; y++) { rect(tx0, y, tw, 1, bodyCol[(y - yT0) % 2 ? 1 : 2]); px(tx0, y, bodyCol[3]); } line(tx0, yT0, tx1, yT0, trim[2]); break;
    case 'bare': block(tx0, yT0, tw, th, skin); break;
    case 'vest': block(tx0, yT0, tw, th, skin); rect(tx0, yT0 + 1, 2, th - 1, bodyCol[2]); px(tx1, yT0 + 1, bodyCol[1]); break;
  }
  // ceinture, pagne, jupe à lanières, tablier, bande de toge
  if (sp.body !== 'robe' && th >= 3) line(tx0, yT1, tx1, yT1, (sp.trim ? trim : C.LEATHER)[sp.trim ? 2 : 1]);
  if (sp.body === 'bare' || (!human && sp.body !== 'robe')) { line(tx0, yT1, tx1, yT1, ban[2]); px(tx0, yT1, ban[3]); }
  if (sp.skirt) { const sk = col(sp.skirt); for (let x = tx0; x <= tx1; x++) px(x, yT1 + 1, (x & 1 ? sk[1] : sk[2])); }
  if (sp.apron) rect(tx1 - 1, yT0 + 2, 2, th - 1, sp.apron[2]);
  if (sp.stripe) line(tx1, yT0, tx0, yT1, ban[2]);
  if (sp.strap) line(tx0, yT0, tx1, yT1 - 1, sp.strap[1]);
  if (sp.necklace) for (let x = tx0 + 1; x < tx1; x += 2) px(x, yT0, C.BONE[3]);
  if (sp.medals) { px(tx0 + 1, yT0 + 1, C.SILVER[3]); px(tx0 + 2, yT0 + 2, C.SILVER[3]); }
  if (sp.pad) { const pc = col(sp.pad); px(tx0 - 1, yT0, pc[3]); px(tx1 + 1, yT0, pc[2]); px(tx0, yT0, pc[3]); px(tx1, yT0, pc[2]); }
  if (sp.sode) { px(tx0 - 1, yT0 + 1, bodyCol[2]); px(tx1 + 1, yT0 + 1, bodyCol[1]); }
  if (sp.trim && sp.body === 'cuirass') line(tx0, yT1 - 1, tx1, yT1 - 1, trim[2]);
  if (sp.body === 'tunic' && soldier && human) px(tx0 + 1, yT0 + 1, ban[3]);

  // tête
  rect(hx0, yH0, M.hw, M.hh, skin[2]);
  px(hx0, yH0 + 1, skin[1]); px(hx1, yH1, skin[1]);
  const eyeY = yH0 + 1, eye = sp.glowEyes ? sp.glowEyes[2] : C.EYE[0];
  if (pe.morph === 'bear') {
    px(hx0, yH0 - 1, skin[1]); px(hx0 + 2, yH0 - 1, skin[1]);            // oreilles rondes
    px(hx1 + 1, eyeY + 1, C.MUZZLE[2]); px(hx1, eyeY + 1, C.MUZZLE[2]); px(hx1 + 1, eyeY, C.BLACK[1]);
    px(hx1 - 1, eyeY, eye);
  } else {
    px(hx1, eyeY, eye);
    if (pe.morph === 'goblin') { px(hx0 - 1, yH0 + 1, skin[2]); px(hx0 - 2, yH0, skin[3]); px(hx1 + 1, eyeY + 1, skin[2]); }
    if (pe.morph === 'orc') { px(hx1, yH1, C.BONE[3]); px(hx1 + 1, eyeY, skin[2]); }
    if (human && !child && !fem && (elder || d.seed % 3 === 0)) px(hx1 - 1, yH1, elder ? GREY[3] : hair[1]); // barbe
  }
  if (sp.paint) { const pc = col(sp.paint); px(hx1 - 1, eyeY, pc[2]); px(hx1, eyeY + 1, pc[2]); }
  // cheveux
  const hairs = () => {
    if (!human) return;
    line(hx0, yH0, hx1, yH0, hair[2]); px(hx0, yH0, hair[3]); px(hx0, yH0 + 1, hair[1]);
    if (fem) { line(hx0 - 1, yH0 + 1, hx0 - 1, yH1 + 1, hair[1]); px(hx0, yH1, hair[2]); }
  };
  const helmC = col(sp.helmCol, C.IRON);
  const dome = (rows) => { rect(hx0, yH0 - 1, M.hw, rows + 1, helmC[2]); line(hx0, yH0 - 1, hx1 - 1, yH0 - 1, helmC[3]); px(hx1, yH0, helmC[1]); };
  switch (sp.helm) {
    case 'none': hairs(); break;
    case 'topknot': hairs(); px(hx0 + 1, yH0 - 1, hair[1]); break;
    case 'cap': hairs(); line(hx0, yH0, hx1, yH0, helmC[2]); line(hx0, yH0 - 1, hx1 - 1, yH0 - 1, helmC[3]); break;
    case 'helm': dome(1); px(hx0, yH0 + 1, helmC[1]); break;
    case 'great': dome(2); line(hx0 + 1, eyeY, hx1, eyeY, C.BLACK[1]); px(hx1, yH1, helmC[1]); break;
    case 'galea': dome(1); px(hx0, yH0 + 1, helmC[1]); px(hx1 - 1, yH0 + 2, helmC[2]); px(hx0 - 1, yH0 + 1, helmC[1]); break;
    case 'jingasa': hairs(); line(hx0 - 1, yH0, hx1 + 1, yH0, helmC[2]); line(hx0, yH0 - 1, hx1, yH0 - 1, helmC[3]); px(hx0 + 1, yH0 - 2, helmC[3]); break;
    case 'kabuto': dome(1); px(hx0 - 1, yH0 + 1, helmC[1]); px(hx0 - 1, yH0 + 2, helmC[1]); px(hx1 + 1, yH0 + 1, helmC[1]); break;
    case 'band': hairs(); px(hx0 + 1, yH0 - 1, hair[1]); line(hx0, yH0 + 1, hx1, yH0 + 1, ban[3]); px(hx0 - 1, yH0 + 1, ban[2]); px(hx1, eyeY + 1, C.EYE[0]); break;
    case 'fez': hairs(); rect(hx0, yH0 - 2, 2, 2, helmC[2]); px(hx0, yH0 - 2, helmC[3]); px(hx0 - 1, yH0 - 1, C.BLACK[2]); break;
    case 'scarf': rect(hx0 - 1, yH0 - 1, M.hw + 1, 2, helmC[2]); line(hx0 - 1, yH0, hx0 - 1, yH1 + 1, helmC[2]); line(hx0, yH0 - 1, hx1 - 1, yH0 - 1, helmC[3]); break;
    case 'turban': rect(hx0 - 1, yH0 - 1, M.hw + 1, 2, helmC[2]); line(hx0 - 1, yH0 - 1, hx1 - 1, yH0 - 1, helmC[3]); px(hx1, yH0, helmC[1]); break;
    case 'bigturban': rect(hx0 - 1, yH0 - 2, M.hw + 2, 3, helmC[2]); line(hx0 - 1, yH0 - 2, hx1, yH0 - 2, helmC[3]); px(hx1 + 1, yH0, helmC[1]); px(hx0 + 1, yH0 - 1, sp.jewel ? C.RED[3] : C.GOLD[3]); break;
    case 'bork': rect(hx0, yH0 - 1, M.hw, 2, helmC[2]); rect(hx0, yH0 - 4, 2, 3, helmC[3]); line(hx0 - 1, yH0 - 3, hx0 - 1, yH0 + 1, helmC[1]); px(hx0 + 1, yH0, C.GOLD[2]); break;
    case 'spike': dome(1); px(hx0 + 1, yH0 - 2, helmC[3]); px(hx0 + 1, yH0 - 3, helmC[3]); line(hx0 - 1, yH0 + 1, hx0 - 1, yH0 + 2, C.IRON[1]); break;
    case 'pot': dome(0); line(hx0 - 1, yH0, hx1 + 1, yH0, helmC[1]); break;
    case 'horned': dome(1); px(hx0 - 1, yH0 - 1, C.BONE[3]); px(hx0 - 1, yH0 - 2, C.BONE[2]); px(hx1 + 1, yH0 - 1, C.BONE[3]); px(hx1 + 1, yH0 - 2, C.BONE[2]); break;
    case 'skull': rect(hx0, yH0 - 1, M.hw, 3, helmC[3]); px(hx1, eyeY, C.BLACK[1]); px(hx1 - 1, eyeY, C.BLACK[1]); if (sp.glowEyes) px(hx1, eyeY, sp.glowEyes[2]); px(hx1, yH0 - 1, helmC[2]); break;
    case 'hood': rect(hx0 - 1, yH0 - 1, M.hw + 1, 2, helmC[2]); line(hx0 - 1, yH0, hx0 - 1, yH1 + 1, helmC[1]); px(hx0 - 2, yH0 - 1, helmC[1]); line(hx0, yH0 - 1, hx1 - 1, yH0 - 1, helmC[3]); break;
    case 'laurel': hairs(); px(hx0, yH0, C.GOLD[3]); px(hx0 + 1, yH0 - 1, C.GOLD[2]); px(hx1, yH0, C.GOLD[3]); px(hx0 - 1, yH0 + 1, C.GOLD[2]); break;
  }
  if (sp.mask) { const mc = col(sp.mask); line(hx0 + 1, yH1, hx1, yH1, mc[2]); if (sp.oni) { px(hx1, eyeY, C.EMBER[2]); px(hx1 + 1, yH1, C.BONE[3]); } }
  // cimier au-dessus du casque
  const topY = () => { for (let y = 0; y < FH; y++) for (let x = hx0; x <= hx1; x++) if (b.get(x, y)) return y; return yH0; };
  if (sp.crest) {
    const cc = col(sp.crestCol), t = topY();
    switch (sp.crest) {
      case 'plume': px(hx0 + 1, t - 1, cc[2]); px(hx0, t - 2, cc[3]); px(hx0 - 1, t - 2, cc[2]); px(hx0 - 1, t - 1, cc[1]); break;
      case 'trans': line(hx0 - 1, t - 1, hx1 + 1, t - 1, cc[2]); line(hx0, t - 2, hx1, t - 2, cc[3]); break;
      case 'horns': px(hx0, t - 1, cc[2]); px(hx1, t - 1, cc[2]); px(hx0 - 1, t - 2, cc[3]); px(hx1 + 1, t - 2, cc[3]); px(hx0 + 1, t, cc[3]); break;
      case 'oni': px(hx0, t - 1, C.BONE[3]); px(hx1, t - 1, C.BONE[3]); px(hx0 - 1, t - 2, C.BONE[2]); px(hx1 + 1, t - 2, C.BONE[2]); px(hx0 + 1, t - 1, cc[3]); break;
      case 'feather': px(hx0 + 1, t - 1, cc[2]); px(hx0 + 1, t - 2, cc[3]); px(hx0, t - 3, cc[3]); break;
      case 'spikes': line(hx0, t - 1, hx1, t - 1, cc[2]); for (let x = hx0; x <= hx1; x += 2) px(x, t - 2, cc[3]); break;
    }
  }

  // bouclier, côté gauche, devant le bras arrière
  if (sp.shield && anim !== 'cheer') {
    const sx = tx0 - 2, sy = yT0;
    switch (sp.shield) {
      case 'scutum': rect(sx, sy - 1, 2, 5, ban[2]); line(sx, sy - 1, sx, sy + 3, ban[3]); px(sx + 1, sy + 1, C.GOLD[3]); px(sx + 1, sy - 1, C.GOLD[2]); px(sx + 1, sy + 3, C.GOLD[2]); break;
      case 'round': rect(sx, sy, 2, 3, C.WOOD[2]); px(sx, sy, C.WOOD[3]); px(sx + 1, sy + 1, C.IRON[3]); px(sx - 1, sy + 1, C.WOOD[1]); break;
      case 'kite': rect(sx, sy, 2, 3, ban[2]); px(sx, sy, C.STEEL[3]); px(sx + 1, sy, C.STEEL[2]); px(sx + 1, sy + 3, ban[1]); px(sx + 1, sy + 1, C.GOLD[3]); break;
      case 'buckler': rect(sx + 1, sy + 1, 1, 2, C.WOOD[2]); px(sx, sy + 1, C.WOOD[3]); px(sx, sy + 2, C.WOOD[1]); break;
    }
  }

  // bras avant, main, arme ou outil
  let hx = shR[0] + ps.hand[0], hy = shR[1] + ps.hand[1] - 1;
  if (ps.up2) { hx = tx1; hy = yH0 - 1; }
  const sleeveF = sp.body === 'bare' || sp.body === 'vest' ? skin : sleeveB;
  line(shR[0], shR[1], hx, hy, sleeveF[2]);
  px(hx, hy, skin[3]);
  if (sp.chains) { px(hx, hy + 1, C.STEEL[3]); px(bh[0], bh[1] + 1, C.STEEL[3]); }
  if (ps.up2 && d.load) {
    const LC = { wood: C.WOOD, stone: GREY, iron: C.IRON, gold: C.GOLD, food: ramp('#5a2a10', '#9a4a1a', '#d08a2a', '#f0c050'), wool: C.CREAM };
    const lc = LC[d.load] || C.WOOD;
    rect(tx0, yH0 - 3, M.tw, 2, lc[2]); line(tx0, yH0 - 3, tx1 - 1, yH0 - 3, lc[3]); px(tx1, yH0 - 2, lc[1]);
  } else if (sp.w) weaponAt(px, line, sp, hx, hy, ps.ang, d, f);

  // couronne (souverain), posée sur ce qui coiffe la tête
  if (d.crown) {
    let top = yH0 - 1;
    for (let y = 0; y < yH0; y++) { let any = false; for (let x = hx0; x <= hx1; x++) if (b.get(x, y)) any = true; if (any) { top = y - 1; break; } }
    line(hx0, top, hx1, top, C.GOLD[2]); px(hx0 + 1, top, C.RED[3]);
    px(hx0, top - 1, C.GOLD[3]); px(hx1, top - 1, C.GOLD[3]);
  }
}

// arme / outil tenu en (hx, hy), angle en degrés (0 = vers l'avant)
function weaponAt(px, line, g, hx, hy, angDeg, d, f) {
  const a = (angDeg * Math.PI) / 180, dx = Math.cos(a), dy = Math.sin(a), L = g.len;
  const glow = g.glow ? (g.glow === 2 ? C.BLOODGLOW : C.GLOW) : null;
  const blade = glow || g.wCol || C.STEEL;
  const end = (k) => [hx + dx * k, hy + dy * k];
  const shaft = (n, c) => line(hx, hy, ...end(n), c);
  const side = (k, s) => { const [ex, ey] = end(k); return [ex - dy * s, ey + dx * s]; };
  switch (g.w) {
    case 'sword': case 'gladius': case 'katana': case 'scimitar': case 'dagger': case 'greatsword':
      px(hx - dx, hy - dy, g.w === 'katana' ? C.BLACK[2] : C.LEATHER[1]);
      line(...end(1), ...end(L), (i, n) => (i === n ? blade[3] : blade[2]));
      if (g.w === 'sword' || g.w === 'gladius' || g.w === 'greatsword') { px(...side(1, 1), C.GOLD[2]); px(...side(1, -1), C.GOLD[2]); }
      if (g.w === 'greatsword') line(...side(2, 1), ...side(L, 1), blade[1]);
      if (g.w === 'scimitar') px(...side(L, 1), blade[3]);
      break;
    case 'spear': shaft(L - 1, C.WOOD[2]); px(...end(L), blade[3]); px(...side(L - 1, 1), blade[2]); break;
    case 'club': shaft(L - 1, C.WOOD[2]); px(...end(L), C.WOOD[3]); px(...side(L - 1, 1), C.WOOD[1]); if (g.spiked) { px(...side(L, -1), C.BONE[3]); px(...side(L - 1, 2), C.BONE[3]); } break;
    case 'axe': shaft(L, C.WOOD[2]); px(...side(L - 1, -1), blade[2]); px(...side(L, -1), blade[3]); if (g.big) { px(...side(L - 1, 1), blade[2]); px(...side(L, 1), blade[3]); px(...side(L - 2, -1), blade[1]); } break;
    case 'cleaver': shaft(2, C.WOOD[2]); line(...end(3), ...end(L), blade[2]); line(...side(3, -1), ...side(L, -1), blade[3]); break;
    case 'hammer': shaft(g.big ? L : 3, C.WOOD[2]); { const k = g.big ? L : 3; px(...end(k), blade[2]); px(...side(k, 1), blade[2]); px(...side(k, -1), blade[3]); if (g.big) { px(...end(k + 1), blade[3]); } } break;
    case 'staff': shaft(L, C.WOOD[2]); if (g.staffTop) { px(...end(L + 1), g.staffTop[3]); if (g.glowEyes) px(...side(L + 1, 1), g.glowEyes[2]); } break;
    case 'scepter': shaft(L, C.GOLD[2]); px(...end(L + 1), (glow || C.GOLD)[3]); px(...side(L, 1), C.GOLD[3]); px(...side(L, -1), C.GOLD[3]); break;
    case 'bomb': px(hx + 1, hy - 1, C.BLACK[2]); px(hx + 1, hy - 2, C.BLACK[3]); px(hx + 2, hy - 3, f & 1 ? C.EMBER[2] : C.GOLD[3]); break;
    case 'claw': px(hx + 1, hy, C.BONE[3]); px(hx + 1, hy + 1, C.BONE[3]); break;
    case 'pick': shaft(L, C.WOOD[2]); px(...side(L, 1), C.IRON[3]); px(...side(L, -1), C.IRON[3]); break;
    case 'hoe': shaft(L, C.WOOD[2]); px(...side(L, 1), C.IRON[3]); break;
    case 'rod': { shaft(L, C.WOOD[3]); const [ex, ey] = end(L); line(ex + 1, ey + 1, ex + 1, ey + 2 + f, [200, 200, 210]); break; }
    case 'cane': line(hx, hy, hx + 1, AY, C.WOOD[2]); break;
  }
  if (glow && g.w !== 'claw' && g.w !== 'bomb' && g.w !== 'staff') px(...end(L + 1), glow[1]);
}

// ---------------------------------------------------------------- bêtes
// gabarits (pixels de dessin) : corps, pattes, cou, tête, museau, queue
const BEAST = {
  deer: { len: 7, h: 3, leg: 4, neck: [1, 2], hw: 3, hh: 2, snout: 1, tail: 'up', ears: 1 },
  boar: { len: 7, h: 4, leg: 2, neck: [0, 0], hw: 3, hh: 3, snout: 2, tail: 'thin', ears: 1, low: 1 },
  wolf: { len: 7, h: 3, leg: 3, neck: [1, 1], hw: 3, hh: 2, snout: 2, tail: 'down', ears: 2 },
  dog: { len: 6, h: 3, leg: 2, neck: [1, 1], hw: 3, hh: 2, snout: 1, tail: 'curl', ears: 1 },
  sheep: { len: 7, h: 4, leg: 2, neck: [0, 1], hw: 2, hh: 2, snout: 0, tail: 'none', ears: 0, face: C.BLACK },
  cow: { len: 9, h: 4, leg: 3, neck: [0, 1], hw: 3, hh: 3, snout: 1, tail: 'down', ears: 1 },
  horse: { len: 8, h: 3, leg: 4, neck: [2, 3], hw: 3, hh: 2, snout: 1, tail: 'long', ears: 1 },
};

function beastPose(anim, f) {
  const p = { legs: [0, 0], head: [0, 0], bob: 0, sleep: false, lunge: 0, tail: 0 };
  switch (anim) {
    case 'idle': p.tail = f; p.head = [0, f ? 0 : 0]; p.bob = 0; break;
    case 'walk': p.legs = [[1, -1], [0, 0], [-1, 1], [0, 0]][f]; p.bob = f & 1 ? 0 : 0; break;
    case 'run': p.legs = [[2, -2], [1, 1], [-2, 2], [-1, -1]][f]; p.bob = f & 1; break;
    case 'eat': p.head = [1, 3 + f]; break;
    case 'sleep': p.sleep = true; break;
    case 'attack': p.lunge = [0, 2, 1][f]; p.head = [[0, -1], [1, 0], [0, 0]][f]; p.legs = [[0, 0], [1, -1], [0, 0]][f]; break;
    case 'hurt': p.head = [-1, -1]; break;
  }
  return p;
}

function quad(b, d, anim, f) {
  const { px, rect, line } = P(b);
  const G = { ...BEAST[d.species] }, c = d.coat, young = d.young;
  if (young) { G.len -= 2; G.h -= 1; G.leg = Math.max(2, G.leg - 1); }
  const ps = beastPose(anim, f);
  const legH = ps.sleep ? 0 : G.leg, by1 = AY - legH - ps.bob, by0 = by1 - G.h + 1;
  const x0 = AX - (G.len >> 1) + ps.lunge, x1 = x0 + G.len - 1;
  // pattes (paire du fond plus sombre)
  if (!ps.sleep) {
    const leg = (x, off, col) => { line(x, by1 + 1, x + off, AY, col); };
    leg(x0 + 1, -ps.legs[0], c[0]); leg(x1 - 1, -ps.legs[1], c[0]);
    leg(x0 + 2, ps.legs[0] - 0, c[1]); leg(x1, ps.legs[1], c[1]);
    if (d.species === 'horse' || d.species === 'deer') { px(x0 + 2 + ps.legs[0], AY, C.BLACK[1]); px(x1 + ps.legs[1], AY, C.BLACK[1]); }
  }
  // corps arrondi
  rect(x0, by0, G.len, G.h, c[2]);
  line(x0 + 1, by0, x1 - 1, by0, c[3]);
  line(x0 + 1, by1, x1 - 1, by1, c[1]);
  b.set(x0, by0, null); b.data[(by0 * b.w + x0) * 4 + 3] = 0; b.data[(by0 * b.w + x1) * 4 + 3] = 0;
  // motifs
  if (d.species === 'sheep') for (let x = x0; x <= x1; x += 2) { px(x, by0 - 1, c[3]); px(x + 1, by1 + 1 - (x & 1), c[1]); }
  if (d.species === 'cow' && d.coatIdx !== 1) { px(x0 + 2, by0 + 1, C.BLACK[1]); px(x0 + 3, by0 + 1, C.BLACK[1]); px(x0 + 3, by0 + 2, C.BLACK[1]); px(x0 + 6, by0, C.BLACK[1]); px(x0 + 6, by0 + 1, C.BLACK[1]); }
  if (d.species === 'cow' && !d.male && !young && !ps.sleep) px(x0 + 4, by1 + 1, [230, 150, 160]);
  if (d.species === 'deer' && young) { px(x0 + 2, by0 + 1, c[3]); px(x0 + 4, by0 + 1, c[3]); }
  if (d.species === 'boar') line(x0 + 1, by0 - 1, x0 + 4, by0 - 1, c[0]);
  if (d.species === 'horse' && d.tame) { rect(x0 + 3, by0, 3, 2, C.LEATHER[2]); px(x0 + 4, by0, C.RED[2]); }
  // queue
  const tx = x0 - 1, ty = by0 + 1;
  switch (G.tail) {
    case 'up': px(tx, ty - 1, C.CREAM[3]); break;
    case 'thin': px(tx, ty + ps.tail, c[1]); break;
    case 'down': line(tx, ty, tx - 1, ty + 2 - ps.tail, c[1]); break;
    case 'curl': px(tx, ty - 1, c[2]); px(tx - 1, ty - 2 + ps.tail, c[2]); break;
    case 'long': line(tx, ty, tx - 1, ty + 3, C.BLACK[2]); px(tx - 1, ty + 1 - ps.tail, C.BLACK[2]); break;
  }
  // cou et tête
  const nx = x1 + G.neck[0] - 1, ny = by0 - G.neck[1];
  const hx = nx + ps.head[0], hy = ny + ps.head[1] - (G.hh >> 1) + (G.neck[1] ? 0 : 1);
  if (G.neck[1] || ps.head[1] > 0) line(x1 - 1, by0 + 1, hx, hy + 1, c[2]);
  if (d.species === 'horse') line(x1 - 2, by0, hx - 1, hy, C.BLACK[2]); // crinière
  const face = G.face || c;
  rect(hx, hy, G.hw, G.hh, face[2]);
  line(hx, hy, hx + G.hw - 1, hy, face[3]);
  if (G.snout) rect(hx + G.hw, hy + G.hh - (G.hh > 2 ? 2 : 1), G.snout, d.species === 'boar' ? 2 : 1, d.species === 'boar' ? c[3] : face[2]);
  px(hx + G.hw - 1, hy + (G.hh > 2 ? 1 : 0), ps.sleep ? face[1] : C.EYE[0]);
  if (G.ears) { px(hx, hy - 1, face[1]); if (G.ears > 1) px(hx + 1, hy - 1, face[2]); }
  if (d.species === 'sheep') { px(hx - 1, hy, c[3]); }
  if (d.species === 'boar' && !young) px(hx + G.hw + 1, hy + G.hh - 2, C.BONE[3]);
  if (d.species === 'cow') { px(hx, hy - 1, C.BONE[3]); }
  if (d.species === 'deer' && d.male && !young) { line(hx + 1, hy - 1, hx, hy - 4, C.BONE[2]); px(hx - 1, hy - 3, C.BONE[2]); px(hx + 1, hy - 3, C.BONE[2]); px(hx + 1, hy - 5, C.BONE[3]); }
  if (d.species === 'wolf' && anim === 'attack' && f === 1) px(hx + G.hw + 1, hy + 1, C.BONE[3]);
}

function hen(b, d, anim, f) {
  const { px, rect, line } = P(b);
  const c = d.coat, ps = beastPose(anim, f), young = d.young;
  const s = young ? 2 : 4, y1 = AY - (ps.sleep ? 0 : 2), y0 = y1 - (young ? 1 : 2), x0 = AX - 2;
  if (!ps.sleep) { px(AX - 1 + ps.legs[0], AY, C.STRAW[2]); px(AX + ps.legs[1], AY, C.STRAW[2]); line(AX - 1, y1 + 1, AX - 1, AY - 1, C.STRAW[2]); line(AX, y1 + 1, AX, AY - 1, C.STRAW[2]); }
  rect(x0, y0, s, y1 - y0 + 1, young ? [240, 220, 110] : c[2]);
  line(x0, y0, x0 + s - 1, y0, young ? [255, 240, 150] : c[3]);
  if (!young) { px(x0 - 1, y0 - 1, d.male ? C.BLACK[2] : c[1]); if (d.male) px(x0 - 1, y0 - 2, [40, 110, 70]); }
  const hx = x0 + s - 1 + ps.head[0], hy = y0 - 2 + ps.head[1] + (anim === 'eat' ? 1 : 0);
  rect(hx, hy, 2, 2, young ? [240, 220, 110] : c[2]);
  px(hx + 2, hy + 1, C.STRAW[3]);
  px(hx + 1, hy, C.EYE[0]);
  if (!young) { px(hx, hy - 1, C.RED[3]); if (d.male) px(hx + 1, hy - 1, C.RED[3]); px(hx + 1, hy + 2, C.RED[2]); }
}

// ---------------------------------------------------------------- mort, chute
// couché : l'image debout tournée d'un quart (de dos, tête en arrière) ; bête : pattes en l'air
function laid(src, beast, blood) {
  const out = makeBuffer(FW, FH);
  let maxY = -1;
  const pts = [];
  for (let y = 0; y < src.h; y++) for (let x = 0; x < src.w; x++) {
    const o = (y * src.w + x) * 4;
    if (!src.data[o + 3]) continue;
    const dx = x - AX, dy = y - AY;
    const nx = beast ? x : AX + dy - 1, ny = beast ? 2 * AY - 6 - y : AY - dx;
    pts.push([nx, ny, src.data[o], src.data[o + 1], src.data[o + 2]]);
    if (ny > maxY) maxY = ny;
  }
  const sh = AY - maxY;
  if (blood) for (let i = -3; i <= 3; i++) out.set(AX - 2 + i, AY, C.BLOOD[hash(i, 3, 7) < 0.5 ? 2 : 1]);
  for (const [x, y, r, g, bb] of pts) out.set(x, y + sh, [r, g, bb]);
  if (blood) { out.set(AX - 5, AY, C.BLOOD[2]); out.set(AX + 2, AY, C.BLOOD[1]); }
  return out;
}

// ---------------------------------------------------------------- cuisson
// d : { kind: 'unit', type, role, tier, level, job, fem, age, crown, load, banner, seed, culture }
//   ou { kind: 'animal', species, coat (rampe), coatIdx, young, male, tame }
// renvoie les images (buffers FW×FH) de l'animation plate `anim`
export function bakeFlat(d, anim) {
  const A = FLAT_ANIMS[anim], frames = [];
  const draw = (b, a, f) => {
    if (d.kind === 'animal') (d.species === 'chicken' ? hen : quad)(b, d, a, f);
    else figure(b, d, a, f);
    outlineBuffer(b, 0.35);
  };
  for (let f = 0; f < A.frames; f++) {
    const b = makeBuffer(FW, FH);
    if (anim === 'die' || anim === 'ko') {
      if (f === 0) {
        // genoux à terre / la bête qui flanche
        if (d.kind === 'animal') draw(b, 'hurt', 0);
        else figure(b, d, 'hurt', 0), outlineBuffer(b, 0.35);
      } else if (d.kind === 'animal') {
        if (anim === 'die') for (let i = -3; i <= 3; i++) b.set(AX + i, AY, C.BLOOD[hash(i, 5, 7) < 0.5 ? 2 : 1]);
        (d.species === 'chicken' ? hen : quad)(b, { ...d, dead: true }, 'sleep', 0);
        outlineBuffer(b, 0.3);
      } else {
        const s = makeBuffer(FW, FH);
        draw(s, 'idle', 0);
        frames.push(laid(s, false, anim === 'die'));
        continue;
      }
    } else draw(b, anim, f);
    frames.push(b);
  }
  return frames;
}
