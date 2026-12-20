import * as Scene from './scene.js';
import { Net } from './net.js';
import { RES, INFO, COST, CARDS, valid, rate, WIN } from './game.js';
import { sfx, cycleSound, soundIcon } from './sound.js';

const $ = id => document.getElementById(id);
const NAMES = ['Aldric', 'Brynn', 'Cedric', 'Delia', 'Edric', 'Freya'];
let S = null, ME = -1, mode = null, modalKey = null, prev = null;
const net = new Net(onState, toast);
const ic = c => Object.entries(c).map(([r, n]) => INFO[r].icon.repeat(n)).join('');
const zero = () => Object.fromEntries(RES.map(r => [r, 0]));

function B(html, fn, on = true, cls = '') {
  const b = document.createElement('button');
  b.className = 'btn ' + cls; b.innerHTML = html; b.disabled = !on; b.onclick = fn; return b;
}
function toast(m, bad) {
  const d = document.createElement('div'); d.textContent = m; if (bad) d.className = 'bad';
  $('toast').append(d); setTimeout(() => d.remove(), 4000); if (bad) sfx.bad();
}
function show(id) { ['menu', 'lobby', 'hud'].forEach(k => $(k).classList.toggle('hidden', k !== id)); }
const nameVal = () => $('name').value.trim() || NAMES[Math.floor(Math.random() * 6)];
const actor = () => net.mode === 'local' ? (S.phase === 'discard' ? +Object.keys(S.discard)[0] : S.turn) : ME;
const act = (a, pid = actor()) => net.act(a, pid);

$('hostBtn').onclick = () => { net.host(nameVal()); show('lobby'); $('lobbyNote').textContent = 'Opening the gates…'; };
$('joinBtn').onclick = () => {
  if (!$('code').value.trim()) return toast('Enter a realm code', true);
  net.join($('code').value, nameVal()); show('lobby'); $('startBtn').classList.add('hidden'); $('lobbyNote').textContent = 'Riding to the realm…';
};
$('localBtn').onclick = () => net.local(NAMES.slice(0, +$('count').value));
$('startBtn').onclick = () => net.start();
$('roomCode').onclick = () => { navigator.clipboard?.writeText(S.code); toast('Code copied'); };
$('inviteBtn').onclick = async () => {
  const url = `${location.origin}${location.pathname}?room=${S.code}`;
  try { if (navigator.share) return await navigator.share({ title: 'Emberhold', text: `Join my realm in Emberhold! Code ${S.code}`, url }); } catch { return; }
  navigator.clipboard?.writeText(url); toast('Invite link copied');
};
$('logBtn').onclick = () => $('log').classList.toggle('open');
$('soundBtn').textContent = soundIcon();
$('soundBtn').onclick = () => { $('soundBtn').textContent = cycleSound(); sfx.click(); };
$('camBtn').onclick = () => Scene.resetView();
document.addEventListener('click', e => { if (e.target.closest('.btn, .rc.dc') && !e.target.closest('#soundBtn')) sfx.click(); }, true);
const room = new URLSearchParams(location.search).get('room');
if (room) { $('code').value = room.toUpperCase(); $('name').focus(); toast('Enter your name and tap Join Realm'); }
addEventListener('keydown', e => { if (e.key === 'Escape' && mode) { mode = null; render(); } });

window.emberhold = { net, state: () => S };
await Scene.init($('c'));

function onState(s, me) {
  S = s; ME = me;
  if (s.phase === 'lobby') {
    show('lobby');
    $('roomCode').textContent = s.code || '·····';
    $('lobbyList').innerHTML = s.players.map((p, i) => `<li><span style="color:${['#d84a3f', '#3f7fe0', '#3fae5a', '#eaa63a', '#9a5de6', '#a89a7a'][i]}">⬢</span>${p.name}${i === 0 ? ' 👑' : ''}${i === me ? ' (you)' : ''}</li>`).join('');
    $('startBtn').classList.toggle('hidden', net.mode !== 'host');
    $('inviteBtn').classList.toggle('hidden', !s.code);
    $('startBtn').disabled = s.players.length < 2;
    $('lobbyNote').textContent = net.mode === 'host' ? (s.players.length < 2 ? 'Waiting for friends to join…' : `${s.players.length} lords assembled`) : 'Waiting for the host to begin…';
    return;
  }
  show('hud'); render(); cues();
}

function cues() {
  const me = net.mode === 'local' ? null : ME, cards = S.players.map((q, i) => me == null || i === me ? q.n : 0).reduce((a, b) => a + b, 0);
  const now = { turn: S.turn, phase: S.phase, cards, log: S.log.length, roll: S.rollId, acc: [...(S.trade?.acc || [])] };
  if (prev) {
    if (now.turn !== prev.turn && S.phase !== 'setup' && (me == null || S.turn === me)) sfx.turn();
    if (cards > prev.cards && S.phase !== 'setup') setTimeout(sfx.gain, now.roll !== prev.roll ? 1300 : 0);
    if (now.log > prev.log && /^(⚖️|🤝).* trades/.test(S.log.at(-1))) sfx.trade();
    const acc = S.trade?.acc || [], was = prev.acc || [];
    if (S.turn === (me ?? S.turn) && acc.some(i => !was.includes(i))) { toast(`${S.players[acc.find(i => !was.includes(i))].name} accepted — tap Confirm to trade`); sfx.turn(); }
    if (now.phase === 'over' && prev.phase !== 'over') sfx.win();
  }
  prev = now;
}

function render() {
  const A = actor(), P = S.players[A], mine = A === S.turn, ph = S.phase, cur = S.players[S.turn];
  if (ph !== 'main' || !mine) mode = null;
  Scene.update(S);

  $('players').innerHTML = S.players.map((q, i) => `<div class="panel pl ${i === S.turn ? 'turn' : ''}" style="--c:${q.color}">
    <div class="top"><span>${q.name}${i === ME ? ' (you)' : ''}</span><span class="vp">${q.vp}★</span></div>
    <div class="stats"><span title="Cards">🂠 ${q.n}</span><span title="Decrees">📜 ${q.dn}</span><span title="Knights">⚔️ ${q.knights}</span><span title="Longest road">🛤️ ${q.road}</span>
    ${S.longest === i ? '<span class="badge">Grand Highway</span>' : ''}${S.army === i ? '<span class="badge">Mightiest Host</span>' : ''}</div></div>`).join('');

  const who = mine && net.mode !== 'local' ? 'Your' : `${cur.name}'s`;
  const d = S.dice[0] + S.dice[1];
  const txt = {
    setup: [`${who} founding`, S.setup.v == null ? 'Place a village on a glowing crossroads' : 'Place a road beside your new village'],
    roll: [`${who} turn`, 'Roll the dice — or play a Knight first'],
    discard: ['The dragon stirs!', `Waiting for ${Object.keys(S.discard).map(i => S.players[i].name).join(', ')} to discard`],
    dragon: [`${who} turn`, 'Send the dragon to a land'],
    steal: [`${who} turn`, 'Choose whom to rob'],
    main: [`${who} turn${S.rollId ? ` · rolled ${d}` : ''}`, mode ? `Choose where to build your ${mode} (Esc to cancel)` : 'Build, trade, or end your turn'],
    roads: [`${who} turn`, `Place ${S.free} free road${S.free > 1 ? 's' : ''}`],
    over: [`👑 ${S.players[S.winner]?.name} rules Emberhold`, 'The age has ended'],
  }[ph];
  $('banner').innerHTML = `<span style="color:${cur.color};text-shadow:0 1px 0 #0006">⬢</span> ${txt[0]}<small>${txt[1]}</small>`;

  const L = $('logList'), atBottom = L.scrollHeight - L.scrollTop - L.clientHeight < 30;
  L.innerHTML = S.log.map(m => `<div>${m.replace(/</g, '&lt;')}</div>`).join('');
  if (atBottom) L.scrollTop = L.scrollHeight;

  $('hand').innerHTML = RES.map(r => `<div class="rc ${P.res[r] ? '' : 'zero'}" style="--c:${INFO[r].color}" title="${INFO[r].land}"><span class="ic">${INFO[r].icon}</span>${INFO[r].name}<span class="n">${P.res[r]}</span></div>`).join('');

  const D = $('decrees'); D.innerHTML = '';
  const cnt = (arr) => arr.reduce((o, c) => (o[c] = (o[c] || 0) + 1, o), {});
  for (const [arr, fresh] of [[P.cards, false], [P.fresh, true]]) for (const [c, n] of Object.entries(cnt(arr))) {
    const e = document.createElement('div');
    e.className = 'rc dc' + (fresh ? ' fresh' : '');
    e.title = CARDS[c].desc + (fresh ? ' (usable next turn)' : '');
    e.innerHTML = `<span class="ic">${CARDS[c].icon}</span>${CARDS[c].name}<span class="n">${n}</span>`;
    if (!fresh && c !== 'vp') e.onclick = () => playCard(c);
    D.append(e);
  }

  const can = c => RES.every(r => P.res[r] >= (c[r] || 0));
  const main = mine && ph === 'main', X = $('actions'); X.innerHTML = '';
  X.append(B('🎲 Roll', () => act({ t: 'roll' }), mine && ph === 'roll', 'gold'));
  for (const k of ['road', 'village', 'castle'])
    X.append(B(`${k[0].toUpperCase() + k.slice(1)}<span class="cost">${ic(COST[k])}</span>`, () => tryMode(k), main, mode === k ? 'on' : can(COST[k]) && P.pieces[k] > 0 ? '' : 'dim'));
  X.append(B(`Decree<span class="cost">${ic(COST.card)}</span>`, () => act({ t: 'buy' }), main && can(COST.card) && S.deckN > 0));
  X.append(B('⚖️ Trade', tradeModal, main));
  X.append(B('End Turn', () => act({ t: 'end' }), main, 'gold'));

  renderOffer(A, mine);

  let kind = null, cb = null;
  if (mine) {
    if (ph === 'setup') { kind = S.setup.v == null ? 'village' : 'road'; cb = id => act({ t: 'build', kind, id }); }
    else if (ph === 'dragon') { kind = 'dragon'; cb = hex => act({ t: 'dragon', hex }); }
    else if (ph === 'roads') { kind = 'road'; cb = id => act({ t: 'build', kind: 'road', id }); }
    else if (main && mode) { kind = mode; cb = id => { mode = null; act({ t: 'build', kind, id }); }; }
  }
  Scene.setPick(kind, kind ? valid(S, A, kind) : [], cb, main && !!mode);

  if (ph === 'over') overModal();
  else if (ph === 'discard' && S.discard[A]) discardModal(A, S.discard[A]);
  else if (ph === 'steal' && mine) stealModal();
  else if (['discard', 'steal', 'over'].includes(modalKey?.split(':')[0]) || (modalKey && !main)) closeModal();
}

function renderOffer(A, mine) {
  const T = S.trade, O = $('offer');
  O.classList.toggle('hidden', !T);
  if (!T) return;
  const p = S.turn;
  const nm = c => Object.entries(c).filter(([, n]) => n).map(([r, n]) => `${n} ${INFO[r].icon} ${INFO[r].name}`).join(', ');
  O.innerHTML = `<b>🤝 ${S.players[p].name}</b> offers <b>${nm(T.give)}</b> for <b>${nm(T.want)}</b>${T.to >= 0 ? ` to <b style="color:${S.players[T.to].color}">${S.players[T.to].name}</b>` : ''}`;
  S.players.forEach((q, i) => {
    if (i === p || (T.to >= 0 && i !== T.to)) return;
    const row = document.createElement('div'); row.className = 'who';
    const st = T.acc.includes(i) ? '✅' : T.dec.includes(i) ? '❌' : '…';
    row.innerHTML = `<span style="color:${q.color};font-weight:700">${q.name}</span><span>${st}</span>`;
    if (net.mode === 'local' || ME === i) {
      const R = S.players[i].res, can = !R || RES.every(r => R[r] >= (T.want[r] || 0)), need = Object.entries(T.want).filter(([, n]) => n).map(([r, n]) => n + INFO[r].icon).join('');
      row.append(B(can ? (T.to === i ? 'Accept & trade' : 'Accept') : `Need ${need}`, () => act({ t: 'accept' }, i), can && !T.acc.includes(i), 'sm' + (can ? ' gold' : '')), B('Decline', () => act({ t: 'decline' }, i), !T.dec.includes(i), 'sm'));
      if (T.acc.includes(i) && !mine) row.append(Object.assign(document.createElement('small'), { textContent: `Waiting for ${S.players[p].name} to confirm…` }));
    }
    if (mine && T.acc.includes(i)) row.append(B(`Confirm trade with ${q.name}`, () => act({ t: 'confirm', with: i }), true, 'sm gold'));
    O.append(row);
  });
  if (mine) O.append(B('Withdraw offer', () => act({ t: 'cancel' }), true, 'sm'));
}

function openModal(key, build) {
  if (modalKey === key) return;
  modalKey = key; const M = $('modalBox'); M.innerHTML = ''; build(M); $('modal').classList.remove('hidden');
}
function closeModal() { modalKey = null; $('modal').classList.add('hidden'); }
const h = (tag, html) => { const e = document.createElement(tag); e.innerHTML = html; return e; };

function stepper(label, get, set, max) {
  const w = h('div', `<span>${label}</span>`); w.className = 'stepper';
  const v = h('span', get()); v.className = 'v';
  w.append(B('+', () => { if (get() < max()) set(get() + 1); v.textContent = get(); }, true, 'sm'), v, B('−', () => { if (get() > 0) set(get() - 1); v.textContent = get(); }, true, 'sm'));
  return w;
}

function discardModal(A, need) {
  openModal(`discard:${A}:${need}`, M => {
    const P = S.players[A], sel = zero(), row = h('div', ''); row.className = 'pickrow';
    const go = B(`Discard 0/${need}`, () => act({ t: 'discard', res: sel }, A), false, 'gold');
    const upd = () => { const t = RES.reduce((a, r) => a + sel[r], 0); go.innerHTML = `Discard ${t}/${need}`; go.disabled = t !== need; };
    RES.forEach(r => row.append(stepper(`${INFO[r].icon}<br>${P.res[r]}`, () => sel[r], v => { sel[r] = v; upd(); }, () => P.res[r])));
    M.append(h('h2', `🐉 ${P.name}, discard ${need}`), h('p', 'The dragon’s greed demands half your hoard.'), row, go);
  });
}

function stealModal() {
  openModal('steal:' + S.victims.join(), M => {
    const row = h('div', ''); row.className = 'pickrow';
    S.victims.forEach(v => row.append(B(`${S.players[v].name} (${S.players[v].n}🂠)`, () => act({ t: 'steal', target: v }))));
    M.append(h('h2', '🗡️ Rob whom?'), row);
  });
}

function overModal() {
  openModal('over', M => {
    const rank = S.players.map((p, i) => [p, i]).sort((a, b) => b[0].vp - a[0].vp);
    M.append(h('h2', `👑 ${S.players[S.winner].name} rules Emberhold!`),
      h('div', rank.map(([p]) => `<div style="display:flex;justify-content:space-between;gap:30px;font-family:Cinzel"><span style="color:${p.color}">⬢ ${p.name}</span><b>${p.vp}★</b></div>`).join('')),
      B('New Game', () => location.reload(), true, 'gold'));
  });
}

function pickRes(title, n, cb) {
  openModal('pick:' + title, M => {
    const sel = [], row = h('div', ''); row.className = 'pickrow';
    const lab = h('p', '');
    const upd = () => { lab.textContent = sel.length ? 'Chosen: ' + sel.map(r => INFO[r].icon).join(' ') : ''; if (sel.length === n) { closeModal(); cb(n === 1 ? sel[0] : sel); } };
    RES.forEach(r => row.append(B(`${INFO[r].icon} ${INFO[r].name}`, () => { sel.push(r); upd(); })));
    M.append(h('h2', title), row, lab, B('Cancel', closeModal, true, 'sm'));
  });
}

function playCard(c) {
  if (c === 'bounty') pickRes('🎁 Bounty: take 2 resources', 2, res => act({ t: 'play', card: c, res }));
  else if (c === 'tax') pickRes('💰 Tax: claim which resource?', 1, res => act({ t: 'play', card: c, res }));
  else act({ t: 'play', card: c });
}

function tradeModal() {
  openModal('trade:' + Math.random(), M => {
    const A = actor(), P = S.players[A];
    const opt = f => RES.map(r => `<option value="${r}">${INFO[r].icon} ${INFO[r].name}${f(r)}</option>`).join('');
    const bank = h('div', `<select id="bg">${opt(r => ` (${rate(S, A, r)}:1)`)}</select><span style="align-self:center;flex:0">→</span><select id="bt">${opt(() => '')}</select>`);
    bank.className = 'row';
    bank.append(B('Exchange', () => act({ t: 'bank', give: $('bg').value, get: $('bt').value }), true, 'sm gold'));
    const give = zero(), want = zero(), grid = h('div', '<span></span>' + RES.map(r => `<span>${INFO[r].icon}<br><small>${INFO[r].name}</small></span>`).join(''));
    grid.className = 'tradegrid';
    const to = h('label', `Offer to <select id="tradeTo"><option value="-1">All lords</option>${S.players.map((q, i) => i === A ? '' : `<option value="${i}">${q.name}</option>`).join('')}</select>`);
    for (const [lab, obj, max] of [['Give', give, r => P.res[r]], ['Want', want, () => 9]]) {
      grid.append(h('span', lab));
      RES.forEach(r => grid.append(stepper('', () => obj[r], v => obj[r] = v, () => max(r))));
    }
    M.append(h('h2', '⚖️ Marketplace'), h('h3', 'Bank & Harbors'), bank, h('h3', 'Offer to other lords'), grid,
      to, B('Propose Offer', () => { act({ t: 'offer', give, want, to: +$('tradeTo').value }); closeModal(); }, true, 'gold'), B('Close', closeModal, true, 'sm'));
  });
}

function tryMode(k) {
  if (mode === k) { mode = null; return render(); }
  const A = actor(), P = S.players[A];
  const miss = RES.filter(r => P.res[r] < (COST[k][r] || 0)).map(r => `${COST[k][r] - P.res[r]} ${INFO[r].name}`);
  if (miss.length) return toast(`A ${k} needs ${miss.join(', ')} more`, true);
  if (!P.pieces[k]) return toast(`You have no ${k}s left`, true);
  const n = valid(S, A, k).length;
  if (!n) return toast({
    village: 'No open crossroads for a village. Build a road first: villages need a road of yours and two steps from any other village.',
    castle: 'No village to upgrade. Build a village first.',
    road: 'No free path touches your roads or villages.',
  }[k], true);
  mode = k; render();
  toast(`${n} spot${n > 1 ? 's' : ''} marked with arrows`);
}
