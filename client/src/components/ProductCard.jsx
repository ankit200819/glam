import { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { motion, useMotionValue, useSpring, useTransform } from 'framer-motion';
import { img, inr, pct } from '../lib/api';
import { useCart } from '../context/Store';
import { sound } from '../lib/sound';
import { Icon, Stars } from './Common';

export default function ProductCard({ p, index = 0 }) {
  const { add, wish, toggleWish } = useCart();
  const liked = wish.includes(p._id);
  const off = pct(p.mrp, p.price);
  const ref = useRef(null);
  // subtle 3D tilt that follows the pointer
  const mx = useMotionValue(0), my = useMotionValue(0);
  const rx = useSpring(useTransform(my, [-0.5, 0.5], [5, -5]), { stiffness: 200, damping: 20 });
  const ry = useSpring(useTransform(mx, [-0.5, 0.5], [-6, 6]), { stiffness: 200, damping: 20 });
  const onMove = (e) => { if (e.pointerType !== 'mouse') return; const r = ref.current.getBoundingClientRect(); mx.set((e.clientX - r.left) / r.width - 0.5); my.set((e.clientY - r.top) / r.height - 0.5); };
  const leave = () => { mx.set(0); my.set(0); };

  return (
    <motion.article ref={ref} className={`pcard ${p.stock < 1 ? 'oos' : ''}`} style={{ rotateX: rx, rotateY: ry, transformPerspective: 900 }} onPointerMove={onMove} onPointerLeave={leave} onMouseEnter={sound.tink}
      initial={{ opacity: 0, y: 36 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: '-40px' }} transition={{ duration: 0.7, delay: (index % 4) * 0.08, ease: [0.22, 1, 0.36, 1] }}>
      <Link to={`/product/${p.slug}`} className={`pimg ${p.images?.[1] ? 'has-alt' : ''}`} onClick={() => sound.pop()}>
        {(off > 0 || p.badge) && <span className={`badge ${p.badge === 'Hot' ? 'hot' : ''} ${p.badge ? '' : 'num'}`}>{p.badge || `-${off}%`}</span>}
        <img src={img(p.images?.[0])} alt={p.name} loading="lazy" />
        {p.images?.[1] && <img src={img(p.images[1])} alt="" className="pimg-alt" loading="lazy" />}
      </Link>
      <button className={`heart ${liked ? 'on' : ''}`} onClick={() => toggleWish(p)} aria-label={liked ? 'Remove from wishlist' : 'Add to wishlist'}><Icon n="heart" /></button>
      <div className="pinfo">
        <Link to={`/product/${p.slug}`} className="pname">{p.name}</Link>
        <div className="pprice"><b>{inr(p.price)}</b>{p.mrp > p.price && <s>{inr(p.mrp)}</s>}</div>
        <Stars rating={p.rating} count={p.numReviews} />
        <button className="btn btn-block btn-sm" onClick={() => add(p)} disabled={p.stock < 1}>{p.stock < 1 ? 'Sold out' : <><Icon n="bag" className="btn-ic" /> Add to Cart</>}</button>
      </div>
    </motion.article>
  );
}

export function Rail({ children, autoMs = 0 }) {
  const ref = useRef(null);
  const paused = useRef(false);
  const by = (d) => { sound.pop(); ref.current.scrollBy({ left: d * ref.current.clientWidth * 0.8, behavior: 'smooth' }); };

  useEffect(() => {
    if (!autoMs || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const t = setInterval(() => {
      const el = ref.current;
      if (!el || paused.current) return;
      const atEnd = el.scrollLeft + el.clientWidth >= el.scrollWidth - 8;
      if (atEnd) el.scrollTo({ left: 0, behavior: 'smooth' });
      else el.scrollBy({ left: (el.firstElementChild?.offsetWidth || 300) + 18, behavior: 'smooth' });
    }, autoMs);
    return () => clearInterval(t);
  }, [autoMs]);

  return (
    <div className="carousel" onMouseEnter={() => { paused.current = true; }} onMouseLeave={() => { paused.current = false; }} onTouchStart={() => { paused.current = true; }} onTouchEnd={() => { setTimeout(() => { paused.current = false; }, 3500); }}>
      <button className="arrow l" onClick={() => by(-1)} aria-label="Previous">‹</button>
      <div className="rail" ref={ref}>{children}</div>
      <button className="arrow r" onClick={() => by(1)} aria-label="Next">›</button>
    </div>
  );
}

export const Skeletons = ({ n = 4 }) => (
  <div className="grid-p">{Array.from({ length: n }, (_, i) => <div key={i} className="pcard" style={{ minHeight: 330, opacity: 0.55, animation: 'float 2s ease-in-out infinite' }} />)}</div>
);
