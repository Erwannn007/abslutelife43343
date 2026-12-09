# ABSOLUTE LIFE — document de conception

> Monde vivant façon **WorldBox**, avec des individus qui ont une histoire façon
> **Nemesis** (*L'Ombre de la Guerre*). Décisions prises ensemble ; ce document sert
> de référence avant chaque étape de code. Le style visuel est décrit dans `CLAUDE.md`.

---

## 1. Vision

Le joueur est **un dieu qui observe**. Il fait apparaître des peuples à plusieurs endroits
du monde ; chaque groupe fonde un village, grandit, devient un royaume, fait la guerre,
capture des esclaves, se déchire de l'intérieur. Au milieu de tout ça, des **individus**
naissent, montent en grade, se font une légende : un simple gobelin peut devenir le
seigneur le plus craint du monde.

**Plus tard** : un **mode gestion** où le joueur prend le contrôle de son propre royaume.
L'architecture doit le prévoir dès maintenant (voir §10).

---

## 2. Les peuples

Peuples actuels : **humains (chevaliers)**, **samouraïs**, **Empire romain** (légionnaires),
**Empire ottoman** (janissaires), **gobelins**, **orcs**, **hommes-ours**. D'autres viendront
(pop culture autorisée, voir `CLAUDE.md` §0).

Chaque peuple a :

- ses **villageois** : hommes, femmes, enfants, anciens ;
- ses **métiers** : paysan, mineur, bûcheron, bâtisseur, chasseur/pêcheur, artisan… ;
- ses **soldats** : les 8 grades déjà en place ;
- ses **dirigeants** : roi/reine (ou chef de guerre, shogun, roi gobelin…), chefs de ville ;
- son **architecture** (huttes, maisons, mairie, caserne, mine, champs, remparts) ;
- ses tendances (agressivité, goût pour l'esclavage, natalité, préférence de terrain).

---

## 3. Les individus

### 3.1 Identité
Nom, peuple, **sexe**, **âge** (enfant → adulte → ancien, il vieillit et meurt de vieillesse),
métier ou grade, personnalité (tempérament, taille, traits — déjà en place),
**famille** (parents, enfants, conjoint) et **clan** (§5.3).

### 3.2 Mémoire et relations (Nemesis)
Chaque individu retient ses rencontres marquantes :
- « m'a laissé pour mort », « m'a épargné », « a tué mon frère / mon chef / mon enfant »,
  « m'a réduit en esclavage », « a combattu à mes côtés » ;
- relations qui en découlent : **rival juré**, **frère d'armes**, **maître / disciple**,
  **dette de vie**, **vengeance** (il traque celui qui lui a pris quelqu'un).

### 3.3 Renommée (séparée du niveau)
- Le **niveau** = sa force. La **renommée** = sa légende.
- Gagnée en battant plus fort que soi (énorme bonus quand l'écart de niveau est grand),
  en tuant un chef, en survivant, en se libérant de ses chaînes, en menant des raids.
- Effets : les ennemis peu courageux **fuient** en le voyant ; ses alliés se battent
  **mieux** près de lui ; il **attire** des partisans ; il devient une **cible** pour les
  ambitieux.
- Paliers de renommée : inconnu → connu → redouté → légendaire.

### 3.4 Surnoms gagnés
Attribués par ses exploits et affichés partout (fiche, chronique) :
« le Boucher », « Tueur de rois », « l'Increvable », « le Lâche », « Briseur de chaînes »,
« le Traître », « Mangeur d'hommes », « le Balafré »… (liste extensible par peuple).

### 3.5 Mort, KO et retours
- La mort est **définitive la plupart du temps**.
- Un combattant vaincu peut tomber **KO** au lieu de mourir. Le vainqueur choisit selon
  son tempérament : **achever**, **capturer** (esclave, §6) ou **épargner / abandonner**.
- Un ennemi **épargné ou laissé pour mort** peut **revenir** plus tard : **cicatrice visible**
  sur son sprite, rancune (« Tu aurais dû m'achever »), parfois plus fort.

---

## 4. Le monde

- Le monde doit offrir des **ressources** pour que les métiers aient un sens :
  arbres (bois), rochers et filons (pierre, fer, or), baies et gibier, eau / poissons,
  terres cultivables.
- Terrain plus varié à terme (forêts, collines, eau, montagnes) — toujours dans le style
  BRAINLESS (tuiles iso à hauteurs, flancs de terre).
- Le temps passe : jour / nuit, quatre saisons, années (âges des habitants) ; faune sauvage et domestique.

---

## 5. Villages, royaumes, clans (système WorldBox)

### 5.1 Fondation
- Le dieu fait apparaître des individus d'un peuple **à plusieurs endroits**.
- Des individus d'un même peuple proches les uns des autres **fondent un village** à un
  endroit adapté (feu de camp → mairie). Chaque fondation crée un **royaume distinct** :
  deux groupes de gobelins posés loin l'un de l'autre = **deux royaumes gobelins rivaux**.

### 5.2 Croissance
- Le village a des **frontières** (zone colorée aux couleurs du royaume), des **bâtiments**
  qui évoluent avec la population, des **réserves** (nourriture, bois, pierre, or).
- La population **grandit seule** : couples, naissances, enfants qui grandissent et
  prennent un métier ou deviennent soldats.
- Un royaume peut avoir **plusieurs villes** (colons qui partent fonder plus loin).

### 5.3 Clans et familles
- Les familles forment des **clans** avec un nom (« clan Croc-Noir ») et un chef de clan.
- Les clans comptent dans la politique : rivalités de clans, clan qui fait sécession.

### 5.4 Hiérarchie (tableau façon Nemesis)
**Roi / Chef suprême → Chefs de ville → Capitaines → Guerriers → Villageois → Esclaves.**
- Le roi est choisi parmi les plus renommés ; la succession peut être pacifique ou sanglante.
- Les capitaines commandent des groupes de guerriers pendant les raids et les guerres.

### 5.5 Diplomatie
- Relations entre royaumes : paix, méfiance, **guerre**, alliance, vassalité.
- Deux royaumes du **même peuple** peuvent se faire la guerre (orcs contre orcs).
- Raids pour piller, capturer des esclaves, venger un affront, conquérir un village.

### 5.6 Royaumes mixtes
Les royaumes peuvent être **mixtes** : esclaves convertis, déserteurs, mercenaires.
N'importe qui de renommé peut prendre le pouvoir, **même d'un autre peuple**
(un samouraï à la tête d'un clan d'orcs).

---

## 6. L'esclavage

- **Capture** : un vaincu KO peut être enchaîné (surtout par les peuples et tempéraments
  qui aiment ça : orcs, gobelins, sanguinaires, calculateurs).
- **Statut** : sprite avec **chaînes et haillons** ; il travaille (porte, mine, construit)
  et sert de **chair à canon** en première ligne pendant les guerres.
- **Destins** :
  - **soumission** → il est converti et rejoint le royaume ;
  - **évasion** → il rejoint les siens (avec une rancune) ;
  - **révolte** → plusieurs esclaves se soulèvent ensemble ;
  - **vengeance** → un ancien esclave devenu puissant revient détruire ses anciens maîtres
    (surnom « Briseur de chaînes », énorme renommée).
- Un royaume peut **libérer** les esclaves d'un village conquis.

---

## 7. Politique interne

- **Duels** : un capitaine ambitieux défie son chef ; le vainqueur prend la place.
- **Trahisons** : assassinat, ralliement à l'ennemi pendant une bataille.
- **Scissions** : deux factions qui se haïssent → le royaume se coupe en deux.
- **Fusions** : un royaume écrasé est absorbé par le vainqueur.
- **Rébellions** : une ville mécontente ou un clan puissant fait sécession.

---

## 8. La chronique

Le cœur narratif du jeu. Elle raconte les grands événements :
- « Snag, ancien esclave des orcs, est devenu chef de la Horde du Marais »
- « Grommash le Traître a poignardé son roi et pris le Clan du Croc »
- « Gnash, simple gobelin des cavernes, est désormais craint dans tout le monde »
- « Le royaume de Ferhaven a déclaré la guerre au Shogunat de l'Est »

Avec un historique consultable (livre des légendes).

---

## 9. Interface

- **Écran des royaumes** : liste, couleurs, population, villes, guerres et alliances.
- **Tableau de hiérarchie** (façon armée de Sauron) : roi en haut, capitaines dessous,
  portraits, surnoms, rivalités tracées entre eux.
- **Fiche d'individu** enrichie : famille, clan, métier, mémoire, relations, renommée,
  surnoms, cicatrices.
- **Frontières** colorées sur la carte, bannières des royaumes au-dessus des villes.
- **Navires** : colons, marchands et armées traversent la mer ; batailles navales et naufrages
  dans la chronique. Un royaume ne prend la mer que depuis ses **ports** (bâtis sur la rive,
  une flotte y mouille) ; sans port, seuls les fuyards bricolent une barque. Avec la **poudre
  à canon** (âge de l'acier), les navires de guerre deviennent des galions à canons qui tirent
  des bordées (navires ennemis, ennemis sur la rive) et les ports ont une batterie.
  Plus tard : pêche en mer.
- **Découverte du monde** : plus de distance magique ; on ne se fait la guerre, on ne s'allie
  qu'avec les royaumes que l'on connaît. On se découvre par la frontière (même île), par des
  **explorateurs** (en navire si l'on a un port), par le **commerce** (un marchand fait se
  connaître les deux royaumes et rapporte des rumeurs sur d'autres) et par les **émissaires**
  (reçus avec honneur, ils peuvent obtenir la paix ou sceller une alliance).
- **Créer sa carte** (façon WorldBox) : au menu, continent, archipel, plaine vierge ou océan
  vierge ; onglet Terrain pour peindre océan, eau, sable, herbe, prairie, forêt (avec ses
  arbres), roche, relever les montagnes et creuser, avec un pinceau de 5 tailles.
- **Barre d'outils à catégories** (façon WorldBox) : onglets Terrain, Peuples (et niveau), Animaux
  (une case par espèce), Nature (planter arbres, buissons, rochers, filons ; défricher),
  Pouvoirs (foudre, soin divin, fureur divine, élévation, gomme). « Regarder » toujours en tête.
  Plus tard : maudire, pluie, séisme, feu, catégories Civilisation et Terrain.

---

## 10. Architecture (prévoir le mode gestion)

- Séparer **décision** et **action** : l'IA d'un royaume produit des **ordres**
  (construire, recruter, attaquer, capturer…) exécutés par les systèmes. En mode gestion,
  c'est le joueur qui produira ces ordres pour **son** royaume ; les autres restent à l'IA.
- Un royaume a un « contrôleur » : `ai` (par défaut) ou `player` (plus tard).
- Données sérialisables : sauvegarde du monde en place (`systems/Save.js`, encodeur générique).
- Systèmes séparés et modulables : population, économie, construction, diplomatie,
  combat, mémoire/renommée, esclavage, chronique.
- Performance : des centaines d'habitants sur iPhone → grille spatiale, IA cadencée
  (tous ne réfléchissent pas à chaque image), sprites cuits à la demande et en cache.

---

## 11. Sprites à produire (énorme, et c'est voulu)

Pour **chaque peuple** :
- **villageois** : homme, femme, enfant, ancien (variantes de cheveux, peau, tenues) ;
- **métiers** avec leurs outils et animations : paysan (houe, semer, récolter),
  mineur (pioche), bûcheron (hache), bâtisseur (marteau), chasseur/pêcheur, porteur ;
- **soldats** : 8 grades (fait) ;
- **dirigeants** : roi/reine, chefs de ville, capitaines (insignes, capes, couronnes) ;
- **esclaves** : chaînes, haillons, animation de travail forcé, entraves ;
- **cicatrices** : œil crevé / bandeau, balafre, bras de fer, brûlure, bandages, jambe de bois ;
- **états** : KO à terre, porté, enchaîné, en fuite, en deuil, en fête ;
- **animations** : travailler, porter, manger, dormir, danser / fêter, se prosterner devant
  le roi, se battre en duel, s'agenouiller, mourir de vieillesse…

Et pour le monde :
- **bâtiments** par peuple (feu de camp, hutte, maison, mairie, caserne, mine, scierie,
  champs, enclos à esclaves, remparts, tour) avec plusieurs états (neuf, abîmé, ruine) ;
- **ressources** : arbres, rochers, filons, buissons à baies, gibier, eau ;
- **frontières** et **bannières** de royaume.

---

## 12. Feuille de route

1. ✅ **Individus Nemesis** (fait) : sexe, mémoire, relations, renommée, surnoms, KO, épargner /
   achever, retours avec cicatrices (sprites de cicatrices), chronique enrichie.
2. ✅ **Monde et ressources** (fait) : arbres, rochers, filons, baies, eau ; temps qui passe.
3. ✅ **Villageois et métiers** (fait) : sprites civils par peuple (hommes, femmes, enfants, anciens),
   métiers, travail, âges, naissances.
4. ✅ **Villages et royaumes** (fait) : chaque groupe isolé fonde son campement et son royaume
   (nom, couleur, bannière) ; les bâtisseurs élèvent maisons et grande salle propres à chaque
   peuple (moteur de volumes `render/solids.js`, `render/buildingArt.js`) ; la grande salle
   fait du campement un village ; territoire qui grandit avec les bâtiments (voile et
   frontière de couleur) ; souverain couronné (le plus renommé, puis ses enfants héritent),
   chefs de village ; clans (noms de famille hérités du père) ; colonies fondées par des
   couples quand le village est plein ; panneau des royaumes (bouton couronne) ; chronique.
   En attendant la diplomatie, **paix armée** : les soldats d'un village ne frappent que les
   intrus sur leur territoire (les soldats posés sans village se battent partout).
5. ✅ **Esclavage** (fait, `systems/Slavery.js`) : un vaincu K.O. peut être enchaîné (goût par
   peuple : orcs et gobelins surtout, plus les cruels) ; chasses aux esclaves annuelles des
   villages esclavagistes vers un voisin d'un autre peuple (les chasseurs assomment plutôt que
   de tuer) ; l'esclave change de camp (faction du maître, personne ne le frappe), porte
   haillons, collier et fers (`slaveLook` des modèles + variante `chains`), marche moins vite
   et fait le travail forcé (mine, bois, chantiers). Destins chaque année : soumission (il
   rejoint le royaume, qui devient mixte), évasion (il rentre chez les siens, avec une
   rancune envers son geôlier), révolte collective, libération par des soldats de son peuple
   qui passent tout près ; un ancien esclave qui tue 3 de ses anciens maîtres devient
   « Briseur de chaînes ». Reste pour l'étape 6 : chair à canon en première ligne,
   libération des esclaves d'un village conquis.
6. ✅ **Guerres et politique** (fait, `systems/Diplomacy.js`) : l'hostilité se juge par
   royaume (deux royaumes orcs peuvent se battre, un royaume orc et un gobelin s'allier) ;
   relations paix / méfiance / guerre / alliance avec une opinion qui bouge (morts, captures,
   chasses aux esclaves, frontières proches, temps) ; déclarations selon le goût de la guerre
   du peuple et le tempérament du souverain, alliés qui entrent en guerre, paix et trêve ;
   campagnes menées par un capitaine (ou le souverain) vers le village ennemi le plus proche ;
   conquête d'un village sans défenseurs (esclaves du peuple vainqueur libérés, vaincus
   enchaînés par les esclavagistes), royaume sans village absorbé ; duels pour le trône ;
   sécession d'un village lointain ; capitaines ; tableau de hiérarchie et relations dans le
   panneau des royaumes. Complété ensuite :
   - **Démographie façon WorldBox** (`systems/Population.js`) : naissances toute l'année
     (chaque couple, une demi-année de repos pour la mère, fécondité par peuple : gobelins
     > orcs > humains > ours), tant qu'il reste de la place et de la nourriture ; adulte à
     7 ans ; **enrôlement** : chaque village veut une part de ses adultes sous les armes
     (`ARMY_SHARE` par peuple, plus si le souverain est belliqueux ou en temps de guerre) et
     des villageois prennent les armes quand il en manque.
   - **Remparts et sièges** : un village d'au moins 3 maisons et 8 habitants trace un rempart
     carré (losange à l'écran) avec une porte par côté, bâti par tronçons (pierre crénelée,
     mur de plâtre à tuiles, pieux gobelins, palissade orque à os, rondins des ours ; tours
     d'angle). À l'approche d'une armée, les portes se ferment : les assaillants cognent le
     pan le plus proche ou la porte jusqu'à la brèche ; derrière ses murs on encaisse moins.
   - **Trahisons** : en pleine bataille, un lâche ou un prudent débordé passe à l'ennemi ; un
     traître ouvre les portes d'un village assiégé ; **assassinats** : un capitaine ou un chef
     cruel ou lâche poignarde le souverain et prend le trône (ses enfants le traqueront), ou
     est exécuté.
   - **Esclaves en première ligne** : orcs et gobelins poussent leurs esclaves devant
     l'armée (on les frappe, eux) ; ceux qui croisent les soldats de leur peuple sont libérés.
6 bis. ✅ **Sauvegardes et performances** (fait) : mondes sauvegardés façon WorldBox (sauvegarde
   auto toutes les 2 minutes et à la mise en arrière-plan, 6 emplacements avec miniature de la
   carte, « Continuer » sur l'écran titre), paquet compressé de quelques dizaines de Ko
   (`systems/Save.js`, `core/Storage.js`) ; le jeu tient des batailles de centaines de soldats
   en x3 (grille spatiale plate, A* sur tableaux typés et budget de chemins, atlas de sprites
   avec budget de cuisson, rendu à 60 images/s, effets plafonnés, morts et défunts allégés).
6 ter. ✅ **Relations, amour et familles** (fait, `systems/Social.js`) :
   - **Opinions** : chacun garde une opinion (-100 à 100) d'une dizaine de personnes qu'il
     côtoie ; elle monte en vivant, travaillant et dormant près d'elles, plus vite entre
     tempéraments qui s'accordent (calme + prudent, courageux + courageux…), descend entre
     caractères opposés (lâche / enragé, calme / sanguinaire). **Amis** et **rivaux**.
   - **Amour et mariage** : deux adultes libres du même peuple qui s'aiment se marient (cœurs,
     « Oui ! ») ; les célibataires courtisent ceux qui sont libres autour d'eux ; les
     prétendants éconduits ont le cœur brisé et en veulent au marié. L'épouse rejoint le
     village de son mari ; un mariage entre deux royaumes les rapproche (beaucoup s'il est
     royal). La nuit, les époux dorment côte à côte et les petits contre leur mère.
   - **Enfants** : surtout des couples mariés ; ils héritent du tempérament, des traits et de
     la carrure de leurs parents.
   - **Liaisons** : un marié qui n'aime plus son conjoint peut prendre un amant ; un enfant de
     la liaison a un vrai père caché. Découverte : jalousie (l'amant devient l'ennemi juré),
     pardon ou séparation ; l'enfant devient bâtard et perd ses droits au trône.
   - **Deuils et vengeances** : veuf ou veuve en deuil un an ; les proches d'une victime
     (conjoint, parents, enfants, frères, amis) jurent parfois de la venger, un villageois va
     jusqu'à prendre les armes ; le conjoint d'un captif jure la perte du ravisseur ; un
     soldat se jette sur qui attaque sa famille ; l'ennemi juré peut être un voisin.
   - **Succession** : les frères et sœurs de l'héritier peuvent lui contester le trône en
     duel (surtout un sanguinaire, un rival ou un bâtard).
   - Fiche : conjoint, liaison secrète, parents (et vrai père), frères et sœurs, enfants,
     amis, rivaux, noms touchables ; chronique des mariages, liaisons et serments des grands.
   - **Amours impossibles** :
     · **l'amour sans retour** : aimer quelqu'un qui ne vous aime pas (ou qui est pris) ; on
       refuse tous les autres, le chagrin monte ; on finit par oublier, par jurer la mort du
       rival (sanguinaire, enragé), par partir à la guerre pour oublier… ou on meurt de chagrin ;
     · **l'amour de jeunesse** : deux enfants inséparables, qui s'épousent souvent adultes ; si
       l'un se marie ailleurs, l'autre a le cœur brisé ; si l'un tombe, l'autre lui reste
       souvent fidèle ;
     · **la fidélité par-delà la mort** : un veuf sur cinq environ (bien plus pour un amour de
       jeunesse ou un vieux couple) ne se remarie jamais ; un vieux conjoint s'éteint parfois
       de chagrin peu après l'autre ;
     · **l'amour interdit** (royaumes ennemis, peuples différents, maître et esclave ; il naît
       souvent quand un guerrier épargne un ennemi de l'autre sexe) : les amants ne se frappent
       pas ; ils s'enfuient, déposent les armes et fondent leur propre clan (l'enlèvement d'un
       enfant de roi déclenche parfois une guerre), ou sont pris (un souverain cruel les fait
       exécuter, sinon on les sépare et l'amour devient sans retour) ; un maître affranchit
       l'esclave qu'il aime ; deux peuples d'un même royaume finissent par se marier.
6 quater. ✅ **Ambitions personnelles** (fait, `systems/Ambitions.js`) : chaque adulte peut
   nourrir un rêve, tiré selon son tempérament, son rang et sa situation, qui pèse sur ses choix
   et sur ceux des autres systèmes :
   - **porter la couronne** (guerrier) : il défie le roi plus tôt, complote ; las d'attendre,
     il soulève son village (sécession), poignarde le souverain ou le défie en duel ;
   - **devenir une légende** (guerrier) : las d'attendre, il choisit le plus renommé des
     ennemis proches comme ennemi juré ;
   - **devenir chef du village** : favori au choix du chef ; sinon il évince le chef si le
     village l'aime davantage ;
   - **fonder son propre village** : il part en premier quand le village essaime ; sinon il
     quitte tout avec son conjoint et ses enfants et fonde son propre royaume au loin ;
   - **devenir maître de son métier** : après un long ouvrage, il devient « Maître bûcheron »,
     « Maîtresse pêcheuse »… ;
   - **fonder une grande famille** : il se marie plus vite, a plus d'enfants ; sans enfants,
     il recueille un orphelin ;
   - **recouvrer la liberté** (esclave) : il plie moins et s'évade plus ;
   - **conquérir un voisin** (souverain) : il hait ce royaume, lui déclare la guerre ;
     **faire prospérer le royaume** (souverain) : moins de guerres, des colonies.
   Un rêve réalisé apporte renommée et chronique, puis un nouveau rêve ; un ancien qui n'y
   arrive plus y renonce ; la chronique raconte ceux qui meurent sans l'avoir réalisé.
6 quinquies. ✅ **Saisons et animaux** (fait, `systems/Time.js`, `systems/Fauna.js`) :
   - **Quatre saisons** par an (15 s chacune) : printemps fleuri (pétales), été, automne roux
     (feuilles qui tombent), hiver enneigé (chênes nus, sapins et rochers sous la neige, sol
     blanc, flocons). La nature pousse selon la saison et s'arrête l'hiver, on ne sème plus ;
     **pas de famine** : l'hiver se passe à chasser, pêcher et vivre du troupeau.
   - **Faune sauvage** : cerfs et sangliers (gibier), loups en meutes (chassent le gibier et
     les bêtes mal gardées), moutons, vaches, chevaux et poules sauvages. Troupeaux qui suivent
     un meneur, fuite devant les gens, sangliers qui chargent, petits au printemps, vieillesse.
   - **Chasseurs** : épieu lancé, gibier dépecé et rapporté (viande), chien qui les accompagne.
   - **Bergers** : dressent les bêtes sauvages (un loup devient chien), les soignent, les
     gardent et en abattent à l'automne (salaison) ; le troupeau se reproduit au printemps.
     Usages : **laine** (moutons, plus de naissances l'hiver), **lait** (vaches), **œufs**
     (poules), **chevaux** (labours plus rapides, guerriers en campagne plus rapides), chiens
     qui gardent le troupeau contre les loups.
   - Outils « animaux » (une case par espèce, onglet Animaux), chronique des bêtes.
6 sexies. ✅ **Commerce, routes, âges et technologie** (fait, `systems/Trade.js`,
   `systems/Roads.js`, `systems/Tech.js`, registre `entities/tech.js`) :
   - **Routes** : le sol s'use là où l'on passe (sentier, puis chemin) ; chaque village trace
     ses rues vers ses bâtiments ; une route commerciale empruntée deux fois devient une vraie
     route ; avec les **Chaussées**, les routes du royaume sont pavées. On y marche plus vite
     (jusqu'à +35 %) et les chemins (A*) les préfèrent ; les sentiers oubliés s'effacent.
   - **Commerce** : avec **la roue**, un village de 5 habitants envoie un marchand (deux avec un
     marché) vers le village le plus complémentaire (surplus contre besoins : nourriture,
     bois, pierre, laine, fer, or), même d'un autre royaume en paix ; cheval de bât s'il y en
     a ; il revient avec ce qui manque et de l'or. Les échanges rapprochent les royaumes ; un
     marchand n'est pas attaqué en temps de paix. Bâtiment **marché** propre à chaque peuple.
   - **Âges** : pierre, bronze, fer, acier, âge d'or. Le savoir vient des habitants, des
     villages, du commerce (et de l'or des coffres avec la banque) ; 18 techniques
     (agriculture, élevage, roue, marché, écriture, fer, fortifications, monnaie, médecine,
     acier, cartographie, banque, génie, légendes…) choisies selon les goûts du peuple. Trois
     techniques d'un âge font passer au suivant ; les recrues entrent au niveau de l'âge
     (équipement de bronze, de fer, d'acier) et les soldats sont rééquipés.
   - **Interface** : panneau des royaumes à onglets (Royaume, Savoir, Commerce) : frise des
     âges, recherche en cours, toutes les techniques touchables (effet expliqué) ; caravanes
     en route à suivre, routes commerciales, routes du royaume, et routes commerciales tracées
     sur la carte (pointillés dorés qui défilent). Chronique des découvertes et des âges.
6 septies. ✅ **Empire romain et Empire ottoman** (fait) :
   - **Romains** : légionnaires en tunique rouge, lorica segmentata, galea et grand scutum
     rouge et or, glaive en estoc ; grades Tiro, Légionnaire, Vétéran, Optio, Centurion (crête
     transversale, phalères), Tribun et Légat (cuirasse musclée), César (couronne de laurier,
     cuirasse d'or, aigle de la légion). Coups : estoc, coup de bouclier, **pilum** lancé,
     **tortue** (boucliers serrés : les alliés proches encaissent moitié moins), Gloire de Rome.
     Solides et disciplinés (armure, blocage), bâtisseurs de routes et de remparts, esclavagistes.
     Villageois en tuniques à clavi, stola et palla, sandales. Domus de stuc blanc et tuiles
     avec portique, **temple** de marbre à colonnes et fronton, remparts à chaînages de brique.
     Souverain : Empereur / Impératrice.
   - **Ottomans** : janissaires en dolama bleue, chalvar, bottes jaunes, börk blanc à cuiller
     d'or, grande moustache, kilij ; grades Azap, Janissaire, Sipahi (maille, casque à turban,
     kalkan), Ağa, Bey, Pacha (turban à aigrette), Grand Vizir (kavuk), Sultan (turban royal
     à trois plumes, caftan d'or, kilij légendaire). Coups : kilij, **tüfek** (mousquet :
     fumée et balle), **marche mehter** (les alliés frappent et courent plus vite), **salve**,
     Fetih (ruée). Villageois en chalvar, ceinture, turban et voile. Maisons à étage en
     encorbellement sous des toits en croupe, **grande salle à coupole** de plomb avec
     demi-coupoles, croissant d'or et minaret ; remparts à tours rondes coiffées de plomb.
     Souverain : Sultan / Sultane. Marchands et banquiers dans l'âme (marché, monnaie).
   Prochaines idées : cavalerie montée, religions qui réagissent au dieu.
6 octies. ✅ **Cour et surnoms** (fait) : onglet « Cour » du panneau des royaumes (tableau de
   hiérarchie, rivalités tracées, intrigues) ; une vingtaine de surnoms, dont des variantes par peuple.
6 nonies. ✅ **Hors des royaumes, façon Kenshi** (fait) : bandes errantes (brigands, compagnies de
   mercenaires, nomades) nées des déserteurs, des vaincus, des esclaves sans foyer ou venues
   d'ailleurs ; rançons, traques, contrats, trahisons, bandes qui s'établissent en royaume ; les
   villages morts tombent en ruine, servent de repaire, puis sont rebâtis.
6 decies. ✅ **La foi : tu es leur dieu** (fait, `systems/Faith.js`) : chaque royaume a son culte et
   te donne un nom (le Très-Haut, le Grand Kami, Tengri…). Ils lisent tes gestes comme des signes :
   la foudre est ta colère (ils apprennent que tu détestes ce que faisaient les frappés, et leurs
   ennemis croient que tu combats à leurs côtés), le soin ta miséricorde, la fureur et l'élévation
   ton goût de la guerre, la nouvelle **Bénédiction** (rayon de lumière) ce qui te plaît. Ils
   cherchent à te plaire : prières précises à exaucer (guérir le souverain, la victoire, délivrer
   d'une bande, bénir un champion, des récoltes, un signe), autels et prêtres, offrandes, sacrifices
   chez les peuples sanguinaires quand ils te croient en colère, fêtes de saison, sanctuaires là où
   tu as répondu, élus et prophètes, doute quand tu te tais, guerre sainte contre ceux que tu
   foudroies sans cesse ; leurs croyances changent leur conduite (guerre ou paix, travail,
   naissances, clémence). Fenêtre « Tes fidèles » et onglet « Foi ».
7. **Mode gestion** (plus tard) : prendre le contrôle d'un royaume.
