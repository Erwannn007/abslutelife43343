# ABSOLUTE LIFE — charte du projet et du style des sprites

Jeu **personnel** façon WorldBox : un monde en pixel art isométrique où l'on pose des
personnages qui vivent, se battent et évoluent tout seuls. PWA en JS vanilla (modules ES,
sans build), hébergée sur GitHub Pages et jouée sur iPhone depuis l'écran d'accueil.
Tout le visuel est **généré par code** : aucune image dessinée à la main dans des fichiers.

La conception du jeu (royaumes, Nemesis, esclavage, feuille de route) est dans
`docs/CONCEPTION.md` : la relire avant de commencer une étape.

Le style visuel est **le même que BRAINLESS** (`../BRAINLESS`, sa charte `CLAUDE.md` et ses
planches `docs/ref-*.png`). Tout ce qui est nouveau doit avoir l'air de sortir du même jeu.

---

## 0. Liberté de création : aucune limite

Ce projet est **strictement personnel**. Il n'a **absolument aucun but d'être sorti**,
vendu ou diffusé. Il n'y a donc **aucune limite** sur ce qu'on peut y créer :

- **les personnages de la pop culture peuvent être faits** (mangas, animés, films, séries,
  jeux vidéo, comics…), avec leur nom, leur apparence et leurs pouvoirs ;
- les créatures, univers et ambiances de n'importe quelle œuvre aussi ;
- on peut mélanger librement les univers (un samouraï contre un Nomu, un chevalier contre
  un héros d'animé…).

Quand on ajoute un personnage connu, on le refait **dans notre style** (modèle en capsules,
rampes de 4 tons, iso 2:1) en restant le plus fidèle possible à sa silhouette, ses couleurs
et ses signes distinctifs, comme le Nomu de *My Hero Academia* dans BRAINLESS.

---

## 1. Les règles d'or du style

1. **Pas d'images dessinées à la main.** On construit un modèle 3D (capsules + sphères) et on
   le « cuit » en pixel art au lancement avec `renderModel` (`js/render/raster.js`, repris
   tel quel de BRAINLESS). Les petits détails plats (herbes, icônes, interface) sont dessinés
   pixel par pixel dans un buffer (`makeBuffer` + `outlineBuffer`).
2. **Isométrique 2:1 strict.** Tuile = losange 32×16 px. Monde → écran :
   `x = (tx - ty) * 16`, `y = (tx + ty) * 8`, la hauteur se soustrait à `y`.
3. **Rampe de 4 tons par matière** (ombre, sombre, base, lumière). Jamais de dégradé lisse,
   jamais d'anti-aliasing.
4. **Lumière unique en haut à gauche, légèrement devant.** Les ombres tombent en bas à droite.
5. **Tramage Bayer 4×4** entre deux tons (fait automatiquement par `renderModel`).
6. **Contour « sel-out »** : pas de noir pur, c'est la couleur du pixel voisin assombrie
   (≈ 0.28 pour les modèles, 0.3–0.45 pour le dessin à la main), plus des lignes internes
   quand une partie passe nettement devant une autre (groupes différents).
7. **Grain par `hash(x, y, seed)`** : ~15 % de pixels assombris, ~7 % éclaircis (fourrure,
   feuillage, terre…). Jamais de motif régulier visible.
8. **Couleurs saturées mais pas fluo.** Le néon est réservé aux effets (lames légendaires,
   magie, yeux qui brillent).
9. **Tout bouge un peu** : respiration au repos, herbe qui ondule au vent, étendards et capes.
10. **Lisible à la taille réelle.** Un personnage fait ~20 à 60 px de haut à l'écran. Un détail
    de moins de 2 px ne se voit pas. Toujours juger un sprite à ×1 **et** agrandi.

## 2. Les modèles de personnages (`js/render/models/`)

Un modèle = un fichier qui exporte `{ anims, looks, headHeight, pose(anim, t), parts(pose, look) }`,
inscrit dans `models/index.js`. Il est cuit automatiquement en **8 directions** pour chaque
image de chaque animation, à chaque niveau et à chaque taille (cache rogné, `SpriteCache.js`).

- **Coordonnées du modèle** : `x` = droite, `f` = avant, `z` = haut, en pixels avant `scale`.
  Un humain fait ~27 unités de haut (tête vers z = 21).
- **Parties** : `{ a:[x,f,z], b?:[x,f,z], r1, r2?, ramp, tex?, group? }` (capsule de a à b, ou
  sphère sans b). `tex(p)` renvoie un ton (0–3), une couleur `[r,g,b]` ou `null` (trou).
- **Squelette** : jambes et bras en cinématique inverse (`ik`), haut du corps qui se tord
  (`twist`), se penche (`lean`) et respire (`bob`). Fonction `U()` = repère du haut du corps.
- **Poses** : `basePose()` + `keyed(base, [{t, p}], t)` pour les actions (coups, sorts), sinus
  pour les cycles (marche, galop). Paramètres libres par modèle (`jaw`, `ear`, `pitch`,
  `headUp`, `lift`, `wave`…).
- **Armes** : `weapon(parts, main, direction, { kind, len, blade })` dans `common.js`
  (dague, lance, cimeterre, gourdin, hache, grande hache, couperet, bâton). Au repos, l'arme
  se tient **en travers ou levée**, jamais pointée vers la caméra (sinon elle disparaît).
- **Chute et mort** : `applyFall`, sang avec `applyBlood`, bonds avec `liftAll`.
- **Silhouette avant tout** : chaque peuple doit se reconnaître à sa forme seule
  (chevalier droit et carré, gobelin bossu à grandes oreilles, orc voûté aux épaules énormes,
  homme-ours rond avec bosse et museau…).

### Sprites plats (réglage « Sprites : plats », par défaut)

Deuxième style, façon simulateur de dieu : êtres **minuscules** devant les cases (adulte ~11 px,
**proportions d'adulte, pas de grosse tête** : tête 3, torse 4, jambes 4 ; gobelin ~8, orc et
homme-ours ~11 en plus large ; bêtes 5 à 10 px), **un pixel de dessin = un pixel
de jeu**, une seule vue (**trois quarts face** pour les gens, **profil** pour les bêtes), tournée
vers la droite et retournée en miroir vers la gauche (de face / de dos : il garde son côté),
**2 à 4 images** par animation, aplats de 2–3 tons, contour sel-out (`outlineBuffer` 0.35).
Habit à la **couleur du royaume** (`k.banner`) pour lire les camps de loin. Ombre réduite
(`Renderer`), barres de vie à la hauteur du sprite (`u._fH` lu par `headHeightOf`).
- `render/flat/flatArt.js` (JS pur) : `bakeFlat(desc, anim)` → buffers `FW×FH`, pieds en `AX, AY`.
  Humanoïdes `figure` (morphologies `MORPH` : human, child, goblin, orc, bear, dwarf, elf, lizard,
  skeleton, insect ; `DRESSED` = habillées comme les humains ; `PEOPLE` avec `hairs` (`HAIR_SETS`),
  `eye`, `mounted` → `rider()` : cheval `quad` + cavalier posé dessus, robe `HORSES[sp.horse]`). **Une
  tenue par niveau** : table `LEVELS[peuple][niveau - 1]` (`helm`, `crest`, `body`, `cape`,
  `longCape`, `shield`, `w` / `len` / `glow`, `mask`, `paint`, `pad`, `flag`, `glowEyes`…, couleurs en
  rampes, `BAN` = couleur du royaume), ombrage 3 tons (`block` : haut et gauche clairs, droite
  sombre). Villageois et esclaves : `civSpec` (même format ; outils `JOB_TOOL`, tenues par
  culture, haillons et fers). Armes et outils : `weaponAt`. Couronne posée sur la coiffe.
  Animations `FLAT_ANIMS` ; `flatAnim(nom)` ramène les animations des modèles détaillés
  (`ALIAS`). Mort : humain couché d'un quart (+ sang), bête couchée sur le flanc.
- `render/flat/FlatSprites.js` : description mémorisée sur l'individu (`_fD`), bandes cuites
  par apparence × animation (droite puis gauche), LRU `MAX` ; `Renderer.drawUnit` s'en sert si
  `prefs.flat` (navires : toujours le modèle détaillé). Portraits et icônes restent détaillés.
- Réglages joueur : `core/prefs.js` (`prefs`, `setPref` : `seasons`, `dayNight`, `flat`, `heralds`).
- Planche : `node tools/flatsheet.mjs out.png peoples|levels|civs|animals|anims [zoom]`
  (`levels` : `TYPE=roman`, 8 niveaux × 4 poses ; `anims` : `TYPE=orc LV=8 ANIMS=walk,attack`, `CIV=1` ;
  `riders` : cavaliers de chaque peuple cavalier + la Reine des fourmis et Meruem).

### Sprites chibis (réglage « Sprites : chibis », troisième style)

Petits êtres plats **vus de face**, façon simulateur de dieu en basse résolution, **même taille que
les sprites plats** (adulte ~10 px, un pixel de dessin = un pixel de jeu). Tête de 3 px, buste large,
bras avant tendu (arme), bras arrière plié (bouclier carré), deux pieds sombres. **Pas de contour** :
aplats clairs à deux tons (ton 3 de la rampe, ombre au ton 2 sur la colonne droite) et pixels de
détail (ceinture à boucle d'or, emblème, épaulières, plumets…). **Ombre en bloc** dans le sprite :
noir translucide (`SHADOW_A`), trois rangées sous les pieds (largeur du corps, +1 px de chaque
côté, largeur du corps) ; `Renderer` ne dessine alors pas sa propre ombre.
- `render/flat/chibiArt.js` (JS pur) : `bakeChibi(desc, anim)` → buffers `CW×CH`, pieds en `CAX, CAY`.
  Gabarits `MORPH` (`tw` impair centré, `th`, `hw`, `leg`), `poseOf`, `figure`, `weaponAt`, bêtes
  `quad` / `hen`, `rider`, `queen`, mort `laid`, ombre `shadow` / `footprint`.
- Mêmes descriptions (`flatDescOf`), mêmes tenues par niveau (`LEVELS`, `civSpec`, exportés par
  `flatArt.js`) et mêmes animations (`FLAT_ANIMS`) que les sprites plats : seul le dessin change.
- `FlatSprites` prend un style (`FLAT_STYLE` / `CHIBI_STYLE`) et recopie l'alpha ; `Renderer.chibi`
  sert si `prefs.flat && prefs.chibi` (peuples `flatOnly` compris). Portraits : `flatIconCanvas(d, Z, style)`.
- Réglage : `spriteStyle()` / `setSpriteStyle('flat' | 'chibi' | 'detailed')` (`core/prefs.js`) ;
  bouton du menu à trois états (plats → chibis → détaillés).
- Planche : `STYLE=chibi node tools/flatsheet.mjs out.png peoples|levels|civs|animals|riders|anims [zoom]`.

### Évolutions (`looks`)

Chaque personnage a **8 niveaux**, chacun avec **son propre équipement** (tableau `LOOKS`) :
plus le niveau monte, plus le personnage grandit (`scale`), plus l'équipement est riche
(cuir → fer → acier → or), et les derniers niveaux ont des éléments légendaires (lame qui
brille, yeux lumineux, couronne, auréole, runes, cape royale).

### Animations

Communes : `idle walk attack attack2 combo spin special charge cast cheer hurt die`
(+ `leap throw` pour les peuples sauvages). Chaque modèle les interprète **à sa façon** :
le même nom d'animation doit donner un mouvement propre au personnage (ex. `charge` =
ruée bouclier en avant pour le chevalier, galop à quatre pattes pour l'homme-ours).
Toute animation nouvelle s'ajoute dans `anims` du modèle (`frames`, `fps`, `once`).

### Rampes de référence (`common.js`, objet `C`)

| Matière | Rampe (ombre → lumière) |
|---|---|
| Peau humaine | `#7a4632 #b5714f #e0a27a #f6c9a0` |
| Acier | `#353b48 #626b7c #9aa3b4 #dfe5ee` |
| Or | `#6b4a10 #b0851e #e0b23a #ffe07a` |
| Bleu royaume | `#1a2a4a #2a4474 #3d62a0 #5d88c8` |
| Laque rouge | `#4a0c14 #8a1626 #c42838 #ec5a5e` |
| Peau gobeline | `#2a3a10 #4a6a1c #6f9a2c #9cc54a` |
| Peau orque | `#1c2a1a #34502c #4f7440 #6f9a58` |
| Fourrure brune | `#2a170c #4a2c16 #6e4424 #946036` |
| Lame légendaire | `#6fa8e8 #b4d8ff #e6f4ff #ffffff` |
| Lame maudite | `#4a0810 #8a1020 #d02030 #ff6a50` |

Toute nouvelle matière : 4 tons, même luminosité d'ombre et même saturation que ce tableau.

## 3. Le monde

- Un **continent** généré (`world/generator.js`, passes successives) : mer profonde, eau,
  plages, herbe, prairie, forêt, roche ; **relief** en marches de 8 px (`levels`, jusqu'à 4)
  avec falaises de terre, de sable ou de roche (`render/tileArt.js`).
- **Eau** sur une couche à part, animée en 4 images, sous la terre (`render/Terrain.js`).
- **Objets** (`world/objects.js`, sprites dans `render/objectArt.js`) : chênes et sapins
  (grappes de sphères, 4 images de balancement au vent), buissons, baies, rochers moussus,
  filons de fer et d'or, cailloux. Les objets `solid` bloquent le passage, **sauf** ceux marqués
  `pass` (arbres, rochers, filons : on les traverse comme dans WorldBox) ; murs, portes fermées,
  maisons, chantiers, feux et tas bloquent. Les remparts se bâtissent par-dessus les arbres.
  Les grandes salles plus larges qu'une case (`foot: 1` : pyramides des Égyptiens et des
  hommes-lézards, montagne des nains, `BIG_HALL` dans `objects.js`) bloquent aussi leurs 8 voisines
  (`World.cellWalk`, tenu à jour par `setObj`).
- Les personnages suivent le relief (`gz`), contournent l'eau et les obstacles (`World.steer`).
- **Temps** (`systems/Time.js`) : jour / nuit (teinte du ciel, lucioles), jours, années, âge ;
  **4 saisons** de 15 s (`SEASONS` avec `grow`, `time.season`, `isWinter`, événement `newSeason`).
  Visuels de saison : sol (`tileBuffer(…, season)`, morceaux de terrain par saison), herbe
  (`SEASON_COLS`), arbres / buissons / rochers (`objectArt` + `SeasonArt` qui cuit la saison
  suivante petit à petit), teinte du ciel et météo (neige, feuilles, pétales) dans `Renderer`.
  **Fondu** (`render/seasonMix.js`, `time.seasonMix` = `{ from, to, p }` sur 6 s autour de la
  frontière) : chaque case change à son propre seuil (bruit par plaques), sol (`STAGES`
  marches, morceaux recuits), herbe et arbres lisent `mix.seasonAt(tx, ty)`.
  **Réglages** (menu, `core/prefs.js`, gardés dans `localStorage`) : `clock.seasons = false` fige
  l'été (`season`, `seasonMix`, libellé sans saison ; les bêtes mettent bas une fois l'an) et
  `clock.dayNight = false` donne le plein jour (`dayFrac` = midi, `isNight` faux). Les jours et
  les années passent toujours.
- **Faune** (`entities/Animal.js` registre `SPECIES`, `systems/Fauna.js`) : les animaux ne sont
  pas des `Unit` (liste `game.animals`, grille à part) mais se dessinent comme elles. Modèles
  quadrupèdes et poule dans `render/models/beasts.js` (`quadPose` / `quad`, `animalLook`,
  drapeaux `sexed` / `seeded` / `harness` qui réduisent les sprites à cuire). Sauvages en
  troupeaux (meneur), buts dégagés (`openSpot`, `crowd`), chemins A* courts quand la ligne
  droite est barrée (`goTo`, `clear`, budget `pathBudget`), fuite, prédation (loups, chiens), petits au printemps (`spring`),
  vieillesse (`year`). Métiers `hunter` (épieu, projectile `spear` avec `onLand`) et `herder`
  (dresser, soigner, abattre, garder) via `fauna.hunterTask` / `herderTask` / `track` /
  `finish` appelés par `Work`. Produits : laine (`wool`), lait et œufs (`food`) ; chevaux
  (`c._horses`) : labours et campagnes plus rapides. Sauvegarde `fauna.encode` / `decode`.
  Outils `animalTool(espèce)` (onglet Animaux) ; chronique `fauna`. Bêtes au plus : `MAX_ANIMALS`.
- Touffes d'herbe au vent (`render/Grass.js`, `Wind.js`), scène triée par diagonales.
- **Types de monde** (`WORLD_KINDS` dans `generator.js`, choisis au menu) : `continent`,
  `islands` (archipel autour de centres tirés au hasard), `flat` (plaine vierge) et `ocean`
  (océan vierge) ; les mondes vierges (`blank`) n'ont ni ressources ni bêtes. **Europe**
  (`world/europe.js`) : vraie carte, côtes en lon / lat (`MAINLAND`, `ISLANDS`, mers intérieures
  et lacs `SEAS`, pair-impair), montagnes `RANGES`, climats flous (toundra, taïga, steppe,
  Méditerranée, Sahara), posée droite dans le losange (`lonLat(S, tx, ty)`, nord en haut) ;
  tailles propres (`WORLD_KINDS.europe.sizes` : moyen 150, immense 400), les autres grisées au menu.
  Tailles de monde : petit 48, moyen 96, grand 160, immense 280 (`CONFIG.WORLD_SIZES`).
- **Vue de carte** (`render/Overview.js`) : la caméra dézoome jusqu'à voir tout le monde
  (`Camera.minZoom` d'après les bornes) ; façon WorldBox, dès qu'une case fait moins de
  `OVERVIEW_TILE` px (ou au-delà de `OVERVIEW_PIXELS`), `Renderer.renderOverview` dessine une image
  du monde **à plat** (une case = `SUB` × `SUB` pixels, rangées = `ty`) posée en iso par une
  transformation affine sans lissage (`Overview.place`) : losanges 2:1 exacts, sans trou, à tout zoom.
  Relief par ombrage (bord éclairé en haut à gauche, ombre en bas à droite là où le sol descend), forêts,
  territoires voilés à liseré vif d'un demi-pixel de case, maisons du royaume en sombre ; refaite quand le
  terrain ou les frontières changent (1,5 s au plus). La carte n'a pas de hauteur : points, marques de
  guerre, fanions, `RealmTip.at` et le pinceau (`Game.useTool` sans correction de hauteur, aperçu
  `Overview.drawCursor`) s'y posent à plat. Êtres = points (gens : couleur du royaume, bêtes, navires),
  `drawRealmNames` : un fanion par royaume (nom, habitants ; sans chevauchement), ni nuit ni météo.
  **Fiche de royaume** (`ui/RealmTip.js`, `game.realmTip`) : en vue de carte (`Renderer.mapView`), survoler
  un territoire à la souris (`Input.move`) ou le toucher avec « Regarder » (`Input.up` → `pick`, fiche
  épinglée) affiche une fiche près du pointeur (souverain, villages, habitants, soldats, guerres) ;
  la toucher ouvre le panneau des royaumes sur lui. Le royaume est éclairci et ses ennemis en guerre
  clignotent lentement en rouge (`Overview.drawFocus`, masques `paintMask` refaits quand le choix ou
  la carte change, rendus par `dropFocus` hors vue de carte).
- **Marques de guerre** (`render/WarMarks.js`, à l'écran, taille fixe, toujours visibles ; s'effacent
  quand on zoome près) : **une flèche par front**, du village de l'attaquant (`raid.from`, sinon son
  village le plus proche de la cible) jusqu'au village du défenseur, couleur du royaume, épaisseur
  selon l'effectif, nombre de guerriers à la queue (`count`) ; anneau et flammes des sièges, épées des
  mêlées d'au moins `BIG_BATTLE` combattants, épées à côté
  du fanion (`warring`). **Flèches de bord** (`drawEdges`) : sièges et grandes mêlées, `EDGE_MAX` au
  plus ; toucher une flèche (`edgeAt`, mode `edge` de `Input`) = `camera.glideTo`.
- **Fenêtre Guerres** (`ui/WarPanel.js`) : guerres en cours (drapeaux, forces, morts `r.dead`,
  villages pris `r.taken`, avantage) et terminées (`diplomacy.past`, 12 au plus, remplie par
  `Diplomacy.endWar` : vainqueur ou match nul) ; toucher une guerre = caméra sur le front.
- **Contrôles** (`core/Input.js`) : avec un outil, appuyer et glisser peint tout de suite (petit
  délai `PAINT_DELAY` pour laisser arriver le 2ᵉ doigt d'un pincement) ; doigt immobile = phase
  `hold` (relever / creuser / adoucir continuent, outils `repeat`) ; 2 doigts = déplacer / zoomer
  (un trait de moins de `CANCEL_TIME` est effacé par `cancel`). Pouvoirs (outils `tap` : foudre,
  soin, fureur, élévation) : toucher = lancer, glisser = déplacer, appui long (`HOLD_TIME`) puis glisser
  = en lancer tout le long. Foudre : `effects.bolt(x, y, h, burn)` (branches, éclair d'écran
  `flashT`, brûlure au sol `scorch` dessinée sous la scène par `effects.drawGround`). Souris : clic droit = déplacer,
  survol = phase `hover`. Aperçu du pinceau : `game.cursor` / `cursorOn`, `tool.radius(game)`,
  `Renderer.drawCursor`. Les traits sont interpolés (aucun trou quand le doigt va vite).
- **Éditeur de carte** (onglet Terrain : 7 sols, relever, creuser, aplanir, adoucir ; chaque trait
  est annulable : `world._undo`, `undoTerrain`, bouton « Annuler ») : `World.paint(tx, ty, tile, niveau)` (l'eau noie les
  objets et efface les routes, grille praticable et `touch` tenus à jour) ; le rendu suit par
  `terrain.changed` (couche d'eau versionnée comme la terre) et `grass.refresh` ; fin de trait :
  `fauna.habitat()`. Les bâtiments, remparts, feux et tas ne sont jamais repeints.
- Aperçu d'un monde sans navigateur : `node tools/worldview.mjs <taille> out.png [graine] [zoom]`.

## 3 bis-0. La mer et les navires

- **Système** `systems/Navy.js` : `world.isle` (île de chaque case de terre) et `world.sea` (mer
  de chaque case d'eau), rives par île (`coast`), recalculés par `navy.scan()` au chargement
  et à la fin d'un trait de l'éditeur de carte. `isleAt(x, y)`, `trip(a, x, y, b)` (port
  d'embarquement et rive d'arrivée, gardés une minute), `waterPath` (largeur d'abord, lissé).
- **Transparent pour les autres systèmes** : `Work.goTo` demande d'abord `navy.steer(u, x, y)` ;
  but sur une autre île → marche au port (`Work.walk`), embarquement (`board`), départ quand
  le navire est plein (`CAP`) ou que personne n'arrive plus, traversée, débarquement (`land`),
  retour au port, démonté après 90 s à quai. On ne prend la mer que pour un vrai voyage
  (`u.raid`, `u.runTo`, tâche de commerce, rejoindre sa maison) ; `findEnemy` ignore les
  ennemis d'une autre île. Passager : `u.aboard` (hors grille, hors IA, non dessiné, jamais
  sauvegardé : au chargement `navy.reset` remet tout le monde à terre).
- **Navire** `entities/Boat.js` (dessiné comme une unité) : usage `war` / `trade` / `colony`
  selon les passagers, modèle `render/models/boat.js` (`boatLook({ kind, banner })`, animations
  `idle sail sink`). Planche : `CW=70 CH=60 node tools/sheet.mjs boat out.png`.
- **Ports** : bâtiment `port` (`BUILDINGS.port`, objets `port_<peuple>_<o>`, jetée vers +x -x +y
  -y, art `port()` dans `buildingArt.js`, planche `PORTS=1 node tools/buildings.mjs out.png`),
  bâti par `Kingdoms.findPortSpot` (rive d'une vraie mer, `navy.seaSize`) ; `c.buildings`
  garde `o`. Marine : `portsOf(k)` (gardé 2 s : `{ c, tx, ty, o, isle, sea, bx, by, ex, ey }`),
  `portFor`, `canSail(k, île, x, y)`, `reaches(k, x, y)`, `trip(…, P)` (on embarque en `ex ey`,
  le navire mouille en `bx by`), flotte au port (`dockFleet`, `moored` : jamais démontée).
  **Sans port, pas de mer** (sauf fuyards `runTo` et colons qui rentrent) : guerre
  (`maybeMarch`), commerce (`Trade.partner`), chasses aux esclaves, colonies lointaines,
  proies des rois conquérants, explorateurs et émissaires le vérifient. Événement `realm` `port`.
- **Canons** : technique `gunpowder` (âge 3, `k.bonus.guns`). Navire de guerre `cannon`
  (`setKind(kind, cannon)`, `boatLook({ cannon })` : trois canons par bord, plus de rames).
  `Navy.cannons` (appelé par `battles`) : bordée (`broadside`) vers un navire ennemi
  (`GUN_RANGE`) ou des ennemis sur la rive ; batterie des ports (`PORT_RANGE`, royaumes en
  guerre). Boulet = projectile `ball` en cloche avec `onLand` → `impact` (coque, gerbe d'eau,
  explosion sur la terre). Événement `war` `cannon`.
- **Guerre sur mer** : colonies au-delà de la mer (`Kingdoms.colonySpot` cherche plus loin quand
  l'île est pleine), campagnes allongées (`raid.sea`), batailles navales (`battles`, un navire
  de guerre attaque aussi marchands et colons ennemis), naufrage (`sink` : noyés). Chronique :
  `war` `landing sea_battle sunk`, `realm` `overseas`. Au plus `MAX_FLEET` navires par royaume.

## 3 bis. Villageois, métiers, campements

- Chaque peuple a ses **villageois** (`civ` dans `unitTypes.js`) : humains = modèle `villager`
  (cultures `west` / `east`), gobelins, orcs et hommes-ours = leur propre modèle. Chaque modèle
  exporte `civLook({ sex, age, job, seed })` : tenue selon le sexe, l'âge (enfant, adulte,
  ancien) et le métier (outil en main).
- **Métiers** (`entities/jobs.js`) et **animations de travail** communes (`WORK_ANIMS` /
  `workPose` dans `common.js`, adaptées à chaque morphologie) : `chop mine gather hoe hammer
  fish carry play`. Outils dans `weapon()` : hache, pioche, houe, marteau, canne à pêche, canne.
- **Travail** (`systems/Work.js`) : chercher, travailler, rapporter au campement ; nature qui
  repousse (souches → pousses → arbres, baies, blé en 3 stades).
- **Campements** (`entities/Camp.js`) : feu de camp, tas de ressources, stock, population.
- **Population** (`systems/Population.js`) : naissances au fil de l'année (couples,
  `FERTILITY` par peuple), enrôlement (`ARMY_SHARE`), métiers selon les besoins (`jobs` :
  nourriture, bois, pierre), voyageurs du sexe qui manque (`wanderer`) ; chaque année (60 s de jeu) : âge
  adulte (métier ou les armes), anciens, mort de vieillesse.
- Apparence d'un individu = `u.gfx` (`soldierGfx` / `civGfx` dans `SpriteCache.js`).
- Planche des villageois : `CIVS=west node tools/sheet.mjs villager out.png` (ou `east`, `rome`,
  `ottoman`, ou un autre modèle).
- **Peuples** (16) : chevaliers, samouraïs, Romains (`roman`, faction `rome`), Ottomans (`ottoman`,
  faction `ottomans`), gobelins, orcs, hommes-ours ; puis, **en sprites plats seulement**
  (`flatOnly: true` dans `unitTypes.js`, toujours dessinés à plat même avec « Sprites : détaillés » ;
  leur `model` détaillé n'est qu'un modèle de repli pour les durées d'animation) : Vikings (`viking`),
  Elfes sylvains (`elf`, archers), Nains (`dwarf`, `mine` 0,6 : minent plus vite), Hommes-lézards
  (`lizard`), Égyptiens (`egypt`, pyramide), Mongols (`mongol`, cavaliers montés), Morts-vivants
  (`undead`, FERTILITY 0), Démons (`demon`, Muzan au niveau 8), Hommes-insectes (`insect`, Meruem au
  niveau 8). `type.life = [base, aléa]` : durée de vie (elfes, nains, démons, morts) ; l'âge des
  anciens suit la durée de vie (`Unit.ageGroup`). **Dons** `systems/Peoples.js` : qui est tué par un
  mort-vivant se relève parmi eux (`raise`, événement `life` `raised`) ; démons régénérés la nuit,
  rongés au soleil (rien sans cycle jour / nuit). Haines ancestrales `FOES` (Diplomacy).
  **Chevaux de selle** (même fichier) : peuples `type.riders` (chevaliers, samouraïs, Romains, Ottomans,
  Égyptiens, morts-vivants : guerriers de niveau 3 et plus ; `type.horseFolk` = Mongols : tous, troupeau
  de 16 chevaux, `Fauna.maxOf` / `capOf`) ; toutes les 2 s (`mounts`) un cheval dompté libre du village
  (on garde un étalon et une jument) suit son cavalier (`a.mountFor`) puis il est en selle (`saddle`,
  `mount`) : `u.mount` ↔ `a.rider` (jamais sauvegardé, `UNIT_SKIP` ; ressellé après chargement).
  Monté : `Fauna.carry` (le cheval suit le cavalier, ni loups ni berger), pas dessiné à part,
  `speedMul` ×1,45 (×1,6 Mongols) ; mort ou embarquement → `Fauna.dismount`. Dessin : plat = `d.mount`
  (robe du cheval) → `rider()` ; détaillé = cheval puis cavalier levé de 9 px (`Renderer.drawUnit`).
  Un Mongol posé par l'outil arrive en selle (`Game.spawnUnit` → `peoples.spawned`).
  **Archers** `type.archer` (Mongols, elfes) : `AISystem.kite` (recule devant un fantassin, attend son
  arc au lieu de charger) ; coups `horsebow` et `parthian` (tir parthe).
  **Raids vikings** `type.raider` : toutes les 55 à 95 s (`pillages`), `pillage(c)` choisit un village
  riche, au bord de l'eau (`coastal`) ou outre-mer (`navy.canSail`), envoie jusqu'à 8 pillards
  (`u.raid.kind = 'pillage'`, `loot` / `goal`, fin dans `Slavery.updateRaid` → `pillageOver`) ; sur place
  `loot` (réserves → `u.booty`, flammes), au retour `unload` (réserves du village). Captures en plus.
  `WarMarks` : flèche et écusson d'armée, flammes quand le village est mis à sac (`raid.sacked`).
  **Reine des fourmis** : à la fondation d'un royaume insecte (`realm` `kingdom`, ou `hives` pour les
  anciens), `queenFor` pose `u.queen` (immobile : `AISystem.queen` ; ×6 PV dans `setLevel`, ni K.O. ni
  capture) ; `k.hive = { queen, eggs, royal, king, lost }` ; un œuf toutes les ~13 s (3 vivres, `hatch` :
  ouvrier ou soldat) ; au 8ᵉ, l'œuf royal (24 s) → `kingBorn` : **Meruem** (niveau 8, sprite `meruem`),
  souverain ; la Reine meurt en le mettant au monde. Sprite plat `queen()` (`d.queen`). Bus `people` :
  `cavalry pillage sack pillage_back pillage_fail queen royal_egg king_born queen_dead` (Chronicle). Coups :
  flèches (`arrow` `arrowrain` `horsebow` `crossbow`, projectile `arrow`), orbes `soul` `blood` `acid`
  (`ORB` dans `Projectiles.js`). Objets de ces peuples : liste `THIRD` de `objects.js`, ajoutés
  après les ports (un peuple à la fois). Un peuple nouveau touche : `unitTypes.js`,
  `factions.js`, son modèle, sa culture de villageois (`civLook`), ses coups (`moves.js`), ses
  noms (`names.js`), le titre du souverain (`Kingdom.kingTitle`), les tables par peuple
  (`FERTILITY`, `ARMY_SHARE`, `WALL_HP`, `PEOPLE_AGGR`, `SLAVER`, `CULTURE`), son architecture
  (`BUILD`, `WALLS`, `AWNING` dans `buildingArt.js`) et `PEOPLES` dans `world/objects.js`
  (**toujours en fin de liste**, ses objets sont ajoutés après tous les autres pour ne pas
  décaler les numéros des sauvegardes). Planche : `P=roman,ottoman node tools/buildings.mjs out.png`.

## 3 ter. Villages et royaumes

- **Bâtiments** en volumes (boîtes, toits à deux pans, cônes, cylindres) cuits par
  `render/solids.js` (moteur de BRAINLESS) ; architecture de chaque peuple dans
  `render/buildingArt.js` (maison, grande salle, chantier), sprites faits à la demande.
  Planche : `node tools/buildings.mjs out.png [zoom]`. Ce sont des objets du monde
  (`house_<peuple>`, `hall_<peuple>`, `site` dans `world/objects.js`).
- **Colonie** (`entities/Camp.js`) : stock, bâtiments, chantier, capacité, territoire
  (`world.owner`), chef. **Royaume** (`entities/Kingdom.js`) : nom, couleur, capitale,
  colonies, souverain (`u.ruler` → couronne via la variante). Noms dans `entities/names.js`.
- **Surnoms** (`EPITHETS` dans `systems/Nemesis.js`, du plus prestigieux au plus modeste, l'infamie
  passe devant) : régicide, tueur de rois, briseur de chaînes, conquérant, usurpateur, traître,
  mangeur d'hommes, boucher, coupeur de têtes, rebelle, chasseur d'esclaves… ; variantes par peuple
  (`people`, ex. *Hitokiri*, *Hache-Sanglante*). On garde `u.epithetId` (`epithetRank` = anciennes
  sauvegardes) ; un exploit nouveau : un compteur dans `u.deeds` + `nemesis.checkEpithet(u)`.
- **Système** `systems/Kingdoms.js` : chantiers, bâtisseurs, village, territoire, succession,
  colonies. Villageois guidés par A* (`World.findPath`).
- Interface : panneau des royaumes `ui/RealmPanel.js` (bouton couronne), onglets `realm` / `court` /
  `tech` / `trade`. **Cour** (`ui/Court.js`, tableau de hiérarchie façon Nemesis) : souverain et
  héritier, capitaines, chefs de village, champions (renommée ≥ « Connu »), ennemis jurés venus
  d'ailleurs ; traits SVG entre les portraits (`links` : `rank nemesis crown rival friend kin`) et
  liste des intrigues ; toucher un portrait = fiche + caméra. Sur la carte
  (`Renderer.drawBorders`) : voile du royaume plus soutenu sur deux bandes le long de la
  frontière, frontière épaisse avec liseré sombre ; `drawLabels` : fanions de nom au-dessus
  des villages (la capitale porte le nom du royaume ; très dézoomé, capitales seules).
- **Envies des peuples** (`entities/drives.js`, `DRIVES` / `driveOf(type)`) : `expand` (fréquence des
  colonies), `build` (maisons plus tôt, chantiers plus rapides), `army` (part de l'armée en paix),
  `reach` (distance des colonies), `early` (essaime avant la grande salle), `desc` (affiché dans
  `RealmPanel`). Romains, gobelins et Ottomans très expansionnistes, hommes-ours casaniers.
  **Aucun plafond de colonies** : un royaume s'étend jusqu'à toucher ses voisins (`colonySpot`
  refuse les cases d'un autre royaume, espacement via `campsNear`, grille de carrés de 16 cases),
  puis outre-mer s'il a un port. Chaque colonie tente sa chance toutes les `COLONIZE_EVERY` (8 s,
  tours décalés `c._ct`) ; population voulue `max(7, 14 / expand)` (moins quand le monde est
  peuplé, `game.crowd`) ; un village enclavé ne cherche plus qu'une fois par an (`c._full`).
  Maisons en bois seul, grande salle `{ wood: 14, stone: 4 }` ; `findSpot` cherche d'abord un
  terrain plat puis le relief (rayon 10). Sans chantier, le bâtisseur coupe du bois ; les ouvriers
  cherchent jusqu'à `SEARCH_FAR` quand il n'y a rien autour (`Work.findTask`). En paix, l'armée
  suit le développement du village (`Population.armyTarget`) et les gardes patrouillent tout le
  territoire (`AISystem.wander`). **Plafond doux** `CONFIG.POP_BUDGET` (1100 habitants) : au-delà
  de 70 %, les naissances ralentissent (`Population.crowdK`).
- **Esclavage** `systems/Slavery.js` : capture (choix `capture` dans `Nemesis.decide`), chasses
  aux esclaves (`u.raid`), destins annuels, libération, révolte (`u.rebel`), retour au village
  (`u.runTo`). Un esclave a `role: 'slave'`, `u.slave = { master, origin… }` et prend la faction
  de son maître. Apparence : `slaveLook(L)` dans chaque modèle civil + variante `chains`.
  Planche : `CIVS=west SLAVES=1 node tools/sheet.mjs villager out.png`.
- **Guerres et politique** `systems/Diplomacy.js` : `hostile(a, o)` est la seule règle
  d'hostilité (IA, coups, projectiles) ; relations par paire de royaumes (`rel(a, b)`),
  campagnes (`u.raid` avec `kind: 'war'`), conquête, duels (`u.duel`), sécessions,
  capitaines (`k.captains`), trahisons (`defect`, portes ouvertes), assassinats
  (`assassinate`), esclaves au front (`u.front`). Chronique : événements `war`.
- **Remparts** (`Kingdoms.planWalls`, `c.walls = { R, ring, hp, sealed }`) : objets
  `wall_<peuple>_<u|v|c0..c3>`, `gate_…` / `gatec_…` (porte fermée pendant `c.siege`),
  sprites dans `buildingArt.js` (`WALLS`). Siège : `AISystem.siege` + coup `siege` →
  `Kingdoms.hitWall`. Planche : `node tools/walls.mjs out.png [zoom] [rayon]`.

## 3 ter-bis-00. Hors des royaumes : bandes errantes et ruines (façon Kenshi)

- **Système** `systems/Bands.js` (`game.bands`, après `peoples` dans `Game.update`). **Bandes**
  (`bands.list`, objets ordinaires sauvegardés par `Save.js` : `doc.bands`) : `{ kind, name, leader,
  members, spot (centre, aussi cible des traques), goal, mode (roam raid lair settle), target, stock,
  loot, hire, until, foes, lair, banner, color }`. Membre : `u.band` (et `u.home = null`).
  `brigand` (ennemis de tous : rançonnent les villages plus faibles qu'eux, au moins 3 ; détroussent
  les marchands ; repaire dans une ruine), `mercenary` (louée par un royaume en guerre, payée en or
  chaque année, se joint à ses campagnes `raid.kind === 'war'` ; impayée : part ou trahit et se fait
  brigande), `nomad` (paisible, finit par s'établir). Toute bande riche et lasse d'errer peut
  **s'établir** (`settle` : la moitié pose les armes, `foundCamp`, le chef devient souverain).
- **Origines** : hors-la-loi `u.outlaw` (+ `outlawWhy`, `outlawT`) réunis par `gather` toutes les 2 s :
  déserteurs (`year` : royaume qui perd sa guerre ou a faim, `exile(u, 'desert')`), vaincus qui ne
  ploient pas le genou (`Diplomacy.conquer` → `exile(u, 'conquest')`), esclaves libérés sans foyer
  (`AISystem.runHome`) ; bandes venues d'ailleurs (`arrive`, `ARRIVE_EVERY`, `maxBands()` selon la
  taille du monde). Les soldats posés par l'outil ne sont jamais des hors-la-loi.
- **Hostilité** : `Diplomacy.hostile` → `bands.hostile(a, o, ba, bo)` pour une bande non louée ;
  `Diplomacy.kOf(u)` = `band.hire` pour une compagnie louée (elle compte pour son employeur).
  `b.foes` : royaumes qui la traquent. **Traque** : un village pillé envoie ses guerriers
  (`raid = { kind: 'hunt', target: b.spot }`, fin dans `Slavery.updateRaid`).
- **IA** : `AISystem` → `bands.steer(u)` quand il n'a ni adversaire ni campagne ; un membre de
  bande ne cherche pas d'ennemi à 32 cases.
- **Ruines** : `Kingdoms.abandon` → `bands.makeRuin(c)` : maisons `ruin_s`, grande salle `ruin_l`,
  remparts `ruin_w` (objets en fin de `OBJECTS`, traversables, art `ruin()` dans `objectArt.js`),
  tas et chantier effacés ; registre `bands.ruins` (`MAX_RUINS`) avec les restes des réserves.
  Une bande en fait son repaire (`mode: 'lair'`, elle fouille les décombres) ; un village voisin la
  reprend (`Kingdoms.colonize` → `ruinSpot`, `clearRuin`, `rebuilt` : matériaux récupérés, ancien nom).
- **Affichage** : couleurs de la bande sur les sprites plats (`flatDescOf`, employeur si louée),
  points de la vue de carte, fanion au-dessus du groupe (`Renderer.drawLabels`), section « Bandes
  errantes » et liste des ruines dans `ui/WarPanel.js`, ligne de bande dans `UnitCard`. Événements
  `band` (Chronicle) : `formed arrive raid sack raid_end robbed hunt hired released leave betray settle
  gone leader lair desert exile ruin rebuilt`.
- La carte des objets est un `Uint16Array` (plus de 256 sortes d'objets) ; une ancienne sauvegarde
  (un octet par case) est relue telle quelle.

## 3 ter-bis-0. Connaissance des royaumes

- **Système** `systems/Contacts.js` : `k.known` (Set, sauvegardé), `knows(a, b)`, `linked(a, b)`,
  `learn(a, b, how)`, `meet` (réciproque). **Aucune limite de distance** : la diplomatie
  (`Diplomacy.year`, `relationsOf`) ne lit que les paires liées ; une déclaration de guerre fait
  se connaître les deux royaumes.
- Découverte (`how`) : `border` (villages proches sur la même île, chaque année), `explorer`
  (`sendExplorer` : `u.mission = { kind: 'explore', k, x, y, t, stops, leg, found }`, étapes
  `waypoint`, rive de son île sans port, voit à `SIGHT`), `trade` (`traded` appelé par la vente,
  `rumor` : un royaume que le client connaît), `envoy` (`sendEnvoy`, `embassy` : opinion,
  paix, alliance, refus, outrage), `war`.
- `AISystem` appelle `contacts.step(u, dt)` pour un individu en mission ; `Unit.title` :
  Explorateur·rice, Émissaire. Événements `realm` `contact explorer explored envoy envoy_go`.
  Le commerce va chercher loin un royaume connu (`range * 2.5`), un inconnu seulement tout près.

## 3 ter bis. Relations, amour et familles

- **Système** `systems/Social.js` (après la diplomatie dans `Game.update`) : un huitième des
  individus par passage de 0,25 s, voisins lus par la grille spatiale (jamais `game.units`).
- **Opinions** `u.bonds` : `Map` individu → nombre (-100 à 100), 10 au plus (la plus tiède est
  oubliée, jamais le conjoint, la famille, l'amant ni un prétendant) ; `social.opinion(u, o)`,
  `shift`, `setOpinion`. Accord des tempéraments : `COMPAT` / `compat(a, b)`. Amis ≥ `FRIEND`,
  rivaux ≤ `RIVAL`. Chaque année, les morts et les simples connaissances sont oubliés.
- **Couple** : `u.spouse`, `u.married` (année), `u.lover` (liaison), `u.widowOf`, `u.mourn`
  (fin du deuil) ; enfants : `trueFather` (vrai père caché), `bastard` (reconnu, exclu de la
  succession dans `Kingdoms.onDeath`). Parenté : `isKin`, `siblingsOf`, `linkOf`.
- **Naissances** (`Population.births`) : mère tirée parmi les femmes mariées (poids 1) ou non
  (0,2) ; `inherit()` transmet tempérament, traits et carrure ; `social.born()` crée les liens.
- **Vengeance** : `hostile()` (Diplomacy) est vrai aussi entre un individu et son ennemi juré ;
  `AISystem.pickEnemy` favorise qui attaque la famille ; `social.rivalry()` après une succession.
- Événements `family` : `wedding`, `affair` (`what` : `jealous` / `forgive` / `divorce`), `vow`.
  Souvenirs : `married heartbroken divorced betrayed widowed lost_child lost_parent
  lost_sibling lost_friend spouse_taken`. Effet `effects.heart()`, icône `heart`.
- **Amours impossibles** (même fichier) : `u.longing` + `u.grief` (amour sans retour, `pine`),
  `u.sweetheart` (amour de jeunesse, `youth`), `u.faithfulTo` + `u.pineT` (fidélité, `fidelity`,
  mort de chagrin `sorrowDeath` → événement `death` sans tueur, `u.sorrow`), `u.forbidden`
  (`obstacle` : `enemy` / `slave` / `type` ; `secret`, `elope` → `runTo.elope`, arrivée par
  `arrive` depuis `AISystem.runHome`, `unbind`, `caught`). `isEnemy` épargne l'amant interdit ;
  un ennemi épargné (`legend` `spare`) peut faire naître l'amour. Événements `family` :
  `sorrow faithful longing elope caught freed` ; `wedding` porte `sweet` et `mixed`.
- Les opinions sont sauvegardées en liste plate (`$mu` dans `Save.js`).

## 3 ter ter. Ambitions personnelles

- **Système** `systems/Ambitions.js`, une fois par an (`newYear`) : registre `AMBITIONS`
  (`label`, `weight(u)`, `done(u)`) — `crown glory chief found master family freedom conquest
  prosper`. `u.ambition = { kind, since, tries, job?, from?, target?, goal?, won? }`,
  `u.achieved` (rêves réalisés), `u.regrets`, `u.mastery` (titre « Maître … » dans `Unit.title`),
  `u.deeds.work` (charges rapportées, `Work.deposit`), `u.adoptedBy`.
- Frustration après `FRUSTRATION` ans (`pursue`) : sécession, assassinat, duel, chef évincé,
  départ au loin (`setOff` → `runTo.found` / `runTo.follow`, arrivée `arrive` depuis
  `AISystem.runHome`), adoption, défi, guerre.
- Les autres systèmes lisent `game.ambitions.wants(u, kind)` : Diplomacy (duel, complot,
  agressivité du roi), Kingdoms (chef, colons), Slavery (évasion), Social (cour), Population
  (naissances). Un nouveau rêve : une entrée dans `AMBITIONS` + son geste dans `pursue`.
- Événements `ambition` : `done frustrated giveup unfulfilled` (chronique).

## 3 ter ter bis. La foi : le joueur est leur dieu

- **Système** `systems/Faith.js` (`game.faith`, après `peoples` dans `Game.update`, un passage par
  seconde). État par royaume `k.faith` (objet ordinaire, sauvegardé tout seul) : `god` / `cult`
  (`GODS` par peuple ; dans une phrase : `godAs(nom, 'de' | 'à' | 'ô' | 'Cap')`), `devotion` (ferveur
  0–100), `favor` (ce qu'ils croient que tu penses d'eux, -100–100), `fear`, `creed` (ce qu'ils croient
  que tu aimes : `war work rites blood mercy family`, signé, `CREED`), `prayer`, `prophet`, `sites`
  (sanctuaires), `log` (journal de l'onglet Foi), `doubt`, `cursed`, `workK` / `birthK` (effets).
- **Lecture des gestes** (appelés par `tools/tools.js`) : `onBolt` (colère : faveur et croyances en
  baisse pour ce que faisaient les frappés, `activityOf` / `mark` lus **avant** le coup ; témoins en
  guerre contre eux : « le dieu combat à nos côtés »), `onHeal` (clémence), `onFury` / `onRaise`
  (guerre), `onGrace` (pouvoir **Bénédiction**, rayon `effects.beam` : ce que faisaient les bénis
  plaît), `onPlant`. Deux grâces = élu (`u.deeds.graces`), survivant de la foudre `u.deeds.smitten` ;
  surnoms `prophet chosen smitten` (Nemesis).
- **Prières** (`wish`) : `heal` (souverain blessé ou vieux), `victory`, `band`, `champion`, `punish`,
  `harvest` (3 plantes), `sign` ; portées par le prêtre (bulle `drawBubbles` au-dessus de lui), une
  année pour répondre (`answer` : miracle, sanctuaire `holySite`, croyance ; `ignore` : doute).
- **Rites** (`c.rite`, passager ; `Work.findTask` donne `riteTask`, fin `riteDone`) : prière, offrande
  (réserves), sacrifice d'esclave (peuples `BLOODY`, dieu cru en colère), fête de saison. Autel
  `c.altar` (objet `altar`, flamme sacrée), prêtre `c.priest` / `u.priest` (`priestTitle`), prophète.
- **Effets** : `warLean(k)` (Diplomacy : guerre ou paix), `mercyLean(u)` (Nemesis : épargner),
  `workK` (Work), `birthK` (Population) ; maudits (`favor` très bas) : le peuple accuse son souverain ;
  souvent foudroyé = « maudit », guerre sainte des dévots (`holyWars`, `r.holy`).
- **Interface** `ui/Faith.js` : bouton mains jointes du HUD (nombre de prières), fenêtre `FaithPanel`
  (toucher une prière : caméra + bon pouvoir choisi, `goToPrayer`), onglet « Foi » du panneau des
  royaumes (`faithTab`, `RealmPanel.openOn(k, 'faith')`). Chronique : bus `faith`
  (`prayer answered ignored altar shrine offering sacrifice wrath omen ally smite_king chosen prophet
  prophet_dead creed doubt revival feast blamed cursed holywar`).

## 3 ter ter ter. Lois du monde (réglages de la simulation)

- **Registre** `core/laws.js` : `LAW_GROUPS` (Vie, Royaumes, Guerre, Foi), chaque loi `{ id, label, desc,
  steps | bool, def }` ; objet `laws` lu directement par les systèmes, `setLaw`, `resetLaws`, `changedLaws`,
  gardé sur l'appareil (`localStorage`, comme `prefs`), valable pour toutes les parties.
- Lectures : `births` `lifespan` (Population), `army` = taille des armées (`Population.armyTarget` : part et
  plafond des soldats ; `Diplomacy.maybeMarch` : sous ×1 seuls les meilleurs partent, à ×3 et plus aucun garde ne reste), `work` `nature` (Work), `animals` (`Fauna.spring`),
  `expand` (`Kingdoms.update`), `lore` (Tech), `war` (`Diplomacy.declare` refuse toute guerre), `aggr`,
  `damage` (CombatSystem), `slavery` (`wantsCapture`, `maybeRaid`), `bands` (`gather`, `arrive`),
  `pillage` (raids vikings), `faith` `prayers` `patience` `rites` `doubt` `sacrifice` `holyWar` (Faith ;
  « Religion : non » efface prières et rites et cache le bouton des prières du HUD).
- **Fenêtre** `ui/WorldLaws.js` (`game.laws`), ouverte par le bouton « Lois du monde » du menu (nombre de lois
  changées) : onglets par famille, curseurs − / + et interrupteurs oui / non, « Par défaut ».
  Une loi nouvelle : une entrée dans `LAW_GROUPS` + sa lecture là où elle agit.

## 3 ter quater. Commerce, routes, âges et technologie

- **Routes** (`world/World.js`) : `world.road` (usure 0–255) et `world.pave` ; seuils `TRAIL`,
  `ROAD`, `WORN` (plafond de l'usure naturelle), `BUILT` (routes tracées, jamais effacées) ;
  `roadStage(i)` 0–3, `roadSpeed`, `wear`, `layRoad`, `touch` (recuit des morceaux de terrain,
  `world.ver`). A* moins cher sur les routes. Dessin `roadBuffer` (`tileArt.js`) d'après les 4
  voisines. Système `systems/Roads.js` : rues des villages (`street`), routes commerciales
  (`link`), effacement et pavage annuels, `stats(k)`.
- **Commerce** `systems/Trade.js` : métier `merchant`, `GOODS`, réserves, `partner`,
  `merchantTask` (cheval de bât `a.caravan`), `finish` aller / retour, `c.routes` (Map village →
  `{ trips, value, year }`), `routesOf(k)`, `caravans(k)`. Bâtiment `market`. Événement
  `trade` (`first`).
- **Technologie** : registre `entities/tech.js` (`AGES`, `TECHS` avec `age cost needs desc fx`,
  `CULTURE`, `bonusOf`) ; système `systems/Tech.js` (`has`, `bonusAt`, `rate`, `learn`, `ageUp`,
  `rearm`, `recruitLevel`). Royaume : `k.age`, `k.techs`, `k.lore`, `k.research`, `k.ages`,
  `k.bonus` (cache `_bonus`). Les effets se lisent dans `k.bonus` (atk, hp, grow, herd, build,
  lore, wall, gold, range, siege, births, life, recruit, bank). Une technique nouvelle : une
  entrée dans `TECHS` (+ lecture de son effet là où il agit). Événements `tech` (`learn`, `age`).
- **Buff** de coup (`hit.buff`) : `damage`, `speed`, `guard` (dégâts reçus ×guard, tortue),
  `label`, `color`, `r` (alliés). Projectiles : `bomb bolt axe spear pilum shot`.
- **Interface** : `RealmPanel` à onglets `realm` / `tech` / `trade` ; `game.routeView` = royaume
  dont les routes commerciales sont tracées (`Renderer.drawRoutes`).

## 3 quater. Sauvegardes (façon WorldBox)

- **Encodeur** `systems/Save.js` : `serialize(game)` → paquet binaire (JSON + tableaux bruts de
  la carte), `deserialize(game, bytes)`. Générique : un lien vers un `Unit`, un `Camp` ou un
  `Kingdom` devient son numéro, un objet ordinaire partagé (campagne suivie par une armée)
  n'est écrit qu'une fois, les `Set` / `Map` / tableaux typés sont gérés. **Un nouveau champ
  est donc sauvegardé tout seul** ; un état passager (cible, chemin, image d'animation…) va
  dans `UNIT_SKIP` (les champs qui commencent par `_` sont des caches, jamais sauvegardés).
  Une **nouvelle classe** rangée dans l'état doit être ajoutée à l'encodeur (sinon elle est
  ignorée, avec un avertissement en console).
- Les défunts dont un vivant se souvient (parents, ennemi juré, ancien maître) restent en
  **fantôme** réduit (`GHOST`) ; les ancêtres plus lointains ne sont pas gardés.
- **Stockage** `core/Storage.js` : IndexedDB (fiche + miniature à part du monde), gzip natif
  (`CompressionStream`). **Interface** `ui/SaveMenu.js` : sauvegarde auto + 6 emplacements,
  miniature de la carte (`render/minimap.js`), poids affiché, bouton « Retour » toujours visible. « Continuer » sur l'écran titre.
- **Sauvegarde auto** toutes les 2 min de partie et quand l'appli passe en arrière-plan.
- Ordre de grandeur : grand monde de 40 ans, 400 habitants, 29 colonies ≈ **80 Ko** (dont les
  opinions), ~20 ms.
- Vérifier un changement de l'état : sauvegarder, charger, re-sauvegarder ; les deux paquets
  doivent être identiques (comparés par entité, voir l'historique du dépôt).

## 3 quinquies. Performances (iPhone, des milliers d'individus en x3)

- **Le lag vient de la simulation, pas du dessin** (mesuré : la carte en tuiles coûte ~1 % du
  temps ; à 1500+ individus, la simulation fait 90 %). Mesurer avant de toucher au visuel.
- **Une seule « forme » d'objet par classe** : tous les champs qu'un système pose plus tard sur
  un `Unit`, un `Animal`, un `Camp` ou un `Kingdom` sont **déclarés à `undefined` à la fin du
  constructeur** (liste commentée). Sans ça, chaque individu avait sa propre forme pour le
  moteur JS (684 formes pour 734 individus) et toute la simulation était ~4× plus lente.
  **Un champ nouveau sur un individu = l'ajouter à cette liste.** Jamais de `delete` sur eux.
- **Boucle** (`core/Loop.js`) : au plus `BUDGET` ms de simulation par image ; si l'appareil peine,
  des pas sont fusionnés (pas plus long, jusqu'à `MERGE` pas et `MAX_DT` s de jeu) puis le retard
  est oublié (le monde ralentit au lieu de figer l'écran ; avant : spirale jusqu'à 8 images/s).
  Les tirs droits avancent par petits bonds (`Projectiles.update`) pour ne rien traverser.
- **Valeurs gardées le temps d'un pas** (`core/tick.js`, `TICK.n` avancé par `Game.update`) :
  `Camp.population`, `radius`, `cap`, `isVillage` (recomptés aussi si `members.size` ou le nombre
  de bâtiments change). `Diplomacy.rel` garde la relation sur le royaume (`_rc`, oubliée quand
  `gen` change : table vidée ou rechargée).
- **Gardes d'un village** : `AISystem.intruders(c)` = étrangers sur le territoire, revus 4 fois
  par seconde pour tout le village ; chaque garde choisit dans cette liste (plus de recherche à
  10 cases par garde). `pickEnemy` filtre par distance **avant** la diplomatie.
- Soldats au repos (ni cible, ni campagne, ni peur) : un pas sur deux, pas double, comme les
  villageois. « Débordé ? » et l'ennemi qu'on fuit sont revus 4 fois par seconde.
- `PhysicsSystem` parcourt les cases de la grille (chaque paire une fois, aucune requête).
- Dessins répétés à chaque image = cuits une fois puis recopiés (pointes et plaques des flèches
  de guerre, lucioles tirées une fois par monde) ; pas de chaîne `rgba(…)` neuve par image.
- En « Sprites : plats », aucun sprite détaillé n'est cuit d'avance au lancement.
- Banc d'essai : grand monde, 12 peuples, x3, Chromium (Playwright) ; ~1500 vivants : 9 → 59
  images/s ; ~2100 : 41 → 6 ms par pas de simulation.

- **Jamais de boucle sur `game.units` dans du code appelé par individu** : la grille
  spatiale `game.grid.query(x, y, r, tampon)` (tableaux plats, aucune `Map`) ne lit que les
  cases utiles. `findEnemy` cherche d'abord à 4 cases, puis dans le rayon utile.
- **Chemins** : `World.findPath` (A* sur tableaux typés, tas binaire) passe par `Work.goTo`,
  qui ne recalcule que si le but a bougé d'une case ou toutes les 4 s, dans la limite de
  `game.pathBudget` calculs par pas (sans budget, on garde l'ancien chemin). Budget de nœuds
  épuisé : `findPath(…, partial = true)` renvoie le chemin vers la case la plus proche du but
  (`.partial`, recalculé au bout) au lieu de foncer tout droit dans un mur. `World.walkable` lit une grille d'octets tenue à jour
  par `setObj`.
- **Sprites** (`SpriteCache.js`) : atlas de pages 1024×1024 (8 au plus, la plus ancienne est
  vidée), rangement apparence → animation → [direction × image] sans chaîne de caractères ;
  **budget de cuisson de 3 ms par image** : au-delà, une image voisine déjà prête sert le temps
  de cuire la bonne. Dessin par `drawSprite` (le flash blanc est fait au vol).
- Rendu plafonné à 60 images/s (écrans 120 Hz) ; textes flottants rendus une fois puis
  gardés ; particules (1400) et textes (40) plafonnés ; halos de nuit précalculés.
- Les corps immobiles ne sont plus simulés (`u.still`) ; les défunts quittent
  `camp.members` chaque année.
- Grille spatiale en listes chaînées par case (`head` / `next`, cases touchées vidées au pas
  suivant) : reconstruite en temps proportionnel aux individus, pas à la taille du monde.
- Un soldat sans adversaire ne cherche qu'au rythme de `u.retarget` ; un villageois hors danger
  ne réfléchit qu'un pas sur deux (pas double, `AISystem.frame`) et ne regarde qu'à 5 cases ;
  `blocked` gardé 0,25 s, `siegeSpot` raté gardé 1 s ; jamais `camps.includes` par individu.
- Frontières (`Renderer.drawBorders`) découpées en morceaux de `BORDER_CHUNK` cases : seuls les
  morceaux changés sont refaits (0,4 s au plus), seuls ceux à l'écran sont dessinés.
- Mesurer avant d'optimiser : grande bataille en x3 dans Chromium (Playwright), temps par
  système et profil CPU.

## 4. L'interface (façon WorldBox)

L'interface **copie WorldBox** (on ne réinvente pas la roue), en pixel art généré par
`js/ui/theme.js` (1 pixel d'interface = 2 px CSS), styles dans `css/style.css`. Matières :
`.panel` (fenêtre d'ardoise anthracite, liseré clair, `.gold` pour les annonces), `.inset`
(encart creusé : lignes de liste, sections), `.pslot` (bouton de pouvoir carré, cadre rouge
`.on`), `.btn` (bouton bombé gris, `.green` pour l'action principale), `.card-close` (bouton
rouge de fermeture), `.win-title` (ruban de titre doré qui dépasse en haut d'une fenêtre ; le
`<b>` d'un `.realm-head` en fait un aussi). Texte blanc à contour d'encre, titres en or, détails
en gris clair ; sur ardoise, les couleurs de faction/royaume en clair (`FACTIONS[f].color`,
`k.banner[3]`). Toute nouvelle interface réutilise ces matières.

**Haut de l'écran** (`ui/HUD.js`) : à gauche la date (soleil / lune, année, saison, population ;
la toucher déplie les peuples présents), pause et vitesse ; à droite guerres, royaumes et menu.
Les fenêtres (fiche, royaumes, sauvegardes) se centrent sous le haut de l'écran.

**Barre de pouvoirs** (`ui/Toolbar.js`, registre `js/tools/tools.js`) façon WorldBox : bande
anthracite pleine largeur (`.hotbar`), onglets d'icônes centrés au-dessus (`.tool-tab`, l'actif en
rouge), gros bouton rouge « retour » à gauche (`.back-btn` = `PAN`), pouvoirs sur deux rangées
regroupés par familles (`.tool-group` dans `.tool-page` qui défile ; `groups: [n, …]` = tailles des
familles), pouvoir choisi encadré de rouge et rappelé à gauche de l'écran avec une croix rouge
(`.tool-current`) ; son nom apparaît un instant au-dessus (`.tool-tag`), et tant que la souris survole un pouvoir.
`buildCategories()` renvoie `{ id, label, icon, level?, brush?, groups?, tools }` : `terrain` (peindre
les 7 sols, relever / creuser, taille du pinceau `game.brushSize` → `BRUSH_SIZES`, outils
`terrainTool({ cell })`), `peoples` (+ sélecteur de niveau), `animals`, `nature` (planter : `world.setObj`, défricher), `powers` (foudre
`effects.bolt`, bénédiction `effects.beam`, soin, fureur `o.buff`, élévation, gomme ; chacun prévient `game.faith`). `PAN` (« Regarder ») toujours en tête ;
`game.tools` = liste à plat, `game.toolCats` = catégories. Un outil pinceau se fait avec
`brush({ id, label, icon(game), spacing, act(game, w) })`. Une catégorie nouvelle : une entrée
dans `buildCategories()` + son icône dans `ICONS` de `theme.js` (`#` couleur, `+` bois).

**Chronique** (`ui/Chronicle.js`) : `add(icône, morceaux, niveau | { lvl, at, herald, tone })`.
Niveaux 0 mineur / 1 notable / 2 majeur (liseré d'or, 16 s, jamais chassé par moins important ;
`LIFE`, `MAX`). `herald` = petite annonce en bandeau sous le haut de l'écran (`.herald`, file de 3, `tone` `war` /
`gold` ; la chronique passe dessous le temps qu'elle reste), coupée par le réglage « Annonces »
(`prefs.heralds`, menu).
Les morts ordinaires sont regroupées par bataille (`battleDeath` : « Bataille de <village> : n morts »,
pertes par royaume) ; souverains, chefs et héros gardent leur ligne. Toucher une ligne ou l'annonce =
`camera.glideTo` vers `at` (individu suivi et sélectionné, village, royaume → capitale, navire, point
`{ x, y }` iso) ; sans `at`, lieu de l'événement (`Chronicle.at(e)` : `e.at`, `e.u`, `e.c`, `e.target`…).
Un événement nouveau : son cas dans le bon `bus.on` avec son niveau.

## 5. Méthode pour ajouter un personnage

1. Créer `js/render/models/<nom>.js` (anatomie, 8 `LOOKS`, poses) et l'inscrire dans
   `models/index.js`.
2. Ajouter son type dans `js/entities/unitTypes.js` (stats, 8 grades avec leurs coups, noms)
   et sa faction dans `js/entities/factions.js` (couleurs et rampe de bannière).
3. Ajouter ses coups dans `js/systems/moves.js` (impacts, recharges, projectiles, effets).
4. **Vérifier en image** avant de pousser :
   - `node tools/sheet.mjs <modèle> out.png` (8 niveaux × 4 directions ; `LV=1,4,8` pour filtrer)
   - `node tools/sheet.mjs <modèle> out.png walk,attack,special` (animations image par image ;
     `D=` direction,
     niveau `AL=8`, échelle `S=4`)
   - puis ouvrir le PNG et comparer aux planches de BRAINLESS.
   (lancer depuis une copie avec un `package.json` `{"type":"module"}`)
5. `python3 tools/preload.py` si un fichier JS a été ajouté (préchargement en parallèle).
6. Tester en jeu : ajouter `#demo` à l'adresse (bataille prête, fiche ouverte).

## 6. Publication

- Branche `main` servie par GitHub Pages : https://erwannn007.github.io/abslutelife43343/
- **À la fin de chaque tâche : commit + push direct sur `main`**, sans demander.
- Le service worker revalide toujours les fichiers (`cache: 'no-cache'`) : l'iPhone reçoit
  les mises à jour au prochain lancement.
- **Mémoire des canvas sur iPhone** : elle est comptée serré. Tout cache de canvas est borné
  et rend la mémoire de ce qu'il oublie (`width = height = 0`) ; le terrain ne laisse jamais
  de trou (sinon le fond noir clignote).
- Code et textes du jeu en français. Tout est pensé **modulable** : registres (types,
  modèles, coups, tuiles, outils) pour que le jeu grandisse sans tout réécrire.
