// Sprites « chibis » (troisième style, réglage « Sprites : chibis ») : pixel art 2D plat en
// basse résolution, minuscules personnages à grosse tête, vue de dessus de trois quarts,
// palette compacte (2 tons par matière + un éclat), gros amas de pixels, ombrage minimal,
// bords nets. Dessinés dans une petite grille (CW × CH) puis agrandis ×CS sans lissage :
// un pixel de dessin = un carré de CS × CS pixels de jeu (les amas restent bien lisibles).
// Mêmes descriptions d'apparence que les sprites plats (flatDescOf) et mêmes tenues par
// niveau (LEVELS de flatArt.js), mêmes animations (FLAT_ANIMS) : seul le dessin change.
// JS pur (aucun canvas ici) : utilisable par tools/chibisheet.mjs sans navigateur.
import { makeBuffer, outlineBuffer, hash, ramp } from '../raster.js';
import { C } from '../models/common.js';
import { FLAT_ANIMS, LEVELS, PEOPLE, DRESSED, civSpec, HAIRS, HAIR_SETS, HORSES, GREY, BAN, SOUL, JADE, LAPIS, CHITIN, GREEN } from './flatArt.js';

export const CW = 18, CH = 19, CAX = 9, CAY = 17, CS = 2; // cadre de dessin, pieds en (CAX, CAY), agrandi ×CS
export { FLAT_ANIMS as CHIBI_ANIMS };

// ---------------------------------------------------------------- outils de dessin
function P(b) {
  const px = (x, y, c) => { if (c) b.set(Math.round(x), Math.round(y), c); };
  const rect = (x, y, w, h, c) => { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) px(x + i, y + j, c); };
  const line = (x0, y0, x1, y1, col) => {
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
    for (let i = 0; i <= n; i++) px(x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n, typeof col === 'function' ? col(i, n) : col);
  };
  const clear = (x, y) => { x = Math.round(x); y = Math.round(y); if (x >= 0 && y >= 0 && x < b.w && y < b.h) b.data[(y * b.w + x) * 4 + 3] = 0; };
  return { px, rect, line, clear };
}
// aplat à deux tons : base, colonne droite dans l'ombre, un éclat en haut à gauche
function flat2(px, rect, x, y, w, h, R, glint = true) {
  rect(x, y, w, h, R[2]);
  if (w > 2) for (let j = 0; j < h; j++) px(x + w - 1, y + j, R[1]);
  if (glint && w > 1) px(x, y, R[3]);
}

// ---------------------------------------------------------------- gabarits chibis
// hw × hh : tête (énorme), tw × th : buste, leg : jambes (rangées sous le buste, pieds compris)
const MORPH = {
  human: { hw: 6, hh: 5, tw: 4, th: 2, leg: 1 },
  child: { hw: 5, hh: 4, tw: 3, th: 1, leg: 1 },
  goblin: { hw: 5, hh: 4, tw: 3, th: 2, leg: 1 },
  orc: { hw: 6, hh: 5, tw: 6, th: 3, leg: 1, low: 1 },
  bear: { hw: 6, hh: 5, tw: 6, th: 3, leg: 1, low: 1 },
  dwarf: { hw: 6, hh: 5, tw: 5, th: 2, leg: 1 },
  elf: { hw: 6, hh: 5, tw: 4, th: 2, leg: 2 },
  lizard: { hw: 6, hh: 4, tw: 4, th: 2, leg: 1 },
  skeleton: { hw: 6, hh: 5, tw: 3, th: 2, leg: 1 },
  insect: { hw: 5, hh: 4, tw: 4, th: 2, leg: 2 },
};

// pose d'une image : pas (pied levé -1 / 1), sautillement, accroupi, mains (décalage depuis
// l'épaule), angle de l'arme (0 = vers l'avant, -90 = levée), charge au-dessus de la tête
function poseOf(anim, f, thrust) {
  const p = { lift: 0, hop: 0, bob: 0, hand: [0, 1], back: [0, 1], ang: -75, up2: false, crouch: 0, tilt: 0 };
  switch (anim) {
    case 'idle': p.bob = f; break;
    case 'walk': case 'carry':
      p.lift = [-1, 0, 1, 0][f]; p.hop = f & 1 ? 0 : 1; p.hand = [[1, 0], [0, 1], [-1, 1], [0, 1]][f]; p.back = [[-1, 1], [0, 1], [1, 0], [0, 1]][f]; p.ang = -65;
      if (anim === 'carry') p.up2 = true;
      break;
    case 'attack':
      if (thrust) { p.hand = [[-1, 0], [2, 0], [1, 1]][f]; p.ang = [0, 0, 10][f]; }
      else { p.hand = [[0, -2], [1, -1], [1, 1]][f]; p.ang = [-140, -30, 35][f]; }
      p.lift = [0, 1, 0][f]; p.tilt = [0, 1, 1][f];
      break;
    case 'cheer': p.hand = [0, -2]; p.back = [0, -2]; p.ang = -90; p.hop = f ? 0 : 1; break;
    case 'hurt': p.hand = [-1, 0]; p.ang = -120; p.crouch = 1; p.tilt = -1; break;
    case 'chop': p.hand = [[0, -2], [1, -1], [1, 1]][f]; p.ang = [-135, -60, 30][f]; break;
    case 'mine': p.hand = [[0, -2], [1, -1], [1, 1]][f]; p.ang = [-120, -40, 50][f]; break;
    case 'hammer': p.hand = [[1, -1], [1, 1]][f]; p.ang = [-90, 10][f]; p.crouch = 1; break;
    case 'hoe': p.hand = [[1, 0], [1, 1]][f]; p.ang = [-50, 50][f]; break;
    case 'gather': p.crouch = 1; p.hand = [[1, 1], [1, 0]][f]; p.back = [0, 1]; p.ang = 70; break;
    case 'fish': p.hand = [1, 0]; p.ang = -40; break;
    case 'play': p.hop = f ? 2 : 0; p.hand = [0, f ? -2 : 1]; p.back = [0, f ? -2 : 1]; break;
  }
  return p;
}

// Dessine un petit être (vue de dessus de trois quarts, tourné vers la droite).
function figure(b, d, anim, f) {
  const { px, rect, line, clear } = P(b);
  const pe = PEOPLE[d.type] || PEOPLE.knight, child = d.age === 'child', elder = d.age === 'elder';
  const human = !!DRESSED[pe.morph], morph = pe.morph, base = MORPH[morph] || MORPH.human;
  const M = !child ? base : morph === 'human' || morph === 'elf' ? MORPH.child : { ...base, hw: base.hw - 1, hh: base.hh - 1, tw: Math.max(3, base.tw - 2), th: Math.max(1, base.th - 1), low: 0 };
  const soldier = d.role === 'soldier', fem = d.fem && human;
  const ban = d.banner;
  const sp = soldier ? LEVELS[d.type][Math.max(0, Math.min(7, d.level - 1))] : civSpec(d, pe);
  const col = (c, def) => (c === BAN ? ban : c || def);
  const skin = sp.skin ? col(sp.skin) : pe.skin;
  const hairSet = pe.hairs ? HAIR_SETS[pe.hairs] : HAIRS;
  const hair = sp.hairCol || (elder ? GREY : hairSet[d.seed % hairSet.length]);
  const bodyCol = col(sp.bodyCol, human ? ban : skin), trim = col(sp.trim, C.LEATHER), legs = col(sp.legs, human && morph !== 'skeleton' ? C.LEATHER : skin);
  const ps = poseOf(anim, f, sp.w === 'spear' || sp.w === 'bow' || sp.w === 'crossbow');
  if (d.load && (anim === 'walk' || anim === 'idle')) ps.up2 = true;

  // repères (du bas vers le haut)
  const yF = CAY - ps.hop;
  const yT1 = yF - M.leg + Math.min(M.leg, ps.crouch), yT0 = yT1 - M.th + 1;
  const yH1 = yT0 - 1 + (M.low || 0) + ps.bob + (elder ? 1 : 0) + (ps.crouch && M.leg < 2 ? 0 : 0), yH0 = yH1 - M.hh + 1;
  const tx0 = CAX - (M.tw >> 1), tx1 = tx0 + M.tw - 1;
  const hx0 = CAX - (M.hw >> 1) + (ps.tilt > 0 ? 1 : ps.tilt < 0 ? -1 : 0) + (morph === 'lizard' ? -1 : 0), hx1 = hx0 + M.hw - 1;
  const capeC = sp.cape ? col(sp.cape) : null;

  // derrière : ailes, queue, abdomen, carquois, cape, étendard
  if (sp.wings) { const wy = yT0 - 1 + (f & 1); rect(tx0 - 3, wy - 1, 3, 2, [190, 225, 240]); px(tx0 - 3, wy - 1, [235, 248, 255]); px(tx0 - 1, wy + 1, [160, 195, 215]); }
  if (morph === 'lizard') { line(tx0 - 1, yT1, tx0 - 3, yF, skin[1]); px(tx0 - 2, yF, skin[2]); }
  if (sp.tail) { line(tx0 - 1, yT1, tx0 - 3, yF, skin[2]); line(tx0 - 3, yF, tx0 - 4, yF - 2, skin[1]); px(tx0 - 4, yF - 3, skin[3]); }
  if (morph === 'insect' && !sp.tail) { rect(tx0 - 2, yT1 - 1, 2, 2, skin[1]); px(tx0 - 2, yT1 - 1, skin[2]); if (sp.sting) px(tx0 - 3, yT1, C.BONE[3]); }
  if (sp.quiver) { line(tx0 - 1, yT0 - 2, tx0 - 1, yT1, C.LEATHER[1]); px(tx0 - 1, yT0 - 3, C.CREAM[3]); }
  if (capeC) {
    const yb = sp.longCape ? yF : yT1 + 1;
    rect(tx0 - 1, yT0, 1, yb - yT0 + 1, capeC[2]);
    if (sp.longCape) rect(tx0 - 2, yT0 + 1, 1, yb - yT0, capeC[1]);
    else px(tx0 - 2, yb, capeC[1]);
  }
  if (sp.flag) { line(tx0, yT1, tx0, yH0 - 3, C.WOOD[1]); rect(tx0 - 2, yH0 - 3, 2, 2, ban[2]); px(tx0 - 2, yH0 - 3, ban[3]); }

  // bras arrière
  const shL = [tx0 - 1, yT0], shR = [tx1 + 1, yT0];
  const sleeve = sp.body === 'bare' || sp.body === 'vest' ? skin : sp.body === 'tabard' || sp.body === 'cuirass' || sp.body === 'plates' ? col(sp.legs && sp.legs !== BAN ? sp.legs : null, bodyCol) : bodyCol;
  let bh = [shL[0] + ps.back[0], shL[1] + ps.back[1]];
  if (ps.up2) bh = [tx0, yH0 - 1];
  line(shL[0], shL[1], bh[0], bh[1], sleeve[1]);
  px(bh[0], bh[1], skin[1]);

  // jambes trapues (deux colonnes) et chaussures ; jambes nues pour les jupes
  const legCol = sp.legs === null ? skin : legs;
  const legX = M.tw >= 5 ? [tx0 + 1, tx1 - 1] : [CAX - 1, CAX];
  legX.forEach((x, i) => {
    const up = (ps.lift === -1 && i === 0) || (ps.lift === 1 && i === 1) ? 1 : 0;
    for (let y = yT1 + 1; y <= yF - up; y++) px(x, y, y === yF - up ? C.SHOE[i ? 1 : 2] : legCol[i ? 1 : 2]);
  });

  // buste : aplats à deux tons
  const th = yT1 - yT0 + 1, tw = M.tw;
  switch (sp.body) {
    case 'tunic': flat2(px, rect, tx0, yT0, tw, th, bodyCol); break;
    case 'robe': flat2(px, rect, tx0, yT0, tw, th, bodyCol); for (let y = yT1 + 1; y < yF; y++) { rect(tx0 - (y === yF - 1 ? 1 : 0), y, tw + (y === yF - 1 ? 2 : 0), 1, bodyCol[2]); px(tx1 + (y === yF - 1 ? 1 : 0), y, bodyCol[1]); } if (sp.trim) line(tx0 + 1, yT0, tx0 + 1, yF - 1, trim[3]); break;
    case 'mail': for (let y = yT0; y <= yT1; y++) for (let x = tx0; x <= tx1; x++) px(x, y, bodyCol[(x + y) & 1 ? 2 : 1]); px(tx0, yT0, bodyCol[3]); break;
    case 'tabard': flat2(px, rect, tx0, yT0, tw, th, bodyCol); rect(tx0 + 1, yT0, Math.max(1, tw - 2), th, ban[2]); px(tx0 + 1, yT0, ban[3]); break;
    case 'plates': for (let y = yT0; y <= yT1; y++) { rect(tx0, y, tw, 1, bodyCol[(y - yT0) & 1 ? 1 : 2]); } px(tx0, yT0, bodyCol[3]); px(tx0 + 1, yT0, bodyCol[3]); break;
    case 'cuirass': flat2(px, rect, tx0, yT0, tw, th, bodyCol); px(tx0 + 1, yT0, bodyCol[3]); break;
    case 'lacq': for (let y = yT0; y <= yT1; y++) rect(tx0, y, tw, 1, bodyCol[(y - yT0) & 1 ? 1 : 2]); line(tx0, yT0, tx1, yT0, trim[2]); break;
    case 'bare':
      if (morph === 'skeleton') { for (let y = yT0; y <= yT1; y++) line(tx0, y, tx1, y, skin[(y - yT0) & 1 ? 1 : 3]); px(CAX - 1, yT1, skin[2]); }
      else flat2(px, rect, tx0, yT0, tw, th, skin);
      if (morph === 'insect') line(tx0, yT1, tx1, yT1, skin[1]);
      if (morph === 'lizard') line(tx0 + 1, yT0, tx0 + 1, yT1, C.CREAM[2]);
      break;
    case 'fur': flat2(px, rect, tx0, yT0, tw, th, bodyCol); line(tx0 - 1, yT0, tx1 + 1, yT0, C.FUR[2]); px(tx0, yT0, C.FUR[3]); break;
    case 'vest': flat2(px, rect, tx0, yT0, tw, th, skin); line(tx0, yT0, tx0, yT1, bodyCol[2]); line(tx1, yT0, tx1, yT1, bodyCol[1]); break;
  }
  // ceinture, pagne, jupe, tablier, bande, baudrier, collier
  if (sp.body !== 'robe' && th >= 2) line(tx0, yT1, tx1, yT1, (sp.trim ? trim : C.LEATHER)[sp.trim ? 2 : 1]);
  if (sp.body === 'bare' || (!human && sp.body !== 'robe')) line(tx0, yT1, tx1, yT1, ban[2]);
  if (sp.skirt) { const sk = col(sp.skirt); for (let x = tx0; x <= tx1; x++) px(x, yT1 + 1 > yF - 1 ? yT1 : yT1 + 1, sk[x & 1 ? 1 : 2]); }
  if (sp.apron) line(tx1 - 1, yT0 + 1, tx1 - 1, yT1, sp.apron[2]);
  if (sp.stripe) px(tx1 - 1, yT0, ban[2]);
  if (sp.strap) line(tx0, yT0, tx1, yT1, sp.strap[1]);
  if (sp.collar) { const cc = col(sp.collar); line(tx0, yT0, tx1, yT0, cc[2]); px(tx0 + 1, yT0, C.GOLD[3]); }
  if (sp.necklace) for (let x = tx0; x <= tx1; x += 2) px(x, yT0, C.BONE[3]);
  if (sp.tattoo) { const tc = col(sp.tattoo); px(tx0 + 1, yT0, tc[2]); px(tx1, yT1, tc[1]); }
  if (sp.medals) px(tx0 + 1, yT0, C.SILVER[3]);
  if (sp.pad) { const pc = col(sp.pad); px(tx0 - 1, yT0, pc[3]); px(tx1 + 1, yT0, pc[2]); }
  if (sp.sode) { px(tx0 - 1, yT0, bodyCol[2]); px(tx1 + 1, yT0, bodyCol[1]); }
  if (sp.body === 'tunic' && soldier && human) px(tx0 + 1, yT0, ban[3]);

  // ---- tête (énorme) : coins arrondis, ombre à droite
  rect(hx0, yH0, M.hw, M.hh, skin[2]);
  for (let y = yH0 + 1; y <= yH1; y++) px(hx1, y, skin[1]);
  clear(hx0, yH0); clear(hx1, yH0); clear(hx0, yH1); clear(hx1, yH1);
  // vue de dessus : le visage occupe le bas de la tête, yeux regardant vers la droite
  const eyeY = yH1 - 1, eL = hx0 + 2, eR = hx0 + 4 > hx1 ? hx1 : hx0 + 4;
  const eyeC = sp.glowEyes ? sp.glowEyes[2] : pe.eye ? pe.eye[1] : C.EYE[0];
  const eyes = (c = eyeC) => { px(eL, eyeY, c); if (M.hw >= 5) px(eR, eyeY, c); };
  switch (morph) {
    case 'bear':
      px(hx0 + 1, yH0 - 1, skin[1]); px(hx1 - 1, yH0 - 1, skin[1]); px(hx0 + 1, yH0, skin[3]);   // oreilles rondes
      rect(hx0 + 3, yH1 - 1, 3, 2, C.MUZZLE[2]); px(hx1, yH1 - 1, C.BLACK[1]); px(hx0 + 2, eyeY - 1, eyeC); clear(hx1, yH1);
      break;
    case 'goblin':
      eyes(sp.glowEyes ? eyeC : [250, 220, 60]);
      px(hx0 - 1, yH0 + 1, skin[2]); px(hx0 - 2, yH0, skin[3]); px(hx1 + 1, yH0 + 1, skin[2]); px(hx1 + 2, yH0, skin[3]); // grandes oreilles
      px(hx1 + 1, eyeY + 1, skin[2]);
      break;
    case 'orc': eyes(sp.glowEyes ? eyeC : [230, 60, 30]); px(eL, yH1, C.BONE[3]); px(eR, yH1, C.BONE[3]); line(hx0 + 1, yH0 + 1, hx1 - 1, yH0 + 1, skin[1]); break;
    case 'elf': eyes(); px(hx0 - 1, yH0 + 2, skin[2]); px(hx0 - 2, yH0 + 1, skin[3]); break;
    case 'lizard': rect(hx1 + 1, yH1 - 1, 2, 2, skin[2]); px(hx1 + 2, yH1, skin[1]); px(eR, yH0 + 1, sp.glowEyes ? eyeC : [240, 210, 40]); px(hx0 + 1, yH0, skin[3]); px(hx0, yH0 + 1, skin[1]); break;
    case 'skeleton': px(eL, eyeY, sp.glowEyes ? eyeC : C.BLACK[0]); px(eR, eyeY, sp.glowEyes ? eyeC : C.BLACK[0]); px(eL + 1, yH1, C.BLACK[1]); px(eR - 1 + 1, yH1, skin[1]); break;
    case 'insect':
      px(eL, eyeY, sp.glowEyes ? eyeC : [170, 30, 40]); px(eR, eyeY, sp.glowEyes ? eyeC : [170, 30, 40]); px(eL, eyeY - 1, [110, 20, 30]); px(eR, eyeY - 1, [110, 20, 30]);
      if (sp.helm !== 'meruem') { px(hx0 + 1, yH0 - 1, skin[1]); px(hx0, yH0 - 2, skin[2]); px(hx1 - 1, yH0 - 1, skin[1]); px(hx1, yH0 - 2, skin[2]); }
      break;
    default:
      eyes();
      if (!child && !fem && morph === 'human' && (elder || d.seed % 3 === 0)) line(eL, yH1, eR, yH1, elder ? GREY[3] : hair[1]); // barbe
      if (morph === 'dwarf' && !child && !fem) { const bc = sp.beardCol || (elder ? GREY : hair); rect(hx0 + 1, yH1, M.hw - 2, 1, bc[2]); rect(tx0 + 1, yT0, Math.max(2, M.tw - 2), 2, bc[2]); px(tx0 + 1, yT0, bc[3]); px(tx1 - 1, yT0 + 1, bc[1]); }
  }
  if (sp.sixEyes) { px(eL, eyeY - 1, eyeC); px(eR, eyeY - 1, eyeC); }
  if (sp.fakeBeard) px(eL + 1, yH1 + 1, LAPIS[2]);
  if (sp.paint) { const pc = col(sp.paint); px(eL, eyeY + 1, pc[2]); }
  if (fem && human && sp.helm === 'none') px(eR, eyeY + 1, [230, 120, 120]); // joues roses

  // cheveux : le dessus de la tête (vue de dessus), une mèche sur le côté arrière
  const hairs = () => {
    if (!human || morph === 'skeleton') return;
    rect(hx0 + 1, yH0 - 1, M.hw - 2, 1, hair[2]);
    rect(hx0, yH0, M.hw, 2, hair[2]); clear(hx0, yH0 - 1);
    px(hx1, yH0, hair[1]); px(hx1, yH0 + 1, hair[1]);
    px(hx0, yH0 + 2, hair[1]); px(hx0 + 1, yH0 - 1, hair[3]); px(hx0 + 2, yH0, hair[3]);
    if (fem) { rect(hx0 - 1, yH0 + 1, 2, M.hh, hair[1]); px(hx0, yH0 + 1, hair[2]); }
  };
  const helmC = col(sp.helmCol, C.IRON);
  // casque en dôme : dessus, côtés jusqu'aux joues
  const dome = (rows = 2) => {
    rect(hx0 + 1, yH0 - 1, M.hw - 2, 1, helmC[2]);
    rect(hx0, yH0, M.hw, rows, helmC[2]);
    for (let y = yH0; y < yH0 + rows; y++) px(hx1, y, helmC[1]);
    px(hx0, yH0 + rows, helmC[1]);
    px(hx0 + 1, yH0 - 1, helmC[3]); px(hx0 + 1, yH0, helmC[3]);
  };
  const hw = M.hw;
  switch (sp.helm) {
    case 'none': hairs(); break;
    case 'topknot': hairs(); px(hx0 + 2, yH0 - 2, hair[1]); px(hx0 + 3, yH0 - 2, hair[2]); break;
    case 'cap': hairs(); rect(hx0 + 1, yH0 - 1, hw - 2, 1, helmC[2]); line(hx0, yH0, hx1, yH0, helmC[2]); px(hx1 + 1, yH0 + 1, helmC[1]); px(hx0 + 1, yH0 - 1, helmC[3]); break;
    case 'helm': dome(2); break;
    case 'great': dome(hw > 5 ? 3 : 2); rect(hx0, yH0 + 2, hw, M.hh - 2, helmC[2]); line(hx0 + 2, eyeY, hx1, eyeY, C.BLACK[1]); px(hx1, yH1, helmC[1]); clear(hx0, yH1); clear(hx1, yH1); for (let y = yH0; y <= yH1; y++) px(hx1, y, helmC[1]); line(hx0 + 2, eyeY, hx1, eyeY, C.BLACK[1]); break;
    case 'galea': dome(2); px(hx1, eyeY, helmC[1]); px(hx0, yH0 + 3, helmC[1]); break;
    case 'jingasa': hairs(); line(hx0 - 1, yH0, hx1 + 1, yH0, helmC[2]); rect(hx0 + 1, yH0 - 1, hw - 2, 1, helmC[2]); px(hx0 + 2, yH0 - 2, helmC[3]); px(hx0 + 3, yH0 - 2, helmC[2]); px(hx0 + 1, yH0 - 1, helmC[3]); px(hx1 + 1, yH0, helmC[1]); break;
    case 'kabuto': dome(2); px(hx0 - 1, yH0 + 1, helmC[1]); px(hx0 - 1, yH0 + 2, helmC[1]); px(hx1 + 1, yH0 + 1, helmC[1]); break;
    case 'band': hairs(); line(hx0, yH0 + 1, hx1, yH0 + 1, ban[2]); px(hx0 - 1, yH0 + 2, ban[1]); px(hx0 + 1, yH0 + 1, ban[3]); px(hx0 + 3, yH0 - 2, hair[1]); break;
    case 'fez': hairs(); rect(hx0 + 2, yH0 - 2, 2, 2, helmC[2]); px(hx0 + 2, yH0 - 2, helmC[3]); px(hx0 + 1, yH0 - 1, C.BLACK[2]); break;
    case 'scarf': rect(hx0 + 1, yH0 - 1, hw - 2, 1, helmC[2]); rect(hx0 - 1, yH0, hw, 2, helmC[2]); rect(hx0 - 1, yH0 + 2, 2, M.hh - 1, helmC[1]); px(hx0 + 1, yH0 - 1, helmC[3]); break;
    case 'turban': rect(hx0, yH0 - 1, hw, 3, helmC[2]); line(hx0, yH0, hx1, yH0, helmC[1]); px(hx0 + 1, yH0 - 1, helmC[3]); px(hx1, yH0 - 1, helmC[1]); break;
    case 'bigturban': rect(hx0 - 1, yH0 - 2, hw + 2, 4, helmC[2]); line(hx0 - 1, yH0, hx1 + 1, yH0, helmC[1]); clear(hx0 - 1, yH0 - 2); clear(hx1 + 1, yH0 - 2); px(hx0, yH0 - 2, helmC[3]); px(hx0 + 2, yH0 - 1, sp.jewel ? C.RED[3] : C.GOLD[3]); break;
    case 'bork': rect(hx0, yH0, hw, 2, helmC[2]); rect(hx0 + 1, yH0 - 3, 3, 3, helmC[3]); px(hx0 + 3, yH0 - 3, helmC[2]); line(hx0 - 1, yH0 - 2, hx0 - 1, yH0 + 2, helmC[1]); px(hx0 + 2, yH0 - 1, C.GOLD[2]); break;
    case 'spike': dome(2); px(hx0 + 2, yH0 - 2, helmC[3]); px(hx0 + 2, yH0 - 3, helmC[3]); break;
    case 'pot': dome(1); line(hx0 - 1, yH0 + 1, hx1 + 1, yH0 + 1, helmC[1]); break;
    case 'horned': dome(2); px(hx0 - 1, yH0, C.BONE[2]); px(hx0 - 1, yH0 - 1, C.BONE[3]); px(hx0 - 2, yH0 - 2, C.BONE[3]); px(hx1 + 1, yH0, C.BONE[2]); px(hx1 + 1, yH0 - 1, C.BONE[3]); px(hx1 + 2, yH0 - 2, C.BONE[3]); break;
    case 'skull': rect(hx0, yH0 - 1, hw, 3, helmC[3]); clear(hx0, yH0 - 1); clear(hx1, yH0 - 1); px(hx1, yH0, helmC[2]); px(eL, yH0 + 1, sp.glowEyes ? sp.glowEyes[2] : C.BLACK[1]); px(eR, yH0 + 1, sp.glowEyes ? sp.glowEyes[2] : C.BLACK[1]); break;
    case 'hood': rect(hx0, yH0 - 1, hw, 3, helmC[2]); clear(hx0, yH0 - 1); rect(hx0 - 1, yH0, 2, M.hh + 1, helmC[1]); px(hx0 + 1, yH0 - 1, helmC[3]); px(hx1, yH0 - 1, helmC[1]); px(hx1, yH0 + 1, helmC[1]); break;
    case 'nasal': dome(2); px(eL + 1, eyeY, helmC[2]); px(eL + 1, eyeY - 1, helmC[2]); break;
    case 'pelt': rect(hx0 - 1, yH0 - 1, hw + 1, 3, helmC[2]); px(hx0, yH0 - 2, helmC[3]); px(hx1 - 1, yH0 - 2, helmC[2]); px(hx1, yH0, helmC[1]); px(hx1 + 1, yH0 + 1, helmC[3]); rect(hx0 - 1, yH0 + 2, 1, M.hh, helmC[1]); break;
    case 'circlet': hairs(); line(hx0, yH0 + 1, hx1, yH0 + 1, helmC[2]); px(hx0 + 2, yH0 + 1, C.BLUE ? C.BLUE[3] : helmC[3]); if (fem || morph === 'elf') rect(hx0 - 1, yH0 + 1, 1, M.hh, hair[2]); break;
    case 'leafcrown': hairs(); rect(hx0 - 1, yH0 + 1, 1, M.hh, hair[2]); px(hx0, yH0 - 1, GREEN[3]); px(hx0 + 2, yH0 - 2, GREEN[2]); px(hx1 - 1, yH0 - 2, GREEN[3]); px(hx1, yH0 - 1, GREEN[2]); break;
    case 'elfhelm': dome(2); px(hx0, yH0 - 2, helmC[3]); px(hx0 - 1, yH0 - 3, helmC[3]); px(hx0 - 1, yH0 - 1, helmC[2]); rect(hx0 - 1, yH0 + 2, 1, M.hh - 1, hair[2]); break;
    case 'nemes': {
      const sc = col(sp.stripeCol, helmC);
      for (let x = hx0 - 1; x <= hx1; x++) { px(x, yH0 - 1, (x & 1 ? sc : helmC)[3]); px(x, yH0, (x & 1 ? sc : helmC)[2]); px(x, yH0 + 1, (x & 1 ? sc : helmC)[2]); }
      clear(hx0 - 1, yH0 - 1);
      for (let y = yH0 + 2; y <= yH1 + 2; y++) { px(hx0 - 1, y, (y & 1 ? sc : helmC)[1]); px(hx0, y, (y & 1 ? helmC : sc)[2]); }
      if (sp.uraeus) px(hx0 + 3, yH0 - 2, C.GOLD[3]);
      break;
    }
    case 'jackal': rect(hx0, yH0 - 1, hw, M.hh + 1, C.BLACK[2]); clear(hx0, yH0 - 1); rect(hx1 + 1, yH1 - 1, 2, 1, C.BLACK[2]); px(hx0 + 1, yH0 - 2, C.BLACK[3]); px(hx0 + 1, yH0 - 3, C.BLACK[3]); px(hx0 + 3, yH0 - 2, C.BLACK[3]); px(eR, eyeY - 1, C.GOLD[3]); line(hx0 - 1, yH0 + 1, hx0 - 1, yH1 + 1, C.GOLD[2]); break;
    case 'furhat': rect(hx0, yH0 - 2, hw, 2, helmC[2]); clear(hx0, yH0 - 2); clear(hx1, yH0 - 2); px(hx0 + 1, yH0 - 2, helmC[3]); line(hx0 - 1, yH0, hx1 + 1, yH0, C.FUR[2]); line(hx0 - 1, yH0 + 1, hx1, yH0 + 1, C.FUR[1]); px(hx0, yH0, C.FUR[3]); break;
    case 'mongol': dome(2); px(hx0 + 2, yH0 - 2, helmC[3]); px(hx0 + 2, yH0 - 3, helmC[2]); line(hx0 - 1, yH0 + 2, hx1, yH0 + 2, C.FUR[2]); rect(hx0 - 1, yH0 + 3, 1, 2, C.LEATHER[1]); break;
    case 'longhair': hairs(); rect(hx0 - 1, yH0 + 1, 2, M.hh + 2, hair[1]); px(hx0 - 2, yH0 + 3, hair[2]); break;
    case 'fedora': hairs(); line(hx0 - 1, yH0, hx1 + 1, yH0, helmC[2]); rect(hx0 + 1, yH0 - 2, hw - 2, 2, helmC[2]); line(hx0 + 1, yH0 - 1, hx1 - 1, yH0 - 1, C.BLACK[1]); px(hx0 + 1, yH0 - 2, helmC[3]); break;
    case 'meruem': rect(hx0 - 1, yH0 - 1, hw, 2, skin[3]); px(hx0 - 2, yH0 - 2, skin[2]); px(hx0 - 3, yH0 - 3, skin[2]); px(hx1 - 1, yH0 - 1, skin[2]); px(hx0, yH0 + 1, skin[1]); break;
    case 'laurel': hairs(); px(hx0, yH0 + 1, C.GOLD[3]); px(hx0 + 1, yH0, C.GOLD[2]); px(hx1 - 1, yH0, C.GOLD[3]); px(hx1, yH0 + 1, C.GOLD[2]); break;
    default: hairs();
  }
  if (sp.mask) { const mc = col(sp.mask); line(eL - 1, yH1, hx1 - 1, yH1, mc[2]); if (sp.oni) { px(eR, eyeY, C.EMBER[2]); px(eL, yH1, C.BONE[3]); } }

  // cimier au-dessus de ce qui coiffe la tête
  const topY = () => { for (let y = 0; y < CH; y++) for (let x = hx0; x <= hx1; x++) if (b.get(x, y)) return y; return yH0; };
  if (sp.crest) {
    const cc = col(sp.crestCol), t = topY(), cx = hx0 + 2;
    switch (sp.crest) {
      case 'plume': px(cx, t - 1, cc[2]); px(cx - 1, t - 2, cc[3]); px(cx - 2, t - 2, cc[2]); px(cx - 3, t - 1, cc[1]); break;
      case 'trans': line(hx0, t - 1, hx1, t - 1, cc[2]); px(hx0 + 1, t - 1, cc[3]); line(hx0 + 1, t - 2, hx1 - 1, t - 2, cc[2]); break;
      case 'horns': px(hx0 + 1, t - 1, cc[2]); px(hx1 - 1, t - 1, cc[2]); px(hx0, t - 2, cc[3]); px(hx1, t - 2, cc[3]); px(cx + 1, t - 1, cc[3]); break;
      case 'oni': px(hx0 + 1, t - 1, C.BONE[3]); px(hx1 - 1, t - 1, C.BONE[3]); px(hx0, t - 2, C.BONE[2]); px(hx1, t - 2, C.BONE[2]); px(cx + 1, t - 1, cc[3]); break;
      case 'feather': px(cx, t - 1, cc[2]); px(cx, t - 2, cc[3]); px(cx - 1, t - 3, cc[3]); break;
      case 'wings': px(hx0 - 1, t + 1, cc[2]); px(hx0 - 2, t, cc[3]); px(hx1 + 1, t + 1, cc[2]); px(hx1 + 2, t, cc[3]); break;
      case 'headdress': for (let i = -3; i <= 3; i++) px(cx + 1 + i, t - 1 - (3 - Math.abs(i)) * 0.7, (i & 1 ? cc : JADE)[3]); line(hx0 - 1, t, hx1 + 1, t, C.GOLD[2]); break;
      case 'spikes': for (let x = hx0; x <= hx1; x += 2) { px(x, t - 1, cc[2]); px(x, t - 2, cc[3]); } break;
    }
  }

  // bouclier sur le flanc arrière (gros amas, couleur du royaume)
  if (sp.shield && anim !== 'cheer') {
    const sx = tx0 - 2, sy = yT0;
    switch (sp.shield) {
      case 'scutum': rect(sx, sy - 1, 2, 4, ban[2]); line(sx, sy - 1, sx, sy + 2, ban[3]); px(sx + 1, sy, C.GOLD[3]); break;
      case 'round': rect(sx, sy, 2, 2, C.WOOD[2]); px(sx, sy, C.WOOD[3]); px(sx + 1, sy + 1, C.WOOD[1]); px(sx - 1, sy, C.IRON[2]); break;
      case 'kite': rect(sx, sy - 1, 2, 3, ban[2]); px(sx, sy - 1, C.STEEL[3]); px(sx + 1, sy + 2, ban[1]); break;
      case 'viking': rect(sx - 1, sy - 1, 3, 3, ban[2]); px(sx, sy, C.IRON[3]); px(sx - 1, sy - 1, ban[3]); px(sx + 1, sy + 1, ban[1]); break;
      case 'egypt': rect(sx, sy - 1, 2, 3, C.CREAM[2]); px(sx, sy - 1, C.CREAM[3]); px(sx + 1, sy + 1, C.LEATHER[1]); break;
      case 'buckler': rect(sx + 1, sy, 1, 2, C.WOOD[2]); px(sx, sy, C.WOOD[3]); break;
    }
  }

  // bras avant, main, arme ou outil
  let hx = shR[0] + ps.hand[0], hy = shR[1] + ps.hand[1];
  if (ps.up2) { hx = tx1; hy = yH0 - 1; }
  line(shR[0], shR[1], hx, hy, (sp.body === 'bare' || sp.body === 'vest' ? skin : sleeve)[2]);
  px(hx, hy, skin[3]);
  if (sp.arms4) { px(tx1 + 1, yT1, skin[1]); px(tx1 + 2, yT1 + (f & 1 ? 0 : -1), C.BONE[3]); }
  if (sp.chains) { px(hx, hy + 1, C.STEEL[3]); px(bh[0], bh[1] + 1, C.STEEL[3]); }
  if (ps.up2 && d.load) {
    const LC = { wood: C.WOOD, stone: GREY, iron: C.IRON, gold: C.GOLD, food: ramp('#5a2a10', '#9a4a1a', '#d08a2a', '#f0c050'), wool: C.CREAM };
    const lc = LC[d.load] || C.WOOD;
    rect(tx0 - 1, yH0 - 3, M.tw + 2, 2, lc[2]); px(tx0 - 1, yH0 - 3, lc[3]); line(tx1 + 1, yH0 - 3, tx1 + 1, yH0 - 2, lc[1]);
  } else if (sp.w) weaponAt(px, line, sp, hx, hy, ps.ang, f, yF);

  // couronne (souverain), posée sur ce qui coiffe la tête
  if (d.crown) {
    const t = topY() - 1;
    line(hx0 + 1, t, hx1 - 1, t, C.GOLD[2]); px(hx0 + 2, t, C.RED[3]);
    px(hx0 + 1, t - 1, C.GOLD[3]); px(hx0 + 3, t - 1, C.GOLD[3]); px(hx1 - 1, t - 1, C.GOLD[3]);
  }
}

const NOGLOW = { claw: 1, bomb: 1, staff: 1, bow: 1, crossbow: 1, fan: 1, whip: 1, cane: 1 };
// arme / outil en (hx, hy), angle en degrés ; longueurs ramenées à la petite grille
function weaponAt(px, line, g, hx, hy, angDeg, f, yF) {
  const a = (angDeg * Math.PI) / 180, dx = Math.cos(a), dy = Math.sin(a), L = Math.max(2, Math.round((g.len || 3) * 0.6));
  const glow = g.glow ? (g.glow === 3 ? SOUL : g.glow === 2 ? C.BLOODGLOW : C.GLOW) : null;
  const blade = glow || g.wCol || C.STEEL;
  const end = (k) => [hx + dx * k, hy + dy * k];
  const shaft = (n, c) => line(hx, hy, ...end(n), c);
  const side = (k, s) => { const [ex, ey] = end(k); return [ex - dy * s, ey + dx * s]; };
  switch (g.w) {
    case 'sword': case 'gladius': case 'katana': case 'scimitar': case 'dagger': case 'greatsword':
      line(...end(1), ...end(L), (i, n) => (i === n ? blade[3] : blade[2]));
      if (g.w !== 'katana' && g.w !== 'dagger') px(...side(1, 1), C.GOLD[2]);
      if (g.w === 'greatsword') line(...side(2, 1), ...side(L, 1), blade[1]);
      if (g.w === 'scimitar') px(...side(L, 1), blade[3]);
      break;
    case 'spear': shaft(L, C.WOOD[2]); px(...end(L + 1), blade[3]); break;
    case 'club': shaft(L - 1, C.WOOD[2]); px(...end(L), C.WOOD[3]); px(...side(L, 1), C.WOOD[1]); if (g.spiked) px(...side(L, -1), C.BONE[3]); break;
    case 'axe': shaft(L, C.WOOD[2]); px(...side(L, -1), blade[3]); px(...side(L - 1, -1), blade[2]); if (g.big) { px(...side(L, 1), blade[3]); px(...side(L - 1, 1), blade[2]); } break;
    case 'cleaver': shaft(1, C.WOOD[2]); line(...end(2), ...end(L + 1), blade[2]); line(...side(2, -1), ...side(L + 1, -1), blade[3]); break;
    case 'hammer': { const k = g.big ? L : 2; shaft(k, C.WOOD[2]); px(...side(k, 1), blade[2]); px(...side(k, -1), blade[3]); px(...end(k + 1), blade[2]); break; }
    case 'staff': shaft(L + 1, C.WOOD[2]); if (g.staffTop) { px(...end(L + 2), g.staffTop[3]); px(...side(L + 2, 1), g.staffTop[2]); } break;
    case 'scepter': shaft(L, C.GOLD[2]); px(...end(L + 1), (glow || C.GOLD)[3]); px(...side(L, 1), C.GOLD[3]); break;
    case 'bomb': px(hx + 1, hy - 1, C.BLACK[2]); px(hx + 2, hy - 1, C.BLACK[1]); px(hx + 1, hy - 2, C.BLACK[3]); px(hx + 2, hy - 3, f & 1 ? C.EMBER[2] : C.GOLD[3]); break;
    case 'claw': px(hx + 1, hy, C.BONE[3]); px(hx + 1, hy - 1, C.BONE[2]); break;
    case 'pick': shaft(L, C.WOOD[2]); px(...side(L, 1), C.IRON[3]); px(...side(L, -1), C.IRON[2]); break;
    case 'hoe': shaft(L, C.WOOD[2]); px(...side(L, 1), C.IRON[3]); break;
    case 'rod': { shaft(L + 1, C.WOOD[3]); const [ex, ey] = end(L + 1); line(ex + 1, ey + 1, ex + 1, ey + 2 + (f & 1), [210, 210, 220]); break; }
    case 'bow': { const bc = glow || C.WOOD; px(hx + 1, hy - 2, bc[2]); px(hx + 2, hy - 1, bc[2]); px(hx + 2, hy, bc[2]); px(hx + 1, hy + 1, bc[1]); if (angDeg >= 0 && f < 2) { px(hx + 3, hy - 1, C.STEEL[3]); } break; }
    case 'crossbow': line(hx - 1, hy, hx + 2, hy, C.WOOD[2]); px(hx + 2, hy - 1, C.IRON[3]); px(hx + 2, hy + 1, C.IRON[3]); break;
    case 'khopesh': line(...end(1), ...end(L), blade[2]); px(...side(L, -1), blade[3]); px(...side(L + 1, -1), blade[3]); break;
    case 'macuahuitl': shaft(L, C.WOOD[2]); for (let k = 2; k <= L; k++) px(...side(k, 1), glow ? blade[3] : C.BLACK[3]); break;
    case 'fan': px(hx + 1, hy - 1, C.GOLD[3]); px(hx + 2, hy - 1, C.GOLD[2]); px(hx + 1, hy - 2, C.RED[2]); break;
    case 'whip': { const wc = glow || C.LACQ; for (let k = 1; k <= L + 1; k++) { const w = Math.round(Math.sin(k * 1.2 + f * 1.7)); const [ex, ey] = end(k); px(ex - dy * w, ey + dx * w, wc[k === L + 1 ? 3 : 2]); } break; }
    case 'cane': line(hx, hy, hx + 1, yF, C.WOOD[2]); break;
  }
  if (glow && !NOGLOW[g.w]) px(...end(L + 1), glow[3]);
}

// ---------------------------------------------------------------- bêtes chibis
// profil, corps rond, grosse tête : len × h corps, leg pattes, neck, hw × hh tête, museau
const BEAST = {
  deer: { len: 5, h: 2, leg: 2, neck: 2, hw: 3, hh: 2, snout: 1, tail: 'up', ears: 1 },
  boar: { len: 5, h: 3, leg: 1, neck: 0, hw: 3, hh: 2, snout: 1, tail: 'thin', ears: 1 },
  wolf: { len: 5, h: 2, leg: 2, neck: 1, hw: 3, hh: 2, snout: 1, tail: 'down', ears: 2 },
  dog: { len: 4, h: 2, leg: 1, neck: 1, hw: 3, hh: 2, snout: 1, tail: 'curl', ears: 1 },
  sheep: { len: 5, h: 3, leg: 1, neck: 0, hw: 2, hh: 2, snout: 0, tail: 'none', ears: 0, face: C.BLACK },
  cow: { len: 6, h: 3, leg: 1, neck: 0, hw: 3, hh: 3, snout: 1, tail: 'down', ears: 1 },
  horse: { len: 6, h: 2, leg: 2, neck: 2, hw: 3, hh: 2, snout: 1, tail: 'long', ears: 1 },
};
function beastPose(anim, f) {
  const p = { legs: [0, 0], head: [0, 0], bob: 0, sleep: false, lunge: 0, tail: 0 };
  switch (anim) {
    case 'idle': p.tail = f; break;
    case 'walk': p.legs = [[1, -1], [0, 0], [-1, 1], [0, 0]][f]; break;
    case 'run': p.legs = [[1, -1], [1, 1], [-1, 1], [-1, -1]][f]; p.bob = f & 1; break;
    case 'eat': p.head = [1, 2 + f]; break;
    case 'sleep': p.sleep = true; break;
    case 'attack': p.lunge = [0, 2, 1][f]; p.head = [[0, -1], [1, 0], [0, 0]][f]; break;
    case 'hurt': p.head = [-1, -1]; break;
  }
  return p;
}
function quad(b, d, anim, f) {
  const { px, rect, line, clear } = P(b);
  const G = { ...BEAST[d.species] }, c = d.coat, young = d.young;
  if (young) { G.len -= 1; G.h = Math.max(2, G.h - 1); G.leg = 1; }
  const ps = beastPose(anim, f);
  const legH = ps.sleep ? 0 : G.leg, by1 = CAY - legH - ps.bob, by0 = by1 - G.h + 1;
  const x0 = CAX - (G.len >> 1) - 1 + ps.lunge, x1 = x0 + G.len - 1;
  if (!ps.sleep) { // pattes trapues : paire du fond plus sombre
    const leg = (x, off, colr) => line(x, by1 + 1, x + off, CAY, colr);
    leg(x0, -ps.legs[0], c[1]); leg(x1 - 1, -ps.legs[1], c[1]);
    leg(x0 + 1, ps.legs[0], c[2]); leg(x1, ps.legs[1], c[2]);
  }
  rect(x0, by0, G.len, G.h, c[2]);
  line(x0, by1, x1, by1, c[1]);
  px(x0 + 1, by0, c[3]);
  clear(x0, by0); clear(x1, by0);
  if (d.species === 'sheep') { for (let x = x0; x <= x1; x += 2) px(x, by0 - 1, c[3]); px(x0 + 2, by0, c[3]); }
  if (d.species === 'cow' && d.coatIdx !== 1) { px(x0 + 1, by0 + 1, C.BLACK[1]); px(x0 + 3, by0, C.BLACK[1]); px(x0 + 4, by0 + 1, C.BLACK[1]); }
  if (d.species === 'boar') line(x0, by0 - 1, x0 + 2, by0 - 1, c[0]);
  if (d.species === 'horse' && d.tame) { rect(x0 + 2, by0, 2, 1, C.LEATHER[2]); px(x0 + 2, by0 + 1, C.RED[2]); }
  if (d.species === 'deer' && young) px(x0 + 2, by0, c[3]);
  const tx = x0 - 1, ty = by0;
  switch (G.tail) {
    case 'up': px(tx, ty, C.CREAM[3]); break;
    case 'thin': px(tx, ty + ps.tail, c[1]); break;
    case 'down': line(tx, ty, tx, ty + 1 + ps.tail, c[1]); break;
    case 'curl': px(tx, ty - 1 + ps.tail, c[2]); break;
    case 'long': line(tx, ty, tx - 1, ty + 2, C.BLACK[2]); px(tx - 1, ty + 1 - ps.tail, C.BLACK[2]); break;
  }
  // tête (grosse, plus haut que le corps), cou
  const hx = x1 + (G.neck ? 0 : 1) + ps.head[0], hy = by0 - G.neck + ps.head[1] - (G.neck ? 1 : 0);
  if (G.neck) line(x1, by0, hx, hy + G.hh - 1, c[2]);
  if (d.species === 'horse') line(x1 - 1, by0 - 1, hx, hy - 1, C.BLACK[2]);
  const face = G.face || c;
  rect(hx, hy, G.hw, G.hh, face[2]);
  px(hx, hy, face[3]);
  if (G.snout) rect(hx + G.hw, hy + G.hh - 1, G.snout, 1, d.species === 'boar' ? c[3] : face[1]);
  px(hx + G.hw - 1, hy, ps.sleep ? face[1] : C.EYE[0]);
  if (G.ears) { px(hx, hy - 1, face[1]); if (G.ears > 1) px(hx + 1, hy - 1, face[2]); }
  if (d.species === 'sheep') px(hx - 1, hy, c[3]);
  if (d.species === 'boar' && !young) px(hx + G.hw, hy + G.hh - 2, C.BONE[3]);
  if (d.species === 'cow') px(hx + 1, hy - 1, C.BONE[3]);
  if (d.species === 'deer' && d.male && !young) { line(hx + 1, hy - 1, hx, hy - 3, C.BONE[2]); px(hx + 1, hy - 3, C.BONE[3]); px(hx - 1, hy - 2, C.BONE[2]); }
  if (d.species === 'wolf' && anim === 'attack' && f === 1) px(hx + G.hw + 1, hy + 1, C.BONE[3]);
}
function hen(b, d, anim, f) {
  const { px, rect, line } = P(b);
  const c = d.coat, ps = beastPose(anim, f), young = d.young;
  const col = young ? [[200, 170, 60], [230, 200, 80], [245, 225, 110], [255, 245, 170]] : c;
  const s = young ? 2 : 3, y1 = CAY - (ps.sleep ? 0 : 1), y0 = y1 - (young ? 1 : 2), x0 = CAX - 2;
  if (!ps.sleep) { px(CAX - 1 + ps.legs[0], CAY, C.STRAW[2]); px(CAX + ps.legs[1], CAY, C.STRAW[2]); }
  rect(x0, y0, s, y1 - y0 + 1, col[2]); px(x0, y0, col[3]); line(x0, y1, x0 + s - 1, y1, col[1]);
  if (!young) px(x0 - 1, y0 - 1, d.male ? [40, 110, 70] : col[1]);
  const hx = x0 + s - 1 + ps.head[0], hy = y0 - 2 + ps.head[1] + (anim === 'eat' ? 2 : 0);
  rect(hx, hy, 2, 2, col[2]); px(hx, hy, col[3]);
  px(hx + 2, hy + 1, C.STRAW[3]); px(hx + 1, hy, C.EYE[0]);
  if (!young) { px(hx, hy - 1, C.RED[3]); if (d.male) px(hx + 1, hy - 1, C.RED[3]); }
}

// ---------------------------------------------------------------- cavalier
const HORSE_ANIM = { idle: 'idle', walk: 'run', cheer: 'idle', attack: 'attack', hurt: 'hurt' };
function rider(b, d, anim, f) {
  const sp = LEVELS[d.type] && LEVELS[d.type][Math.max(0, Math.min(7, d.level - 1))];
  const ha = HORSE_ANIM[anim] || 'idle';
  const coat = Array.isArray(d.mount) ? d.mount : HORSES[(sp && sp.horse) || 0];
  quad(b, { kind: 'animal', species: 'horse', coat, tame: true }, ha, ha === 'run' ? f % 4 : f % 2);
  const t = makeBuffer(CW, CH);
  figure(t, { ...d, mounted: true }, anim, f);
  const bob = ha === 'run' ? (f & 1) : 0, dy = -3 + bob;
  // le cavalier sans ses jambes, posé sur la selle ; une jambe pend le long du flanc
  for (let y = 0; y < CH; y++) for (let x = 0; x < CW; x++) {
    const o = (y * CW + x) * 4;
    if (!t.data[o + 3] || y > CAY - 1) continue;
    b.set(x - 1, y + dy, [t.data[o], t.data[o + 1], t.data[o + 2]]);
  }
  const pe = PEOPLE[d.type] || PEOPLE.knight, legs = sp && sp.legs && sp.legs !== BAN ? sp.legs : C.LEATHER;
  b.set(CAX, CAY - 3 + bob + 1, (sp && sp.legs === null ? pe.skin : legs)[1]);
}

// ---------------------------------------------------------------- la Reine des fourmis
const QBELLY = ramp('#4a2a20', '#8a5038', '#c48a5a', '#ecc490');
const QSKIN = ramp('#3a4a3a', '#6a8a70', '#a4c4a4', '#d4ecd0');
function queen(b, d, anim, f, dead = false) {
  const { px, rect, line } = P(b);
  const breathe = anim === 'idle' || anim === 'walk' ? f & 1 : 0;
  // gros abdomen rond (deux tons, anneaux)
  const cx = 5.5, cy = CAY - 2.5, rx = 4.6 + breathe * 0.4, ry = 2.9 + breathe * 0.3;
  for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
    const nx = (x - cx) / rx, ny = (y - cy) / ry;
    if (nx * nx + ny * ny > 1) continue;
    px(x, y, (x + 1) % 3 === 0 ? QBELLY[1] : ny < -0.4 ? QBELLY[3] : QBELLY[2]);
  }
  if (anim === 'cheer' && f >= 1) { rect(0, CAY - 1, 2, 2, [244, 236, 208]); px(0, CAY - 1, [255, 255, 240]); }
  const low = dead ? 3 : 0, lean = dead ? 2 : anim === 'attack' && f >= 1 ? 1 : 0;
  const tx = 9 + lean, ty = CAY - 6 + low;
  rect(tx, ty, 3, 5 - Math.min(low, 3), CHITIN[2]); line(tx + 2, ty, tx + 2, ty + 4 - Math.min(low, 3), CHITIN[1]);
  line(tx, ty, tx + 2, ty, d.banner ? d.banner[2] : CHITIN[3]);
  // grosse tête pâle, grands yeux noirs
  const hx = tx, hy = ty - 5;
  rect(hx, hy, 5, 5, QSKIN[2]); px(hx, hy, null); line(hx + 4, hy + 1, hx + 4, hy + 4, QSKIN[1]); px(hx + 1, hy, QSKIN[3]);
  b.data[(hy * b.w + hx) * 4 + 3] = 0; b.data[((hy + 4) * b.w + hx + 4) * 4 + 3] = 0;
  px(hx + 2, hy + 3, [18, 14, 22]); px(hx + 4, hy + 3, [18, 14, 22]);
  line(hx + 1, hy - 1, hx - 1, hy - 3, CHITIN[2]); line(hx + 3, hy - 1, hx + 2, hy - 3, CHITIN[1]);
  px(tx + 3, ty + 1 + (anim === 'attack' && f >= 1 ? -1 : 0), QSKIN[1]); px(tx + 4, ty + 2, QSKIN[1]);
  for (let x = 2; x <= 8; x++) px(x, CAY - 5 + (x < 5 ? 1 : 0), x & 1 ? QSKIN[3] : QSKIN[2]); // ailes repliées
}

// ---------------------------------------------------------------- mort, chute
function laid(src, blood) {
  const out = makeBuffer(CW, CH);
  let maxY = -1;
  const pts = [];
  for (let y = 0; y < src.h; y++) for (let x = 0; x < src.w; x++) {
    const o = (y * src.w + x) * 4;
    if (!src.data[o + 3]) continue;
    const nx = CAX + (y - CAY) - 1 + 4, ny = CAY - (x - CAX);
    pts.push([nx, ny, src.data[o], src.data[o + 1], src.data[o + 2]]);
    if (ny > maxY) maxY = ny;
  }
  const sh = CAY - maxY;
  if (blood) for (let i = -3; i <= 3; i++) out.set(CAX + i, CAY, C.BLOOD[hash(i, 3, 7) < 0.5 ? 2 : 1]);
  for (const [x, y, r, g, bb] of pts) out.set(x, y + sh, [r, g, bb]);
  return out;
}

// ---------------------------------------------------------------- cuisson
// Même description que bakeFlat ; renvoie les images (buffers CW × CH, petite grille).
export function bakeChibi(d, anim) {
  const A = FLAT_ANIMS[anim], frames = [];
  const beast = (b, dd, a, f) => (dd.species === 'chicken' ? hen : quad)(b, dd, a, f);
  const draw = (b, a, f) => {
    if (d.queen) queen(b, d, a, f);
    else if (d.kind === 'animal') beast(b, d, a, f);
    else if (d.role === 'soldier' && (d.mount || (d.mount === undefined && PEOPLE[d.type] && PEOPLE[d.type].mounted))) rider(b, d, a, f);
    else figure(b, d, a, f);
    outlineBuffer(b, 0.32);
  };
  for (let f = 0; f < A.frames; f++) {
    const b = makeBuffer(CW, CH);
    if ((anim === 'die' || anim === 'ko') && d.queen) {
      if (f) for (let i = -4; i <= 5; i++) b.set(CAX + i, CAY, C.BLOOD[hash(i, 5, 7) < 0.5 ? 2 : 1]);
      queen(b, d, 'hurt', 0, f > 0); outlineBuffer(b, 0.32);
    } else if (anim === 'die' || anim === 'ko') {
      if (f === 0) {
        if (d.kind === 'animal') draw(b, 'hurt', 0);
        else { figure(b, d, 'hurt', 0); outlineBuffer(b, 0.32); }
      } else if (d.kind === 'animal') {
        if (anim === 'die') for (let i = -3; i <= 3; i++) b.set(CAX + i, CAY, C.BLOOD[hash(i, 5, 7) < 0.5 ? 2 : 1]);
        beast(b, { ...d }, 'sleep', 0);
        outlineBuffer(b, 0.3);
      } else {
        const s = makeBuffer(CW, CH);
        figure(s, d, 'idle', 0); outlineBuffer(s, 0.32);
        frames.push(laid(s, anim === 'die'));
        continue;
      }
    } else draw(b, anim, f);
    frames.push(b);
  }
  return frames;
}
