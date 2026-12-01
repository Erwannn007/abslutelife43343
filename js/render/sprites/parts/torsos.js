import { DIR } from '../../../core/dirs.js';

// ---------- Armure + tabard (chevalier) ----------
function tabard(art, r) {
  const p = r.pal, t = r.torsoTop;
  if (r.d === DIR.RIGHT) {
    const x0 = 14 + r.lean;
    art.rect(x0, t, 5, 7, p.armor);
    art.vline(x0, t, t + 6, p.armorShade);
    art.rect(x0 + 1, t + 1, 4, 8, p.tabard);
    art.vline(x0 + 1, t + 1, t + 8, p.tabardShade);
    art.vline(x0 + 3, t + 2, t + 4, p.trim);
    art.hline(x0 + 2, x0 + 4, t + 3, p.trim);
    art.hline(x0, x0 + 4, t + 5, p.belt);
    art.hline(x0 + 1, x0 + 3, t, p.armorLight);
  } else if (r.d === DIR.DOWN) {
    art.rect(12, t, 8, 7, p.armor);
    art.vline(19, t, t + 6, p.armorShade);
    art.rect(14, t + 1, 4, 8, p.tabard);
    art.vline(17, t + 1, t + 8, p.tabardShade);
    art.vline(15, t + 2, t + 4, p.trim);
    art.vline(16, t + 2, t + 4, p.trim);
    art.hline(14, 17, t + 3, p.trim);
    art.hline(12, 19, t + 5, p.belt);
    art.hline(15, 16, t + 5, p.trim);
    art.rect(11, t, 2, 2, p.armorLight);
    art.rect(19, t, 2, 2, p.armorLight);
    art.set(20, t + 1, p.armorShade);
  } else {
    // dos : cape
    art.rect(12, t, 8, 10, p.tabard);
    art.vline(14, t + 2, t + 9, p.tabardShade);
    art.vline(17, t + 2, t + 9, p.tabardShade);
    art.hline(12, 19, t + 9, p.tabardShade);
    art.hline(13, 18, t, p.trim);
    art.rect(11, t, 2, 2, p.armorLight);
    art.rect(19, t, 2, 2, p.armorLight);
  }
}

// ---------- Armure lamellaire (samouraï) ----------
function lamellar(art, r) {
  const p = r.pal, t = r.torsoTop;
  const row = (x0, x1, y, i) => {
    art.hline(x0, x1, y, i % 2 ? p.armorShade : p.armor);
    if (!(i % 2)) for (let x = x0 + 1; x < x1; x += 3) art.set(x, y, p.lace);
  };
  if (r.d === DIR.RIGHT) {
    const x0 = 14 + r.lean;
    for (let i = 0; i < 5; i++) row(x0, x0 + 4, t + i, i);
    art.hline(x0, x0 + 4, t + 5, p.obi);
    for (let i = 0; i < 3; i++) {
      row(x0 - 1, x0 + 5, t + 6 + i, i);
      art.set(x0 + 2, t + 6 + i, p.armorDark);
    }
    for (let i = 0; i < 4; i++) art.hline(x0 + 1, x0 + 3, t + i, i % 2 ? p.armorShade : p.armorLight);
  } else {
    for (let i = 0; i < 5; i++) row(12, 19, t + i, i);
    art.hline(12, 19, t + 5, p.obi);
    for (let i = 0; i < 3; i++) {
      row(11, 20, t + 6 + i, i);
      art.set(13, t + 6 + i, p.armorDark);
      art.set(18, t + 6 + i, p.armorDark);
      if (r.d === DIR.DOWN) art.set(15, t + 6 + i, p.armorDark);
    }
    for (let i = 0; i < 4; i++) {
      const c = i % 2 ? p.armorShade : p.armorLight;
      art.hline(10, 11, t + i, c);
      art.hline(20, 21, t + i, c);
    }
    if (r.d === DIR.UP) { art.hline(15, 16, t + 2, p.trim); art.set(14, t + 3, p.trim); art.set(17, t + 3, p.trim); }
  }
}

export const TORSOS = { tabard, lamellar };
