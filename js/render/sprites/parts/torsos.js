import { DIR } from '../../../core/dirs.js';

// Torses courts vus de dessus : les épaules (dessus éclairé) dominent.

// ---------- Armure + tabard (chevalier) ----------
function tabard(art, r) {
  const p = r.pal, t = r.torsoTop;
  if (r.d === DIR.RIGHT) {
    art.rect(13, t + 1, 6, 5, p.armor);
    art.vline(13, t + 1, t + 5, p.armorShade);
    art.rect(16, t + 1, 3, 6, p.tabard);
    art.vline(16, t + 1, t + 6, p.tabardShade);
    art.vline(17, t + 2, t + 4, p.trim);
    art.hline(16, 18, t + 3, p.trim);
    art.hline(13, 18, t + 5, p.belt);
    art.rect(14, t, 4, 2, p.armorLight);
    art.hline(14, 17, t + 1, p.armor);
    return;
  }
  art.rect(12, t + 1, 8, 5, p.armor);
  art.vline(19, t + 1, t + 5, p.armorShade);
  if (r.d === DIR.DOWN) {
    art.rect(14, t + 1, 4, 6, p.tabard);
    art.vline(17, t + 1, t + 6, p.tabardShade);
    art.rect(15, t + 2, 2, 3, p.trim);
    art.hline(14, 17, t + 3, p.trim);
    art.hline(12, 19, t + 5, p.belt);
    art.hline(15, 16, t + 5, p.trim);
  } else {
    art.rect(12, t + 1, 8, 7, p.tabard);       // cape
    art.vline(14, t + 2, t + 7, p.tabardShade);
    art.vline(17, t + 2, t + 7, p.tabardShade);
    art.hline(12, 19, t + 7, p.tabardShade);
    art.hline(13, 18, t + 1, p.trim);
  }
  // spalières vues de dessus
  art.rect(11, t, 3, 2, p.armorLight);
  art.rect(18, t, 3, 2, p.armorLight);
  art.hline(11, 13, t + 1, p.armor);
  art.hline(18, 20, t + 1, p.armorShade);
}

// ---------- Armure lamellaire (samouraï) ----------
function lamellar(art, r) {
  const p = r.pal, t = r.torsoTop;
  const row = (x0, x1, y, i) => {
    art.hline(x0, x1, y, i % 2 ? p.armorShade : p.armor);
    if (!(i % 2)) for (let x = x0 + 1; x < x1; x += 3) art.set(x, y, p.lace);
  };
  if (r.d === DIR.RIGHT) {
    for (let i = 0; i < 3; i++) row(13, 18, t + 1 + i, i);
    art.hline(13, 18, t + 4, p.obi);
    for (let i = 0; i < 2; i++) { row(12, 19, t + 5 + i, i); art.set(15, t + 5 + i, p.armorDark); }
    for (let i = 0; i < 3; i++) art.hline(14, 17, t + i, i % 2 ? p.armor : p.armorLight); // sode
    return;
  }
  for (let i = 0; i < 3; i++) row(12, 19, t + 1 + i, i);
  art.hline(12, 19, t + 4, p.obi);
  for (let i = 0; i < 2; i++) {
    row(11, 20, t + 5 + i, i);
    art.set(13, t + 5 + i, p.armorDark);
    art.set(18, t + 5 + i, p.armorDark);
  }
  // sode : grandes plaques d'épaules vues de dessus
  for (let i = 0; i < 3; i++) {
    const c = i % 2 ? p.armor : p.armorLight;
    art.hline(10, 13, t + i, c);
    art.hline(18, 21, t + i, c);
    if (!(i % 2)) { art.set(11, t + i, p.lace); art.set(20, t + i, p.lace); }
  }
  if (r.d === DIR.UP) { art.hline(15, 16, t + 2, p.trim); art.set(14, t + 3, p.trim); art.set(17, t + 3, p.trim); }
}

export const TORSOS = { tabard, lamellar };
