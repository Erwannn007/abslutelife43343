import { prefs } from '../core/prefs.js';
import { el } from './dom.js';
import { AGES, TECHS } from '../entities/tech.js';
import { ICON_URL } from './theme.js';
import { FACTIONS } from '../entities/factions.js';
import { renownTier } from '../systems/Nemesis.js';
import { Unit } from '../entities/Unit.js';
import { Camp } from '../entities/Camp.js';
import { Kingdom } from '../entities/Kingdom.js';
import { BAND_KINDS } from '../systems/Bands.js';
import { godAs } from '../systems/Faith.js';

// Chronique : les hauts faits du monde, sur des bandes de parchemin qui apparaissent puis
// s'effacent. Trois niveaux d'importance :
//   0 mineur (vie des villages, morts ordinaires regroupées par bataille),
//   1 notable (sièges, duels, drames…),
//   2 majeur (guerres, paix, couronnes, chutes) : bande à liseré, gardée plus longtemps,
//     jamais chassée par une ligne moins importante ; les plus grands ont en plus une
//     annonce au centre de l'écran (« héraut »).
// Toucher une ligne (ou l'annonce) fait glisser la caméra là où ça se passe.
const MAX = 5;
const LIFE = [6, 9, 16];          // secondes affichées, par niveau
const BATTLE_R = 12;              // cases : morts regroupées dans la même bataille
const BATTLE_END = 10;            // secondes sans mort : la bataille est finie
const HERALD_TIME = 3.2;          // secondes d'une annonce
const HERALD_QUEUE = 3;
const VERB = { crown: 'porter la couronne', glory: 'devenir une légende', found: 'fonder son village', conquest: 'achever sa conquête', freedom: 'retrouver la liberté', chief: 'devenir chef', master: 'devenir maître de son métier', family: 'fonder une grande famille', prosper: 'voir son royaume prospérer' };

export class Chronicle {
  constructor(game) {
    this.game = game;
    this.root = el('div', { class: 'chronicle hidden' });
    game.ui.append(this.root);

    this.battles = [];
    this.heralds = [];
    this.herald = null;
    this.heraldEl = el('div', { class: 'herald hidden' });
    game.ui.append(this.heraldEl);
    setInterval(() => this.tick(0.25), 250);

    game.bus.on('death', ({ victim, killer, executed }) => {
      if (!killer) return;
      const at = { x: victim.sx, y: victim.sy };
      if (victim.ruler) {
        const K = victim.home && victim.home.kingdom;
        this.add('crown', [this.who(victim), K ? [`, ${K.kingTitle.toLowerCase()} de `, this.realm(K), ','] : '', ' tombe sous les coups de ', this.who(killer)].flat(),
          { lvl: 2, at, herald: 'Un souverain tombe', tone: 'war' });
      } else if (executed || (victim.home && victim.home.chief === victim) || renownTier(victim) >= 2 || renownTier(killer) >= 3) {
        this.add('skull', [this.who(killer), executed ? ' a achevé ' : ' a abattu ', this.who(victim)], { lvl: 1, at });
      } else this.battleDeath(victim, killer);
    });
    game.bus.on('levelup', (u) => (this.evAt = u) && this.add('up', [this.who(u), ` devient ${u.title}`]));
    game.bus.on('life', (e) => {
      this.evAt = Chronicle.at(e);
      const u = e.u, f = u.persona.sex === 'female';
      switch (e.kind) {
        // les naissances et les enrôlements sont fréquents : on ne raconte que ceux des grandes familles
        case 'birth': if (!(e.mother.ruler || e.father.ruler || [e.mother, e.father].some((p) => p.home && p.home.chief === p))) break;
          this.add('baby', ['Naissance de ', this.who(u), `, ${f ? 'fille' : 'fils'} de `, this.who(e.mother), ' et ', this.who(e.father)]); break;
        case 'arms': if (!u.parents || !u.parents.some((p) => p.ruler)) break;
          this.add('sword', [this.who(u), ` prend les armes à ${u.age} ans`]); break;
        case 'wanderer': this.add('home', [this.who(u), `, ${f ? 'une voyageuse' : 'un voyageur'}, s'installe à ${e.c.name}`]); break;
        case 'adult': this.add('up', [this.who(u), ` devient ${u.title.toLowerCase()}`]); break;
        case 'oldage': this.add('skull', [this.who(u), ` s'est éteint${f ? 'e' : ''} de vieillesse à ${u.age} ans`], u.ruler ? 1 : 0); break;
        case 'raised': this.add('skull', [this.who(e.from), ` se relève parmi les morts-vivants de ${e.c.name}`], 1); break;
        case 'camp': break; // annoncé par le royaume
      }
    });
    game.bus.on('realm', (e) => {
      this.evAt = Chronicle.at(e);
      const k = e.k, K = this.realm(k);
      switch (e.kind) {
        case 'kingdom': this.add('crown', [this.who(e.u), ' fonde ', K], 1); break;
        case 'king': this.add('crown', [this.who(e.u), ` devient ${k.kingTitle.toLowerCase()} de `, K], 2); break;
        case 'succession': this.add('crown', [this.who(e.u), ` succède à ${e.old.name} : ${k.kingTitle.toLowerCase()} de `, K], 2); break;
        case 'village': this.add('home', [`${e.c.place} devient un village de `, K]); break;
        case 'walls': this.add('home', [`${e.c.place} achève ses remparts (`, K, ')']); break;
        case 'colony': this.add('home', [this.who(e.u), ` part fonder ${e.c.place} pour `, K]); break;
        case 'capital': this.add('home', [`${e.c.place} devient la capitale de `, K], 1); break;
        case 'fall': this.add('skull', [K, ' a disparu'], { lvl: 2, herald: 'Un royaume disparaît', tone: 'war' }); break;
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
          this.add(e.result === 'insult' || e.result === 'refused' ? 'skull' : 'star', [this.who(e.u), ', émissaire de ', K, ',', txt, O], e.result === 'alliance' || e.result === 'peace' ? 2 : 1);
          break;
        }
        case 'port': this.add('boat', [`${e.c.place} bâtit un port : `, K, ' prend la mer']); break;
        case 'overseas': this.add('boat', [this.who(e.u), ` traverse la mer et débarque pour fonder ${e.c.place}`], 1); break;
      }
    });
    game.bus.on('war', (e) => {
      this.evAt = Chronicle.at(e);
      const R = (k) => this.realm(k);
      switch (e.kind) {
        case 'landing': this.add('boat', [this.who(e.u), ` débarque avec ${e.n} guerrier${e.n > 1 ? 's' : ''} devant ${e.target.name}`], 1); break;
        case 'sea_battle': this.add('boat', ['Bataille navale : ', e.a ? R(e.a) : 'des pillards', ' contre ', e.b ? R(e.b) : 'des inconnus'], 1); break;
        case 'cannon': this.add('boat', [e.port ? 'La batterie du port de ' : 'Les canons de ', e.a ? R(e.a) : 'pirates', ' tonnent contre un navire ', e.b ? R(e.b) : 'sans pavillon'], 1); break;
        case 'sunk': this.add('skull', [`${e.what} `, e.lost ? R(e.lost) : 'sans pavillon', ` coulé${e.n ? ` : ${e.n} noyé${e.n > 1 ? 's' : ''}` : ''}`], 1); break;
        case 'declare': this.add('sword', [R(e.a), ' déclare la guerre à ', R(e.b)], { lvl: 2, herald: 'Guerre !', tone: 'war' }); break;
        case 'join': this.add('sword', [R(e.a), ' entre en guerre aux côtés de ', R(e.ally)], 1); break;
        case 'peace': this.add('star', ['Paix entre ', R(e.a), ' et ', R(e.b)], { lvl: 2, herald: 'Paix', tone: 'gold' }); break;
        case 'alliance': this.add('star', [R(e.a), ' et ', R(e.b), ' s\'allient'], 1); break;
        case 'breakup': this.add('skull', ["Fin de l'alliance entre ", R(e.a), ' et ', R(e.b)], 1); break;
        case 'march': this.add('sword', [this.who(e.u), ` mène ${e.n} guerriers${e.fodder ? ` et ${e.fodder} esclave${e.fodder > 1 ? 's' : ''} en première ligne` : ''} contre ${e.target.name}`], 1); break;
        case 'siege': this.add('sword', [`${e.c.name} ferme ses portes : `, R(e.k), ' en fait le siège'], 1); break;
        case 'breach': this.add('sword', [this.who(e.u), e.gate ? ` enfonce la porte de ${e.c.name}` : ` ouvre une brèche dans les remparts de ${e.c.name}`], 1); break;
        case 'gates': this.add('skull', [this.who(e.u), ` trahit ${e.c.name} et ouvre les portes à l'ennemi`], 1); break;
        case 'treason': this.add('skull', [this.who(e.u), ' trahit les siens et passe à ', R(e.k)], 1); break;
        case 'assassin': this.add('skull', [this.who(e.u), ' assassine ', this.who(e.king), ' et s\'empare du trône de ', R(e.k)], { lvl: 2, herald: 'Régicide', tone: 'war' }); break;
        case 'assassin_fail': this.add('skull', [this.who(e.u), ' a tenté d\'assassiner ', this.who(e.king), ' : exécuté'], 1); break;
        case 'retreat': this.add('skull', [this.who(e.u), ` bat en retraite devant ${e.target.name}`], 1); break;
        case 'conquest': this.add('crown', [this.who(e.u), ` prend ${e.c.name} pour `, R(e.k)], e.old && e.c === e.old.capital && e.old.settlements.length ? { lvl: 2, herald: 'La capitale tombe', tone: 'war' } : 1); break;
        case 'absorbed': this.add('skull', [R(e.old), ' est absorbé par ', R(e.k)], { lvl: 2, herald: 'Conquête', tone: 'war' }); break;
        case 'duel': this.add('sword', [this.who(e.u), ' défie ', this.who(e.king), ' pour le trône'], 1); break;
        case 'usurp': this.add('crown', [this.who(e.u), ` tue ${e.old.name} en duel et prend le trône de `, R(e.k)], { lvl: 2, herald: 'Usurpation', tone: 'war' }); break;
        case 'secession': this.add('home', [`${e.c.place} fait sécession de `, R(e.old), ' : naissance de ', R(e.k)], { lvl: 2, herald: 'Sécession', tone: 'war' }); break;
      }
    });
    // dons des peuples : cavaliers, raids vikings, la Reine des fourmis (systems/Peoples.js)
    game.bus.on('people', (e) => {
      this.evAt = Chronicle.at(e);
      const R = (k) => this.realm(k), K = e.c && e.c.kingdom;
      switch (e.kind) {
        case 'cavalry': this.add('paw', [R(e.k), ' selle ses premiers chevaux de guerre']); break;
        case 'pillage': this.add('boat', [this.who(e.u), ` mène ${e.n} pillard${e.n > 1 ? 's' : ''} ${e.far ? 'par la mer ' : ''}contre ${e.target.name}`], 1); break;
        case 'sack': this.add('sword', [`${e.target.name} est mis à sac par `, K ? R(K) : 'des pillards'], 1); break;
        case 'pillage_back': this.add('coin', [`Les pillards de ${e.c.name} rentrent de ${e.target.name} avec ${e.loot} part${e.loot > 1 ? 's' : ''} de butin${e.n ? ` et ${e.n} esclave${e.n > 1 ? 's' : ''}` : ''}`]); break;
        case 'pillage_fail': this.add('skull', [`Les pillards de ${e.c.name} sont repoussés devant ${e.target.name}`]); break;
        case 'queen': this.add('crown', ['Une Reine des fourmis s\'installe au cœur de ', R(e.k)], 1); break;
        case 'royal_egg': this.add('crown', ['La Reine de ', R(e.k), ' pond l\'œuf royal…'], 1); break;
        case 'king_born': this.add('crown', ['Le Roi des fourmis est né : ', this.who(e.u), ' ! La Reine meurt en lui donnant la vie'], { lvl: 2, herald: 'Le Roi des fourmis est né', tone: 'gold' }); break;
        case 'queen_dead': this.add('skull', ['La Reine de ', R(e.k), e.by ? [' est tuée par ', this.who(e.by)] : ' est morte', ' avant d\'avoir mis au monde le Roi'].flat(), 2); break;
      }
    });
    game.bus.on('slave', (e) => {
      this.evAt = Chronicle.at(e);
      const u = e.u, f = u && u.persona.sex === 'female', E = f ? 'e' : '';
      switch (e.kind) {
        case 'capture': this.add('chain', [this.who(e.a), ' a réduit ', this.who(e.t, true), ' en esclavage']); break;
        case 'raid': this.add('sword', [this.who(u), ` mène ${e.n} guerriers chasser des esclaves à ${e.target.name}`], 1); break;
        case 'raidback': this.add('chain', [`Les chasseurs de ${e.c.name} ramènent ${e.n} esclave${e.n > 1 ? 's' : ''}`]); break;
        case 'submit': this.add('chain', [this.who(u, true), ` s'est soumis${E} : ${f ? 'elle' : 'il'} rejoint ${e.c.name}`]); break;
        case 'escape': this.add('chain', [this.who(u, true), ` s'est évadé${E} de ${e.c.name}`]); break;
        case 'liberated': this.add('star', [this.who(e.by), ' a brisé les chaînes de ', this.who(u, true)]); break;
        case 'abandon': this.add('chain', [this.who(u, true), ' est libre : ses maîtres ont disparu']); break;
        case 'revolt': this.add('sword', [`Révolte ! ${e.n} esclaves se soulèvent à ${e.c.name}`], { lvl: 2, herald: 'Révolte !', tone: 'war' }); break;
        case 'breaker': this.add('star', [this.who(u, true), ` est désormais « ${u.epithet} »`], 1); break;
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
      this.evAt = Chronicle.at(e);
      const K = (k) => this.realm(k);
      if (e.kind === 'age') this.add('scroll', [K(e.k), ` entre dans l'${AGES[e.age].name.replace(/^Âge/, 'âge')} !`], 2);
      else if (TECHS[e.tech].age >= 1 || e.k.techs.length <= 2) this.add('scroll', [K(e.k), ` découvre : ${TECHS[e.tech].name}`]);
    });
    game.bus.on('trade', (e) => {
      this.evAt = Chronicle.at(e);
      if (e.kind === 'first') this.add('coin', [`Première caravane entre ${e.a.name} et ${e.b.name}`]);
    });
    game.bus.on('fauna', (e) => {
      this.evAt = Chronicle.at(e);
      const P = { horse: 'ses premiers chevaux', cow: 'ses premières vaches', sheep: 'ses premiers moutons', chicken: 'ses premières poules', dog: 'son premier chien' };
      switch (e.kind) {
        case 'tamed': this.add('paw', [`${e.c.name} élève ${P[e.species] || 'ses premières bêtes'}`]); break;
        case 'wolves': this.add('paw', [`Des loups ont égorgé ${e.art} ${e.what} à ${e.c.name}`]); break;
        case 'spring': this.add('paw', [`Printemps : ${e.n} petit${e.n > 1 ? 's' : ''} dans les prés et les forêts`]); break;
      }
    });
    // ambitions : les rêves accomplis, les grands gestes, les vies inachevées
    game.bus.on('ambition', (e) => {
      this.evAt = Chronicle.at(e);
      const u = e.u, f = u.persona.sex === 'female';
      const major = ['crown', 'found', 'conquest', 'freedom', 'glory'].includes(e.what) || big(u);
      switch (e.kind) {
        case 'done':
          if (!major && e.what !== 'master') break;
          this.add('star', [this.who(u), ` réalise le rêve de sa vie : ${e.label.charAt(0).toLowerCase() + e.label.slice(1)}${e.years >= 2 ? ` (après ${e.years} ans)` : ''}`], 1);
          break;
        case 'frustrated':
          switch (e.what) {
            case 'secede': this.add('crown', [this.who(u), ` rêvait de la couronne : ${f ? 'elle' : 'il'} soulève ${u.home ? u.home.name : 'son village'} contre `, this.realm(e.k)], 2); break;
            case 'plot': this.add('skull', [this.who(u), ', las d\'attendre le trône, complote contre ', this.who(e.king)], 1); break;
            case 'oust': this.add('home', [this.who(u), ' évince ', this.who(e.old), ` et devient chef${f ? 'fe' : ''} de ${e.c.name}`], 1); break;
            case 'leave': this.add('home', [this.who(u), ` quitte ${e.c.name}${e.n ? ' avec les siens' : ''} pour fonder son propre village`]); break;
            case 'adopt': this.add('baby', [this.who(u), ' recueille ', this.who(e.o, true), ', orphelin' + (e.o.persona.sex === 'female' ? 'e' : '')]); break;
            case 'challenge': this.add('sword', [this.who(u), ' cherche la gloire : ', this.who(e.o), ' sera sa proie'], 1); break;
            case 'war': this.add('sword', [this.who(u), ' rêve de conquête et déclare la guerre à ', this.realm(e.t)], { lvl: 2, herald: 'Guerre !', tone: 'war' }); break;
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
      this.evAt = Chronicle.at(e);
      switch (e.kind) {
        case 'wedding':
          if (!(big(e.a) || big(e.b) || e.mixed || (e.k1 && e.k2 && e.k1 !== e.k2))) break;
          this.add('heart', [this.who(e.a), ' épouse ', this.who(e.b), e.sweet ? ', son amour d\'enfance' : e.mixed ? ' : un mariage entre deux peuples' : '', ...(e.k1 && e.k2 && e.k1 !== e.k2 ? [' : ', this.realm(e.k1), ' et ', this.realm(e.k2), ' se rapprochent'] : [])], e.k1 && e.k2 && e.k1 !== e.k2 ? 1 : 0);
          break;
        case 'affair': {
          if (!(big(e.u) || big(e.lover) || big(e.b) || e.what === 'jealous')) break;
          const f = e.b.persona.sex === 'female';
          const end = e.what === 'jealous' ? ` : ${f ? 'elle' : 'il'} jure la mort de ` : e.what === 'forgive' ? ' mais pardonne à ' : ' et quitte ';
          this.add('heart', [this.who(e.b), ' découvre la liaison de ', this.who(e.u), ' avec ', this.who(e.lover), end, this.who(e.what === 'jealous' ? e.lover : e.u)], 1);
          break;
        }
        // les amours impossibles : toujours racontées (elles sont rares)
        case 'sorrow': {
          const f = e.u.persona.sex === 'female';
          this.add('heart', e.why === 'widow'
            ? [this.who(e.u, true), ` s'est éteint${f ? 'e' : ''} de chagrin peu après `, this.who(e.of, true)]
            : [this.who(e.u, true), ` est mort${f ? 'e' : ''} de chagrin, sans jamais être aimé${f ? 'e' : ''} de `, this.who(e.of, true)], 1);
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
          this.add('heart', [this.who(e.a, true), ' et ', this.who(e.b, true), ' s\'enfuient ensemble', ...(e.ka && e.kb && e.ka !== e.kb ? [', fuyant ', this.realm(e.ka), ' et ', this.realm(e.kb)] : []), e.war ? ' : c\'est la guerre !' : ''], e.war ? 2 : 1);
          break;
        case 'caught':
          this.add(e.what === 'executed' ? 'skull' : 'heart', e.what === 'executed'
            ? [this.who(e.u, true), ' aimait ', this.who(e.o, true), ', du camp ennemi : ', this.who(e.king), ' l\'a fait exécuter']
            : [this.who(e.u, true), ' et ', this.who(e.o, true), ', amants ennemis, sont séparés de force'], 1);
          break;
        case 'freed':
          this.add('heart', [this.who(e.u), ' affranchit ', this.who(e.o, true), ' par amour']);
          break;
        case 'vow': {
          if (!(big(e.u) || big(e.v) || e.took || e.taken)) break;
          if (e.taken) this.add('chain', [this.who(e.u), ` jure de reprendre ${of('spouse', e.v)} à `, this.who(e.killer)]);
          else this.add('sword', [this.who(e.u), e.took ? ` prend les armes pour venger ${of(e.link, e.v)} ` : ` jure de venger ${of(e.link, e.v)} `, this.who(e.v, true), ' : ', this.who(e.killer), ' est sa cible'], 1);
          break;
        }
      }
    });
    game.bus.on('legend', (e) => {
      this.evAt = Chronicle.at(e);
      switch (e.kind) {
        case 'spare': this.add('star', [this.who(e.a), ' a épargné ', this.who(e.t)]); break;
        case 'vanish': this.add('skull', [this.who(e.u), ', laissé pour mort, a disparu…'], 1); break;
        case 'return':
          this.add('sword', e.foe
            ? [this.who(e.u), e.u.persona.sex === 'female' ? ' est revenue ! Elle veut la peau de ' : ' est revenu ! Il veut la peau de ', this.who(e.foe)]
            : [this.who(e.u), ` est revenu${e.u.persona.sex === 'female' ? 'e' : ''} d'entre les morts`], 1);
          break;
        case 'vengeance': this.add('sword', [this.who(e.u), ' s\'est vengé de ', this.who(e.t)], 1); break;
        case 'epithet': this.add('star', [this.who(e.u, true), ` est désormais appelé « ${e.u.epithet} »`]); break;
        case 'renown': this.add('up', [this.who(e.u), ` est désormais ${e.tier.toLowerCase()}`]); break;
      }
    });
    // bandes errantes et ruines (systems/Bands.js)
    game.bus.on('band', (e) => {
      this.evAt = Chronicle.at(e);
      const B = e.b ? this.band(e.b) : null, R = (k) => (k ? this.realm(k) : 'son royaume');
      const kind = e.b ? BAND_KINDS[e.b.kind].label.toLowerCase() : '';
      switch (e.kind) {
        case 'formed': {
          const why = { desert: 'Des déserteurs', conquest: 'Des vaincus qui refusent de ployer le genou', slave: "D'anciens esclaves sans foyer" }[e.why] || 'Des hors-la-loi';
          this.add('fist', [why, ' se rassemblent derrière ', this.who(e.u), ' : ', B, ` (${kind}, ${e.n})`], e.n >= 3 ? 1 : 0);
          break;
        }
        case 'arrive': this.add('people', [B, `, ${e.n} ${kind} venus d'ailleurs, arrivent sur ces terres`], 1); break;
        case 'raid': this.add('sword', [B, ' attaque ', e.c.name, e.c.kingdom ? [' (', this.realm(e.c.kingdom), ')'] : ''].flat(), { lvl: 1, herald: `Brigands à ${e.c.name} !`, tone: 'war' }); break;
        case 'sack': this.add('fist', [B, ' pille les réserves de ', e.c.name]); break;
        case 'raid_end': this.add('sword', e.loot > 0 ? [B, ` s'enfuit de ${e.c ? e.c.name : 'là'} avec ${e.loot} de butin`] : [B, ` est repoussée de ${e.c ? e.c.name : 'là'}`]); break;
        case 'robbed': this.add('coin', [B, ' détrousse ', this.who(e.v, true)]); break;
        case 'hunt': this.add('sword', [`${e.c.name} envoie ${e.n} guerriers traquer `, B], 1); break;
        case 'hired': this.add('coin', [B, ' se loue à ', R(e.k), ` pour ${e.price} pièces d'or`], 1); break;
        case 'released': this.add('coin', [B, ' quitte le service de ', R(e.k)]); break;
        case 'leave': this.add('coin', [B, ', impayée, quitte ', R(e.k)], 1); break;
        case 'betray': this.add('skull', ['Trahison ! ', B, ', impayée, se retourne contre ', R(e.k)], { lvl: 2, herald: 'Les mercenaires trahissent !', tone: 'war' }); break;
        case 'settle': this.add('crown', [B, ' cesse d\'errer : ', this.who(e.u), ' fonde ', R(e.k)], { lvl: 2, herald: `${e.b.name} fonde un royaume`, tone: 'gold' }); break;
        case 'gone': this.add('skull', [B, " n'est plus : son dernier membre est tombé"], 1); break;
        case 'leader': this.add('fist', [this.who(e.u), ' prend la tête de ', B]); break;
        case 'lair': this.add('home', [B, ` fait son repaire dans les ruines de ${e.r.name}`]); break;
        case 'desert': this.add('skull', [this.who(e.u), ' déserte ', R(e.k)]); break;
        case 'exile': this.add('fist', [this.who(e.u), ' refuse de servir ', R(e.k), ' et prend le maquis']); break;
        case 'ruin': this.add('skull', [`${e.r.name} n'est plus qu'une ruine`, e.r.realm ? ` (${e.r.realm})` : ''], 1); break;
        case 'rebuilt': this.add('home', [R(e.k), ` rebâtit ${e.r.name} sur ses ruines`], 1); break;
      }
    });
    // la foi : tu es leur dieu (systems/Faith.js)
    game.bus.on('faith', (e) => {
      this.evAt = Chronicle.at(e);
      const k = e.k, R = (x) => this.realm(x), god = k && k.faith ? k.faith.god : 'le dieu';
      const G = (how) => { const s = el('span', { text: godAs(god, how) }); s.style.color = '#ffe07a'; return s; };
      switch (e.kind) {
        case 'prayer': this.add('pray', [R(k), ' te prie : « ', e.p.text, ' »'], e.herald ? { lvl: 1, herald: 'Une prière monte vers toi', tone: 'gold' } : 0); break;
        case 'answered': this.add('pray', [R(k), ' crie au miracle : ', G(), ' a exaucé sa prière !'], { lvl: 2, herald: 'Prière exaucée', tone: 'gold' }); break;
        case 'ignored': this.add('pray', ['Le silence ', G('de'), ' inquiète ', R(k)]); break;
        case 'altar': this.add('temple', [`${e.c.place} dresse un autel `, G('à')]); break;
        case 'shrine': this.add('temple', [R(k), ' élève un sanctuaire là où ', G(), ' s\'est montré']); break;
        case 'offering': this.add('coin', [`${e.c.place} fait offrande ${e.what === 'gold' ? 'd\'or ' : ''}`, G('à')]); break;
        case 'sacrifice': this.add('skull', [R(k), ' sacrifie ', this.who(e.u), ' pour apaiser ', G()], 1); break;
        case 'wrath': this.add('bolt', [R(k), ' tremble : ', G(), ' est en colère']); break;
        case 'omen': this.add('bolt', ['La foudre tombe sur les terres de ', R(k), ' : un présage']); break;
        case 'ally': this.add('bolt', [R(k), ' voit ', G(), ' frapper ', R(e.foe), ' à ses côtés'], 1); break;
        case 'smite_king': this.add('bolt', [G('Cap'), ' a frappé ', this.who(e.u), e.dead ? ', qui n\'a pas survécu' : ', qui a survécu'], { lvl: 2, herald: e.dead ? 'Le ciel foudroie un souverain' : 'Le ciel frappe un souverain', tone: 'war' }); break;
        case 'chosen': this.add('grace', [this.who(e.u), ' est touché par ta grâce : l\'élu ', G('de')], 1); break;
        case 'prophet': this.add('grace', [this.who(e.u), ` se lève : ${e.u.persona.sex === 'female' ? 'prophétesse' : 'prophète'} `, G('de'), ' chez ', R(k)], { lvl: 2, herald: 'Un prophète se lève', tone: 'gold' }); break;
        case 'prophet_dead': this.add('skull', [R(k), ' pleure son prophète ', this.who(e.u)], 1); break;
        case 'creed': this.add('scroll', [R(k), ' croit désormais que ', G(), ` aime ${e.what}`], 1); break;
        case 'doubt': this.add('pray', [R(k), ' doute ', G('de')], 1); break;
        case 'revival': this.add('pray', [R(k), e.fear ? ' tremble et revient ' : ' revient ', G('à')], 1); break;
        case 'feast': this.add('star', [`Fête de saison à ${e.c.place} en l'honneur `, G('de')]); break;
        case 'blamed': this.add('crown', [R(k), ' accuse ', this.who(e.u), ' d\'avoir offensé ', G()], 1); break;
        case 'cursed': this.add('skull', [R(k), ' est maudit : ', G(), ' le frappe sans relâche'], 1); break;
        case 'holywar': this.add('war', [R(k), ' part en guerre sainte contre ', R(e.foe), ', maudit ', G('de')], { lvl: 2, herald: 'Guerre sainte', tone: 'war' }); break;
      }
    });
  }

  band(b) {
    const s = el('span', { text: b.name });
    s.style.color = b.color;
    return s;
  }

  who(u, plain = false) {
    const s = el('span', { text: plain ? u.name : u.displayName });
    s.style.color = FACTIONS[u.faction].color;
    return s;
  }

  realm(k) {
    const s = el('span', { text: k.name });
    s.style.color = k.banner[3];
    return s;
  }

  // o : niveau (nombre) ou { lvl, at, herald, tone } ; at : individu, village, royaume,
  // navire ou point { x, y } (pixels iso) ; sans at, on prend le lieu de l'événement en cours.
  add(icon, parts, o = 0) {
    if (this.root.classList.contains('hidden')) return null;
    if (typeof o === 'number') o = { lvl: o };
    const lvl = o.lvl || 0, at = o.at !== undefined ? o.at : this.evAt;
    if (o.herald) this.announce(o.herald, o.tone, parts, at);
    const line = el('div', { class: `chron lv${lvl}` }, [el('img', { src: ICON_URL[icon], alt: '' }), ...parts]);
    line._life = LIFE[lvl];
    line._lvl = lvl;
    this.goes(line, at);
    this.root.prepend(line);
    this.trim();
    return line;
  }

  // Trop de lignes : on retire la plus ancienne parmi les moins importantes.
  trim() {
    while (this.root.children.length > MAX) {
      const kids = [...this.root.children];
      let victim = null;
      for (const c of kids) if (!victim || c._lvl <= victim._lvl) victim = c; // la plus basse, la plus ancienne (en bas)
      victim.remove();
    }
  }

  // Rend un élément touchable : la caméra glisse vers le lieu.
  goes(node, at) {
    const pos = this.locate(at);
    if (!pos) return;
    node.classList.add('go');
    node.addEventListener('click', () => {
      const p = this.locate(at) || pos; // un individu a pu bouger
      const cam = this.game.camera;
      cam.glideTo(p.x, p.y - 10, Math.min(cam.vw, cam.vh) / cam.cfg.viewDefault * 0.6);
      if (at instanceof Unit && at.alive && !at.aboard && this.game.units.includes(at)) this.game.select(at);
    });
  }

  // Position (pixels iso) d'un lieu d'événement, ou null.
  locate(at) {
    if (!at) return null;
    if (at instanceof Kingdom) {
      const c = (at.capital && !at.capital.dead && at.capital) || (at.settlements && at.settlements.find((c) => !c.dead)) || at.capital;
      return c ? this.locate(c) : null;
    }
    if (at instanceof Camp) {
      const w = this.game.world, lv = w ? w.level(at.tx, at.ty) : 0;
      return { x: (at.x - at.y) * 16, y: (at.x + at.y) * 8 - lv * 8 };
    }
    if (at instanceof Unit && at.aboard) return this.locate(at.aboard);
    if (typeof at.sx === 'number') return { x: at.sx, y: at.sy };
    if (typeof at.x === 'number' && !(at instanceof Unit)) return { x: at.x, y: at.y };
    return null;
  }

  // Lieu par défaut d'un événement du bus.
  static at(e) {
    return e.at || e.u || e.c || e.target || e.victim || e.k || e.a || null;
  }

  // ---- batailles : les morts ordinaires sont comptées sur une seule ligne
  battleDeath(v, killer) {
    if (this.root.classList.contains('hidden')) return;
    let b = this.battles.find((b) => Math.abs(b.tx - v.x) < BATTLE_R && Math.abs(b.ty - v.y) < BATTLE_R);
    if (!b) {
      let place = null, best = 25 * 25;
      for (const c of this.game.camps) {
        if (c.dead) continue;
        const d = (c.x - v.x) ** 2 + (c.y - v.y) ** 2;
        if (d < best) { best = d; place = c; }
      }
      const at = { x: v.sx, y: v.sy };
      b = { tx: v.x, ty: v.y, n: 0, sides: new Map(), at, idle: 0, line: null,
        title: place ? `Bataille de ${place.place}` : 'Combat en rase campagne' };
      this.battles.push(b);
    }
    b.n++;
    b.idle = 0;
    b.at.x = v.sx; b.at.y = v.sy;
    const k = v.home && v.home.kingdom;
    const key = k || v.faction;
    const side = b.sides.get(key) || { n: 0, name: k ? k.name : FACTIONS[v.faction].name, color: k ? k.banner[3] : FACTIONS[v.faction].color };
    side.n++;
    b.sides.set(key, side);
    if (!b.line || !b.line.isConnected) {
      b.line = this.add('sword', [], { lvl: b.n >= 8 ? 1 : 0, at: b.at });
      if (!b.line) return;
    }
    const parts = [el('img', { src: ICON_URL.sword, alt: '' }), el('b', { text: b.title }), ` : ${b.n} mort${b.n > 1 ? 's' : ''}`];
    const sides = [...b.sides.values()].sort((a, c) => c.n - a.n).slice(0, 3);
    if (sides.length > 1 || b.n > 1) {
      parts.push(' (');
      sides.forEach((s, i) => {
        if (i) parts.push(', ');
        const sp = el('span', { text: s.name });
        sp.style.color = s.color;
        parts.push(sp, ` ${s.n}`);
      });
      parts.push(')');
    }
    b.line.replaceChildren(...parts);
    b.line._life = Math.max(b.line._life, LIFE[1]);
    b.line.classList.remove('out');
    if (b.n >= 8 && b.line._lvl < 1) { b.line._lvl = 1; b.line.classList.replace('lv0', 'lv1'); }
    if (b.line !== this.root.firstChild && b.n % 5 === 0) this.root.prepend(b.line); // grande bataille : remonte
  }

  // ---- petite annonce en haut de l'écran (événements majeurs), sous la date
  announce(title, tone, parts, at) {
    if (!prefs.heralds) return; // réglage du menu : annonces coupées
    if (this.heralds.length >= HERALD_QUEUE) this.heralds.shift();
    const copy = parts.map((p) => (typeof p === 'string' ? p : p.cloneNode(true)));
    this.heralds.push({ title, tone: tone || 'gold', parts: copy, at });
    if (!this.herald) this.nextHerald();
  }

  nextHerald() {
    const h = this.heralds.shift();
    this.herald = h || null;
    const E = this.heraldEl;
    if (!h) this.root.style.top = '';
    if (!h) { E.classList.add('hidden'); return; }
    const fresh = el('div', { class: `herald panel ${h.tone === 'gold' ? 'gold' : ''} tone-${h.tone}` }, [
      el('span', { class: 'herald-title', text: h.title.toUpperCase() }),
      el('span', { class: 'herald-sub' }, h.parts),
    ]);
    h.t = HERALD_TIME;
    this.goes(fresh, h.at);
    fresh.addEventListener('click', () => { if (this.herald === h) h.t = Math.min(h.t, 0.3); });
    E.replaceWith(fresh);
    this.heraldEl = fresh;
    // la chronique passe sous l'annonce le temps qu'elle reste
    requestAnimationFrame(() => { if (this.heraldEl === fresh) this.root.style.top = `${Math.round(fresh.getBoundingClientRect().bottom + 4)}px`; });
  }

  // Temps qui passe (réel, gelé quand la partie est en pause) : effacements.
  tick(dt) {
    if (this.root.classList.contains('hidden')) return;
    const paused = this.game.paused;
    if (!paused) {
      for (const line of [...this.root.children]) {
        line._life -= dt;
        if (line._life <= 0.6 && !line.classList.contains('out')) line.classList.add('out');
        if (line._life <= 0) line.remove();
      }
      for (const b of this.battles) b.idle += dt;
      this.battles = this.battles.filter((b) => b.idle < BATTLE_END);
    }
    const h = this.herald;
    if (h) {
      h.t -= dt;
      if (h.t <= 0.4 && !this.heraldEl.classList.contains('out')) this.heraldEl.classList.add('out');
      if (h.t <= 0) this.nextHerald();
    }
  }

  clear() {
    this.root.replaceChildren();
    this.battles = [];
    this.heralds = [];
    this.herald = null;
    this.heraldEl.classList.add('hidden');
    this.root.style.top = '';
  }
  show() { this.root.classList.remove('hidden'); }
  hide() { this.root.classList.add('hidden'); this.heraldEl.classList.add('hidden'); this.heralds = []; this.herald = null; }
}
