import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api, img, inr, pct } from '../lib/api';
import { useCart } from '../context/Store';
import { sound } from '../lib/sound';
import { Icon, Reveal, SectionTitle, Stars, useTitle } from '../components/Common';
import ProductCard from '../components/ProductCard';

export default function ProductPage() {
  const { slug } = useParams();
  const nav = useNavigate();
  const { add, wish, toggleWish } = useCart();
  const [d, setD] = useState(null);
  const [err, setErr] = useState(false);
  const [i, setI] = useState(0);
  const [qty, setQty] = useState(1);
  const [zoom, setZoom] = useState({ x: 50, y: 50, on: false });
  useTitle(d?.product?.name || 'Jewellery');

  useEffect(() => { setD(null); setErr(false); setI(0); setQty(1); api.get(`/products/${slug}`).then((r) => setD(r.data)).catch(() => setErr(true)); }, [slug]);

  if (err) return <div className="page container empty"><h2>Product not found</h2><Link className="btn" to="/shop">Back to shop</Link></div>;
  if (!d) return <div className="page container"><div className="pdp"><div className="pdp-main" style={{ opacity: 0.5 }} /><div /></div></div>;
  const p = d.product;
  const off = pct(p.mrp, p.price);
  const liked = wish.includes(p._id);
  const imgs = p.images?.length ? p.images : [''];

  return (
    <div className="page container">
      <p style={{ fontSize: '.85rem', color: 'var(--ink-soft)' }}><Link to="/">Home</Link> / <Link to={`/shop?category=${p.category}`}>{p.category}</Link> / {p.name}</p>
      <div className="pdp">
        <Reveal y={0}>
          <div className="pdp-main" onPointerMove={(e) => { if (e.pointerType !== 'mouse') return; const r = e.currentTarget.getBoundingClientRect(); setZoom({ x: ((e.clientX - r.left) / r.width) * 100, y: ((e.clientY - r.top) / r.height) * 100, on: true }); }} onPointerLeave={() => setZoom((z) => ({ ...z, on: false }))}>
            {(p.badge || off > 0) && <span className={`badge ${p.badge ? '' : 'num'}`}>{p.badge || `-${off}%`}</span>}
            <img src={img(imgs[i])} alt={p.name} style={{ transformOrigin: `${zoom.x}% ${zoom.y}%`, transform: zoom.on ? 'scale(1.7)' : 'none' }} />
          </div>
          {imgs.length > 1 && <div className="thumbs">{imgs.map((u, k) => <img key={k} src={img(u)} className={k === i ? 'on' : ''} alt={`${p.name} view ${k + 1}`} onClick={() => { setI(k); sound.pop(); }} />)}</div>}
        </Reveal>
        <Reveal delay={0.15} y={20}>
          <h1>{p.name}</h1>
          <Stars rating={p.rating} count={p.numReviews} />
          <div style={{ margin: '.6rem 0' }}>
            <span className="big-price">{inr(p.price)}</span>
            {p.mrp > p.price && <><s style={{ marginLeft: '.7rem', color: 'var(--ink-soft)' }}>{inr(p.mrp)}</s><span className="sticker" style={{ marginLeft: '.7rem' }}>{off}% OFF</span></>}
          </div>
          <p style={{ color: 'var(--ink-soft)', whiteSpace: 'pre-line' }}>{p.description || 'Handcrafted to catch the light. Lightweight, skin-friendly and made for everyday glam.'}</p>
          <ul style={{ color: 'var(--ink-soft)', fontSize: '.92rem', paddingLeft: '1.1rem' }}>
            {p.material && <li>Material: {p.material}</li>}<li>Category: {p.category}</li><li>7-day easy returns</li>
          </ul>
          <p style={{ fontWeight: 500, color: p.stock > 0 ? (p.stock < 6 ? '#b36a00' : '#1b8a4b') : '#c0143c' }}>{p.stock < 1 ? 'Out of stock' : p.stock < 6 ? `Hurry! Only ${p.stock} left` : 'In stock'}</p>
          <div className="pdp-actions">
            <div className="qty"><button aria-label="Decrease" onClick={() => { sound.pop(); setQty(Math.max(1, qty - 1)); }}>−</button><span>{qty}</span><button aria-label="Increase" onClick={() => { sound.pop(); setQty(Math.min(10, p.stock, qty + 1)); }}>+</button></div>
            <button className="btn" disabled={p.stock < 1} onClick={() => add(p, qty)}>🛍 Add to Cart</button>
            <button className="btn btn-ghost" disabled={p.stock < 1} onClick={() => { add(p, qty, { openDrawer: false }); nav('/checkout'); }}>Buy Now</button>
            <button className={`heart ${liked ? 'on' : ''}`} style={{ position: 'static', width: 46, height: 46, border: '1px solid var(--line)' }} onClick={() => toggleWish(p)} aria-label="Wishlist"><Icon n="heart" /></button>
          </div>
        </Reveal>
      </div>
      {d.related.length > 0 && (
        <section className="section"><SectionTitle>You May Also Love</SectionTitle><div className="grid-p">{d.related.map((r, k) => <ProductCard key={r._id} p={r} index={k} />)}</div></section>
      )}
    </div>
  );
}
