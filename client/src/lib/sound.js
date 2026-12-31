// Glamarc sound engine — simple, soft 10%-volume chime on Glamarc logo click only.

let ctx;
const noop = () => {};

function softNote(c, freq, delay, dur, peak) {
  const t = c.currentTime + delay;
  const osc = c.createOscillator();
  const gain = c.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(freq, t);
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.linearRampToValueAtTime(peak, t + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(gain).connect(c.destination);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

export const sound = {
  logo() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    if (!ctx) ctx = new AC();
    if (ctx.state === 'suspended') ctx.resume();
    // Soft two-note sine chime (C5 -> G5) at ~10% of previous volume
    softNote(ctx, 523.25, 0, 0.28, 0.032);
    softNote(ctx, 783.99, 0.07, 0.36, 0.026);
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
