import { PixelArt } from '../pixel.js';
import { DIR } from '../../core/dirs.js';
import { CONFIG } from '../../config.js';
import { HEADS } from './parts/heads.js';
import { TORSOS } from './parts/torsos.js';
import { LEGS } from './parts/legs.js';
import { WEAPONS } from './parts/weapons.js';
import { OFFHANDS } from './parts/offhands.js';
import { BACKS } from './parts/backs.js';
import { gripAt } from './parts/grips.js';
import { drawLimb } from './parts/limbs.js';
import { FACING, ground, dir3 } from './projection.js';

// Taille du canvas d'un sprite et point d'ancrage (sol, entre les pieds).
export const SPRITE = { W: 40, H: 40, AX: 20, AY: 34 };
// Hauteur du haut de la tête au-dessus des pieds (barres de vie, textes…).
export const HEAD_HEIGHT = 17;

// Repère "logique" des parties : pieds en y=28, corps centré sur x=15.5.
const OX = SPRITE.AX - 16;
const OY = SPRITE.AY - 1 - 28;

// Main + lame pour une phase de coup donnée.
function weaponPose(look, f, s, chest) {
  const g = gripAt(look.grip, s);
  const hp = ground(f, g.az, g.dist);
  const d = dir3(f, g.bAz, g.el);
  return {
    hand: { x: chest.x + hp.x, y: chest.y + hp.y - g.h },
    handDepth: hp.depth,
    dir: { x: d.x, y: d.y },
    bladeDepth: d.depth,
  };
}

function buildRig(look, d, pose) {
  const bob = pose.bob || 0, f = FACING[d];
  const lv = ground(f, 0, pose.lean || 0);
  const r = {
    d, f, bob, pose, pal: look.palette,
    headTop: 12 + bob, torsoTop: 20 + bob, hipY: 26 + bob, footY: 28,
    lx: Math.round(lv.x), ly: Math.round(lv.y),
    chest: { x: 15.5, y: 22 + bob },
  };
  Object.assign(r, weaponPose(look, f, pose.swing || 0, r.chest));

  const sw = ground(f, 90, 4), so = ground(f, -90, 4);
  r.shoulderW = { x: r.chest.x + sw.x, y: r.chest.y + sw.y - 1 };
  r.shoulderO = { x: r.chest.x + so.x, y: r.chest.y + so.y - 1 };

  if (look.grip === 'twoHand') {
    r.offHand = { x: r.hand.x + Math.sign(r.chest.x - r.hand.x), y: r.hand.y + 1 };
    r.offDepth = r.handDepth;
  } else {
    const oh = ground(f, -75 - (pose.armSwing || 0) * 12, 5);
    r.offHand = { x: r.chest.x + oh.x, y: r.chest.y + oh.y + 1 };
    r.offDepth = oh.depth;
  }
  r.legs = { swing: pose.legSwing || 0, liftA: pose.liftA || 0, liftB: pose.liftB || 0 };
  return r;
}

// Traînée de la lame : on suit la pointe depuis la position "armée" jusqu'à maintenant.
function drawSmear(art, look, r, weapon) {
  const end = r.pose.swing || 0;
  if (end <= 2) return;
  const L = weapon.length;
  for (let s = 2; s <= end + 1e-6; s += 0.06) {
    const w = weaponPose(look, r.f, s, r.chest);
    const k01 = (s - 2) / (end - 2);
    for (let k = 0; k < 3; k++) {
      const a = Math.round((50 + 170 * k01) * (1 - k * 0.3));
      art.setIfEmpty(w.hand.x + w.dir.x * (L - k * 1.5) + r.lx, w.hand.y + w.dir.y * (L - k * 1.5) + r.ly, [255, 255, 255, a]);
    }
  }
}

// Dessine un humanoïde complet (apparence `look`) dans une direction et une pose.
export function drawHumanoid(look, dir, pose) {
  const d = dir === DIR.LEFT ? DIR.RIGHT : dir;
  let art = new PixelArt(SPRITE.W, SPRITE.H);
  art.ox = OX;
  art.oy = OY;
  const r = buildRig(look, d, pose);
  const weapon = WEAPONS[look.weapon];
  const two = look.grip === 'twoHand';

  // Le haut du corps peut se pencher (décalage lx, ly) ; les jambes restent au sol.
  const upper = (fn) => () => { art.ox += r.lx; art.oy += r.ly; fn(); art.ox -= r.lx; art.oy -= r.ly; };
  const parts = {
    back: upper(() => look.back && BACKS[look.back](art, r)),
    legs: () => LEGS[look.legs](art, r),
    torso: upper(() => TORSOS[look.torso](art, r)),
    head: upper(() => HEADS[look.head](art, r)),
    weaponSide: upper(() => {
      if (weapon) weapon.draw(art, r.hand, r.dir);
      drawLimb(art, r.shoulderW, r.hand, r.pal.sleeve, r.pal.glove);
      if (two) drawLimb(art, r.shoulderO, r.offHand, r.pal.sleeve, r.pal.glove);
    }),
    offSide: upper(() => {
      if (two) return;
      drawLimb(art, r.shoulderO, r.offHand, r.pal.sleeve, r.pal.glove);
      if (look.offhand) OFFHANDS[look.offhand](art, r);
    }),
  };

  const wFront = r.handDepth + r.bladeDepth * 0.6 > -0.15;
  const oFront = r.offDepth > -0.15;
  const backFront = Math.sin(((r.f + 180) * Math.PI) / 180) > 0.5;
  const order = [
    !backFront && 'back', 'legs',
    !oFront && 'offSide', !wFront && 'weaponSide',
    'torso', 'head',
    backFront && 'back',
    oFront && 'offSide', wFront && 'weaponSide',
  ];
  for (const name of order) if (name) parts[name]();

  if (pose.rot) {
    const k = Math.abs(pose.rot) / 90;
    art = art.rotated(pose.rot, SPRITE.AX, SPRITE.AY - 8, 0, Math.round(5 * k));
  }
  art.outline(CONFIG.COLORS.outline);
  if (pose.smear && weapon) drawSmear(art, look, r, weapon);
  return art.toCanvas(dir === DIR.LEFT);
}
