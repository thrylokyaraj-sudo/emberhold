const LEVELS = [0.6, 0.25, 0], ICONS = ['🔊', '🔉', '🔇'];
let ctx, master, amb, noiseBuf, level = +(localStorage.getItem('emberholdSound') ?? 0) || 0;

function ensure() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return true; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return false;
  ctx = new AC();
  master = ctx.createGain(); master.gain.value = LEVELS[level] * 0.5; master.connect(ctx.destination);
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  waves();
  return true;
}
addEventListener('pointerdown', ensure, { capture: true });
addEventListener('keydown', ensure, { capture: true });
document.addEventListener('visibilitychange', () => { if (!ctx) return; document.hidden ? ctx.suspend() : ctx.resume(); });

const now = () => ctx.currentTime;
function env(g, t, a, peak, dec) {
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + dec);
}
function noise(when, { f = 1000, q = 1, type = 'bandpass', a = 0.005, dec = 0.1, gain = 0.2, sweep } = {}) {
  const t = now() + when, s = ctx.createBufferSource(), bq = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = noiseBuf; s.loop = true; bq.type = type; bq.frequency.setValueAtTime(f, t); bq.Q.value = q;
  if (sweep) sweep.forEach(([fr, dt]) => bq.frequency.exponentialRampToValueAtTime(fr, t + dt));
  env(g, t, a, gain, dec); s.connect(bq).connect(g).connect(master);
  s.start(t, Math.random()); s.stop(t + a + dec + 0.05);
}
function tone(when, f, { type = 'sine', a = 0.005, dec = 0.3, gain = 0.15, to } = {}) {
  const t = now() + when, o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + a + dec);
  env(g, t, a, gain, dec); o.connect(g).connect(master); o.start(t); o.stop(t + a + dec + 0.05);
}
const bell = (w, f, g = 0.06, dec = 1.2) => { tone(w, f, { gain: g, dec }); tone(w, f * 2.76, { gain: g * 0.3, dec: dec * 0.5 }); tone(w, f * 5.4, { gain: g * 0.1, dec: dec * 0.25 }); };

function waves() {
  amb = ctx.createGain(); amb.gain.value = 0.5; amb.connect(master);
  for (const [rate, f, ph] of [[0.07, 420, 0], [0.11, 650, 2]]) {
    const s = ctx.createBufferSource(), lp = ctx.createBiquadFilter(), g = ctx.createGain(), lfo = ctx.createOscillator(), depth = ctx.createGain();
    s.buffer = noiseBuf; s.loop = true; lp.type = 'lowpass'; lp.frequency.value = f; lp.Q.value = 0.3;
    g.gain.value = 0.05; depth.gain.value = 0.04; lfo.frequency.value = rate;
    lfo.connect(depth).connect(g.gain); s.connect(lp).connect(g).connect(amb);
    s.start(0, ph); lfo.start(now() + ph);
  }
}

const play = fn => (...a) => { if (ensure() && LEVELS[level] > 0) fn(...a); };
export const sfx = {
  dice: play(() => {
    for (let i = 0; i < 9; i++) noise(i * 0.09 + Math.random() * 0.05, { f: 2200 + Math.random() * 1800, q: 4, dec: 0.03, gain: 0.12 });
    [1.0, 1.13].forEach(w => { tone(w, 150, { to: 60, dec: 0.12, gain: 0.2 }); noise(w, { type: 'lowpass', f: 500, dec: 0.08, gain: 0.15 }); });
  }),
  road: play(() => [0.42, 0.5].forEach(w => { noise(w, { f: 1300, q: 3, dec: 0.05, gain: 0.16 }); tone(w, 320, { type: 'triangle', dec: 0.06, gain: 0.06 }); })),
  village: play(() => { tone(0.42, 190, { to: 90, dec: 0.14, gain: 0.22 }); noise(0.42, { f: 900, q: 2, dec: 0.06, gain: 0.14 }); bell(0.5, 1320, 0.035, 0.8); }),
  castle: play(() => { tone(0.42, 110, { to: 45, dec: 0.3, gain: 0.3 }); noise(0.42, { type: 'lowpass', f: 320, dec: 0.25, gain: 0.25 }); bell(0.55, 392, 0.05, 1.5); }),
  ship: play(() => {
    const t = now() + 0.3, o = ctx.createOscillator(), bp = ctx.createBiquadFilter(), g = ctx.createGain();
    o.type = 'sawtooth'; o.frequency.setValueAtTime(70, t); o.frequency.linearRampToValueAtTime(95, t + 0.3); o.frequency.linearRampToValueAtTime(65, t + 0.6);
    bp.type = 'bandpass'; bp.frequency.value = 700; bp.Q.value = 9; env(g, t, 0.08, 0.08, 0.55);
    o.connect(bp).connect(g).connect(master); o.start(t); o.stop(t + 0.7);
    bell(0.75, 1760, 0.03, 0.9); bell(1.0, 1760, 0.025, 0.9);
  }),
  dragon: play((dur = 2.2) => {
    for (let w = 0; w < dur - 0.2; w += 0.57) noise(w, { f: 300, q: 1.2, a: 0.12, dec: 0.3, gain: 0.14, sweep: [[900, 0.15], [280, 0.42]] });
    const t = now(), o = ctx.createOscillator(), lp = ctx.createBiquadFilter(), g = ctx.createGain();
    o.type = 'sawtooth'; o.frequency.value = 48; lp.type = 'lowpass'; lp.frequency.value = 160;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.05, t + dur * 0.4); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(lp).connect(g).connect(master); o.start(t); o.stop(t + dur + 0.05);
    tone(dur - 0.05, 90, { to: 40, dec: 0.25, gain: 0.18 }); noise(dur - 0.05, { type: 'lowpass', f: 250, dec: 0.3, gain: 0.15 });
  }),
  turn: play(() => { tone(0, 660, { dec: 0.35, gain: 0.05 }); tone(0.14, 880, { dec: 0.5, gain: 0.05 }); }),
  gain: play(() => { tone(0, 988, { type: 'triangle', dec: 0.18, gain: 0.05 }); tone(0.07, 1319, { type: 'triangle', dec: 0.22, gain: 0.04 }); }),
  trade: play(() => [0, 0.08, 0.17].forEach((w, i) => tone(w, 2400 + i * 400, { dec: 0.12, gain: 0.04 }))),
  click: play(() => noise(0, { type: 'highpass', f: 2500, dec: 0.02, gain: 0.05 })),
  bad: play(() => tone(0, 220, { type: 'triangle', to: 180, dec: 0.18, gain: 0.06 })),
  win: play(() => [523, 659, 784, 1047].forEach((f, i) => bell(i * 0.18, f, 0.05, 1.4))),
};

export function soundIcon() { return ICONS[level]; }
export function cycleSound() {
  level = (level + 1) % LEVELS.length; localStorage.setItem('emberholdSound', level);
  if (ensure()) master.gain.setTargetAtTime(LEVELS[level] * 0.5, now(), 0.05);
  return ICONS[level];
}
