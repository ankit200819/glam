import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { errMsg } from '../lib/api';
import { useAuth, useToast } from '../context/Store';
import { sound } from '../lib/sound';
import { Petals, useTitle } from '../components/Common';

function AuthForm({ mode }) {
  const isReg = mode === 'register';
  useTitle(isReg ? 'Create Account' : 'Login');
  const { user, login, register } = useAuth();
  const toast = useToast();
  const nav = useNavigate();
  const loc = useLocation();
  const [f, setF] = useState({ name: '', email: '', phone: '', password: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const to = loc.state?.from || '/';
  if (user) return <Navigate to={to} replace />;
  const on = (k) => (e) => setF({ ...f, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true); setError('');
    try {
      const u = isReg ? await register({ name: f.name, email: f.email, password: f.password, phone: f.phone || undefined }) : await login(f.email, f.password);
      sound.chime();
      toast.ok(`Welcome${isReg ? '' : ' back'}, ${u.name.split(' ')[0]} ✦`);
      nav(u.role === 'admin' && !isReg && to === '/' ? '/admin' : to, { replace: true });
    } catch (er) { setError(errMsg(er)); sound.error(); }
    setBusy(false);
  };

  return (
    <div className="auth-wrap" style={{ position: 'relative', overflow: 'hidden' }}>
      <Petals n={8} />
      <motion.div className="panel auth-card" style={{ position: 'relative', zIndex: 2 }} initial={{ opacity: 0, y: 40, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ type: 'spring', damping: 20 }}>
        <img src="/images/logo.png" alt="Glamarc" />
        <h1 style={{ fontSize: '1.8rem' }}>{isReg ? 'Join the Glam Club' : 'Welcome back'}</h1>
        <form onSubmit={submit} noValidate>
          {isReg && <div className="field"><label htmlFor="n">Full name</label><input id="n" value={f.name} onChange={on('name')} autoComplete="name" required /></div>}
          <div className="field"><label htmlFor="e">Email</label><input id="e" type="email" value={f.email} onChange={on('email')} autoComplete="email" required /></div>
          {isReg && <div className="field"><label htmlFor="p">Mobile (optional)</label><input id="p" inputMode="numeric" maxLength={10} value={f.phone} onChange={on('phone')} autoComplete="tel" /></div>}
          <div className="field"><label htmlFor="pw">Password</label><input id="pw" type="password" value={f.password} onChange={on('password')} autoComplete={isReg ? 'new-password' : 'current-password'} required placeholder={isReg ? 'Min 8 chars, letter + number' : ''} /></div>
          {error && <p className="err-text" role="alert">{error}</p>}
          <button className="btn btn-block" disabled={busy}>{busy ? 'Please wait…' : isReg ? 'Create Account' : 'Login'}</button>
        </form>
        <p style={{ fontSize: '.9rem', color: 'var(--ink-soft)' }}>{isReg ? <>Already a member? <Link to="/login" state={loc.state} style={{ color: 'var(--berry)' }}>Login</Link></> : <>New to Glamarc? <Link to="/register" state={loc.state} style={{ color: 'var(--berry)' }}>Create an account</Link></>}</p>
      </motion.div>
    </div>
  );
}
export const Login = () => <AuthForm mode="login" />;
export const Register = () => <AuthForm mode="register" />;
