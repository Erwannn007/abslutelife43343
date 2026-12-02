import { DIR } from '../../../core/dirs.js';
import { ground } from '../projection.js';

// Objets portés dans le dos.
export const BACKS = {
  // Sashimono : petit étendard de samouraï planté dans le dos
  banner(art, r) {
    const p = r.pal, wave = r.pose.wave ? 1 : 0;
    const b = ground(r.f, 180, 3);
    const poleX = Math.round(r.chest.x + b.x + (r.d === DIR.DOWN ? 2 : r.d === DIR.UP ? -2 : 0));
    const dir = r.d === DIR.DOWN ? 1 : -1;
    const top = r.headTop - 8, bottom = r.torsoTop + 2;
    art.vline(poleX, top, bottom, p.pole);
    for (let fy = 0; fy < 5; fy++) {
      for (let fx = 1; fx <= 4; fx++) {
        const y = top + 1 + fy + (fx >= 3 ? wave : 0);
        const emblem = (fx === 2 || fx === 3) && (fy === 1 || fy === 2);
        art.set(poleX + dir * fx, y, emblem ? p.bannerEmblem : fx === 4 ? p.bannerShade : p.banner);
      }
    }
  },
};
