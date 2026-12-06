// Sprites « plats » (style simulateur de dieu) : minuscules (un adulte ~10 px), une seule
// vue (trois quarts face pour les gens, profil pour les bêtes) tournée vers la droite et
// retournée en miroir pour la gauche, quelques images par animation, aplats de couleur,
// contour sombre. Dessinés pixel par pixel dans un buffer (makeBuffer) ; un pixel de dessin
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
// Vue de trois quarts face (tournée vers la droite), toute petite : un adulte fait ~10 px.
// morphologies : largeur de tête / torse, hauteurs (tête, torse, jambes), décalage de la tête
const MORPH = {
  human: { hw: 4, hh: 4, tw: 4, th: 3, leg: 3 },
  child: { hw: 4, hh: 3, tw: 3, th: 2, leg: 2 },
  goblin: { hw: 4, hh: 3, tw: 4, th: 2, leg: 2 },
  orc: { hw: 4, hh: 4, tw: 6, th: 4, leg: 3 },
  bear: { hw: 5, hh: 4, tw: 6, th: 4, leg: 3 },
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
const TIER = [C.LEATHER, C.IRON, C.STEEL, C.GOLD];

// arme selon le peuple et le palier (1 à 4) ; len en pixels
function gearOf(type, tier) {
  switch (type) {
    case 'knight': return { w: 'sword', len: tier >= 3 ? 5 : 4, shield: tier >= 2 ? 'kite' : null };
    case 'samurai': return { w: 'katana', len: 5, shield: null };
    case 'roman': return tier === 1 ? { w: 'spear', len: 6, shield: 'scutum' } : { w: 'gladius', len: 3, shield: 'scutum' };
    case 'ottoman': return tier === 1 ? { w: 'spear', len: 6 } : { w: 'scimitar', len: 4, shield: tier >= 3 ? 'round' : null };
    case 'goblin': return tier === 2 || tier === 3 ? { w: 'spear', len: 5 } : { w: 'dagger', len: 2 };
    case 'orc': return tier === 1 ? { w: 'club', len: 4 } : { w: 'axe', len: tier >= 4 ? 5 : 4, big: tier >= 3 };
    case 'bear': return tier === 1 ? { w: 'claw', len: 1 } : { w: 'club', len: tier >= 3 ? 5 : 4, big: tier >= 4 };
  }
  return { w: 'dagger', len: 2 };
}
const JOB_TOOL = { lumberjack: 'axe', miner: 'pick', farmer: 'hoe', builder: 'hammer', fisher: 'rod', hunter: 'spear', herder: 'staff' };

// pose d'une image : jambe levée (-1 gauche, 1 droite), affaissement, saut,
// main avant (décalage depuis l'épaule), main arrière, angle de l'arme (0 = vers l'avant, -90 = levée)
function poseOf(anim, f, thrust) {
  const p = { lift: 0, bob: 0, hop: 0, hand: [0, 2], back: [0, 2], ang: -80, up2: false, crouch: 0 };
  switch (anim) {
    case 'idle': p.bob = f; break;
    case 'walk': case 'carry':
      p.lift = [-1, 0, 1, 0][f]; p.bob = f & 1 ? 0 : 1; p.hand = [[0, 1], [0, 2], [0, 2], [0, 2]][f]; p.back = [[0, 2], [0, 2], [0, 1], [0, 2]][f]; p.ang = -70;
      if (anim === 'carry') p.up2 = true;
      break;
    case 'attack':
      if (thrust) { p.hand = [[0, 1], [2, 1], [1, 1]][f]; p.ang = [0, 0, 10][f]; }
      else { p.hand = [[0, -2], [2, -1], [1, 2]][f]; p.ang = [-135, -20, 40][f]; }
      p.lift = [0, 1, 0][f];
      break;
    case 'cheer': p.hand = [0, -2 + f]; p.back = [0, -2 + f]; p.ang = -90; p.hop = f ? 0 : 1; break;
    case 'hurt': p.hand = [0, 1]; p.ang = -120; p.crouch = 1; break;
    case 'chop': p.hand = [[0, -2], [1, 0], [2, 2]][f]; p.ang = [-135, -60, 30][f]; break;
    case 'mine': p.hand = [[0, -2], [1, 0], [2, 2]][f]; p.ang = [-120, -40, 50][f]; break;
    case 'hammer': p.hand = [[1, 0], [2, 2]][f]; p.ang = [-90, 10][f]; p.crouch = 1; break;
    case 'hoe': p.hand = [[1, 1], [1, 2]][f]; p.ang = [-50, 50][f]; break;
    case 'gather': p.crouch = 1; p.hand = [[1, 3], [1, 2]][f]; p.back = [0, 3]; p.ang = 70; break;
    case 'fish': p.hand = [1, 1]; p.ang = -40; break;
    case 'play': p.hop = f ? 2 : 0; p.hand = [0, f ? -2 : 2]; p.back = [0, f ? -2 : 2]; break;
  }
  return p;
}

// Dessine un petit être debout dans b (pieds au milieu de AX-1 et AX, sur la ligne AY).
function figure(b, d, anim, f) {
  const { px, rect, line } = P(b);
  const pe = PEOPLE[d.type] || PEOPLE.knight, child = d.age === 'child', elder = d.age === 'elder';
  const human = pe.morph === 'human', M = child && human ? MORPH.child : MORPH[pe.morph];
  const soldier = d.role === 'soldier', slave = d.role === 'slave', fem = d.fem && human, tier = d.tier || 1;
  const tool = soldier ? gearOf(d.type, tier) : { w: JOB_TOOL[d.job] || (elder ? 'cane' : null), len: d.job === 'fisher' ? 6 : 4 };
  const ps = poseOf(anim, f, tool.w === 'spear');
  if (d.load && (anim === 'walk' || anim === 'idle')) ps.up2 = true;
  const skin = pe.skin, ban = d.banner, hair = elder ? GREY : HAIRS[d.seed % HAIRS.length], SH = C.SHOE;
  const metal = TIER[tier - 1];

  // couleurs : haut (couleur du royaume), bas, manches
  let shirt = slave ? C.RAGS : ban, pants = slave ? C.RAGS_DARK : PANTS[d.seed % PANTS.length], sleeve = shirt;
  if (soldier && human) {
    pants = tier >= 3 ? metal : tier === 2 ? C.IRON : C.LEATHER;
    sleeve = d.type === 'samurai' && tier >= 2 ? C.LACQ : tier >= 2 ? (tier >= 3 ? metal : C.IRON) : ban;
    if (d.type === 'samurai' && tier >= 2) pants = C.LACQ;
  }
  if (!human) { sleeve = skin; pants = pe.morph === 'bear' ? skin : soldier && tier >= 3 ? C.IRON : C.LEATHER; }
  if (!soldier && d.culture === 'rome' && !slave) shirt = C.CREAM;

  // repères verticaux (du bas vers le haut)
  const yF = AY - ps.hop;                                   // pieds
  const down = Math.min(M.leg - 1, ps.crouch + ps.bob);     // affaissement
  const yT1 = yF - M.leg + down;                            // bas du torse
  const yT0 = yT1 - M.th + 1;                               // haut du torse (épaules)
  const stoop = elder ? 1 : 0;
  const yH1 = yT0 - 1 + (pe.morph === 'orc' || pe.morph === 'bear' ? 1 : 0) + stoop; // bas de la tête
  const yH0 = yH1 - M.hh + 1;
  const tx0 = AX - (M.tw >> 1), tx1 = tx0 + M.tw - 1;       // torse
  const hx0 = AX - (M.hw >> 1) + stoop, hx1 = hx0 + M.hw - 1; // tête

  // bras arrière (côté gauche)
  const shL = [tx0 - 1, yT0], shR = [tx1 + 1, yT0];
  let bh = [shL[0] + ps.back[0], shL[1] + ps.back[1]];
  if (ps.up2) bh = [tx0, yH0 - 1];
  line(shL[0], shL[1], bh[0], bh[1], sleeve[1]);
  px(bh[0], bh[1], skin[2]);

  // jambes (deux colonnes), bottes ; la jambe levée raccourcit
  const longRobe = (fem && !soldier) || (d.type === 'ottoman' && human && !slave) || (d.culture === 'rome' && !soldier && !slave);
  const legX = M.tw >= 6 ? [AX - 2, AX + 1] : [AX - 1, AX];
  legX.forEach((x, i) => {
    const up = (ps.lift === -1 && i === 0) || (ps.lift === 1 && i === 1) ? 1 : 0;
    const w = M.tw >= 6 ? 1 : 1;
    for (let y = yT1 + 1; y <= yF - up; y++) rect(x, y, w, 1, y === yF - up ? SH[1] : pants[i ? 2 : 1]);
  });
  // torse
  rect(tx0, yT0, M.tw, yT1 - yT0 + 1, shirt[2]);
  line(tx0, yT0, tx1, yT0, shirt[3]);
  if (longRobe) { for (let y = yT1 + 1; y < yF; y++) line(tx0, y, tx1, y, y === yF - 1 ? shirt[1] : shirt[2]); }
  if (!soldier && d.culture === 'rome' && !slave) line(tx1, yT0, tx0, yT1, ban[2]);                   // bande de la toge
  if (!slave && M.th >= 3) line(tx0, yT1, tx1, yT1, C.LEATHER[human ? 2 : 1]);                       // ceinture
  if (!human && !slave) {
    // peaux nues : torse du peuple, pagne et écharpe du royaume
    const armour = soldier && tier >= 3 && pe.morph === 'orc';
    rect(tx0, yT0, M.tw, yT1 - yT0, armour ? (tier >= 4 ? C.BLACKSTEEL : C.IRON)[2] : skin[2]);
    line(tx0, yT0, tx1, yT0, armour && tier >= 4 ? C.GOLD[2] : armour ? C.IRON[3] : skin[3]);
    line(tx0, yT1, tx1, yT1, ban[2]);
    if (M.th >= 3) line(tx0 + 1, yT0, tx1, yT1 - 1, ban[2]);
    if (pe.morph === 'bear') px(AX, yT0 + 1, C.MUZZLE[2]);
    if (pe.morph === 'orc' && soldier && tier >= 3) { px(tx0, yT0 - 1, C.BONE[3]); px(tx1, yT0 - 1, C.BONE[3]); }
  }
  if (soldier && human) {
    if (tier >= 2) line(tx0, yT0, tx1, yT0, (d.type === 'samurai' ? C.LACQ : metal)[3]);                // épaulières
    if (d.type === 'knight' && tier >= 2) px(AX, yT0 + 1, C.GOLD[2]);                                   // blason
    if (d.type === 'samurai') line(tx0, yT1 - 1, tx1, yT1 - 1, ban[3]);                                  // ceinture du royaume
    if (d.type === 'samurai' && tier >= 2) { rect(tx0, yT0 + 1, M.tw, 1, C.LACQ[2]); }
    if (d.type === 'roman' && tier >= 3) line(tx0, yT0 + 1, tx1, yT0 + 1, metal[2]);
    if (tier >= 4) px(tx1, yT0, C.GOLD[3]);
  }
  if (slave) px(tx0 + 1, yT1, C.RAGS[0]);

  // tête
  rect(hx0, yH0, M.hw, M.hh, skin[2]);
  line(hx0, yH0, hx1, yH0, skin[3]);
  const eyeY = yH0 + (M.hh >= 4 ? 2 : 1);
  if (pe.morph === 'bear') {
    px(hx0, yH0 - 1, skin[1]); px(hx1, yH0 - 1, skin[1]);                 // oreilles rondes
    rect(hx1 - 1, eyeY, 2, 2, C.MUZZLE[2]); px(hx1, eyeY, C.BLACK[1]);  // museau, truffe
    px(hx1 - 2, eyeY - 1, C.EYE[0]); px(hx0 + 1, eyeY - 1, C.EYE[0]);
  } else {
    px(hx1, eyeY, C.EYE[0]); px(hx1 - 2, eyeY, C.EYE[0]);                // deux yeux (trois quarts)
    if (slave) { px(hx1, eyeY, skin[0]); px(hx1 - 2, eyeY, skin[0]); }
  }
  if (pe.morph === 'goblin') { px(hx0 - 1, yH0 + 1, skin[2]); px(hx0 - 2, yH0, skin[3]); px(hx1 + 1, yH0 + 1, skin[2]); px(hx1 + 2, yH0, skin[3]); }
  if (pe.morph === 'orc') { px(hx1 - 1, yH1, C.BONE[3]); px(hx0 + 1, yH1, C.BONE[3]); line(hx0, yH0, hx1, yH0, skin[1]); }
  // cheveux (dessus et nuque, longs pour les femmes), barbe des anciens
  const hairs = () => {
    if (!human) return;
    line(hx0, yH0, hx1, yH0, hair[2]);
    px(hx0, yH0 + 1, hair[2]);
    if (fem) { line(hx0 - 1, yH0 + 1, hx0 - 1, yH0 + 3, hair[1]); px(hx0, yH0 + 2, hair[2]); px(hx1, yH0 + 1, hair[2]); }
    if (elder && !fem) px(hx1 - 1, yH1, GREY[3]);
  };
  const helm = (col, rows) => { rect(hx0, yH0 - 1, M.hw, rows + 1, col[2]); line(hx0, yH0 - 1, hx1, yH0 - 1, col[3]); };
  if (soldier) {
    switch (d.type) {
      case 'knight':
        if (tier === 1) { hairs(); line(hx0, yH0, hx1, yH0, C.LEATHER[2]); }
        else if (tier === 2) { helm(metal, 1); px(hx1 - 1, yH0 + 1, metal[2]); }
        else { helm(metal, 3); line(hx0 + 1, eyeY, hx1, eyeY, C.BLACK[1]); px(hx0 + 1, yH0 - 2, C.PLUME[2]); px(hx0, yH0 - 2, C.PLUME[3]); }
        break;
      case 'samurai':
        if (tier === 1) { hairs(); line(hx0, yH0 + 1, hx1, yH0 + 1, ban[3]); px(hx0 + 1, yH0 - 1, hair[1]); }
        else if (tier === 2) { line(hx0 - 1, yH0, hx1 + 1, yH0, C.STRAW[2]); line(hx0, yH0 - 1, hx1, yH0 - 1, C.STRAW[3]); }
        else { helm(tier >= 4 ? C.GOLDARM : C.BLACK, 1); px(hx0 - 1, yH0 + 1, C.BLACK[1]); px(hx1 + 1, yH0 + 1, C.BLACK[1]); px(hx0 + 1, yH0 - 2, C.GOLD[3]); px(hx1 - 1, yH0 - 2, C.GOLD[3]); }
        break;
      case 'roman':
        if (tier === 1) hairs();
        else { helm(metal, 1); px(hx0, yH0 + 2, metal[1]); line(hx0, yH0 - 2, hx1, yH0 - 2, tier >= 4 ? C.GOLD[3] : C.PLUME[2]); }
        break;
      case 'ottoman':
        if (tier <= 2) { rect(hx0 - 1, yH0 - 1, M.hw + 1, 2, C.CREAM[2]); line(hx0 - 1, yH0 - 1, hx1, yH0 - 1, C.CREAM[3]); if (tier === 2) px(hx1, yH0 - 1, ban[3]); }
        else { rect(hx0, yH0 - 1, M.hw, 2, C.CREAM[2]); rect(hx0, yH0 - 3, 2, 2, C.CREAM[3]); if (tier >= 4) { px(hx0, yH0 - 4, C.GOLD[3]); line(hx0, yH0, hx1, yH0, C.GOLD[2]); } }
        break;
      case 'goblin': if (tier >= 3) helm(tier >= 4 ? C.GOLD : C.RUST, 0); break;
      case 'orc': if (tier >= 2) { line(hx0, yH0, hx1, yH0, metal[2]); px(hx0, yH0 - 1, C.BONE[3]); px(hx1, yH0 - 1, C.BONE[3]); } break;
      case 'bear': if (tier >= 3) { line(hx0, yH0, hx1, yH0, tier >= 4 ? C.GOLD[2] : C.BONE[2]); px(AX, yH0 - 1, C.BONE[3]); } break;
    }
  } else if (human) {
    hairs();
    if (!slave) {
      if (d.culture === 'east' && (d.job === 'farmer' || d.job === 'fisher')) { line(hx0 - 1, yH0, hx1 + 1, yH0, C.STRAW[2]); line(hx0, yH0 - 1, hx1, yH0 - 1, C.STRAW[3]); }
      else if (d.culture === 'east' && !fem) px(hx0 + 1, yH0 - 1, hair[1]); // chignon
      if (d.culture === 'ottoman') { if (fem) { line(hx0 - 1, yH0, hx0 - 1, yH1, C.CREAM[2]); line(hx0, yH0 - 1, hx1, yH0 - 1, C.CREAM[3]); line(hx0, yH0, hx1, yH0, C.CREAM[2]); } else rect(hx0 + 1, yH0 - 2, 2, 2, C.RED[2]); }
    }
  }

  // bouclier, porté du côté gauche, devant le bras arrière
  if (soldier && tool.shield && anim !== 'cheer') {
    const sx = tx0 - 2, sy = yT0;
    if (tool.shield === 'scutum') { rect(sx, sy - 1, 2, 4, ban[2]); line(sx, sy - 1, sx, sy + 2, ban[1]); px(sx + 1, sy, C.GOLD[3]); }
    else if (tool.shield === 'round') { rect(sx, sy, 2, 2, C.WOOD[2]); px(sx + 1, sy, C.GOLD[3]); }
    else { rect(sx, sy, 2, 2, ban[2]); px(sx + 1, sy + 2, ban[1]); px(sx, sy, metal[3]); }
  }

  // bras avant (côté droit), main, arme ou outil
  let hx = shR[0] + ps.hand[0], hy = shR[1] + ps.hand[1];
  if (ps.up2) { hx = tx1; hy = yH0 - 1; }
  line(shR[0], shR[1], hx, hy, sleeve[2]);
  px(hx, hy, skin[3]);
  if (slave) { px(hx, hy + 1, C.STEEL[2]); px(bh[0], bh[1] + 1, C.STEEL[2]); }
  if (ps.up2 && d.load) {
    const LC = { wood: C.WOOD, stone: GREY, iron: C.IRON, gold: C.GOLD, food: ramp('#5a2a10', '#9a4a1a', '#d08a2a', '#f0c050'), wool: C.CREAM };
    const lc = LC[d.load] || C.WOOD;
    rect(tx0, yH0 - 3, M.tw, 2, lc[2]); line(tx0, yH0 - 3, tx1, yH0 - 3, lc[3]);
  } else if (tool.w) weaponAt(px, line, tool, hx, hy, ps.ang, soldier, d, tier, f);

  // couronne
  if (d.crown) {
    let top = yH0 - 1;
    for (let y = yH0 - 5; y < yH0; y++) { let any = false; for (let x = hx0; x <= hx1; x++) if (b.get(x, y)) any = true; if (any) { top = y - 1; break; } }
    line(hx0, top, hx1, top, C.GOLD[2]);
    px(hx0, top - 1, C.GOLD[3]); px(hx1, top - 1, C.GOLD[3]); if (M.hw >= 4) px(hx0 + 2, top - 1, C.GOLD[3]);
  }
}

// arme / outil tenu en (hx, hy), angle en degrés (0 = vers l'avant)
function weaponAt(px, line, g, hx, hy, angDeg, soldier, d, tier, f) {
  const a = (angDeg * Math.PI) / 180, dx = Math.cos(a), dy = Math.sin(a), L = g.len;
  const glow = soldier && d.level >= 7;
  const blade = glow ? (d.type === 'orc' || d.type === 'goblin' ? C.BLOODGLOW : C.GLOW) : soldier ? TIER[Math.max(1, tier - 1)] : C.STEEL;
  const end = (k) => [hx + dx * k, hy + dy * k];
  const shaft = (n, c) => line(hx, hy, ...end(n), c);
  const side = (k, s) => { const [ex, ey] = end(k); return [ex - dy * s, ey + dx * s]; };
  switch (g.w) {
    case 'sword': case 'gladius': case 'katana': case 'scimitar': case 'dagger':
      line(...end(1), ...end(L), (i, n) => (i === n ? blade[3] : blade[2]));
      if (g.w === 'sword' || g.w === 'gladius') { px(...side(1, 1), C.GOLD[2]); }
      if (g.w === 'scimitar') px(...side(L, 1), blade[3]);
      break;
    case 'spear': shaft(L - 1, C.WOOD[2]); px(...end(L), blade[3]); break;
    case 'club': shaft(L - 1, C.WOOD[2]); px(...end(L), C.WOOD[3]); px(...side(L - 1, 1), g.big ? C.GOLD[2] : C.WOOD[1]); break;
    case 'axe': shaft(L, C.WOOD[2]); px(...side(L - 1, -1), blade[2]); px(...side(L, -1), blade[3]); if (g.big) px(...side(L - 1, 1), blade[2]); break;
    case 'claw': px(hx + 1, hy, C.BONE[3]); break;
    case 'pick': shaft(L, C.WOOD[2]); px(...side(L, 1), C.IRON[3]); px(...side(L, -1), C.IRON[3]); break;
    case 'hoe': shaft(L, C.WOOD[2]); px(...side(L, 1), C.IRON[3]); break;
    case 'hammer': shaft(2, C.WOOD[2]); px(...end(3), C.IRON[2]); px(...side(3, 1), C.IRON[3]); break;
    case 'rod': { shaft(L, C.WOOD[3]); const [ex, ey] = end(L); line(ex + 1, ey + 1, ex + 1, ey + 2 + f, [200, 200, 210]); break; }
    case 'staff': shaft(5, C.WOOD[2]); break;
    case 'cane': line(hx, hy, hx + 1, AY, C.WOOD[2]); break;
  }
  if (glow && g.w !== 'claw') px(...end(L + 1), C.GLOW[1]);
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
