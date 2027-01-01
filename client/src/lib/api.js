import axios from 'axios';

export const API_ORIGIN = import.meta.env.VITE_API_URL || '';

export const api = axios.create({
  baseURL: `${API_ORIGIN}/api`,
  withCredentials: true, // httpOnly auth + refresh cookies
  headers: { 'X-Requested-With': 'XMLHttpRequest' }, // CSRF header expected by server
  timeout: 20000,
});

// Silent refresh interceptor + non-JSON guard (prevents SPA HTML fallbacks from crashing React state)
let refreshing = null;
api.interceptors.response.use(
  (res) => {
    if (res.config?.responseType !== 'blob' && (typeof res.data !== 'object' || res.data === null)) {
      const e = new Error('Invalid API response');
      e.response = {
        status: 502,
        data: { message: 'API returned HTML instead of JSON. On Vercel, set Root Directory to empty (repo root), not "client".' },
      };
      return Promise.reject(e);
    }
    return res;
  },
  async (err) => {
    const cfg = err?.config;
    const url = cfg?.url || '';
    if (
      err?.response?.status === 401 &&
      cfg &&
      !cfg._retried &&
      !url.includes('/auth/login') &&
      !url.includes('/auth/otp') &&
      !url.includes('/auth/register') &&
      !url.includes('/auth/refresh')
    ) {
      cfg._retried = true;
      try {
        refreshing = refreshing || api.post('/auth/refresh').finally(() => { refreshing = null; });
        await refreshing;
        return api(cfg);
      } catch {
        // Refresh failed -> fall through to original 401
      }
    }
    return Promise.reject(err);
  }
);

export const errMsg = (e) =>
  e?.response?.data?.details?.[0]?.message ||
  e?.response?.data?.message ||
  (e?.code === 'ECONNABORTED' ? 'Request timed out' : e?.message === 'Network Error' ? 'Cannot reach server' : 'Something went wrong');

// product images: /uploads/* live on the API host, /products/* live in the client's public folder
export const img = (u) => (!u ? '/images/logo.png' : u.startsWith('/uploads') ? `${API_ORIGIN}${u}` : u);

export const inr = (n) => '₹' + Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });
export const short = (n) => (n >= 1000 ? (n / 1000).toFixed(n >= 10000 ? 0 : 1).replace('.0', '') + 'k' : String(n));
export const pct = (mrp, price) => (mrp > price ? Math.round(((mrp - price) / mrp) * 100) : 0);
export const CATEGORIES = ['Rings', 'Earrings', 'Necklaces', 'Bracelets', 'Watches', 'Gifts'];
export const categoryLabel = (c) => (c === 'Gifts' ? 'Hampers' : c === 'Necklaces' ? 'Pendants' : c);

export function loadRazorpay() {
  return new Promise((resolve, reject) => {
    if (window.Razorpay) return resolve(window.Razorpay);
    const s = document.createElement('script');
    s.src = 'https://checkout.razorpay.com/v1/checkout.js';
    s.onload = () => resolve(window.Razorpay);
    s.onerror = () => reject(new Error('Could not load Razorpay. Check your internet.'));
    document.body.appendChild(s);
  });
}
