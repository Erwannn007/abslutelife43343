import { DIR } from '../../../core/dirs.js';

// Jambes courtes (vue de dessus) : 3 lignes, la jambe levée est raccourcie.
function frontLegs(art, r, c) {
  const legs = [{ x0: 13, lift: r.legs.liftA }, { x0: 17, lift: r.legs.liftB }];
  for (const l of legs) {
    const bottom = r.footY - l.lift;
    for (let y = r.hipY; y <= bottom; y++) {
      const boot = y === bottom;
      art.set(l.x0, y, boot ? c.boot : c.upper);
      art.set(l.x0 + 1, y, boot ? c.boot : c.shade);
    }
  }
}

function sideLegs(art, r, c, width) {
  const sw = r.legs.swing;
  const legs = [
    { dx: -sw, lift: r.legs.liftB, back: true },
    { dx: sw, lift: r.legs.liftA, back: false },
  ];
  for (const l of legs) {
    const hipX = 15, footX = 15 + l.dx, bottom = r.footY - l.lift, span = bottom - r.hipY;
    for (let y = r.hipY; y <= bottom; y++) {
      const t = span > 0 ? (y - r.hipY) / span : 1;
      const x = Math.round(hipX + (footX - hipX) * t);
      const col = y === bottom ? c.boot : l.back ? c.shade : c.upper;
      for (let k = 0; k < width; k++) art.set(x + k, y, col);
    }
    art.set(footX + width, bottom, c.boot);
  }
}

export const LEGS = {
  greaves(art, r) {
    const p = r.pal, c = { upper: p.legs, shade: p.legsShade, boot: p.boots };
    if (r.d === DIR.RIGHT) sideLegs(art, r, c, 2);
    else frontLegs(art, r, c);
  },

  hakama(art, r) {
    const p = r.pal, c = { upper: p.legs, shade: p.legsShade, boot: p.boots };
    if (r.d === DIR.RIGHT) { sideLegs(art, r, c, 3); return; }
    const halves = [{ x0: 12, x1: 15, lift: r.legs.liftA, foot: 13 }, { x0: 16, x1: 19, lift: r.legs.liftB, foot: 17 }];
    for (const h of halves) {
      const bottom = r.footY - 1 - h.lift;
      for (let y = r.hipY; y <= bottom; y++) {
        art.hline(h.x0, h.x1, y, p.legs);
        art.set(h.x0 === 12 ? 14 : 17, y, p.legsShade);
      }
      art.hline(h.foot, h.foot + 1, bottom + 1, p.boots);
    }
  },
};
