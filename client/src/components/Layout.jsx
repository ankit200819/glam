import { useEffect, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { useAuth, useCart, useConfig } from '../context/Store';
import { api, CATEGORIES, categoryLabel, img, inr } from '../lib/api';
import { sound } from '../lib/sound';
import { Icon, ScrollBar } from './Common';

export function Announce() {
  const { freeShippingMin } = useConfig();
  const loc = useLocation();
  const isPdp = loc.pathname.startsWith('/product/');
  const msgs = [`Free Shipping on Orders Above ₹${freeShippingMin}  |  Use Code: GLAM10 for 10% OFF`, 'New Collection Just Dropped  |  Easy 7-Day Returns', 'Cash on Delivery Available  |  Secure Payments by Razorpay'];
  const [i, setI] = useState(0);
  useEffect(() => { const t = setInterval(() => setI((x) => (x + 1) % msgs.length), 4200); return () => clearInterval(t); }, [msgs.length]);
  return (
    <div className={`announce ${isPdp ? 'hide-pdp-m' : ''}`} aria-live="polite">
      <AnimatePresence mode="wait"><motion.span key={i} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.4 }}>{msgs[i].split('|').map((t, k) => <span key={k} className={k ? 'a2' : ''}>{k ? <i>|</i> : null}{t.trim()}</span>)}</motion.span></AnimatePresence>
    </div>
  );
}

const MENUS = [
  { label: 'Home', to: '/' },
  { label: 'Shop', to: '/shop', items: [['All Jewellery', '/shop'], ...CATEGORIES.map((c) => [categoryLabel(c), `/shop?category=${c}`])] },
  { label: 'Product', to: '/shop?sort=popular', items: [['Best Sellers', '/shop?sort=popular'], ['New Arrivals', '/shop?sort=new'], ['Top Deals', '/shop?sort=discount'], ['Gift Boxes', '/shop?category=Gifts']] },
  { label: 'Blog', to: '/blog', items: [['Glam Guide', '/blog'], ['Style Tips', '/blog'], ['Jewellery Care', '/blog']] },
  { label: 'Page', to: '/page/about', items: [['About Us', '/page/about'], ['Contact Us', '/page/contact'], ['FAQs', '/page/faqs'], ['Shipping Policy', '/page/shipping-policy'], ['Return Policy', '/page/return-policy']] },
];

function NavItem({ m }) {
  const [open, setOpen] = useState(false);
  const loc = useLocation();
  const active = m.to === '/' ? loc.pathname === '/' : loc.pathname.startsWith(m.to.split('?')[0]) && m.to !== '/';
  return (
    <div className="nav-item" onMouseEnter={() => { setOpen(true); sound.tink(); }} onMouseLeave={() => setOpen(false)}>
      <Link to={m.to} className={active ? 'active' : ''}>{m.label}{m.items && <Icon n="chev" className="chev" />}</Link>
      <AnimatePresence>
        {open && m.items && (
          <motion.div className="dropdown" initial={{ opacity: 0, y: 10, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 6 }} transition={{ duration: 0.22 }}>
            {m.items.map(([l, to]) => <Link key={l} to={to} onClick={() => { setOpen(false); sound.pop(); }}>{l}</Link>)}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export function Header({ showLogo }) {
  const { user, logout } = useAuth();
  const { count, setOpen, wish } = useCart();
  const nav = useNavigate();
  const loc = useLocation();
  const [scrolled, setScrolled] = useState(false);
  const [menu, setMenu] = useState(false);
  const [colsOpen, setColsOpen] = useState(false);
  const [polOpen, setPolOpen] = useState(false);
  const [search, setSearch] = useState(false);
  const [q, setQ] = useState('');
  const [recent, setRecent] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('glam_recent_searches') || '[]');
      return Array.isArray(saved) ? saved : [];
    } catch {
      return [];
    }
  });
  const [searchCfg, setSearchCfg] = useState({
    popularSearches: ['Pearl', 'Crystal', 'Rose gold', 'Silver', 'Gift'],
    trendingNow: [
      { label: 'Necklaces', image: '/images/cat-necklaces.webp', link: '/shop?category=Necklaces' },
      { label: 'Rings', image: '/images/cat-rings.webp', link: '/shop?category=Rings' },
      { label: 'Hampers', image: '/images/cat-gifts.webp', link: '/shop?category=Gifts' },
    ],
  });

  useEffect(() => {
    api.get('/search-config').then((r) => {
      if (Array.isArray(r.data?.popularSearches) && Array.isArray(r.data?.trendingNow)) {
        setSearchCfg({ popularSearches: r.data.popularSearches, trendingNow: r.data.trendingNow });
      }
    }).catch(() => {});
  }, []);

  useEffect(() => { const f = () => setScrolled(scrollY > 24); f(); addEventListener('scroll', f, { passive: true }); return () => removeEventListener('scroll', f); }, []);
  useEffect(() => { setMenu(false); setColsOpen(false); setPolOpen(false); setSearch(false); }, [loc.pathname, loc.search]);
  useEffect(() => { const o = () => setMenu(true); addEventListener('glam-menu', o); return () => removeEventListener('glam-menu', o); }, []);
  useEffect(() => {
    if (!search) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') setSearch(false); };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, [search]);

  const runSearch = (term) => {
    const clean = term.trim();
    if (!clean) return;
    setRecent((prev) => {
      const next = [clean, ...prev.filter((x) => x.toLowerCase() !== clean.toLowerCase())].slice(0, 5);
      try { localStorage.setItem('glam_recent_searches', JSON.stringify(next)); } catch { /* ignore */ }
      return next;
    });
    setQ('');
    setSearch(false);
    nav(`/shop?q=${encodeURIComponent(clean)}`);
  };
  const go = (e) => { e.preventDefault(); runSearch(q); };
  const isPdp = loc.pathname.startsWith('/product/');
  const goBack = () => {
    sound.pop();
    if (window.history.length > 1) nav(-1);
    else nav('/shop');
  };

  return (
    <>
      <ScrollBar />
      <Announce />
      <header className={`header ${scrolled ? 'scrolled' : ''} ${isPdp ? 'pdp-hdr' : ''}`}>
        <div className="container header-in">
          <div className="h-left">
            {isPdp ? (
              <button className="icon-btn pdp-back" onClick={goBack} aria-label="Go back">
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 18l-6-6 6-6" /></svg>
              </button>
            ) : null}
            <button className={`icon-btn burger ${isPdp ? 'hide-pdp-m' : ''}`} onClick={() => { sound.pop(); setMenu(true); }} aria-label="Open menu"><Icon n="menu" /></button>
            <Link to="/" className="logo-link" aria-label="Glamarc home" onClick={() => sound.logo()}>
              {showLogo ? <motion.span layoutId="glam-logo" className="brand-word" transition={{ type: 'spring', damping: 26, stiffness: 120 }}>Glamarc</motion.span> : <span className="brand-word" style={{ opacity: 0 }}>Glamarc</span>}
            </Link>
          </div>
          <nav className="nav" aria-label="Main">{MENUS.map((m) => <NavItem key={m.label} m={m} />)}</nav>
          <div className="header-actions">
            <button className="icon-btn" onClick={() => { sound.pop(); setSearch(true); }} aria-label="Search"><Icon n="search" /></button>
            <Link className="icon-btn" to="/account/wishlist" aria-label="Wishlist" onClick={() => sound.pop()}><Icon n="heart" /><span className="dot">{user ? wish.length : 0}</span></Link>
            <Link className={`icon-btn ${isPdp ? '' : 'hide-m'}`} to={user ? '/account' : '/login'} aria-label="Account" onClick={() => sound.pop()}><Icon n="user" /></Link>
            <button className="icon-btn" onClick={() => { sound.whoosh(); setOpen(true); }} aria-label={`Cart, ${count} items`}><Icon n="bag" /><span className="dot">{count}</span></button>
          </div>
        </div>
      </header>

      <AnimatePresence>
        {menu && (
          <motion.div className="mobile-menu" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setMenu(false)}>
            <motion.div className="mobile-panel mm-clean" initial={{ x: '-100%' }} animate={{ x: 0 }} exit={{ x: '-100%' }} transition={{ type: 'spring', damping: 28, stiffness: 260 }} onClick={(e) => e.stopPropagation()}>
              <div className="mobile-panel-head">
                <img src="/images/glamarc-emblem.webp" alt="Glamarc Jewellery & Gifts" className="mm-head-logo" onClick={() => sound.logo()} />
                <button className="icon-btn" onClick={() => setMenu(false)} aria-label="Close menu"><Icon n="close" /></button>
              </div>
              <Link to="/" onClick={() => sound.pop()}>Home</Link>
              <button
                type="button"
                className={`mm-toggle ${colsOpen ? 'open' : ''}`}
                aria-expanded={colsOpen}
                onClick={() => { sound.pop(); setColsOpen((o) => !o); }}
              >
                <span>Collections</span>
                <Icon n="chev" className="mm-chev" />
              </button>
              <AnimatePresence initial={false}>
                {colsOpen && (
                  <motion.div
                    className="mm-sub"
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.22 }}
                  >
                    {CATEGORIES.map((c) => (
                      <Link key={c} to={`/shop?category=${c}`} onClick={() => sound.pop()}>
                        {categoryLabel(c)}
                      </Link>
                    ))}
                  </motion.div>
                )}
              </AnimatePresence>
              <Link to="/shop" onClick={() => sound.pop()}>All Products</Link>
              <Link to="/page/contact" onClick={() => sound.pop()}>Contact us</Link>
              <Link to="/page/about" onClick={() => sound.pop()}>About us</Link>
              <Link to="/account/wishlist" onClick={() => sound.pop()}>My wishlist</Link>
              <button
                type="button"
                className={`mm-toggle ${polOpen ? 'open' : ''}`}
                aria-expanded={polOpen}
                onClick={() => { sound.pop(); setPolOpen((o) => !o); }}
              >
                <span>Policies &amp; Help</span>
                <Icon n="chev" className="mm-chev" />
              </button>
              <AnimatePresence initial={false}>
                {polOpen && (
                  <motion.div
                    className="mm-sub"
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.22 }}
                  >
                    <Link to="/page/shipping-policy" onClick={() => sound.pop()}>Shipping Policy</Link>
                    <Link to="/page/return-policy" onClick={() => sound.pop()}>Return Policy</Link>
                    <Link to="/page/privacy-policy" onClick={() => sound.pop()}>Privacy Policy</Link>
                    <Link to="/page/terms" onClick={() => sound.pop()}>Terms &amp; Conditions</Link>
                    <Link to="/page/faqs" onClick={() => sound.pop()}>FAQs</Link>
                  </motion.div>
                )}
              </AnimatePresence>
              {user && <button type="button" className="mm-btn" onClick={logout}>Logout</button>}
            </motion.div>
          </motion.div>
        )}
        {search && (
          <motion.div className="srch-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setSearch(false)}>
            <motion.div
              className="srch-card"
              role="dialog"
              aria-modal="true"
              aria-label="Search products"
              initial={{ opacity: 0, y: 18, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 12, scale: 0.97 }}
              transition={{ duration: 0.22 }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="srch-head">
                <h2>Search</h2>
                <button type="button" className="icon-btn srch-close" onClick={() => setSearch(false)} aria-label="Close search"><Icon n="close" /></button>
              </div>

              <form className="srch-input-wrap" onSubmit={go}>
                <Icon n="search" className="srch-ic" />
                <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search rings, earrings, necklaces..." aria-label="Search products" />
              </form>

              {recent.length > 0 && (
                <div className="srch-sec">
                  <div className="srch-lbl">RECENT SEARCHES</div>
                  <div className="srch-chips">
                    {recent.map((t) => (
                      <button key={t} type="button" className="srch-pill" onClick={() => runSearch(t)}>
                        <svg viewBox="0 0 24 24" className="srch-clock" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>
                        <span>{t}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {searchCfg.popularSearches.length > 0 && (
                <div className="srch-sec">
                  <div className="srch-lbl">POPULAR SEARCHES</div>
                  <div className="srch-chips">
                    {searchCfg.popularSearches.map((t, idx) => (
                      <button key={t} type="button" className={`srch-pill ${idx === 0 ? 'on' : ''}`} onClick={() => runSearch(t)}>
                        {t}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {searchCfg.trendingNow.length > 0 && (
                <div className="srch-sec">
                  <div className="srch-lbl">TRENDING NOW</div>
                  <div className="srch-trend">
                    {searchCfg.trendingNow.map((item, idx) => {
                      const tileCls = ['t-plum', 't-blue', 't-gold'][idx % 3];
                      const to = item.link || '/shop';
                      const isExt = /^https?:\/\//i.test(to);
                      const inner = (
                        <>
                          <span className={`srch-tile ${tileCls}`}>
                            {item.image ? <img src={img(item.image)} alt="" loading="lazy" /> : <Icon n="diamond" />}
                          </span>
                          <span>{item.label}</span>
                        </>
                      );
                      return isExt ? (
                        <a key={`${item.label}-${idx}`} href={to} className="srch-trend-item" onClick={() => setSearch(false)}>{inner}</a>
                      ) : (
                        <Link key={`${item.label}-${idx}`} to={to} className="srch-trend-item" onClick={() => setSearch(false)}>{inner}</Link>
                      );
                    })}
                  </div>
                </div>
              )}

              <Link to="/shop" className="srch-browse" onClick={() => setSearch(false)}>
                Browse all categories
              </Link>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}

export function BottomNav() {
  const { wish } = useCart();
  const { user } = useAuth();
  const loc = useLocation();
  if (loc.pathname.startsWith('/product/')) return null;
  const T = [['/', 'Home', 'home'], ['/shop', 'Shop', 'shop'], ['/account/wishlist', 'Wishlist', 'heart'], [user ? '/account' : '/login', 'Account', 'user']];
  return (
    <nav className="bottom-nav" aria-label="Quick navigation">
      {T.map(([to, l, ic]) => {
        const isWish = loc.pathname === '/account/wishlist' || (loc.pathname === '/account' && loc.search.includes('wishlist'));
        const on = to === '/'
          ? loc.pathname === '/'
          : l === 'Wishlist'
            ? isWish
            : l === 'Account'
              ? (loc.pathname.startsWith('/account') && !isWish) || loc.pathname === '/login'
              : loc.pathname === to;
        return (
          <Link key={l} to={to} className={on ? 'on' : ''} aria-current={on ? 'page' : undefined} onClick={() => sound.pop()}>
            <span className="bn-ic"><Icon n={ic} />{l === 'Wishlist' && <span className="dot">{user ? wish.length : 0}</span>}</span>{l}
            {on && <motion.i layoutId="bn-underline" className="bn-line" />}
          </Link>
        );
      })}
      <button onClick={() => { sound.pop(); dispatchEvent(new Event('glam-menu')); }}><span className="bn-ic"><Icon n="more" /></span>More</button>
    </nav>
  );
}

export function CartDrawer() {
  const { items, open, setOpen, setQty, remove, subtotal, count } = useCart();
  const { freeShippingMin } = useConfig();
  const left = Math.max(0, freeShippingMin - subtotal);
  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div className="scrim" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setOpen(false)} />
          <motion.aside className="drawer" initial={{ x: '100%' }} animate={{ x: 0 }} exit={{ x: '100%' }} transition={{ type: 'spring', damping: 30, stiffness: 280 }} aria-label="Shopping cart">
            <div className="drawer-head"><h3>Your Bag ({count})</h3><button className="icon-btn" onClick={() => setOpen(false)} aria-label="Close cart"><Icon n="close" /></button></div>
            <div className="drawer-body">
              {items.length === 0 ? (
                <div className="empty"><img src="/images/favicon.png" alt="" /><p>Your bag is waiting to sparkle ✦</p><Link className="btn btn-sm" to="/shop" onClick={() => setOpen(false)}>Start Shopping</Link></div>
              ) : (
                <>
                  <div style={{ fontSize: '.88rem' }}>{left > 0 ? <>Add <b>{inr(left)}</b> more for <b>FREE shipping</b> 🚚</> : <b style={{ color: '#1b8a4b' }}>🎉 You unlocked FREE shipping!</b>}</div>
                  <div className="ship-bar"><i style={{ width: `${Math.min(100, (subtotal / freeShippingMin) * 100)}%` }} /></div>
                  <AnimatePresence initial={false}>
                    {items.map((i) => (
                      <motion.div key={i.product._id} className="citem" layout initial={{ opacity: 0, x: 40 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -60, height: 0, padding: 0 }}>
                        <img src={img(i.product.images?.[0])} alt={i.product.name} />
                        <div>
                          <h4><Link to={`/product/${i.product.slug}`} onClick={() => setOpen(false)}>{i.product.name}</Link></h4>
                          <div className="price-font" style={{ color: 'var(--berry-dark)' }}>{inr(i.product.price)}</div>
                          <div className="qty"><button aria-label="Decrease" onClick={() => { sound.pop(); setQty(i.product._id, i.qty - 1); }}>−</button><span>{i.qty}</span><button aria-label="Increase" onClick={() => { sound.pop(); setQty(i.product._id, i.qty + 1); }}>+</button></div>
                        </div>
                        <button className="rm" onClick={() => remove(i.product._id)}>Remove</button>
                      </motion.div>
                    ))}
                  </AnimatePresence>
                </>
              )}
            </div>
            {items.length > 0 && (
              <div className="drawer-foot">
                <div className="sum-row total"><span>Subtotal</span><span className="price-font">{inr(subtotal)}</span></div>
                <p style={{ fontSize: '.78rem', color: 'var(--ink-soft)', margin: '.2rem 0 .8rem' }}>Shipping & coupons calculated at checkout.</p>
                <div style={{ display: 'grid', gap: '.5rem' }}>
                  <Link className="btn btn-block" to="/checkout" onClick={() => setOpen(false)}>Checkout</Link>
                  <Link className="btn btn-ghost btn-block" to="/cart" onClick={() => setOpen(false)}>View Cart</Link>
                </div>
              </div>
            )}
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}

export function Footer() {
  return (
    <footer className="footer">
      <div className="container foot-grid">
        <div className="foot-brand"><span className="brand-word foot-word" onClick={() => sound.logo()} style={{ cursor: 'pointer' }}>Glamarc</span><p>Shine in Your Own Way ♡</p></div>
        <div><h4>Quick Links</h4><Link to="/">Home</Link><Link to="/shop">Shop</Link><Link to="/page/about">About Us</Link><Link to="/page/contact">Contact Us</Link></div>
        <div><h4>Customer Care</h4><Link to="/page/shipping-policy">Shipping Policy</Link><Link to="/page/return-policy">Return Policy</Link><Link to="/page/privacy-policy">Privacy Policy</Link><Link to="/page/terms">Terms &amp; Conditions</Link><Link to="/page/faqs">FAQs</Link></div>
        <div><h4>Follow Us</h4><div className="socials">{[['ig', 'Instagram', 'https://www.instagram.com/glamarc.in?utm_source=ig_web_button_share_sheet&knvt=ZDNlZDc0MzIxNw=='], ['yt', 'YouTube', 'https://youtube.com'], ['pin', 'Pinterest', 'https://pinterest.com'], ['wa', 'WhatsApp', 'https://wa.me/']].map(([n, l, h]) => <a key={n} href={h} aria-label={l} target="_blank" rel="noreferrer noopener"><Icon n={n} /></a>)}</div></div>
        <div className="foot-emblem"><img src="/images/glamarc-emblem.webp" alt="Glamarc Jewellery & Gifts" onClick={() => sound.logo()} /></div>
        <div className="signoff-wrap"><div className="signoff">Stay Pretty. Stay Glam.</div><svg viewBox="0 0 220 14" aria-hidden="true"><path d="M2 9C40 2 90 2 150 7s55 2 68-3" fill="none" stroke="#F8C8DC" strokeWidth="2.4" strokeLinecap="round" /></svg></div>
      </div>
      <div className="foot-bottom"><div className="container foot-bottom-in"><span>© {new Date().getFullYear()} Glamarc. All rights reserved.</span></div></div>
    </footer>
  );
}
