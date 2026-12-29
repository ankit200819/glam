import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { AnimatePresence } from 'framer-motion';
import { api, errMsg, img, inr, loadRazorpay } from '../lib/api';
import { useAuth, useCart, useConfig, useToast } from '../context/Store';
import { sound } from '../lib/sound';
import { Icon, Modal, useTitle } from '../components/Common';

function useQuote(items, code) {
  const [q, setQ] = useState(null);
  const [err, setErr] = useState('');
  const key = JSON.stringify(items.map((i) => [i.product._id, i.qty])) + '|' + code;
  useEffect(() => {
    if (!items.length) { setQ(null); return; }
    let live = true;
    const lineItems = items.map((i) => ({ productId: i.product._id, qty: i.qty }));
    const req = code
      ? api.post('/coupons/validate', { items: lineItems, couponCode: code })
      : api.post('/orders/quote', { items: lineItems });
    req
      .then((r) => { if (live) { setQ(r.data); setErr(''); } })
      .catch((e) => {
        if (!live) return;
        setErr(errMsg(e));
        // Still load base totals without the invalid coupon so checkout total remains visible
        api.post('/orders/quote', { items: lineItems })
          .then((r2) => { if (live) setQ(r2.data); })
          .catch(() => { if (live) setQ(null); });
      });
    return () => { live = false; };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return { q, err };
}

function Summary({ q, subtotal, coupon, setCoupon, err }) {
  const [txt, setTxt] = useState(coupon);
  return (
    <div className="panel sticky-panel">
      <h3 style={{ marginBottom: '.8rem' }}>Order Summary</h3>
      <form onSubmit={(e) => { e.preventDefault(); sound.pop(); setCoupon(txt.trim().toUpperCase()); }} style={{ display: 'flex', gap: '.5rem', marginBottom: '.4rem' }}>
        <input className="chip" style={{ flex: 1, minWidth: 0, textTransform: 'uppercase' }} placeholder="Coupon code" value={txt} onChange={(e) => setTxt(e.target.value.replace(/[^a-zA-Z0-9]/g, '').toUpperCase())} aria-label="Coupon code" maxLength={24} />
        <button className="btn btn-sm btn-ghost">Apply</button>
        {coupon && <button type="button" className="btn btn-sm btn-ghost" onClick={() => { setTxt(''); setCoupon(''); }}>✕</button>}
      </form>
      {err && <p className="err-text">{err}</p>}
      {q?.coupon && (
        <p style={{ color: '#1b8a4b', fontSize: '.85rem', margin: '.2rem 0' }}>
          ✓ <b>{q.coupon.code}</b> applied — {inr(q.discount)} off
          {q.coupon.scope === 'items' && q.applicableItems?.length
            ? ` (${q.applicableItems.map((a) => a.name).join(', ')})`
            : ''}
        </p>
      )}
      <div className="sum-row"><span>Subtotal</span><span className="price-font">{inr(q?.itemsPrice ?? subtotal)}</span></div>
      {q?.discount > 0 && <div className="sum-row" style={{ color: '#1b8a4b' }}><span>Discount</span><span className="price-font">− {inr(q.discount)}</span></div>}
      <div className="sum-row"><span>Shipping</span><span className="price-font">{q ? (q.shippingPrice ? inr(q.shippingPrice) : 'FREE') : '—'}</span></div>
      <div className="sum-row total"><span>Total</span><span className="price-font">{q ? inr(q.totalPrice) : '—'}</span></div>
      {q && q.shippingPrice > 0 && <p style={{ fontSize: '.8rem', color: 'var(--ink-soft)' }}>Add {inr(q.freeShippingMin - (q.itemsPrice - q.discount))} more for free shipping.</p>}
    </div>
  );
}

export function CartPage() {
  useTitle('Your Bag');
  const { items, setQty, remove, subtotal, refresh } = useCart();
  const [coupon, setCoupon] = useState('');
  const { q, err } = useQuote(items, coupon);
  useEffect(() => { refresh(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="page container">
      <h1 className="page-title">Your Bag</h1>
      {items.length === 0 ? <div className="panel empty"><img src="/images/favicon.png" alt="" /><p>Your bag is empty.</p><Link className="btn" to="/shop">Discover Jewellery</Link></div> : (
        <div className="layout2">
          <div className="panel">
            {items.map((i) => (
              <div className="citem" key={i.product._id}>
                <img src={img(i.product.images?.[0])} alt={i.product.name} />
                <div><h4><Link to={`/product/${i.product.slug}`}>{i.product.name}</Link></h4><div className="price-font">{inr(i.product.price)}</div>
                  <div className="qty"><button aria-label="Decrease" onClick={() => setQty(i.product._id, i.qty - 1)}>−</button><span>{i.qty}</span><button aria-label="Increase" onClick={() => setQty(i.product._id, i.qty + 1)}>+</button></div></div>
                <div style={{ textAlign: 'right' }}><div className="price-font">{inr(i.product.price * i.qty)}</div><button className="rm" onClick={() => remove(i.product._id)}>Remove</button></div>
              </div>
            ))}
          </div>
          <div><Summary q={q} err={err} subtotal={subtotal} coupon={coupon} setCoupon={setCoupon} /><Link to="/checkout" state={{ coupon }} className="btn btn-block" style={{ marginTop: '1rem' }}>Proceed to Checkout</Link></div>
        </div>
      )}
    </div>
  );
}

const blank = { contact: '', country: 'India', firstName: '', lastName: '', phone: '', line1: '', line2: '', city: '', state: '', pincode: '' };
const STATES = ['Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chandigarh', 'Chhattisgarh', 'Delhi', 'Goa', 'Gujarat', 'Haryana', 'Himachal Pradesh', 'Jammu & Kashmir', 'Jharkhand', 'Karnataka', 'Kerala', 'Ladakh', 'Madhya Pradesh', 'Maharashtra', 'Manipur', 'Meghalaya', 'Mizoram', 'Nagaland', 'Odisha', 'Puducherry', 'Punjab', 'Rajasthan', 'Sikkim', 'Tamil Nadu', 'Telangana', 'Tripura', 'Uttar Pradesh', 'Uttarakhand', 'West Bengal', 'Other'];

function StateSelect({ id, value, onChange, options = STATES, placeholder = 'Select state' }) {
  const [open, setOpen] = useState(false);
  const boxRef = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => { if (!boxRef.current?.contains(e.target)) setOpen(false); };
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey); };
  }, [open]);
  return (
    <div className="state-dd" ref={boxRef}>
      <button type="button" id={id} className={`state-dd-btn ${value ? '' : 'ph'}`} aria-haspopup="listbox" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <span>{value || placeholder}</span>
        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" style={{ transform: open ? 'rotate(180deg)' : 'none', transition: 'transform .2s' }}><path d="m6 9 6 6 6-6" /></svg>
      </button>
      {open && (
        <ul className="state-dd-menu" role="listbox" aria-label={placeholder}>
          {options.map((s) => (
            <li key={s} role="option" aria-selected={value === s}>
              <button type="button" className={value === s ? 'on' : ''} onClick={() => { onChange(s); setOpen(false); }}>{s}</button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function Checkout() {
  useTitle('Checkout');
  const { user, setUser } = useAuth();
  const { items, subtotal, clear, refresh } = useCart();
  const cfg = useConfig();
  const toast = useToast();
  const nav = useNavigate();
  const [coupon, setCoupon] = useState(history.state?.usr?.coupon || '');
  const { q, err } = useQuote(items, coupon);
  const [sel, setSel] = useState(user.addresses.find((a) => a.isDefault)?._id || user.addresses[0]?._id || 'new');
  const [firstInit, ...restInit] = (user.name || '').trim().split(/\s+/);
  const [f, setF] = useState({ ...blank, contact: user.email || user.phone || '', firstName: firstInit || '', lastName: restInit.join(' '), phone: user.phone || '' });
  const [save, setSave] = useState(true);
  const [codUnlocked, setCodUnlocked] = useState(false);
  const [method, setMethod] = useState('razorpay');
  const [busy, setBusy] = useState(false);
  const [mock, setMock] = useState(null);
  const addr = useMemo(() => (sel === 'new' ? f : user.addresses.find((a) => a._id === sel)), [sel, f, user]);
  const hasAddress = Boolean(sel !== 'new' || (f.city.trim() && f.state && /^[1-9]\d{5}$/.test(f.pincode)));
  const on = (k) => (e) => setF({ ...f, [k]: e.target.value });

  useEffect(() => {
    refresh();
    api.get('/payments/config').then((r) => setCodUnlocked(Boolean(r.data.codUnlocked))).catch(() => {});
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!cfg.razorpayEnabled && cfg.codEnabled && codUnlocked) setMethod('cod'); }, [cfg, codUnlocked]);

  const finish = (order) => { clear(); sound.chime(); nav(`/order/${order._id}`, { replace: true, state: { fresh: true } }); };
  const verify = async (orderId, r) => {
    try { const v = await api.post('/payments/verify', { orderId, ...r }); finish(v.data.order); }
    catch (e) { toast.err(errMsg(e)); setBusy(false); }
  };

  const place = async (e) => {
    e.preventDefault();
    if (!items.length) return toast.err('Your bag is empty');
    if (sel === 'new' && !f.state) return toast.err('Please select a state');
    setBusy(true);
    try {
      const fullName = sel === 'new' ? `${f.firstName} ${f.lastName}`.trim() : addr.name;
      const shippingAddress = { name: fullName, phone: addr.phone, line1: addr.line1, line2: addr.line2 || undefined, city: addr.city, state: addr.state, pincode: addr.pincode };
      if (sel === 'new' && save) {
        const r = await api.post('/auth/addresses', { ...shippingAddress, label: 'Home' });
        setUser(r.data.user);
      }
      const activeCode = q?.coupon?.code || undefined;
      const r = await api.post('/orders', { items: items.map((i) => ({ productId: i.product._id, qty: i.qty })), shippingAddress, couponCode: activeCode, paymentMethod: method });
      if (method === 'cod') return finish(r.data.order);

      const { razorpay: rz, order } = r.data;
      if (rz.mock) return setMock({ order, rz });
      const Razorpay = await loadRazorpay();
      const rp = new Razorpay({
        key: rz.keyId, amount: rz.amount, currency: rz.currency, order_id: rz.orderId, name: 'Glamarc', description: `Order ${order.orderNo}`,
        image: `${location.origin}/images/favicon.png`, prefill: rz.prefill, theme: { color: '#4B176D' },
        handler: (res) => verify(order._id, res),
        modal: { ondismiss: () => { setBusy(false); toast.err('Payment cancelled. Your items are held for 30 minutes.'); } },
      });
      rp.on('payment.failed', (res) => { toast.err(res.error?.description || 'Payment failed'); setBusy(false); });
      rp.open();
    } catch (er) { toast.err(errMsg(er)); setBusy(false); }
  };

  const payMock = async () => {
    try {
      const m = await api.post('/payments/mock-pay', { orderId: mock.order._id });
      setMock(null);
      await verify(mock.order._id, m.data);
    } catch (er) { toast.err(errMsg(er)); setMock(null); setBusy(false); }
  };

  if (!items.length) return <div className="page container"><div className="panel empty"><p>Your bag is empty.</p><Link className="btn" to="/shop">Shop now</Link></div></div>;

  return (
    <div className="page container">
      <h1 className="page-title">Checkout</h1>
      <form className="layout2" onSubmit={place}>
        <div style={{ display: 'grid', gap: '1.2rem' }}>
          <div className="panel">
            <h3 style={{ marginBottom: '.8rem' }}>Contact</h3>
            <div className="field" style={{ marginBottom: 0 }}>
              <label htmlFor="ac">Email or mobile phone number</label>
              <input id="ac" value={f.contact} onChange={on('contact')} placeholder="Email or mobile phone number" autoComplete="email" required />
            </div>
          </div>

          <div className="panel">
            <h3 style={{ marginBottom: '.8rem' }}>Delivery</h3>
            {user.addresses.length > 0 && (
              <div style={{ display: 'grid', gap: '.6rem', marginBottom: '1rem' }}>
                {user.addresses.map((a) => (
                  <label key={a._id} className={`addr ${sel === a._id ? 'on' : ''}`}><input type="radio" name="addr" checked={sel === a._id} onChange={() => setSel(a._id)} /> <b>{a.name}</b> · {a.phone}<br />{a.line1}{a.line2 ? `, ${a.line2}` : ''}, {a.city}, {a.state} - {a.pincode}</label>
                ))}
                <label className={`addr ${sel === 'new' ? 'on' : ''}`}><input type="radio" name="addr" checked={sel === 'new'} onChange={() => setSel('new')} /> Use a new address</label>
              </div>
            )}
            {sel === 'new' && (
              <>
                <div className="field">
                  <label htmlFor="a0">Country/Region</label>
                  <StateSelect id="a0" value={f.country} options={['India']} placeholder="Select country" onChange={(c) => setF({ ...f, country: c })} />
                </div>
                <div className="row2">
                  <div className="field"><label htmlFor="a1">First name</label><input id="a1" required minLength={2} placeholder="First name" value={f.firstName} onChange={on('firstName')} autoComplete="given-name" /></div>
                  <div className="field"><label htmlFor="a1b">Last name</label><input id="a1b" placeholder="Last name" value={f.lastName} onChange={on('lastName')} autoComplete="family-name" /></div>
                </div>
                <div className="field"><label htmlFor="a3">Address</label><input id="a3" required minLength={3} placeholder="House no., street, landmark" value={f.line1} onChange={on('line1')} autoComplete="address-line1" /></div>
                <div className="field"><label htmlFor="a4">Apartment, suite, etc. (optional)</label><input id="a4" placeholder="Apartment, suite, etc. (optional)" value={f.line2} onChange={on('line2')} autoComplete="address-line2" /></div>
                <div className="row3">
                  <div className="field"><label htmlFor="a5">City</label><input id="a5" required placeholder="City" value={f.city} onChange={on('city')} autoComplete="address-level2" /></div>
                  <div className="field"><label htmlFor="a6">State</label><StateSelect id="a6" value={f.state} onChange={(s) => setF({ ...f, state: s })} /></div>
                  <div className="field"><label htmlFor="a7">PIN code</label><input id="a7" required pattern="[1-9][0-9]{5}" inputMode="numeric" maxLength={6} placeholder="6-digit PIN code" value={f.pincode} onChange={(e) => setF({ ...f, pincode: e.target.value.replace(/\D/g, '').slice(0, 6) })} autoComplete="postal-code" /></div>
                </div>
                <div className="field"><label htmlFor="a2">Phone</label><input id="a2" required pattern="[6-9][0-9]{9}" inputMode="numeric" maxLength={10} placeholder="10-digit mobile number" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value.replace(/\D/g, '').slice(0, 10) })} autoComplete="tel" /></div>
                <label style={{ fontSize: '.88rem', display: 'inline-flex', alignItems: 'center', gap: '.45rem' }}><input type="checkbox" checked={save} onChange={(e) => setSave(e.target.checked)} /> Save this information for next time</label>
              </>
            )}
          </div>

          <div className="panel">
            <h3 style={{ marginBottom: '.6rem' }}>Shipping method</h3>
            {hasAddress ? (
              <div className="sum-row" style={{ background: 'var(--beige)', borderRadius: 14, padding: '.75rem .95rem', fontWeight: 500 }}>
                <span>Standard Delivery (3–5 business days)</span>
                <b className="price-font">{q ? (q.shippingPrice ? inr(q.shippingPrice) : 'FREE') : '—'}</b>
              </div>
            ) : (
              <p style={{ color: 'var(--ink-soft)', background: 'var(--beige)', borderRadius: 14, padding: '.75rem .95rem', fontSize: '.88rem', margin: 0 }}>
                Enter your shipping address to view available shipping methods.
              </p>
            )}
          </div>
          <div className="panel">
            <h3 style={{ marginBottom: '.8rem' }}>Payment</h3>
            {cfg.razorpayEnabled && <label className={`pay-opt ${method === 'razorpay' ? 'on' : ''}`}><input type="radio" checked={method === 'razorpay'} onChange={() => setMethod('razorpay')} /> <span><b>Pay online</b><br /><small>UPI, Cards, Netbanking, Wallets — secured by Razorpay</small></span></label>}
            {cfg.codEnabled && (
              <label
                className={`pay-opt ${method === 'cod' && codUnlocked ? 'on' : ''}`}
                style={!codUnlocked ? { opacity: 0.62, cursor: 'not-allowed' } : undefined}
              >
                <input
                  type="radio"
                  checked={codUnlocked && method === 'cod'}
                  disabled={!codUnlocked}
                  onChange={() => codUnlocked && setMethod('cod')}
                />
                <span>
                  <b>{codUnlocked ? 'Cash on Delivery' : '🔒 Cash on Delivery'}</b>
                  {!codUnlocked && (
                    <span style={{ marginLeft: '.45rem', fontSize: '.7rem', fontWeight: 700, padding: '.12rem .48rem', borderRadius: 99, background: 'var(--pink-light)', color: 'var(--navy)' }}>
                      Locked
                    </span>
                  )}
                  <br />
                  <small>
                    {codUnlocked
                      ? 'Pay when your order arrives'
                      : 'Locked for your first order — pay online to unlock COD'}
                  </small>
                </span>
              </label>
            )}
            {!cfg.razorpayEnabled && !cfg.codEnabled && <p className="err-text">No payment method is configured.</p>}
          </div>
        </div>
        <div>
          <Summary q={q} err={err} subtotal={subtotal} coupon={coupon} setCoupon={setCoupon} />
          <button className="btn btn-block" style={{ marginTop: '1rem' }} disabled={busy || !q}>{busy ? 'Processing…' : method === 'cod' ? 'Place Order' : `Pay ${q ? inr(q.totalPrice) : ''}`}</button>
          <p style={{ fontSize: '.78rem', color: 'var(--ink-soft)', textAlign: 'center' }}>🔒 Prices are re-verified on our server at payment time.</p>
        </div>
      </form>
      <AnimatePresence>
        {mock && (
          <Modal onClose={() => { setMock(null); setBusy(false); }}>
            <h3>Test payment (mock mode)</h3>
            <p style={{ color: 'var(--ink-soft)' }}>Razorpay keys are not set, so this simulates a successful payment of <b>{inr(mock.rz.amount / 100)}</b>. Add real keys in <code>server/.env</code> for live Razorpay checkout.</p>
            <button className="btn" onClick={payMock}>Simulate successful payment</button>
          </Modal>
        )}
      </AnimatePresence>
    </div>
  );
}

export function OrderPage() {
  useTitle('Order Tracking');
  const { id } = useParams();
  const [o, setO] = useState(null);
  const [err, setErr] = useState(false);
  useEffect(() => { api.get(`/orders/${id}`).then((r) => setO(r.data.order)).catch(() => setErr(true)); }, [id]);
  if (err) return <div className="page container empty"><h2>Order not found</h2></div>;
  if (!o) return <div className="page container">Loading…</div>;
  const steps = [
    ['confirmed', 'Order Confirmed', 'We’ve received your order', 'shield'],
    ['packed', 'Order Packed', 'Wrapped in blush keepsake packaging', 'shop'],
    ['shipped', 'Package Shipped', 'On its way to your doorstep', 'truck'],
    ['delivered', 'Order Delivered', 'Delivered safely with sparkle', 'home'],
  ];
  const at = steps.findIndex(([k]) => k === o.status);
  return (
    <div className="page container" style={{ maxWidth: 820 }}>
      <div className="panel" style={{ textAlign: 'center', marginBottom: '1rem' }}>
        <div className="script" style={{ fontSize: '3rem', color: 'var(--navy)' }}>{o.status === 'cancelled' ? 'Order cancelled' : 'Thank you ♡'}</div>
        <p style={{ marginBottom: o.trackingNote ? '.4rem' : 0 }}>Order <b>{o.orderNo}</b> · <span className={`status ${o.payment.status}`}>{o.paymentMethod === 'cod' ? 'Cash on delivery' : o.payment.status}</span></p>
        {o.trackingNote && <p style={{ color: 'var(--ink-soft)', margin: 0 }}>{o.trackingNote}</p>}
      </div>
      {o.status !== 'cancelled' && (
        <div className="ot-card" role="list" aria-label="Order tracking progress">
          <div className="ot-head">FOLLOW YOUR ORDER</div>
          <div className="ot-body">
            {steps.map(([key, label, sub, ic], i) => {
              const done = i <= at;
              const current = i === at;
              const lineDone = i < at;
              return (
                <div key={key} role="listitem" className={`ot-step ${done ? 'done' : ''} ${current ? 'now' : ''}`}>
                  <div className="ot-rail">
                    <span className="ot-node">
                      {done && (
                        <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                          <path d="M5 12.5 9.5 17 19 7.5" />
                        </svg>
                      )}
                    </span>
                    {i < steps.length - 1 && <i className={`ot-line ${lineDone ? 'done' : ''}`} />}
                  </div>
                  <span className="ot-ic"><Icon n={ic} /></span>
                  <div className="ot-text">
                    <b>{label}</b>
                    <small>{sub}</small>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
      <div className="panel">
        {o.items.map((i) => <div className="citem" key={i.product + i.name} style={{ gridTemplateColumns: '64px 1fr auto' }}><img src={img(i.image)} alt={i.name} style={{ width: 64, height: 64 }} /><div><b>{i.name}</b><div style={{ color: 'var(--ink-soft)' }}>Qty {i.qty}</div></div><span className="price-font">{inr(i.price * i.qty)}</span></div>)}
        <div className="sum-row"><span>Subtotal</span><span>{inr(o.itemsPrice)}</span></div>
        {o.discount > 0 && <div className="sum-row"><span>Discount {o.couponCode && `(${o.couponCode})`}</span><span>− {inr(o.discount)}</span></div>}
        <div className="sum-row"><span>Shipping</span><span>{o.shippingPrice ? inr(o.shippingPrice) : 'FREE'}</span></div>
        <div className="sum-row total"><span>Total</span><span>{inr(o.totalPrice)}</span></div>
        <p style={{ fontSize: '.88rem', color: 'var(--ink-soft)' }}>Shipping to: {o.shippingAddress.name}, {o.shippingAddress.line1}, {o.shippingAddress.city}, {o.shippingAddress.state} - {o.shippingAddress.pincode}</p>
      </div>
      <div style={{ textAlign: 'center', marginTop: '1.4rem' }}><Link className="btn" to="/shop">Continue Shopping</Link></div>
    </div>
  );
}
