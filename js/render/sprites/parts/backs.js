import { DIR } from '../../../core/dirs.js';

// Objets portés dans le dos.
export const BACKS = {
  // Sashimono : petit étendard de samouraï
  banner(art, r) {
    const p = r.pal, wave = r.pose.wave ? 1 : 0;
    let poleX, dir;
    if (r.d === DIR.DOWN) { poleX = 18; dir = 1; }
    else if (r.d === DIR.UP) { poleX = 13; dir = -1; }
    else { poleX = 13 + r.lean; dir = -1; }
    const top = r.headTop - 9, bottom = r.torsoTop + 2;
    art.vline(poleX, top, bottom, p.pole);
    for (let fy = 0; fy < 6; fy++) {
      for (let fx = 1; fx <= 4; fx++) {
        const y = top + 1 + fy + (fx >= 3 ? wave : 0);
        const emblem = (fx === 2 || fx === 3) && (fy === 2 || fy === 3);
        art.set(poleX + dir * fx, y, emblem ? p.bannerEmblem : fx === 4 ? p.bannerShade : p.banner);
      }
    }
  },
};
