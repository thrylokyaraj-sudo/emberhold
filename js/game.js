export const RES = ['timber', 'stone', 'grain', 'wool', 'iron'];
export const INFO = {
  timber: { name: 'Timber', icon: '🌲', land: 'Forest', color: '#3d7a35' },
  stone: { name: 'Stone', icon: '🪨', land: 'Quarry', color: '#c8a874' },
  grain: { name: 'Grain', icon: '🌾', land: 'Fields', color: '#e2b84b' },
  wool: { name: 'Wool', icon: '🐑', land: 'Meadows', color: '#93cf5f' },
  iron: { name: 'Iron', icon: '⚒️', land: 'Mines', color: '#5d84b8' },
  waste: { name: 'Dragon Waste', icon: '🐉', land: 'Dragon Waste', color: '#6b5246' },
};
export const COST = {
  road: { timber: 1, stone: 1 },
  village: { timber: 1, stone: 1, grain: 1, wool: 1 },
  castle: { iron: 3, grain: 2 },
  card: { grain: 1, wool: 1, iron: 1 },
};
export const CARDS = {
  knight: { name: 'Knight', icon: '⚔️', desc: 'Move the dragon and steal a card.' },
  vp: { name: 'Royal Charter', icon: '👑', desc: '+1 victory point (hidden).' },
  road: { name: 'Road Building', icon: '🛤️', desc: 'Build 2 roads for free.' },
  bounty: { name: 'Bounty', icon: '🎁', desc: 'Take any 2 resources.' },
  tax: { name: 'Tax', icon: '💰', desc: 'Every player gives you all of one resource.' },
};
export const COLORS = ['#d84a3f', '#3f7fe0', '#3fae5a', '#eaa63a', '#9a5de6', '#e9e2d0'];
export const WIN = 10;

const ROWS = [3, 4, 5, 6, 5, 4, 3], W = Math.sqrt(3);
export const GEO = (() => {
  const hexes = [], verts = [], edges = [], vm = {}, em = {};
  ROWS.forEach((n, r) => { for (let i = 0; i < n; i++) hexes.push({ x: (i - (n - 1) / 2) * W, z: (r - 3) * 1.5, verts: [], edges: [] }); });
  const vid = (x, z) => {
    const k = Math.round(x * 100) + ',' + Math.round(z * 100);
    if (vm[k] == null) { vm[k] = verts.length; verts.push({ x, z, hexes: [], adj: [], edges: [] }); }
    return vm[k];
  };
  hexes.forEach((h, hi) => {
    const vs = [];
    for (let k = 0; k < 6; k++) { const a = Math.PI / 180 * (60 * k + 30); vs.push(vid(h.x + Math.cos(a), h.z + Math.sin(a))); }
    vs.forEach((v, k) => {
      verts[v].hexes.push(hi); h.verts.push(v);
      const w = vs[(k + 1) % 6], key = Math.min(v, w) + '-' + Math.max(v, w);
      if (em[key] == null) {
        em[key] = edges.length; edges.push({ a: v, b: w, hexes: [] });
        verts[v].adj.push(w); verts[w].adj.push(v); verts[v].edges.push(em[key]); verts[w].edges.push(em[key]);
      }
      edges[em[key]].hexes.push(hi); h.edges.push(em[key]);
    });
  });
  hexes.forEach((h, i) => { h.nb = hexes.map((_, j) => j).filter(j => j !== i && Math.hypot(hexes[j].x - h.x, hexes[j].z - h.z) < 2); });
  edges.forEach(e => { e.x = (verts[e.a].x + verts[e.b].x) / 2; e.z = (verts[e.a].z + verts[e.b].z) / 2; });
  const coast = edges.map((_, i) => i).filter(i => edges[i].hexes.length === 1)
    .sort((a, b) => Math.atan2(edges[a].z, edges[a].x) - Math.atan2(edges[b].z, edges[b].x));
  return { hexes, verts, edges, coast };
})();

const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const zero = () => Object.fromEntries(RES.map(r => [r, 0]));
export const total = res => RES.reduce((t, r) => t + (res[r] || 0), 0);
const fmt = c => Object.entries(c).filter(([, n]) => n).map(([r, n]) => n + INFO[r].icon).join(' ');

export function newGame(players) {
  const n = players.length;
  const res = shuffle([...Array(6).fill('timber'), ...Array(5).fill('stone'), ...Array(6).fill('grain'), ...Array(6).fill('wool'), ...Array(5).fill('iron'), 'waste', 'waste']);
  const prod = res.map((r, i) => r === 'waste' ? -1 : i).filter(i => i >= 0);
  const pool = [2, 2, 12, 12, ...[3, 4, 5, 6, 8, 9, 10, 11].flatMap(x => [x, x, x])];
  let nums;
  for (let t = 0; t < 5000; t++) {
    nums = Array(30).fill(0);
    shuffle(pool).forEach((x, k) => nums[prod[k]] = x);
    if (!nums.some((x, i) => (x === 6 || x === 8) && GEO.hexes[i].nb.some(j => nums[j] === 6 || nums[j] === 8))) break;
  }
  const htypes = shuffle(['any', 'any', 'any', 'any', 'any', ...RES]);
  const C = GEO.coast;
  const deck = shuffle([...Array(20).fill('knight'), ...Array(5).fill('vp'), ...Array(3).fill('road'), ...Array(3).fill('bounty'), ...Array(3).fill('tax')]);
  const order = [...Array(n).keys(), ...[...Array(n).keys()].reverse()];
  return {
    phase: 'setup', turn: 0, rollId: 0, dice: [3, 4], after: 'main', free: 0, devPlayed: false,
    players: players.map((p, i) => ({ name: p.name, color: COLORS[i], res: zero(), cards: [], fresh: [], knights: 0, road: 0, pieces: { road: 15, village: 5, castle: 4 } })),
    hexes: res.map((r, i) => ({ res: r, num: nums[i] })),
    dragon: res.indexOf('waste'),
    harbors: htypes.map((type, i) => ({ e: C[Math.floor(i * C.length / 10)], type })),
    buildings: {}, roads: {}, deck, setup: { i: 0, order, v: null },
    discard: {}, victims: [], trade: null, longest: -1, army: -1, winner: -1,
    log: ['The realm of Emberhold awakens. Place your first village.'],
  };
}

const L = (s, m) => { s.log.push(m); if (s.log.length > 80) s.log.shift(); };
const nm = (s, p) => s.players[p].name;

function canVillage(s, v, p, setup) {
  if (s.buildings[v] || GEO.verts[v].adj.some(a => s.buildings[a])) return false;
  return setup || GEO.verts[v].edges.some(e => s.roads[e] === p);
}
function canRoad(s, e, p) {
  if (s.roads[e] != null) return false;
  const E = GEO.edges[e];
  if (s.phase === 'setup') return E.a === s.setup.v || E.b === s.setup.v;
  return [E.a, E.b].some(v => {
    const b = s.buildings[v];
    if (b) return b.p === p;
    return GEO.verts[v].edges.some(x => x !== e && s.roads[x] === p);
  });
}

export function valid(s, p, kind) {
  if (kind === 'village') return GEO.verts.map((_, i) => i).filter(v => canVillage(s, v, p, s.phase === 'setup'));
  if (kind === 'road') return GEO.edges.map((_, i) => i).filter(e => canRoad(s, e, p));
  if (kind === 'castle') return Object.keys(s.buildings).filter(v => s.buildings[v].p === p && s.buildings[v].type === 'village').map(Number);
  if (kind === 'dragon') return GEO.hexes.map((_, i) => i).filter(h => h !== s.dragon);
  return [];
}

export function rate(s, p, r) {
  let best = 4;
  for (const h of s.harbors) {
    const E = GEO.edges[h.e];
    if ([E.a, E.b].some(v => s.buildings[v]?.p === p)) best = Math.min(best, h.type === 'any' ? 3 : h.type === r ? 2 : 4);
  }
  return best;
}

function roadLen(s, p) {
  let best = 0;
  const dfs = (v, used) => {
    let m = used.size;
    const b = s.buildings[v];
    if (used.size && b && b.p !== p) return m;
    for (const e of GEO.verts[v].edges) if (s.roads[e] === p && !used.has(e)) {
      used.add(e); const E = GEO.edges[e];
      m = Math.max(m, dfs(E.a === v ? E.b : E.a, used)); used.delete(e);
    }
    return m;
  };
  for (const e in s.roads) if (s.roads[e] === p) { const E = GEO.edges[e]; best = Math.max(best, dfs(E.a, new Set()), dfs(E.b, new Set())); }
  return best;
}

function updLongest(s) {
  const len = s.players.map((P, i) => (P.road = roadLen(s, i)));
  const max = Math.max(...len), h = s.longest;
  if (max < 5) { if (h >= 0) L(s, `${nm(s, h)} loses the Grand Highway.`); s.longest = -1; return; }
  if (h >= 0 && len[h] === max) return;
  const top = len.map((l, i) => l === max ? i : -1).filter(i => i >= 0);
  s.longest = top.length === 1 ? top[0] : -1;
  if (s.longest >= 0) L(s, `🛣️ ${nm(s, s.longest)} claims the Grand Highway (${max}).`);
}

export function vp(s, i, hidden = true) {
  const P = s.players[i];
  let v = 0;
  for (const k in s.buildings) if (s.buildings[k].p === i) v += s.buildings[k].type === 'castle' ? 2 : 1;
  if (s.longest === i) v += 2;
  if (s.army === i) v += 2;
  if (hidden && P.cards) v += [...P.cards, ...P.fresh].filter(c => c === 'vp').length;
  return v;
}

function steal(s, p, v) {
  const V = s.players[v], pool = RES.flatMap(r => Array(V.res[r]).fill(r));
  if (!pool.length) return;
  const r = pool[Math.floor(Math.random() * pool.length)];
  V.res[r]--; s.players[p].res[r]++;
  L(s, `🗡️ ${nm(s, p)} steals a card from ${nm(s, v)}.`);
}

function produce(s, n) {
  const gain = s.players.map(zero);
  s.hexes.forEach((h, i) => {
    if (h.num !== n || i === s.dragon) return;
    for (const v of GEO.hexes[i].verts) { const b = s.buildings[v]; if (b) gain[b.p][h.res] += b.type === 'castle' ? 2 : 1; }
  });
  gain.forEach((g, p) => { if (total(g)) { RES.forEach(r => s.players[p].res[r] += g[r]); L(s, `${nm(s, p)} gathers ${fmt(g)}`); } });
}

const okRes = o => o && typeof o === 'object' && Object.entries(o).every(([r, n]) => RES.includes(r) && Number.isInteger(n) && n >= 0);

export function apply(s, p, a) {
  const P = s.players[p], cur = p === s.turn, ph = s.phase;
  if (!P || !a) return 'Unknown player';
  if (ph === 'over') return 'The game is over';
  const has = c => Object.entries(c).every(([r, n]) => P.res[r] >= n);
  const pay = c => { for (const r in c) P.res[r] -= c[r]; };
  const err = (() => {
    switch (a.t) {
      case 'build': {
        if (!cur) return 'Not your turn';
        const { kind: k, id } = a;
        if (ph === 'setup') {
          if (k === 'village' && s.setup.v == null && canVillage(s, id, p, true)) {
            s.buildings[id] = { p, type: 'village' }; P.pieces.village--; s.setup.v = id;
            if (s.setup.i >= s.players.length) {
              GEO.verts[id].hexes.forEach(h => { const r = s.hexes[h].res; if (r !== 'waste') P.res[r]++; });
            }
            L(s, `${nm(s, p)} founds a village.`); return;
          }
          if (k === 'road' && s.setup.v != null && canRoad(s, id, p)) {
            s.roads[id] = p; P.pieces.road--; s.setup.v = null; s.setup.i++;
            if (s.setup.i >= s.setup.order.length) { s.phase = 'roll'; s.turn = 0; L(s, `The realm is settled. ${nm(s, 0)} rolls first.`); }
            else s.turn = s.setup.order[s.setup.i];
            return;
          }
          return 'Invalid placement';
        }
        if (ph === 'roads') {
          if (k !== 'road' || !canRoad(s, id, p) || !P.pieces.road) return 'Invalid road';
          s.roads[id] = p; P.pieces.road--; s.free--;
          if (!s.free || !P.pieces.road || !valid(s, p, 'road').length) s.phase = s.after;
          updLongest(s); return;
        }
        if (ph !== 'main') return 'Not now';
        if (!COST[k] || k === 'card') return 'Unknown build';
        if (!P.pieces[k]) return 'No pieces left';
        if (!has(COST[k])) return 'Not enough resources';
        if (k === 'road') { if (!canRoad(s, id, p)) return 'Invalid road'; s.roads[id] = p; }
        else if (k === 'village') { if (!canVillage(s, id, p)) return 'Invalid village spot'; s.buildings[id] = { p, type: 'village' }; }
        else { const b = s.buildings[id]; if (!b || b.p !== p || b.type !== 'village') return 'Upgrade one of your villages'; b.type = 'castle'; P.pieces.village++; }
        pay(COST[k]); P.pieces[k]--;
        L(s, `${nm(s, p)} builds a ${k}.`);
        updLongest(s); return;
      }
      case 'roll': {
        if (!cur || ph !== 'roll') return 'Cannot roll now';
        const d = [1 + Math.floor(Math.random() * 6), 1 + Math.floor(Math.random() * 6)], n = d[0] + d[1];
        s.dice = d; s.rollId++;
        L(s, `🎲 ${nm(s, p)} rolls ${n}.`);
        if (n === 7) {
          s.discard = {};
          s.players.forEach((q, i) => { const c = total(q.res); if (c > 7) s.discard[i] = Math.floor(c / 2); });
          s.after = 'main';
          s.phase = Object.keys(s.discard).length ? 'discard' : 'dragon';
          L(s, '🐉 The dragon stirs!');
        } else { produce(s, n); s.phase = 'main'; }
        return;
      }
      case 'discard': {
        const need = s.discard[p];
        if (ph !== 'discard' || !need) return 'No discard needed';
        if (!okRes(a.res) || total(a.res) !== need || !has(a.res)) return `Discard exactly ${need} cards`;
        pay(a.res); delete s.discard[p];
        L(s, `${nm(s, p)} discards ${need} cards.`);
        if (!Object.keys(s.discard).length) s.phase = 'dragon';
        return;
      }
      case 'dragon': {
        if (!cur || ph !== 'dragon') return 'Not now';
        if (!GEO.hexes[a.hex] || a.hex === s.dragon) return 'Choose another land';
        s.dragon = a.hex;
        L(s, `🐉 ${nm(s, p)} sends the dragon to the ${INFO[s.hexes[a.hex].res].land}.`);
        const vic = [...new Set(GEO.hexes[a.hex].verts.map(v => s.buildings[v]?.p).filter(x => x != null && x !== p && total(s.players[x].res) > 0))];
        if (vic.length === 1) { steal(s, p, vic[0]); s.phase = s.after; }
        else if (vic.length) { s.victims = vic; s.phase = 'steal'; }
        else s.phase = s.after;
        return;
      }
      case 'steal': {
        if (!cur || ph !== 'steal' || !s.victims.includes(a.target)) return 'Invalid target';
        steal(s, p, a.target); s.victims = []; s.phase = s.after; return;
      }
      case 'end': {
        if (!cur || ph !== 'main') return 'Cannot end turn now';
        P.cards.push(...P.fresh); P.fresh = []; s.devPlayed = false; s.trade = null;
        s.turn = (s.turn + 1) % s.players.length; s.phase = 'roll';
        L(s, `— ${nm(s, s.turn)}'s turn —`); return;
      }
      case 'buy': {
        if (!cur || ph !== 'main') return 'Not now';
        if (!s.deck.length) return 'No decrees left';
        if (!has(COST.card)) return 'Not enough resources';
        pay(COST.card); P.fresh.push(s.deck.pop());
        L(s, `📜 ${nm(s, p)} acquires a royal decree.`); return;
      }
      case 'play': {
        const c = a.card, i = P.cards.indexOf(c);
        if (!cur || !(ph === 'main' || (ph === 'roll' && c === 'knight'))) return 'Cannot play that now';
        if (c === 'vp' || i < 0) return 'You have no such decree';
        if (s.devPlayed) return 'One decree per turn';
        if (c === 'bounty' && !(Array.isArray(a.res) && a.res.length === 2 && a.res.every(r => RES.includes(r)))) return 'Pick 2 resources';
        if (c === 'tax' && !RES.includes(a.res)) return 'Pick a resource';
        P.cards.splice(i, 1); s.devPlayed = true;
        L(s, `${CARDS[c].icon} ${nm(s, p)} plays ${CARDS[c].name}.`);
        if (c === 'knight') {
          P.knights++;
          const hk = s.army >= 0 ? s.players[s.army].knights : 2;
          if (s.army !== p && P.knights > hk) { s.army = p; L(s, `🛡️ ${nm(s, p)} commands the Mightiest Host.`); }
          s.after = ph; s.phase = 'dragon';
        } else if (c === 'road') {
          s.free = 2; s.after = 'main';
          if (P.pieces.road && valid(s, p, 'road').length) s.phase = 'roads';
        } else if (c === 'bounty') a.res.forEach(r => P.res[r]++);
        else {
          let n = 0;
          s.players.forEach((q, j) => { if (j !== p) { n += q.res[a.res]; q.res[a.res] = 0; } });
          P.res[a.res] += n; L(s, `💰 ${nm(s, p)} collects ${n} ${INFO[a.res].icon}`);
        }
        return;
      }
      case 'bank': {
        if (!cur || ph !== 'main') return 'Not now';
        if (!RES.includes(a.give) || !RES.includes(a.get) || a.give === a.get) return 'Invalid trade';
        const k = rate(s, p, a.give);
        if (P.res[a.give] < k) return `Need ${k} ${INFO[a.give].name}`;
        P.res[a.give] -= k; P.res[a.get]++;
        L(s, `⚖️ ${nm(s, p)} trades ${k}${INFO[a.give].icon} → 1${INFO[a.get].icon} with the bank.`); return;
      }
      case 'offer': {
        if (!cur || ph !== 'main') return 'Not now';
        if (!okRes(a.give) || !okRes(a.want) || !total(a.give) || !total(a.want) || !has(a.give)) return 'Invalid offer';
        const to = Number.isInteger(a.to) && a.to !== p && s.players[a.to] ? a.to : -1;
        s.trade = { give: a.give, want: a.want, to, acc: [], dec: [] };
        L(s, `🤝 ${nm(s, p)} offers ${fmt(a.give)} for ${fmt(a.want)}${to >= 0 ? ' to ' + nm(s, to) : ''}.`); return;
      }
      case 'accept': case 'decline': {
        const T = s.trade;
        if (!T || cur || (T.to >= 0 && T.to !== p)) return 'No offer for you';
        if (a.t === 'accept') {
          if (!has(T.want)) return `You need ${fmt(T.want)} to accept`;
          if (T.to === p) {
            const O = s.players[s.turn];
            if (!RES.every(r => O.res[r] >= (T.give[r] || 0))) return `${nm(s, s.turn)} no longer has the goods`;
            RES.forEach(r => { const g = T.give[r] || 0, w = T.want[r] || 0; O.res[r] += w - g; P.res[r] += g - w; });
            L(s, `🤝 ${nm(s, s.turn)} trades with ${nm(s, p)}.`); s.trade = null; return;
          }
          if (!T.acc.includes(p)) T.acc.push(p); T.dec = T.dec.filter(x => x !== p);
        }
        else { T.acc = T.acc.filter(x => x !== p); if (!T.dec.includes(p)) T.dec.push(p); }
        return;
      }
      case 'confirm': {
        const T = s.trade, Q = s.players[a.with];
        if (!cur || !T || !T.acc.includes(a.with)) return 'No such acceptance';
        if (!has(T.give) || !RES.every(r => Q.res[r] >= (T.want[r] || 0))) return 'Someone lacks the goods';
        RES.forEach(r => { const g = T.give[r] || 0, w = T.want[r] || 0; P.res[r] += w - g; Q.res[r] += g - w; });
        L(s, `🤝 ${nm(s, p)} trades with ${nm(s, a.with)}.`); s.trade = null; return;
      }
      case 'cancel': { if (!cur) return 'Not your offer'; s.trade = null; return; }
    }
    return 'Unknown action';
  })();
  if (err) return err;
  if (vp(s, s.turn) >= WIN && s.phase !== 'setup') {
    s.phase = 'over'; s.winner = s.turn;
    L(s, `👑 ${nm(s, s.turn)} rules Emberhold with ${vp(s, s.turn)} points!`);
  }
}

export function view(s, me) {
  const v = JSON.parse(JSON.stringify(s));
  v.players.forEach((P, i) => {
    P.n = total(P.res); P.dn = P.cards.length + P.fresh.length; P.vp = vp(s, i, s.phase === 'over' || i === me || me < 0);
    if (me >= 0 && i !== me && s.phase !== 'over') { P.res = null; P.cards = null; P.fresh = null; }
  });
  v.deckN = s.deck.length; delete v.deck;
  return v;
}
