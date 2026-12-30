import { useEffect, useRef, useState } from 'react';
import { Link, Navigate, Route, Routes, useNavigate, useSearchParams } from 'react-router-dom';
import { AnimatePresence } from 'framer-motion';
import { api, errMsg, img, inr } from '../lib/api';
import { useAuth, useCart, useToast } from '../context/Store';
import { Icon, Modal, useTitle } from '../components/Common';
import ProductCard from '../components/ProductCard';

const VALID_TABS = new Set(['profile', 'orders', 'wishlist', 'addresses']);

const MENU_ITEMS = [
  { to: '/account/profile', label: 'Profile', icon: 'user' },
  { to: '/account/orders', label: 'My Orders', icon: 'box' },
  { to: '/account/wishlist', label: 'Wishlist', icon: 'heart' },
  { to: '/account/addresses', label: 'Addresses', icon: 'location' },
];

export default function Account() {
  const { user, setUser, logout } = useAuth();
  return (
    <Routes>
      <Route index element={<AccountMenu user={user} logout={logout} />} />
      <Route path="profile" element={<Profile />} />
      <Route path="orders" element={<AccountSub title="My Orders"><Orders /></AccountSub>} />
      <Route path="wishlist" element={<AccountSub title="Wishlist"><Wishlist /></AccountSub>} />
      <Route path="addresses" element={<AccountSub title="Addresses"><Addresses user={user} setUser={setUser} /></AccountSub>} />
      <Route path="*" element={<Navigate to="/account" replace />} />
    </Routes>
  );
}

function AccountMenu({ user, logout }) {
  useTitle('My Account');
  const [sp] = useSearchParams();
  const nav = useNavigate();
  const legacyTab = sp.get('tab');
  if (legacyTab && VALID_TABS.has(legacyTab)) {
    return <Navigate to={`/account/${legacyTab}`} replace />;
  }

  return (
    <div className="page container acc-menu-page">
      <header className="acc-head">
        <h1 className="page-title acc-greeting">Hello, {user.name.split(' ')[0]} ✦</h1>
        <p className="acc-email">{user.email}</p>
      </header>

      <nav className="acc-nav" aria-label="Account menu">
        <ul className="acc-list">
          {MENU_ITEMS.map(({ to, label, icon }) => (
            <li key={to}>
              <Link to={to} className="acc-row">
                <Icon n={icon} className="acc-ic" />
                <span className="acc-label">{label}</span>
                <Icon n="chev" className="acc-chev" />
              </Link>
            </li>
          ))}
        </ul>

        {user.role === 'admin' && (
          <ul className="acc-list acc-group-gap">
            <li>
              <Link to="/admin" className="acc-row acc-row-admin">
                <Icon n="shield" className="acc-ic" />
                <span className="acc-label">Admin Dashboard</span>
                <Icon n="chev" className="acc-chev" />
              </Link>
            </li>
          </ul>
        )}

        <ul className="acc-list acc-group-gap">
          <li>
            <button
              type="button"
              className="acc-row acc-row-danger"
              onClick={async () => { await logout(); nav('/'); }}
            >
              <Icon n="logout" className="acc-ic" />
              <span className="acc-label">Logout</span>
            </button>
          </li>
        </ul>
      </nav>
    </div>
  );
}

function AccountSub({ title, children }) {
  useTitle(title);
  return (
    <div className="page container">
      <Link to="/account" className="acc-back">
        <Icon n="chev" className="acc-back-ic" />
        <span>Account</span>
      </Link>
      <h1 className="page-title acc-sub-title">{title}</h1>
      {children}
    </div>
  );
}

const GENDER_LABELS = { female: 'Female', male: 'Male', prefer_not_to_say: 'Prefer not to say' };

const getInitials = (name = '') => {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return (parts[0] || 'G').slice(0, 2).toUpperCase();
};

const formatMemberSince = (iso) => {
  const d = iso ? new Date(iso) : null;
  if (!d || Number.isNaN(d.getTime())) return 'Member';
  return `Member since ${d.toLocaleString('en-IN', { month: 'long', year: 'numeric' })}`;
};

const formatDob = (val) => {
  if (!val) return '';
  const [y, m, d] = val.split('-').map(Number);
  if (!y || !m || !d) return val;
  return new Date(y, m - 1, d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
};

const getLoyaltyTier = (orders) => {
  const valid = (orders || []).filter((o) => o.status !== 'cancelled');
  const spent = valid.reduce((sum, o) => sum + Number(o.totalPrice || 0), 0);
  if (valid.length >= 5 || spent >= 7500) return 'Gold';
  if (valid.length >= 2 || spent >= 2500) return 'Silver';
  return 'Bronze';
};

const passwordStrength = (pw) => {
  if (!pw) return { score: 0, label: '' };
  let s = 0;
  if (pw.length >= 8) s += 1;
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) s += 1;
  if (/\d/.test(pw)) s += 1;
  if (/[^A-Za-z0-9]/.test(pw) || pw.length >= 12) s += 1;
  if (s <= 1) return { score: 1, label: 'Weak' };
  if (s <= 2) return { score: 2, label: 'Medium' };
  return { score: 3, label: 'Strong' };
};

function Profile() {
  useTitle('Your profile');
  const { user, setUser } = useAuth();
  const { wish } = useCart();
  const toast = useToast();
  const nav = useNavigate();
  const fileRef = useRef(null);
  const phoneRef = useRef(null);

  const [orders, setOrders] = useState(null);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [pwOpen, setPwOpen] = useState(false);
  const [delOpen, setDelOpen] = useState(false);
  const [f, setF] = useState({ name: user.name, phone: user.phone || '', gender: user.gender || '', dob: user.dob || '' });

  useEffect(() => {
    api.get('/orders/mine').then((r) => setOrders(r.data.orders)).catch(() => setOrders([]));
  }, []);

  const startEdit = (focusPhone = false) => {
    setF({ name: user.name, phone: user.phone || '', gender: user.gender || '', dob: user.dob || '' });
    setEditing(true);
    if (focusPhone) setTimeout(() => phoneRef.current?.focus(), 0);
  };

  const save = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const r = await api.put('/auth/profile', { name: f.name, phone: f.phone, gender: f.gender, dob: f.dob });
      setUser(r.data.user);
      setEditing(false);
      toast.ok('Profile updated');
    } catch (er) {
      toast.err(errMsg(er));
    } finally {
      setSaving(false);
    }
  };

  const onAvatarPick = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      toast.err('Choose a JPG, PNG or WEBP image');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.err('Image must be under 5 MB');
      return;
    }
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('avatar', file);
      const r = await api.post('/auth/avatar', fd);
      setUser(r.data.user);
      toast.ok('Profile photo updated');
    } catch (er) {
      toast.err(errMsg(er));
    } finally {
      setUploading(false);
    }
  };

  const tier = getLoyaltyTier(orders);
  const orderCount = orders === null ? '—' : orders.length;

  return (
    <div className="page container prof-page">
      <header className="prof-topbar">
        <Link to="/account" className="prof-back-btn" aria-label="Back to account menu">
          <Icon n="chev" className="acc-back-ic" />
        </Link>
        <h1 className="prof-title">Your profile</h1>
      </header>

      <section className="prof-hero" aria-label="Profile summary">
        <div className="prof-identity">
          <div className="prof-avatar-wrap">
            {user.avatar ? (
              <img src={img(user.avatar)} alt={user.name} className="prof-avatar prof-avatar-img" />
            ) : (
              <div className="prof-avatar" aria-hidden="true">{getInitials(user.name)}</div>
            )}
            <button
              type="button"
              className="prof-cam"
              onClick={() => fileRef.current?.click()}
              disabled={uploading}
              aria-label={user.avatar ? 'Change profile photo' : 'Upload profile photo'}
            >
              <Icon n="camera" />
            </button>
            <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={onAvatarPick} />
          </div>
          <div className="prof-id-text">
            <h2 className="prof-name">{user.name}</h2>
            <p className="prof-since">{formatMemberSince(user.createdAt)}</p>
          </div>
        </div>

        <div className="prof-stats">
          <Link to="/account/orders" className="prof-stat">
            <span className="prof-stat-val">{orderCount}</span>
            <span className="prof-stat-lbl">Orders</span>
          </Link>
          <Link to="/account/wishlist" className="prof-stat">
            <span className="prof-stat-val">{wish.length}</span>
            <span className="prof-stat-lbl">Wishlist</span>
          </Link>
          <div className="prof-stat">
            <span className={`prof-stat-val prof-tier-${tier.toLowerCase()}`}>{tier}</span>
            <span className="prof-stat-lbl">Loyalty</span>
          </div>
        </div>
      </section>

      <section className="prof-card" aria-labelledby="prof-details-h">
        <div className="prof-card-head">
          <h3 id="prof-details-h">Your details</h3>
          {editing ? (
            <button type="button" className="prof-edit-btn" onClick={() => setEditing(false)}>Cancel</button>
          ) : (
            <button type="button" className="prof-edit-btn" onClick={() => startEdit(false)}>Edit</button>
          )}
        </div>

        {editing ? (
          <form className="prof-form" onSubmit={save}>
            <div className="field">
              <label htmlFor="pe">Email</label>
              <div className="prof-input-verified">
                <input id="pe" value={user.email} disabled />
                {user.emailVerified && <Icon n="checkCircle" className="prof-verified-ic" aria-label="Verified" />}
              </div>
            </div>
            <div className="field">
              <label htmlFor="pn">Name</label>
              <input id="pn" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} minLength={2} maxLength={80} required />
            </div>
            <div className="field">
              <label htmlFor="pp">Mobile</label>
              <input ref={phoneRef} id="pp" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value.replace(/\D/g, '').slice(0, 10) })} inputMode="numeric" maxLength={10} placeholder="10-digit mobile number" />
            </div>
            <div className="prof-2col">
              <div className="field">
                <label htmlFor="pg">Gender</label>
                <select id="pg" value={f.gender} onChange={(e) => setF({ ...f, gender: e.target.value })}>
                  <option value="">Select</option>
                  <option value="female">Female</option>
                  <option value="male">Male</option>
                  <option value="prefer_not_to_say">Prefer not to say</option>
                </select>
              </div>
              <div className="field">
                <label htmlFor="pd">Date of birth</label>
                <input id="pd" type="date" value={f.dob} max={new Date().toISOString().slice(0, 10)} onChange={(e) => setF({ ...f, dob: e.target.value })} />
              </div>
            </div>
            <button className="btn btn-sm prof-save-btn" type="submit" disabled={saving}>{saving ? 'Saving…' : 'Save'}</button>
          </form>
        ) : (
          <dl className="prof-dl">
            <div className="prof-dl-row">
              <dt>Email</dt>
              <dd className="prof-dd-inline">
                <span>{user.email}</span>
                {user.emailVerified && <Icon n="checkCircle" className="prof-verified-ic" aria-label="Verified" />}
              </dd>
            </div>
            <div className="prof-dl-row">
              <dt>Name</dt>
              <dd>{user.name}</dd>
            </div>
            <div className="prof-dl-row">
              <dt>Mobile</dt>
              <dd className="prof-dd-inline">
                {user.phone ? (
                  <span>{user.phone}</span>
                ) : (
                  <>
                    <span className="prof-muted">Not added</span>
                    <button type="button" className="prof-verify-link" onClick={() => startEdit(true)}>Verify</button>
                  </>
                )}
              </dd>
            </div>
            <div className="prof-2col prof-dl-split">
              <div className="prof-dl-cell">
                <dt>Gender</dt>
                <dd>{GENDER_LABELS[user.gender] || <span className="prof-muted">Not added</span>}</dd>
              </div>
              <div className="prof-dl-cell">
                <dt>Date of birth</dt>
                <dd>{user.dob ? formatDob(user.dob) : <span className="prof-muted">Not added</span>}</dd>
              </div>
            </div>
          </dl>
        )}
      </section>

      <button type="button" className="prof-setting-row" onClick={() => setPwOpen(true)}>
        <Icon n="lock" className="acc-ic" />
        <span className="acc-label">Change password</span>
        <Icon n="chev" className="acc-chev" />
      </button>

      <section className="prof-danger" aria-label="Danger zone">
        <div className="prof-danger-lbl">DANGER ZONE</div>
        <button type="button" className="prof-danger-row" onClick={() => setDelOpen(true)}>
          Delete account
        </button>
      </section>

      <AnimatePresence>
        {pwOpen && <PasswordModal onClose={() => setPwOpen(false)} />}
        {delOpen && (
          <DeleteAccountModal
            isAdmin={user.role === 'admin'}
            onClose={() => setDelOpen(false)}
            onDeleted={() => { setUser(null); nav('/'); }}
          />
        )}
      </AnimatePresence>
    </div>
  );
}

function PasswordModal({ onClose }) {
  const toast = useToast();
  const [pw, setPw] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' });
  const [showNew, setShowNew] = useState(false);
  const [busy, setBusy] = useState(false);
  const strength = passwordStrength(pw.newPassword);
  const mismatch = pw.confirmPassword && pw.newPassword !== pw.confirmPassword;

  const submit = async (e) => {
    e.preventDefault();
    if (pw.newPassword !== pw.confirmPassword) {
      toast.err('Passwords do not match');
      return;
    }
    setBusy(true);
    try {
      await api.put('/auth/password', { currentPassword: pw.currentPassword, newPassword: pw.newPassword });
      toast.ok('Password changed');
      onClose();
    } catch (er) {
      toast.err(errMsg(er));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal onClose={onClose}>
      <div className="prof-modal-head">
        <h3>Change password</h3>
        <button type="button" className="icon-btn" onClick={onClose} aria-label="Close"><Icon n="close" /></button>
      </div>
      <form className="prof-form" onSubmit={submit}>
        <div className="field">
          <label htmlFor="cp">Current password</label>
          <input id="cp" type="password" autoComplete="current-password" value={pw.currentPassword} onChange={(e) => setPw({ ...pw, currentPassword: e.target.value })} required />
        </div>
        <div className="field">
          <label htmlFor="np">New password</label>
          <div className="prof-pw-wrap">
            <input id="np" type={showNew ? 'text' : 'password'} autoComplete="new-password" value={pw.newPassword} onChange={(e) => setPw({ ...pw, newPassword: e.target.value })} required />
            <button type="button" className="prof-eye-btn" onClick={() => setShowNew((s) => !s)} aria-label={showNew ? 'Hide password' : 'Show password'}>
              <Icon n={showNew ? 'eyeOff' : 'eye'} />
            </button>
          </div>
          {pw.newPassword && (
            <div className="prof-strength" aria-live="polite">
              <div className="prof-strength-bars">
                {[1, 2, 3].map((n) => (
                  <span key={n} className={strength.score >= n ? `on s${strength.score}` : ''} />
                ))}
              </div>
              <span className={`prof-strength-lbl s${strength.score}`}>{strength.label}</span>
            </div>
          )}
        </div>
        <div className="field">
          <label htmlFor="cnp">Confirm new password</label>
          <input id="cnp" type="password" autoComplete="new-password" value={pw.confirmPassword} onChange={(e) => setPw({ ...pw, confirmPassword: e.target.value })} required />
          {mismatch && <small className="prof-err">Passwords do not match</small>}
        </div>
        <button className="btn btn-sm prof-save-btn" type="submit" disabled={busy || Boolean(mismatch)}>
          {busy ? 'Updating…' : 'Update password'}
        </button>
      </form>
    </Modal>
  );
}

function DeleteAccountModal({ isAdmin, onClose, onDeleted }) {
  const toast = useToast();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);

  const remove = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api.delete('/auth/account', { data: { confirm: text } });
      toast.ok('Account deleted');
      onDeleted();
    } catch (er) {
      toast.err(errMsg(er));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal onClose={onClose}>
      <div className="prof-modal-head">
        <h3>Delete account</h3>
        <button type="button" className="icon-btn" onClick={onClose} aria-label="Close"><Icon n="close" /></button>
      </div>
      {isAdmin ? (
        <p className="prof-muted" style={{ margin: '.4rem 0 0' }}>Admin accounts cannot be deleted from the profile page.</p>
      ) : (
        <form className="prof-form" onSubmit={remove}>
          <p className="prof-muted" style={{ margin: 0, fontSize: '.9rem' }}>
            This permanently deletes your profile, saved addresses, and wishlist. Type <b>DELETE</b> to confirm.
          </p>
          <div className="field">
            <label htmlFor="del-c">Confirmation</label>
            <input id="del-c" value={text} onChange={(e) => setText(e.target.value)} placeholder="Type DELETE" autoComplete="off" required />
          </div>
          <button className="btn btn-sm prof-del-confirm" type="submit" disabled={busy || text !== 'DELETE'}>
            {busy ? 'Deleting…' : 'Permanently delete'}
          </button>
        </form>
      )}
    </Modal>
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
