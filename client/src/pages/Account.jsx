import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { api, errMsg, img, inr } from '../lib/api';
import { useAuth, useCart, useToast } from '../context/Store';
import { useTitle } from '../components/Common';
import ProductCard from '../components/ProductCard';

export default function Account() {
  useTitle('My Account');
  const { user, setUser, logout } = useAuth();
  const [sp, setSp] = useSearchParams();
  const tab = sp.get('tab') || 'profile';
  const nav = useNavigate();
  const T = [['profile', 'Profile'], ['orders', 'My Orders'], ['wishlist', 'Wishlist'], ['addresses', 'Addresses']];
  return (
    <div className="page container">
      <h1 className="page-title">Hello, {user.name.split(' ')[0]} ✦</h1>
      <div className="tabs">
        {T.map(([k, l]) => <button key={k} className={`chip ${tab === k ? 'on' : ''}`} onClick={() => setSp({ tab: k })}>{l}</button>)}
        {user.role === 'admin' && <Link className="chip" to="/admin">Admin Dashboard</Link>}
        <button className="chip" onClick={async () => { await logout(); nav('/'); }}>Logout</button>
      </div>
      {tab === 'profile' && <Profile />}
      {tab === 'orders' && <Orders />}
      {tab === 'wishlist' && <Wishlist />}
      {tab === 'addresses' && <Addresses user={user} setUser={setUser} />}
    </div>
  );
}

function Profile() {
  const { user, setUser } = useAuth();
  const toast = useToast();
  const [f, setF] = useState({ name: user.name, phone: user.phone || '' });
  const [pw, setPw] = useState({ currentPassword: '', newPassword: '' });
  const save = async (e) => { e.preventDefault(); try { const body = { name: f.name }; if (f.phone) body.phone = f.phone; const r = await api.put('/auth/profile', body); setUser(r.data.user); toast.ok('Profile updated'); } catch (er) { toast.err(errMsg(er)); } };
  const change = async (e) => { e.preventDefault(); try { await api.put('/auth/password', pw); setPw({ currentPassword: '', newPassword: '' }); toast.ok('Password changed'); } catch (er) { toast.err(errMsg(er)); } };
  return (
    <div className="row2" style={{ alignItems: 'start' }}>
      <form className="panel" onSubmit={save}><h3 style={{ marginBottom: '.8rem' }}>Your details</h3>
        <div className="field"><label>Email</label><input value={user.email} disabled /></div>
        <div className="field"><label htmlFor="pn">Name</label><input id="pn" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} required /></div>
        <div className="field"><label htmlFor="pp">Mobile</label><input id="pp" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} inputMode="numeric" maxLength={10} /></div>
        <button className="btn btn-sm">Save</button></form>
      <form className="panel" onSubmit={change}><h3 style={{ marginBottom: '.8rem' }}>Change password</h3>
        <div className="field"><label htmlFor="cp">Current password</label><input id="cp" type="password" autoComplete="current-password" value={pw.currentPassword} onChange={(e) => setPw({ ...pw, currentPassword: e.target.value })} required /></div>
        <div className="field"><label htmlFor="np">New password</label><input id="np" type="password" autoComplete="new-password" value={pw.newPassword} onChange={(e) => setPw({ ...pw, newPassword: e.target.value })} required /></div>
        <button className="btn btn-sm">Update password</button></form>
    </div>
  );
}

function Orders() {
  const [list, setList] = useState(null);
  const toast = useToast();
  const load = () => api.get('/orders/mine').then((r) => setList(r.data.orders)).catch(() => setList([]));
  useEffect(() => { load(); }, []);
  const cancel = async (id) => { if (!confirm('Cancel this order?')) return; try { await api.put(`/orders/${id}/cancel`); toast.ok('Order cancelled'); load(); } catch (e) { toast.err(errMsg(e)); } };
  if (!list) return <p>Loading…</p>;
  if (!list.length) return <div className="panel empty"><p>No orders yet.</p><Link className="btn" to="/shop">Start shopping</Link></div>;
  return (
    <div style={{ display: 'grid', gap: '1rem' }}>
      {list.map((o) => (
        <div className="panel" key={o._id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
          <div style={{ flex: 1, minWidth: 190, display: 'grid', gap: '.35rem' }}>
            <div><b>{o.orderNo}</b> <span className={`status ${o.status}`}>{o.status}</span> <span className={`status ${o.payment.status}`}>{o.paymentMethod === 'cod' ? 'COD' : o.payment.status}</span></div>
            <small style={{ color: 'var(--ink-soft)' }}>{new Date(o.createdAt).toLocaleString('en-IN')}</small>
            <b className="price-font" style={{ fontSize: '1.1rem', color: 'var(--navy)' }}>{inr(o.totalPrice)}</b>
            <div style={{ display: 'flex', gap: '.75rem', alignItems: 'center', marginTop: '.15rem' }}>
              <Link to={`/order/${o._id}`} style={{ color: 'var(--navy)', fontWeight: 600, fontSize: '.9rem', textDecoration: 'underline' }}>View</Link>
              {['pending', 'confirmed'].includes(o.status) && <button className="rm" onClick={() => cancel(o._id)}>Cancel</button>}
            </div>
          </div>
          <div style={{ display: 'flex', gap: '.5rem', justifyContent: 'flex-end', flexWrap: 'wrap', flexShrink: 0 }}>
            {o.items.slice(0, 3).map((i) => (
              <img key={i.name} src={img(i.image)} alt={i.name} title={i.name} style={{ width: 92, height: 92, objectFit: 'cover', background: 'var(--pink-light)', borderRadius: 14, border: '1px solid var(--line)' }} />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

function Wishlist() {
  const { wish } = useCart();
  const [items, setItems] = useState(null);
  useEffect(() => { api.get('/wishlist').then((r) => setItems(r.data.wishlist)).catch(() => setItems([])); }, [wish.length]);
  if (!items) return <p>Loading…</p>;
  if (!items.length) return <div className="panel empty"><p>Your wishlist is empty. Tap the ♡ on anything you love.</p><Link className="btn" to="/shop">Browse</Link></div>;
  return <div className="grid-p">{items.map((p, i) => <ProductCard key={p._id} p={p} index={i} />)}</div>;
}

function Addresses({ user, setUser }) {
  const toast = useToast();
  const del = async (id) => { try { const r = await api.delete(`/auth/addresses/${id}`); setUser(r.data.user); } catch (e) { toast.err(errMsg(e)); } };
  const mk = async (id) => { try { const r = await api.put(`/auth/addresses/${id}`, { isDefault: true }); setUser(r.data.user); toast.ok('Default address updated'); } catch (e) { toast.err(errMsg(e)); } };
  if (!user.addresses.length) return <div className="panel empty"><p>No saved addresses. You can save one while checking out.</p></div>;
  return (
    <div className="grid-p" style={{ gridTemplateColumns: 'repeat(auto-fill,minmax(280px,1fr))' }}>
      {user.addresses.map((a) => (
        <div className="panel" key={a._id}><b>{a.name}</b> {a.isDefault && <span className="status">Default</span>}<br /><small>{a.phone}</small><p style={{ margin: '.4rem 0' }}>{a.line1}{a.line2 ? `, ${a.line2}` : ''}, {a.city}, {a.state} - {a.pincode}</p>
          {!a.isDefault && <button className="rm" onClick={() => mk(a._id)}>Make default</button>} <button className="rm" onClick={() => del(a._id)}>Delete</button></div>
      ))}
    </div>
  );
}
