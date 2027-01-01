import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { api, CATEGORIES, categoryLabel, img } from '../lib/api';
import { sound } from '../lib/sound';
import { Icon, Petals, Reveal, SectionTitle, Spark, useTitle } from '../components/Common';
import ProductCard, { Rail, Skeletons } from '../components/ProductCard';

const REVIEWS = [
  ['Ananya S.', 'Mumbai', 'The pink crystal earrings are even prettier in person. Packaging felt like a gift already!', '/products/pink-crystal.webp'],
  ['Riya M.', 'Delhi', 'Quality is unreal for the price. Wore the pendant to a wedding and got compliments all night.', '/products/diamond-pendant.webp'],
  ['Sneha K.', 'Jaipur', 'Fast delivery, easy return process and the sparkle does not fade. My new favourite store.', '/products/bow-pearl.webp'],
  ['Pooja V.', 'Bengaluru', 'The rose gold stacking rings go with every single outfit. Lightweight and super chic!', '/products/rings.webp'],
  ['Meera D.', 'Pune', 'Picked up the sparkle link bracelet for a festive party — total conversation starter all evening.', '/products/bracelet.webp'],
];

const SLIDES = [
  { tag: 'New Collection', script: 'Shine in Your Own Way', word: 'Glamarc', sub: ['Timeless Jewellery', 'Endless Elegance'], cta: ['Shop The Collection', '/shop'], img: '/images/hero-banner.webp', fullBg: true, alt: 'Model wearing Glamarc diamond earrings and pendant necklace on pink silk' },
  { tag: 'Best Sellers', script: 'Loved by Thousands', word: 'Sparkle', sub: ['Rings', 'Earrings', 'Necklaces'], cta: ['Shop Best Sellers', '/shop?sort=popular'], img: '/images/hero-banner-2.webp', fullBg: true, alt: 'Hand wearing diamond bracelet on pink silk' },
];

function Hero() {
  const [i, setI] = useState(0);
  useEffect(() => { const t = setInterval(() => setI((x) => (x + 1) % SLIDES.length), 7000); return () => clearInterval(t); }, []);
  const go = (d) => { sound.pop(); setI((x) => (x + d + SLIDES.length) % SLIDES.length); };
  const s = SLIDES[i];
  return (
    <section className={`hero ${s.fullBg ? 'hero-fullbg' : ''}`} aria-roledescription="carousel">
      {s.fullBg && (
        <AnimatePresence mode="wait">
          <motion.img key={'bg' + i} className="hero-bg-img" src={s.img} alt={s.alt} fetchPriority="high" initial={{ opacity: 0, scale: 1.03 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.8 }} />
        </AnimatePresence>
      )}
      <Petals n={9} />
      <Spark style={{ left: '5%', top: '20%', fontSize: 22 }} /><Spark style={{ left: '47%', top: '10%', fontSize: 16, animationDelay: '.8s' }} /><Spark style={{ right: '5%', top: '34%', fontSize: 26, animationDelay: '1.4s' }} />
      <button className="hero-arrow l" onClick={() => go(-1)} aria-label="Previous slide"><Icon n="chev" style={{ transform: 'rotate(90deg)' }} /></button>
      <button className="hero-arrow r" onClick={() => go(1)} aria-label="Next slide"><Icon n="chev" style={{ transform: 'rotate(-90deg)' }} /></button>
      <div className="container hero-grid">
        <AnimatePresence mode="wait">
          <motion.div key={i} className="hero-copy" initial={{ opacity: 0, x: -40 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -30 }} transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}>
            <span className="pill">{s.tag} <b>✦</b></span>
            <div className="hero-script">{s.script}</div>
            <h1 className="hero-word">{s.word}</h1>
            <svg className="swoosh" viewBox="0 0 360 22" aria-hidden="true"><path d="M4 14C70 2 150 2 230 10s100 6 126-2" fill="none" stroke="#4B176D" strokeWidth="3" strokeLinecap="round" /></svg>
            <p className="hero-sub">{s.sub.map((t, k) => <span key={t}>{k > 0 && <i />}{t}</span>)}</p>
            <Link to={s.cta[1]} className="btn" onClick={() => sound.chime()}>{s.cta[0]} <Icon n="arrow" width="18" height="18" style={{ stroke: 'currentColor', fill: 'none', strokeWidth: 2 }} /></Link>
          </motion.div>
        </AnimatePresence>
        {!s.fullBg && (
          <AnimatePresence mode="wait">
            <motion.div key={'a' + i} className="hero-art" initial={{ opacity: 0, scale: 1.06 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.9 }}>
              <img src={s.img} alt={s.alt} fetchPriority="high" />
            </motion.div>
          </AnimatePresence>
        )}
      </div>
      <div className="hero-dots">{SLIDES.map((_, k) => <button key={k} className={k === i ? 'on' : ''} onClick={() => setI(k)} aria-label={`Slide ${k + 1}`} />)}</div>
    </section>
  );
}

const USPS = [
  ['diamond', 'OVER 4500+', 'DESIGN'],
  ['truck', 'SAME DAY', 'DISPATCH'],
  ['shield', 'HIGH QUALITY', 'MATERIAL'],
  ['refresh', '7 DAYS EXCHANGE', 'AND RETURN'],
];

const INSTA = [
  ['/images/hero-model.webp', 'Glamarc diamond earrings & necklace'],
  ['/images/banner-hand.webp', 'Glamarc diamond tennis bracelet'],
  ['/products/turquoise-drop.webp', 'Turquoise drop earrings'],
  ['/products/pink-crystal.webp', 'Pink crystal earrings'],
  ['/products/diamond-pendant.webp', 'Diamond pendant necklace'],
  ['/products/sunglasses.webp', 'Rosewood cat-eye sunglasses'],
  ['/products/gift-box.webp', 'Glamarc blush gift box'],
];

export default function Home() {
  useTitle('');
  const [best, setBest] = useState(null);
  const [fresh, setFresh] = useState(null);
  const [pendants, setPendants] = useState(null);
  const [hampers, setHampers] = useState(null);
  const [stories, setStories] = useState([]);
  const [instaPosts, setInstaPosts] = useState([]);

  useEffect(() => {
    const list = (r) => (Array.isArray(r?.data?.items) ? r.data.items : []);
    api.get('/products', { params: { bestseller: 'true', limit: 8, sort: 'popular' } }).then((r) => setBest(list(r))).catch(() => setBest([]));
    api.get('/products', { params: { limit: 12, sort: 'new' } }).then((r) => setFresh(list(r).filter((p) => p.category !== 'Gifts'))).catch(() => setFresh([]));
    api.get('/products', { params: { category: 'Necklaces', limit: 6, sort: 'popular' } }).then((r) => setPendants(list(r))).catch(() => setPendants([]));
    api.get('/products', { params: { category: 'Gifts', limit: 8, sort: 'new' } }).then((r) => setHampers(list(r))).catch(() => setHampers([]));
    api.get('/showcase').then((r) => {
      if (Array.isArray(r.data?.stories)) setStories(r.data.stories);
      if (Array.isArray(r.data?.instaPosts)) setInstaPosts(r.data.instaPosts);
    }).catch(() => {});
  }, []);

  const storyList = stories.length ? stories : REVIEWS.map(([name, city, quote, photo]) => ({ name, city, quote, photo, rating: 5 }));
  const igDefault = 'https://www.instagram.com/glamarc.in?utm_source=ig_web_button_share_sheet&knvt=ZDNlZDc0MzIxNw==';
  const instaList = instaPosts.length ? instaPosts : INSTA.map(([image, caption]) => ({ image, caption, link: igDefault }));

  return (
    <>
      <Hero />

      <div className="container">
        <nav className="cats" aria-label="Categories">
          {CATEGORIES.map((c, i) => (
            <motion.div key={c} initial={{ opacity: 0, y: 30 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: i * 0.07, duration: 0.6 }}>
              <Link to={`/shop?category=${c}`} className="cat" onMouseEnter={sound.tink} onClick={() => sound.pop()}><img src={`/images/cat-${c.toLowerCase()}.webp`} alt="" loading="lazy" /><span>{categoryLabel(c)}</span></Link>
            </motion.div>
          ))}
        </nav>
      </div>

      <section className="section">
        <div className="container">
          <Reveal className="promo promo-banner">
            <img src="/images/promo-glam.webp" alt="A Little Glam Never Hurts — Elevate your everyday look with Glamarc" loading="lazy" />
            <Link to="/shop" className="btn promo-cta" onClick={() => sound.pop()}>Explore More →</Link>
          </Reveal>
        </div>
      </section>

      <section className="section lux-paper-sec" style={{ paddingTop: '2.2rem' }}>
        <div className="container">
          <SectionTitle sub="Loved by thousands, for a reason ♡">The Best Sellers</SectionTitle>
          {best === null ? <Skeletons /> : best.length ? <Rail>{best.map((p, i) => <ProductCard key={p._id} p={p} index={i} />)}</Rail> : <p className="empty">No products yet.</p>}
        </div>
      </section>

      <section className="section lux-paper-sec" style={{ paddingTop: 0 }}>
        <div className="container">
          <SectionTitle sub="Fresh sparkle, just landed">New Arrivals</SectionTitle>
          {fresh === null ? <Skeletons /> : <Rail>{fresh.slice(0, 8).map((p, i) => <ProductCard key={p._id} p={p} index={i} />)}</Rail>}
          <div style={{ textAlign: 'center', marginTop: '2rem' }}><Link to="/shop" className="btn btn-ghost">View All Jewellery</Link></div>
        </div>
      </section>

      <section className="section lux-paper-sec" style={{ paddingTop: 0, paddingBottom: '1.6rem' }}>
        <div className="container">
          <Reveal className="hamper-hero">
            <img className="hamper-bg" src="/images/pendant-banner.webp" alt="Hand displaying Glamarc glossy pendants on pink silk" loading="lazy" />
            <div className="hamper-copy">
              <span className="pill">Signature Necklaces <b>✦</b></span>
              <div className="script">Everyday Radiance ♡</div>
              <h3>Glossy Pendants</h3>
              <p>Close to the heart, closer to the vibe.</p>
              <Link to="/shop?category=Necklaces" className="btn btn-sm" onClick={() => sound.pop()}>
                Shop Pendants <Icon n="arrow" width="16" height="16" style={{ stroke: 'currentColor', fill: 'none', strokeWidth: 2 }} />
              </Link>
            </div>
          </Reveal>
          {pendants === null ? <Skeletons n={3} /> : pendants.length ? (
            <div className="grid-p">{pendants.map((p, i) => <ProductCard key={p._id} p={p} index={i} />)}</div>
          ) : null}
          {pendants && pendants.length > 0 && (
            <div style={{ textAlign: 'center', marginTop: '2rem' }}>
              <Link to="/shop?category=Necklaces" className="btn btn-ghost">Explore All Pendants</Link>
            </div>
          )}
        </div>
      </section>

      <section className="section lux-paper-sec" style={{ paddingTop: '1.6rem' }}>
        <div className="container">
          <SectionTitle sub="Curated gift boxes wrapped in blush elegance ♡">Hampers</SectionTitle>
          <Reveal className="hamper-hero">
            <img className="hamper-bg" src="/images/hamper-banner.webp" alt="Customised Glamarc luxury gift hamper on pink silk" loading="lazy" />
            <div className="hamper-copy">
              <span className="pill">Customised <b>✦</b></span>
              <div className="script">Customised ♡</div>
              <h3>Gift Hampers</h3>
              <p>Curated just the way you like — hand-wrapped &amp; ready to gift.</p>
              <Link to="/shop?category=Gifts" className="btn btn-sm" onClick={() => sound.pop()}>
                Shop Hampers <Icon n="arrow" width="16" height="16" style={{ stroke: 'currentColor', fill: 'none', strokeWidth: 2 }} />
              </Link>
            </div>
          </Reveal>
          {hampers === null ? <Skeletons n={4} /> : hampers.length ? (
            <div className="grid-p">{hampers.map((p, i) => <ProductCard key={p._id} p={p} index={i} />)}</div>
          ) : (
            <p className="empty">No hampers available yet.</p>
          )}
          <div style={{ textAlign: 'center', marginTop: '2rem' }}><Link to="/shop?category=Gifts" className="btn btn-ghost">Explore All Hampers</Link></div>
        </div>
      </section>

      <section className="stories-band">
        <div className="container">
          <div className="stories-head">
            <img src="/images/glamarc-emblem.webp" alt="Glamarc Jewellery & Gifts" className="stories-logo" onClick={() => sound.logo()} />
            <h2>Glam Stories</h2>
            <p>Real words from real glam girls</p>
          </div>
          <Rail autoMs={3200}>
            {storyList.map((s, idx) => (
              <article key={s._id || idx} className="story-card">
                <div className="story-img"><img src={img(s.photo)} alt={`${s.name} from ${s.city}`} loading="lazy" /></div>
                <div className="story-body">
                  <div className="story-top">
                    <b>{s.name} <span>· {s.city}</span></b>
                    <span className="story-stars" aria-label={`${s.rating || 5} out of 5 stars`}>{'★'.repeat(s.rating || 5)}</span>
                  </div>
                  <p>“{s.quote}”</p>
                </div>
              </article>
            ))}
          </Rail>
        </div>
      </section>

      <section className="usp-strip" aria-label="Store highlights">
        <div className="usp-grid">
          {USPS.map(([ic, l1, l2]) => (
            <div key={l1} className="usp-item">
              <Icon n={ic} />
              <span>{l1}<br />{l2}</span>
            </div>
          ))}
        </div>
      </section>

      <section className="insta-sec">
        <div className="container">
          <a href="https://www.instagram.com/glamarc.in?utm_source=ig_web_button_share_sheet&knvt=ZDNlZDc0MzIxNw==" target="_blank" rel="noreferrer noopener" className="insta-head">
            FOLLOW US ON INSTAGRAM <Icon n="ig" />
          </a>
          <div className="insta-marquee">
            <div className="insta-track">
              {[...instaList, ...instaList].map((post, idx) => (
                <a key={`${post._id || idx}-${idx}`} href={post.link || igDefault} target="_blank" rel="noreferrer noopener" className="insta-tile" aria-label={post.caption || 'Glamarc on Instagram'}>
                  <img src={img(post.image)} alt={post.caption || 'Glamarc on Instagram'} loading="lazy" />
                  <span className="insta-ov" aria-hidden="true">
                    <span className="insta-badge"><Icon n="ig" /> @glamarc.in</span>
                  </span>
                </a>
              ))}
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
