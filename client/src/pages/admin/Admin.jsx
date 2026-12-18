import { useCallback, useEffect, useState } from 'react';
import { Link, NavLink, Route, Routes } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { api, CATEGORIES, errMsg, img, inr } from '../../lib/api';
import { useAuth, useToast } from '../../context/Store';
import { Modal, useTitle } from '../../components/Common';

export default function Admin() {
  useTitle('Admin Dashboard');
  const { logout } = useAuth();
  return (
    <div className="admin">
      <aside className="admin-side">
        <Link to="/"><img src="/images/logo.png" alt="Glamarc" /></Link>
        {[['', 'Dashboard'], ['products', 'Products'], ['orders', 'Orders'], ['coupons', 'Coupons'], ['users', 'Customers'], ['messages', 'Messages'], ['subscribers', 'Glam Club']].map(([p, l]) => <NavLink key={p} end={p === ''} to={`/admin/${p}`}>{l}</NavLink>)}
        <div className="admin-spacer" />
        <Link to="/">← View store</Link>
        <button style={{ textAlign: 'left', padding: '.7rem 1rem' }} onClick={logout}>Logout</button>
      </aside>
      <main className="admin-main">
        <Routes>
          <Route index element={<Dashboard />} />
          <Route path="products" element={<Products />} />
          <Route path="orders" element={<Orders />} />
          <Route path="coupons" element={<Coupons />} />
          <Route path="users" element={<Users />} />
          <Route path="messages" element={<Messages />} />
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

const emptyP = { name: '', description: '', category: 'Earrings', price: '', mrp: '', stock: 10, badge: '', material: '', tags: '', images: [], isFeatured: false, isBestSeller: false, isActive: true };

function Products() {
  const [d, load] = useLoad('/admin/products?limit=48');
  const [edit, setEdit] = useState(null);
  const toast = useToast();
  const del = async (p) => { if (!confirm(`Delete "${p.name}"?`)) return; try { await api.delete(`/admin/products/${p._id}`); toast.ok('Deleted'); load(); } catch (e) { toast.err(errMsg(e)); } };
  return (
    <>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '.8rem' }}><h1 className="page-title">Products</h1><button className="btn" onClick={() => setEdit({ ...emptyP })}>+ Add product</button></div>
      <div className="tbl-wrap"><table><thead><tr><th /><th>Name</th><th>Category</th><th>Price</th><th>Stock</th><th>Status</th><th /></tr></thead>
        <tbody>{(d?.items || []).map((p) => (
          <tr key={p._id}><td><img src={img(p.images?.[0])} alt={p.name} /></td><td>{p.name}</td><td>{p.category}</td><td>{inr(p.price)} <s style={{ color: 'var(--ink-soft)' }}>{inr(p.mrp)}</s></td><td style={{ color: p.stock < 6 ? '#c0143c' : undefined }}>{p.stock}</td><td><span className={`status ${p.isActive ? 'paid' : 'cancelled'}`}>{p.isActive ? 'active' : 'hidden'}</span></td>
            <td><button className="rm" onClick={() => setEdit({ ...p, tags: (p.tags || []).join(', ') })}>Edit</button> · <button className="rm" onClick={() => del(p)}>Delete</button></td></tr>))}</tbody></table></div>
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
    const body = { name: f.name, description: f.description, category: f.category, price: Number(f.price), mrp: Number(f.mrp), stock: Number(f.stock), badge: f.badge, material: f.material, images: f.images, isFeatured: f.isFeatured, isBestSeller: f.isBestSeller, isActive: f.isActive, tags: String(f.tags || '').split(',').map((t) => t.trim()).filter(Boolean) };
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
          <div className="field"><label>Badge</label><select value={f.badge} onChange={on('badge')}>{['', 'Hot', 'New', 'Trending', 'Limited'].map((b) => <option key={b} value={b}>{b || 'None'}</option>)}</select></div>
          <div className="field"><label>Material</label><input value={f.material} onChange={on('material')} /></div>
        </div>
        <div className="field"><label>Tags (comma separated)</label><input value={f.tags} onChange={on('tags')} /></div>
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
  return (
    <>
      <h1 className="page-title">Orders</h1>
      <div className="tabs"><button className={`chip ${!status ? 'on' : ''}`} onClick={() => setStatus('')}>All</button>{STATUSES.map((s) => <button key={s} className={`chip ${status === s ? 'on' : ''}`} onClick={() => setStatus(s)}>{s}</button>)}</div>
      <div className="tbl-wrap"><table><thead><tr><th>Order</th><th>Customer</th><th>Total</th><th>Payment</th><th>Status</th><th /></tr></thead>
        <tbody>{(d?.orders || []).map((o) => (
          <tr key={o._id}><td><b>{o.orderNo}</b><br /><small>{new Date(o.createdAt).toLocaleString('en-IN')}</small></td><td>{o.user?.name}<br /><small>{o.user?.email}</small></td><td>{inr(o.totalPrice)}</td><td><span className={`status ${o.payment.status}`}>{o.paymentMethod === 'cod' ? 'COD' : o.payment.status}</span></td>
            <td><select value={o.status} onChange={(e) => change(o, e.target.value)} disabled={o.status === 'cancelled'} aria-label="Order status">{STATUSES.map((s) => <option key={s}>{s}</option>)}</select></td>
            <td><button className="rm" onClick={() => setOpen(o)}>Details</button></td></tr>))}</tbody></table></div>
      <AnimatePresence>{open && (
        <Modal onClose={() => setOpen(null)}><h3>{open.orderNo}</h3>
          <p style={{ color: 'var(--ink-soft)' }}>{open.shippingAddress.name} · {open.shippingAddress.phone}<br />{open.shippingAddress.line1}, {open.shippingAddress.line2 && `${open.shippingAddress.line2}, `}{open.shippingAddress.city}, {open.shippingAddress.state} - {open.shippingAddress.pincode}</p>
          {open.items.map((i) => <div className="sum-row" key={i.name}><span>{i.name} × {i.qty}</span><span>{inr(i.price * i.qty)}</span></div>)}
          <div className="sum-row total"><span>Total {open.couponCode && `(${open.couponCode})`}</span><span>{inr(open.totalPrice)}</span></div>
          {open.payment.razorpayPaymentId && <small>Razorpay payment: {open.payment.razorpayPaymentId}</small>}
        </Modal>)}</AnimatePresence>
    </>
  );
}

function Coupons() {
  const [d, load] = useLoad('/admin/coupons');
  const toast = useToast();
  const [f, setF] = useState({ code: '', type: 'percent', value: 10, minOrder: 0, maxDiscount: 0, description: '' });
  const add = async (e) => { e.preventDefault(); try { await api.post('/admin/coupons', { ...f, value: Number(f.value), minOrder: Number(f.minOrder), maxDiscount: Number(f.maxDiscount) }); toast.ok('Coupon created'); setF({ ...f, code: '' }); load(); } catch (er) { toast.err(errMsg(er)); } };
  const toggle = async (c) => { await api.put(`/admin/coupons/${c._id}`, { isActive: !c.isActive }).catch(() => {}); load(); };
  const del = async (c) => { if (confirm(`Delete ${c.code}?`)) { await api.delete(`/admin/coupons/${c._id}`).catch(() => {}); load(); } };
  return (
    <>
      <h1 className="page-title">Coupons</h1>
      <form className="panel" onSubmit={add} style={{ marginBottom: '1rem' }}>
        <div className="row3"><div className="field"><label>Code</label><input required value={f.code} onChange={(e) => setF({ ...f, code: e.target.value.toUpperCase() })} /></div>
          <div className="field"><label>Type</label><select value={f.type} onChange={(e) => setF({ ...f, type: e.target.value })}><option value="percent">Percent %</option><option value="flat">Flat ₹</option></select></div>
          <div className="field"><label>Value</label><input type="number" min="1" required value={f.value} onChange={(e) => setF({ ...f, value: e.target.value })} /></div></div>
        <div className="row3"><div className="field"><label>Min order ₹</label><input type="number" min="0" value={f.minOrder} onChange={(e) => setF({ ...f, minOrder: e.target.value })} /></div>
          <div className="field"><label>Max discount ₹ (0 = none)</label><input type="number" min="0" value={f.maxDiscount} onChange={(e) => setF({ ...f, maxDiscount: e.target.value })} /></div>
          <div className="field"><label>Description</label><input value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></div></div>
        <button className="btn btn-sm">Create coupon</button>
      </form>
      <div className="tbl-wrap"><table><thead><tr><th>Code</th><th>Offer</th><th>Min order</th><th>Used</th><th>Active</th><th /></tr></thead>
        <tbody>{(d?.coupons || []).map((c) => <tr key={c._id}><td><b>{c.code}</b></td><td>{c.type === 'percent' ? `${c.value}%${c.maxDiscount ? ` (max ${inr(c.maxDiscount)})` : ''}` : inr(c.value)}</td><td>{inr(c.minOrder)}</td><td>{c.usedCount}</td><td><input type="checkbox" checked={c.isActive} onChange={() => toggle(c)} aria-label="Active" /></td><td><button className="rm" onClick={() => del(c)}>Delete</button></td></tr>)}</tbody></table></div>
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
        <tbody>{(d?.users || []).map((u) => <tr key={u._id}><td>{u.name}</td><td>{u.email}</td><td>{u.role}</td><td>{new Date(u.createdAt).toLocaleDateString('en-IN')}</td><td><input type="checkbox" checked={u.isActive} disabled={u.role === 'admin'} onChange={() => toggle(u)} aria-label="Active" /></td></tr>)}</tbody></table></div>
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
                <td><b>{m.name}</b><br /><small>{m.email}{m.phone ? ` · ${m.phone}` : ''}</small></td>
                <td style={{ maxWidth: 340 }}><b>{m.subject}</b><div style={{ color: 'var(--ink-soft)', whiteSpace: 'pre-wrap' }}>{m.message}</div></td>
                <td>{m.orderNo || '—'}</td>
                <td>
                  <select value={m.status} onChange={(e) => setStatus(m._id, e.target.value)} aria-label="Message status">
                    {['new', 'read', 'resolved'].map((s) => <option key={s} value={s}>{s}</option>)}
                  </select>
                </td>
                <td>{new Date(m.createdAt).toLocaleDateString('en-IN')}</td>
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
      <div className="tbl-wrap"><table><thead><tr><th>Email</th><th>Joined</th></tr></thead><tbody>{(d?.subscribers || []).map((s) => <tr key={s._id}><td>{s.email}</td><td>{new Date(s.createdAt).toLocaleDateString('en-IN')}</td></tr>)}</tbody></table></div>
    </>
  );
}
