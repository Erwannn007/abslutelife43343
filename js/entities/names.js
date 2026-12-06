import { pick } from '../core/rng.js';

// Noms des lieux, des royaumes et des clans, par peuple. Un nom = syllabes tirées au sort,
// pour que chaque monde ait sa propre géographie.
const SYL = {
  knight: { a: ['Bel', 'Mont', 'Roc', 'Clair', 'Haut', 'Val', 'Fort', 'Bois', 'Pré', 'Gué', 'Saint-', 'Beau'], b: ['ville', 'mont', 'fort', 'castel', 'bourg', 'lieu', 'marais', 'champ', 'court', 'val', 'roche'] },
  samurai: { a: ['Kawa', 'Yama', 'Taka', 'Matsu', 'Kiri', 'Hana', 'Kuro', 'Shira', 'Aka', 'Tsuki', 'Mori', 'Ishi'], b: ['mura', 'zawa', 'hara', 'saki', 'oka', 'shima', 'no', 'gawa', 'yama', 'da'] },
  goblin: { a: ['Krik', 'Grot', 'Snag', 'Mog', 'Zib', 'Rat', 'Gnar', 'Skab', 'Pus', 'Grub', 'Nok'], b: ['trou', 'fosse', 'crasse', 'tanière', 'bouge', 'terrier', 'cloaque', 'bourbier'] },
  orc: { a: ['Gor', 'Mor', 'Uruk', 'Drak', 'Grom', 'Thrak', 'Kar', 'Bol', 'Zug', 'Ash'], b: ['gash', 'nar', 'thul', 'krag', 'mok', 'dur', 'gor', 'bak', 'rok'] },
  roman: { a: ['Aqu', 'Val', 'Cast', 'Nov', 'Port', 'Aug', 'Flav', 'Luc', 'Tib', 'Sabin', 'Ost', 'Vind'], b: ['ae', 'ium', 'um', 'a', 'ona', 'entum', 'inum', 'ia', 'acum', 'ella'] },
  ottoman: { a: ['Kara', 'Ak', 'Yeni', 'Eski', 'Kızıl', 'Demir', 'Altın', 'Gök', 'Sarı', 'Bey', 'Taş', 'Su'], b: ['köy', 'hisar', 'kale', 'pazar', 'dere', 'tepe', 'şehir', 'su', 'abad', 'ova'] },
  viking: { a: ['Kat', 'Hed', 'Bir', 'Trond', 'Sig', 'Ulf', 'Hral', 'Skag', 'Rav', 'Jor', 'Fjal', 'Ask'], b: ['heim', 'vik', 'by', 'gard', 'fjord', 'holm', 'stad', 'nes', 'havn', 'dal'] },
  elf: { a: ['Lor', 'Ith', 'Ael', 'Sil', 'Cal', 'Mir', 'Eld', 'Thal', 'Nim', 'Gal', 'Lin', 'Fae'], b: ['ëa', 'ondë', 'adel', 'iel', 'oria', 'anor', 'ion', 'arwë', 'eth', 'ilmë'] },
  dwarf: { a: ['Khaz', 'Kar', 'Dur', 'Bar', 'Gund', 'Thor', 'Zir', 'Ere', 'Mor', 'Grim', 'Bal', 'Hel'], b: ['-Dûm', 'ak-Zâr', 'bad', 'grim', 'hold', 'dar', 'forge', 'rak', 'mund', 'barazh'] },
  lizard: { a: ['Tla', 'Xo', 'Itz', 'Quet', 'Ssa', 'Hex', 'Zla', 'Ko', 'Tez', 'Oxo'], b: ['tlan', 'pec', 'ssar', 'huac', 'cali', 'zotl', 'mixtli', 'tepec', 'qua'] },
  egypt: { a: ['Men', 'Tha', 'Ab', 'Hel', 'Kar', 'Sa', 'Den', 'Edf', 'Ak', 'Mem', 'Gi', 'Lou'], b: ['phis', 'bes', 'ydos', 'iopolis', 'nak', 'qqara', 'dera', 'ou', 'hetaton', 'za', 'xor'] },
  mongol: { a: ['Kara', 'Ulan', 'Khar', 'Bay', 'Tsag', 'Erd', 'Altan', 'Khu', 'Sel', 'Ong', 'Tol', 'Bor'], b: ['korum', 'baatar', 'khot', 'nuur', 'gol', 'khan', 'tal', 'ordu', 'balgas', 'tolgoi'] },
  undead: { a: ['Nécro', 'Os', 'Mort', 'Crâne', 'Cendre', 'Noir', 'Tombe', 'Ombre', 'Pâle', 'Sombre'], b: ['-Sépulcre', '-Fosse', '-Charnier', '-Linceul', '-Crypte', '-Ossuaire', '-Tertre', '-Glas'] },
  demon: { a: ['Mugen', 'Yami', 'Chi', 'Kage', 'Tsuki', 'Oni', 'Kuro', 'Yoru', 'Aka', 'Shi'], b: ['jo', 'yashiki', 'dera', 'kyo', 'machi', 'zaka', 'mori', 'bashi', 'ga-oka'] },
  insect: { a: ['Nid', 'Ruche', 'Termi', 'Chitine', 'Essaim', 'Dard', 'Mandi', 'Larve', 'Cocon', 'Elytre'], b: ['-Royal', '-Profond', '-Noir', '-Grouillant', '-Doré', '-Vert', '-Creux', '-Ancien'] },
  bear: { a: ['Ours', 'Pin', 'Givre', 'Mousse', 'Croc', 'Fougère', 'Écorce', 'Bruine', 'Cendre', 'Miel'], b: ['-Noir', '-Gris', '-Vieux', '-Profond', '-Haut', '-Sombre', '-Clair', '-Fort'] },
};
const PREFIX = { goblin: ['Le ', 'La '], bear: ['Val-', 'Combe-', 'Bois-'], undead: ['Val-', 'Mont-'], insect: ['Le ', 'La '] };
const KINGDOM = {
  knight: ['Royaume de ', 'Duché de ', 'Comté de '],
  samurai: ['Shogunat de ', 'Domaine de ', 'Clan de '],
  goblin: ['Horde de ', 'Bande de ', 'Engeance de '],
  orc: ['Horde de ', 'Clan de ', 'Empire de '],
  bear: ['Tribu de ', 'Clan de ', 'Peuple de '],
  roman: ['Empire de ', 'République de ', 'Province de '],
  ottoman: ['Sultanat de ', 'Empire de ', 'Beylicat de '],
  viking: ['Jarldom de ', 'Royaume de ', 'Terres de '],
  elf: ['Bosquet de ', 'Royaume sylvain de ', 'Forêt de '],
  dwarf: ['Royaume nain de ', 'Forteresse de ', 'Mines de '],
  lizard: ['Marais de ', 'Temple de ', 'Cité-État de '],
  egypt: ['Royaume de ', 'Empire de ', 'Nome de '],
  mongol: ['Khanat de ', 'Horde de ', 'Empire de '],
  undead: ['Nécropole de ', 'Légion de ', 'Royaume mort de '],
  demon: ['Château infini de ', 'Domaine de ', 'Lune de '],
  insect: ['Essaim de ', 'Fourmilière de ', 'Ruche de '],
};
const CLANS = {
  knight: ['Dubois', 'Lefort', 'Montaigu', 'Beaurivage', 'Valmont', 'Rochebrune', 'Delaunay', 'Hautecour', 'Ferrand', 'Blancmanteau'],
  samurai: ['Takeda', 'Minamoto', 'Shimazu', 'Date', 'Uesugi', 'Mori', 'Hojo', 'Ashikaga', 'Sanada', 'Ii'],
  goblin: ['Mange-Rat', 'Dent-Pourrie', 'Œil-Crevé', 'Nez-Long', 'Croc-Jaune', 'Pied-Bot', 'Grise-Oreille'],
  orc: ['Crâne-Fendu', 'Poing-Noir', 'Mâchoire-de-Fer', 'Croc-Sanglant', 'Hache-Rouge', 'Os-Brisé', 'Œil-de-Feu'],
  roman: ['Julius', 'Cornelius', 'Claudius', 'Flavius', 'Aurelius', 'Valerius', 'Fabius', 'Antonius', 'Aemilius', 'Septimius'],
  ottoman: ['Osmanoğlu', 'Köprülü', 'Çandarlı', 'Sokollu', 'Barbaros', 'Karamanoğlu', 'Evrenos', 'Mihaloğlu', 'Turahan', 'Kösem'],
  viking: ['Lodbrok', 'Ironside', 'Sans-Os', 'Barbe-Fourchue', 'Dent-Bleue', 'Aux-Belles-Mèches', 'Le-Rouge', 'Serpent-dans-l’Œil'],
  elf: ['Feuille-d’Argent', 'Chant-de-Lune', 'Ombre-Verte', 'Étoile-du-Soir', 'Arc-Long', 'Brise-d’Aube', 'Rosée-d’Or'],
  dwarf: ['Barbe-de-Fer', 'Bouclier-de-Chêne', 'Marteau-Rouge', 'Pied-de-Pierre', 'Poing-d’Or', 'Forge-Noire', 'Hache-Fendue'],
  lizard: ['Écaille-de-Jade', 'Croc-de-Boue', 'Œil-Fendu', 'Queue-Longue', 'Sang-Froid', 'Crête-Rouge', 'Langue-Fourchue'],
  egypt: ['Ramessides', 'Thoutmosides', 'Ptolémées', 'Fils-de-Rê', 'Maison d’Horus', 'Maison de Thot', 'Lignée d’Osiris'],
  mongol: ['Borjigin', 'Kiyad', 'Tayichiud', 'Jalayir', 'Merkit', 'Kereit', 'Naiman', 'Onggirat'],
  undead: ['Os-Blanchis', 'Linceul-Gris', 'Sans-Repos', 'Crâne-Fêlé', 'Tombe-Vide', 'Cendre-Froide', 'Œil-Vert'],
  demon: ['Kibutsuji', 'Lune-Rouge', 'Sang-Maudit', 'Croc-de-Nuit', 'Mille-Yeux', 'Lune-Brisée', 'Ombre-Pourpre'],
  insect: ['Chimère', 'Dard-Royal', 'Aile-de-Verre', 'Mandibule-Noire', 'Carapace-d’Or', 'Œil-Composé', 'Antenne-Longue'],
  bear: ['Griffe-de-Givre', 'Pelage-Gris', 'Patte-Lourde', 'Croc-de-Lune', 'Grand-Museau', 'Vieille-Écorce', 'Cœur-de-Pin'],
};

const used = new Set();
export function resetNames() { used.clear(); }
// noms de lieux déjà pris (après un chargement)
export function useName(n) { if (n) used.add(n); }

export function placeName(people) {
  const s = SYL[people] || SYL.knight;
  for (let i = 0; i < 20; i++) {
    let n = pick(s.a) + pick(s.b);
    if (PREFIX[people] && Math.random() < 0.4) n = pick(PREFIX[people]) + n;
    n = n.charAt(0).toUpperCase() + n.slice(1);
    if (!used.has(n)) { used.add(n); return n; }
  }
  return pick(s.a) + pick(s.b);
}

export function kingdomName(people, place) {
  const p = pick(KINGDOM[people] || KINGDOM.knight);
  return /^[AEIOUÉÈYH]/i.test(place) && p.endsWith('de ') ? p.slice(0, -3) + "d'" + place : p + place;
}

export const clanName = (people) => pick(CLANS[people] || CLANS.knight);

// Couleurs des royaumes : distinctes entre elles, saturées sans être fluo.
export const KINGDOM_COLORS = [
  ['#4a7be0', '#14213c', '#2a4474', '#3d62a0', '#5d88c8'],
  ['#e0443a', '#3a0a10', '#8a1626', '#c42838', '#ec5a5e'],
  ['#9cd23a', '#1e2a08', '#3e5a10', '#6a8c1e', '#9cc54a'],
  ['#e08a2a', '#2a1206', '#5a2a0e', '#8a4a1a', '#b8742c'],
  ['#5ac8c8', '#0e2a2c', '#1e5a5e', '#2e8288', '#5ab4b8'],
  ['#b45ad8', '#24102e', '#4a2060', '#7036a0', '#a060cc'],
  ['#f0d040', '#3a2c06', '#6b4a10', '#b0851e', '#e0b23a'],
  ['#e868a8', '#3a0c24', '#6e1e48', '#a83c78', '#e070a8'],
  ['#f4f0e4', '#3a3830', '#6e6a5c', '#aaa494', '#e6e0d0'],
  ['#3ab070', '#08281a', '#145234', '#227a4e', '#40a870'],
  ['#8a5a3a', '#1e120a', '#3e2614', '#62402a', '#8a5e40'],
  ['#4ad0f0', '#082a36', '#14506a', '#2280a0', '#48b4d8'],
];
