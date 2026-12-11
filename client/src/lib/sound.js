// Glamarc sound engine - everything is synthesised with the Web Audio API (no audio files, no licensing).
// Soft glassy bells + pentatonic sparkles. Browsers only allow audio after a user gesture, so we unlock on first tap/click.

let ctx, master, reverb, enabled = true, lastHover = 0;
try { enabled = localStorage.getItem('glam_sound') !== 'off'; } catch { /* ignore */ }

function ensure() {
  if (!enabled) return null;
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.32;
    // gentle reverb from generated noise impulse
    const len = ctx.sampleRate * 1.6;
    const buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = buf.getChannelData(c);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2);
    }
    reverb = ctx.createConvolver();
    reverb.buffer = buf;
    const wet = ctx.createGain();
    wet.gain.value = 0.35;
    master.connect(ctx.destination);
    master.connect(reverb);
    reverb.connect(wet);
    wet.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

// glassy bell: fundamental + inharmonic partial
function bell(freq, when = 0, dur = 0.9, vol = 0.5) {
  const c = ensure();
  if (!c) return;
  const t = c.currentTime + when;
  [[1, 1], [2.76, 0.28], [5.4, 0.1]].forEach(([mult, g]) => {
    const o = c.createOscillator();
    const e = c.createGain();
    o.type = 'sine';
    o.frequency.value = freq * mult;
    e.gain.setValueAtTime(0.0001, t);
    e.gain.exponentialRampToValueAtTime(vol * g, t + 0.01);
    e.gain.exponentialRampToValueAtTime(0.0001, t + dur / (mult > 1 ? 1.8 : 1));
    o.connect(e).connect(master);
    o.start(t);
    o.stop(t + dur + 0.05);
  });
}

const N = { C5: 523.25, E5: 659.25, G5: 783.99, A5: 880, C6: 1046.5, D6: 1174.66, E6: 1318.5, G6: 1568, A6: 1760, C7: 2093 };

export const sound = {
  get enabled() { return enabled; },
  set(on) {
    enabled = on;
    try { localStorage.setItem('glam_sound', on ? 'on' : 'off'); } catch { /* ignore */ }
    if (on) { ensure(); this.pop(); }
  },
  unlock() { ensure(); },
  intro() { [N.C5, N.E5, N.G5, N.C6, N.E6, N.G6].forEach((f, i) => bell(f, i * 0.11, 1.6, 0.42)); bell(N.C7, 0.75, 1.8, 0.2); },
  chime() { [N.G5, N.C6, N.E6, N.G6].forEach((f, i) => bell(f, i * 0.09, 1.2, 0.4)); },
  sparkle() { [N.E6, N.G6, N.A6, N.C7].forEach((f, i) => bell(f, i * 0.055, 0.5, 0.3)); },
  tink() {
    const now = performance.now();
    if (now - lastHover < 160) return;
    lastHover = now;
    bell(N.A6, 0, 0.35, 0.12);
  },
  pop() {
    const c = ensure();
    if (!c) return;
    const t = c.currentTime;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(720, t);
    o.frequency.exponentialRampToValueAtTime(260, t + 0.09);
    g.gain.setValueAtTime(0.28, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
    o.connect(g).connect(master);
    o.start(t);
    o.stop(t + 0.14);
  },
  whoosh() {
    const c = ensure();
    if (!c) return;
    const t = c.currentTime;
    const len = c.sampleRate * 0.5;
    const b = c.createBuffer(1, len, c.sampleRate);
    const d = b.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const s = c.createBufferSource();
    s.buffer = b;
    const f = c.createBiquadFilter();
    f.type = 'bandpass';
    f.Q.value = 0.8;
    f.frequency.setValueAtTime(500, t);
    f.frequency.exponentialRampToValueAtTime(3200, t + 0.28);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.1, t + 0.1);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.4);
    s.connect(f).connect(g).connect(master);
    s.start(t);
  },
  error() { bell(330, 0, 0.5, 0.25); bell(262, 0.1, 0.6, 0.25); },
};

// unlock on first user gesture
if (typeof window !== 'undefined') {
  const unlock = () => { if (enabled) ensure(); window.removeEventListener('pointerdown', unlock); window.removeEventListener('keydown', unlock); };
  window.addEventListener('pointerdown', unlock, { once: false });
  window.addEventListener('keydown', unlock, { once: false });
}
