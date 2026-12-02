// Projection isométrique 2:1 (même que BRAINLESS) : tuile = losange 32x16.
// Coordonnées monde en tuiles (x, y), écran en pixels de jeu.
export const TILE_W = 32, TILE_H = 16;

export function toIso(x, y) {
  return { x: (x - y) * 16, y: (x + y) * 8 };
}

export function fromIso(sx, sy) {
  return { x: (sx / 16 + sy / 8) / 2, y: (sy / 8 - sx / 16) / 2 };
}

// Direction 0..7 du sprite (dirFacing de BRAINLESS : k * 45°, k = 2 = face caméra)
// à partir d'un déplacement monde.
export function dir8(dx, dy) {
  const right = dx - dy, toward = dx + dy;
  const a = Math.atan2(toward, right);
  return ((Math.round(a / (Math.PI / 4)) % 8) + 8) % 8;
}

export function dirFacing(k) {
  const a = (k * Math.PI) / 4;
  return [Math.cos(a), Math.sin(a)];
}

// Ligne r du losange (0..15) : de 14-2r à 17+2r.
export function rowSpan(r) {
  const rr = r < 8 ? r : 15 - r;
  return [14 - 2 * rr, 17 + 2 * rr];
}
