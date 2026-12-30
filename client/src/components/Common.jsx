import { Component, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion, useScroll, useSpring } from 'framer-motion';

/* ---------- icons ---------- */
const P = {
  search: <><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></>,
  user: <><circle cx="12" cy="8" r="4" /><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7" /></>,
  heart: <path d="M12 20.5s-8-5-8-11a4.6 4.6 0 0 1 8-3 4.6 4.6 0 0 1 8 3c0 6-8 11-8 11z" />,
  bag: <><path d="M5 7h14l1.5 13H3.5L5 7z" /><path d="M8.5 11V6a3.5 3.5 0 0 1 7 0v5" /></>,
  menu: <path d="M4 7h16M4 12h16M4 17h16" />,
  close: <path d="M6 6l12 12M18 6 6 18" />,
  sound: <><path d="M4 9v6h4l5 4V5L8 9H4z" /><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12" /></>,
  mute: <><path d="M4 9v6h4l5 4V5L8 9H4z" /><path d="m17 9 5 6m0-6-5 6" /></>,
  truck: <><path d="M2 6h12v10H2zM14 10h4l3 3v3h-7" /><circle cx="6.5" cy="17.5" r="1.8" /><circle cx="17.5" cy="17.5" r="1.8" /></>,
  shield: <><path d="M12 3 4 6v6c0 4.5 3.4 7.8 8 9 4.6-1.2 8-4.5 8-9V6l-8-3z" /><path d="m8.5 12 2.5 2.5 4.5-5" /></>,
  headset: <><path d="M4 14v-2a8 8 0 0 1 16 0v2" /><rect x="3" y="14" width="4" height="6" rx="1.5" /><rect x="17" y="14" width="4" height="6" rx="1.5" /></>,
  refresh: <><path d="M20 11a8 8 0 0 0-14-4L4 9M4 4v5h5M4 13a8 8 0 0 0 14 4l2-2M20 20v-5h-5" /></>,
  mail: <><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m3 7 9 6 9-6" /></>,
  arrow: <path d="M5 12h14M13 6l6 6-6 6" />,
  home: <><path d="M3 11 12 3l9 8" /><path d="M5 10v10h5v-6h4v6h5V10" /></>,
  shop: <><path d="M5 7h14l1.5 13H3.5L5 7z" /><path d="M8.5 11V6a3.5 3.5 0 0 1 7 0v5" /></>,
  more: <><circle cx="5" cy="12" r="1.3" /><circle cx="12" cy="12" r="1.3" /><circle cx="19" cy="12" r="1.3" /></>,
  chev: <path d="m6 9 6 6 6-6" />,
  ig: <><rect x="4" y="4" width="16" height="16" rx="5" /><circle cx="12" cy="12" r="3.7" /><circle cx="17" cy="7" r=".6" /></>,
  yt: <><rect x="3" y="6" width="18" height="12" rx="4" /><path d="m10.5 9.5 4 2.5-4 2.5z" /></>,
  pin: <><circle cx="12" cy="12" r="9" /><path d="M11 8c3-1 5 1 4.5 3.3-.4 2-2.4 3-3.6 1.6M11.3 11l-1.6 6.5" /></>,
  wa: <><path d="M4 20l1.2-4A8 8 0 1 1 8 18.8z" /><path d="M9 9c0 3 3 6 6 6l1-1.5-2-1-1 .8c-1-.4-2-1.4-2.4-2.4l.8-1-1-2z" /></>,
  diamond: <><path d="M6 3h12l4 6-10 12L2 9l4-6z" /><path d="M2 9h20M12 21 8 9l4-6 4 6-4 12z" /></>,
  box: <><path d="M12 3 4 7.5v9L12 21l8-4.5v-9L12 3z" /><path d="m4 7.5 8 4.5 8-4.5M12 12v9" /></>,
  location: <><path d="M12 21s7-6.2 7-11a7 7 0 1 0-14 0c0 4.8 7 11 7 11z" /><circle cx="12" cy="10" r="2.5" /></>,
  logout: <><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" /><path d="m16 17 5-5-5-5M21 12H9" /></>,
  camera: <><path d="M4 8h3l1.8-2.5h6.4L17 8h3a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2z" /><circle cx="12" cy="14" r="3.5" /></>,
  lock: <><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></>,
  checkCircle: <><circle cx="12" cy="12" r="9" /><path d="m8.5 12 2.4 2.4L15.8 9.5" /></>,
  eye: <><path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12z" /><circle cx="12" cy="12" r="2.8" /></>,
  eyeOff: <><path d="M3 3l18 18M10.6 10.6a2.8 2.8 0 0 0 3.8 3.8" /><path d="M9.9 5.2A10.7 10.7 0 0 1 12 5c6.4 0 10 7 10 7a16.8 16.8 0 0 1-3.2 4.1M6.6 6.6C3.9 8.4 2 12 2 12s3.6 6.5 10 6.5c1.5 0 2.9-.3 4.2-.8" /></>,
};
export const Icon = ({ n, ...rest }) => (
  <svg viewBox="0 0 24 24" aria-hidden="true" {...rest}>{P[n]}</svg>
);

export const Spark = ({ className = '', style }) => (
  <span className={`twinkle ${className}`} style={style} aria-hidden="true">✦</span>
);

/* ---------- dynamic document title ---------- */
export function useTitle(title) {
  useEffect(() => {
    document.title = title ? `${title} | Glamarc` : 'Glamarc | Shine in Your Own Way';
  }, [title]);
}

/* ---------- scroll progress ---------- */
export function ScrollBar() {
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, { stiffness: 120, damping: 24 });
  return <motion.div className="scrollbar" style={{ scaleX, width: '100%' }} />;
}

/* ---------- reveal on scroll ---------- */
export const Reveal = ({ children, delay = 0, y = 34, className = '', as = 'div', ...rest }) => {
  const Tag = motion[as];
  return (
    <Tag className={className} initial={{ opacity: 0, y }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: '-60px' }} transition={{ duration: 0.8, delay, ease: [0.22, 1, 0.36, 1] }} {...rest}>
      {children}
    </Tag>
  );
};

export const SectionTitle = ({ children, sub }) => (
  <Reveal className="sec-head">
    <h2 className="sec-title"><b>✦</b> {children} <b>✦</b></h2>
    {sub && <p className="sec-sub">{sub}</p>}
  </Reveal>
);

/* ---------- falling petals ---------- */
export function Petals({ n = 12 }) {
  const [list] = useState(() => Array.from({ length: n }, (_, i) => ({ id: i, left: Math.random() * 100, dur: 9 + Math.random() * 9, delay: -Math.random() * 14, s: 0.6 + Math.random() * 0.9 })));
  return list.map((p) => <span key={p.id} className="petal" style={{ left: `${p.left}%`, animationDuration: `${p.dur}s`, animationDelay: `${p.delay}s`, transform: `scale(${p.s})` }} />);
}

/* ---------- sparkle cursor trail (desktop only) ---------- */
export function SparkleCursor() {
  const ref = useRef(null);
  useEffect(() => {
    if (!window.matchMedia('(pointer: fine)').matches || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const cv = ref.current;
    const c = cv.getContext('2d');
    let w, h, raf, last = 0;
    const parts = [];
    const size = () => { w = cv.width = innerWidth; h = cv.height = innerHeight; };
    size();
    const move = (e) => {
      const now = performance.now();
      if (now - last < 28) return;
      last = now;
      parts.push({ x: e.clientX + (Math.random() - 0.5) * 8, y: e.clientY + (Math.random() - 0.5) * 8, vx: (Math.random() - 0.5) * 0.9, vy: Math.random() * 0.8 + 0.2, life: 1, r: 3 + Math.random() * 5, hue: Math.random() > 0.5 ? '#E9A5C3' : '#F8C8DC' });
    };
    const star = (x, y, r, a, col) => {
      c.save(); c.translate(x, y); c.rotate(a); c.fillStyle = col; c.beginPath();
      for (let i = 0; i < 4; i++) { c.lineTo(0, -r); c.rotate(Math.PI / 4); c.lineTo(0, -r * 0.28); c.rotate(Math.PI / 4); }
      c.fill(); c.restore();
    };
    const tick = () => {
      c.clearRect(0, 0, w, h);
      for (let i = parts.length - 1; i >= 0; i--) {
        const p = parts[i];
        p.x += p.vx; p.y += p.vy; p.life -= 0.026;
        if (p.life <= 0) { parts.splice(i, 1); continue; }
        c.globalAlpha = p.life;
        star(p.x, p.y, p.r * p.life + 1, p.life * 3, p.hue);
      }
      raf = requestAnimationFrame(tick);
    };
    tick();
    addEventListener('pointermove', move, { passive: true });
    addEventListener('resize', size);
    return () => { cancelAnimationFrame(raf); removeEventListener('pointermove', move); removeEventListener('resize', size); };
  }, []);
  return <canvas ref={ref} className="cursor-canvas" aria-hidden="true" />;
}

export function Stars({ rating, count }) {
  const short = (n) => (n >= 1000 ? `${(n / 1000).toFixed(n >= 10000 ? 0 : 1).replace('.0', '')}k` : n);
  return <div className="rate"><i>★</i> {Number(rating || 0).toFixed(1)} ({short(count || 0)})</div>;
}

export function Modal({ children, onClose }) {
  useEffect(() => {
    const k = (e) => e.key === 'Escape' && onClose();
    addEventListener('keydown', k);
    document.body.style.overflow = 'hidden';
    return () => { removeEventListener('keydown', k); document.body.style.overflow = ''; };
  }, [onClose]);
  return (
    <motion.div className="modal" role="dialog" aria-modal="true" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <motion.div className="modal-box" initial={{ y: 40, scale: 0.96 }} animate={{ y: 0, scale: 1 }} exit={{ y: 30, opacity: 0 }} transition={{ type: 'spring', damping: 24, stiffness: 260 }}>
        {children}
      </motion.div>
    </motion.div>
  );
}

/* ---------- Cookie Notice ---------- */
export function CookieNotice() {
  const [visible, setVisible] = useState(() => {
    try { return !localStorage.getItem('glam_cookie_ok'); } catch { return false; }
  });
  if (!visible) return null;
  const accept = () => {
    try { localStorage.setItem('glam_cookie_ok', '1'); } catch { /* ignore */ }
    setVisible(false);
  };
  return (
    <div className="cookie-bar" role="region" aria-label="Cookie notice">
      <span>We use essential cookies to keep your bag and account secure. <Link to="/page/privacy-policy">Privacy Policy</Link></span>
      <button className="btn btn-sm" onClick={accept}>Got it</button>
    </div>
  );
}

/* ---------- Branded 500 Error Boundary ---------- */
export class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  componentDidCatch(err) {
    console.error('[Glamarc ErrorBoundary]', err);
  }
  render() {
    if (!this.state.hasError) return this.props.children;
    return (
      <div className="page container" style={{ textAlign: 'center', padding: '4rem 1rem' }} role="alert">
        <div className="script" style={{ fontSize: '4.2rem', color: 'var(--navy)' }}>Something tangled ✦</div>
        <p style={{ color: 'var(--ink-soft)', maxWidth: 460, margin: '.5rem auto 1.4rem' }}>
          An unexpected error interrupted this page. Your shopping bag is safe — reload to continue sparkling.
        </p>
        <div style={{ display: 'flex', gap: '.7rem', justifyContent: 'center', flexWrap: 'wrap' }}>
          <button className="btn" onClick={() => location.reload()}>Reload Page</button>
          <a className="btn btn-ghost" href="/">Back to Home</a>
        </div>
      </div>
    );
  }
}
