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

// Taille du canvas d'un sprite et point d'ancrage (sol, entre les pieds).
export const SPRITE = { W: 40, H: 40, AX: 20, AY: 34 };

// Les parties sont dessinées dans un repère "logique" où les pieds sont en y=28
// et le corps centré entre x=15 et x=16.
const OX = SPRITE.AX - 16;
const OY = SPRITE.AY - 1 - 28;

function buildRig(look, d, pose) {
  const bob = pose.bob || 0;
  const lean = d === DIR.RIGHT ? pose.lean || 0 : 0;
  const r = {
    d, bob, lean, pose, pal: look.palette,
    headTop: 8 + bob, torsoTop: 16 + bob, hipY: 23 + bob, footY: 28,
  };
  let sW, sO;
  if (d === DIR.RIGHT) { sW = { x: 16 + lean, y: 17 + bob }; sO = { x: 15 + lean, y: 17 + bob }; }
  else if (d === DIR.DOWN) { sW = { x: 11, y: 17 + bob }; sO = { x: 20, y: 17 + bob }; }
  else { sW = { x: 20, y: 17 + bob }; sO = { x: 11, y: 17 + bob }; }
  r.shoulderW = sW;
  r.shoulderO = sO;

  const armSwing = pose.armSwing || 0;
  const g = gripAt(look.grip, d, pose.swing || 0);
  r.hand = { x: sW.x + g.hx + (d === DIR.RIGHT ? armSwing : 0), y: sW.y + g.hy };
  r.angle = g.a;
  r.swingFrom = gripAt(look.grip, d, 2).a;

  if (look.grip === 'twoHand') {
    r.offHand = { x: r.hand.x + (d === DIR.DOWN ? 1 : -1), y: r.hand.y + 1 };
  } else if (d === DIR.RIGHT) {
    r.offHand = look.offhand === 'shield' ? { x: sO.x + 3, y: sO.y + 4 } : { x: sO.x - 1 - armSwing, y: sO.y + 5 };
  } else {
    r.offHand = { x: sO.x, y: sO.y + 5 };
  }

  r.legs = { swing: pose.legSwing || 0, liftA: pose.liftA || 0, liftB: pose.liftB || 0 };
  return r;
}

function drawSmear(art, r, weapon) {
  const s = r.shoulderW;
  const R = Math.hypot(r.hand.x - s.x, r.hand.y - s.y) + weapon.length - 1;
  const a0 = r.swingFrom, a1 = r.angle;
  const steps = Math.max(2, Math.ceil(Math.abs(a1 - a0) / 4));
  for (let i = 0; i <= steps; i++) {
    const f = i / steps, a = ((a0 + (a1 - a0) * f) * Math.PI) / 180;
    for (let k = 0; k < 3; k++) {
      const rr = R - k * 1.4;
      const alpha = Math.round((40 + 170 * f) * (1 - k * 0.3));
      art.setIfEmpty(s.x + Math.cos(a) * rr, s.y + Math.sin(a) * rr, [255, 255, 255, alpha]);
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

  const parts = {
    back: () => look.back && BACKS[look.back](art, r),
    legs: () => LEGS[look.legs](art, r),
    torso: () => TORSOS[look.torso](art, r),
    head: () => HEADS[look.head](art, r),
    arm: () => drawLimb(art, r.shoulderW, r.hand, r.pal.sleeve, r.pal.glove),
    offArm: () => drawLimb(art, r.shoulderO, r.offHand, r.pal.sleeve, r.pal.glove),
    weapon: () => weapon && weapon.draw(art, r.hand, r.angle),
    off: () => look.offhand && OFFHANDS[look.offhand](art, r),
  };

  const raised = Math.sin((r.angle * Math.PI) / 180) < -0.3 && r.hand.y < r.shoulderW.y;
  let order;
  if (d === DIR.DOWN) {
    order = ['back', 'legs', 'torso', raised && 'weapon', 'head', 'offArm', 'off', !raised && 'weapon', 'arm'];
  } else if (d === DIR.UP) {
    order = [
      !raised && 'weapon', !raised && 'arm', !raised && two && 'offArm',
      !two && 'off', !two && 'offArm',
      'legs', 'torso', 'head', 'back',
      raised && 'weapon', raised && 'arm', raised && two && 'offArm',
    ];
  } else {
    order = ['back', !two && 'offArm', 'legs', raised && 'weapon', 'torso', 'off', 'head', two && 'offArm', !raised && 'weapon', 'arm'];
  }
  for (const name of order) if (name) parts[name]();

  if (pose.rot) {
    const k = Math.abs(pose.rot) / 90;
    art = art.rotated(pose.rot, SPRITE.AX, SPRITE.AY - 12, 0, Math.round(9 * k));
  }
  art.outline(CONFIG.COLORS.outline);
  if (pose.smear && weapon) drawSmear(art, r, weapon);
  return art.toCanvas(dir === DIR.LEFT);
}
