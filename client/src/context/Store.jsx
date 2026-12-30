import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { api, errMsg } from '../lib/api';
import { sound } from '../lib/sound';

/* ---------------- Toasts ---------------- */
const ToastCtx = createContext(null);
export const useToast = () => useContext(ToastCtx);

export function ToastProvider({ children }) {
  const [list, setList] = useState([]);
  const push = useCallback((message, type = 'ok') => {
    const id = Math.random().toString(36).slice(2);
    setList((l) => [...l.slice(-3), { id, message, type }]);
    if (type === 'err') sound.error();
    setTimeout(() => setList((l) => l.filter((t) => t.id !== id)), 3600);
  }, []);
  const value = useMemo(() => ({ ok: (m) => push(m, 'ok'), err: (m) => push(m, 'err'), push }), [push]);
  return (
    <ToastCtx.Provider value={value}>
      {children}
      <div className="toasts" role="status" aria-live="polite">
        {list.map((t) => (
          <div key={t.id} className={`toast ${t.type}`}>
            <span>{t.type === 'ok' ? '✦' : '!'}</span> {t.message}
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}

/* ---------------- Auth ---------------- */
const AuthCtx = createContext(null);
export const useAuth = () => useContext(AuthCtx);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    api.get('/auth/me').then((r) => setUser(r.data.user)).catch(() => {}).finally(() => setReady(true));
  }, []);

  const login = async (email, password) => { const r = await api.post('/auth/login', { email, password }); setUser(r.data.user); return r.data.user; };
  const sendOtp = async (email, purpose = 'login') => (await api.post('/auth/otp/send', { email, purpose })).data;
  const verifyOtp = async (body) => { const r = await api.post('/auth/otp/verify', body); setUser(r.data.user); return r.data.user; };
  const register = async (body) => { const r = await api.post('/auth/register', body); setUser(r.data.user); return r.data.user; };
  const logout = async () => { await api.post('/auth/logout').catch(() => {}); setUser(null); };
  const value = useMemo(() => ({ user, setUser, ready, login, sendOtp, verifyOtp, register, logout, isAdmin: user?.role === 'admin' }), [user, ready]);
  return <AuthCtx.Provider value={value}>{children}</AuthCtx.Provider>;
}

/* ---------------- Cart + Wishlist ---------------- */
const CartCtx = createContext(null);
export const useCart = () => useContext(CartCtx);

const slim = (p) => ({ _id: p._id, name: p.name, slug: p.slug, price: p.price, mrp: p.mrp, images: p.images, stock: p.stock, category: p.category });
const load = () => {
  try {
    const raw = JSON.parse(localStorage.getItem('glam_cart') || '[]');
    return Array.isArray(raw) ? raw.filter((i) => i?.product?._id && Number(i.qty) > 0) : [];
  } catch {
    return [];
  }
};

export function CartProvider({ children }) {
  const { user } = useAuth();
  const toast = useToast();
  const [items, setItems] = useState(load); // [{ product, qty }]
  const [open, setOpen] = useState(false);
  const [wish, setWish] = useState([]); // product ids
  const merged = useRef(null);

  useEffect(() => { try { localStorage.setItem('glam_cart', JSON.stringify(items)); } catch { /* ignore */ } }, [items]);

  // on login: merge guest cart with server cart, then load wishlist
  useEffect(() => {
    if (!user) { merged.current = null; setWish([]); return; }
    if (merged.current === user._id) return;
    merged.current = user._id;
    (async () => {
      try {
        const [c, w] = await Promise.all([api.get('/cart'), api.get('/wishlist')]);
        setWish(w.data.wishlist.map((p) => p._id));
        setItems((local) => {
          const map = new Map(c.data.items.map((i) => [i.product._id, { product: slim(i.product), qty: i.qty }]));
          local.forEach((l) => map.set(l.product._id, { product: l.product, qty: Math.min(10, Math.max(l.qty, map.get(l.product._id)?.qty || 0)) }));
          return [...map.values()];
        });
      } catch { /* offline: keep local */ }
    })();
  }, [user]);

  // push cart to server (debounced) for logged-in users
  useEffect(() => {
    if (!user || merged.current !== user._id) return;
    const t = setTimeout(() => api.put('/cart', { items: items.map((i) => ({ productId: i.product._id, qty: i.qty })) }).catch(() => {}), 700);
    return () => clearTimeout(t);
  }, [items, user]);

  // refresh prices/stock snapshot
  const refresh = useCallback(async () => {
    if (!items.length) return;
    try {
      const r = await api.get('/products', { params: { ids: items.map((i) => i.product._id).join(','), limit: 48 } });
      const fresh = new Map(r.data.items.map((p) => [p._id, p]));
      setItems((cur) => cur.filter((i) => fresh.has(i.product._id) && fresh.get(i.product._id).stock > 0).map((i) => ({ product: slim(fresh.get(i.product._id)), qty: Math.min(i.qty, fresh.get(i.product._id).stock, 10) })));
    } catch { /* ignore */ }
  }, [items]);

  const add = (product, qty = 1, { openDrawer = true } = {}) => {
    if (product.stock < 1) { toast.err('Sorry, this one is out of stock'); return; }
    setItems((cur) => {
      const found = cur.find((i) => i.product._id === product._id);
      if (found) return cur.map((i) => (i === found ? { ...i, product: slim(product), qty: Math.min(10, product.stock, i.qty + qty) } : i));
      return [...cur, { product: slim(product), qty: Math.min(qty, product.stock, 10) }];
    });
    sound.sparkle();
    if (openDrawer) setOpen(true);
  };
  const setQty = (id, qty) => setItems((cur) => cur.map((i) => (i.product._id === id ? { ...i, qty: Math.max(1, Math.min(10, i.product.stock, qty)) } : i)));
  const remove = (id) => { sound.pop(); setItems((cur) => cur.filter((i) => i.product._id !== id)); };
  const clear = () => setItems([]);

  const toggleWish = async (product) => {
    if (!user) { toast.err('Please login to save favourites'); return false; }
    try {
      const r = await api.post(`/wishlist/${product._id}`);
      setWish(r.data.wishlist);
      r.data.added ? sound.sparkle() : sound.pop();
      toast.ok(r.data.added ? 'Added to wishlist ♡' : 'Removed from wishlist');
    } catch (e) { toast.err(errMsg(e)); }
  };

  const count = items.reduce((s, i) => s + i.qty, 0);
  const subtotal = items.reduce((s, i) => s + i.qty * i.product.price, 0);
  const value = { items, count, subtotal, add, setQty, remove, clear, refresh, open, setOpen, wish, toggleWish };
  return <CartCtx.Provider value={value}>{children}</CartCtx.Provider>;
}

/* ---------------- Store config (shipping rules etc) ---------------- */
const CfgCtx = createContext({ freeShippingMin: 999, shippingFee: 79, codEnabled: true, razorpayEnabled: false });
export const useConfig = () => useContext(CfgCtx);
export function ConfigProvider({ children }) {
  const [cfg, setCfg] = useState({ freeShippingMin: 999, shippingFee: 79, codEnabled: true, razorpayEnabled: false });
  useEffect(() => {
    api.get('/payments/config')
      .then((r) => { if (r.data && typeof r.data.freeShippingMin === 'number') setCfg(r.data); })
      .catch(() => {});
  }, []);
  return <CfgCtx.Provider value={cfg}>{children}</CfgCtx.Provider>;
}
