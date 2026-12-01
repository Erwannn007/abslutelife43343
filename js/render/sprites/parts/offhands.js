import { DIR } from '../../../core/dirs.js';

// Objets tenus dans la main libre.
export const OFFHANDS = {
  shield(art, r) {
    const p = r.pal, h = r.offHand;
    if (r.d === DIR.RIGHT) {
      // vu de profil : bouclier de chant devant le corps
      const x = h.x, y0 = h.y - 4;
      art.vline(x, y0, y0 + 7, p.shield);
      art.vline(x + 1, y0, y0 + 7, p.shieldRim);
      art.set(x + 2, y0 + 3, p.shieldRim);
      return;
    }
    const front = r.d === DIR.DOWN;
    const x0 = h.x - 2, y0 = h.y - 4;
    const widths = [5, 5, 5, 5, 5, 3, 1];
    widths.forEach((w, j) => {
      const xs = x0 + (5 - w) / 2;
      for (let i = 0; i < w; i++) {
        const edge = i === 0 || i === w - 1 || j === 0 || j === widths.length - 1;
        let c = front ? p.shield : p.shieldBack;
        if (edge) c = p.shieldRim;
        else if (front && i === w - 2) c = p.shieldShade;
        art.set(xs + i, y0 + j, c);
      }
    });
    if (front) {
      art.vline(x0 + 2, y0 + 1, y0 + 4, p.shieldEmblem);
      art.hline(x0 + 1, x0 + 3, y0 + 2, p.shieldEmblem);
    }
  },
};
