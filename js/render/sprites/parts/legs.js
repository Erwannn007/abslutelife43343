import { DIR } from '../../../core/dirs.js';

// Jambes vues de face / de dos : la jambe "levée" est raccourcie.
function frontLegs(art, r, c) {
  const legs = [{ x0: 13, lift: r.legs.liftA }, { x0: 16, lift: r.legs.liftB }];
  for (const l of legs) {
    const bottom = r.footY - l.lift;
    for (let y = r.hipY; y <= bottom; y++) {
      const boot = y >= bottom - 1;
      art.set(l.x0, y, boot ? c.boot : c.upper);
      art.set(l.x0 + 1, y, boot ? c.boot : c.upper);
      art.set(l.x0 + 2, y, boot ? c.boot : c.shade);
    }
  }
}

// Jambes de profil : chaque jambe va de la hanche au pied (qui avance / recule).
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
      const col = y >= bottom - 1 ? c.boot : l.back ? c.shade : c.upper;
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
    if (r.d === DIR.RIGHT) {
      sideLegs(art, r, c, 3);
      return;
    }
    // pantalon large : chaque moitié se soulève avec son pied
    const halves = [{ x0: 11, x1: 15, lift: r.legs.liftA }, { x0: 16, x1: 20, lift: r.legs.liftB }];
    for (const h of halves) {
      const bottom = r.footY - 2 - h.lift;
      for (let y = r.hipY; y <= bottom; y++) {
        const ext = y >= r.hipY + 3 ? 0 : 1;
        art.hline(h.x0 + ext, h.x1 - ext, y, p.legs);
        if (y >= r.hipY + 2) art.set(h.x0 === 11 ? 13 : 18, y, p.legsShade);
      }
      art.rect(h.x0 + 2, bottom + 1, 2, 2, p.boots);
    }
    art.vline(15, r.hipY + 2, r.footY - 2 - r.legs.liftA, p.legsShade);
  },
};
