import { el } from './dom.js';
import { FACTIONS } from '../entities/factions.js';
import { renownTier, RENOWN_TIERS } from '../systems/Nemesis.js';
import { FRIEND, RIVAL, linkOf } from '../systems/Social.js';

// Tableau de hiérarchie d'un royaume, façon armée de Sauron (onglet « Cour » de RealmPanel) :
//  - le souverain en haut (et son héritier), ses capitaines dessous, puis les chefs de village
//    et les champions (guerriers renommés) ;
//  - à part, les ennemis jurés venus d'ailleurs qui traquent l'un d'eux ;
//  - des traits entre les portraits : hiérarchie (or), ennemi juré (rouge plein), trône
//    convoité (rouge, flèche vers le souverain), haine (rouge tireté), amitié (vert),
//    famille (or pointillé) ; puis la liste des intrigues en toutes lettres.
// Toucher un portrait : fiche de l'individu et caméra sur lui.

const MAX_CHIEFS = 6, MAX_CHAMPIONS = 4, MAX_FOES = 4, MAX_SOFT = 10;

const female = (u) => u.persona.sex === 'female';

// Successeur probable : l'aîné légitime (comme Kingdoms.onDeath), sinon le plus en vue.
function heirOf(g, k) {
  const king = k.king;
  if (!king || !king.alive) return null;
  const kids = (king.children || []).filter((ch) => ch.alive && !ch.bastard && ch.ageGroup !== 'child' && ch.home && ch.home.kingdom === k);
  if (kids.length) return kids.sort((a, b) => b.age - a.age)[0];
  let best = null, bs = -Infinity;
  for (const m of k.members()) {
    if (m === king || !m.alive || m.slave || m.ageGroup === 'child') continue;
    const s = g.kingdoms.score(m);
    if (s > bs) { bs = s; best = m; }
  }
  return best;
}

// Qui figure au tableau : [{ u, tier, role }]
export function courtNodes(g, k) {
  const out = [], seen = new Set();
  const add = (u, tier, role) => { if (u && u.alive && !seen.has(u)) { seen.add(u); out.push({ u, tier, role }); } };
  const king = k.king && k.king.alive ? k.king : null;
  add(king, 0, k.kingTitle);
  const heir = heirOf(g, k);
  if (heir) add(heir, 0, female(heir) ? 'Héritière' : 'Héritier');
  for (const c of k.captains) add(c, 1, 'Capitaine');
  let n = 0;
  for (const c of k.settlements) {
    if (n >= MAX_CHIEFS) break;
    const ch = c.chief;
    if (ch && ch.alive && !seen.has(ch) && ch.home && ch.home.kingdom === k) { add(ch, 2, `${female(ch) ? 'Cheffe' : 'Chef'} · ${c.name}`); n++; }
  }
  const champs = k.members().filter((m) => m.alive && m.role === 'soldier' && !m.slave && !seen.has(m) && m.renown >= RENOWN_TIERS[1].at)
    .sort((a, b) => b.renown - a.renown).slice(0, MAX_CHAMPIONS);
  for (const m of champs) add(m, 3, female(m) ? 'Championne' : 'Champion');
  // ennemis jurés d'ailleurs : ceux que les nôtres traquent, et ceux qui traquent les nôtres
  const mine = new Set(out.map((o) => o.u)), foes = [];
  const foe = (o) => { if (o && o.alive && !o.remove && !mine.has(o) && !foes.includes(o) && !(o.home && o.home.kingdom === k)) foes.push(o); };
  for (const o of out) foe(o.u.nemesis);
  for (const o of g.units) { if (foes.length >= MAX_FOES * 2) break; if (o.nemesis && mine.has(o.nemesis)) foe(o); }
  for (const o of foes.slice(0, MAX_FOES)) add(o, 4, female(o) ? 'Ennemie jurée' : 'Ennemi juré');
  return out;
}

// Les liens entre les portraits : [{ a, b, kind }]
function links(g, k, nodes) {
  const S = g.social, us = nodes.map((n) => n.u), king = k.king && k.king.alive ? k.king : null, out = [], soft = [];
  const capSet = new Set(k.captains);
  for (const n of nodes) if (king && capSet.has(n.u) && n.u.alive) out.push({ a: king, b: n.u, kind: 'rank' });
  for (let i = 0; i < us.length; i++) {
    const a = us[i];
    if (king && a !== king && (a.plotOn === k || (g.ambitions.wants(a, 'crown') && a.home && a.home.kingdom === k))) out.push({ a, b: king, kind: 'crown' });
    for (let j = i + 1; j < us.length; j++) {
      const b = us[j];
      if (a.nemesis === b || b.nemesis === a) { out.push({ a: a.nemesis === b ? a : b, b: a.nemesis === b ? b : a, kind: 'nemesis' }); continue; }
      const ab = S.opinion(a, b), ba = S.opinion(b, a);
      if (ab <= RIVAL || ba <= RIVAL) { out.push({ a, b, kind: 'rival' }); continue; }
      const L = linkOf(a, b);
      if (L) { soft.push({ a, b, kind: 'kin', link: L }); continue; }
      if (ab >= FRIEND && ba >= FRIEND) soft.push({ a, b, kind: 'friend' });
    }
  }
  return out.concat(soft.slice(0, MAX_SOFT));
}

export function courtSig(g, k) {
  const nodes = courtNodes(g, k);
  return nodes.map(({ u }) => `${u.id}.${u.epithetId || u.epithet || ''}.${renownTier(u)}.${u.level}.${u.nemesis ? u.nemesis.id : ''}.${u.ambition ? u.ambition.kind : ''}`).join(',')
    + '|' + links(g, k, nodes).map((l) => `${l.a.id}${l.kind[0]}${l.b.id}`).join(',');
}

const LINK_TEXT = {
  nemesis: (a, b) => [a, ' a juré la perte de ', b],
  crown: (a, b) => [a, ' convoite le trône de ', b],
  rival: (a, b) => [a, ' et ', b, ' se haïssent'],
  friend: (a, b) => [a, ' et ', b, ' sont amis jurés'],
};
const KIN_TEXT = { spouse: 'mariés', child: 'parent et enfant', parent: 'enfant et parent', sibling: 'frères et sœurs' };

export function courtTab(panel, k) {
  const g = panel.game, nodes = courtNodes(g, k), L = links(g, k, nodes);
  const cards = new Map();
  const goTo = (u) => { g.select(u); if (u.home) panel.goTo(u.home); else panel.goToXY(u.x, u.y); };

  const card = ({ u, tier, role }) => {
    const t = renownTier(u);
    const stars = el('div', { class: 'court-stars', text: '★'.repeat(t) + '☆'.repeat(3 - t) });
    stars.title = RENOWN_TIERS[t].label;
    const name = el('b', { text: u.name });
    if (tier === 4) name.style.color = FACTIONS[u.faction].color;
    const K = tier === 4 && u.home && u.home.kingdom;
    const realm = K ? el('div', { class: 'realm-sub', text: K.name }) : '';
    if (K) realm.style.color = K.banner[3];
    const c = el('div', { class: `court-card${tier === 0 && u === k.king ? ' big' : ''}${tier === 4 ? ' foe' : ''}`, onclick: (e) => { e.stopPropagation(); goTo(u); } }, [
      el('div', { class: 'pslot' }, [el('img', { src: g.sprites.iconOf(u), alt: '' })]),
      name,
      u.epithet ? el('div', { class: 'court-ep', text: `« ${u.epithet} »` }) : '',
      el('div', { class: 'realm-sub', text: `${role} · niv ${u.level}` }),
      realm,
      stars,
    ]);
    cards.set(u, c);
    return c;
  };

  const row = (tier, title) => {
    const list = nodes.filter((n) => n.tier === tier);
    if (!list.length) return [];
    return [el('div', { class: 'court-label', text: title }), el('div', { class: `court-row t${tier}` }, list.map(card))];
  };

  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('class', 'court-lines');
  const top = nodes.some((n) => n.tier === 0) ? row(0, 'Le trône') : [el('div', { class: 'inset realm-empty', text: 'Trône vacant.' })];
  const board = el('div', { class: 'court-board' }, [
    svg,
    ...top,
    ...row(1, 'Capitaines'),
    ...row(2, 'Chefs de village'),
    ...row(3, 'Champions'),
    ...row(4, 'Ennemis jurés venus d\'ailleurs'),
  ]);

  // traits, une fois le tableau posé dans la page
  const draw = () => {
    if (!board.isConnected) return;
    const R = board.getBoundingClientRect();
    svg.setAttribute('width', R.width);
    svg.setAttribute('height', R.height);
    svg.replaceChildren();
    const mid = (c) => { const r = c.getBoundingClientRect(); return { x: r.left - R.left + r.width / 2, y: r.top - R.top + r.height / 2, h: r.height / 2 }; };
    const ns = 'http://www.w3.org/2000/svg';
    let bend = 0;
    for (const l of L) {
      const A = cards.get(l.a), B = cards.get(l.b);
      if (!A || !B) continue;
      const p = mid(A), q = mid(B), path = document.createElementNS(ns, 'path');
      let d;
      if (l.kind === 'rank') d = `M${p.x} ${p.y + p.h}L${p.x} ${(p.y + p.h + q.y - q.h) / 2}L${q.x} ${(p.y + p.h + q.y - q.h) / 2}L${q.x} ${q.y - q.h}`;
      else {
        // courbe qui s'écarte (alternativement de chaque côté) pour qu'on distingue les traits
        const mx = (p.x + q.x) / 2, my = (p.y + q.y) / 2, dx = q.x - p.x, dy = q.y - p.y, n = Math.hypot(dx, dy) || 1;
        const off = (18 + 6 * (bend >> 1)) * (bend & 1 ? -1 : 1);
        bend++;
        d = `M${p.x} ${p.y}Q${mx - dy / n * off} ${my + dx / n * off} ${q.x} ${q.y}`;
      }
      path.setAttribute('d', d);
      path.setAttribute('class', `cl ${l.kind}`);
      svg.append(path);
      if (l.kind === 'crown' || l.kind === 'nemesis') {
        // pointe vers la cible, posée au bord de son portrait
        const dot = document.createElementNS(ns, 'circle');
        const ang = Math.atan2(p.y - q.y, p.x - q.x);
        dot.setAttribute('cx', q.x + Math.cos(ang) * (q.h + 3));
        dot.setAttribute('cy', q.y + Math.sin(ang) * (q.h + 3));
        dot.setAttribute('r', 3);
        dot.setAttribute('class', `cd ${l.kind}`);
        svg.append(dot);
      }
    }
  };
  requestAnimationFrame(draw);

  const who = (u) => {
    const s = el('a', { class: 'court-who', text: u.displayName, onclick: (e) => { e.stopPropagation(); goTo(u); } });
    s.style.color = FACTIONS[u.faction].color;
    return s;
  };
  const plots = L.filter((l) => l.kind !== 'rank').map((l) => {
    const parts = l.kind === 'kin' ? [who(l.a), ' et ', who(l.b), ` : ${KIN_TEXT[l.link]}`] : LINK_TEXT[l.kind](who(l.a), who(l.b));
    return el('div', { class: `court-plot ${l.kind}` }, parts);
  });

  const legend = el('div', { class: 'court-legend' }, [
    ['rank', 'commande'], ['nemesis', 'ennemi juré'], ['crown', 'veut le trône'], ['rival', 'haine'], ['friend', 'amitié'], ['kin', 'famille'],
  ].map(([c, t]) => el('span', { class: `lg ${c}`, text: t })));

  return [
    board,
    legend,
    el('div', { class: 'realm-title', text: 'Intrigues' }),
    ...(plots.length ? plots : [el('div', { class: 'realm-sub', text: 'Rien ne trouble la cour… pour l\'instant.' })]),
  ];
}
