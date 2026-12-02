// Armes : une lame dessinée depuis la main le long d'une direction projetée
// (raccourcie quand elle pointe vers la caméra ou s'en éloigne).
function drawBlade(art, h, dir, s) {
  const ux = dir.x, uy = dir.y, len = Math.hypot(ux, uy) || 0.001;
  const px = -uy / len, py = ux / len;
  const c = s.colors;
  for (let i = 1; i <= s.grip; i++) art.set(h.x - ux * i, h.y - uy * i, c.grip);
  art.set(h.x - ux * (s.grip + 1), h.y - uy * (s.grip + 1), c.pommel);
  for (let j = -s.guard; j <= s.guard; j++) art.set(h.x + ux + px * j, h.y + uy + py * j, c.guard);
  for (let i = 2; i <= s.length; i++) {
    const t = i / s.length, bend = s.curve * t * t;
    const x = h.x + ux * i - px * bend, y = h.y + uy * i - py * bend;
    art.set(x, y, i === s.length ? c.tip : c.blade);
    if (s.width > 1 && i < s.length - 1) art.set(x + px, y + py, c.edge);
  }
}

function weapon(spec) {
  return { ...spec, draw: (art, hand, dir) => drawBlade(art, hand, dir, spec) };
}

export const WEAPONS = {
  longsword: weapon({
    length: 10, grip: 2, guard: 1, width: 2, curve: 0,
    colors: { blade: '#e3e8f1', edge: '#9aa3b5', tip: '#ffffff', grip: '#5b3a24', guard: '#d9ad3c', pommel: '#d9ad3c' },
  }),
  katana: weapon({
    length: 11, grip: 3, guard: 1, width: 1, curve: 1.3,
    colors: { blade: '#f0f3f8', edge: '#aab3c4', tip: '#ffffff', grip: '#2a2430', guard: '#c9a23a', pommel: '#c9a23a' },
  }),
};
