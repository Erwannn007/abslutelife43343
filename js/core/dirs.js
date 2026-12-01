// Directions d'affichage des sprites (vue 3/4). LEFT est un miroir de RIGHT.
export const DIR = { DOWN: 0, UP: 1, RIGHT: 2, LEFT: 3 };
export const DIR_LIST = [DIR.DOWN, DIR.UP, DIR.RIGHT, DIR.LEFT];

export function dirFromVector(dx, dy) {
  if (Math.abs(dx) > Math.abs(dy) * 0.85) return dx > 0 ? DIR.RIGHT : DIR.LEFT;
  return dy > 0 ? DIR.DOWN : DIR.UP;
}
