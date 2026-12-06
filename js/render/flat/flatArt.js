// Sprites « plats » (style simulateur de dieu) : une seule vue de profil, tournée vers la
// droite (retournée en miroir pour la gauche), quelques images par animation, aplats de
// couleur, contour sombre. Dessinés pixel par pixel dans un buffer (makeBuffer), puis
// agrandis ×2 par FlatSprites : un pixel de dessin = 2 pixels de jeu.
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
// morphologies (pixels de dessin)
const MORPH = {
  human: { leg: 3, torso: 4, tw: 4, hw: 4, hh: 4, fwd: 0 },
  child: { leg: 2, torso: 3, tw: 3, hw: 4, hh: 3, fwd: 0 },
  goblin: { leg: 2, torso: 3, tw: 4, hw: 4, hh: 3, fwd: 1 },
  orc: { leg: 3, torso: 5, tw: 6, hw: 4, hh: 4, fwd: 1 },
  bear: { leg: 3, torso: 5, tw: 6, hw: 5, hh: 4, fwd: 1 },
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

// équipement : arme selon le peuple et le palier (1 à 4)
function gearOf(type, tier) {
  switch (type) {
    case 'knight': return { w: tier >= 3 ? 'sword' : tier === 2 ? 'sword' : 'sword', len: 4 + (tier >= 3 ? 1 : 0), shield: tier >= 2 ? 'kite' : null };
    case 'samurai': return { w: 'katana', len: 6, shield: null };
    case 'roman': return { w: tier === 1 ? 'spear' : 'gladius', len: tier === 1 ? 7 : 3, shield: 'scutum' };
    case 'ottoman': return { w: tier === 1 ? 'spear' : 'scimitar', len: tier === 1 ? 7 : 5, shield: tier >= 3 ? 'round' : null };
    case 'goblin': return { w: tier === 1 ? 'dagger' : tier === 4 ? 'dagger' : 'spear', len: tier === 1 || tier === 4 ? 2 : 6, shield: null };
    case 'orc': return { w: tier === 1 ? 'club' : 'axe', len: tier >= 4 ? 6 : 5, big: tier >= 3, shield: null };
    case 'bear': return { w: tier === 1 ? 'claw' : 'club', len: tier >= 3 ? 6 : 5, big: tier >= 4, shield: null };
  }
  return { w: 'dagger', len: 2 };
}
const JOB_TOOL = { lumberjack: 'axe', miner: 'pick', farmer: 'hoe', builder: 'hammer', fisher: 'rod', hunter: 'spear', herder: 'staff' };

// pose d'une image : jambes (décalage des pieds), affaissement, main avant, angle de l'arme
function poseOf(anim, f, tool) {
  const p = { legs: [0, 0], bob: 0, hand: [1, 3], back: [-1, 3], ang: -70, up2: false, crouch: 0, hop: 0, tilt: 0 };
  const thrust = tool === 'spear' || tool === 'katana-thrust';
  switch (anim) {
    case 'idle': p.bob = f; p.hand = [2, 2]; p.ang = -75; break;
    case 'walk': case 'carry':
      p.legs = [[1, -1], [0, 0], [-1, 1], [0, 0]][f]; p.bob = f & 1;
      p.hand = [[1, 2], [2, 2], [2, 1], [2, 2]][f]; p.back = [[0, 3], [-1, 3], [-2, 3], [-1, 3]][f]; p.ang = -60;
      if (anim === 'carry') { p.up2 = true; }
      break;
    case 'attack':
      if (thrust) { p.hand = [[-1, 2], [3, 1], [2, 2]][f]; p.ang = [0, 0, 10][f]; }
      else { p.hand = [[-1, -1], [2, 1], [2, 3]][f]; p.ang = [-140, -10, 45][f]; }
      p.legs = [[0, 0], [1, -1], [1, -1]][f];
      break;
    case 'cheer': p.hand = [0, -2 + f]; p.back = [-1, -2 + f]; p.ang = -90; p.hop = f ? 0 : 1; break;
    case 'hurt': p.tilt = -1; p.hand = [-1, 2]; p.ang = -110; break;
    case 'chop': p.hand = [[-1, -1], [1, 0], [2, 2]][f]; p.ang = [-130, -60, 30][f]; break;
    case 'mine': p.hand = [[-1, -1], [1, 0], [2, 2]][f]; p.ang = [-120, -40, 50][f]; break;
    case 'hammer': p.hand = [[1, 0], [2, 2]][f]; p.ang = [-90, 10][f]; p.crouch = 1; break;
    case 'hoe': p.hand = [[1, 1], [2, 2]][f]; p.ang = [-50, 50][f]; break;
    case 'gather': p.crouch = 2; p.hand = [[2, 3], [2, 2]][f]; p.back = [1, 3]; p.ang = 60; break;
    case 'fish': p.hand = [2, 1]; p.ang = -35; break;
    case 'play': p.hop = f ? 2 : 0; p.hand = [1, f ? -1 : 2]; p.back = [-1, f ? -1 : 2]; p.legs = f ? [1, -1] : [0, 0]; break;
  }
  return p;
}

// Dessine un humanoïde debout (vers la droite) dans b.
function figure(b, d, anim, f) {
  const { px, rect, line, clear } = P(b);
  const pe = PEOPLE[d.type] || PEOPLE.knight, child = d.age === 'child', elder = d.age === 'elder';
  const M = child ? { ...MORPH.child, fwd: pe.morph === 'human' ? 0 : MORPH[pe.morph].fwd } : MORPH[pe.morph];
  const soldier = d.role === 'soldier', slave = d.role === 'slave', fem = d.fem, tier = d.tier || 1;
  const tool = soldier ? gearOf(d.type, tier) : { w: JOB_TOOL[d.job] || (elder ? 'cane' : null), len: d.job === 'fisher' ? 7 : 5 };
  const ps = poseOf(anim, f, tool.w === 'spear' ? 'spear' : '');
  if (d.load && (anim === 'walk' || anim === 'idle')) ps.up2 = true;
  const skin = pe.skin, ban = d.banner, hair = elder ? GREY : HAIRS[d.seed % HAIRS.length];
  const SH = C.SHOE[1];
  // couleurs de l'habit
  let shirt = slave ? C.RAGS : ban, pants = slave ? C.RAGS_DARK : PANTS[d.seed % PANTS.length], arm = shirt;
  if (soldier) {
    const metal = TIER[tier - 1];
    pants = tier >= 3 ? metal : tier === 2 ? C.IRON : C.LEATHER;
    arm = tier >= 2 ? (d.type === 'samurai' ? C.LACQ : metal) : ban;
    if (d.type === 'samurai' && tier >= 2) pants = C.LACQ;
    if (pe.morph !== 'human') { pants = pe.morph === 'bear' ? skin : tier >= 3 ? C.IRON : C.LEATHER; arm = skin; }
  } else if (pe.morph !== 'human') { arm = skin; pants = pe.morph === 'bear' ? skin : C.LEATHER; }
  if (!soldier && d.culture === 'rome' && !slave) shirt = C.CREAM;

  const lift = ps.hop, crouch = ps.crouch + ps.bob + (elder ? 1 : 0);
  const feetY = AY - lift, hipY = feetY - M.leg + Math.min(M.leg - 1, crouch);
  const cx = AX + ps.tilt, tw = M.tw, tx0 = cx - (tw >> 1), tTop = hipY - M.torso;
  const sx = cx + (elder ? 1 : 0) + M.fwd; // épaules (le dos se voûte)
  const hx0 = sx - (M.hw >> 1) + (pe.morph === 'human' ? 0 : 1), hTop = tTop - M.hh + (pe.morph === 'orc' || pe.morph === 'bear' ? 1 : 0);

  // bras arrière (plus sombre) et sa main
  const shY = tTop + 1;
  const bh = [sx - 1 + ps.back[0], shY + ps.back[1]];
  if (ps.up2) { bh[0] = sx; bh[1] = hTop - 1; }
  line(sx - 1, shY, bh[0], bh[1], arm[1]);
  px(bh[0], bh[1], skin[1]);
  // jambes
  const leg = (x, off, c) => { line(x, hipY + 1, x + off, feetY - 1, c); px(x + off, feetY, SH); px(x + off + 1, feetY, SH); };
  leg(cx - 1, ps.legs[1], pants[1]);
  leg(cx, ps.legs[0], pants[2]);
  // torse
  rect(tx0, tTop, tw, hipY - tTop + 1, shirt[2]);
  line(tx0, tTop, tx0 + tw - 1, tTop, shirt[3]);
  line(tx0, hipY, tx0 + tw - 1, hipY, shirt[1]);
  // robe, kaftan, toge : le torse descend sur les jambes
  const long = (!soldier && fem && pe.morph === 'human') || (d.type === 'ottoman' && pe.morph === 'human' && !slave) || (d.culture === 'rome' && !soldier && !slave);
  if (long) { rect(tx0, hipY, tw, Math.max(1, feetY - hipY - 1), shirt[2]); line(tx0, feetY - 1, tx0 + tw - 1, feetY - 1, shirt[1]); }
  if (!soldier && d.culture === 'rome' && !slave) line(tx0 + tw - 2, tTop, tx0 + 1, hipY + 1, ban[2]); // bande de la toge
  // ceinture
  if (!slave && tw >= 4) line(tx0, hipY - 1, tx0 + tw - 1, hipY - 1, soldier ? C.LEATHER[1] : C.LEATHER[2]);
  // armure du torse
  if (soldier && pe.morph === 'human') {
    if (d.type === 'knight' && tier >= 2) { line(tx0, tTop, tx0 + tw - 1, tTop, TIER[tier - 1][3]); px(tx0 + tw, tTop, TIER[tier - 1][2]); }
    if (d.type === 'roman' && tier >= 2) for (let y = tTop + 1; y < hipY - 1; y += 2) line(tx0, y, tx0 + tw - 1, y, TIER[Math.min(3, tier - 1)][2]);
    if (d.type === 'samurai' && tier >= 2) { rect(tx0 - 1, tTop, 1, 2, C.LACQ[2]); rect(tx0 + tw, tTop, 1, 2, C.LACQ[2]); if (tier >= 4) line(tx0, tTop, tx0 + tw - 1, tTop, C.GOLD[3]); }
  }
  if (soldier && pe.morph === 'orc' && tier >= 3) { px(tx0, tTop - 1, C.BONE[3]); px(tx0 + tw - 1, tTop - 1, C.BONE[3]); }
  if (pe.morph !== 'human' && !slave) {
    // peaux nues : torse de la couleur du peuple, pagne ou écharpe du royaume
    if (!soldier || pe.morph !== 'human') {
      rect(tx0, tTop, tw, hipY - tTop - 1, soldier && tier >= 3 && pe.morph === 'orc' ? (tier >= 4 ? C.BLACKSTEEL : C.IRON)[2] : skin[2]);
      if (soldier && tier >= 4 && pe.morph === 'orc') line(tx0, tTop, tx0 + tw - 1, tTop, C.GOLD[2]);
      line(tx0, tTop, tx0 + tw - 1, tTop, skin[3]);
      line(tx0 + 1, tTop, tx0 + tw - 1, hipY - 2, ban[2]); // écharpe
      rect(tx0, hipY - 1, tw, 2, ban[2]); line(tx0, hipY, tx0 + tw - 1, hipY, ban[1]);
      if (pe.morph === 'bear') { px(tx0 + tw - 2, tTop + 2, C.MUZZLE[2]); px(tx0 + tw - 1, tTop + 2, C.MUZZLE[2]); }
    }
  }
  if (slave) { px(tx0 + 1, tTop + 2, C.RAGS[0]); px(tx0 + tw - 1, hipY, null); }

  // tête
  const hw = M.hw, hh = M.hh;
  rect(hx0, hTop, hw, hh, skin[2]);
  line(hx0, hTop, hx0 + hw - 1, hTop, skin[3]);
  const eyeX = hx0 + hw - 2, eyeY = hTop + (hh >= 4 ? 1 : 1);
  px(eyeX, eyeY, slave ? skin[0] : C.EYE[0]);
  if (pe.morph === 'goblin') { px(hx0 - 1, hTop + 1, skin[2]); px(hx0 - 2, hTop, skin[3]); px(hx0 + hw, hTop + 2, skin[2]); /* oreilles, nez */ }
  if (pe.morph === 'orc') { px(hx0 + hw - 1, hTop + hh - 1, C.BONE[3]); px(hx0 + hw, hTop + 1, skin[2]); line(hx0, hTop + hh, hx0 + hw - 1, hTop + hh, skin[1]); }
  if (pe.morph === 'bear') { rect(hx0 + hw, hTop + 2, 2, 2, C.MUZZLE[2]); px(hx0 + hw + 1, hTop + 2, C.BLACK[1]); px(hx0, hTop - 1, skin[1]); px(hx0 + 2, hTop - 1, skin[1]); }
  if (pe.morph === 'human' && !child) px(hx0 + hw, hTop + 2, skin[2]); // nez
  // cheveux (de dos) et barbe des anciens
  const hairs = () => {
    if (pe.morph !== 'human') return;
    line(hx0, hTop, hx0 + hw - 1, hTop, hair[2]);
    line(hx0, hTop, hx0, hTop + (fem ? hh : 2), hair[2]);
    if (fem) { px(hx0 - 1, hTop + 2, hair[2]); px(hx0 - 1, hTop + 3, hair[1]); px(hx0 + 1, hTop + 1, hair[2]); }
    if (elder && !fem) line(hx0 + hw - 2, hTop + hh, hx0 + hw - 1, hTop + hh, GREY[3]);
  };
  // couvre-chefs
  const hat = () => {
    const metal = TIER[tier - 1];
    if (soldier) {
      switch (d.type) {
        case 'knight':
          if (tier === 1) { line(hx0, hTop, hx0 + hw - 1, hTop, C.LEATHER[2]); px(hx0, hTop + 1, C.LEATHER[1]); }
          else if (tier === 2) { rect(hx0, hTop - 1, hw, 2, metal[2]); px(hx0 + hw - 1, hTop + 1, metal[2]); line(hx0, hTop - 1, hx0 + hw - 1, hTop - 1, metal[3]); }
          else { rect(hx0, hTop - 1, hw, hh + 1, metal[2]); line(hx0, hTop - 1, hx0 + hw - 1, hTop - 1, metal[3]); line(hx0 + 1, hTop + 1, hx0 + hw - 1, hTop + 1, C.BLACK[0]); px(hx0 + 1, hTop - 2, C.PLUME[2]); px(hx0, hTop - 2, C.PLUME[2]); px(hx0 - 1, hTop - 1, C.PLUME[1]); }
          break;
        case 'samurai':
          if (tier === 1) { line(hx0, hTop + 1, hx0 + hw - 1, hTop + 1, ban[2]); px(hx0 - 1, hTop + 1, ban[1]); hairs(); px(hx0 + 1, hTop - 1, hair[1]); }
          else if (tier === 2) { line(hx0 - 1, hTop, hx0 + hw, hTop, C.STRAW[2]); line(hx0, hTop - 1, hx0 + hw - 1, hTop - 1, C.STRAW[3]); px(hx0 + 1, hTop - 2, C.STRAW[3]); }
          else { rect(hx0, hTop - 1, hw, 2, tier >= 4 ? C.GOLDARM[2] : C.BLACK[2]); px(hx0 - 1, hTop + 1, C.BLACK[1]); px(hx0 + hw, hTop + 1, C.BLACK[1]); px(hx0 + 1, hTop - 2, C.GOLD[3]); px(hx0 + 2, hTop - 3, C.GOLD[3]); px(hx0 + 3, hTop - 2, C.GOLD[3]); }
          break;
        case 'roman':
          if (tier === 1) { hairs(); }
          else { rect(hx0, hTop - 1, hw, 2, metal[2]); px(hx0, hTop + 1, metal[1]); line(hx0 - 1, hTop - 2, hx0 + hw, hTop - 2, tier >= 4 ? C.GOLD[3] : C.PLUME[2]); line(hx0, hTop - 3, hx0 + hw - 1, hTop - 3, tier >= 4 ? C.GOLD[2] : C.PLUME[1]); }
          break;
        case 'ottoman':
          if (tier <= 2) { rect(hx0 - 1, hTop - 2, hw + 1, 3, C.CREAM[2]); line(hx0 - 1, hTop - 2, hx0 + hw - 1, hTop - 2, C.CREAM[3]); if (tier === 2) px(hx0 + hw - 1, hTop - 2, ban[3]); }
          else { rect(hx0, hTop - 1, hw, 2, C.CREAM[2]); rect(hx0, hTop - 4, 3, 3, C.CREAM[3]); px(hx0 - 1, hTop - 4, C.CREAM[2]); if (tier >= 4) { px(hx0 + 1, hTop - 5, C.GOLD[3]); line(hx0, hTop, hx0 + hw - 1, hTop, C.GOLD[2]); } }
          break;
        case 'goblin':
          if (tier >= 3) { rect(hx0, hTop - 1, hw, 2, tier >= 4 ? C.GOLD[2] : C.RUST[2]); px(hx0 + hw - 1, hTop - 2, C.RUST[1]); }
          break;
        case 'orc':
          if (tier >= 2) { line(hx0, hTop, hx0 + hw - 1, hTop, metal[2]); px(hx0, hTop - 1, C.BONE[3]); px(hx0 + hw - 1, hTop - 1, C.BONE[3]); }
          break;
        case 'bear':
          if (tier >= 3) { line(hx0, hTop, hx0 + hw - 1, hTop, C.BONE[2]); px(hx0 + 1, hTop - 1, C.BONE[3]); px(hx0 + 3, hTop - 1, C.BONE[3]); }
          break;
      }
    } else if (pe.morph === 'human') {
      hairs();
      if (slave) return;
      if (d.culture === 'east' && (d.job === 'farmer' || d.job === 'fisher')) { line(hx0 - 1, hTop, hx0 + hw, hTop, C.STRAW[2]); line(hx0, hTop - 1, hx0 + hw - 1, hTop - 1, C.STRAW[3]); }
      else if (d.culture === 'east' && !fem) px(hx0 + 1, hTop - 1, hair[1]); // chignon
      if (d.culture === 'ottoman') { if (fem) { rect(hx0 - 1, hTop, 2, hh, C.CREAM[2]); line(hx0, hTop - 1, hx0 + hw - 1, hTop - 1, C.CREAM[3]); } else { rect(hx0, hTop - 2, 3, 2, C.RED[2]); px(hx0 - 1, hTop - 1, C.RED[1]); } }
    }
  };
  hat();

  // bouclier (devant le corps)
  const g = tool;
  if (soldier && g.shield && anim !== 'cheer') {
    const sxS = cx + 1, syS = tTop + 1;
    if (g.shield === 'scutum') { rect(sxS, syS - 1, 3, 6, ban[2]); line(sxS, syS - 1, sxS, syS + 4, ban[1]); px(sxS + 1, syS + 2, C.GOLD[3]); line(sxS + 2, syS - 1, sxS + 2, syS + 4, ban[3]); }
    else if (g.shield === 'round') { rect(sxS, syS, 3, 3, C.WOOD[2]); px(sxS + 1, syS - 1, C.WOOD[2]); px(sxS + 1, syS + 3, C.WOOD[2]); px(sxS + 1, syS + 1, C.GOLD[3]); }
    else { rect(sxS, syS, 3, 3, ban[2]); px(sxS + 1, syS + 3, ban[2]); line(sxS, syS, sxS + 2, syS, TIER[tier - 1][3]); px(sxS + 1, syS + 1, C.GOLD[3]); }
  }

  // bras avant, main et arme / outil
  let hx = sx + ps.hand[0], hy = shY + ps.hand[1];
  if (ps.up2) { hx = sx + 2; hy = hTop - 1; }
  line(sx, shY, hx, hy, arm[2]);
  px(hx, hy, pe.morph === 'bear' ? skin[3] : skin[3]);
  if (slave) { px(hx, hy + 1, C.STEEL[2]); px(bh[0], bh[1] + 1, C.STEEL[2]); }
  // charge portée au-dessus de la tête
  if (ps.up2 && d.load) {
    const LC = { wood: C.WOOD, stone: GREY, iron: C.IRON, gold: C.GOLD, food: ramp('#5a2a10', '#9a4a1a', '#d08a2a', '#f0c050'), wool: C.CREAM };
    const lc = LC[d.load] || C.WOOD;
    rect(sx - 2, hTop - 4, 5, 3, lc[2]); line(sx - 2, hTop - 4, sx + 2, hTop - 4, lc[3]); line(sx - 2, hTop - 2, sx + 2, hTop - 2, lc[1]);
    if (d.load === 'wood') { px(sx - 1, hTop - 3, lc[1]); px(sx + 1, hTop - 3, lc[1]); }
  } else if (g.w) {
    const a = (ps.ang * Math.PI) / 180, dx = Math.cos(a), dy = Math.sin(a);
    const L = g.len, glow = soldier && d.level >= 7;
    const blade = glow ? (d.type === 'orc' || d.type === 'goblin' ? C.BLOODGLOW : C.GLOW) : soldier ? TIER[Math.max(1, tier - 1)] : C.STEEL;
    const end = (k) => [hx + dx * k, hy + dy * k];
    const shaft = (n, c) => line(hx, hy, ...end(n), c);
    switch (g.w) {
      case 'sword': case 'gladius': case 'katana': case 'scimitar': case 'dagger': {
        const hilt = g.w === 'katana' ? 2 : 1;
        line(hx - dx, hy - dy, hx, hy, C.LEATHER[1]);
        line(...end(1), ...end(L), (i, n) => (i === n ? blade[3] : blade[2]));
        if (g.w === 'scimitar') { const [ex, ey] = end(L); px(ex - dy, ey + dx, blade[3]); }
        if (g.w !== 'katana' && g.w !== 'dagger') { const [gx, gy] = end(1); px(gx - dy, gy + dx, C.GOLD[2]); px(gx + dy, gy - dx, C.GOLD[2]); }
        if (hilt === 2) px(hx - dx * 2, hy - dy * 2, C.BLACK[2]);
        break;
      }
      case 'spear': shaft(L - 1, C.WOOD[2]); px(...end(L), blade[3]); px(...end(L - 1), blade[2]); break;
      case 'club': shaft(L - 2, C.WOOD[2]); line(...end(L - 2), ...end(L), C.WOOD[3]); { const [ex, ey] = end(L - 1); px(ex - dy, ey + dx, C.WOOD[1]); if (g.big) px(ex + dy, ey - dx, C.GOLD[2]); } break;
      case 'axe': { shaft(L, C.WOOD[2]); const [ex, ey] = end(L - 1); const n = g.big ? 2 : 1; for (let k = 1; k <= n; k++) { px(ex + dy * k, ey - dx * k, blade[2]); px(ex + dy * k - dx, ey - dx * k - dy, blade[3]); } if (g.big) { px(ex - dy, ey + dx, blade[2]); } break; }
      case 'claw': px(hx + 1, hy, C.BONE[3]); px(hx + 1, hy + 1, C.BONE[3]); break;
      case 'pick': { shaft(L, C.WOOD[2]); const [ex, ey] = end(L); px(ex + dy, ey - dx, C.IRON[2]); px(ex + dy * 2, ey - dx * 2, C.IRON[3]); px(ex - dy, ey + dx, C.IRON[2]); px(ex - dy * 2, ey + dx * 2, C.IRON[3]); break; }
      case 'hoe': { shaft(L, C.WOOD[2]); const [ex, ey] = end(L); px(ex - dy, ey + dx, C.IRON[2]); px(ex - dy * 2 + dx * -0, ey + dx * 2, C.IRON[3]); break; }
      case 'hammer': { shaft(3, C.WOOD[2]); const [ex, ey] = end(3); px(ex, ey, C.IRON[2]); px(ex + dy, ey - dx, C.IRON[2]); px(ex - dy, ey + dx, C.IRON[3]); break; }
      case 'rod': { shaft(L, C.WOOD[3]); const [ex, ey] = end(L); line(ex, ey + 1, ex + 1, AY - 1 + (f ? 0 : -1), [200, 200, 210]); break; }
      case 'staff': case 'cane': shaft(g.w === 'cane' ? 3 : 6, C.WOOD[2]); if (g.w === 'cane') line(hx, hy, hx + 1, AY, C.WOOD[2]); break;
    }
    if (glow) { const [ex, ey] = end(L); px(ex + 1, ey, C.GLOW[1]); }
  }
  // couronne
  if (d.crown) {
    const cy = hTop - (soldier && (d.type === 'knight' && tier >= 2 || d.type === 'roman' || d.type === 'samurai' && tier >= 2) ? 2 : 1) - (d.type === 'roman' && tier >= 2 ? 2 : 0) - (d.type === 'ottoman' ? 2 : 0);
    line(hx0, cy, hx0 + hw - 1, cy, C.GOLD[2]);
    for (let i = 0; i < hw; i += 2) px(hx0 + i, cy - 1, C.GOLD[3]);
    px(hx0 + 1, cy, C.RED[3]);
  }
  void clear;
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
    outlineBuffer(b, 0.3);
  };
  for (let f = 0; f < A.frames; f++) {
    const b = makeBuffer(FW, FH);
    if (anim === 'die' || anim === 'ko') {
      if (f === 0) {
        // genoux à terre / la bête qui flanche
        if (d.kind === 'animal') draw(b, 'hurt', 0);
        else figure(b, d, 'gather', 0), outlineBuffer(b, 0.3);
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
