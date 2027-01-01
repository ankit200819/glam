import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { api, CATEGORIES, categoryLabel } from '../lib/api';
import { sound } from '../lib/sound';
import { Icon, useTitle } from '../components/Common';
import ProductCard, { Skeletons } from '../components/ProductCard';

const SORTS = [['new', 'Newest'], ['popular', 'Most Popular'], ['price-asc', 'Price: Low to High'], ['price-desc', 'Price: High to Low'], ['discount', 'Biggest Discount']];

export default function Shop() {
  const [sp, setSp] = useSearchParams();
  const [data, setData] = useState(null);
  const [open, setOpen] = useState(false);
  const q = sp.get('q') || '', category = sp.get('category') || '', sort = sp.get('sort') || 'new', page = Number(sp.get('page') || 1);
  useTitle(q ? `Search: ${q}` : category ? categoryLabel(category) : 'Shop All Jewellery');
  const [min, setMin] = useState(sp.get('minPrice') || '');
  const [max, setMax] = useState(sp.get('maxPrice') || '');

  useEffect(() => {
    setData(null);
    const params = { sort, page, limit: 12 };
    if (q) params.q = q;
    if (category) params.category = category;
    if (sp.get('minPrice')) params.minPrice = sp.get('minPrice');
    if (sp.get('maxPrice')) params.maxPrice = sp.get('maxPrice');
    api.get('/products', { params })
      .then((r) => setData(Array.isArray(r.data?.items) ? r.data : { items: [], total: 0, pages: 0 }))
      .catch(() => setData({ items: [], total: 0, pages: 0 }));
  }, [sp]); // eslint-disable-line react-hooks/exhaustive-deps

  const set = (k, v) => { const n = new URLSearchParams(sp); v ? n.set(k, v) : n.delete(k); if (k !== 'page') n.delete('page'); setSp(n); sound.pop(); };
  const applyPrice = (e) => { e.preventDefault(); const n = new URLSearchParams(sp); min ? n.set('minPrice', min) : n.delete('minPrice'); max ? n.set('maxPrice', max) : n.delete('maxPrice'); n.delete('page'); setSp(n); setOpen(false); };
  const activeCount = [category, sp.get('minPrice'), sp.get('maxPrice'), sort !== 'new' ? sort : ''].filter(Boolean).length;

  return (
    <div className="lux-paper-sec">
      <div className="page container">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '.8rem', marginBottom: '1rem' }}>
        <h1 className="page-title" style={{ marginBottom: 0 }}>{q ? <>Results for “{q}”</> : category ? categoryLabel(category) : 'All Jewellery'}</h1>
        <div style={{ display: 'flex', alignItems: 'center', gap: '.7rem' }}>
          {data && <span style={{ color: 'var(--ink-soft)', fontSize: '.9rem' }}>{data.total} product{data.total === 1 ? '' : 's'}</span>}
          <button className="btn btn-ghost btn-sm" onClick={() => { sound.pop(); setOpen(true); }}>
            Filter{activeCount ? ` (${activeCount})` : ''}
          </button>
        </div>
      </div>

      <section>
        {data === null ? <Skeletons n={6} /> : data.items.length === 0 ? (
          <div className="panel empty"><img src="/images/favicon.png" alt="" /><p>This piece is out of stock. <Link to="/shop" style={{ color: 'var(--navy)', fontWeight: 600, textDecoration: 'underline' }}>Explore more glam →</Link></p></div>
        ) : (
          <>
            <div className="grid-p">{data.items.map((p, i) => <ProductCard key={p._id} p={p} index={i} />)}</div>
            {data.pages > 1 && (
              <div className="pager">{Array.from({ length: data.pages }, (_, i) => <button key={i} className={`chip ${page === i + 1 ? 'on' : ''}`} onClick={() => { set('page', String(i + 1)); scrollTo({ top: 0, behavior: 'smooth' }); }}>{i + 1}</button>)}</div>
            )}
          </>
        )}
      </section>

      <AnimatePresence>
        {open && (
          <>
            <motion.div className="scrim" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setOpen(false)} />
            <motion.aside className="drawer" initial={{ x: '100%' }} animate={{ x: 0 }} exit={{ x: '100%' }} transition={{ type: 'spring', damping: 30, stiffness: 280 }} aria-label="Product filters">
              <div className="drawer-head">
                <h3>Filters</h3>
                <button className="icon-btn" onClick={() => setOpen(false)} aria-label="Close filters"><Icon n="close" /></button>
              </div>
              <div className="drawer-body">
                <h4 style={{ marginBottom: '.7rem' }}>Categories</h4>
                <div className="chip-row" style={{ marginTop: 0 }}>
                  <button className={`chip ${!category ? 'on' : ''}`} onClick={() => { set('category', ''); setOpen(false); }}>All</button>
                  {CATEGORIES.map((c) => <button key={c} className={`chip ${category === c ? 'on' : ''}`} onClick={() => { set('category', c); setOpen(false); }}>{categoryLabel(c)}</button>)}
                </div>
                <h4 style={{ margin: '1.3rem 0 .6rem' }}>Price (₹)</h4>
                <form onSubmit={applyPrice} className="row2">
                  <div className="field"><input type="number" min="0" placeholder="Min" value={min} onChange={(e) => setMin(e.target.value)} aria-label="Min price" /></div>
                  <div className="field"><input type="number" min="0" placeholder="Max" value={max} onChange={(e) => setMax(e.target.value)} aria-label="Max price" /></div>
                  <button className="btn btn-sm" style={{ gridColumn: '1/-1' }}>Apply</button>
                </form>
                <div className="field" style={{ marginTop: '1rem' }}>
                  <label htmlFor="sort">Sort by</label>
                  <select id="sort" value={sort} onChange={(e) => { set('sort', e.target.value); setOpen(false); }}>{SORTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
                </div>
                {(q || category || min || max || sort !== 'new') && (
                  <button className="rm" onClick={() => { setMin(''); setMax(''); setSp({}); setOpen(false); }}>Clear all filters</button>
                )}
              </div>
            </motion.aside>
          </>
        )}
      </AnimatePresence>
      </div>
    </div>
  );
}
