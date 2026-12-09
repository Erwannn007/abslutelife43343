import { el } from './dom.js';
import { bannerURL, ICON_URL } from './theme.js';
import { CREED, CREED_KEYS } from '../systems/Faith.js';

// La foi à l'écran (systems/Faith.js) :
//  - FaithPanel : fenêtre « Tes fidèles » (bouton mains jointes du haut de l'écran) : les prières
//    qui attendent ta réponse (toucher une prière : la caméra y va et le bon pouvoir est choisi),
//    puis la religion de chaque royaume (toucher : son onglet Foi dans le panneau des royaumes) ;
//  - faithTab : l'onglet Foi d'un royaume (ferveur, humeur, ce qu'ils croient que tu aimes,
//    clergé, lieux saints, journal).

// le pouvoir qui exauce chaque sorte de prière
const TOOL_FOR = { heal: 'power:heal', victory: 'power:bolt', band: 'power:bolt', punish: 'power:bolt', champion: 'power:up', harvest: 'plant:berries', sign: 'power:grace' };

export function moodOf(f) {
  if (f.doubt) return ['Doute de toi', 'doubt'];
  if (f.favor > 40) return ['Se croit béni', 'good'];
  if (f.favor > 10) return ['Pense te plaire', 'good'];
  if (f.favor > -10) return ['Cherche ta volonté', ''];
  if (f.favor > -40) return ['Craint ta colère', 'bad'];
  return ['Se croit maudit', 'bad'];
}

// ce qu'ils croient que tu aimes, du plus fort au plus faible
export function beliefs(f, min = 10) {
  return CREED_KEYS.filter((key) => Math.abs(f.creed[key]) >= min)
    .sort((a, b) => Math.abs(f.creed[b]) - Math.abs(f.creed[a]))
    .map((key) => {
      const v = f.creed[key], n = Math.abs(v) >= 60 ? 3 : Math.abs(v) >= 30 ? 2 : 1;
      return { key, what: v > 0 ? CREED[key].pos : CREED[key].neg, n };
    });
}

const godLine = (f) => `${f.god}${f.title ? `, ${f.title}` : ''}`;

function bar(v, cls) {
  const fill = el('div', { class: `bar-fill ${cls || ''}` });
  fill.style.width = `${Math.round(Math.max(0, Math.min(1, v)) * 100)}%`;
  return el('div', { class: 'bar' }, [fill]);
}

function flag(k) {
  const f = el('div', { class: 'realm-flag' });
  f.style.backgroundImage = `url("${bannerURL(k.banner)}")`;
  return f;
}

function kname(k) {
  const s = el('span', { text: k.name });
  s.style.color = k.banner[3];
  return s;
}

// Où regarder pour exaucer une prière.
function placeOf(game, k, p) {
  const T = p.target;
  if (p.kind === 'band' && T && T.members && T.members.length) { const m = T.leader && T.leader.alive ? T.leader : T.members[0]; return { x: m.x, y: m.y }; }
  if (p.kind === 'victory' && T && T.settlements) {
    const from = p.by || k.capital;
    let best = null, bd = Infinity;
    for (const c of T.settlements) { if (c.dead) continue; const d = Math.hypot(c.x - from.x, c.y - from.y); if (d < bd) { bd = d; best = c; } }
    // une armée ennemie en campagne près de chez nous, sinon leur village le plus proche
    for (const u of game.units) if (u.alive && u.raid && u.raid.k === T && u.raid.target && u.raid.target.kingdom === k) return { x: u.x, y: u.y };
    if (best) return { x: best.x, y: best.y };
  }
  if (T && T.x != null && T.alive !== false) return { x: T.x, y: T.y };
  const at = p.by && p.by.alive ? p.by : k.capital;
  return at ? { x: at.x, y: at.y } : null;
}

export function goToPrayer(game, k, p) {
  const at = placeOf(game, k, p);
  if (at) {
    const w = game.world, z = w ? w.groundZ(at.x, at.y) : 0;
    game.camera.glideTo((at.x - at.y) * 16, (at.x + at.y) * 8 - z - 10);
  }
  if (p.target && p.target.alive && p.target.sx != null && game.units.includes(p.target)) game.select(p.target);
  // le pouvoir qui exauce : choisi d'avance, sa page ouverte
  let id = TOOL_FOR[p.kind];
  if (p.kind === 'champion' && p.target && p.target.level >= 8) id = 'power:grace';
  const tool = game.tools.find((t) => t.id === id);
  if (tool && game.toolbar) {
    const cat = game.toolCats.find((c) => c.tools.includes(tool));
    if (cat) game.toolbar.open(cat);
    game.toolbar.select(tool);
  }
}

function prayerRow(game, k, p, onGo) {
  const left = Math.max(0, p.until - game.time), span = Math.max(1, p.until - p.t0);
  return el('div', { class: 'inset faith-prayer', onclick: (e) => { e.stopPropagation(); onGo(); goToPrayer(game, k, p); } }, [
    flag(k),
    el('div', { class: 'realm-body' }, [
      el('div', { class: 'realm-name' }, [kname(k), el('span', { class: 'realm-sub', text: ` · ${p.by ? p.by.name : ''}` })]),
      el('div', { class: 'faith-quote', text: `« ${p.text} »` }),
      el('div', { class: 'realm-sub faith-hint', text: `Pour l'exaucer : ${p.hint}${p.heard ? ' (ils savent que tu les entends)' : ''}` }),
      el('div', { class: 'faith-time' }, [el('img', { src: ICON_URL.pray, alt: '' }), bar(left / span, 'gold'), el('span', { class: 'realm-sub', text: `${Math.ceil(left)} s` })]),
    ]),
  ]);
}

// ---------------------------------------------------------------- onglet Foi d'un royaume
export function faithTab(panel, k) {
  const g = panel.game, f = g.faith.of(k);
  if (!f) return [el('div', { class: 'realm-sub', text: 'Pas de culte.' })];
  const [mood, mcls] = moodOf(f);
  const out = [];
  out.push(el('div', { class: 'faith-head' }, [
    el('img', { src: ICON_URL.temple, alt: '' }),
    el('div', {}, [el('b', { text: f.cult }), el('div', { class: 'realm-sub', text: `Ils te nomment ${godLine(f)}` })]),
  ]));
  out.push(el('div', { class: 'faith-gauges' }, [
    el('div', { class: 'faith-gauge' }, [el('span', { text: 'Ferveur' }), bar(f.devotion / 100, 'gold'), el('b', { text: `${Math.round(f.devotion)}` })]),
    el('div', { class: 'faith-gauge' }, [el('span', { text: 'Faveur' }), bar((f.favor + 100) / 200, f.favor >= 0 ? 'good' : 'bad'), el('b', { text: `${f.favor > 0 ? '+' : ''}${Math.round(f.favor)}` })]),
    el('div', { class: 'faith-gauge' }, [el('span', { text: 'Crainte' }), bar(f.fear / 100, 'bad'), el('b', { text: `${Math.round(f.fear)}` })]),
    el('div', { class: `faith-mood ${mcls}`, text: mood + (f.cursed && g.clock.year - f.cursed <= 1 ? ' · maudit à leurs yeux' : '') }),
  ]));
  // croyances
  out.push(el('div', { class: 'realm-title', text: 'Ce qu\'ils croient que tu aimes' }));
  const bl = beliefs(f);
  if (!bl.length) out.push(el('div', { class: 'realm-sub', text: 'Ils ne savent pas encore ce qui te plaît. Tes gestes le leur apprendront : frappe ce que tu détestes, bénis ce que tu aimes.' }));
  for (const b of bl) out.push(el('div', { class: 'faith-belief' }, [el('span', { class: 'faith-stars', text: '✦'.repeat(b.n) }), ` ${b.what}`]));
  const fx = [];
  if (Math.abs(f.workK - 1) > 0.01) fx.push(`travail ×${f.workK.toFixed(2)}`);
  if (Math.abs(f.birthK - 1) > 0.01) fx.push(`naissances ×${f.birthK.toFixed(2)}`);
  const wl = g.faith.warLean(k);
  if (Math.abs(wl) > 0.01) fx.push(wl > 0 ? 'plus prompts à la guerre' : 'plus enclins à la paix');
  if (g.faith.mercyLean({ home: k.capital }) > 0.02) fx.push('épargnent les vaincus');
  if (fx.length) out.push(el('div', { class: 'realm-sub', text: `Pour te plaire : ${fx.join(' · ')}` }));
  // prière en cours
  if (f.prayer) {
    out.push(el('div', { class: 'realm-title', text: 'Prière en cours' }));
    out.push(prayerRow(g, k, f.prayer, () => panel.hide()));
  }
  // clergé et lieux saints
  out.push(el('div', { class: 'realm-title', text: 'Clergé et lieux saints' }));
  const priests = k.settlements.filter((c) => !c.dead && c.priest && c.priest.alive && c.priest.home === c);
  const altars = k.settlements.filter((c) => !c.dead && c.altar).length;
  out.push(el('div', { class: 'realm-sub', text: `${altars} autel${altars > 1 ? 's' : ''} · ${priests.length} ${priests.length > 1 ? 'prêtres' : 'prêtre'} · ${f.sites.length} sanctuaire${f.sites.length > 1 ? 's' : ''}` }));
  const face = (u, sub) => el('div', { class: 'realm-face', onclick: (e) => { e.stopPropagation(); g.select(u); panel.goToXY(u.x, u.y); } }, [
    el('div', { class: 'pslot' }, [el('img', { src: g.sprites.iconOf(u), alt: '' })]),
    el('div', {}, [el('b', { text: u.name }), el('div', { class: 'realm-sub', text: sub })]),
  ]);
  if (f.prophet && f.prophet.alive) out.push(face(f.prophet, f.prophet.persona.sex === 'female' ? 'Prophétesse' : 'Prophète'));
  for (const c of priests.slice(0, 4)) out.push(face(c.priest, `${c.priest.title} de ${c.place}`));
  for (const s of f.sites) out.push(el('div', { class: 'realm-town', onclick: (e) => { e.stopPropagation(); panel.goToXY(s.tx + 0.5, s.ty + 0.5); } }, [
    el('img', { class: 'inline-ic', src: ICON_URL.temple, alt: '' }), el('b', { text: ` Sanctuaire de l'an ${s.y}` }), el('div', { class: 'realm-sub', text: s.why ? `« ${s.why} »` : '' }),
  ]));
  out.push(el('div', { class: 'realm-sub', text: `${f.miracles} miracle${f.miracles > 1 ? 's' : ''} · ${f.ignored} prière${f.ignored > 1 ? 's' : ''} sans réponse · ${f.offered} offrande${f.offered > 1 ? 's' : ''} · ${f.sacrifices} sacrifice${f.sacrifices > 1 ? 's' : ''}` }));
  if (f.log.length) {
    out.push(el('div', { class: 'realm-title', text: 'Chronique de la foi' }));
    for (const l of f.log) out.push(el('div', { class: 'faith-log' }, [el('span', { class: 'realm-sub', text: `An ${l.y} · ` }), `${k.name} ${l.text}`]));
  }
  return out;
}

export function faithSig(g, k) {
  const f = k.faith;
  if (!f) return '';
  return `${Math.round(f.devotion)}:${Math.round(f.favor / 5)}:${Math.round(f.fear / 10)}:${CREED_KEYS.map((x) => Math.round(f.creed[x] / 10)).join('.')}:${f.prayer ? f.prayer.text + Math.ceil((f.prayer.until - g.time) / 5) : ''}:${f.log.length}${f.log[0] ? f.log[0].text : ''}:${f.sites.length}:${f.doubt}`;
}

// ---------------------------------------------------------------- fenêtre « Tes fidèles »
export class FaithPanel {
  constructor(game) {
    this.game = game;
    this.list = el('div', { class: 'realm-list' });
    this.root = el('div', { class: 'panel realm-panel faith-panel hidden' }, [
      el('div', { class: 'realm-head' }, [el('b', { text: 'Tes fidèles' }), el('button', { class: 'card-close', text: '×', onclick: () => this.hide() })]),
      this.list,
    ]);
    game.ui.append(this.root);
    this.sig = '';
    setInterval(() => this.refresh(), 1000);
  }

  get isOpen() { return !this.root.classList.contains('hidden'); }
  toggle() { this.isOpen ? this.hide() : this.show(); }
  show() { this.game.realms.hide(); this.game.wars.hide(); this.root.classList.remove('hidden'); this.sig = ''; this.refresh(); }
  hide() { this.root.classList.add('hidden'); }

  refresh() {
    if (!this.isOpen) return;
    const g = this.game, F = g.faith, ks = g.kingdoms.alive.filter((k) => k.faith).sort((a, b) => b.population - a.population);
    const prayers = F.prayers();
    const sig = prayers.map((x) => `${x.k.id}${x.p.text}${Math.ceil((x.p.until - g.time) / 3)}${x.p.heard}`).join('|') + ks.map((k) => faithSig(g, k)).join('|');
    if (sig === this.sig) return;
    this.sig = sig;
    const rows = [];
    const miracles = ks.reduce((n, k) => n + k.faith.miracles, 0);
    rows.push(el('div', { class: 'inset faith-sum' }, [
      el('div', {}, [el('img', { src: ICON_URL.pray, alt: '' }), el('b', { text: ` ${F.worshippers()}` }), ' fidèles · ', el('b', { text: `${miracles}` }), ` miracle${miracles > 1 ? 's' : ''}`]),
      el('div', { class: 'realm-sub', text: 'Tu es leur dieu. Ils te prient et cherchent à te plaire : exauce leurs prières avec tes pouvoirs, frappe ce que tu détestes, bénis ce que tu aimes, ils l\'apprendront.' }),
    ]));
    rows.push(el('div', { class: 'realm-title', text: `Prières (${prayers.length})` }));
    if (!prayers.length) rows.push(el('div', { class: 'inset realm-empty', text: ks.length ? 'Personne ne te prie en ce moment.' : 'Aucun royaume : personne ne te connaît encore.' }));
    for (const { k, p } of prayers) rows.push(prayerRow(g, k, p, () => this.hide()));
    if (ks.length) rows.push(el('div', { class: 'realm-title', text: 'Leurs religions' }));
    for (const k of ks) {
      const f = k.faith, [mood, mcls] = moodOf(f), bl = beliefs(f, 30);
      rows.push(el('div', { class: 'inset realm faith-realm', onclick: () => { this.hide(); g.realms.openOn(k, 'faith'); } }, [
        flag(k),
        el('div', { class: 'realm-body' }, [
          el('div', { class: 'realm-name' }, [kname(k)]),
          el('div', { class: 'realm-sub', text: `${f.cult} · ${godLine(f)}` }),
          el('div', { class: 'faith-gauge' }, [el('span', { text: 'Ferveur' }), bar(f.devotion / 100, 'gold'), el('span', { class: `faith-mood ${mcls}`, text: mood })]),
          el('div', { class: 'realm-sub', text: bl.length ? `Tu aimes, croient-ils : ${bl.map((b) => b.what).join(', ')}` : 'Ils ignorent encore ce qui te plaît' }),
        ]),
      ]));
    }
    this.list.replaceChildren(...rows);
  }
}
