import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api, CATEGORIES } from '../lib/api';
import { sound } from '../lib/sound';
import ProductCard, { Skeletons } from '../components/ProductCard';

const SORTS = [['new', 'Newest'], ['popular', 'Most Popular'], ['price-asc', 'Price: Low to High'], ['price-desc', 'Price: High to Low'], ['discount', 'Biggest Discount']];

export default function Shop() {
  const [sp, setSp] = useSearchParams();
  const [data, setData] = useState(null);
  const q = sp.get('q') || '', category = sp.get('category') || '', sort = sp.get('sort') || 'new', page = Number(sp.get('page') || 1);
  const [min, setMin] = useState(sp.get('minPrice') || '');
  const [max, setMax] = useState(sp.get('maxPrice') || '');

  useEffect(() => {
    setData(null);
    const params = { sort, page, limit: 12 };
    if (q) params.q = q;
    if (category) params.category = category;
    if (sp.get('minPrice')) params.minPrice = sp.get('minPrice');
    if (sp.get('maxPrice')) params.maxPrice = sp.get('maxPrice');
    api.get('/products', { params }).then((r) => setData(r.data)).catch(() => setData({ items: [], total: 0, pages: 0 }));
  }, [sp]); // eslint-disable-line react-hooks/exhaustive-deps

  const set = (k, v) => { const n = new URLSearchParams(sp); v ? n.set(k, v) : n.delete(k); if (k !== 'page') n.delete('page'); setSp(n); sound.pop(); };
  const applyPrice = (e) => { e.preventDefault(); const n = new URLSearchParams(sp); min ? n.set('minPrice', min) : n.delete('minPrice'); max ? n.set('maxPrice', max) : n.delete('maxPrice'); n.delete('page'); setSp(n); };

  return (
    <div className="page container">
      <h1 className="page-title">{q ? <>Results for “{q}”</> : category || 'All Jewellery'}</h1>
      <div className="filters">
        <aside className="panel sticky-panel">
          <h3 style={{ marginBottom: '.7rem' }}>Categories</h3>
          <div className="chip-row" style={{ marginTop: 0 }}>
            <button className={`chip ${!category ? 'on' : ''}`} onClick={() => set('category', '')}>All</button>
            {CATEGORIES.map((c) => <button key={c} className={`chip ${category === c ? 'on' : ''}`} onClick={() => set('category', c)}>{c}</button>)}
          </div>
          <h3 style={{ margin: '1.3rem 0 .6rem' }}>Price (₹)</h3>
          <form onSubmit={applyPrice} className="row2">
            <div className="field"><input type="number" min="0" placeholder="Min" value={min} onChange={(e) => setMin(e.target.value)} aria-label="Min price" /></div>
            <div className="field"><input type="number" min="0" placeholder="Max" value={max} onChange={(e) => setMax(e.target.value)} aria-label="Max price" /></div>
            <button className="btn btn-sm" style={{ gridColumn: '1/-1' }}>Apply</button>
          </form>
          <div className="field" style={{ marginTop: '1rem' }}>
            <label htmlFor="sort">Sort by</label>
            <select id="sort" value={sort} onChange={(e) => set('sort', e.target.value)}>{SORTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
          </div>
          {(q || category || min || max) && <button className="rm" onClick={() => { setMin(''); setMax(''); setSp({}); }}>Clear all filters</button>}
        </aside>
        <section>
          {data === null ? <Skeletons n={6} /> : data.items.length === 0 ? (
            <div className="panel empty"><img src="/images/favicon.png" alt="" /><p>No sparkle found. Try another search or filter.</p></div>
          ) : (
            <>
              <p style={{ color: 'var(--ink-soft)', marginTop: 0 }}>{data.total} product{data.total > 1 ? 's' : ''}</p>
              <div className="grid-p">{data.items.map((p, i) => <ProductCard key={p._id} p={p} index={i} />)}</div>
              {data.pages > 1 && (
                <div className="pager">{Array.from({ length: data.pages }, (_, i) => <button key={i} className={`chip ${page === i + 1 ? 'on' : ''}`} onClick={() => { set('page', String(i + 1)); scrollTo({ top: 0, behavior: 'smooth' }); }}>{i + 1}</button>)}</div>
              )}
            </>
          )}
        </section>
      </div>
    </div>
  );
}
