import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { api, img, inr, pct, short } from '../lib/api';
import { useCart, useConfig, useToast } from '../context/Store';
import { sound } from '../lib/sound';
import { Icon, Modal, useTitle } from '../components/Common';

const BASE_REVIEWS = [
  {
    id: 'r1',
    name: 'Ananya Sharma',
    initials: 'AS',
    city: 'Mumbai',
    rating: 5,
    date: '2 days ago',
    tag: 'Verified Buyer',
    text: 'Absolutely gorgeous finish! It looks even prettier in person than the photos and feels super lightweight all day.',
  },
  {
    id: 'r2',
    name: 'Riya Mehta',
    initials: 'RM',
    city: 'Delhi',
    rating: 5,
    date: '1 week ago',
    tag: 'Verified Buyer',
    text: 'Ordered this for my sister’s birthday and the blush packaging felt so premium. Already eyeing my next Glamarc piece!',
  },
  {
    id: 'r3',
    name: 'Kavya Nair',
    initials: 'KN',
    city: 'Bengaluru',
    rating: 4,
    date: '2 weeks ago',
    tag: 'Verified Buyer',
    text: 'Quick delivery and great shine. No irritation on sensitive skin and pairs effortlessly with ethnic as well as western outfits.',
  },
  {
    id: 'r4',
    name: 'Sneha Verma',
    initials: 'SV',
    city: 'Jaipur',
    rating: 5,
    date: '3 weeks ago',
    tag: 'Verified Buyer',
    text: 'Worth every rupee. The detailing catches the light beautifully without feeling heavy at all.',
  },
  {
    id: 'r5',
    name: 'Meera Kapoor',
    initials: 'MK',
    city: 'Pune',
    rating: 5,
    date: '1 month ago',
    tag: 'Verified Buyer',
    text: 'Gifted it with a matching box — she literally squealed when she opened it. Definitely ordering again.',
  },
];

function getEstDelivery() {
  const fmt = (d) => d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
  const a = new Date();
  const b = new Date();
  a.setDate(a.getDate() + 3);
  b.setDate(b.getDate() + 5);
  return `${fmt(a)} – ${fmt(b)}`;
}

function StarRow({ rating = 4.8, size = 14 }) {
  const rounded = Math.round(Number(rating) || 0);
  return (
    <span className="pdp-stars" aria-label={`${Number(rating || 0).toFixed(1)} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <svg key={n} viewBox="0 0 24 24" width={size} height={size} className={n <= rounded ? 'on' : ''} aria-hidden="true">
          <path d="m12 2.5 2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4 6.1 20.5l1.2-6.5L2.5 9.4l6.6-.9z" />
        </svg>
      ))}
    </span>
  );
}

/* ---------- Related Product Card (horizontal scroll rail) ---------- */
function RecCard({ p }) {
  const { wish, toggleWish } = useCart();
  const liked = wish.includes(p._id);
  const off = pct(p.mrp, p.price);
  return (
    <article className="pdp-rec-card">
      <Link to={`/product/${p.slug}`} className="pdp-rec-img" onClick={() => sound.pop()}>
        {(p.badge || off > 0) && (
          <span className={`badge ${p.badge === 'Hot' ? 'hot' : ''} ${p.badge ? '' : 'num'}`}>
            {p.badge || `-${off}%`}
          </span>
        )}
        <img src={img(p.images?.[0])} alt={p.name} loading="lazy" />
      </Link>
      <button
        type="button"
        className={`heart pdp-rec-heart ${liked ? 'on' : ''}`}
        onClick={() => toggleWish(p)}
        aria-label={liked ? 'Remove from wishlist' : 'Add to wishlist'}
      >
        <Icon n="heart" />
      </button>
      <Link to={`/product/${p.slug}`} className="pdp-rec-body" onClick={() => sound.pop()}>
        <h3>{p.name}</h3>
        <div className="pdp-rec-price">
          <b>{inr(p.price)}</b>
          {p.mrp > p.price && <s>{inr(p.mrp)}</s>}
        </div>
      </Link>
    </article>
  );
}

export default function ProductPage() {
  const { slug } = useParams();
  const nav = useNavigate();
  const { add, wish, toggleWish } = useCart();
  const { freeShippingMin } = useConfig();
  const toast = useToast();

  const [d, setD] = useState(null);
  const [err, setErr] = useState(false);
  const [i, setI] = useState(0);
  const [qty, setQty] = useState(1);
  const [zoom, setZoom] = useState({ x: 50, y: 50, on: false });
  const [lightbox, setLightbox] = useState(false);
  const [best, setBest] = useState([]);
  const [readMore, setReadMore] = useState(false);
  const [showAllReviews, setShowAllReviews] = useState(false);
  const touchX = useRef(null);
  const recRef = useRef(null);
  const bestRef = useRef(null);

  useTitle(d?.product?.name || 'Jewellery');

  useEffect(() => {
    setD(null);
    setErr(false);
    setI(0);
    setQty(1);
    setReadMore(false);
    setShowAllReviews(false);
    setLightbox(false);
    api.get(`/products/${slug}`).then((r) => setD(r.data)).catch(() => setErr(true));
  }, [slug]);

  useEffect(() => {
    api.get('/products', { params: { bestseller: 'true', sort: 'popular', limit: 10 } })
      .then((r) => setBest(r.data.items || []))
      .catch(() => {});
  }, []);

  const estDelivery = useMemo(() => getEstDelivery(), []);

  if (err) {
    return (
      <div className="page container empty">
        <h2>Product not found</h2>
        <Link className="btn" to="/shop">Back to shop</Link>
      </div>
    );
  }

  if (!d) {
    return (
      <div className="pdp-page container">
        <div className="pdp-split" style={{ marginTop: '1rem' }}>
          <div className="pdp-main" style={{ opacity: 0.45 }} />
          <div style={{ display: 'grid', gap: '.7rem', alignContent: 'start' }}>
            <div className="pdp-skel" style={{ width: '42%', height: 22 }} />
            <div className="pdp-skel" style={{ width: '90%', height: 28 }} />
            <div className="pdp-skel" style={{ width: '60%', height: 20 }} />
            <div className="pdp-skel" style={{ width: '52%', height: 30 }} />
          </div>
        </div>
      </div>
    );
  }

  const p = d.product;
  const off = pct(p.mrp, p.price);
  const liked = wish.includes(p._id);
  const imgs = p.images?.length ? p.images : [''];
  const multi = imgs.length > 1;
  const avgRating = Number(p.rating || 4.8);
  const totalReviews = Number(p.numReviews || BASE_REVIEWS.length);

  const stepImg = (delta) => {
    if (!multi) return;
    sound.pop();
    setI((cur) => (cur + delta + imgs.length) % imgs.length);
  };

  const categoryWord =
    p.category === 'Sunglasses'
      ? 'pair of sunglasses'
      : p.category === 'Earrings'
        ? 'pair of earrings'
        : p.category === 'Gifts'
          ? 'gift hamper'
          : p.category.toLowerCase().replace(/s$/, '');
  const fullDesc =
    p.description?.trim() ||
    `Handcrafted to catch the light from every angle, this ${categoryWord} brings together delicate elegance and everyday comfort. Finished with a radiant, skin-friendly polish that resists dulling, it transitions effortlessly from casual brunch looks to festive celebrations and makes a thoughtful keepsake gift.`;
  const badgeText = p.badge === 'New' ? 'New Arrival' : p.badge || (off > 0 ? `${off}% OFF` : '');
  const shareProduct = async () => {
    sound.pop();
    const url = window.location.href;
    if (navigator.share) {
      try { await navigator.share({ title: p.name, text: `${p.name} on Glamarc`, url }); return; } catch { /* cancelled */ }
    }
    try { await navigator.clipboard.writeText(url); toast.ok('Product link copied ✦'); } catch { toast.err('Could not copy link'); }
  };
  const shownReviews = showAllReviews ? BASE_REVIEWS : BASE_REVIEWS.slice(0, 2);
  const ratingBars = [
    [5, 82],
    [4, 13],
    [3, 3],
    [2, 1],
    [1, 1],
  ];

  return (
    <div className="pdp-page container">
      {/* Breadcrumb (desktop / tablet) */}
      <nav className="pdp-crumb" aria-label="Breadcrumb">
        <Link to="/">Home</Link>
        <span>/</span>
        <Link to={`/shop?category=${p.category}`}>{p.category}</Link>
        <span>/</span>
        <span>{p.name}</span>
      </nav>

      {/* Main Split-Screen Product Section: 45% LEFT Gallery / 55% RIGHT Info */}
      <section className="pdp-split" aria-label="Product details">
        {/* LEFT SIDE — Product Gallery */}
        <div className="pdp-gallery">
          <div
            className="pdp-main"
            onPointerMove={(e) => {
              if (e.pointerType !== 'mouse') return;
              const r = e.currentTarget.getBoundingClientRect();
              setZoom({
                x: ((e.clientX - r.left) / r.width) * 100,
                y: ((e.clientY - r.top) / r.height) * 100,
                on: true,
              });
            }}
            onPointerLeave={() => setZoom((z) => ({ ...z, on: false }))}
            onTouchStart={(e) => { touchX.current = e.touches[0].clientX; }}
            onTouchEnd={(e) => {
              const dx = touchX.current !== null ? e.changedTouches[0].clientX - touchX.current : 0;
              if (Math.abs(dx) > 36) stepImg(dx < 0 ? 1 : -1);
              touchX.current = null;
            }}
          >
            {badgeText && (
              <span className={`pdp-badge pdp-img-badge ${p.badge === 'Hot' ? 'hot' : ''}`}>
                {badgeText}
              </span>
            )}
            <button
              type="button"
              className={`heart pdp-gal-heart ${liked ? 'on' : ''}`}
              onClick={(e) => { e.stopPropagation(); toggleWish(p); }}
              aria-label={liked ? 'Remove from wishlist' : 'Add to wishlist'}
            >
              <Icon n="heart" />
            </button>

            <button
              type="button"
              className="pdp-img-btn"
              onClick={() => { sound.pop(); setLightbox(true); }}
              aria-label="Zoom product image"
            >
              <AnimatePresence mode="wait">
                <motion.img
                  key={imgs[i] || i}
                  src={img(imgs[i])}
                  alt={`${p.name} view ${i + 1}`}
                  initial={{ opacity: 0.2, scale: 0.98 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0.2 }}
                  transition={{ duration: 0.26 }}
                  style={{
                    transformOrigin: `${zoom.x}% ${zoom.y}%`,
                    transform: zoom.on ? 'scale(1.75)' : undefined,
                  }}
                />
              </AnimatePresence>
            </button>

            {multi && (
              <>
                <button type="button" className="pdp-gal-arr l" onClick={() => stepImg(-1)} aria-label="Previous image">‹</button>
                <button type="button" className="pdp-gal-arr r" onClick={() => stepImg(1)} aria-label="Next image">›</button>
              </>
            )}

            <span className="pdp-counter" aria-label={`Image ${i + 1} of ${imgs.length}`}>
              {i + 1}/{imgs.length}
            </span>
            <button
              type="button"
              className="pdp-zoom-pill"
              onClick={() => { sound.pop(); setLightbox(true); }}
              aria-label="Open full-screen zoom"
            >
              <Icon n="search" />
            </button>
          </div>

          {multi && (
            <div className="pdp-thumbs" role="tablist" aria-label="Product thumbnails">
              {imgs.map((u, k) => (
                <button
                  key={`${u}-${k}`}
                  type="button"
                  role="tab"
                  aria-selected={k === i}
                  className={k === i ? 'on' : ''}
                  onClick={() => { setI(k); sound.pop(); }}
                >
                  <img src={img(u)} alt={`${p.name} thumbnail ${k + 1}`} />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Product Information */}
        <div className="pdp-info">
          <div className="pdp-title-row">
            <h1 className="pdp-title">{p.name}</h1>
            <button type="button" className="pdp-share-btn" onClick={shareProduct} aria-label="Share product">
              <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <circle cx="18" cy="5" r="3" /><circle cx="6" cy="12" r="3" /><circle cx="18" cy="19" r="3" />
                <path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4" />
              </svg>
            </button>
          </div>

          <a href="#reviews" className="pdp-rate-link" onClick={() => sound.pop()}>
            <StarRow rating={avgRating} size={16} />
            <b>{avgRating.toFixed(1)}</b>
            <span>({short(totalReviews)} reviews)</span>
          </a>

          <div className="pdp-price-box">
            {p.mrp > p.price && <s className="pdp-mrp">MRP {inr(p.mrp)}</s>}
            <span className="pdp-price">{inr(p.price)}</span>
            {p.mrp > p.price && <span className="pdp-off">Save {off}%</span>}
          </div>
          <p className="pdp-tax">Inclusive of all taxes, shipping calculated at checkout</p>

          <span className={`pdp-stock ${p.stock < 1 ? 'out' : p.stock < 6 ? 'low' : 'ok'}`}>
            <i>●</i> {p.stock < 1 ? 'Out of stock' : p.stock < 6 ? `Hurry! Only ${p.stock} left` : 'In stock'}
          </span>

          {/* Desktop actions inline inside right column */}
          <div className="pdp-actions pdp-actions-desk">
            <div className="pdp-qty-row">
              <div className="qty pdp-qty" aria-label="Quantity selector">
                <button type="button" aria-label="Decrease quantity" onClick={() => { sound.pop(); setQty(Math.max(1, qty - 1)); }}>−</button>
                <span>{qty}</span>
                <button type="button" aria-label="Increase quantity" onClick={() => { sound.pop(); setQty(Math.min(10, Math.max(1, p.stock), qty + 1)); }}>+</button>
              </div>
              <button
                type="button"
                className={`heart pdp-wish-btn ${liked ? 'on' : ''}`}
                onClick={() => toggleWish(p)}
                aria-label={liked ? 'Remove from wishlist' : 'Add to wishlist'}
              >
                <Icon n="heart" />
              </button>
            </div>
            <div className="pdp-cta-row">
              <button type="button" className="btn pdp-btn-cart" disabled={p.stock < 1} onClick={() => add(p, qty)}>
                <Icon n="bag" className="btn-ic" /> {p.stock < 1 ? 'Out of Stock' : 'Add to Cart'}
              </button>
              <button
                type="button"
                className="btn btn-ghost pdp-btn-buy"
                disabled={p.stock < 1}
                onClick={() => { add(p, qty, { openDrawer: false }); nav('/checkout'); }}
              >
                Buy Now
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Mobile Sticky Action Bar — single row: [ − 1 + ] [ ADD TO CART ] flush at bottom */}
      {createPortal(
        <section className="pdp-actions-mob" aria-label="Add to cart">
          <div className="pdp-bar-qty" aria-label="Quantity selector">
            <button type="button" aria-label="Decrease quantity" onClick={() => { sound.pop(); setQty(Math.max(1, qty - 1)); }}>−</button>
            <span>{qty}</span>
            <button type="button" aria-label="Increase quantity" onClick={() => { sound.pop(); setQty(Math.min(10, Math.max(1, p.stock), qty + 1)); }}>+</button>
          </div>
          <button type="button" className="pdp-bar-cta" disabled={p.stock < 1} onClick={() => add(p, qty)}>
            {p.stock < 1 ? 'OUT OF STOCK' : 'ADD TO CART'}
          </button>
        </section>,
        document.body
      )}

      {/* Product Benefits Strip */}
      <section className="pdp-benefits" aria-label="Product benefits">
        <div className="pdp-benefit">
          <span className="pdp-b-ic"><Icon n="diamond" /></span>
          <b>Premium Finish</b>
          <small>Anti-tarnish shine</small>
        </div>
        <div className="pdp-benefit">
          <span className="pdp-b-ic"><Icon n="heart" /></span>
          <b>Lightweight &amp; Comfy</b>
          <small>All-day wear</small>
        </div>
        <div className="pdp-benefit">
          <span className="pdp-b-ic"><Icon n="shop" /></span>
          <b>Perfect Gift</b>
          <small>Blush keepsake box</small>
        </div>
      </section>

      {/* Compact Delivery Information */}
      <section className="pdp-card pdp-delivery" aria-label="Delivery information">
        <div className="pdp-del-item">
          <Icon n="truck" />
          <div>
            <b>Free Delivery</b>
            <small>On orders above {inr(freeShippingMin)}</small>
          </div>
        </div>
        <div className="pdp-del-item">
          <Icon n="shield" />
          <div>
            <b>Secure Payments</b>
            <small>UPI, Cards &amp; COD</small>
          </div>
        </div>
        <div className="pdp-del-item">
          <Icon n="refresh" />
          <div>
            <b>Easy Returns</b>
            <small>7-day hassle-free exchange</small>
          </div>
        </div>
        <div className="pdp-del-item">
          <Icon n="headset" />
          <div>
            <b>Est. Delivery</b>
            <small>Arrives {estDelivery}</small>
          </div>
        </div>
      </section>

      {/* "Why You'll Love It" Description & Specs */}
      <section className="pdp-card pdp-love">
        <h2 className="pdp-sec-h">Why You&apos;ll Love It</h2>
        <div className="pdp-highlights">
          <span>✦ Skin-friendly polish</span>
          <span>✦ Hand-checked quality</span>
          <span>✦ Ready-to-gift pouch</span>
        </div>

        <p className={`pdp-desc ${readMore ? 'open' : ''}`}>{fullDesc}</p>
        {fullDesc.length > 140 && (
          <button type="button" className="pdp-link-btn" onClick={() => { sound.pop(); setReadMore((r) => !r); }}>
            {readMore ? 'Read Less ▲' : 'Read More ▼'}
          </button>
        )}

        <div className="pdp-specs">
          <div><small>Material</small><b>{p.material || 'Premium alloy, gold/silver finish'}</b></div>
          <div><small>Category</small><b>{p.category}</b></div>
          <div><small>Finish &amp; Care</small><b>Keep away from perfume &amp; water</b></div>
          <div><small>Availability</small><b>{p.stock > 0 ? `${p.stock} ready to ship` : 'Restocking soon'}</b></div>
        </div>
      </section>

      {/* Customer Reviews */}
      <section id="reviews" className="pdp-card pdp-reviews">
        <div className="pdp-rev-head">
          <div>
            <h2 className="pdp-sec-h" style={{ marginBottom: '.25rem' }}>Customer Reviews</h2>
            <p className="pdp-rev-sub">Loved by {short(totalReviews)} Glamarc shoppers</p>
          </div>
          <div className="pdp-rev-score">
            <b>{avgRating.toFixed(1)}</b>
            <div>
              <StarRow rating={avgRating} size={15} />
              <small>{short(totalReviews)} reviews</small>
            </div>
          </div>
        </div>

        <div className="pdp-rev-bars" aria-hidden="true">
          {ratingBars.map(([star, pctVal]) => (
            <div key={star} className="pdp-rbar">
              <span>{star}★</span>
              <i><em style={{ width: `${pctVal}%` }} /></i>
              <small>{pctVal}%</small>
            </div>
          ))}
        </div>

        <div className="pdp-rev-list">
          {shownReviews.map((rv) => (
            <article key={rv.id} className="pdp-rev-item">
              <div className="pdp-rev-top">
                <span className="pdp-avatar" aria-hidden="true">{rv.initials}</span>
                <div className="pdp-rev-meta">
                  <b>{rv.name}</b>
                  <small>{rv.city} · {rv.date}</small>
                </div>
                <span className="pdp-verified">{rv.tag}</span>
              </div>
              <StarRow rating={rv.rating} size={13} />
              <p>{rv.text}</p>
            </article>
          ))}
        </div>

        {BASE_REVIEWS.length > 2 && (
          <button
            type="button"
            className="btn btn-ghost btn-sm pdp-rev-more"
            onClick={() => { sound.pop(); setShowAllReviews((s) => !s); }}
          >
            {showAllReviews ? 'Show Fewer Reviews' : `See All Reviews (${BASE_REVIEWS.length})`}
          </button>
        )}
      </section>

      {/* "You May Also Like" Horizontally Scrollable Recommendations */}
      {d.related?.length > 0 && (
        <section className="pdp-recs" aria-label="You May Also Like">
          <div className="pdp-recs-head">
            <h2 className="pdp-sec-h" style={{ margin: 0 }}>You May Also Like</h2>
            <div className="pdp-recs-arrows">
              <button type="button" aria-label="Scroll left" onClick={() => { sound.pop(); recRef.current?.scrollBy({ left: -240, behavior: 'smooth' }); }}>‹</button>
              <button type="button" aria-label="Scroll right" onClick={() => { sound.pop(); recRef.current?.scrollBy({ left: 240, behavior: 'smooth' }); }}>›</button>
            </div>
          </div>
          <div className="pdp-rec-rail" ref={recRef}>
            {d.related.map((r) => <RecCard key={r._id} p={r} />)}
          </div>
        </section>
      )}

      {/* "Our Best Overall" Best-Sellers Row */}
      {best.filter((b) => b._id !== p._id).length > 0 && (
        <section className="pdp-recs" aria-label="Our Best Overall">
          <div className="pdp-recs-head">
            <h2 className="pdp-sec-h" style={{ margin: 0 }}>Our Best Overall</h2>
            <div className="pdp-recs-arrows">
              <button type="button" aria-label="Scroll left" onClick={() => { sound.pop(); bestRef.current?.scrollBy({ left: -240, behavior: 'smooth' }); }}>‹</button>
              <button type="button" aria-label="Scroll right" onClick={() => { sound.pop(); bestRef.current?.scrollBy({ left: 240, behavior: 'smooth' }); }}>›</button>
            </div>
          </div>
          <div className="pdp-rec-rail" ref={bestRef}>
            {best.filter((b) => b._id !== p._id).map((r) => <RecCard key={r._id} p={r} />)}
          </div>
        </section>
      )}

      {/* Full-Screen Zoom Lightbox */}
      <AnimatePresence>
        {lightbox && (
          <Modal onClose={() => setLightbox(false)}>
            <div className="pdp-lightbox">
              <button type="button" className="icon-btn pdp-lb-close" onClick={() => setLightbox(false)} aria-label="Close zoom">
                <Icon n="close" />
              </button>
              <img src={img(imgs[i])} alt={`${p.name} zoomed view ${i + 1}`} />
              {multi && (
                <div className="pdp-lb-nav">
                  <button type="button" className="btn btn-sm btn-ghost" onClick={() => stepImg(-1)}>‹ Prev</button>
                  <span>{i + 1} / {imgs.length}</span>
                  <button type="button" className="btn btn-sm btn-ghost" onClick={() => stepImg(1)}>Next ›</button>
                </div>
              )}
            </div>
          </Modal>
        )}
      </AnimatePresence>
    </div>
  );
}
