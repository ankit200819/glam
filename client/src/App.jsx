import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import { AnimatePresence, LayoutGroup } from 'framer-motion';
import { useAuth } from './context/Store';
import { BottomNav, CartDrawer, Footer, Header } from './components/Layout';
import { SparkleCursor } from './components/Common';
import Intro from './components/Intro';
import Home from './pages/Home';
import Shop from './pages/Shop';
import ProductPage from './pages/ProductPage';
import { CartPage, Checkout, OrderPage } from './pages/Checkout';
import { Login, Register } from './pages/Auth';
import Account from './pages/Account';
import { NotFound, StaticPage, Blog } from './pages/Static';

const Admin = lazy(() => import('./pages/admin/Admin'));

function ScrollTop() {
  const { pathname } = useLocation();
  useEffect(() => { window.scrollTo({ top: 0, behavior: 'instant' }); }, [pathname]);
  return null;
}

export function RequireAuth({ admin = false }) {
  const { user, ready, isAdmin } = useAuth();
  const loc = useLocation();
  if (!ready) return <div className="page container" style={{ textAlign: 'center' }}>Loading…</div>;
  if (!user) return <Navigate to="/login" state={{ from: loc.pathname + loc.search }} replace />;
  if (admin && !isAdmin) return <Navigate to="/" replace />;
  return <Outlet />;
}

function Shell({ introDone }) {
  const loc = useLocation();
  return (
    <>
      <Header showLogo={introDone} />
      <main key={loc.pathname} className="page-fade"><Outlet /></main>
      <Footer />
      <CartDrawer />
      <BottomNav />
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
          <Route path="/admin/*" element={<Suspense fallback={<div className="page container">Loading admin…</div>}><Admin /></Suspense>} />
        </Route>
      </Routes>
    </LayoutGroup>
  );
}
