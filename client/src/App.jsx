import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import { AnimatePresence, LayoutGroup } from 'framer-motion';
import { useAuth } from './context/Store';
import { BottomNav, CartDrawer, Footer, Header } from './components/Layout';
import { CookieNotice, ErrorBoundary, SparkleCursor } from './components/Common';
import Intro from './components/Intro';
import Home from './pages/Home';

const Shop = lazy(() => import('./pages/Shop'));
const ProductPage = lazy(() => import('./pages/ProductPage'));
const CartPage = lazy(() => import('./pages/Checkout').then((m) => ({ default: m.CartPage })));
const Checkout = lazy(() => import('./pages/Checkout').then((m) => ({ default: m.Checkout })));
const OrderPage = lazy(() => import('./pages/Checkout').then((m) => ({ default: m.OrderPage })));
const Login = lazy(() => import('./pages/Auth').then((m) => ({ default: m.Login })));
const Register = lazy(() => import('./pages/Auth').then((m) => ({ default: m.Register })));
const Account = lazy(() => import('./pages/Account'));
const StaticPage = lazy(() => import('./pages/Static').then((m) => ({ default: m.StaticPage })));
const Blog = lazy(() => import('./pages/Static').then((m) => ({ default: m.Blog })));
const BlogPost = lazy(() => import('./pages/Static').then((m) => ({ default: m.BlogPost })));
const NotFound = lazy(() => import('./pages/Static').then((m) => ({ default: m.NotFound })));
const Admin = lazy(() => import('./pages/admin/Admin'));

const PageLoader = () => (
  <div className="page container" style={{ textAlign: 'center', color: 'var(--ink-soft)' }} aria-live="polite">
    Loading…
  </div>
);

function ScrollTop() {
  const { pathname } = useLocation();
  useEffect(() => { window.scrollTo({ top: 0, behavior: 'instant' }); }, [pathname]);
  return null;
}

export function RequireAuth({ admin = false }) {
  const { user, ready, isAdmin } = useAuth();
  const loc = useLocation();
  if (!ready) return <PageLoader />;
  if (!user) return <Navigate to="/login" state={{ from: loc.pathname + loc.search }} replace />;
  if (admin && !isAdmin) return <Navigate to="/" replace />;
  return <Outlet />;
}

function Shell({ introDone }) {
  const loc = useLocation();
  return (
    <>
      <a href="#main-content" className="skip-link">Skip to main content</a>
      <Header showLogo={introDone} />
      <main id="main-content" key={loc.pathname} className="page-fade">
        <Suspense fallback={<PageLoader />}>
          <Outlet />
        </Suspense>
      </main>
      <Footer />
      <CartDrawer />
      <BottomNav />
      <CookieNotice />
    </>
  );
}

export default function App() {
  const [showIntro, setShowIntro] = useState(() => { try { return !sessionStorage.getItem('glam_intro'); } catch { return true; } });
  const [introDone, setIntroDone] = useState(!showIntro);
  const done = useCallback(() => {
    try { sessionStorage.setItem('glam_intro', '1'); } catch { /* ignore */ }
    setShowIntro(false);
    setIntroDone(true);
  }, []);

  return (
    <ErrorBoundary>
      <LayoutGroup>
        <SparkleCursor />
        <ScrollTop />
        <AnimatePresence>{showIntro && <Intro onDone={done} />}</AnimatePresence>
        <Routes>
          <Route element={<Shell introDone={introDone} />}>
            <Route path="/" element={<Home />} />
            <Route path="/shop" element={<Shop />} />
            <Route path="/product/:slug" element={<ProductPage />} />
            <Route path="/blog" element={<Blog />} />
            <Route path="/blog/:slug" element={<BlogPost />} />
            <Route path="/cart" element={<CartPage />} />
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />
            <Route path="/page/:slug" element={<StaticPage />} />
            <Route element={<RequireAuth />}>
              <Route path="/checkout" element={<Checkout />} />
              <Route path="/order/:id" element={<OrderPage />} />
              <Route path="/account" element={<Account />} />
            </Route>
            <Route path="*" element={<NotFound />} />
          </Route>
          <Route element={<RequireAuth admin />}>
            <Route path="/admin/*" element={<Suspense fallback={<PageLoader />}><Admin /></Suspense>} />
          </Route>
        </Routes>
      </LayoutGroup>
    </ErrorBoundary>
  );
}
