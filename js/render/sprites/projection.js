import { DIR } from '../../core/dirs.js';

// Projection "vue 3/4 de dessus" : le sol est écrasé verticalement (SQ),
// la hauteur monte tout droit à l'écran.
export const SQ = 0.6;

// Angle (degrés écran, 0 = droite, 90 = vers la caméra) vers lequel regarde le perso.
export const FACING = { [DIR.DOWN]: 90, [DIR.UP]: 270, [DIR.RIGHT]: 0, [DIR.LEFT]: 180 };

// Point au sol à `dist` pixels, angle `az` relatif au regard `f`.
// depth > 0 : devant le corps (vers la caméra), < 0 : derrière.
export function ground(f, az, dist) {
  const a = ((f + az) * Math.PI) / 180;
  return { x: Math.cos(a) * dist, y: Math.sin(a) * dist * SQ, depth: Math.sin(a) };
}

// Direction 3D (azimut + élévation) projetée à l'écran.
export function dir3(f, az, elev) {
  const a = ((f + az) * Math.PI) / 180, e = (elev * Math.PI) / 180;
  return {
    x: Math.cos(a) * Math.cos(e),
    y: Math.sin(a) * Math.cos(e) * SQ - Math.sin(e),
    depth: Math.sin(a) * Math.cos(e),
  };
}
