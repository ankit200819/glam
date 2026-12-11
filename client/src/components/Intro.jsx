import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { sound } from '../lib/sound';
import { Petals } from './Common';

// Signature intro: the Glamarc logo is "signed" onto the screen, sparkles burst, a bell arpeggio plays on tap,
// then the same logo element glides (shared layoutId) into the header. Shown once per session.
export default function Intro({ onDone }) {
  const [ready, setReady] = useState(false);
  const bursts = Array.from({ length: 16 }, (_, i) => ({ i, a: (i / 16) * Math.PI * 2, d: 150 + (i % 4) * 55 }));

  useEffect(() => {
    const t1 = setTimeout(() => setReady(true), 2300);
    const t2 = setTimeout(() => onDone(false), 9000); // auto-continue silently
    return () => { clearTimeout(t1); clearTimeout(t2); };
  }, [onDone]);

  const enter = (withSound) => {
    if (withSound) { sound.unlock(); sound.intro(); }
    onDone(true);
  };

  return (
    <motion.div className="intro" exit={{ opacity: 0, transition: { duration: 0.7, delay: 0.15 } }} role="dialog" aria-label="Welcome to Glamarc">
      <Petals n={16} />
      <button className="skip" onClick={() => enter(false)}>Skip</button>
      {bursts.map((b) => (
        <motion.span key={b.i} className="burst" initial={{ opacity: 0, x: 0, y: 0, scale: 0 }} animate={{ opacity: [0, 1, 0], x: Math.cos(b.a) * b.d, y: Math.sin(b.a) * b.d * 0.7, scale: [0, 1.3, 0.2], rotate: 180 }} transition={{ duration: 1.8, delay: 1.1 + (b.i % 5) * 0.05, ease: 'easeOut' }}>✦</motion.span>
      ))}
      <div className="intro-stage">
        <motion.img layoutId="glam-logo" className="intro-logo" src="/images/logo.png" alt="Glamarc" transition={{ type: 'spring', damping: 26, stiffness: 120 }} />
        <motion.div className="intro-tag" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 2.1, duration: 0.9 }}>
          Shine in your own way
        </motion.div>
        <motion.div initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: ready ? 1 : 0, scale: ready ? 1 : 0.8 }} transition={{ type: 'spring', damping: 14 }}>
          <button className="btn" onClick={() => enter(true)} tabIndex={ready ? 0 : -1}>Enter the Sparkle ✦</button>
        </motion.div>
      </div>
    </motion.div>
  );
}
