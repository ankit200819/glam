// Glamarc sound engine — silent across all UI actions except clicking the Glamarc logo.

let ctx, master, reverb;

function ensure() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.32;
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

const N = { G5: 783.99, C6: 1046.5, E6: 1318.5, G6: 1568 };
const noop = () => {};

export const sound = {
  logo() {
    [N.G5, N.C6, N.E6, N.G6].forEach((f, i) => bell(f, i * 0.09, 1.2, 0.4));
  },
  enabled: false,
  set: noop,
  unlock: noop,
  intro: noop,
  chime: noop,
  sparkle: noop,
  tink: noop,
  pop: noop,
  whoosh: noop,
  error: noop,
};
