import { newGame, apply, view } from './game.js';

const PREFIX = 'emberhold-v1-';
// Optional relay (TURN) for players behind strict mobile/office networks, e.g. a free metered.ca account:
// { urls: 'turn:YOUR.relay.metered.ca:80', username: 'USER', credential: 'PASS' }
const TURN = [];
const OPTS = { config: { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun1.l.google.com:19302' }, { urls: 'stun:stun.cloudflare.com:3478' }, ...TURN] } };

let wake = null;
async function keepAwake() { try { if (!wake && navigator.wakeLock && !document.hidden) { wake = await navigator.wakeLock.request('screen'); wake.onrelease = () => { wake = null; }; } } catch { } }

export class Net {
  constructor(onState, onMsg) {
    this.onState = onState; this.onMsg = onMsg; this.me = -1; this.conns = [];
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) return;
      keepAwake();
      if (this.peer?.disconnected && !this.peer.destroyed) this.peer.reconnect();
      if (this.mode === 'guest' && !this.conn?.open) this.connect();
    });
  }

  local(names) { this.mode = 'local'; this.s = newGame(names.map(name => ({ name }))); keepAwake(); this.push(); }

  host(name) {
    this.mode = 'host'; this.me = 0;
    this.code = Array.from({ length: 5 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[Math.floor(Math.random() * 32)]).join('');
    this.lobby = [{ name }];
    this.peer = new Peer(PREFIX + this.code, OPTS);
    this.peer.on('open', () => this.pushLobby());
    this.peer.on('disconnected', () => setTimeout(() => !this.peer.destroyed && this.peer.reconnect(), 1500));
    this.peer.on('error', e => this.onMsg('Network: ' + e.type, true));
    this.peer.on('connection', c => {
      c.on('data', d => this.hostMsg(c, d));
      c.on('close', () => {
        if (!this.conns.includes(c)) return;
        this.conns = this.conns.filter(x => x !== c);
        if (!this.s && c.pid != null) { this.lobby.splice(c.pid, 1); this.conns.forEach(x => { if (x.pid > c.pid) x.pid--; }); this.pushLobby(); }
        else if (c.pid != null) this.onMsg(`${this.s.players[c.pid].name} lost connection`);
      });
    });
    keepAwake();
  }

  attach(c, pid) {
    this.conns.filter(x => x.pid === pid).forEach(x => { this.conns = this.conns.filter(y => y !== x); x.close(); });
    c.pid = pid; this.conns.push(c);
  }

  hostMsg(c, d) {
    if (d.t === 'ping') return c.send({ t: 'pong' });
    if (d.t === 'join') {
      const name = String(d.name || 'Guest').slice(0, 16);
      const list = this.s ? this.s.players : this.lobby, i = list.findIndex(p => p.name === name);
      if (i > 0 && !this.s && this.conns.some(x => x.pid === i && x !== c && x.open)) return c.send({ t: 'err', m: 'That name is taken', fatal: true });
      if (i > 0) { this.attach(c, i); this.onMsg(`${name} ${this.s ? 'rejoined' : 'reconnected'}`); return this.s ? this.push() : this.pushLobby(); }
      if (i === 0 || this.s) return c.send({ t: 'err', m: i === 0 ? 'That name is taken' : 'Game already started — rejoin with your exact name', fatal: true });
      if (this.lobby.length >= 6) return c.send({ t: 'err', m: 'Room is full', fatal: true });
      this.attach(c, this.lobby.length); this.lobby.push({ name }); this.pushLobby();
    } else if (d.t === 'act' && this.s && c.pid != null) {
      const e = apply(this.s, c.pid, d.a);
      if (e) c.send({ t: 'err', m: e }); else this.push();
    }
  }

  pushLobby() {
    const l = { phase: 'lobby', code: this.code, players: this.lobby };
    this.onState(l, 0);
    this.conns.forEach(c => c.open && c.send({ t: 'state', s: l, me: c.pid }));
  }

  start() {
    if (this.lobby.length < 2) return this.onMsg('Need at least 2 players', true);
    this.s = newGame(this.lobby); this.push();
  }

  join(code, name) {
    this.mode = 'guest'; this.code = code.trim().toUpperCase(); this.name = name;
    this.peer = new Peer(OPTS);
    this.peer.on('open', () => this.connect());
    this.peer.on('disconnected', () => setTimeout(() => !this.peer.destroyed && this.peer.reconnect(), 1500));
    this.peer.on('error', e => {
      if (e.type === 'peer-unavailable') {
        if (this.joined) { this.onMsg('Host unreachable — retrying…', true); this.retry(5000); }
        else this.onMsg('Realm not found — check the code', true);
      } else this.onMsg('Network: ' + e.type, true);
    });
    clearInterval(this.hb);
    this.hb = setInterval(() => {
      if (!this.conn?.open) return;
      this.conn.send({ t: 'ping' });
      if (Date.now() - this.seen > 15000) { this.conn.close(); this.retry(500); }
    }, 5000);
    keepAwake();
  }

  retry(ms) { clearTimeout(this.rt); this.rt = setTimeout(() => this.connect(), ms); }

  connect() {
    if (!this.peer || this.peer.destroyed) return;
    if (this.peer.disconnected) { this.peer.reconnect(); return this.retry(2000); }
    if (this.conn?.open) return;
    const c = this.conn = this.peer.connect(PREFIX + this.code, { reliable: true });
    c.on('open', () => { this.seen = Date.now(); c.send({ t: 'join', name: this.name }); });
    c.on('data', d => {
      this.seen = Date.now();
      if (d.t === 'state') { this.joined = true; this.me = d.me; this.onState(d.s, d.me); }
      else if (d.t === 'err') { this.onMsg(d.m, true); if (d.fatal) { this.joined = false; this.peer.destroy(); } }
    });
    c.on('close', () => { if (this.conn === c && this.joined && !this.peer.destroyed) { this.onMsg('Connection lost — reconnecting…', true); this.retry(2500); } });
  }

  act(a, pid) {
    if (this.mode === 'guest') {
      if (!this.conn?.open) { this.onMsg('Reconnecting… try again in a moment', true); return this.connect(); }
      return this.conn.send({ t: 'act', a });
    }
    const e = apply(this.s, this.mode === 'local' ? pid : 0, a);
    if (e) this.onMsg(e, true); else this.push();
  }

  push() {
    if (this.mode === 'local') return this.onState(view(this.s, -1), -1);
    this.onState(view(this.s, 0), 0);
    this.conns.forEach(c => c.open && c.send({ t: 'state', s: view(this.s, c.pid), me: c.pid }));
  }
}
