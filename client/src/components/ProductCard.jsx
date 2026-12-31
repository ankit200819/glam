import { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { img, pct } from '../lib/api';
import { useCart } from '../context/Store';
import { Icon } from './Common';

const rs = (n) => 'Rs.' + Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 });

function getFabricTone(p) {
  const hay = `${p.name || ''} ${p.material || ''} ${(p.tags || []).join(' ')} ${p.category || ''}`.toLowerCase();
  if (/diamond|silver|crystal|platinum|rhodium|white/.test(hay)) return 'fabric-blue';
  if (/rose|pink|blush|pearl|bow/.test(hay)) return 'fabric-pink';
  return 'fabric-linen';
}

export default function ProductCard({ p, index = 0 }) {
  const { add, wish, toggleWish } = useCart();
  const liked = wish.includes(p._id);
  const off = pct(p.mrp, p.price);
  const fabric = getFabricTone(p);
  const tornVariant = `torn-${index % 3}`;
  const rating = Number(p.rating || 4.8).toFixed(1);

  return (
    <motion.article
      className={`pcard lux-card ${p.stock < 1 ? 'oos' : ''}`}
      initial={{ opacity: 0, y: 28 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '-40px' }}
      transition={{ duration: 0.55, delay: (index % 3) * 0.07, ease: [0.22, 1, 0.36, 1] }}
    >
      <div className="lux-media">
        <div className="lux-torn-shadow">
          <Link
            to={`/product/${p.slug}`}
            className={`pimg lux-torn ${tornVariant} ${fabric} ${p.images?.[1] ? 'has-alt' : ''}`}
          >
            <img src={img(p.images?.[0])} alt={p.name} loading="lazy" decoding="async" />
            {p.images?.[1] && <img src={img(p.images[1])} alt="" className="pimg-alt" loading="lazy" decoding="async" />}
            {p.stock < 1 && <span className="lux-oos">Sold out</span>}
          </Link>
        </div>
        <button
          type="button"
          className={`lux-heart ${liked ? 'on' : ''}`}
          onClick={() => toggleWish(p)}
          aria-label={liked ? 'Remove from wishlist' : 'Add to wishlist'}
          aria-pressed={liked}
        >
          <Icon n="heart" />
        </button>
      </div>

      <div className="lux-body">
        <span className="lux-brand">GLAMARC</span>
        <div className="lux-title-row">
          <Link to={`/product/${p.slug}`} className="lux-title">{p.name}</Link>
          <span className="lux-rate" aria-label={`Rated ${rating} out of 5`}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="m12 2.5 2.95 6 6.62.96-4.79 4.67 1.13 6.59L12 17.6l-5.91 3.12 1.13-6.59-4.79-4.67 6.62-.96L12 2.5z" />
            </svg>
            {rating}
          </span>
        </div>

        <div className="lux-price-row">
          <div className="lux-prices">
            <b className="lux-price">{rs(p.price)}</b>
            {p.mrp > p.price && <s className="lux-mrp">{rs(p.mrp)}</s>}
            {off > 0 && <span className="lux-off">{off}% OFF</span>}
          </div>
          <button
            type="button"
            className="lux-bag"
            onClick={() => add(p)}
            disabled={p.stock < 1}
            aria-label={p.stock < 1 ? 'Out of stock' : `Add ${p.name} to bag`}
            title={p.stock < 1 ? 'Sold out' : 'Add to bag'}
          >
            <Icon n="bag" />
          </button>
        </div>
      </div>
    </motion.article>
  );
}

export function Rail({ children, autoMs = 0 }) {
  const ref = useRef(null);
  const paused = useRef(false);
  const by = (d) => { ref.current.scrollBy({ left: d * ref.current.clientWidth * 0.85, behavior: 'smooth' }); };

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

export const Skeletons = ({ n = 3 }) => (
  <div className="grid-p">{Array.from({ length: n }, (_, i) => <div key={i} className="pcard lux-card lux-skel" />)}</div>
);
