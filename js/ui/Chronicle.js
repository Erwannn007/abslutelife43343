import { el } from './dom.js';
import { AGES, TECHS } from '../entities/tech.js';
import { ICON_URL } from './theme.js';
import { FACTIONS } from '../entities/factions.js';
import { renownTier } from '../systems/Nemesis.js';

// Chronique : les hauts faits du champ de bataille, sur des bandes de parchemin
// qui apparaissent puis s'effacent (victimes, grâces, retours, vengeances, surnoms…).
const MAX = 4;
const VERB = { crown: 'porter la couronne', glory: 'devenir une légende', found: 'fonder son village', conquest: 'achever sa conquête', freedom: 'retrouver la liberté', chief: 'devenir chef', master: 'devenir maître de son métier', family: 'fonder une grande famille', prosper: 'voir son royaume prospérer' };

export class Chronicle {
  constructor(game) {
    this.game = game;
    this.root = el('div', { class: 'chronicle hidden' });
    game.ui.append(this.root);

    game.bus.on('death', ({ victim, killer, executed }) => {
      if (!killer) return;
      this.add('skull', [this.who(killer), executed ? ' a achevé ' : ' a abattu ', this.who(victim)]);
    });
    game.bus.on('levelup', (u) => this.add('up', [this.who(u), ` devient ${u.title}`]));
    game.bus.on('life', (e) => {
      const u = e.u, f = u.persona.sex === 'female';
      switch (e.kind) {
        // les naissances et les enrôlements sont fréquents : on ne raconte que ceux des grandes familles
        case 'birth': if (!(e.mother.ruler || e.father.ruler || [e.mother, e.father].some((p) => p.home && p.home.chief === p))) break;
          this.add('baby', ['Naissance de ', this.who(u), `, ${f ? 'fille' : 'fils'} de `, this.who(e.mother), ' et ', this.who(e.father)]); break;
        case 'arms': if (!u.parents || !u.parents.some((p) => p.ruler)) break;
          this.add('sword', [this.who(u), ` prend les armes à ${u.age} ans`]); break;
        case 'wanderer': this.add('home', [this.who(u), `, ${f ? 'une voyageuse' : 'un voyageur'}, s'installe à ${e.c.name}`]); break;
        case 'adult': this.add('up', [this.who(u), ` devient ${u.title.toLowerCase()}`]); break;
        case 'oldage': this.add('skull', [this.who(u), ` s'est éteint${f ? 'e' : ''} de vieillesse à ${u.age} ans`]); break;
        case 'raised': this.add('skull', [this.who(e.from), ` se relève parmi les morts-vivants de ${e.c.name}`]); break;
        case 'camp': break; // annoncé par le royaume
      }
    });
    game.bus.on('realm', (e) => {
      const k = e.k, K = this.realm(k);
      switch (e.kind) {
        case 'kingdom': this.add('crown', [this.who(e.u), ' fonde ', K]); break;
        case 'king': this.add('crown', [this.who(e.u), ` devient ${k.kingTitle.toLowerCase()} de `, K]); break;
        case 'succession': this.add('crown', [this.who(e.u), ` succède à ${e.old.name} : ${k.kingTitle.toLowerCase()} de `, K]); break;
        case 'village': this.add('home', [`${e.c.place} devient un village de `, K]); break;
        case 'walls': this.add('home', [`${e.c.place} achève ses remparts (`, K, ')']); break;
        case 'colony': this.add('home', [this.who(e.u), ` part fonder ${e.c.place} pour `, K]); break;
        case 'capital': this.add('home', [`${e.c.place} devient la capitale de `, K]); break;
        case 'fall': this.add('skull', [K, ' a disparu']); break;
        case 'contact': {
          const O = this.realm(e.other);
          if (e.how === 'border') this.add('scroll', [K, ' et ', O, ' se rencontrent à leurs frontières']);
          else if (e.how === 'explorer') this.add('scroll', [this.who(e.u), ', explorat' + (e.u.persona.sex === 'female' ? 'rice' : 'eur') + ' de ', K, ', découvre ', O]);
          else if (e.how === 'trade') this.add('coin', ['Des marchands font se connaître ', K, ' et ', O]);
          else if (e.how === 'rumor') this.add('scroll', ['Des marchands de ', K, ' rapportent des récits sur ', O]);
          else if (e.how === 'envoy') this.add('scroll', [O, ' apprend l\'existence de ', K, ' par son émissaire']);
          break;
        }
        case 'explorer': this.add('scroll', [this.who(e.u), ' part explorer le monde pour ', K]); break;
        case 'explored': if (e.n) this.add('scroll', [this.who(e.u), ` rentre d'expédition : ${e.n} royaume${e.n > 1 ? 's' : ''} découvert${e.n > 1 ? 's' : ''}`]); break;
        case 'envoy': {
          const O = this.realm(e.other);
          const txt = { welcome: ' est reçu avec honneur par ', peace: ' obtient la paix avec ', alliance: ' scelle une alliance avec ', refused: ' est éconduit par ', insult: ' est humilié par ' }[e.result];
          this.add(e.result === 'insult' || e.result === 'refused' ? 'skull' : 'star', [this.who(e.u), ', émissaire de ', K, ',', txt, O]);
          break;
        }
        case 'port': this.add('boat', [`${e.c.place} bâtit un port : `, K, ' prend la mer']); break;
        case 'overseas': this.add('boat', [this.who(e.u), ` traverse la mer et débarque pour fonder ${e.c.place}`]); break;
      }
    });
    game.bus.on('war', (e) => {
      const R = (k) => this.realm(k);
      switch (e.kind) {
        case 'landing': this.add('boat', [this.who(e.u), ` débarque avec ${e.n} guerrier${e.n > 1 ? 's' : ''} devant ${e.target.name}`]); break;
        case 'sea_battle': this.add('boat', ['Bataille navale : ', e.a ? R(e.a) : 'des pillards', ' contre ', e.b ? R(e.b) : 'des inconnus']); break;
        case 'cannon': this.add('boat', [e.port ? 'La batterie du port de ' : 'Les canons de ', e.a ? R(e.a) : 'pirates', ' tonnent contre un navire ', e.b ? R(e.b) : 'sans pavillon']); break;
        case 'sunk': this.add('skull', [`${e.what} `, e.lost ? R(e.lost) : 'sans pavillon', ` coulé${e.n ? ` : ${e.n} noyé${e.n > 1 ? 's' : ''}` : ''}`]); break;
        case 'declare': this.add('sword', [R(e.a), ' déclare la guerre à ', R(e.b)]); break;
        case 'join': this.add('sword', [R(e.a), ' entre en guerre aux côtés de ', R(e.ally)]); break;
        case 'peace': this.add('star', ['Paix entre ', R(e.a), ' et ', R(e.b)]); break;
        case 'alliance': this.add('star', [R(e.a), ' et ', R(e.b), ' s\'allient']); break;
        case 'breakup': this.add('skull', ["Fin de l'alliance entre ", R(e.a), ' et ', R(e.b)]); break;
        case 'march': this.add('sword', [this.who(e.u), ` mène ${e.n} guerriers${e.fodder ? ` et ${e.fodder} esclave${e.fodder > 1 ? 's' : ''} en première ligne` : ''} contre ${e.target.name}`]); break;
        case 'siege': this.add('sword', [`${e.c.name} ferme ses portes : `, R(e.k), ' en fait le siège']); break;
        case 'breach': this.add('sword', [this.who(e.u), e.gate ? ` enfonce la porte de ${e.c.name}` : ` ouvre une brèche dans les remparts de ${e.c.name}`]); break;
        case 'gates': this.add('skull', [this.who(e.u), ` trahit ${e.c.name} et ouvre les portes à l'ennemi`]); break;
        case 'treason': this.add('skull', [this.who(e.u), ' trahit les siens et passe à ', R(e.k)]); break;
        case 'assassin': this.add('skull', [this.who(e.u), ' assassine ', this.who(e.king), ' et s\'empare du trône de ', R(e.k)]); break;
        case 'assassin_fail': this.add('skull', [this.who(e.u), ' a tenté d\'assassiner ', this.who(e.king), ' : exécuté']); break;
        case 'retreat': this.add('skull', [this.who(e.u), ` bat en retraite devant ${e.target.name}`]); break;
        case 'conquest': this.add('crown', [this.who(e.u), ` prend ${e.c.name} pour `, R(e.k)]); break;
        case 'absorbed': this.add('skull', [R(e.old), ' est absorbé par ', R(e.k)]); break;
        case 'duel': this.add('sword', [this.who(e.u), ' défie ', this.who(e.king), ' pour le trône']); break;
        case 'usurp': this.add('crown', [this.who(e.u), ` tue ${e.old.name} en duel et prend le trône de `, R(e.k)]); break;
        case 'secession': this.add('home', [`${e.c.place} fait sécession de `, R(e.old), ' : naissance de ', R(e.k)]); break;
      }
    });
    // dons des peuples : cavaliers, raids vikings, la Reine des fourmis (systems/Peoples.js)
    game.bus.on('people', (e) => {
      const R = (k) => this.realm(k), K = e.c && e.c.kingdom;
      switch (e.kind) {
        case 'cavalry': this.add('paw', [R(e.k), ' selle ses premiers chevaux de guerre']); break;
        case 'pillage': this.add('boat', [this.who(e.u), ` mène ${e.n} pillard${e.n > 1 ? 's' : ''} ${e.far ? 'par la mer ' : ''}contre ${e.target.name}`]); break;
        case 'sack': this.add('sword', [`${e.target.name} est mis à sac par `, K ? R(K) : 'des pillards']); break;
        case 'pillage_back': this.add('coin', [`Les pillards de ${e.c.name} rentrent de ${e.target.name} avec ${e.loot} part${e.loot > 1 ? 's' : ''} de butin${e.n ? ` et ${e.n} esclave${e.n > 1 ? 's' : ''}` : ''}`]); break;
        case 'pillage_fail': this.add('skull', [`Les pillards de ${e.c.name} sont repoussés devant ${e.target.name}`]); break;
        case 'queen': this.add('crown', ['Une Reine des fourmis s\'installe au cœur de ', R(e.k)]); break;
        case 'royal_egg': this.add('crown', ['La Reine de ', R(e.k), ' pond l\'œuf royal…']); break;
        case 'king_born': this.add('crown', ['Le Roi des fourmis est né : ', this.who(e.u), ' ! La Reine meurt en lui donnant la vie']); break;
        case 'queen_dead': this.add('skull', ['La Reine de ', R(e.k), e.by ? [' est tuée par ', this.who(e.by)] : ' est morte', ' avant d\'avoir mis au monde le Roi'].flat()); break;
      }
    });
    game.bus.on('slave', (e) => {
      const u = e.u, f = u && u.persona.sex === 'female', E = f ? 'e' : '';
      switch (e.kind) {
        case 'capture': this.add('chain', [this.who(e.a), ' a réduit ', this.who(e.t, true), ' en esclavage']); break;
        case 'raid': this.add('sword', [this.who(u), ` mène ${e.n} guerriers chasser des esclaves à ${e.target.name}`]); break;
        case 'raidback': this.add('chain', [`Les chasseurs de ${e.c.name} ramènent ${e.n} esclave${e.n > 1 ? 's' : ''}`]); break;
        case 'submit': this.add('chain', [this.who(u, true), ` s'est soumis${E} : ${f ? 'elle' : 'il'} rejoint ${e.c.name}`]); break;
        case 'escape': this.add('chain', [this.who(u, true), ` s'est évadé${E} de ${e.c.name}`]); break;
        case 'liberated': this.add('star', [this.who(e.by), ' a brisé les chaînes de ', this.who(u, true)]); break;
        case 'abandon': this.add('chain', [this.who(u, true), ' est libre : ses maîtres ont disparu']); break;
        case 'revolt': this.add('sword', [`Révolte ! ${e.n} esclaves se soulèvent à ${e.c.name}`]); break;
        case 'breaker': this.add('star', [this.who(u, true), ` est désormais « ${u.epithet} »`]); break;
      }
    });
    // amour et familles : on ne raconte que ce qui touche les grands (souverains, chefs,
    // héros, enfants de rois), les mariages entre royaumes et les drames
    const big = (u) => u && (u.ruler || (u.home && u.home.chief === u) || renownTier(u) >= 2 || u.parents.some((p) => p.ruler));
    const LINK = { spouse: ['son mari', 'sa femme'], child: ['son fils', 'sa fille'], parent: ['son père', 'sa mère'], sibling: ['son frère', 'sa sœur'], friend: ['son ami', 'son amie'] };
    const of = (link, v) => LINK[link][v.persona.sex === 'female' ? 1 : 0];
    // la faune : premières bêtes dressées, loups au village, petits du printemps
    // savoir et commerce
    game.bus.on('tech', (e) => {
      const K = (k) => this.realm(k);
      if (e.kind === 'age') this.add('scroll', [K(e.k), ` entre dans l'${AGES[e.age].name.replace(/^Âge/, 'âge')} !`]);
      else if (TECHS[e.tech].age >= 1 || e.k.techs.length <= 2) this.add('scroll', [K(e.k), ` découvre : ${TECHS[e.tech].name}`]);
    });
    game.bus.on('trade', (e) => {
      if (e.kind === 'first') this.add('coin', [`Première caravane entre ${e.a.name} et ${e.b.name}`]);
    });
    game.bus.on('fauna', (e) => {
      const P = { horse: 'ses premiers chevaux', cow: 'ses premières vaches', sheep: 'ses premiers moutons', chicken: 'ses premières poules', dog: 'son premier chien' };
      switch (e.kind) {
        case 'tamed': this.add('paw', [`${e.c.name} élève ${P[e.species] || 'ses premières bêtes'}`]); break;
        case 'wolves': this.add('paw', [`Des loups ont égorgé ${e.art} ${e.what} à ${e.c.name}`]); break;
        case 'spring': this.add('paw', [`Printemps : ${e.n} petit${e.n > 1 ? 's' : ''} dans les prés et les forêts`]); break;
      }
    });
    // ambitions : les rêves accomplis, les grands gestes, les vies inachevées
    game.bus.on('ambition', (e) => {
      const u = e.u, f = u.persona.sex === 'female';
      const major = ['crown', 'found', 'conquest', 'freedom', 'glory'].includes(e.what) || big(u);
      switch (e.kind) {
        case 'done':
          if (!major && e.what !== 'master') break;
          this.add('star', [this.who(u), ` réalise le rêve de sa vie : ${e.label.charAt(0).toLowerCase() + e.label.slice(1)}${e.years >= 2 ? ` (après ${e.years} ans)` : ''}`]);
          break;
        case 'frustrated':
          switch (e.what) {
            case 'secede': this.add('crown', [this.who(u), ` rêvait de la couronne : ${f ? 'elle' : 'il'} soulève ${u.home ? u.home.name : 'son village'} contre `, this.realm(e.k)]); break;
            case 'plot': this.add('skull', [this.who(u), ', las d\'attendre le trône, complote contre ', this.who(e.king)]); break;
            case 'oust': this.add('home', [this.who(u), ' évince ', this.who(e.old), ` et devient chef${f ? 'fe' : ''} de ${e.c.name}`]); break;
            case 'leave': this.add('home', [this.who(u), ` quitte ${e.c.name}${e.n ? ' avec les siens' : ''} pour fonder son propre village`]); break;
            case 'adopt': this.add('baby', [this.who(u), ' recueille ', this.who(e.o, true), ', orphelin' + (e.o.persona.sex === 'female' ? 'e' : '')]); break;
            case 'challenge': this.add('sword', [this.who(u), ' cherche la gloire : ', this.who(e.o), ' sera sa proie']); break;
            case 'war': this.add('sword', [this.who(u), ' rêve de conquête et déclare la guerre à ', this.realm(e.t)]); break;
          }
          break;
        case 'giveup': if (big(u)) this.add('skull', [this.who(u), ` renonce à son rêve : ${e.label.toLowerCase()}`]); break;
        case 'unfulfilled':
          if (!(major && (e.what === 'crown' || e.what === 'conquest' || e.what === 'found' || big(u)))) break;
          this.add('skull', [this.who(u, true), ` meurt sans avoir pu ${VERB[e.what] || 'réaliser son rêve'}`]);
          break;
      }
    });
    game.bus.on('family', (e) => {
      switch (e.kind) {
        case 'wedding':
          if (!(big(e.a) || big(e.b) || e.mixed || (e.k1 && e.k2 && e.k1 !== e.k2))) break;
          this.add('heart', [this.who(e.a), ' épouse ', this.who(e.b), e.sweet ? ', son amour d\'enfance' : e.mixed ? ' : un mariage entre deux peuples' : '', ...(e.k1 && e.k2 && e.k1 !== e.k2 ? [' : ', this.realm(e.k1), ' et ', this.realm(e.k2), ' se rapprochent'] : [])]);
          break;
        case 'affair': {
          if (!(big(e.u) || big(e.lover) || big(e.b) || e.what === 'jealous')) break;
          const f = e.b.persona.sex === 'female';
          const end = e.what === 'jealous' ? ` : ${f ? 'elle' : 'il'} jure la mort de ` : e.what === 'forgive' ? ' mais pardonne à ' : ' et quitte ';
          this.add('heart', [this.who(e.b), ' découvre la liaison de ', this.who(e.u), ' avec ', this.who(e.lover), end, this.who(e.what === 'jealous' ? e.lover : e.u)]);
          break;
        }
        // les amours impossibles : toujours racontées (elles sont rares)
        case 'sorrow': {
          const f = e.u.persona.sex === 'female';
          this.add('heart', e.why === 'widow'
            ? [this.who(e.u, true), ` s'est éteint${f ? 'e' : ''} de chagrin peu après `, this.who(e.of, true)]
            : [this.who(e.u, true), ` est mort${f ? 'e' : ''} de chagrin, sans jamais être aimé${f ? 'e' : ''} de `, this.who(e.of, true)]);
          break;
        }
        case 'faithful':
          if (!(e.big || big(e.u) || big(e.v) || e.killed && e.sweet)) break;
          this.add('heart', [this.who(e.u, true), ' restera fidèle à ', this.who(e.v, true), e.sweet ? ', son amour de jeunesse' : '', e.killed ? ', tombé' + (e.v.persona.sex === 'female' ? 'e' : '') + ' sous les coups' : '']);
          break;
        case 'longing':
          if (e.what === 'jealous') this.add('heart', [this.who(e.u), ' aime ', this.who(e.o, true), ' sans retour et jure la mort de ', this.who(e.rival)]);
          else this.add('sword', [this.who(e.u, true), ' part à la guerre pour oublier ', this.who(e.o, true)]);
          break;
        case 'elope':
          this.add('heart', [this.who(e.a, true), ' et ', this.who(e.b, true), ' s\'enfuient ensemble', ...(e.ka && e.kb && e.ka !== e.kb ? [', fuyant ', this.realm(e.ka), ' et ', this.realm(e.kb)] : []), e.war ? ' : c\'est la guerre !' : '']);
          break;
        case 'caught':
          this.add(e.what === 'executed' ? 'skull' : 'heart', e.what === 'executed'
            ? [this.who(e.u, true), ' aimait ', this.who(e.o, true), ', du camp ennemi : ', this.who(e.king), ' l\'a fait exécuter']
            : [this.who(e.u, true), ' et ', this.who(e.o, true), ', amants ennemis, sont séparés de force']);
          break;
        case 'freed':
          this.add('heart', [this.who(e.u), ' affranchit ', this.who(e.o, true), ' par amour']);
          break;
        case 'vow': {
          if (!(big(e.u) || big(e.v) || e.took || e.taken)) break;
          if (e.taken) this.add('chain', [this.who(e.u), ` jure de reprendre ${of('spouse', e.v)} à `, this.who(e.killer)]);
          else this.add('sword', [this.who(e.u), e.took ? ` prend les armes pour venger ${of(e.link, e.v)} ` : ` jure de venger ${of(e.link, e.v)} `, this.who(e.v, true), ' : ', this.who(e.killer), ' est sa cible']);
          break;
        }
      }
    });
    game.bus.on('legend', (e) => {
      switch (e.kind) {
        case 'spare': this.add('star', [this.who(e.a), ' a épargné ', this.who(e.t)]); break;
        case 'vanish': this.add('skull', [this.who(e.u), ', laissé pour mort, a disparu…']); break;
        case 'return':
          this.add('sword', e.foe
            ? [this.who(e.u), e.u.persona.sex === 'female' ? ' est revenue ! Elle veut la peau de ' : ' est revenu ! Il veut la peau de ', this.who(e.foe)]
            : [this.who(e.u), ` est revenu${e.u.persona.sex === 'female' ? 'e' : ''} d'entre les morts`]);
          break;
        case 'vengeance': this.add('sword', [this.who(e.u), ' s\'est vengé de ', this.who(e.t)]); break;
        case 'epithet': this.add('star', [this.who(e.u, true), ` est désormais appelé « ${e.u.epithet} »`]); break;
        case 'renown': this.add('up', [this.who(e.u), ` est désormais ${e.tier.toLowerCase()}`]); break;
      }
    });
  }

  who(u, plain = false) {
    const s = el('span', { text: plain ? u.name : u.displayName });
    s.style.color = FACTIONS[u.faction].ink;
    return s;
  }

  realm(k) {
    const s = el('span', { text: k.name });
    s.style.color = k.banner[1];
    return s;
  }

  add(icon, parts) {
    if (this.root.classList.contains('hidden')) return;
    const line = el('div', { class: 'parch chron' }, [el('img', { src: ICON_URL[icon], alt: '' }), ...parts]);
    this.root.prepend(line);
    while (this.root.children.length > MAX) this.root.lastChild.remove();
    setTimeout(() => line.remove(), 7000);
  }

  clear() { this.root.replaceChildren(); }
  show() { this.root.classList.remove('hidden'); }
  hide() { this.root.classList.add('hidden'); }
}
