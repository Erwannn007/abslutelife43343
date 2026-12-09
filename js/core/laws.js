// Lois du monde (façon WorldBox) : curseurs et interrupteurs que le joueur règle dans le menu
// (ui/WorldLaws.js). Gardées sur l'appareil (localStorage), valables pour toutes les parties,
// lues directement par les systèmes (`laws.births`, `laws.war`…). Un curseur est un multiplicateur
// (1 = normal), un interrupteur un booléen. Une loi nouvelle : une entrée dans LAWS + sa lecture
// là où elle agit.
const KEY = 'absolutelife.laws';

const MUL = [0, 0.25, 0.5, 0.75, 1, 1.5, 2, 3, 5];
const SOFT = [0.25, 0.5, 0.75, 1, 1.5, 2, 3];

// { id, label, desc, steps (curseur) ou bool (interrupteur), def }
export const LAW_GROUPS = [
  { id: 'life', label: 'Vie', icon: 'heart', laws: [
    { id: 'births', label: 'Naissances', desc: 'Les couples ont des enfants', steps: MUL, def: 1 },
    { id: 'lifespan', label: 'Durée de vie', desc: 'Âge de la mort de vieillesse', steps: SOFT, def: 1 },
    { id: 'work', label: 'Ardeur au travail', desc: 'Récoltes, coupes, chantiers', steps: SOFT, def: 1 },
    { id: 'nature', label: 'Repousse de la nature', desc: 'Arbres, baies et blé', steps: SOFT, def: 1 },
    { id: 'animals', label: 'Naissances des bêtes', desc: 'Petits au printemps', bool: true, def: true },
  ] },
  { id: 'realms', label: 'Royaumes', icon: 'crown', laws: [
    { id: 'expand', label: 'Expansion', desc: 'Envie de fonder des colonies', steps: MUL, def: 1 },
    { id: 'lore', label: 'Recherche', desc: 'Vitesse du savoir et des âges', steps: MUL, def: 1 },
  ] },
  { id: 'war', label: 'Guerre', icon: 'war', laws: [
    { id: 'war', label: 'Guerres', desc: 'Les royaumes se déclarent la guerre', bool: true, def: true },
    { id: 'army', label: 'Taille des armées', desc: 'Soldats levés et partis en campagne', steps: [0.25, 0.5, 0.75, 1, 1.5, 2, 3, 5], def: 1 },
    { id: 'aggr', label: 'Soif de guerre', desc: 'Envie d\'attaquer ses voisins', steps: MUL, def: 1 },
    { id: 'damage', label: 'Violence des coups', desc: 'Dégâts des combats', steps: SOFT, def: 1 },
    { id: 'slavery', label: 'Esclavage', desc: 'Captures et chasses aux esclaves', bool: true, def: true },
    { id: 'bands', label: 'Bandes errantes', desc: 'Brigands, mercenaires, nomades', bool: true, def: true },
    { id: 'pillage', label: 'Raids vikings', desc: 'Pillages des villages riches', bool: true, def: true },
  ] },
  { id: 'faith', label: 'Foi', icon: 'pray', laws: [
    { id: 'faith', label: 'Religion', desc: 'Prières, rites et autels', bool: true, def: true },
    { id: 'prayers', label: 'Prières', desc: 'À quelle fréquence ils te prient', steps: [0.25, 0.5, 0.75, 1, 1.5, 2, 3], def: 1 },
    { id: 'patience', label: 'Patience', desc: 'Temps qu\'ils t\'accordent pour répondre', steps: [0.5, 0.75, 1, 1.5, 2, 3, 5], def: 1 },
    { id: 'rites', label: 'Rites et fêtes', desc: 'Prières, offrandes au temple', steps: MUL, def: 1 },
    { id: 'doubt', label: 'Doute', desc: 'Ils cessent de croire si tu te tais', bool: true, def: true },
    { id: 'sacrifice', label: 'Sacrifices', desc: 'Esclaves offerts au dieu en colère', bool: true, def: true },
    { id: 'holyWar', label: 'Guerres saintes', desc: 'Croisades contre les maudits', bool: true, def: true },
  ] },
];

export const LAW_LIST = LAW_GROUPS.flatMap((g) => g.laws);
const DEFAULTS = Object.fromEntries(LAW_LIST.map((l) => [l.id, l.def]));

export const laws = (() => {
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch { /* stockage indisponible */ }
  const out = { ...DEFAULTS };
  for (const l of LAW_LIST) {
    const v = saved[l.id];
    if (l.bool ? typeof v === 'boolean' : l.steps.includes(v)) out[l.id] = v;
  }
  return out;
})();

const store = () => { try { localStorage.setItem(KEY, JSON.stringify(laws)); } catch { /* stockage indisponible */ } };

export function setLaw(id, v) { laws[id] = v; store(); }
export function resetLaws() { Object.assign(laws, DEFAULTS); store(); }
export const isDefault = (id) => laws[id] === DEFAULTS[id];
export const changedLaws = () => LAW_LIST.filter((l) => laws[l.id] !== l.def).length;
