// Registre des types d'unités. Ajouter une unité = ajouter une entrée :
//  - model  : modèle 3D des soldats (render/models/*) avec ses apparences par niveau (looks)
//  - civ    : modèle (et culture) des villageois de ce peuple
//  - stats  : stats de base au niveau 1 (distances en tuiles)
//  - levels : titre et coups disponibles pour chaque niveau (systems/moves.js)
//  - names / namesF : prénoms tirés au hasard (hommes / femmes)
// Elle apparaît automatiquement dans la barre d'outils et le HUD.

// Expérience totale pour atteindre chaque niveau.
export const LEVEL_XP = [0, 60, 160, 320, 560, 900, 1350, 1950];
export const MAX_LEVEL = 8;

// Gains de stats par niveau (index = niveau - 1).
export const LEVEL_BONUS = {
  hp:     [1, 1.2, 1.45, 1.75, 2.1, 2.5, 3, 3.6],
  damage: [1, 1.15, 1.35, 1.6, 1.9, 2.2, 2.6, 3.1],
  armor:  [0, 1, 2, 3, 5, 6, 8, 10],
  speed:  [1, 1.03, 1.06, 1.1, 1.15, 1.18, 1.22, 1.26],
  cooldown: [1, 0.95, 0.9, 0.85, 0.8, 0.77, 0.74, 0.7],
};

export const UNIT_TYPES = {
  knight: {
    id: 'knight', riders: true,
    name: 'Chevalier',
    plural: 'Chevaliers',
    faction: 'kingdom',
    model: 'knight',
    civ: { model: 'villager', culture: 'west' }, // villageois de ce peuple
    stats: { hp: 110, armor: 2, damage: [11, 16], range: 0.75, cooldown: 1.15, speed: 1.35, block: 0.2, dodge: 0, mass: 1.3 },
    levels: [
      { title: 'Écuyer', moves: ['slash'] },
      { title: "Homme d'armes", moves: ['slash', 'slash2'] },
      { title: 'Chevalier', moves: ['slash', 'slash2', 'combo'] },
      { title: "Chevalier d'élite", moves: ['slash', 'slash2', 'combo', 'spin'] },
      { title: 'Paladin', moves: ['slash', 'slash2', 'combo', 'spin', 'smite'] },
      { title: 'Seigneur de guerre', moves: ['slash', 'slash2', 'combo', 'spin', 'smite', 'charge'] },
      { title: 'Champion royal', moves: ['slash', 'slash2', 'combo', 'spin', 'smite', 'charge', 'rally'] },
      { title: 'Roi légendaire', moves: ['slash', 'slash2', 'combo', 'spin', 'charge', 'rally', 'judgement'] },
    ],
    names: ['Gauvain', 'Perceval', 'Lancelot', 'Tristan', 'Bohort', 'Yvain', 'Galaad', 'Roland', 'Godefroy', 'Baudouin',
      'Thibaut', 'Amaury', 'Enguerrand', 'Hugues', 'Raoul', 'Bertrand', 'Geoffroy', 'Aymeric', 'Olivier', 'Arnaud'],
    namesF: ['Guenièvre', 'Iseult', 'Viviane', 'Morgane', 'Aliénor', 'Blanche', 'Mélisende', 'Ysolde', 'Enide', 'Laudine', 'Clarisse', 'Béatrix', 'Ermengarde', 'Jehanne', 'Aude', 'Héloïse'],
  },

  samurai: {
    id: 'samurai', riders: true,
    name: 'Samouraï',
    plural: 'Samouraïs',
    faction: 'shogunate',
    model: 'samurai',
    civ: { model: 'villager', culture: 'east' }, // villageois de ce peuple
    stats: { hp: 90, armor: 1, damage: [14, 20], range: 0.85, cooldown: 0.9, speed: 1.75, block: 0, dodge: 0.16, mass: 1 },
    levels: [
      { title: 'Ashigaru', moves: ['slash'] },
      { title: 'Samouraï', moves: ['slash', 'slash2'] },
      { title: "Samouraï d'honneur", moves: ['slash', 'slash2', 'combo'] },
      { title: 'Hatamoto', moves: ['slash', 'slash2', 'combo', 'spin'] },
      { title: 'Daimyo', moves: ['slash', 'slash2', 'combo', 'spin', 'iai'] },
      { title: 'Shogun', moves: ['slash', 'slash2', 'combo', 'spin', 'iai', 'flurry'] },
      { title: 'Kensei', moves: ['slash', 'slash2', 'combo', 'iai', 'flurry', 'tempest'] },
      { title: 'Oni', moves: ['slash', 'slash2', 'combo', 'iai', 'flurry', 'tempest', 'oni'] },
    ],
    names: ['Musashi', 'Kenshin', 'Masamune', 'Yukimura', 'Tadakatsu', 'Hanzo', 'Shingen', 'Kojiro', 'Nobunaga', 'Ieyasu',
      'Hideyoshi', 'Kagetora', 'Munenori', 'Takeda', 'Ujiyasu', 'Motonari', 'Yoshitsune', 'Benkei', 'Ittosai', 'Sanada'],
    namesF: ['Tomoe', 'Nakano', 'Ginchiyo', 'Hangaku', 'Akemi', 'Sakura', 'Kaede', 'Yuki', 'Ayame', 'Chiyo', 'Hana', 'Masako', 'Ine', 'Rin', 'Tsubaki', 'Otsu'],
  },

  roman: {
    id: 'roman', riders: true,
    name: 'Légionnaire',
    plural: 'Romains',
    faction: 'rome',
    model: 'roman',
    civ: { model: 'villager', culture: 'rome' }, // villageois de ce peuple
    stats: { hp: 120, armor: 3, damage: [10, 15], range: 0.7, cooldown: 1.05, speed: 1.3, block: 0.32, dodge: 0, mass: 1.35 },
    levels: [
      { title: 'Tiro', moves: ['thrust'] },
      { title: 'Légionnaire', moves: ['thrust', 'bash'] },
      { title: 'Vétéran', moves: ['thrust', 'bash', 'combo'] },
      { title: 'Optio', moves: ['thrust', 'bash', 'combo', 'pilum'] },
      { title: 'Centurion', moves: ['thrust', 'bash', 'combo', 'pilum', 'testudo'] },
      { title: 'Tribun', moves: ['thrust', 'bash', 'combo', 'pilum', 'testudo', 'charge'] },
      { title: 'Légat', moves: ['thrust', 'bash', 'combo', 'pilum', 'testudo', 'charge', 'rally'] },
      { title: 'César', moves: ['thrust', 'bash', 'combo', 'pilum', 'testudo', 'charge', 'rally', 'imperium'] },
    ],
    names: ['Marcus', 'Gaius', 'Lucius', 'Titus', 'Quintus', 'Publius', 'Gnaeus', 'Decimus', 'Sextus', 'Aulus',
      'Tiberius', 'Servius', 'Maximus', 'Cassius', 'Brutus', 'Severus', 'Hadrianus', 'Agrippa', 'Scipio', 'Varro'],
    namesF: ['Julia', 'Livia', 'Cornelia', 'Claudia', 'Aurelia', 'Octavia', 'Valeria', 'Flavia', 'Agrippina', 'Lucretia', 'Portia', 'Antonia', 'Drusilla', 'Fulvia', 'Messalina', 'Tullia'],
  },

  ottoman: {
    id: 'ottoman', riders: true,
    name: 'Janissaire',
    plural: 'Ottomans',
    faction: 'ottomans',
    model: 'ottoman',
    civ: { model: 'villager', culture: 'ottoman' }, // villageois de ce peuple
    stats: { hp: 100, armor: 1, damage: [12, 18], range: 0.8, cooldown: 0.95, speed: 1.55, block: 0.05, dodge: 0.1, mass: 1.1 },
    levels: [
      { title: 'Azap', moves: ['kilij'] },
      { title: 'Janissaire', moves: ['kilij', 'slash2'] },
      { title: 'Sipahi', moves: ['kilij', 'slash2', 'combo'] },
      { title: 'Ağa', moves: ['kilij', 'slash2', 'combo', 'tufek'] },
      { title: 'Bey', moves: ['kilij', 'slash2', 'combo', 'tufek', 'spin'] },
      { title: 'Pacha', moves: ['kilij', 'slash2', 'combo', 'tufek', 'spin', 'mehter'] },
      { title: 'Grand Vizir', moves: ['kilij', 'slash2', 'combo', 'tufek', 'spin', 'mehter', 'volley'] },
      { title: 'Sultan', moves: ['kilij', 'slash2', 'combo', 'tufek', 'mehter', 'volley', 'conquest'] },
    ],
    names: ['Osman', 'Orhan', 'Murad', 'Bayezid', 'Mehmed', 'Selim', 'Süleyman', 'Ahmed', 'Mustafa', 'Ibrahim',
      'Kemal', 'Hayreddin', 'Turgut', 'Evrenos', 'Mahmud', 'Ali', 'Hasan', 'Yusuf', 'Kasım', 'Davud'],
    namesF: ['Hürrem', 'Mihrimah', 'Kösem', 'Nurbanu', 'Safiye', 'Hafsa', 'Gülbahar', 'Mahidevran', 'Turhan', 'Ayşe', 'Fatma', 'Zeynep', 'Leyla', 'Esma', 'Şah', 'Hatice'],
  },

  goblin: {
    id: 'goblin',
    name: 'Gobelin',
    plural: 'Gobelins',
    faction: 'goblins',
    model: 'goblin',
    civ: { model: 'goblin' }, // villageois de ce peuple
    stats: { hp: 55, armor: 0, damage: [7, 11], range: 0.65, cooldown: 0.7, speed: 2.1, block: 0, dodge: 0.25, mass: 0.6 },
    levels: [
      { title: 'Gobelin des cavernes', moves: ['stab'] },
      { title: 'Pillard', moves: ['stab', 'gash'] },
      { title: 'Lancier', moves: ['stab', 'gash', 'pounce'] },
      { title: 'Bombardier', moves: ['stab', 'gash', 'pounce', 'bomb'] },
      { title: 'Chef de bande', moves: ['stab', 'gash', 'pounce', 'bomb', 'frenzy'] },
      { title: 'Chaman', moves: ['stab', 'gash', 'pounce', 'bomb', 'frenzy', 'hex'] },
      { title: 'Seigneur gobelin', moves: ['stab', 'gash', 'pounce', 'frenzy', 'hex', 'shadowstep'] },
      { title: 'Roi gobelin', moves: ['stab', 'gash', 'pounce', 'frenzy', 'hex', 'shadowstep', 'barrage'] },
    ],
    names: ['Grizk', 'Snag', 'Nogg', 'Rikkit', 'Skrag', 'Zibb', 'Gnash', 'Krik', 'Moggle', 'Squee',
      'Blix', 'Gruk', 'Nib', 'Skulk', 'Twitch', 'Gobbo', 'Fizzik', 'Rattle', 'Snot', 'Grimble'],
    namesF: ['Snikka', 'Grizzla', 'Mog', 'Rikka', 'Zibba', 'Nettle', 'Skreeka', 'Gubba', 'Twixie', 'Blight', 'Quilla', 'Snipp', 'Vexa', 'Grubba', 'Fizza', 'Nix'],
  },

  orc: {
    id: 'orc',
    name: 'Orc',
    plural: 'Orcs',
    faction: 'orcs',
    model: 'orc',
    civ: { model: 'orc' }, // villageois de ce peuple
    stats: { hp: 150, armor: 2, damage: [15, 22], range: 0.9, cooldown: 1.3, speed: 1.2, block: 0, dodge: 0, mass: 1.7 },
    levels: [
      { title: 'Grunt', moves: ['smash'] },
      { title: 'Brute', moves: ['smash', 'sweep'] },
      { title: 'Guerrier orc', moves: ['smash', 'sweep', 'cleave'] },
      { title: 'Berserker', moves: ['smash', 'sweep', 'cleave', 'warcry'] },
      { title: 'Chef de guerre', moves: ['smash', 'sweep', 'cleave', 'warcry', 'stomp'] },
      { title: 'Écorcheur', moves: ['smash', 'sweep', 'cleave', 'warcry', 'stomp', 'axethrow'] },
      { title: 'Seigneur orc', moves: ['smash', 'sweep', 'cleave', 'warcry', 'stomp', 'axethrow', 'whirlwind'] },
      { title: 'Fléau', moves: ['smash', 'sweep', 'cleave', 'warcry', 'stomp', 'axethrow', 'whirlwind', 'rampage'] },
    ],
    names: ['Grommash', 'Urgal', 'Thrak', 'Mogdul', 'Karg', 'Uzgash', 'Brug', 'Gorbag', 'Narzug', 'Drakka',
      'Skarr', 'Ghor', 'Murk', 'Ruzgul', 'Krull', 'Azog', 'Bolgra', 'Trog', 'Zug', 'Orgrim'],
    namesF: ['Garona', 'Urzha', 'Shagra', 'Mogka', 'Draka', 'Grisha', 'Zugra', 'Ruka', 'Azka', 'Borga', 'Kargha', 'Nazgra', 'Ulka', 'Throgga', 'Vosha', 'Grima'],
  },

  bear: {
    id: 'bear',
    name: 'Homme-ours',
    plural: 'Hommes-ours',
    faction: 'bears',
    model: 'bear',
    civ: { model: 'bear' }, // villageois de ce peuple
    stats: { hp: 190, armor: 1, damage: [17, 25], range: 0.95, cooldown: 1.35, speed: 1.25, block: 0, dodge: 0, mass: 2.2 },
    levels: [
      { title: 'Ourson', moves: ['swipe'] },
      { title: 'Chasseur', moves: ['swipe', 'bite'] },
      { title: 'Guerrier ours', moves: ['swipe', 'bite', 'maul'] },
      { title: 'Berserker ours', moves: ['swipe', 'bite', 'maul', 'roar'] },
      { title: 'Gardien', moves: ['swipe', 'bite', 'maul', 'roar', 'slam'] },
      { title: 'Chaman ours', moves: ['swipe', 'bite', 'maul', 'roar', 'slam', 'gallop'] },
      { title: 'Ours de guerre', moves: ['swipe', 'bite', 'maul', 'roar', 'slam', 'gallop', 'rend'] },
      { title: 'Roi ancestral', moves: ['swipe', 'bite', 'maul', 'roar', 'slam', 'gallop', 'rend', 'ancestral'] },
    ],
    names: ['Bjorn', 'Ursa', 'Grizzan', 'Kodiak', 'Arto', 'Brun', 'Mishka', 'Torvald', 'Ragnar', 'Ulfar',
      'Hrok', 'Bera', 'Osgar', 'Kuma', 'Baldur', 'Grend', 'Mathu', 'Orsk', 'Ingvar', 'Halvard'],
    namesF: ['Ursula', 'Brunhild', 'Freya', 'Sigrun', 'Astrid', 'Ylva', 'Kaja', 'Hilda', 'Ragna', 'Solveig', 'Inga', 'Embla', 'Thora', 'Berit', 'Gunnhild', 'Siv'],
  },

  // ---- Peuples ajoutés en sprites plats seulement (flatOnly) : le modèle détaillé `model`
  // ne sert qu'aux durées d'animation et aux sauvegardes ; ils sont toujours dessinés à plat.
  viking: {
    id: 'viking', raider: true,
    name: 'Viking',
    plural: 'Vikings',
    faction: 'vikings',
    model: 'roman', flatOnly: true,
    civ: { model: 'villager', culture: 'viking' },
    stats: { hp: 125, armor: 1, damage: [13, 19], range: 0.8, cooldown: 1.1, speed: 1.45, block: 0.2, dodge: 0.05, mass: 1.4 },
    levels: [
      { title: 'Thrall armé', moves: ['slash'] },
      { title: 'Karl', moves: ['slash', 'bash'] },
      { title: 'Drengr', moves: ['slash', 'bash', 'combo'] },
      { title: 'Huscarl', moves: ['slash', 'bash', 'combo', 'axethrow'] },
      { title: 'Berserker', moves: ['slash', 'bash', 'combo', 'axethrow', 'berserk'] },
      { title: 'Hersir', moves: ['slash', 'bash', 'combo', 'axethrow', 'berserk', 'shieldwall'] },
      { title: 'Jarl', moves: ['slash', 'bash', 'combo', 'axethrow', 'berserk', 'shieldwall', 'whirlwind'] },
      { title: 'Roi de la mer', moves: ['slash', 'bash', 'combo', 'axethrow', 'berserk', 'shieldwall', 'whirlwind', 'ragnarok'] },
    ],
    names: ['Ragnar', 'Bjorn', 'Ivar', 'Leif', 'Erik', 'Harald', 'Sven', 'Ulf', 'Thorkell', 'Sigurd', 'Olaf', 'Halfdan', 'Ubba', 'Knut', 'Rollo', 'Gunnar', 'Floki', 'Arne', 'Egil', 'Hakon'],
    namesF: ['Lagertha', 'Freydis', 'Astrid', 'Sigrid', 'Gudrun', 'Helga', 'Ingrid', 'Thyra', 'Aslaug', 'Hervor', 'Ragnhild', 'Solveig', 'Torunn', 'Ylva', 'Dagny', 'Runa'],
  },

  elf: {
    id: 'elf', archer: true,
    life: [220, 120],
    name: 'Elfe',
    plural: 'Elfes sylvains',
    faction: 'elves',
    model: 'roman', flatOnly: true,
    civ: { model: 'villager', culture: 'elf' },
    stats: { hp: 85, armor: 0, damage: [10, 15], range: 0.75, cooldown: 0.9, speed: 1.75, block: 0.05, dodge: 0.25, mass: 0.9 },
    levels: [
      { title: 'Éclaireur', moves: ['slash', 'arrow'] },
      { title: 'Archer', moves: ['slash', 'arrow'] },
      { title: 'Garde sylvain', moves: ['slash', 'slash2', 'arrow'] },
      { title: 'Rôdeur', moves: ['slash', 'slash2', 'arrow', 'combo'] },
      { title: 'Lame du bosquet', moves: ['slash', 'slash2', 'arrow', 'combo', 'arrowrain'] },
      { title: 'Druide', moves: ['slash', 'slash2', 'arrow', 'arrowrain', 'grove'] },
      { title: 'Seigneur elfe', moves: ['slash', 'slash2', 'arrow', 'combo', 'arrowrain', 'grove', 'flurry'] },
      { title: 'Haut-Roi', moves: ['slash', 'slash2', 'arrow', 'combo', 'arrowrain', 'grove', 'flurry', 'starfall'] },
    ],
    names: ['Elrond', 'Thranduil', 'Legolas', 'Celeborn', 'Haldir', 'Glorfindel', 'Erestor', 'Lindir', 'Aelar', 'Faelar', 'Thalion', 'Caladrel', 'Elenwë', 'Ithil', 'Mirion', 'Sylvar', 'Aerendil', 'Galion', 'Orophin', 'Rumil'],
    namesF: ['Galadriel', 'Arwen', 'Tauriel', 'Nimrodel', 'Celebrian', 'Luthien', 'Idril', 'Elanor', 'Aerin', 'Lirael', 'Mithrellas', 'Niniel', 'Silmë', 'Yavanna', 'Eärwen', 'Finduilas'],
  },

  dwarf: {
    id: 'dwarf',
    life: [130, 50], mine: 0.6,
    name: 'Nain',
    plural: 'Nains',
    faction: 'dwarves',
    model: 'orc', flatOnly: true,
    civ: { model: 'villager', culture: 'dwarf' },
    stats: { hp: 140, armor: 4, damage: [12, 17], range: 0.7, cooldown: 1.15, speed: 1.15, block: 0.3, dodge: 0, mass: 1.6 },
    levels: [
      { title: 'Mineur armé', moves: ['smash'] },
      { title: 'Guerrier nain', moves: ['smash', 'bash'] },
      { title: 'Brise-fer', moves: ['smash', 'bash', 'cleave'] },
      { title: 'Arbalétrier', moves: ['smash', 'bash', 'cleave', 'crossbow'] },
      { title: 'Longue-barbe', moves: ['smash', 'bash', 'cleave', 'crossbow', 'shieldwall'] },
      { title: 'Maître des runes', moves: ['smash', 'bash', 'cleave', 'crossbow', 'shieldwall', 'runes'] },
      { title: 'Thane', moves: ['smash', 'bash', 'cleave', 'crossbow', 'shieldwall', 'runes', 'stomp'] },
      { title: 'Roi sous la montagne', moves: ['smash', 'bash', 'cleave', 'crossbow', 'shieldwall', 'runes', 'stomp', 'quake'] },
    ],
    names: ['Thorin', 'Balin', 'Dwalin', 'Gimli', 'Gloin', 'Durin', 'Thrain', 'Dain', 'Bombur', 'Bofur', 'Nori', 'Ori', 'Fundin', 'Grimbrand', 'Borin', 'Hargrim', 'Thrund', 'Kili', 'Fili', 'Ungrim'],
    namesF: ['Dís', 'Hilde', 'Brunna', 'Gerda', 'Helga', 'Kathra', 'Morna', 'Thora', 'Brynja', 'Dagna', 'Grimhild', 'Orna', 'Runa', 'Tova', 'Vigdis', 'Yrsa'],
  },

  lizard: {
    id: 'lizard',
    name: 'Homme-lézard',
    plural: 'Hommes-lézards',
    faction: 'lizards',
    model: 'goblin', flatOnly: true,
    civ: { model: 'goblin', culture: 'lizard' },
    stats: { hp: 115, armor: 2, damage: [12, 17], range: 0.8, cooldown: 1.05, speed: 1.5, block: 0.05, dodge: 0.1, mass: 1.3 },
    levels: [
      { title: 'Écailleux', moves: ['stab'] },
      { title: 'Chasseur des marais', moves: ['stab', 'bite'] },
      { title: 'Lancier', moves: ['stab', 'bite', 'tailwhip'] },
      { title: 'Saurien', moves: ['stab', 'bite', 'tailwhip', 'venom'] },
      { title: 'Vétéran à crête', moves: ['stab', 'bite', 'tailwhip', 'venom', 'pounce'] },
      { title: 'Prêtre du soleil', moves: ['stab', 'bite', 'tailwhip', 'venom', 'pounce', 'hex'] },
      { title: 'Croc-Ancien', moves: ['stab', 'bite', 'tailwhip', 'venom', 'pounce', 'hex', 'frenzy'] },
      { title: 'Seigneur sang-froid', moves: ['stab', 'bite', 'tailwhip', 'venom', 'pounce', 'hex', 'frenzy', 'coldblood'] },
    ],
    names: ['Ssark', 'Kroxx', 'Tzalak', 'Hissar', 'Zlatt', 'Kaxor', 'Sseth', 'Tiktaq', 'Xlotl', 'Grassk', 'Ozzith', 'Krrak', 'Zesh', 'Tlaxx', 'Sissik', 'Rhazak', 'Quetz', 'Nakai', 'Skrix', 'Vorsk'],
    namesF: ['Ssira', 'Zisha', 'Kessa', 'Tlaxa', 'Hissa', 'Ozza', 'Xilla', 'Sethra', 'Nassa', 'Vessk', 'Rizza', 'Szala', 'Qixa', 'Thessa', 'Ixa', 'Lissra'],
  },

  egypt: {
    id: 'egypt', riders: true,
    name: 'Égyptien',
    plural: 'Égyptiens',
    faction: 'egypt',
    model: 'roman', flatOnly: true,
    civ: { model: 'villager', culture: 'egypt' },
    stats: { hp: 100, armor: 1, damage: [11, 16], range: 0.8, cooldown: 1, speed: 1.4, block: 0.15, dodge: 0.05, mass: 1.1 },
    levels: [
      { title: 'Conscrit', moves: ['thrust'] },
      { title: 'Lancier du Nil', moves: ['thrust', 'bash'] },
      { title: 'Archer', moves: ['thrust', 'bash', 'arrow'] },
      { title: 'Medjay', moves: ['thrust', 'bash', 'arrow', 'combo'] },
      { title: 'Garde de Pharaon', moves: ['thrust', 'bash', 'arrow', 'combo', 'charge'] },
      { title: 'Prêtre d’Anubis', moves: ['thrust', 'bash', 'arrow', 'combo', 'curse', 'rally'] },
      { title: 'Vizir', moves: ['thrust', 'bash', 'arrow', 'combo', 'charge', 'curse', 'rally'] },
      { title: 'Pharaon', moves: ['thrust', 'bash', 'arrow', 'combo', 'charge', 'curse', 'rally', 'sunwrath'] },
    ],
    names: ['Ramsès', 'Khéops', 'Thoutmôsis', 'Amenhotep', 'Séthi', 'Imhotep', 'Akhenaton', 'Khéphren', 'Djoser', 'Horemheb', 'Snéfrou', 'Ahmôsis', 'Mykérinos', 'Merenptah', 'Psammétique', 'Narmer', 'Ptahhotep', 'Sénousret', 'Taharqa', 'Nectanébo'],
    namesF: ['Néfertiti', 'Hatchepsout', 'Cléopâtre', 'Néfertari', 'Tiyi', 'Ahmès', 'Merit', 'Nitocris', 'Sobeknéferou', 'Ankhésenamon', 'Isis', 'Bastet', 'Meresankh', 'Henoutsen', 'Taousert', 'Hétephérès'],
  },

  mongol: {
    id: 'mongol',
    name: 'Cavalier mongol',
    plural: 'Mongols',
    faction: 'mongols',
    model: 'roman', flatOnly: true, riders: true, horseFolk: true, archer: true,
    civ: { model: 'villager', culture: 'mongol' },
    stats: { hp: 105, armor: 1, damage: [11, 16], range: 0.8, cooldown: 1, speed: 2.5, block: 0.05, dodge: 0.15, mass: 1.8 },
    levels: [
      { title: 'Arat', moves: ['slash', 'horsebow'] },
      { title: 'Cavalier', moves: ['slash', 'horsebow', 'parthian'] },
      { title: 'Archer monté', moves: ['slash', 'slash2', 'horsebow', 'parthian'] },
      { title: 'Noyan', moves: ['slash', 'slash2', 'charge', 'horsebow', 'parthian'] },
      { title: 'Keshig', moves: ['slash', 'slash2', 'charge', 'horsebow', 'parthian', 'arrowrain'] },
      { title: 'Chef de mille', moves: ['slash', 'slash2', 'charge', 'feint', 'horsebow', 'parthian', 'arrowrain'] },
      { title: 'Orlok', moves: ['slash', 'slash2', 'charge', 'feint', 'rally', 'horsebow', 'parthian', 'arrowrain'] },
      { title: 'Grand Khan', moves: ['slash', 'slash2', 'charge', 'feint', 'rally', 'horde', 'horsebow', 'parthian', 'arrowrain'] },
    ],
    names: ['Temüjin', 'Subötaï', 'Djebé', 'Ögödei', 'Tolui', 'Möngke', 'Kubilaï', 'Batu', 'Djötchi', 'Djaghataï', 'Qasar', 'Mukali', 'Boortchou', 'Hulegu', 'Arik', 'Berke', 'Toghril', 'Jamukha', 'Kaidu', 'Nogaï'],
    namesF: ['Börte', 'Khutulun', 'Sorghaghtani', 'Hoelun', 'Töregene', 'Oghul', 'Altani', 'Checheyigen', 'Khulan', 'Yesui', 'Mandukhai', 'Alaqai', 'Ebegei', 'Sarangerel', 'Tuya', 'Odval'],
  },

  undead: {
    id: 'undead', riders: true,
    life: [900, 100],
    name: 'Mort-vivant',
    plural: 'Morts-vivants',
    faction: 'undead',
    model: 'roman', flatOnly: true,
    civ: { model: 'villager', culture: 'undead' },
    stats: { hp: 90, armor: 1, damage: [10, 15], range: 0.75, cooldown: 1.1, speed: 1.2, block: 0.1, dodge: 0, mass: 1 },
    levels: [
      { title: 'Squelette', moves: ['slash'] },
      { title: 'Goule', moves: ['slash', 'rend'] },
      { title: 'Guerrier squelette', moves: ['slash', 'rend', 'combo'] },
      { title: 'Archer d’os', moves: ['slash', 'rend', 'combo', 'arrow'] },
      { title: 'Revenant', moves: ['slash', 'rend', 'combo', 'arrow', 'drain'] },
      { title: 'Nécromancien', moves: ['slash', 'rend', 'arrow', 'drain', 'deathbolt'] },
      { title: 'Chevalier de la mort', moves: ['slash', 'rend', 'combo', 'drain', 'deathbolt', 'charge'] },
      { title: 'Liche', moves: ['slash', 'rend', 'drain', 'deathbolt', 'charge', 'dread', 'souls'] },
    ],
    names: ['Mortis', 'Vorgath', 'Kel’Thas', 'Nekros', 'Malgor', 'Draven', 'Skarn', 'Vexor', 'Thanatos', 'Grimm', 'Osric', 'Morbius', 'Azrak', 'Corvus', 'Lazar', 'Sepulchre', 'Ashen', 'Morgrim', 'Veyl', 'Kryos'],
    namesF: ['Morwen', 'Lilith', 'Sylvara', 'Nyx', 'Vespera', 'Ravena', 'Morrigan', 'Hela', 'Mortessa', 'Lamia', 'Sepultra', 'Ashka', 'Velka', 'Nocta', 'Cendra', 'Umbra'],
  },

  demon: {
    id: 'demon',
    life: [400, 200],
    name: 'Démon',
    plural: 'Démons',
    faction: 'demons',
    model: 'orc', flatOnly: true,
    civ: { model: 'orc', culture: 'demon' },
    stats: { hp: 130, armor: 1, damage: [14, 20], range: 0.85, cooldown: 1, speed: 1.65, block: 0, dodge: 0.1, mass: 1.4 },
    levels: [
      { title: 'Démon errant', moves: ['swipe'] },
      { title: 'Mangeur d’hommes', moves: ['swipe', 'bite'] },
      { title: 'Démon des ruelles', moves: ['swipe', 'bite', 'rend'] },
      { title: 'Démon au sang fort', moves: ['swipe', 'bite', 'rend', 'bloodart'] },
      { title: 'Lune inférieure', moves: ['swipe', 'bite', 'rend', 'bloodart', 'pounce'] },
      { title: 'Lune supérieure', moves: ['swipe', 'bite', 'rend', 'bloodart', 'pounce', 'regen'] },
      { title: 'Première Lune', moves: ['swipe', 'bite', 'rend', 'bloodart', 'pounce', 'regen', 'moonblades'] },
      { title: 'Roi des démons', moves: ['swipe', 'bite', 'rend', 'bloodart', 'pounce', 'regen', 'moonblades', 'whips'] },
    ],
    names: ['Muzan', 'Kokushibo', 'Doma', 'Akaza', 'Hantengu', 'Gyokko', 'Gyutaro', 'Enmu', 'Rui', 'Kaigaku', 'Kyogai', 'Susamaru', 'Yahaba', 'Rokuro', 'Wakuraba', 'Kamanue', 'Mukago', 'Temoni', 'Gyuki', 'Hairo'],
    namesF: ['Daki', 'Nakime', 'Mukago', 'Ume', 'Kiku', 'Rin', 'Sayo', 'Tsuya', 'Yae', 'Kurenai', 'Hotaru', 'Akane', 'Fuyu', 'Shion', 'Mai', 'Kagura'],
  },

  insect: {
    id: 'insect',
    life: [40, 15],
    name: 'Homme-insecte',
    plural: 'Hommes-insectes',
    faction: 'insects',
    model: 'goblin', flatOnly: true,
    civ: { model: 'goblin', culture: 'insect' },
    stats: { hp: 95, armor: 3, damage: [11, 16], range: 0.75, cooldown: 0.9, speed: 1.7, block: 0, dodge: 0.1, mass: 1.1 },
    levels: [
      { title: 'Ouvrier', moves: ['stab'] },
      { title: 'Soldat', moves: ['stab', 'gash'] },
      { title: 'Dard', moves: ['stab', 'gash', 'sting'] },
      { title: 'Cracheur', moves: ['stab', 'gash', 'sting', 'acid'] },
      { title: 'Chef d’escouade', moves: ['stab', 'gash', 'sting', 'acid', 'pounce'] },
      { title: 'Officier royal', moves: ['stab', 'gash', 'sting', 'acid', 'pounce', 'swarm'] },
      { title: 'Garde royal', moves: ['stab', 'gash', 'sting', 'acid', 'pounce', 'swarm', 'frenzy'] },
      { title: 'Roi des fourmis', moves: ['stab', 'gash', 'sting', 'acid', 'pounce', 'swarm', 'frenzy', 'tailstrike'] },
    ],
    names: ['Pouf', 'Youpi', 'Pitou', 'Colt', 'Leol', 'Welfin', 'Cheetu', 'Zazan', 'Hagya', 'Bloster', 'Ikalgo', 'Meleoron', 'Rammot', 'Flutter', 'Koala', 'Bizeff', 'Gyro', 'Owl', 'Peggy'],
    namesF: ['Komugi', 'Zazanne', 'Reina', 'Palm', 'Vinca', 'Mantis', 'Ishka', 'Thrixa', 'Chitra', 'Velka', 'Zirra', 'Aphis', 'Myrma', 'Vespa', 'Lumi', 'Kiri'],
  },
};

// Stats réelles d'un soldat à un niveau donné.
export function statsAt(type, level) {
  const b = type.stats, i = level - 1;
  return {
    ...b,
    hp: Math.round(b.hp * LEVEL_BONUS.hp[i]),
    damage: [b.damage[0] * LEVEL_BONUS.damage[i], b.damage[1] * LEVEL_BONUS.damage[i]],
    armor: b.armor + LEVEL_BONUS.armor[i],
    speed: b.speed * LEVEL_BONUS.speed[i],
    cooldown: b.cooldown * LEVEL_BONUS.cooldown[i],
  };
}
