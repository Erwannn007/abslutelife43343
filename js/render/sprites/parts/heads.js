import { DIR } from '../../../core/dirs.js';

// Têtes vues de dessus (3/4) : on voit surtout le sommet du casque,
// le visage n'occupe que le bas de la tête.
const INK = '#1a1320';
const SHINE = '#ffffff';

// Silhouette ronde de la tête (9 lignes) : [xDébut, xFin] par ligne.
const DOME = [[14, 17], [13, 18], [12, 19], [12, 19], [12, 19], [12, 19], [12, 19], [12, 19], [13, 18]];

// ---------- Heaume de chevalier ----------
function greathelm(art, r) {
  const p = r.pal, t = r.headTop, wave = r.pose.wave ? 1 : 0;
  const side = r.d === DIR.RIGHT;
  DOME.forEach(([a, b], y) => {
    for (let x = a; x <= b; x++) {
      let c = p.armor;
      if (y <= 4) c = (side ? x >= 13 && x <= 16 : x >= 14 && x <= 17) ? p.armorLight : p.armor; // dessus éclairé
      if (y === 0) c = p.armorLight;
      if (y >= 3 && x === b) c = p.armorShade;
      if (y >= 3 && x === a) c = side ? p.armorShade : p.armor;
      if (y === 8) c = p.armorShade;
      art.set(x, t + y, c);
    }
  });
  if (side) {
    art.set(14, t + 1, SHINE);
    art.hline(16, 19, t + 6, INK);     // fente du heaume, côté visage
    art.set(18, t + 7, INK);
    // plumet qui traîne vers l'arrière
    art.hline(12 - wave, 15, t - 1, p.plume);
    art.hline(10 - wave, 13, t, p.plume);
    art.hline(9 - wave, 11, t + 1, p.plumeShade);
    return;
  }
  art.set(15, t + 1, SHINE);
  if (r.d === DIR.DOWN) {
    art.hline(13, 18, t + 6, INK);
    art.set(14, t + 7, INK);
    art.set(17, t + 7, INK);
    art.hline(15, 16, t + 7, p.armorShade);
    // plumet derrière la tête (vers le haut de l'écran)
    art.rect(15, t - 2, 2, 3, p.plume);
    art.set(15 + wave, t - 3, p.plumeShade);
  } else {
    art.hline(13, 18, t + 6, p.armorShade);
    // de dos : le plumet retombe sur le sommet du casque
    art.rect(15, t - 1, 2, 5, p.plume);
    art.vline(16, t + 1, t + 3, p.plumeShade);
    art.set(15 + wave, t + 4, p.plumeShade);
  }
}

// ---------- Kabuto de samouraï ----------
function kabuto(art, r) {
  const p = r.pal, t = r.headTop;
  const plate = (x0, x1, y, i) => {
    art.hline(x0, x1, y, i % 2 ? p.armorShade : p.armor);
    if (!(i % 2)) for (let x = x0 + 1; x < x1; x += 3) art.set(x, y, p.lace);
  };
  const bowl = (x0, x1) => {
    art.hline(14, 17, t, p.helmLight);
    art.hline(13, 18, t + 1, p.helm);
    art.hline(12, 19, t + 2, p.helm);
    art.hline(12, 19, t + 3, p.helm);
    art.hline(x0, x1, t + 4, p.armor); // bord rouge
    art.set(14, t + 1, p.helmLight);
    art.set(15, t + 2, p.helmLight);
  };

  if (r.d === DIR.RIGHT) {
    for (let i = 0; i < 4; i++) plate(i >= 2 ? 10 : 11, 14, t + 5 + i, i); // shikoro (nuque)
    art.rect(15, t + 5, 5, 4, p.skin);
    art.hline(15, 19, t + 5, p.skinShade);
    art.set(18, t + 6, INK);
    art.rect(17, t + 7, 3, 2, p.armorDark);
    bowl(12, 20);
    art.set(16, t + 4, p.armorLight);
    art.set(17, t, p.trim); art.set(18, t - 1, p.trim); art.set(19, t - 2, p.trim); art.set(20, t - 3, p.trim);
    art.set(16, t, p.trim); art.set(16, t - 1, p.trim);
    return;
  }

  if (r.d === DIR.DOWN) {
    for (let i = 0; i < 4; i++) {
      const c = i % 2 ? p.armorShade : p.armor;
      art.hline(i >= 2 ? 10 : 11, 12, t + 5 + i, c);
      art.hline(19, i >= 2 ? 21 : 20, t + 5 + i, c);
    }
    art.rect(13, t + 5, 6, 4, p.skin);
    art.hline(13, 18, t + 5, p.skinShade);
    art.set(14, t + 6, INK);
    art.set(17, t + 6, INK);
    art.rect(13, t + 7, 6, 2, p.armorDark);
    art.hline(14, 17, t + 7, p.armorShade);
    bowl(11, 20);
    art.set(10, t + 4, p.armorLight);
    art.set(21, t + 4, p.armorLight);
    art.hline(15, 16, t - 1, p.trim);
    art.set(13, t, p.trim); art.set(12, t - 1, p.trim); art.set(12, t - 2, p.trim); art.set(11, t - 3, p.trim);
    art.set(18, t, p.trim); art.set(19, t - 1, p.trim); art.set(19, t - 2, p.trim); art.set(20, t - 3, p.trim);
  } else {
    for (let i = 0; i < 4; i++) plate(i >= 2 ? 10 : 11, i >= 2 ? 21 : 20, t + 5 + i, i);
    bowl(11, 20);
    art.set(15, t + 1, p.trim); // tehen (rivet du sommet)
    art.set(12, t - 1, p.trim); art.set(12, t - 2, p.trim); art.set(11, t - 3, p.trim);
    art.set(19, t - 1, p.trim); art.set(19, t - 2, p.trim); art.set(20, t - 3, p.trim);
  }
}

export const HEADS = { greathelm, kabuto };
