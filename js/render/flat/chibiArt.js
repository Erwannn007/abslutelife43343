// Sprites « chibis » (troisième style, réglage « Sprites : chibis ») : petits êtres plats vus de
// face, façon simulateur de dieu en basse résolution. Petite tête (3 px), buste large, un bras
// tendu vers l'avant (arme), l'autre plié (bouclier), deux pieds sombres, ombre en bloc posée
// sous les pieds. Pas de contour : aplats clairs à deux tons (base + ombre à droite) et
// quelques pixels de détail (ceinture, emblème, rivets, plumet). Même taille que les sprites
// plats (adulte ~10 px), un pixel de dessin = un pixel de jeu.
// Mêmes descriptions (flatDescOf), mêmes tenues par niveau (LEVELS, civSpec) et mêmes
// animations (FLAT_ANIMS) que les sprites plats : seul le dessin change.
// JS pur (aucun canvas ici) : utilisable par tools/flatsheet.mjs (STYLE=chibi) sans navigateur.
import { makeBuffer, hash, ramp } from '../raster.js';
import { C } from '../models/common.js';
import { FLAT_ANIMS, LEVELS, PEOPLE, DRESSED, civSpec, HAIRS, HAIR_SETS, HORSES, GREY, BAN, SOUL, JADE, LAPIS, CHITIN, GREEN } from './flatArt.js';

export const CW = 22, CH = 25, CAX = 10, CAY = 20, CS = 1; // cadre de dessin, pieds en (CAX, CAY), agrandi ×CS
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
// aplat clair à deux tons : base (ton clair de la rampe), colonne droite dans l'ombre
function flat2(px, rect, x, y, w, h, R) {
  rect(x, y, w, h, R[3]);
  if (w > 1) for (let j = 0; j < h; j++) px(x + w - 1, y + j, R[2]);
}

// ---------------------------------------------------------------- gabarits (vue de face)
// tw : largeur du buste (impaire, centrée), th : hauteur du buste, hw : largeur de la tête,
// leg : rangées sous le buste avant les pieds (bassin puis jambes), low : tête rentrée
const MORPH = {
  human: { tw: 5, th: 3, hw: 3, leg: 2 },
  child: { tw: 3, th: 2, hw: 3, leg: 1 },
  goblin: { tw: 3, th: 2, hw: 3, leg: 1 },
  orc: { tw: 7, th: 4, hw: 3, leg: 2 },
  bear: { tw: 7, th: 4, hw: 5, leg: 2 },
  dwarf: { tw: 5, th: 3, hw: 3, leg: 1 },
  elf: { tw: 5, th: 3, hw: 3, leg: 3 },
  lizard: { tw: 5, th: 3, hw: 3, leg: 2 },
  skeleton: { tw: 3, th: 3, hw: 3, leg: 2 },
  insect: { tw: 5, th: 3, hw: 3, leg: 2 },
};

// pose : jambe levée (-1 gauche, 1 droite), sautillement, accroupi, main avant et main
// arrière (décalage depuis l'épaule), angle de l'arme (0 = vers l'avant, -90 = levée)
function poseOf(anim, f, thrust) {
  const p = { lift: 0, hop: 0, crouch: 0, hand: [2, 1], back: [-1, 2], ang: -90, up2: false };
  switch (anim) {
    case 'idle': p.hand = [2, 1 - f]; p.ang = -90 + f * 10; break;
    case 'walk': case 'carry':
      p.lift = [-1, 0, 1, 0][f]; p.hop = f & 1; p.hand = [[2, 0], [2, 1], [2, 2], [2, 1]][f]; p.back = [[-1, 3], [-1, 2], [-1, 1], [-1, 2]][f]; p.ang = -75;
      if (anim === 'carry') p.up2 = true;
      break;
    case 'attack':
      if (thrust) { p.hand = [[1, 1], [4, 1], [3, 1]][f]; p.ang = [0, 0, 8][f]; }
      else { p.hand = [[0, -2], [3, 0], [3, 2]][f]; p.ang = [-150, -20, 40][f]; }
      p.lift = [0, 1, 0][f];
      break;
    case 'cheer': p.hand = [1, -2 - f]; p.back = [-1, -2 - f]; p.ang = -90; p.hop = f ? 0 : 1; break;
    case 'hurt': p.hand = [1, 2]; p.back = [-1, 0]; p.ang = -130; p.crouch = 1; break;
    case 'chop': p.hand = [[0, -2], [2, 0], [3, 2]][f]; p.ang = [-140, -60, 30][f]; break;
    case 'mine': p.hand = [[0, -2], [2, 0], [3, 2]][f]; p.ang = [-120, -40, 50][f]; break;
    case 'hammer': p.hand = [[2, -1], [3, 1]][f]; p.ang = [-90, 10][f]; p.crouch = 1; break;
    case 'hoe': p.hand = [[2, 0], [2, 2]][f]; p.ang = [-50, 50][f]; break;
    case 'gather': p.crouch = 1; p.hand = [[2, 3], [2, 2]][f]; p.back = [-1, 3]; p.ang = 70; break;
    case 'fish': p.hand = [2, 1]; p.ang = -40; break;
    case 'play': p.hop = f ? 2 : 0; p.hand = [1, f ? -2 : 1]; p.back = [-1, f ? -2 : 1]; break;
  }
  return p;
}

// Dessine un petit être vu de face (son arme part vers la droite).
function figure(b, d, anim, f) {
  const { px, rect, line, clear } = P(b);
  const pe = PEOPLE[d.type] || PEOPLE.knight, child = d.age === 'child', elder = d.age === 'elder';
  const human = !!DRESSED[pe.morph], morph = pe.morph, base = MORPH[morph] || MORPH.human;
  const M = !child ? base : morph === 'human' || morph === 'elf' || morph === 'dwarf' ? MORPH.child : { ...base, tw: Math.max(3, base.tw - 2), th: Math.max(2, base.th - 1), leg: 1, low: 0, hw: 3 };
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

  // repères (du bas vers le haut) : pieds, jambes, buste, tête
  const cx = CAX - 1;
  const yF = CAY - ps.hop;
  const legH = Math.max(0, M.leg - ps.crouch);
  const yT1 = yF - 1 - legH, yT0 = yT1 - M.th + 1;
  const tx0 = cx - (M.tw >> 1), tx1 = cx + (M.tw >> 1);
  const yH1 = yT0 - 1 + (M.low || 0) + (elder ? 1 : 0), yH0 = yH1 - 2;
  const hx0 = cx - (M.hw >> 1), hx1 = cx + (M.hw >> 1);
  const capeC = sp.cape ? col(sp.cape) : null;
  const ink = C.BLACK[1];

  // derrière : ailes, queues, abdomen, cape, carquois, étendard
  if (sp.wings) { const wy = yT0 + (f & 1); rect(tx0 - 3, wy - 1, 2, 3, [200, 228, 236]); rect(tx1 + 2, wy - 1, 2, 3, [200, 228, 236]); px(tx0 - 3, wy - 1, [236, 248, 252]); px(tx1 + 3, wy - 1, [236, 248, 252]); }
  if (morph === 'lizard') { line(tx0, yT1 + 1, tx0 - 3, yF, skin[2]); px(tx0 - 3, yF - 1, skin[3]); }
  if (sp.tail) { line(tx0, yT1 + 1, tx0 - 3, yF, skin[2]); line(tx0 - 3, yF, tx0 - 4, yF - 3, skin[3]); px(tx0 - 4, yF - 4, C.BONE[3]); }
  if (morph === 'insect' && !sp.tail) { rect(cx - 1, yT1, 3, 2, skin[2]); px(cx - 1, yT1 + 1, ban[2]); }
  if (capeC) {
    const yb = sp.longCape ? yF : yT1 + 1;
    rect(tx0 - 1, yT0, 1, yb - yT0 + 1, capeC[3]); rect(tx1 + 1, yT0, 1, yb - yT0 + 1, capeC[2]);
    if (sp.longCape) { px(tx0 - 2, yb, capeC[2]); px(tx1 + 2, yb, capeC[1]); }
  }
  if (sp.quiver) { line(tx1, yT0 - 1, tx1 + 1, yT0 - 3, C.LEATHER[2]); px(tx1 + 1, yT0 - 4, C.CREAM[3]); px(tx1 + 2, yT0 - 3, C.RED[3]); }
  if (sp.flag) { line(tx0, yT1, tx0, yH0 - 3, C.WOOD[2]); rect(tx0 - 2, yH0 - 3, 2, 2, ban[3]); px(tx0 - 2, yH0 - 2, ban[2]); }

  // jambes et pieds sombres (une jambe levée en marchant) ; robe longue : jupe jusqu'aux pieds
  const legCol = sp.legs === null ? skin : legs;
  const lx = M.tw >= 7 ? [cx - 2, cx + 2] : [cx - 1, cx + 1];
  for (let y = yT1 + 1; y < yF; y++) {
    if (y === yT1 + 1 && legH >= 2) { rect(lx[0], y, lx[1] - lx[0] + 1, 1, legCol[3]); px(lx[1], y, legCol[2]); continue; } // bassin
    lx.forEach((x, i) => { if (!((ps.lift === -1 && i === 0) || (ps.lift === 1 && i === 1)) || y < yF - 1) px(x, y, legCol[i ? 2 : 3]); });
  }
  lx.forEach((x, i) => { const up = (ps.lift === -1 && i === 0) || (ps.lift === 1 && i === 1) ? 1 : 0; px(x, yF - up, C.SHOE[1]); });
  if (sp.legs === null && legH >= 1) lx.forEach((x) => px(x, yF - 1, C.LEATHER[2])); // sandales

  // buste
  const th = yT1 - yT0 + 1, tw = M.tw;
  switch (sp.body) {
    case 'tunic': flat2(px, rect, tx0, yT0, tw, th, bodyCol); break;
    case 'robe':
      flat2(px, rect, tx0, yT0, tw, th, bodyCol);
      for (let y = yT1 + 1; y < yF; y++) { rect(tx0, y, tw, 1, bodyCol[3]); px(tx1, y, bodyCol[2]); }
      if (sp.trim) { line(cx, yT0, cx, yF - 1, trim[3]); px(cx, yT1, trim[2]); }
      break;
    case 'mail': for (let y = yT0; y <= yT1; y++) for (let x = tx0; x <= tx1; x++) px(x, y, bodyCol[(x + y) & 1 ? 3 : 2]); break;
    case 'tabard': flat2(px, rect, tx0, yT0, tw, th, bodyCol); rect(cx - 1, yT0, 3, th + 1, ban[3]); px(cx + 1, yT0, ban[2]); px(cx + 1, yT0 + 1, ban[2]); px(cx, yT0 + 1, C.GOLD[3]); break;
    case 'plates': for (let y = yT0; y <= yT1; y++) { rect(tx0, y, tw, 1, bodyCol[(y - yT0) & 1 ? 2 : 3]); } px(tx1, yT0, bodyCol[2]); break;
    case 'cuirass': flat2(px, rect, tx0, yT0, tw, th, bodyCol); px(cx, yT0 + 1, bodyCol[2]); px(cx - 1, yT0, bodyCol[3]); break;
    case 'lacq': for (let y = yT0; y <= yT1; y++) { rect(tx0, y, tw, 1, bodyCol[(y - yT0) & 1 ? 2 : 3]); } line(tx0, yT0, tx1, yT0, trim[3]); px(tx0, yT0 + 1, trim[3]); px(tx1, yT0 + 1, trim[2]); break;
    case 'bare':
      if (morph === 'skeleton') { for (let y = yT0; y <= yT1; y++) line(tx0, y, tx1, y, (y - yT0) & 1 ? null : skin[3]); line(cx, yT0, cx, yT1, skin[2]); }
      else flat2(px, rect, tx0, yT0, tw, th, skin);
      if (morph === 'insect') { line(tx0, yT0 + 1, tx1, yT0 + 1, skin[2]); }
      if (morph === 'lizard') line(cx, yT0, cx, yT1, C.CREAM[3]);
      if (morph === 'orc' || morph === 'bear') { px(cx - 1, yT0 + 1, skin[2]); px(cx + 1, yT0 + 1, skin[2]); } // pectoraux
      break;
    case 'fur': flat2(px, rect, tx0, yT0, tw, th, bodyCol); line(tx0 - 1, yT0, tx1 + 1, yT0, C.FUR[3]); px(tx1 + 1, yT0, C.FUR[2]); px(cx, yT0, C.FUR[2]); break;
    case 'vest': flat2(px, rect, tx0, yT0, tw, th, skin); line(tx0, yT0, tx0, yT1, bodyCol[3]); line(tx1, yT0, tx1, yT1, bodyCol[2]); if (tw > 3) { line(tx0 + 1, yT0, tx0 + 1, yT1, bodyCol[3]); } break;
  }
  // ceinture, pagne, jupe, tablier, bandes, colliers, épaulières
  if (sp.body !== 'robe' && th >= 3) { line(tx0, yT1, tx1, yT1, (sp.trim ? trim : C.LEATHER)[sp.trim ? 3 : 1]); px(cx, yT1, C.GOLD[3]); }
  if (sp.body === 'bare' || (!human && sp.body !== 'robe')) { line(tx0, yT1, tx1, yT1, ban[3]); px(tx1, yT1, ban[2]); }
  if (sp.skirt) { const sk = col(sp.skirt); for (let x = tx0; x <= tx1; x++) px(x, yT1 + 1, sk[x & 1 ? 2 : 3]); }
  if (sp.apron) rect(cx - 1, yT0 + 1, 3, th, sp.apron[3]);
  if (sp.stripe) line(tx0, yT0, tx1, yT1, ban[3]);
  if (sp.strap) line(tx0, yT0, tx1, yT1, sp.strap[1]);
  if (sp.collar) { const cc = col(sp.collar); line(tx0, yT0, tx1, yT0, cc[3]); px(cx, yT0, C.GOLD[3]); }
  if (sp.necklace) for (let x = tx0 + 1; x < tx1; x += 2) px(x, yT0, C.BONE[3]);
  if (sp.tattoo) { const tc = col(sp.tattoo); px(tx0 + 1, yT0 + 1, tc[3]); px(tx1 - 1, yT0 + 1, tc[3]); }
  if (sp.paint) { const pc = col(sp.paint); px(tx0, yT0 + 1, pc[3]); px(tx1, yT0 + 1, pc[2]); }
  if (sp.medals) { px(cx - 1, yT0 + 1, C.SILVER[3]); px(cx, yT0 + 1, C.GOLD[3]); }
  if (sp.pad) { const pc = col(sp.pad); px(tx0 - 1, yT0, pc[3]); px(tx1 + 1, yT0, pc[2]); px(tx0, yT0, pc[3]); px(tx1, yT0, pc[2]); }
  if (sp.sode) { rect(tx0 - 1, yT0, 1, 2, bodyCol[3]); rect(tx1 + 1, yT0, 1, 2, bodyCol[2]); }
  if (sp.body === 'tunic' && soldier && human) px(cx, yT0 + 1, ban[2]);
  if (sp.trim && sp.body === 'cuirass') line(tx0, yT1, tx1, yT1, trim[3]);
  if (sp.arms4) { px(tx0 - 1, yT0 + 2, skin[3]); px(tx1 + 1, yT0 + 2, skin[2]); px(tx1 + 2, yT0 + 2 + (f & 1), C.BONE[3]); }

  // ---- tête (3 px), cheveux ou coiffe
  rect(hx0, yH0, M.hw, 3, skin[3]);
  for (let y = yH0; y <= yH1; y++) px(hx1, y, skin[2]);
  const glow = sp.glowEyes ? sp.glowEyes[3] : null;
  const eyes = (c) => { if (c) { px(hx0, yH0 + 1, c); px(hx1, yH0 + 1, c); } };
  switch (morph) {
    case 'goblin': px(hx0 - 1, yH0 + 1, skin[3]); px(hx0 - 2, yH0, skin[3]); px(hx1 + 1, yH0 + 1, skin[2]); px(hx1 + 2, yH0, skin[2]); eyes(glow || [250, 230, 90]); px(cx, yH1, skin[2]); break;
    case 'orc': eyes(glow || [220, 60, 40]); px(hx0, yH1, C.BONE[3]); px(hx1, yH1, C.BONE[3]); break;
    case 'bear': px(hx0, yH0 - 1, skin[2]); px(hx1, yH0 - 1, skin[2]); rect(cx - 1, yH1 - 1, 3, 2, C.MUZZLE[3]); px(cx, yH1 - 1, ink); px(hx0 + 1, yH0, glow || ink); px(hx1 - 1, yH0, glow || ink); break;
    case 'elf': px(hx0 - 1, yH0 + 1, skin[3]); px(hx0 - 2, yH0, skin[3]); px(hx1 + 1, yH0 + 1, skin[2]); px(hx1 + 2, yH0, skin[2]); eyes(glow); break;
    case 'lizard': rect(hx0, yH1, M.hw, 1, skin[2]); px(cx, yH1 + 0, C.CREAM[3]); eyes(glow || [240, 210, 50]); px(cx, yH0 - 1, skin[3]); break;
    case 'skeleton': eyes(glow || ink); px(cx, yH1, skin[2]); break;
    case 'insect': eyes(glow || [190, 40, 50]); if (sp.helm !== 'meruem') { px(hx0, yH0 - 1, skin[2]); px(hx0 - 1, yH0 - 2, skin[3]); px(hx1, yH0 - 1, skin[2]); px(hx1 + 1, yH0 - 2, skin[3]); } break;
    default:
      eyes(glow);
      if (morph === 'dwarf' && !child && !fem) { const bc = sp.beardCol || (elder ? GREY : hair); rect(hx0, yH1, 3, 1, bc[3]); rect(cx - 1, yT0, 3, 2, bc[3]); px(cx + 1, yT0 + 1, bc[2]); px(cx, yT0 + 2, bc[2]); }
      else if (morph === 'human' && !child && !fem && (elder || d.seed % 3 === 0)) { line(hx0, yH1, hx1, yH1, elder ? GREY[3] : hair[2]); px(cx, yH1, skin[2]); }
  }
  if (sp.sixEyes) { px(hx0, yH0 + 2, glow); px(hx1, yH0 + 2, glow); }
  if (sp.fakeBeard) px(cx, yH1 + 1, LAPIS[3]);

  // cheveux : le dessus de la tête, mèches ; filles : cheveux longs de chaque côté
  const hairs = () => {
    if (!human || morph === 'skeleton') return;
    line(hx0, yH0, hx1, yH0, hair[3]); px(hx1, yH0, hair[2]); px(hx0, yH0 + 1, hair[2]);
    if (fem) { line(hx0 - 1, yH0, hx0 - 1, yH1 + 1, hair[3]); line(hx1 + 1, yH0, hx1 + 1, yH1 + 1, hair[2]); px(cx, yH0 - 1, hair[3]); }
  };
  const helmC = col(sp.helmCol, C.IRON);
  // casque : dessus, côtés ; le visage reste au milieu
  const dome = () => { line(hx0, yH0 - 1, hx1, yH0 - 1, helmC[3]); line(hx0, yH0, hx1, yH0, helmC[3]); px(hx1, yH0 - 1, helmC[2]); px(hx1, yH0, helmC[2]); px(hx0, yH0 + 1, helmC[3]); px(hx1, yH0 + 1, helmC[2]); clear(hx0, yH0 - 1); clear(hx1, yH0 - 1); px(cx, yH0 - 1, helmC[3]); };
  switch (sp.helm) {
    case 'none': hairs(); break;
    case 'topknot': hairs(); px(cx, yH0 - 1, hair[2]); px(cx + 1, yH0 - 2, hair[3]); break;
    case 'cap': hairs(); line(hx0, yH0, hx1, yH0, helmC[3]); px(hx1, yH0, helmC[2]); px(cx, yH0 - 1, helmC[3]); break;
    case 'helm': dome(); break;
    case 'great': dome(); rect(hx0, yH0 + 1, M.hw, 2, helmC[3]); for (let y = yH0; y <= yH1; y++) px(hx1, y, helmC[2]); line(hx0, yH0 + 1, hx1, yH0 + 1, ink); px(cx, yH1, helmC[2]); break;
    case 'galea': dome(); px(hx0, yH1, helmC[3]); px(hx1, yH1, helmC[2]); break;
    case 'jingasa': hairs(); line(hx0 - 1, yH0, hx1 + 1, yH0, helmC[3]); px(hx1 + 1, yH0, helmC[2]); line(hx0, yH0 - 1, hx1, yH0 - 1, helmC[3]); px(cx, yH0 - 2, helmC[3]); break;
    case 'kabuto': dome(); px(hx0 - 1, yH0 + 1, helmC[3]); px(hx1 + 1, yH0 + 1, helmC[2]); px(hx0 - 1, yH0, helmC[2]); px(hx1 + 1, yH0, helmC[2]); break;
    case 'band': hairs(); line(hx0, yH0, hx1, yH0, ban[3]); px(hx0 - 1, yH0 + 1, ban[3]); px(cx, yH0 - 1, hair[2]); break;
    case 'fez': hairs(); rect(cx - 1, yH0 - 2, 2, 2, helmC[3]); px(cx, yH0 - 2, helmC[2]); px(cx + 1, yH0 - 2, ink); break;
    case 'scarf': line(hx0, yH0 - 1, hx1, yH0 - 1, helmC[3]); line(hx0 - 1, yH0, hx1 + 1, yH0, helmC[3]); line(hx0 - 1, yH0 + 1, hx0 - 1, yT0 + 1, helmC[3]); line(hx1 + 1, yH0 + 1, hx1 + 1, yT0 + 1, helmC[2]); break;
    case 'turban': rect(hx0, yH0 - 2, M.hw, 3, helmC[3]); px(hx1, yH0 - 1, helmC[2]); px(hx1, yH0, helmC[2]); clear(hx0, yH0 - 2); clear(hx1, yH0 - 2); line(hx0, yH0 - 1, hx1, yH0 - 1, helmC[2]); break;
    case 'bigturban': rect(hx0 - 1, yH0 - 3, M.hw + 2, 4, helmC[3]); clear(hx0 - 1, yH0 - 3); clear(hx1 + 1, yH0 - 3); line(hx1 + 1, yH0 - 2, hx1 + 1, yH0, helmC[2]); line(hx0 - 1, yH0 - 1, hx1 + 1, yH0 - 1, helmC[2]); px(cx, yH0 - 2, sp.jewel ? C.RED[3] : C.GOLD[3]); break;
    case 'bork': rect(hx0, yH0 - 3, M.hw, 4, helmC[3]); line(hx1, yH0 - 3, hx1, yH0, helmC[2]); line(hx0, yH0, hx1, yH0, C.GOLD[3]); px(hx0 - 1, yH0 - 2, helmC[2]); line(hx0 - 1, yH0 - 1, hx0 - 1, yT0, helmC[2]); break;
    case 'spike': dome(); px(cx, yH0 - 2, helmC[3]); px(cx, yH0 - 3, helmC[3]); break;
    case 'pot': dome(); line(hx0 - 1, yH0, hx1 + 1, yH0, helmC[2]); break;
    case 'horned': dome(); px(hx0 - 1, yH0 - 1, C.BONE[3]); px(hx0 - 2, yH0 - 2, C.BONE[3]); px(hx1 + 1, yH0 - 1, C.BONE[2]); px(hx1 + 2, yH0 - 2, C.BONE[3]); break;
    case 'skull': rect(hx0, yH0 - 1, M.hw, 3, helmC[3]); clear(hx0, yH0 - 1); clear(hx1, yH0 - 1); px(hx1, yH0, helmC[2]); px(hx0, yH0 + 1, glow || ink); px(hx1, yH0 + 1, glow || ink); px(cx, yH0 + 1, helmC[2]); break;
    case 'hood': rect(hx0 - 1, yH0 - 1, M.hw + 2, 2, helmC[3]); clear(hx0 - 1, yH0 - 1); clear(hx1 + 1, yH0 - 1); px(cx, yH0 - 2, helmC[3]); line(hx0 - 1, yH0 + 1, hx0 - 1, yT0, helmC[3]); line(hx1 + 1, yH0, hx1 + 1, yT0, helmC[2]); break;
    case 'nasal': dome(); px(cx, yH0 + 1, helmC[3]); break;
    case 'pelt': rect(hx0 - 1, yH0 - 1, M.hw + 2, 2, helmC[3]); px(hx0 - 1, yH0 - 2, helmC[2]); px(hx1 + 1, yH0 - 2, helmC[2]); px(cx, yH0 - 1, ink); line(hx0 - 1, yH0 + 1, hx0 - 1, yT0 + 1, helmC[2]); line(hx1 + 1, yH0 + 1, hx1 + 1, yT0 + 1, helmC[1]); break;
    case 'circlet': hairs(); line(hx0, yH0, hx1, yH0, helmC[3]); px(cx, yH0, C.BLUE[3]); if (morph === 'elf' && !fem) { px(hx0 - 1, yH0 + 1, hair[3]); px(hx1 + 1, yH0 + 1, hair[2]); } break;
    case 'leafcrown': hairs(); px(hx0 - 1, yH0, GREEN[3]); px(hx0, yH0 - 1, GREEN[3]); px(cx, yH0 - 1, GREEN[2]); px(hx1, yH0 - 1, GREEN[3]); px(hx1 + 1, yH0, GREEN[2]); break;
    case 'elfhelm': dome(); px(hx0 - 1, yH0 - 1, helmC[3]); px(hx0 - 2, yH0 - 2, helmC[3]); px(hx1 + 1, yH0 - 1, helmC[2]); px(hx1 + 2, yH0 - 2, helmC[3]); break;
    case 'nemes': {
      const sc = col(sp.stripeCol, helmC);
      line(hx0, yH0 - 1, hx1, yH0 - 1, helmC[3]); line(hx0 - 1, yH0, hx1 + 1, yH0, sc[3]);
      for (let y = yH0 + 1; y <= yT0 + 1; y++) { px(hx0 - 1, y, (y & 1 ? sc : helmC)[3]); px(hx1 + 1, y, (y & 1 ? sc : helmC)[2]); }
      if (sp.uraeus) px(cx, yH0 - 2, C.GOLD[3]);
      break;
    }
    case 'jackal': rect(hx0, yH0 - 1, M.hw, 4, C.BLACK[3]); px(hx0, yH0 - 2, C.BLACK[3]); px(hx0, yH0 - 3, C.BLACK[3]); px(hx1, yH0 - 2, C.BLACK[2]); px(hx1, yH0 - 3, C.BLACK[3]); px(cx, yH1, C.BLACK[2]); px(hx0, yH0 + 1, C.GOLD[3]); px(hx1, yH0 + 1, C.GOLD[3]); line(hx0 - 1, yH0 + 1, hx0 - 1, yT0, C.GOLD[3]); line(hx1 + 1, yH0 + 1, hx1 + 1, yT0, C.GOLD[2]); break;
    case 'furhat': line(hx0 - 1, yH0, hx1 + 1, yH0, C.FUR[3]); px(hx1 + 1, yH0, C.FUR[2]); rect(hx0, yH0 - 2, M.hw, 2, helmC[3]); px(hx1, yH0 - 2, helmC[2]); px(hx1, yH0 - 1, helmC[2]); px(cx, yH0 - 3, helmC[3]); break;
    case 'mongol': dome(); px(cx, yH0 - 2, helmC[3]); px(cx, yH0 - 3, C.RED[3]); line(hx0 - 1, yH0, hx1 + 1, yH0, C.FUR[3]); px(hx0 - 1, yH0 + 1, C.LEATHER[2]); px(hx1 + 1, yH0 + 1, C.LEATHER[2]); break;
    case 'longhair': hairs(); line(hx0 - 1, yH0, hx0 - 1, yT1, hair[3]); line(hx1 + 1, yH0, hx1 + 1, yT1, hair[2]); px(cx, yH0 - 1, hair[3]); break;
    case 'fedora': hairs(); line(hx0 - 1, yH0, hx1 + 1, yH0, helmC[3]); px(hx1 + 1, yH0, helmC[2]); rect(hx0, yH0 - 2, M.hw, 2, helmC[3]); line(hx0, yH0 - 1, hx1, yH0 - 1, ink); px(hx1, yH0 - 2, helmC[2]); break;
    case 'meruem': line(hx0, yH0 - 1, hx1, yH0 - 1, skin[3]); px(hx0 - 1, yH0 - 1, skin[3]); px(hx0 - 2, yH0 - 2, skin[3]); px(hx1 + 1, yH0 - 1, skin[2]); px(hx1 + 2, yH0 - 2, skin[3]); px(cx, yH0, skin[2]); break;
    case 'laurel': hairs(); px(hx0 - 1, yH0 + 1, C.GOLD[3]); px(hx0 - 1, yH0, C.GOLD[3]); px(hx1 + 1, yH0, C.GOLD[2]); px(hx1 + 1, yH0 + 1, C.GOLD[3]); break;
    default: hairs();
  }
  if (sp.mask) { const mc = col(sp.mask); line(hx0, yH1, hx1, yH1, mc[3]); if (sp.oni) { px(hx0, yH0 + 1, C.EMBER[3]); px(hx1, yH0 + 1, C.EMBER[3]); } }

  // cimier au-dessus de ce qui coiffe la tête
  const topY = () => { for (let y = 0; y < CH; y++) for (let x = hx0; x <= hx1; x++) if (b.get(x, y)) return y; return yH0; };
  if (sp.crest) {
    const cc = col(sp.crestCol), t = topY();
    switch (sp.crest) {
      case 'plume': px(cx, t - 1, cc[3]); px(cx - 1, t - 2, cc[3]); px(cx - 1, t - 1, cc[2]); break;
      case 'trans': line(hx0 - 1, t - 1, hx1 + 1, t - 1, cc[3]); px(hx1 + 1, t - 1, cc[2]); break;
      case 'horns': px(hx0, t - 1, cc[3]); px(hx1, t - 1, cc[2]); px(hx0 - 1, t - 2, cc[3]); px(hx1 + 1, t - 2, cc[3]); px(cx, t - 1, cc[3]); break;
      case 'oni': px(hx0, t - 1, C.BONE[3]); px(hx1, t - 1, C.BONE[3]); px(hx0 - 1, t - 2, C.BONE[3]); px(hx1 + 1, t - 2, C.BONE[3]); px(cx, t - 1, cc[3]); break;
      case 'feather': px(cx, t - 1, cc[3]); px(cx + 1, t - 2, cc[3]); px(cx + 1, t - 3, cc[2]); break;
      case 'wings': px(hx0 - 1, t + 1, cc[3]); px(hx0 - 2, t, cc[3]); px(hx1 + 1, t + 1, cc[2]); px(hx1 + 2, t, cc[3]); break;
      case 'headdress': for (let i = -2; i <= 2; i++) { px(cx + i, t - 1, (i & 1 ? cc : JADE)[3]); if (Math.abs(i) < 2) px(cx + i, t - 2, (i & 1 ? JADE : cc)[3]); } px(cx, t - 3, cc[3]); break;
      case 'spikes': for (let x = hx0; x <= hx1; x += 2) { px(x, t - 1, cc[3]); px(x, t - 2, cc[3]); } px(cx, t - 1, cc[2]); break;
    }
  }

  // bras arrière (plié, côté gauche) puis bouclier carré par-dessus
  const sleeve = sp.body === 'bare' || sp.body === 'vest' ? skin : sp.body === 'tabard' || sp.body === 'cuirass' || sp.body === 'plates' ? col(sp.legs && sp.legs !== BAN ? sp.legs : null, bodyCol) : bodyCol;
  const shL = [tx0 - 1, yT0], shR = [tx1 + 1, yT0];
  let bh = [shL[0] + ps.back[0], shL[1] + ps.back[1]];
  if (ps.up2) bh = [tx0 - 1, yH0 - 1];
  px(shL[0], shL[1], sleeve[3]);
  line(shL[0], shL[1], bh[0], bh[1], sleeve[3]);
  px(bh[0], bh[1], skin[3]);
  if (sp.shield && anim !== 'cheer') {
    const sx = tx0 - 3, sy = yT0;
    switch (sp.shield) {
      case 'scutum': rect(sx, sy - 1, 3, 5, ban[3]); line(sx + 2, sy - 1, sx + 2, sy + 3, ban[2]); px(sx + 1, sy + 1, C.GOLD[3]); line(sx, sy - 1, sx + 2, sy - 1, C.GOLD[3]); break;
      case 'round': rect(sx, sy, 3, 3, C.WOOD[3]); px(sx + 2, sy + 1, C.WOOD[2]); px(sx + 2, sy + 2, C.WOOD[2]); px(sx + 1, sy + 1, C.IRON[3]); px(sx, sy, C.WOOD[2]); px(sx + 2, sy, C.WOOD[2]); px(sx, sy + 2, C.WOOD[2]); break;
      case 'kite': rect(sx, sy, 3, 3, ban[3]); px(sx + 1, sy + 3, ban[3]); line(sx + 2, sy, sx + 2, sy + 2, ban[2]); px(sx + 1, sy + 1, C.GOLD[3]); line(sx, sy, sx + 2, sy, C.STEEL[3]); break;
      case 'viking': rect(sx - 1, sy, 4, 4, ban[3]); line(sx - 1, sy + 1, sx + 2, sy + 2, C.CREAM[3]); px(sx, sy + 1, C.IRON[3]); clear(sx - 1, sy); clear(sx + 2, sy); clear(sx - 1, sy + 3); clear(sx + 2, sy + 3); px(sx + 2, sy + 2, ban[2]); break;
      case 'egypt': rect(sx, sy - 1, 3, 4, C.CREAM[3]); clear(sx, sy - 1); clear(sx + 2, sy - 1); px(sx + 1, sy, C.LEATHER[2]); px(sx + 1, sy + 2, C.LEATHER[2]); line(sx + 2, sy, sx + 2, sy + 2, C.CREAM[2]); break;
      case 'buckler': rect(sx + 1, sy + 1, 2, 2, C.WOOD[3]); px(sx + 2, sy + 2, C.WOOD[2]); px(sx + 1, sy + 1, C.IRON[3]); break;
    }
  }

  // bras avant (tendu, côté droit), main, arme ou outil
  let hx = shR[0] + ps.hand[0], hy = shR[1] + ps.hand[1];
  if (ps.up2) { hx = tx1 + 1; hy = yH0 - 1; }
  px(shR[0], shR[1], sleeve[2]);
  line(shR[0], shR[1], hx, hy, (i, n) => (i === n ? skin[3] : sleeve[2]));
  if (sp.chains) { px(hx, hy + 1, C.STEEL[3]); px(bh[0], bh[1] + 1, C.STEEL[3]); }
  if (ps.up2 && d.load) {
    const LC = { wood: C.WOOD, stone: GREY, iron: C.IRON, gold: C.GOLD, food: ramp('#5a2a10', '#9a4a1a', '#d08a2a', '#f0c050'), wool: C.CREAM };
    const lc = LC[d.load] || C.WOOD;
    rect(tx0 - 1, yH0 - 3, M.tw + 2, 2, lc[3]); line(tx0 - 1, yH0 - 2, tx1 + 1, yH0 - 2, lc[2]); px(tx1 + 1, yH0 - 3, lc[2]);
  } else if (sp.w) weaponAt(px, line, sp, hx, hy, ps.ang, f, yF);

  // couronne (souverain), posée sur ce qui coiffe la tête
  if (d.crown) {
    const t = topY() - 1;
    line(hx0, t, hx1, t, C.GOLD[3]); px(cx, t, C.RED[3]);
    px(hx0, t - 1, C.GOLD[3]); px(hx1, t - 1, C.GOLD[3]); px(cx, t - 1, C.GOLD[2]);
  }
}

const NOGLOW = { claw: 1, bomb: 1, staff: 1, bow: 1, crossbow: 1, fan: 1, whip: 1, cane: 1 };
// arme / outil en (hx, hy), angle en degrés ; longueurs ramenées à la petite grille
function weaponAt(px, line, g, hx, hy, angDeg, f, yF) {
  const a = (angDeg * Math.PI) / 180, dx = Math.cos(a), dy = Math.sin(a), L = Math.max(2, Math.round((g.len || 3) * 0.8));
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
  const bob = ha === 'run' ? (f & 1) : 0, dy = -2 + bob;
  // le cavalier sans ses jambes, posé sur la selle ; une jambe pend le long du flanc
  for (let y = 0; y < CH; y++) for (let x = 0; x < CW; x++) {
    const o = (y * CW + x) * 4;
    if (!t.data[o + 3] || y > CAY - 3) continue;
    b.set(x - 1, y + dy, [t.data[o], t.data[o + 1], t.data[o + 2]]);
  }
  const pe = PEOPLE[d.type] || PEOPLE.knight, legs = sp && sp.legs && sp.legs !== BAN ? sp.legs : C.LEATHER;
  b.set(CAX - 3, CAY - 4 + bob, (sp && sp.legs === null ? pe.skin : legs)[3]); b.set(CAX - 3, CAY - 3 + bob, C.SHOE[1]);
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

// ---------------------------------------------------------------- finition
// contour : sel-out (couleur voisine assombrie) ou, avec `dark`, presque noir et net ;
// `vivid` : couleurs plus saturées, ramenées à une palette resserrée

// ---------------------------------------------------------------- ombre en bloc
// ombre sombre translucide juste sous les pieds, en croix arrondie sur trois rangées :
// largeur du corps, un pixel de plus de chaque côté, largeur du corps
const SHADOW = [0, 0, 0], SHADOW_A = 110;
function shadow(b, x0, x1) {
  const put = (x, y) => { if (x >= 0 && y >= 0 && x < b.w && y < b.h && !b.data[(y * b.w + x) * 4 + 3]) b.set(x, y, SHADOW, SHADOW_A); };
  for (let x = x0 + 1; x <= x1 - 1; x++) { put(x, CAY + 1); put(x, CAY + 3); }
  for (let x = x0; x <= x1; x++) put(x, CAY + 2);
}
// largeur de l'ombre : d'après les pixels des trois rangées du bas (bêtes, corps à terre)
function footprint(b) {
  let x0 = b.w, x1 = -1;
  for (let y = CAY - 2; y <= CAY; y++) for (let x = 0; x < b.w; x++) if (b.data[(y * b.w + x) * 4 + 3] === 255) { if (x < x0) x0 = x; if (x > x1) x1 = x; }
  return x1 < 0 ? [CAX - 4, CAX + 2] : [x0, x1];
}

// ---------------------------------------------------------------- cuisson
// Même description que bakeFlat ; renvoie les images (buffers CW × CH).
export function bakeChibi(d, anim) {
  const A = FLAT_ANIMS[anim], frames = [];
  const beast = (b, dd, a, f) => (dd.species === 'chicken' ? hen : quad)(b, dd, a, f);
  const pe = PEOPLE[d.type];
  const tw = d.age === 'child' ? 3 : ((pe && MORPH[pe.morph]) || MORPH.human).tw, wide = (tw >> 1) + 1;
  const person = (b) => shadow(b, CAX - 1 - wide, CAX - 1 + wide);
  const draw = (b, a, f) => {
    if (d.queen) { queen(b, d, a, f); shadow(b, ...footprint(b)); }
    else if (d.kind === 'animal') { beast(b, d, a, f); shadow(b, ...footprint(b)); }
    else if (d.role === 'soldier' && (d.mount || (d.mount === undefined && PEOPLE[d.type] && PEOPLE[d.type].mounted))) { rider(b, d, a, f); shadow(b, ...footprint(b)); }
    else { figure(b, d, a, f); person(b); }
  };
  for (let f = 0; f < A.frames; f++) {
    let b = makeBuffer(CW, CH);
    if ((anim === 'die' || anim === 'ko') && d.queen) {
      if (f) for (let i = -4; i <= 5; i++) b.set(CAX + i, CAY, C.BLOOD[hash(i, 5, 7) < 0.5 ? 2 : 1]);
      queen(b, d, 'hurt', 0, f > 0); shadow(b, ...footprint(b));
    } else if (anim === 'die' || anim === 'ko') {
      if (f === 0) draw(b, 'hurt', 0);
      else if (d.kind === 'animal') {
        if (anim === 'die') for (let i = -3; i <= 3; i++) b.set(CAX + i, CAY, C.BLOOD[hash(i, 5, 7) < 0.5 ? 2 : 1]);
        beast(b, { ...d }, 'sleep', 0); shadow(b, ...footprint(b));
      } else {
        const s = makeBuffer(CW, CH);
        figure(s, d, 'idle', 0);
        b = laid(s, anim === 'die'); shadow(b, ...footprint(b));
      }
    } else draw(b, anim, f);
    frames.push(b);
  }
  return frames;
}
