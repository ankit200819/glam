import { useCallback, useEffect, useState } from 'react';
import { Link, NavLink, Route, Routes, useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { api, CATEGORIES, errMsg, img, inr } from '../../lib/api';
import { sound } from '../../lib/sound';
import { useAuth, useToast } from '../../context/Store';
import { Modal, useTitle } from '../../components/Common';
import {
  InfluencersSection,
  CouponsSection,
  ProductCommissionsSection,
  CommissionLedgerSection,
} from './InfluencerAdmin';

const ADMIN_NAV = [
  ['', 'Dashboard'],
  ['products', 'Products'],
  ['product-commissions', 'Product Commissions'],
  ['influencers', 'Influencers'],
  ['coupons', 'Coupons'],
  ['commission-ledger', 'Commission Ledger'],
  ['orders', 'Orders'],
  ['users', 'Customers'],
  ['messages', 'Messages'],
  ['showcase', 'Stories & Insta'],
  ['search', 'Search Bar'],
  ['subscribers', 'Glam Club'],
];

export default function Admin() {
  useTitle('Admin Dashboard');
  const { logout } = useAuth();
  const { pathname } = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);

  const sub = pathname.replace(/^\/admin\/?/, '').split('/')[0] || '';
  const currentTitle = ADMIN_NAV.find(([p]) => p === sub)?.[1] || 'Dashboard';

  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!menuOpen) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [menuOpen]);

  return (
    <div className="admin">
      <header className="admin-topbar">
        <button
          type="button"
          className="admin-burger"
          aria-label="Open admin menu"
          aria-expanded={menuOpen}
          aria-controls="admin-drawer"
          onClick={() => setMenuOpen(true)}
        >
          <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
            <path d="M4 7h16M4 12h16M4 17h16" />
          </svg>
        </button>
        <span className="admin-topbar-title">{currentTitle}</span>
        <Link to="/" className="admin-topbar-logo" aria-label="Glamarc Home" onClick={() => sound.logo()}>
          <span className="brand-word">Glamarc</span>
        </Link>
      </header>

      {menuOpen && <div className="admin-scrim" onClick={() => setMenuOpen(false)} aria-hidden="true" />}

      <aside id="admin-drawer" className={`admin-side ${menuOpen ? 'open' : ''}`} aria-label="Admin sidebar">
        <div className="admin-side-head">
          <Link to="/" onClick={() => { sound.logo(); setMenuOpen(false); }}>
            <span className="brand-word">Glamarc</span>
          </Link>
          <button
            type="button"
            className="admin-close"
            aria-label="Close admin menu"
            onClick={() => setMenuOpen(false)}
          >
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>
        <nav className="admin-nav" aria-label="Admin sections">
          {ADMIN_NAV.map(([p, l]) => (
            <NavLink key={p} end={p === ''} to={`/admin/${p}`} onClick={() => setMenuOpen(false)}>
              {l}
            </NavLink>
          ))}
          <div className="admin-spacer" />
          <Link to="/" onClick={() => setMenuOpen(false)}>← View store</Link>
          <button type="button" className="admin-logout" onClick={() => { setMenuOpen(false); logout(); }}>
            Logout
          </button>
        </nav>
      </aside>

      <main className="admin-main">
        <Routes>
          <Route index element={<Dashboard />} />
          <Route path="products" element={<Products />} />
          <Route path="product-commissions" element={<ProductCommissionsSection />} />
          <Route path="influencers" element={<InfluencersSection />} />
          <Route path="coupons" element={<CouponsSection />} />
          <Route path="commission-ledger" element={<CommissionLedgerSection />} />
          <Route path="orders" element={<Orders />} />
          <Route path="users" element={<Users />} />
          <Route path="messages" element={<Messages />} />
          <Route path="showcase" element={<ShowcaseSection />} />
          <Route path="search" element={<SearchAdmin />} />
          <Route path="subscribers" element={<Subscribers />} />
        </Routes>
      </main>
    </div>
  );
}

function useLoad(url, deps = []) {
  const [d, setD] = useState(null);
  const load = useCallback(() => api.get(url).then((r) => setD(r.data)).catch(() => setD({})), [url]);
  useEffect(() => { load(); }, [load, ...deps]); // eslint-disable-line react-hooks/exhaustive-deps
  return [d, load];
}

function Dashboard() {
  const [d] = useLoad('/admin/stats');
  if (!d) return <p>Loading…</p>;
  const max = Math.max(1, ...(d.series || []).map((s) => s.revenue));
  return (
    <>
      <h1 className="page-title">Dashboard</h1>
      <div className="stat-grid">
        {[['Revenue', inr(d.revenue)], ['Orders', d.orders], ['Customers', d.users], ['Products', d.products]].map(([l, v]) => <motion.div key={l} className="stat" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}><small>{l}</small><b>{v}</b></motion.div>)}
      </div>
      <div className="row2" style={{ alignItems: 'start' }}>
        <div className="panel"><h3>Last 7 days revenue</h3>
          <div className="bars">{(d.series || []).map((s) => <div key={s.date}><span>{s.revenue ? inr(s.revenue) : ''}</span><i style={{ height: `${(s.revenue / max) * 100}%` }} /><span>{s.date.slice(5)}</span></div>)}</div></div>
        <div className="panel"><h3 style={{ marginBottom: '.6rem' }}>Order status</h3>
          {Object.entries(d.statusBreakdown || {}).map(([k, v]) => <div className="sum-row" key={k}><span className={`status ${k}`}>{k}</span><b>{v}</b></div>)}
          <h3 style={{ margin: '1rem 0 .4rem' }}>Low stock</h3>
          {(d.lowStock || []).length === 0 ? <small>All good ✦</small> : d.lowStock.map((p) => <div className="sum-row" key={p._id}><span>{p.name}</span><b style={{ color: '#c0143c' }}>{p.stock} left</b></div>)}</div>
      </div>
      <div className="panel" style={{ marginTop: '1rem' }}><h3 style={{ marginBottom: '.6rem' }}>Recent orders</h3>
        {(d.recent || []).map((o) => <div className="sum-row" key={o._id}><span>{o.orderNo} · {o.user?.name}</span><span><span className={`status ${o.status}`}>{o.status}</span> &nbsp;<b>{inr(o.totalPrice)}</b></span></div>)}
        <h3 style={{ margin: '1rem 0 .4rem' }}>Top sellers</h3>
        {(d.top || []).map((p) => <div className="sum-row" key={p._id}><span>{p.name}</span><b>{p.sold} sold</b></div>)}</div>
    </>
  );
}

const emptyP = { name: '', description: '', category: 'Earrings', price: '', mrp: '', commissionPercent: 0, stock: 10, badge: '', material: '', tags: '', images: [], isFeatured: false, isBestSeller: false, isActive: true };

function Products() {
  const [d, load] = useLoad('/admin/products?limit=48');
  const [edit, setEdit] = useState(null);
  const toast = useToast();
  const del = async (p) => { if (!confirm(`Delete "${p.name}"?`)) return; try { await api.delete(`/admin/products/${p._id}`); toast.ok('Deleted'); load(); } catch (e) { toast.err(errMsg(e)); } };
  return (
    <>
      <div className="admin-head-row"><h1 className="page-title" style={{ margin: 0 }}>Products</h1><button className="btn" onClick={() => setEdit({ ...emptyP })}>+ Add product</button></div>
      <div className="tbl-wrap"><table><thead><tr><th /><th>Name</th><th>Category</th><th>Price</th><th>Stock</th><th>Status</th><th /></tr></thead>
        <tbody>{(d?.items || []).map((p) => (
          <tr key={p._id} className="has-media">
            <td className="c-img"><img src={img(p.images?.[0])} alt={p.name} /></td>
            <td className="c-name"><b>{p.name}</b></td>
            <td data-label="Category">{p.category}</td>
            <td data-label="Price"><span>{inr(p.price)} <s style={{ color: 'var(--ink-soft)' }}>{inr(p.mrp)}</s></span></td>
            <td data-label="Stock" style={{ color: p.stock < 6 ? '#c0143c' : undefined }}>{p.stock}</td>
            <td data-label="Status"><span className={`status ${p.isActive ? 'paid' : 'cancelled'}`}>{p.isActive ? 'active' : 'hidden'}</span></td>
            <td className="c-act"><button className="rm" onClick={() => setEdit({ ...p, tags: (p.tags || []).join(', ') })}>Edit</button><span className="act-sep"> · </span><button className="rm" onClick={() => del(p)}>Delete</button></td>
          </tr>))}</tbody></table></div>
      <AnimatePresence>{edit && <ProductForm p={edit} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); load(); }} />}</AnimatePresence>
    </>
  );
}

function ProductForm({ p, onClose, onSaved }) {
  const [f, setF] = useState(p);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const on = (k) => (e) => setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });
  const upload = async (e) => {
    const fd = new FormData();
    [...e.target.files].forEach((x) => fd.append('images', x));
    try { const r = await api.post('/admin/upload', fd, { headers: { 'Content-Type': 'multipart/form-data' } }); setF((s) => ({ ...s, images: [...s.images, ...r.data.urls].slice(0, 8) })); } catch (er) { toast.err(errMsg(er)); }
  };
  const save = async (e) => {
    e.preventDefault(); setBusy(true);
    const body = { name: f.name, description: f.description, category: f.category, price: Number(f.price), mrp: Number(f.mrp), commissionPercent: Number(f.commissionPercent || 0), stock: Number(f.stock), badge: f.badge, material: f.material, images: f.images, isFeatured: f.isFeatured, isBestSeller: f.isBestSeller, isActive: f.isActive, tags: String(f.tags || '').split(',').map((t) => t.trim()).filter(Boolean) };
    try { f._id ? await api.put(`/admin/products/${f._id}`, body) : await api.post('/admin/products', body); toast.ok('Saved ✦'); onSaved(); } catch (er) { toast.err(errMsg(er)); setBusy(false); }
  };
  return (
    <Modal onClose={onClose}>
      <h2 style={{ marginBottom: '1rem' }}>{f._id ? 'Edit' : 'New'} product</h2>
      <form onSubmit={save}>
        <div className="field"><label>Name</label><input required value={f.name} onChange={on('name')} /></div>
        <div className="field"><label>Description</label><textarea rows={3} value={f.description} onChange={on('description')} /></div>
        <div className="row3">
          <div className="field"><label>Category</label><select value={f.category} onChange={on('category')}>{CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select></div>
          <div className="field"><label>Price ₹</label><input required type="number" min="1" value={f.price} onChange={on('price')} /></div>
          <div className="field"><label>MRP ₹</label><input required type="number" min="1" value={f.mrp} onChange={on('mrp')} /></div>
        </div>
        <div className="row3">
          <div className="field"><label>Stock</label><input type="number" min="0" value={f.stock} onChange={on('stock')} /></div>
          <div className="field"><label>Commission %</label><input type="number" min="0" max="100" step="0.5" value={f.commissionPercent ?? 0} onChange={on('commissionPercent')} /></div>
          <div className="field"><label>Badge</label><select value={f.badge} onChange={on('badge')}>{['', 'Hot', 'New', 'Trending', 'Limited'].map((b) => <option key={b} value={b}>{b || 'None'}</option>)}</select></div>
        </div>
        <div className="row2">
          <div className="field"><label>Material</label><input value={f.material} onChange={on('material')} /></div>
          <div className="field"><label>Tags (comma separated)</label><input value={f.tags} onChange={on('tags')} /></div>
        </div>
        <div className="field"><label>Images (JPG/PNG/WEBP, max 10MB each — original quality)</label><input type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={upload} />
          <div style={{ display: 'flex', gap: '.5rem', flexWrap: 'wrap', marginTop: '.4rem' }}>{f.images.map((u, i) => <div key={u} style={{ position: 'relative' }}><img src={img(u)} alt="" style={{ width: 64, height: 64, objectFit: 'contain', background: 'var(--blush-200)', borderRadius: 10 }} /><button type="button" aria-label="Remove image" onClick={() => setF({ ...f, images: f.images.filter((_, k) => k !== i) })} style={{ position: 'absolute', top: -6, right: -6, background: 'var(--berry)', color: '#fff', borderRadius: '50%', width: 20, height: 20, fontSize: 12 }}>×</button></div>)}</div></div>
        <div style={{ display: 'flex', gap: '1.2rem', flexWrap: 'wrap', marginBottom: '1rem' }}>
          <label><input type="checkbox" checked={f.isBestSeller} onChange={on('isBestSeller')} /> Best seller</label>
          <label><input type="checkbox" checked={f.isFeatured} onChange={on('isFeatured')} /> Featured</label>
          <label><input type="checkbox" checked={f.isActive} onChange={on('isActive')} /> Visible in store</label>
        </div>
        <div style={{ display: 'flex', gap: '.6rem', justifyContent: 'flex-end' }}><button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button><button className="btn" disabled={busy}>{busy ? 'Saving…' : 'Save product'}</button></div>
      </form>
    </Modal>
  );
}

const STATUSES = ['pending', 'confirmed', 'packed', 'shipped', 'delivered', 'cancelled'];
function Orders() {
  const [status, setStatus] = useState('');
  const [d, load] = useLoad(`/admin/orders?status=${status}`);
  const [open, setOpen] = useState(null);
  const toast = useToast();
  const change = async (o, s) => {
    const note = s === 'shipped' ? prompt('Tracking note (courier + AWB), optional') || undefined : undefined;
    try { await api.put(`/admin/orders/${o._id}/status`, { status: s, trackingNote: note }); toast.ok('Order updated'); load(); } catch (e) { toast.err(errMsg(e)); }
  };
  const markOrderCommissionPaid = async (o) => {
    try {
      await api.put('/admin/commissions/mark-paid', { orderIds: [o._id] });
      toast.ok(`Commission marked paid for ${o.orderNo}`);
      setOpen(null);
      load();
    } catch (e) {
      toast.err(errMsg(e));
    }
  };
  return (
    <>
      <h1 className="page-title">Orders</h1>
      <div className="tabs"><button className={`chip ${!status ? 'on' : ''}`} onClick={() => setStatus('')}>All</button>{STATUSES.map((s) => <button key={s} className={`chip ${status === s ? 'on' : ''}`} onClick={() => setStatus(s)}>{s}</button>)}</div>
      <div className="tbl-wrap"><table><thead><tr><th>Order</th><th>Customer</th><th>Total</th><th>Influencer / Coupon</th><th>Commission</th><th>Payment</th><th>Status</th><th /></tr></thead>
        <tbody>{(d?.orders || []).map((o) => (
          <tr key={o._id}>
            <td className="c-head"><div><b>{o.orderNo}</b><br /><small>{new Date(o.createdAt).toLocaleString('en-IN')}</small></div></td>
            <td data-label="Customer"><div>{o.user?.name}<br /><small style={{ color: 'var(--ink-soft)' }}>{o.user?.email}</small></div></td>
            <td data-label="Total"><div>{inr(o.totalPrice)}{(o.discountAmount || o.discount) > 0 && <><br /><small style={{ color: '#1b8a4b' }}>−{inr(o.discountAmount || o.discount)} off</small></>}</div></td>
            <td data-label="Influencer / Coupon"><div>{o.couponCode ? <><b>{o.couponCode}</b><br /><small style={{ color: 'var(--ink-soft)' }}>{o.influencerId?.name || 'Store Coupon'}</small></> : '—'}</div></td>
            <td data-label="Commission"><div>{o.commissionEarned > 0 && o.status !== 'cancelled' ? <><b>{inr(o.commissionEarned)}</b> <span className={`status ${o.commissionStatus === 'paid' ? 'paid' : 'pending'}`}>{o.commissionStatus || 'pending'}</span></> : '—'}</div></td>
            <td data-label="Payment"><span className={`status ${o.payment.status}`}>{o.paymentMethod === 'cod' ? 'COD' : o.payment.status}</span></td>
            <td data-label="Status"><select value={o.status} onChange={(e) => change(o, e.target.value)} disabled={o.status === 'cancelled'} aria-label="Order status">{STATUSES.map((s) => <option key={s}>{s}</option>)}</select></td>
            <td className="c-act" style={{ whiteSpace: 'nowrap' }}>
              <button className="rm" onClick={() => setOpen(o)}>Details</button>
              {o.commissionEarned > 0 && o.status !== 'cancelled' && o.commissionStatus !== 'paid' && (
                <><span className="act-sep"> · </span><button className="rm" onClick={() => markOrderCommissionPaid(o)}>Mark Paid</button></>
              )}
            </td>
          </tr>))}</tbody></table></div>
      <AnimatePresence>{open && (
        <Modal onClose={() => setOpen(null)}><h3>{open.orderNo}</h3>
          <p style={{ color: 'var(--ink-soft)' }}>{open.shippingAddress.name} · {open.shippingAddress.phone}<br />{open.shippingAddress.line1}, {open.shippingAddress.line2 && `${open.shippingAddress.line2}, `}{open.shippingAddress.city}, {open.shippingAddress.state} - {open.shippingAddress.pincode}</p>
          {open.items.map((i) => <div className="sum-row" key={i.name}><span>{i.name} × {i.qty}{i.commissionPercent > 0 ? ` (${i.commissionPercent}% comm.)` : ''}</span><span>{inr(i.price * i.qty)}</span></div>)}
          {(open.discountAmount || open.discount) > 0 && <div className="sum-row" style={{ color: '#1b8a4b' }}><span>Discount ({open.couponCode})</span><span>− {inr(open.discountAmount || open.discount)}</span></div>}
          <div className="sum-row total"><span>Total {open.couponCode && `(${open.couponCode})`}</span><span>{inr(open.totalPrice)}</span></div>
          {open.influencerId && (
            <div className="panel" style={{ background: 'var(--beige)', marginTop: '.8rem', padding: '.8rem' }}>
              <div className="sum-row"><span>Influencer</span><b>{open.influencerId.name} ({open.couponCode})</b></div>
              <div className="sum-row"><span>Commission Earned</span><b>{open.status === 'cancelled' ? inr(0) : inr(open.commissionEarned || 0)} ({open.commissionStatus || 'pending'})</b></div>
              {open.status !== 'cancelled' && open.commissionStatus !== 'paid' && open.commissionEarned > 0 && (
                <button type="button" className="btn btn-sm" style={{ marginTop: '.5rem' }} onClick={() => markOrderCommissionPaid(open)}>Mark Commission as Paid</button>
              )}
            </div>
          )}
          {open.payment.razorpayPaymentId && <small style={{ display: 'block', marginTop: '.6rem' }}>Razorpay payment: {open.payment.razorpayPaymentId}</small>}
        </Modal>)}</AnimatePresence>
    </>
  );
}

function Users() {
  const [d, load] = useLoad('/admin/users');
  const toast = useToast();
  const toggle = async (u) => { try { await api.put(`/admin/users/${u._id}/active`, { isActive: !u.isActive }); load(); } catch (e) { toast.err(errMsg(e)); } };
  return (
    <>
      <h1 className="page-title">Customers ({d?.total ?? '…'})</h1>
      <div className="tbl-wrap"><table><thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Joined</th><th>Active</th></tr></thead>
        <tbody>{(d?.users || []).map((u) => (
          <tr key={u._id}>
            <td className="c-head"><b>{u.name}</b></td>
            <td data-label="Email">{u.email}</td>
            <td data-label="Role">{u.role}</td>
            <td data-label="Joined">{new Date(u.createdAt).toLocaleDateString('en-IN')}</td>
            <td data-label="Active"><input type="checkbox" checked={u.isActive} disabled={u.role === 'admin'} onChange={() => toggle(u)} aria-label="Active" /></td>
          </tr>))}</tbody></table></div>
    </>
  );
}

function Messages() {
  const [d, load] = useLoad('/admin/messages');
  const toast = useToast();
  const setStatus = async (id, status) => {
    try { await api.put(`/admin/messages/${id}`, { status }); toast.ok('Status updated'); load(); } catch (e) { toast.err(errMsg(e)); }
  };
  return (
    <>
      <h1 className="page-title">Customer Messages</h1>
      <div className="tbl-wrap">
        <table>
          <thead><tr><th>From</th><th>Topic &amp; Message</th><th>Order</th><th>Status</th><th>Date</th></tr></thead>
          <tbody>
            {(d?.messages || []).map((m) => (
              <tr key={m._id}>
                <td className="c-head"><div><b>{m.name}</b><br /><small style={{ color: 'var(--ink-soft)' }}>{m.email}{m.phone ? ` · ${m.phone}` : ''}</small></div></td>
                <td className="c-full" data-label="Topic & Message" style={{ maxWidth: 340 }}><b>{m.subject}</b><div style={{ color: 'var(--ink-soft)', whiteSpace: 'pre-wrap' }}>{m.message}</div></td>
                <td data-label="Order">{m.orderNo || '—'}</td>
                <td data-label="Status">
                  <select value={m.status} onChange={(e) => setStatus(m._id, e.target.value)} aria-label="Message status">
                    {['new', 'read', 'resolved'].map((s) => <option key={s} value={s}>{s}</option>)}
                  </select>
                </td>
                <td data-label="Date">{new Date(m.createdAt).toLocaleDateString('en-IN')}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

function Subscribers() {
  const [d] = useLoad('/admin/subscribers');
  return (
    <>
      <h1 className="page-title">Glam Club subscribers</h1>
      <div className="tbl-wrap"><table><thead><tr><th>Email</th><th>Joined</th></tr></thead><tbody>{(d?.subscribers || []).map((s) => <tr key={s._id}><td className="c-head"><b>{s.email}</b></td><td data-label="Joined">{new Date(s.createdAt).toLocaleDateString('en-IN')}</td></tr>)}</tbody></table></div>
    </>
  );
}

const emptyStory = { name: '', city: '', quote: '', photo: '', rating: 5, isActive: true };
const IG_DEFAULT = 'https://www.instagram.com/glamarc.in?utm_source=ig_web_button_share_sheet&knvt=ZDNlZDc0MzIxNw==';
const emptyInsta = { link: IG_DEFAULT, image: '', caption: '', isActive: true };

function ShowcaseSection() {
  const [storiesData, loadStories] = useLoad('/admin/stories');
  const [instaData, loadInsta] = useLoad('/admin/insta');
  const [storyEdit, setStoryEdit] = useState(null);
  const [instaEdit, setInstaEdit] = useState(null);
  const toast = useToast();

  const stories = storiesData?.stories || [];
  const posts = instaData?.posts || [];

  const delStory = async (s) => {
    if (!confirm(`Delete story from "${s.name}"?`)) return;
    try { await api.delete(`/admin/stories/${s._id}`); toast.ok('Story deleted'); loadStories(); } catch (e) { toast.err(errMsg(e)); }
  };

  const delInsta = async (p) => {
    if (!confirm('Remove this Instagram post?')) return;
    try { await api.delete(`/admin/insta/${p._id}`); toast.ok('Removed'); loadInsta(); } catch (e) { toast.err(errMsg(e)); }
  };

  return (
    <>
      <div className="admin-head-row">
        <h1 className="page-title" style={{ margin: 0 }}>Glam Stories</h1>
        <button className="btn" onClick={() => setStoryEdit({ ...emptyStory })}>+ Add Story</button>
      </div>
      {stories.length === 0 && (
        <p style={{ color: 'var(--ink-soft)', marginBottom: '1rem', fontSize: '.9rem' }}>
          Homepage shows built-in sample stories until you add at least 1 active story here.
        </p>
      )}
      <div className="tbl-wrap" style={{ marginBottom: '2.2rem' }}>
        <table>
          <thead><tr><th /><th>Customer</th><th>Quote</th><th>Rating</th><th>Status</th><th /></tr></thead>
          <tbody>
            {stories.map((s) => (
              <tr key={s._id} className="has-media">
                <td className="c-img"><img src={img(s.photo)} alt={s.name} /></td>
                <td className="c-name"><b>{s.name}</b><br /><small style={{ color: 'var(--ink-soft)' }}>{s.city}</small></td>
                <td className="c-full" data-label="Quote" style={{ maxWidth: 320 }}>{s.quote}</td>
                <td data-label="Rating">{'★'.repeat(s.rating || 5)}</td>
                <td data-label="Status"><span className={`status ${s.isActive ? 'paid' : 'cancelled'}`}>{s.isActive ? 'visible' : 'hidden'}</span></td>
                <td className="c-act">
                  <button className="rm" onClick={() => setStoryEdit({ ...s })}>Edit</button>
                  <span className="act-sep"> · </span>
                  <button className="rm" onClick={() => delStory(s)}>Delete</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="admin-head-row">
        <h2 className="page-title" style={{ margin: 0, fontSize: '1.65rem' }}>Follow Us on Instagram</h2>
        <button className="btn" onClick={() => setInstaEdit({ ...emptyInsta })}>+ Add Insta Post</button>
      </div>
      {posts.length === 0 && (
        <p style={{ color: 'var(--ink-soft)', marginBottom: '1rem', fontSize: '.9rem' }}>
          Homepage shows default gallery tiles until you add at least 1 active Instagram post here.
        </p>
      )}
      <div className="tbl-wrap">
        <table>
          <thead><tr><th /><th>Caption</th><th>Link</th><th>Status</th><th /></tr></thead>
          <tbody>
            {posts.map((p) => (
              <tr key={p._id} className="has-media">
                <td className="c-img"><img src={img(p.image)} alt={p.caption || 'Instagram'} /></td>
                <td className="c-name"><b>{p.caption || 'Glamarc on Instagram'}</b></td>
                <td data-label="Link"><a href={p.link} target="_blank" rel="noreferrer noopener" style={{ color: 'var(--navy)', textDecoration: 'underline', wordBreak: 'break-all' }}>{p.link}</a></td>
                <td data-label="Status"><span className={`status ${p.isActive ? 'paid' : 'cancelled'}`}>{p.isActive ? 'visible' : 'hidden'}</span></td>
                <td className="c-act">
                  <button className="rm" onClick={() => setInstaEdit({ ...p })}>Edit</button>
                  <span className="act-sep"> · </span>
                  <button className="rm" onClick={() => delInsta(p)}>Delete</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <AnimatePresence>
        {storyEdit && <StoryForm item={storyEdit} onClose={() => setStoryEdit(null)} onSaved={() => { setStoryEdit(null); loadStories(); }} />}
        {instaEdit && <InstaForm item={instaEdit} onClose={() => setInstaEdit(null)} onSaved={() => { setInstaEdit(null); loadInsta(); }} />}
      </AnimatePresence>
    </>
  );
}

function SearchAdmin() {
  const [d, load] = useLoad('/admin/search-config');
  const [popularText, setPopularText] = useState('');
  const [trending, setTrending] = useState([]);
  const [busy, setBusy] = useState(false);
  const toast = useToast();

  useEffect(() => {
    if (!d) return;
    setPopularText((d.popularSearches || []).join(', '));
    setTrending(Array.isArray(d.trendingNow) ? d.trendingNow : []);
  }, [d]);

  const setTrend = (idx, key, val) =>
    setTrending((cur) => cur.map((item, i) => (i === idx ? { ...item, [key]: val } : item)));

  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    const popularSearches = popularText.split(',').map((s) => s.trim()).filter(Boolean).slice(0, 12);
    const trendingNow = trending.map((t) => ({
      label: t.label.trim(),
      image: (t.image || '').trim(),
      link: (t.link || '/shop').trim(),
    })).filter((t) => t.label);
    try {
      await api.put('/admin/search-config', { popularSearches, trendingNow });
      toast.ok('Search bar updated ✦');
      load();
    } catch (er) {
      toast.err(errMsg(er));
    } finally {
      setBusy(false);
    }
  };

  if (!d) return <p>Loading…</p>;

  return (
    <>
      <div className="admin-head-row">
        <h1 className="page-title" style={{ margin: 0 }}>Search Bar Settings</h1>
      </div>
      <form onSubmit={save} style={{ display: 'grid', gap: '1.25rem', maxWidth: 820 }}>
        <div className="panel">
          <h3 style={{ marginBottom: '.65rem' }}>Popular Searches</h3>
          <div className="field" style={{ marginBottom: '.5rem' }}>
            <label htmlFor="adm-pop">Comma-separated search terms (max 12)</label>
            <input
              id="adm-pop"
              value={popularText}
              onChange={(e) => setPopularText(e.target.value)}
              placeholder="Pearl, Crystal, Rose gold, Silver, Gift"
            />
          </div>
          <div className="chip-row" style={{ marginTop: '.4rem' }}>
            {popularText.split(',').map((s) => s.trim()).filter(Boolean).slice(0, 12).map((t, i) => (
              <span key={`${t}-${i}`} className={`chip ${i === 0 ? 'on' : ''}`}>{t}</span>
            ))}
          </div>
        </div>

        <div className="panel">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '.9rem', gap: '.5rem', flexWrap: 'wrap' }}>
            <h3 style={{ margin: 0 }}>Trending Now (max 6)</h3>
            {trending.length < 6 && (
              <button
                type="button"
                className="btn btn-sm btn-ghost"
                onClick={() => setTrending((cur) => [...cur, { label: '', image: '', link: '/shop' }])}
              >
                + Add Trending Item
              </button>
            )}
          </div>

          <div style={{ display: 'grid', gap: '.9rem' }}>
            {trending.map((item, idx) => (
              <div key={idx} style={{ border: '1px solid var(--line)', borderRadius: 16, padding: '.85rem', background: 'var(--cream)', display: 'grid', gap: '.7rem' }}>
                <div className="row2">
                  <div className="field" style={{ margin: 0 }}>
                    <label>Name</label>
                    <input required value={item.label} onChange={(e) => setTrend(idx, 'label', e.target.value)} placeholder="Necklaces" />
                  </div>
                  <div className="field" style={{ margin: 0 }}>
                    <label>Link (/shop?category=... or URL)</label>
                    <input value={item.link} onChange={(e) => setTrend(idx, 'link', e.target.value)} placeholder="/shop?category=Necklaces" />
                  </div>
                </div>
                <div className="row2" style={{ alignItems: 'end' }}>
                  <div className="field" style={{ margin: 0 }}>
                    <label>Image URL (paste link)</label>
                    <input value={item.image} onChange={(e) => setTrend(idx, 'image', e.target.value)} placeholder="https://... or /images/cat-necklaces.webp" />
                  </div>
                  <div className="field" style={{ margin: 0 }}>
                    <label>Or upload image</label>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={(e) => uploadSingleImage(e.target.files?.[0], toast, setBusy, (u) => setTrend(idx, 'image', u))}
                    />
                  </div>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  {item.image ? (
                    <img src={img(item.image)} alt="" style={{ width: 54, height: 54, objectFit: 'cover', borderRadius: 12, border: '1px solid var(--line)' }} />
                  ) : (
                    <small style={{ color: 'var(--ink-soft)' }}>No image set (shows gradient icon)</small>
                  )}
                  <button
                    type="button"
                    className="rm"
                    onClick={() => setTrending((cur) => cur.filter((_, k) => k !== idx))}
                  >
                    Remove
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div>
          <button className="btn" type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save Search Settings'}</button>
        </div>
      </form>
    </>
  );
}

function uploadSingleImage(file, toast, setBusy, onUrl) {
  if (!file) return;
  const fd = new FormData();
  fd.append('images', file);
  setBusy(true);
  api.post('/admin/upload', fd, { headers: { 'Content-Type': 'multipart/form-data' } })
    .then((r) => { if (r.data.urls?.[0]) onUrl(r.data.urls[0]); toast.ok('Image uploaded'); })
    .catch((er) => toast.err(errMsg(er)))
    .finally(() => setBusy(false));
}

function StoryForm({ item, onClose, onSaved }) {
  const [f, setF] = useState(item);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const on = (k) => (e) => setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });
  const save = async (e) => {
    e.preventDefault(); setBusy(true);
    const body = { name: f.name, city: f.city, quote: f.quote, photo: f.photo, rating: Number(f.rating || 5), isActive: Boolean(f.isActive) };
    try { f._id ? await api.put(`/admin/stories/${f._id}`, body) : await api.post('/admin/stories', body); toast.ok('Story saved ✦'); onSaved(); }
    catch (er) { toast.err(errMsg(er)); setBusy(false); }
  };
  return (
    <Modal onClose={onClose}>
      <h2 style={{ marginBottom: '1rem' }}>{f._id ? 'Edit' : 'Add'} Glam Story</h2>
      <form onSubmit={save}>
        <div className="row2">
          <div className="field"><label htmlFor="st-n">Customer Name</label><input id="st-n" required value={f.name} onChange={on('name')} placeholder="Ananya S." /></div>
          <div className="field"><label htmlFor="st-c">City</label><input id="st-c" required value={f.city} onChange={on('city')} placeholder="Mumbai" /></div>
        </div>
        <div className="field"><label htmlFor="st-q">Quote / Review</label><textarea id="st-q" rows={3} required value={f.quote} onChange={on('quote')} placeholder="What they loved about Glamarc…" /></div>
        <div className="row2">
          <div className="field"><label htmlFor="st-r">Rating</label><select id="st-r" value={f.rating} onChange={on('rating')}>{[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n} ★</option>)}</select></div>
          <div className="field"><label htmlFor="st-u">Image URL (paste link)</label><input id="st-u" required value={f.photo} onChange={on('photo')} placeholder="https://..." /></div>
        </div>
        <div className="field">
          <label htmlFor="st-f">Or upload image (JPG/PNG/WEBP)</label>
          <input id="st-f" type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => uploadSingleImage(e.target.files?.[0], toast, setBusy, (u) => setF((s) => ({ ...s, photo: u })))} />
          {f.photo && <img src={img(f.photo)} alt="" style={{ width: 72, height: 72, objectFit: 'cover', borderRadius: 10, marginTop: '.4rem', border: '1px solid var(--line)' }} />}
        </div>
        <label style={{ display: 'flex', gap: '.5rem', alignItems: 'center', marginBottom: '1rem' }}>
          <input type="checkbox" checked={f.isActive} onChange={on('isActive')} /> Visible on homepage
        </label>
        <div style={{ display: 'flex', gap: '.6rem', justifyContent: 'flex-end' }}>
          <button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button>
          <button className="btn" disabled={busy}>{busy ? 'Saving…' : 'Save Story'}</button>
        </div>
      </form>
    </Modal>
  );
}

function InstaForm({ item, onClose, onSaved }) {
  const [f, setF] = useState(item);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const on = (k) => (e) => setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });
  const save = async (e) => {
    e.preventDefault(); setBusy(true);
    const body = { link: f.link, image: f.image, caption: f.caption || 'Glamarc on Instagram', isActive: Boolean(f.isActive) };
    try { f._id ? await api.put(`/admin/insta/${f._id}`, body) : await api.post('/admin/insta', body); toast.ok('Insta post saved ✦'); onSaved(); }
    catch (er) { toast.err(errMsg(er)); setBusy(false); }
  };
  return (
    <Modal onClose={onClose}>
      <h2 style={{ marginBottom: '1rem' }}>{f._id ? 'Edit' : 'Add'} Instagram Post</h2>
      <form onSubmit={save}>
        <div className="field"><label htmlFor="ig-l">Instagram Link (post or profile URL)</label><input id="ig-l" type="url" required value={f.link} onChange={on('link')} placeholder="https://www.instagram.com/p/..." /></div>
        <div className="field"><label htmlFor="ig-i">Image URL (paste link)</label><input id="ig-i" required value={f.image} onChange={on('image')} placeholder="https://..." /></div>
        <div className="field">
          <label htmlFor="ig-f">Or upload image (JPG/PNG/WEBP)</label>
          <input id="ig-f" type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => uploadSingleImage(e.target.files?.[0], toast, setBusy, (u) => setF((s) => ({ ...s, image: u })))} />
          {f.image && <img src={img(f.image)} alt="" style={{ width: 72, height: 72, objectFit: 'cover', borderRadius: 10, marginTop: '.4rem', border: '1px solid var(--line)' }} />}
        </div>
        <div className="field"><label htmlFor="ig-c">Caption / Alt text</label><input id="ig-c" value={f.caption} onChange={on('caption')} placeholder="Glamarc diamond earrings" /></div>
        <label style={{ display: 'flex', gap: '.5rem', alignItems: 'center', marginBottom: '1rem' }}>
          <input type="checkbox" checked={f.isActive} onChange={on('isActive')} /> Visible on homepage
        </label>
        <div style={{ display: 'flex', gap: '.6rem', justifyContent: 'flex-end' }}>
          <button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button>
          <button className="btn" disabled={busy}>{busy ? 'Saving…' : 'Save Post'}</button>
        </div>
      </form>
    </Modal>
  );
}
