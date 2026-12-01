import { DIR } from '../../../core/dirs.js';

const INK = '#1a1320';

// ---------- Heaume de chevalier ----------
function greathelm(art, r) {
  const p = r.pal, t = r.headTop, wave = r.pose.wave ? 1 : 0;
  if (r.d === DIR.RIGHT) {
    const x0 = 13 + r.lean;
    for (let y = 0; y < 8; y++) {
      for (let x = 0; x < 7; x++) {
        if (y === 0 && (x === 0 || x === 6)) continue;
        let c = p.armor;
        if (x === 0 || y === 7) c = p.armorShade;
        else if (y <= 2 && x >= 1 && x <= 3) c = p.armorLight;
        art.set(x0 + x, t + y, c);
      }
    }
    art.hline(x0 + 3, x0 + 6, t + 4, INK);       // fente de vision
    art.set(x0 + 5, t + 6, INK);                 // trou de respiration
    art.vline(x0 + 6, t + 1, t + 3, p.armorShade);
    // plumet qui flotte vers l'arrière
    art.hline(x0 + 1, x0 + 4, t - 1, p.plume);
    art.hline(x0 - 1 - wave, x0 + 3, t - 2, p.plume);
    art.hline(x0 - 2 - wave, x0, t - 1 + wave, p.plumeShade);
    art.set(x0 + 2, t - 3, p.plume);
  } else {
    const x0 = 12;
    for (let y = 0; y < 8; y++) {
      for (let x = 0; x < 8; x++) {
        if (y === 0 && (x === 0 || x === 7)) continue;
        let c = p.armor;
        if (x === 7 || y === 7) c = p.armorShade;
        else if (x === 0 && y > 0 && y < 6) c = p.armorLight;
        else if ((x === 3 || x === 4) && y >= 1 && y <= 3) c = p.armorLight;
        art.set(x0 + x, t + y, c);
      }
    }
    if (r.d === DIR.DOWN) {
      art.hline(x0 + 1, x0 + 6, t + 4, INK);
      art.set(x0 + 2, t + 6, INK);
      art.set(x0 + 5, t + 6, INK);
      art.vline(x0 + 3, t + 5, t + 6, p.armorShade);
      art.vline(x0 + 4, t + 5, t + 6, p.armorShade);
    } else {
      art.hline(x0 + 1, x0 + 6, t + 5, p.armorShade);
    }
    // plumet
    art.rect(15, t - 2, 2, 2, p.plume);
    art.set(15 + wave, t - 3, p.plume);
    art.set(16 + wave, t - 3, p.plumeShade);
    art.set(17, t - 1 - wave, p.plumeShade);
  }
}

// ---------- Kabuto de samouraï ----------
function kabuto(art, r) {
  const p = r.pal, t = r.headTop;
  const laceRow = (x0, x1, y, i) => {
    art.hline(x0, x1, y, i % 2 ? p.armorShade : p.armor);
    if (!(i % 2)) for (let x = x0 + 1; x < x1; x += 3) art.set(x, y, p.lace);
  };
  if (r.d === DIR.RIGHT) {
    const x0 = 13 + r.lean;
    // visage
    art.rect(x0 + 3, t + 2, 4, 5, p.skin);
    art.set(x0 + 3, t + 2, p.skinShade);
    art.set(x0 + 5, t + 3, INK);
    // menpo (masque)
    art.rect(x0 + 4, t + 5, 3, 2, p.armorDark);
    art.set(x0 + 6, t + 5, p.armor);
    // shikoro (protège-nuque) qui s'évase vers l'arrière
    for (let i = 0; i < 4; i++) laceRow(x0 - (i >= 2 ? 1 : 0), x0 + 2, t + 3 + i, i);
    // bol du casque
    art.hline(x0 + 1, x0 + 5, t, p.helmLight);
    art.hline(x0, x0 + 6, t + 1, p.helm);
    art.hline(x0, x0 + 7, t + 2, p.helm);
    art.set(x0 + 2, t + 1, p.helmLight);
    // fukigaeshi
    art.vline(x0 + 3, t + 2, t + 3, p.armor);
    // kuwagata (cornes dorées)
    art.set(x0 + 5, t - 1, p.trim);
    art.set(x0 + 6, t - 2, p.trim);
    art.set(x0 + 7, t - 3, p.trim);
    art.set(x0 + 4, t - 1, p.trim);
    art.set(x0 + 4, t - 2, p.trim);
  } else {
    if (r.d === DIR.DOWN) {
      art.rect(13, t + 3, 6, 5, p.skin);
      art.hline(13, 18, t + 3, p.skinShade);
      art.set(14, t + 4, INK);
      art.set(17, t + 4, INK);
      art.rect(13, t + 6, 6, 2, p.armorDark);
      art.hline(14, 17, t + 6, p.armorShade);
      for (let i = 0; i < 4; i++) {
        const c = i % 2 ? p.armorShade : p.armor;
        art.hline(11 - (i >= 2 ? 1 : 0), 12, t + 3 + i, c);
        art.hline(19, 20 + (i >= 2 ? 1 : 0), t + 3 + i, c);
      }
    } else {
      for (let i = 0; i < 5; i++) laceRow(11 - (i >= 3 ? 1 : 0), 20 + (i >= 3 ? 1 : 0), t + 3 + i, i);
    }
    // bol
    art.hline(13, 18, t, p.helmLight);
    art.hline(12, 19, t + 1, p.helm);
    art.hline(11, 20, t + 2, p.helm);
    art.set(14, t + 1, p.helmLight);
    art.set(17, t + 1, p.helmLight);
    art.set(10, t + 2, p.armor);
    art.set(21, t + 2, p.armor);
    // kuwagata
    art.hline(15, 16, t - 1, p.trim);
    art.set(13, t - 1, p.trim); art.set(12, t - 2, p.trim); art.set(12, t - 3, p.trim); art.set(11, t - 4, p.trim);
    art.set(18, t - 1, p.trim); art.set(19, t - 2, p.trim); art.set(19, t - 3, p.trim); art.set(20, t - 4, p.trim);
  }
}

export const HEADS = { greathelm, kabuto };
