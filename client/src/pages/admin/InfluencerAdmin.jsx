import { useCallback, useEffect, useMemo, useState } from 'react';
import { AnimatePresence } from 'framer-motion';
import { api, CATEGORIES, errMsg, img, inr } from '../../lib/api';
import { useToast } from '../../context/Store';
import { Modal } from '../../components/Common';

/* Reusable collapsible toolbar: expanded on desktop, collapsible toggle on mobile (<=800px) */
function AdminToolbar({ label = 'Filters', badge = '', children }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="panel admin-toolbar">
      <button
        type="button"
        className="admin-tb-toggle"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        <span>{label}{badge ? ` (${badge})` : ''}</span>
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" style={{ transform: open ? 'rotate(180deg)' : 'none', transition: 'transform .2s' }}>
          <path d="M6 9l6 6 6-6" />
        </svg>
      </button>
      <div className={`admin-tb-body ${open ? 'open' : ''}`}>
        {children}
      </div>
    </div>
  );
}

/* =========================================================================
   1. INFLUENCERS — list / add / edit / deactivate + detail modal w/ coupons & lifetime commissions
   ========================================================================= */
const emptyInfluencer = {
  name: '',
  email: '',
  phone: '',
  payoutDetails: { method: 'upi', upiId: '', bankInfo: '' },
  status: 'active',
};

export function InfluencersSection() {
  const toast = useToast();
  const [list, setList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [edit, setEdit] = useState(null);
  const [detailId, setDetailId] = useState(null);

  const load = useCallback(() => {
    setLoading(true);
    api
      .get('/admin/influencers')
      .then((r) => setList(r.data.influencers || []))
      .catch((e) => toast.err(errMsg(e)))
      .finally(() => setLoading(false));
  }, [toast]);

  useEffect(() => {
    load();
  }, [load]);

  const toggleStatus = async (inf) => {
    const next = inf.status === 'active' ? 'inactive' : 'active';
    try {
      await api.put(`/admin/influencers/${inf._id}`, { status: next });
      toast.ok(next === 'active' ? 'Influencer activated' : 'Influencer deactivated');
      load();
    } catch (e) {
      toast.err(errMsg(e));
    }
  };

  return (
    <>
      <div className="admin-head-row">
        <h1 className="page-title" style={{ margin: 0 }}>Influencers</h1>
        <button className="btn" onClick={() => setEdit({ ...emptyInfluencer, payoutDetails: { ...emptyInfluencer.payoutDetails } })}>
          + Add Influencer
        </button>
      </div>

      <div className="tbl-wrap">
        <table>
          <thead>
            <tr>
              <th>Creator</th>
              <th>Payout</th>
              <th>Coupons</th>
              <th>Earned</th>
              <th>Paid</th>
              <th>Pending Payable</th>
              <th>Status</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {loading && (
              <tr>
                <td className="c-empty" colSpan={8} style={{ textAlign: 'center', padding: '1.5rem' }}>Loading…</td>
              </tr>
            )}
            {!loading && list.length === 0 && (
              <tr>
                <td className="c-empty" colSpan={8} style={{ textAlign: 'center', padding: '1.5rem', color: 'var(--ink-soft)' }}>
                  No influencers added yet. Click &ldquo;+ Add Influencer&rdquo; to onboard a creator.
                </td>
              </tr>
            )}
            {list.map((inf) => (
              <tr key={inf._id}>
                <td className="c-head">
                  <div>
                    <button
                      type="button"
                      onClick={() => setDetailId(inf._id)}
                      style={{ background: 'none', border: 0, padding: 0, textAlign: 'left', cursor: 'pointer', color: 'var(--navy)', fontWeight: 700, textDecoration: 'underline' }}
                    >
                      {inf.name}
                    </button>
                    <br />
                    <small style={{ color: 'var(--ink-soft)' }}>
                      {inf.email}{inf.phone ? ` · ${inf.phone}` : ''}
                    </small>
                  </div>
                </td>
                <td data-label="Payout">
                  <small>
                    {inf.payoutDetails?.method === 'bank'
                      ? `Bank: ${inf.payoutDetails?.bankInfo || '—'}`
                      : `UPI: ${inf.payoutDetails?.upiId || '—'}`}
                  </small>
                </td>
                <td data-label="Coupons">{inf.couponsCount || 0}</td>
                <td data-label="Earned">{inr(inf.lifetimeEarned || 0)}</td>
                <td data-label="Paid" style={{ color: '#1b8a4b' }}>{inr(inf.paidTotal || 0)}</td>
                <td data-label="Pending Payable">
                  <b style={{ color: inf.pendingTotal > 0 ? '#c0143c' : 'var(--ink-soft)' }}>
                    {inr(inf.pendingTotal || 0)}
                  </b>
                </td>
                <td data-label="Status">
                  <span className={`status ${inf.status === 'active' ? 'paid' : 'cancelled'}`}>
                    {inf.status}
                  </span>
                </td>
                <td className="c-act" style={{ whiteSpace: 'nowrap' }}>
                  <button className="rm" onClick={() => setDetailId(inf._id)}>View</button>
                  <span className="act-sep"> · </span>
                  <button
                    className="rm"
                    onClick={() =>
                      setEdit({
                        ...inf,
                        payoutDetails: {
                          method: inf.payoutDetails?.method || 'upi',
                          upiId: inf.payoutDetails?.upiId || '',
                          bankInfo: inf.payoutDetails?.bankInfo || '',
                        },
                      })
                    }
                  >
                    Edit
                  </button>
                  <span className="act-sep"> · </span>
                  <button className="rm" onClick={() => toggleStatus(inf)}>
                    {inf.status === 'active' ? 'Deactivate' : 'Activate'}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <AnimatePresence>
        {edit && (
          <InfluencerFormModal
            initial={edit}
            onClose={() => setEdit(null)}
            onSaved={() => {
              setEdit(null);
              load();
            }}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {detailId && (
          <InfluencerDetailModal
            influencerId={detailId}
            onClose={() => setDetailId(null)}
            onChanged={load}
          />
        )}
      </AnimatePresence>
    </>
  );
}

function InfluencerFormModal({ initial, onClose, onSaved }) {
  const [f, setF] = useState(initial);
  const [busy, setBusy] = useState(false);
  const toast = useToast();

  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    const body = {
      name: f.name.trim(),
      email: f.email.trim(),
      phone: f.phone?.trim() || '',
      status: f.status,
      payoutDetails: {
        method: f.payoutDetails.method,
        upiId: f.payoutDetails.upiId?.trim() || '',
        bankInfo: f.payoutDetails.bankInfo?.trim() || '',
      },
    };
    try {
      if (f._id) await api.put(`/admin/influencers/${f._id}`, body);
      else await api.post('/admin/influencers', body);
      toast.ok(f._id ? 'Influencer updated ✦' : 'Influencer added ✦');
      onSaved();
    } catch (er) {
      toast.err(errMsg(er));
      setBusy(false);
    }
  };

  return (
    <Modal onClose={onClose}>
      <h2 style={{ marginBottom: '1rem' }}>{f._id ? 'Edit Influencer' : 'New Influencer'}</h2>
      <form onSubmit={save}>
        <div className="row2">
          <div className="field">
            <label>Full Name</label>
            <input required minLength={2} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
          </div>
          <div className="field">
            <label>Email (blocked from self-use)</label>
            <input required type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />
          </div>
        </div>
        <div className="row2">
          <div className="field">
            <label>Mobile (10 digits, blocked from self-use)</label>
            <input
              inputMode="numeric"
              maxLength={10}
              placeholder="9876543210"
              value={f.phone || ''}
              onChange={(e) => setF({ ...f, phone: e.target.value.replace(/\D/g, '').slice(0, 10) })}
            />
          </div>
          <div className="field">
            <label>Status</label>
            <select value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })}>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </select>
          </div>
        </div>
        <div className="row2">
          <div className="field">
            <label>Payout Method</label>
            <select
              value={f.payoutDetails.method}
              onChange={(e) =>
                setF({ ...f, payoutDetails: { ...f.payoutDetails, method: e.target.value } })
              }
            >
              <option value="upi">UPI</option>
              <option value="bank">Bank Transfer</option>
            </select>
          </div>
          {f.payoutDetails.method === 'upi' ? (
            <div className="field">
              <label>UPI ID</label>
              <input
                placeholder="creator@upi"
                value={f.payoutDetails.upiId}
                onChange={(e) =>
                  setF({ ...f, payoutDetails: { ...f.payoutDetails, upiId: e.target.value } })
                }
              />
            </div>
          ) : (
            <div className="field">
              <label>Bank Account &amp; IFSC</label>
              <input
                placeholder="A/C No, IFSC, Bank Name"
                value={f.payoutDetails.bankInfo}
                onChange={(e) =>
                  setF({ ...f, payoutDetails: { ...f.payoutDetails, bankInfo: e.target.value } })
                }
              />
            </div>
          )}
        </div>
        <div style={{ display: 'flex', gap: '.6rem', justifyContent: 'flex-end', marginTop: '.6rem' }}>
          <button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button>
          <button className="btn" disabled={busy}>{busy ? 'Saving…' : 'Save Influencer'}</button>
        </div>
      </form>
    </Modal>
  );
}

function InfluencerDetailModal({ influencerId, onClose, onChanged }) {
  const toast = useToast();
  const [data, setData] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    api
      .get(`/admin/influencers/${influencerId}`)
      .then((r) => setData(r.data))
      .catch((e) => toast.err(errMsg(e)));
  }, [influencerId, toast]);

  useEffect(() => {
    load();
  }, [load]);

  const markAllPaid = async () => {
    setBusy(true);
    try {
      const r = await api.put('/admin/commissions/mark-paid', { influencerId });
      toast.ok(`Marked ${r.data.updatedCount} order(s) paid (${inr(r.data.totalPaid)})`);
      load();
      onChanged?.();
    } catch (e) {
      toast.err(errMsg(e));
    }
    setBusy(false);
  };

  const inf = data?.influencer;
  return (
    <Modal onClose={onClose}>
      {!inf ? (
        <p>Loading…</p>
      ) : (
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'start', gap: '.8rem', flexWrap: 'wrap' }}>
            <div>
              <h2 style={{ marginBottom: '.2rem' }}>{inf.name}</h2>
              <small style={{ color: 'var(--ink-soft)' }}>
                {inf.email}{inf.phone ? ` · ${inf.phone}` : ''} ·{' '}
                {inf.payoutDetails?.method === 'bank'
                  ? `Bank: ${inf.payoutDetails?.bankInfo || '—'}`
                  : `UPI: ${inf.payoutDetails?.upiId || '—'}`}
              </small>
            </div>
            {inf.pendingTotal > 0 && (
              <button className="btn btn-sm" disabled={busy} onClick={markAllPaid}>
                {busy ? 'Marking…' : `Mark ${inr(inf.pendingTotal)} as Paid`}
              </button>
            )}
          </div>

          <div className="stat-grid" style={{ marginTop: '1rem' }}>
            <div className="stat"><small>Lifetime Earned</small><b>{inr(inf.lifetimeEarned)}</b></div>
            <div className="stat"><small>Paid</small><b>{inr(inf.paidTotal)}</b></div>
            <div className="stat"><small>Pending Payable</small><b>{inr(inf.pendingTotal)}</b></div>
          </div>

          <h3 style={{ margin: '.8rem 0 .4rem' }}>Owned Coupons ({(data.coupons || []).length})</h3>
          {(data.coupons || []).length === 0 ? (
            <p style={{ color: 'var(--ink-soft)', fontSize: '.9rem' }}>No coupons assigned yet.</p>
          ) : (
            <div className="tbl-wrap" style={{ marginBottom: '1rem' }}>
              <table style={{ minWidth: 460 }}>
                <thead>
                  <tr><th>Code</th><th>Flat Off</th><th>Scope</th><th>Used</th><th>Status</th></tr>
                </thead>
                <tbody>
                  {data.coupons.map((c) => {
                    const expired = c.expiryDate && new Date(c.expiryDate) <= new Date();
                    return (
                      <tr key={c._id}>
                        <td className="c-head"><b>{c.code}</b></td>
                        <td data-label="Flat Off">{inr(c.discountValue)}</td>
                        <td data-label="Scope">{c.scope === 'items' ? `${c.applicableProductIds?.length || 0} product(s)` : 'Whole order'}</td>
                        <td data-label="Used">{c.timesUsed}{c.usageLimit ? ` / ${c.usageLimit}` : ' / ∞'}</td>
                        <td data-label="Status">
                          <span className={`status ${!c.isActive || expired ? 'cancelled' : 'paid'}`}>
                            {expired ? 'expired' : c.isActive ? 'active' : 'inactive'}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>Close</button>
          </div>
        </div>
      )}
    </Modal>
  );
}

/* =========================================================================
   2. COUPONS — flat discount, influencer assignment, scope (order vs searchable multi-select items), filters
   ========================================================================= */
const emptyCoupon = {
  code: '',
  influencerId: '',
  description: '',
  discountType: 'flat',
  discountValue: 100,
  scope: 'order',
  applicableProductIds: [],
  usageLimit: '',
  perCustomerLimit: 1,
  expiryDate: '',
  isActive: true,
};

export function CouponsSection() {
  const toast = useToast();
  const [coupons, setCoupons] = useState([]);
  const [influencers, setInfluencers] = useState([]);
  const [products, setProducts] = useState([]);
  const [filterInf, setFilterInf] = useState('');
  const [filterState, setFilterState] = useState('');
  const [edit, setEdit] = useState(null);

  const loadMeta = useCallback(() => {
    api.get('/admin/influencers').then((r) => setInfluencers(r.data.influencers || [])).catch(() => {});
    api.get('/admin/products?limit=48').then((r) => setProducts(r.data.items || [])).catch(() => {});
  }, []);

  const loadCoupons = useCallback(() => {
    const params = {};
    if (filterInf) params.influencerId = filterInf;
    if (filterState) params.state = filterState;
    api
      .get('/admin/coupons', { params })
      .then((r) => setCoupons(r.data.coupons || []))
      .catch((e) => toast.err(errMsg(e)));
  }, [filterInf, filterState, toast]);

  useEffect(() => {
    loadMeta();
  }, [loadMeta]);

  useEffect(() => {
    loadCoupons();
  }, [loadCoupons]);

  const toggleActive = async (c) => {
    try {
      await api.put(`/admin/coupons/${c._id}`, { isActive: !c.isActive });
      toast.ok(!c.isActive ? 'Coupon activated' : 'Coupon deactivated');
      loadCoupons();
    } catch (e) {
      toast.err(errMsg(e));
    }
  };

  const del = async (c) => {
    if (!confirm(`Delete coupon "${c.code}"?`)) return;
    try {
      await api.delete(`/admin/coupons/${c._id}`);
      toast.ok('Coupon deleted');
      loadCoupons();
    } catch (e) {
      toast.err(errMsg(e));
    }
  };

  const openEdit = (c) => {
    setEdit({
      _id: c._id,
      code: c.code,
      influencerId: c.influencerId?._id || c.influencerId || '',
      description: c.description || '',
      discountType: 'flat',
      discountValue: c.discountValue,
      scope: c.scope || 'order',
      applicableProductIds: (c.applicableProductIds || []).map((p) => (typeof p === 'object' ? p._id : p)),
      usageLimit: c.usageLimit ?? '',
      perCustomerLimit: c.perCustomerLimit ?? 1,
      expiryDate: c.expiryDate ? new Date(c.expiryDate).toISOString().slice(0, 10) : '',
      isActive: c.isActive,
    });
  };

  return (
    <>
      <div className="admin-head-row">
        <h1 className="page-title" style={{ margin: 0 }}>Coupons</h1>
        <button className="btn" onClick={() => setEdit({ ...emptyCoupon })}>+ Create Coupon</button>
      </div>

      <AdminToolbar label="Filters" badge={[filterInf, filterState].filter(Boolean).length || ''}>
        <div className="admin-tb-group">
          <div>
            <label className="admin-tb-label">Filter by Influencer</label>
            <select value={filterInf} onChange={(e) => setFilterInf(e.target.value)} aria-label="Filter by influencer">
              <option value="">All Influencers &amp; Store</option>
              <option value="none">Store Coupons (Unassigned)</option>
              {influencers.map((inf) => (
                <option key={inf._id} value={inf._id}>{inf.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="admin-tb-label">Status</label>
            <div style={{ display: 'flex', gap: '.4rem', flexWrap: 'wrap' }}>
              {[['', 'All'], ['active', 'Active'], ['inactive', 'Inactive'], ['expired', 'Expired']].map(([k, l]) => (
                <button key={k} type="button" className={`chip ${filterState === k ? 'on' : ''}`} onClick={() => setFilterState(k)}>
                  {l}
                </button>
              ))}
            </div>
          </div>
        </div>
      </AdminToolbar>

      <div className="tbl-wrap">
        <table>
          <thead>
            <tr>
              <th>Code</th>
              <th>Influencer</th>
              <th>Flat Discount</th>
              <th>Scope</th>
              <th>Usage</th>
              <th>Per Customer</th>
              <th>Expiry</th>
              <th>Status</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {coupons.length === 0 && (
              <tr>
                <td className="c-empty" colSpan={9} style={{ textAlign: 'center', padding: '1.5rem', color: 'var(--ink-soft)' }}>
                  No coupons match the current filters.
                </td>
              </tr>
            )}
            {coupons.map((c) => {
              const expired = c.expiryDate && new Date(c.expiryDate) <= new Date();
              return (
                <tr key={c._id}>
                  <td className="c-head"><div><b>{c.code}</b>{c.description ? <><br /><small style={{ color: 'var(--ink-soft)' }}>{c.description}</small></> : null}</div></td>
                  <td data-label="Influencer">
                    {c.influencerId ? (
                      <span>
                        <b>{c.influencerId.name}</b>
                        {c.influencerId.status === 'inactive' && <small style={{ color: '#c0143c' }}> (inactive)</small>}
                      </span>
                    ) : (
                      <small style={{ color: 'var(--ink-soft)' }}>Store Coupon</small>
                    )}
                  </td>
                  <td data-label="Flat Discount"><span><b>{inr(c.discountValue)}</b> <small style={{ color: 'var(--ink-soft)' }}>(flat)</small></span></td>
                  <td data-label="Scope">
                    {c.scope === 'items'
                      ? `${c.applicableProductIds?.length || 0} specific product(s)`
                      : 'Whole order'}
                  </td>
                  <td data-label="Usage">{c.timesUsed || 0} / {c.usageLimit ?? '∞'}</td>
                  <td data-label="Per Customer">{c.perCustomerLimit ?? 1}</td>
                  <td data-label="Expiry">{c.expiryDate ? new Date(c.expiryDate).toLocaleDateString('en-IN') : 'Never'}</td>
                  <td data-label="Status">
                    <span className={`status ${expired || !c.isActive ? 'cancelled' : 'paid'}`}>
                      {expired ? 'expired' : c.isActive ? 'active' : 'inactive'}
                    </span>
                  </td>
                  <td className="c-act" style={{ whiteSpace: 'nowrap' }}>
                    <button className="rm" onClick={() => openEdit(c)}>Edit</button>
                    <span className="act-sep"> · </span>
                    <button className="rm" onClick={() => toggleActive(c)}>
                      {c.isActive ? 'Deactivate' : 'Activate'}
                    </button>
                    <span className="act-sep"> · </span>
                    <button className="rm" onClick={() => del(c)}>Delete</button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <AnimatePresence>
        {edit && (
          <CouponFormModal
            initial={edit}
            influencers={influencers}
            products={products}
            onClose={() => setEdit(null)}
            onSaved={() => {
              setEdit(null);
              loadCoupons();
              loadMeta();
            }}
          />
        )}
      </AnimatePresence>
    </>
  );
}

function CouponFormModal({ initial, influencers, products, onClose, onSaved }) {
  const [f, setF] = useState(initial);
  const [search, setSearch] = useState('');
  const [busy, setBusy] = useState(false);
  const toast = useToast();

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return products;
    return products.filter(
      (p) => p.name.toLowerCase().includes(q) || p.category.toLowerCase().includes(q)
    );
  }, [products, search]);

  const toggleProduct = (id) => {
    setF((cur) => {
      const has = cur.applicableProductIds.includes(id);
      return {
        ...cur,
        applicableProductIds: has
          ? cur.applicableProductIds.filter((x) => x !== id)
          : [...cur.applicableProductIds, id],
      };
    });
  };

  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    const body = {
      code: f.code.replace(/[^A-Z0-9]/gi, '').toUpperCase(),
      influencerId: f.influencerId || null,
      description: f.description,
      discountType: 'flat',
      discountValue: Number(f.discountValue),
      scope: f.scope,
      applicableProductIds: f.scope === 'items' ? f.applicableProductIds : [],
      usageLimit: f.usageLimit === '' || f.usageLimit === null ? null : Number(f.usageLimit),
      perCustomerLimit: Number(f.perCustomerLimit) || 1,
      expiryDate: f.expiryDate ? new Date(`${f.expiryDate}T23:59:59.999Z`).toISOString() : null,
      isActive: Boolean(f.isActive),
    };
    try {
      if (f._id) await api.put(`/admin/coupons/${f._id}`, body);
      else await api.post('/admin/coupons', body);
      toast.ok(f._id ? 'Coupon updated ✦' : 'Coupon created ✦');
      onSaved();
    } catch (er) {
      toast.err(errMsg(er));
      setBusy(false);
    }
  };

  return (
    <Modal onClose={onClose}>
      <h2 style={{ marginBottom: '1rem' }}>{f._id ? 'Edit Coupon' : 'Create Coupon'}</h2>
      <form onSubmit={save}>
        <div className="row3">
          <div className="field">
            <label>Code (Letters &amp; Numbers)</label>
            <input
              required
              minLength={2}
              maxLength={24}
              placeholder="AAROHI150"
              value={f.code}
              onChange={(e) => setF({ ...f, code: e.target.value.replace(/[^a-zA-Z0-9]/g, '').toUpperCase() })}
            />
          </div>
          <div className="field">
            <label>Assign Influencer</label>
            <select value={f.influencerId} onChange={(e) => setF({ ...f, influencerId: e.target.value })}>
              <option value="">None (Store Coupon)</option>
              {influencers.map((inf) => (
                <option key={inf._id} value={inf._id}>
                  {inf.name} ({inf.status})
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label>Flat Discount ₹</label>
            <input
              required
              type="number"
              min="1"
              value={f.discountValue}
              onChange={(e) => setF({ ...f, discountValue: e.target.value })}
            />
          </div>
        </div>

        <div className="row3">
          <div className="field">
            <label>Discount Scope</label>
            <select value={f.scope} onChange={(e) => setF({ ...f, scope: e.target.value })}>
              <option value="order">Whole Order (Store-wide)</option>
              <option value="items">Specific Products Only</option>
            </select>
          </div>
          <div className="field">
            <label>Global Usage Limit (blank = ∞)</label>
            <input
              type="number"
              min="1"
              placeholder="Unlimited"
              value={f.usageLimit}
              onChange={(e) => setF({ ...f, usageLimit: e.target.value })}
            />
          </div>
          <div className="field">
            <label>Per-Customer Limit</label>
            <input
              required
              type="number"
              min="1"
              value={f.perCustomerLimit}
              onChange={(e) => setF({ ...f, perCustomerLimit: e.target.value })}
            />
          </div>
        </div>

        <div className="row2">
          <div className="field">
            <label>Expiry Date (optional)</label>
            <input
              type="date"
              value={f.expiryDate}
              onChange={(e) => setF({ ...f, expiryDate: e.target.value })}
            />
          </div>
          <div className="field">
            <label>Note / Description</label>
            <input
              placeholder="Flat ₹150 off creator special"
              value={f.description}
              onChange={(e) => setF({ ...f, description: e.target.value })}
            />
          </div>
        </div>

        {f.scope === 'items' && (
          <div className="field" style={{ border: '1px solid var(--line)', borderRadius: 14, padding: '.8rem', background: 'var(--beige)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '.5rem' }}>
              <label style={{ margin: 0 }}>
                Applicable Products ({f.applicableProductIds.length} selected)
              </label>
              {f.applicableProductIds.length > 0 && (
                <button
                  type="button"
                  className="rm"
                  onClick={() => setF({ ...f, applicableProductIds: [] })}
                >
                  Clear all
                </button>
              )}
            </div>
            <input
              placeholder="Search products by name or category…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              style={{ marginBottom: '.5rem' }}
            />
            <div style={{ maxHeight: 180, overflowY: 'auto', display: 'grid', gap: '.35rem' }}>
              {filteredProducts.map((p) => {
                const checked = f.applicableProductIds.includes(p._id);
                return (
                  <label
                    key={p._id}
                    style={{ display: 'flex', alignItems: 'center', gap: '.5rem', fontSize: '.88rem', cursor: 'pointer' }}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleProduct(p._id)}
                    />
                    <span style={{ flex: 1 }}>{p.name} <small style={{ color: 'var(--ink-soft)' }}>({p.category})</small></span>
                    <b>{inr(p.price)}</b>
                  </label>
                );
              })}
            </div>
            <small style={{ color: 'var(--ink-soft)', display: 'block', marginTop: '.4rem' }}>
              Note: Commission for influencer orders is always earned across all items in the order.
            </small>
          </div>
        )}

        <label style={{ display: 'inline-flex', alignItems: 'center', gap: '.4rem', marginBottom: '.8rem' }}>
          <input
            type="checkbox"
            checked={f.isActive}
            onChange={(e) => setF({ ...f, isActive: e.target.checked })}
          />
          Coupon is Active
        </label>

        <div style={{ display: 'flex', gap: '.6rem', justifyContent: 'flex-end' }}>
          <button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button>
          <button className="btn" disabled={busy}>{busy ? 'Saving…' : 'Save Coupon'}</button>
        </div>
      </form>
    </Modal>
  );
}

/* =========================================================================
   3. PRODUCT COMMISSIONS — inline-editable % per product + bulk-edit option
   ========================================================================= */
export function ProductCommissionsSection() {
  const toast = useToast();
  const [products, setProducts] = useState([]);
  const [drafts, setDrafts] = useState({});
  const [selected, setSelected] = useState([]);
  const [category, setCategory] = useState('');
  const [search, setSearch] = useState('');
  const [bulkPct, setBulkPct] = useState('10');
  const [busyId, setBusyId] = useState(null);

  const load = useCallback(() => {
    api
      .get('/admin/products?limit=48')
      .then((r) => {
        const items = r.data.items || [];
        setProducts(items);
        setDrafts(Object.fromEntries(items.map((p) => [p._id, String(p.commissionPercent ?? 0)])));
      })
      .catch((e) => toast.err(errMsg(e)));
  }, [toast]);

  useEffect(() => {
    load();
  }, [load]);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (category && p.category !== category) return false;
      if (q && !p.name.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [products, category, search]);

  const allVisibleSelected =
    visible.length > 0 && visible.every((p) => selected.includes(p._id));

  const toggleAllVisible = () => {
    if (allVisibleSelected) {
      const visIds = new Set(visible.map((p) => p._id));
      setSelected((cur) => cur.filter((id) => !visIds.has(id)));
    } else {
      setSelected((cur) => [...new Set([...cur, ...visible.map((p) => p._id)])]);
    }
  };

  const saveSingle = async (p) => {
    const pct = Number(drafts[p._id]);
    if (Number.isNaN(pct) || pct < 0 || pct > 100) {
      return toast.err('Commission must be between 0% and 100%');
    }
    setBusyId(p._id);
    try {
      await api.put(`/admin/products/${p._id}/commission`, { commissionPercent: pct });
      toast.ok(`${p.name}: ${pct}% saved`);
      load();
    } catch (e) {
      toast.err(errMsg(e));
    }
    setBusyId(null);
  };

  const applyBulk = async (applyToAll = false) => {
    const pct = Number(bulkPct);
    if (Number.isNaN(pct) || pct < 0 || pct > 100) {
      return toast.err('Commission must be between 0% and 100%');
    }
    setBusyId('bulk');
    try {
      const body = applyToAll
        ? { applyToAll: true, ...(category ? { category } : {}), commissionPercent: pct }
        : { productIds: selected, commissionPercent: pct };
      const r = await api.put('/admin/products/commissions/bulk', body);
      toast.ok(`Updated ${r.data.updatedCount} product(s) to ${pct}%`);
      setSelected([]);
      load();
    } catch (e) {
      toast.err(errMsg(e));
    }
    setBusyId(null);
  };

  return (
    <>
      <h1 className="page-title">Product Commissions</h1>

      <AdminToolbar
        label="Filters & Bulk Actions"
        badge={selected.length ? `${selected.length} selected` : [search.trim(), category].filter(Boolean).length || ''}
      >
        <div className="admin-tb-group">
          <div>
            <label className="admin-tb-label">Search</label>
            <input placeholder="Filter products…" value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          <div>
            <label className="admin-tb-label">Category</label>
            <select value={category} onChange={(e) => setCategory(e.target.value)}>
              <option value="">All Categories</option>
              {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
        </div>

        <div className="admin-tb-group admin-tb-bulk">
          <div>
            <label className="admin-tb-label">Bulk Commission %</label>
            <input
              type="number"
              min="0"
              max="100"
              step="0.5"
              className="admin-bulk-input"
              value={bulkPct}
              onChange={(e) => setBulkPct(e.target.value)}
            />
          </div>
          <button
            type="button"
            className="btn btn-sm"
            disabled={busyId === 'bulk' || selected.length === 0}
            onClick={() => applyBulk(false)}
          >
            Apply to Selected ({selected.length})
          </button>
          <button
            type="button"
            className="btn btn-sm btn-ghost"
            disabled={busyId === 'bulk' || visible.length === 0}
            onClick={() => applyBulk(true)}
          >
            Apply to All {category || 'Products'}
          </button>
        </div>
      </AdminToolbar>

      <div className="admin-mobile-selectall">
        <label>
          <input
            type="checkbox"
            checked={allVisibleSelected}
            onChange={toggleAllVisible}
            aria-label="Select all visible products"
          />
          <span>Select all visible ({visible.length})</span>
        </label>
        {selected.length > 0 && <small>{selected.length} selected</small>}
      </div>

      <div className="tbl-wrap">
        <table>
          <thead>
            <tr>
              <th style={{ width: 38 }}>
                <input
                  type="checkbox"
                  checked={allVisibleSelected}
                  onChange={toggleAllVisible}
                  aria-label="Select all visible products"
                />
              </th>
              <th />
              <th>Product</th>
              <th>Category</th>
              <th>Price</th>
              <th>Commission %</th>
              <th>Creator Earns / Unit</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {visible.length === 0 && (
              <tr>
                <td className="c-empty" colSpan={8} style={{ textAlign: 'center', padding: '1.5rem', color: 'var(--ink-soft)' }}>
                  No products match the current filters.
                </td>
              </tr>
            )}
            {visible.map((p) => {
              const curVal = drafts[p._id] ?? String(p.commissionPercent ?? 0);
              const numVal = Math.max(0, Math.min(100, Number(curVal) || 0));
              const changed = Number(curVal) !== Number(p.commissionPercent ?? 0);
              return (
                <tr key={p._id} className="has-media has-check">
                  <td className="c-check">
                    <input
                      type="checkbox"
                      checked={selected.includes(p._id)}
                      onChange={() =>
                        setSelected((cur) =>
                          cur.includes(p._id) ? cur.filter((x) => x !== p._id) : [...cur, p._id]
                        )
                      }
                      aria-label={`Select ${p.name}`}
                    />
                  </td>
                  <td className="c-img"><img src={img(p.images?.[0])} alt={p.name} /></td>
                  <td className="c-name"><b>{p.name}</b></td>
                  <td data-label="Category">{p.category}</td>
                  <td data-label="Price">{inr(p.price)}</td>
                  <td data-label="Commission %">
                    <input
                      type="number"
                      min="0"
                      max="100"
                      step="0.5"
                      className="admin-inline-pct"
                      value={curVal}
                      onChange={(e) => setDrafts({ ...drafts, [p._id]: e.target.value })}
                      onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); saveSingle(p); } }}
                      aria-label={`Commission percent for ${p.name}`}
                    />
                  </td>
                  <td data-label="Creator Earns / Unit"><b>{inr((p.price * numVal) / 100)}</b></td>
                  <td className="c-act">
                    <button
                      type="button"
                      className="btn btn-sm"
                      disabled={!changed || busyId === p._id}
                      onClick={() => saveSingle(p)}
                    >
                      {busyId === p._id ? 'Saving…' : 'Save'}
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}

/* =========================================================================
   4. COMMISSION LEDGER — per-order ledger, running payable totals, filters, bulk mark-paid, CSV export
   ========================================================================= */
export function CommissionLedgerSection() {
  const toast = useToast();
  const [orders, setOrders] = useState([]);
  const [payables, setPayables] = useState([]);
  const [filterInf, setFilterInf] = useState('');
  const [filterStatus, setFilterStatus] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [selected, setSelected] = useState([]);
  const [busy, setBusy] = useState(false);

  const buildParams = useCallback(() => {
    const p = {};
    if (filterInf) p.influencerId = filterInf;
    if (filterStatus) p.commissionStatus = filterStatus;
    if (fromDate) p.from = fromDate;
    if (toDate) p.to = toDate;
    return p;
  }, [filterInf, filterStatus, fromDate, toDate]);

  const load = useCallback(() => {
    api
      .get('/admin/commissions/ledger', { params: buildParams() })
      .then((r) => {
        setOrders(r.data.orders || []);
        setPayables(r.data.payablesByInfluencer || []);
      })
      .catch((e) => toast.err(errMsg(e)));
  }, [buildParams, toast]);

  useEffect(() => {
    load();
  }, [load]);

  const eligiblePendingIds = useMemo(
    () =>
      orders
        .filter((o) => o.status !== 'cancelled' && o.commissionStatus === 'pending' && o.commissionEarned > 0)
        .map((o) => o._id),
    [orders]
  );

  const allPendingSelected =
    eligiblePendingIds.length > 0 && eligiblePendingIds.every((id) => selected.includes(id));

  const toggleAllPending = () => {
    if (allPendingSelected) setSelected([]);
    else setSelected(eligiblePendingIds);
  };

  const markPaid = async (payload) => {
    setBusy(true);
    try {
      const r = await api.put('/admin/commissions/mark-paid', payload);
      toast.ok(`Marked ${r.data.updatedCount} order(s) paid (${inr(r.data.totalPaid)})`);
      setSelected([]);
      load();
    } catch (e) {
      toast.err(errMsg(e));
    }
    setBusy(false);
  };

  const exportCsv = async () => {
    try {
      const r = await api.get('/admin/commissions/ledger', {
        params: { ...buildParams(), format: 'csv' },
        responseType: 'blob',
      });
      const url = URL.createObjectURL(new Blob([r.data], { type: 'text/csv;charset=utf-8;' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = `glamarc-commission-ledger-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast.ok('CSV exported ✦');
    } catch (e) {
      toast.err(errMsg(e));
    }
  };

  return (
    <>
      <div className="admin-head-row">
        <h1 className="page-title" style={{ margin: 0 }}>Commission Ledger</h1>
        <div style={{ display: 'flex', gap: '.6rem', flexWrap: 'wrap' }}>
          {selected.length > 0 && (
            <button className="btn btn-sm" disabled={busy} onClick={() => markPaid({ orderIds: selected })}>
              Mark Selected Paid ({selected.length})
            </button>
          )}
          <button type="button" className="btn btn-sm btn-ghost" onClick={exportCsv}>
            Export CSV
          </button>
        </div>
      </div>

      {/* Running Payable Totals per Influencer */}
      <div className="panel" style={{ marginBottom: '1rem' }}>
        <h3 style={{ marginBottom: '.6rem' }}>Running Payable Total per Influencer</h3>
        {payables.length === 0 ? (
          <small style={{ color: 'var(--ink-soft)' }}>No influencers added yet.</small>
        ) : (
          <div className="tbl-wrap">
            <table style={{ minWidth: 520 }}>
              <thead>
                <tr>
                  <th>Influencer</th>
                  <th>Payout Details</th>
                  <th>Lifetime Earned</th>
                  <th>Paid</th>
                  <th>Payable (Pending)</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {payables.map((p) => (
                  <tr key={p.influencerId}>
                    <td className="c-head"><div><b>{p.name}</b><br /><small style={{ color: 'var(--ink-soft)' }}>{p.email}</small></div></td>
                    <td data-label="Payout Details">
                      <small>
                        {p.payoutDetails?.method === 'bank'
                          ? `Bank: ${p.payoutDetails?.bankInfo || '—'}`
                          : `UPI: ${p.payoutDetails?.upiId || '—'}`}
                      </small>
                    </td>
                    <td data-label="Lifetime Earned">{inr(p.lifetimeEarned)}</td>
                    <td data-label="Paid" style={{ color: '#1b8a4b' }}>{inr(p.paidTotal)}</td>
                    <td data-label="Payable (Pending)">
                      <span>
                        <b style={{ color: p.pendingTotal > 0 ? '#c0143c' : 'var(--ink-soft)' }}>
                          {inr(p.pendingTotal)}
                        </b>
                        {p.pendingOrders > 0 && <small> ({p.pendingOrders} orders)</small>}
                      </span>
                    </td>
                    <td className="c-act">
                      {p.pendingTotal > 0 && (
                        <button
                          type="button"
                          className="btn btn-sm"
                          disabled={busy}
                          onClick={() => markPaid({ influencerId: p.influencerId })}
                        >
                          Mark as Paid
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Filters */}
      <AdminToolbar
        label="Filters"
        badge={[filterInf, filterStatus, fromDate, toDate].filter(Boolean).length || ''}
      >
        <div className="admin-tb-group">
          <div>
            <label className="admin-tb-label">Influencer</label>
            <select value={filterInf} onChange={(e) => setFilterInf(e.target.value)} aria-label="Filter ledger by influencer">
              <option value="">All Influencers</option>
              {payables.map((p) => (
                <option key={p.influencerId} value={p.influencerId}>{p.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="admin-tb-label">Status</label>
            <select value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)} aria-label="Filter ledger by status">
              <option value="">All Statuses</option>
              <option value="pending">Pending</option>
              <option value="paid">Paid</option>
            </select>
          </div>
          <div>
            <label className="admin-tb-label">From Date</label>
            <input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} />
          </div>
          <div>
            <label className="admin-tb-label">To Date</label>
            <input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} />
          </div>
          {(filterInf || filterStatus || fromDate || toDate) && (
            <button
              type="button"
              className="btn btn-sm btn-ghost"
              onClick={() => {
                setFilterInf('');
                setFilterStatus('');
                setFromDate('');
                setToDate('');
              }}
            >
              Reset Filters
            </button>
          )}
        </div>
      </AdminToolbar>

      {eligiblePendingIds.length > 0 && (
        <div className="admin-mobile-selectall">
          <label>
            <input
              type="checkbox"
              checked={allPendingSelected}
              onChange={toggleAllPending}
              aria-label="Select all pending rows"
            />
            <span>Select all pending ({eligiblePendingIds.length})</span>
          </label>
          {selected.length > 0 && <small>{selected.length} selected</small>}
        </div>
      )}

      {/* Ledger Table */}
      <div className="tbl-wrap">
        <table>
          <thead>
            <tr>
              <th style={{ width: 38 }}>
                <input
                  type="checkbox"
                  checked={allPendingSelected}
                  onChange={toggleAllPending}
                  aria-label="Select all pending rows"
                />
              </th>
              <th>Date</th>
              <th>Order ID</th>
              <th>Influencer</th>
              <th>Coupon</th>
              <th>Order Value</th>
              <th>Discount Given</th>
              <th>Commission Earned</th>
              <th>Commission Status</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {orders.length === 0 && (
              <tr>
                <td className="c-empty" colSpan={10} style={{ textAlign: 'center', padding: '1.5rem', color: 'var(--ink-soft)' }}>
                  No coupon-linked orders found for this filter.
                </td>
              </tr>
            )}
            {orders.map((o) => {
              const isCancelled = o.status === 'cancelled';
              const canMark = !isCancelled && o.commissionStatus === 'pending' && o.commissionEarned > 0;
              return (
                <tr key={o._id} className={canMark ? 'has-check' : ''}>
                  <td className="c-check">
                    {canMark && (
                      <input
                        type="checkbox"
                        checked={selected.includes(o._id)}
                        onChange={() =>
                          setSelected((cur) =>
                            cur.includes(o._id) ? cur.filter((x) => x !== o._id) : [...cur, o._id]
                          )
                        }
                        aria-label={`Select order ${o.orderNo}`}
                      />
                    )}
                  </td>
                  <td data-label="Date">{new Date(o.createdAt).toLocaleDateString('en-IN')}</td>
                  <td className="c-head">
                    <div>
                      <b>{o.orderNo}</b>
                      <br />
                      <small style={{ color: 'var(--ink-soft)' }}>{o.status}</small>
                    </div>
                  </td>
                  <td data-label="Influencer">{o.influencerId?.name || <small style={{ color: 'var(--ink-soft)' }}>Store Coupon</small>}</td>
                  <td data-label="Coupon"><b>{o.couponCode || '—'}</b></td>
                  <td data-label="Order Value">{inr(o.totalPrice)}</td>
                  <td data-label="Discount Given">− {inr(o.discountAmount ?? o.discount ?? 0)}</td>
                  <td data-label="Commission Earned">
                    <b>{isCancelled ? inr(0) : inr(o.commissionEarned || 0)}</b>
                  </td>
                  <td data-label="Commission Status">
                    <div style={{ textAlign: 'right' }}>
                      {isCancelled ? (
                        <span className="status cancelled">order cancelled</span>
                      ) : (
                        <span className={`status ${o.commissionStatus === 'paid' ? 'paid' : 'pending'}`}>
                          {o.commissionStatus || 'pending'}
                        </span>
                      )}
                      {o.commissionPaidAt && (
                        <div style={{ fontSize: '.74rem', color: 'var(--ink-soft)' }}>
                          {new Date(o.commissionPaidAt).toLocaleDateString('en-IN')}
                        </div>
                      )}
                    </div>
                  </td>
                  <td className="c-act">
                    {canMark && (
                      <button
                        type="button"
                        className="btn btn-sm"
                        disabled={busy}
                        onClick={() => markPaid({ orderIds: [o._id] })}
                      >
                        Mark as Paid
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}
