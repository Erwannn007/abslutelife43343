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
    id: 'knight',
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
    id: 'samurai',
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
    id: 'roman',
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
    id: 'ottoman',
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
