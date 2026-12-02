// Objets tenus dans la main libre. r.offDepth > 0 : côté caméra (on voit la face).
export const OFFHANDS = {
  shield(art, r) {
    const p = r.pal, h = r.offHand, front = r.offDepth > -0.1;
    const x0 = Math.round(h.x) - 2, y0 = Math.round(h.y) - 3;
    const widths = [5, 5, 5, 5, 3, 1];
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
      art.vline(x0 + 2, y0 + 1, y0 + 3, p.shieldEmblem);
      art.hline(x0 + 1, x0 + 3, y0 + 2, p.shieldEmblem);
    }
  },
};
