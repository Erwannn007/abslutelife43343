// Bras de 2 pixels d'épaisseur de l'épaule à la main.
export function drawLimb(art, a, b, color, handColor) {
  const vertical = Math.abs(b.y - a.y) >= Math.abs(b.x - a.x);
  art.line(a.x, a.y, b.x, b.y, color);
  if (vertical) art.line(a.x + 1, a.y, b.x + 1, b.y, color);
  else art.line(a.x, a.y + 1, b.x, b.y + 1, color);
  art.set(b.x, b.y, handColor);
  if (vertical) art.set(b.x + 1, b.y, handColor);
  else art.set(b.x, b.y + 1, handColor);
}
