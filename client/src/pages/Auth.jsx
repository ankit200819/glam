import { useEffect, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { errMsg } from '../lib/api';
import { useAuth, useToast } from '../context/Store';
import { sound } from '../lib/sound';
import { Icon, Modal, Petals, useTitle } from '../components/Common';

function AuthForm({ mode }) {
  const isReg = mode === 'register';
  useTitle(isReg ? 'Create Account' : 'Login');
  const { user, login, sendOtp, verifyOtp } = useAuth();
  const toast = useToast();
  const nav = useNavigate();
  const loc = useLocation();
  const [method, setMethod] = useState('otp');
  const [f, setF] = useState({ name: '', email: '', phone: '', password: '', otp: '' });
  const [showPw, setShowPw] = useState(false);
  const [otpSent, setOtpSent] = useState(false);
  const [otpInfo, setOtpInfo] = useState({ isNewUser: false, devMode: false });
  const [cooldown, setCooldown] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const to = loc.state?.from || '/';

  useEffect(() => {
    if (cooldown <= 0) return undefined;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  if (user) return <Navigate to={user.role === 'admin' && !isReg && to === '/' ? '/admin' : to} replace />;
  const on = (k) => (e) => setF({ ...f, [k]: e.target.value });

  const done = (u, isNew) => {
    sound.chime();
    toast.ok(`Welcome${isNew ? '' : ' back'}, ${u.name.split(' ')[0]} ✦`);
    nav(u.role === 'admin' && !isReg && to === '/' ? '/admin' : to, { replace: true });
  };

  const validateSignupFields = () => {
    if (f.name.trim().length < 2) return 'Enter your full name (min 2 characters)';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email.trim())) return 'Enter a valid email address';
    if (f.phone.trim() && !/^[6-9]\d{9}$/.test(f.phone.trim())) return 'Enter a valid 10 digit mobile number';
    if (f.password.length < 8 || !/[A-Za-z]/.test(f.password) || !/\d/.test(f.password)) {
      return 'Password needs at least 8 characters with a letter and a number';
    }
    return '';
  };

  const requestOtp = async (purpose = 'login') => {
    if (purpose === 'register') {
      const msg = validateSignupFields();
      if (msg) { setError(msg); sound.error(); return; }
    } else if (!f.email.trim()) {
      setError('Please enter your email address');
      sound.error();
      return;
    }

    setBusy(true); setError('');
    try {
      const r = await sendOtp(f.email.trim(), purpose);
      setOtpSent(true);
      setF((cur) => ({ ...cur, otp: '' }));
      setOtpInfo({ isNewUser: Boolean(r.isNewUser), devMode: Boolean(r.devMode) });
      setCooldown(r.cooldownSec || 45);
      sound.sparkle();
      toast.ok(r.devMode ? 'OTP printed in server terminal (dev mode)' : 'Verification OTP sent to your Gmail ✦');
    } catch (er) { setError(errMsg(er)); sound.error(); }
    setBusy(false);
  };

  const submit = async (e) => {
    e.preventDefault();
    const usesOtp = isReg || method === 'otp';
    if (usesOtp) {
      const purpose = isReg ? 'register' : 'login';
      if (!otpSent) return requestOtp(purpose);
      if (f.otp.trim().length !== 6) {
        setError('Incorrect OTP');
        setCooldown(0);
        sound.error();
        return;
      }
      setBusy(true); setError('');
      try {
        const body = isReg
          ? {
              purpose: 'register',
              name: f.name.trim(),
              email: f.email.trim(),
              phone: f.phone.trim() || undefined,
              password: f.password,
              otp: f.otp.trim(),
            }
          : {
              purpose: 'login',
              email: f.email.trim(),
              otp: f.otp.trim(),
              ...(otpInfo.isNewUser && f.name.trim() ? { name: f.name.trim() } : {}),
            };
        const u = await verifyOtp(body);
        done(u, isReg || otpInfo.isNewUser);
      } catch (er) {
        setError(errMsg(er));
        setF((cur) => ({ ...cur, otp: '' }));
        setCooldown(0);
        sound.error();
      }
      setBusy(false);
      return;
    }

    setBusy(true); setError('');
    try {
      const u = await login(f.email, f.password);
      done(u, false);
    } catch (er) { setError(errMsg(er)); sound.error(); }
    setBusy(false);
  };

  const switchMethod = (m) => {
    setMethod(m);
    setError('');
  };

  const resetOtpStep = () => {
    setOtpSent(false);
    setF((cur) => ({ ...cur, otp: '' }));
    setError('');
  };

  return (
    <div className="auth-wrap" style={{ position: 'relative', overflow: 'hidden' }}>
      <Petals n={8} />
      <motion.div className="panel auth-card" style={{ position: 'relative', zIndex: 2 }} initial={{ opacity: 0, y: 40, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ type: 'spring', damping: 20 }}>
        <div className="brand-word" onClick={() => sound.logo()} style={{ fontSize: '2.75rem', marginBottom: '.4rem', cursor: 'pointer' }}>Glamarc</div>
        <h1 style={{ fontSize: '1.8rem' }}>{isReg ? 'Join the Glam Club' : 'Welcome back'}</h1>

        <form onSubmit={submit} noValidate>
          {isReg ? (
            <>
              <div className="field">
                <label htmlFor="n">Full name</label>
                <input id="n" value={f.name} onChange={on('name')} autoComplete="name" disabled={otpSent} required />
              </div>
              <div className="field">
                <label htmlFor="e">Email</label>
                <input id="e" type="email" value={f.email} onChange={on('email')} autoComplete="email" placeholder="you@gmail.com" disabled={otpSent} required />
              </div>
              <div className="field">
                <label htmlFor="p">Mobile (optional)</label>
                <input id="p" inputMode="numeric" maxLength={10} value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value.replace(/\D/g, '').slice(0, 10) })} autoComplete="tel" disabled={otpSent} />
              </div>
              <div className="field">
                <label htmlFor="pw">Password</label>
                <div className="prof-pw-wrap">
                  <input id="pw" type={showPw ? 'text' : 'password'} value={f.password} onChange={on('password')} autoComplete="new-password" placeholder="Min 8 chars, letter + number" disabled={otpSent} required />
                  <button type="button" className="prof-eye-btn" onClick={() => setShowPw((s) => !s)} aria-label={showPw ? 'Hide password' : 'Show password'}>
                    <Icon n={showPw ? 'eyeOff' : 'eye'} />
                  </button>
                </div>
              </div>

              {otpSent && (
                <div style={{ background: 'var(--beige)', border: '1px solid var(--line)', borderRadius: 14, padding: '.75rem .85rem', marginBottom: '.85rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '.5rem', fontSize: '.82rem', color: 'var(--ink-soft)', marginBottom: '.45rem' }}>
                    <span>
                      {otpInfo.devMode ? 'Dev terminal OTP for ' : 'Code sent to '}
                      <strong style={{ color: 'var(--ink)' }}>{f.email.trim()}</strong>
                    </span>
                    <button type="button" onClick={resetOtpStep} style={{ background: 'none', border: 0, color: 'var(--berry)', fontWeight: 600, cursor: 'pointer', padding: 0 }}>
                      Edit
                    </button>
                  </div>
                  <div style={{ display: 'flex', gap: '.5rem', alignItems: 'center' }}>
                    <input
                      id="otp"
                      aria-label="6-digit email OTP"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      maxLength={6}
                      value={f.otp}
                      onChange={(e) => setF({ ...f, otp: e.target.value.replace(/\D/g, '').slice(0, 6) })}
                      placeholder="6-digit OTP"
                      style={{ flex: 1, textAlign: 'center', letterSpacing: '.35em', fontWeight: 600, padding: '.55rem .7rem' }}
                      required
                    />
                    <button
                      type="button"
                      className="btn btn-sm btn-ghost"
                      disabled={busy || cooldown > 0}
                      onClick={() => requestOtp('register')}
                      style={{ whiteSpace: 'nowrap' }}
                    >
                      {cooldown > 0 ? `Resend (${cooldown}s)` : 'Resend'}
                    </button>
                  </div>
                </div>
              )}

              {error && (
                <div className="err-text" role="alert" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '.5rem' }}>
                  <span>{error}</span>
                  {otpSent && cooldown === 0 && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => requestOtp('register')}
                      style={{ background: 'none', border: 0, color: 'var(--berry)', fontWeight: 600, fontSize: '.85rem', cursor: 'pointer', padding: 0, textDecoration: 'underline', whiteSpace: 'nowrap' }}
                    >
                      Resend OTP
                    </button>
                  )}
                </div>
              )}

              <button className="btn btn-block" disabled={busy}>
                {busy ? 'Please wait…' : otpSent ? 'Complete Verify & Create Account' : 'Verify Email'}
              </button>
            </>
          ) : method === 'otp' ? (
            <>
              <div className="field">
                <label htmlFor="e">Email</label>
                <input id="e" type="email" value={f.email} onChange={on('email')} autoComplete="email" required placeholder="you@gmail.com" />
              </div>

              {error && !otpSent && <p className="err-text" role="alert">{error}</p>}
              <button className="btn btn-block" disabled={busy}>
                {busy && !otpSent ? 'Please wait…' : 'Login'}
              </button>
            </>
          ) : (
            <>
              <div className="field"><label htmlFor="e">Email</label><input id="e" type="email" value={f.email} onChange={on('email')} autoComplete="email" required /></div>
              <div className="field">
                <label htmlFor="pw">Password</label>
                <div className="prof-pw-wrap">
                  <input id="pw" type={showPw ? 'text' : 'password'} value={f.password} onChange={on('password')} autoComplete="current-password" required />
                  <button type="button" className="prof-eye-btn" onClick={() => setShowPw((s) => !s)} aria-label={showPw ? 'Hide password' : 'Show password'}>
                    <Icon n={showPw ? 'eyeOff' : 'eye'} />
                  </button>
                </div>
              </div>
              {error && <p className="err-text" role="alert">{error}</p>}
              <button className="btn btn-block" disabled={busy}>{busy ? 'Please wait…' : 'Login'}</button>
            </>
          )}
        </form>

        {!isReg && (
          <button
            type="button"
            onClick={() => switchMethod(method === 'otp' ? 'password' : 'otp')}
            style={{ background: 'none', border: 0, color: 'var(--ink-soft)', fontSize: '.84rem', marginTop: '.75rem', cursor: 'pointer', textDecoration: 'underline' }}
          >
            {method === 'otp' ? 'Use password instead' : 'Use email OTP instead'}
          </button>
        )}

        <p style={{ fontSize: '.9rem', color: 'var(--ink-soft)', marginTop: '.9rem' }}>{isReg ? <>Already a member? <Link to="/login" state={loc.state} style={{ color: 'var(--berry)' }}>Login</Link></> : <>New to Glamarc? <Link to="/register" state={loc.state} style={{ color: 'var(--berry)' }}>Create an account</Link></>}</p>
      </motion.div>

      <AnimatePresence>
        {!isReg && method === 'otp' && otpSent && (
          <Modal onClose={resetOtpStep}>
            <div style={{ textAlign: 'center', maxWidth: 400, margin: '0 auto' }}>
              <div className="brand-word" onClick={() => sound.logo()} style={{ fontSize: '2.35rem', marginBottom: '.3rem', cursor: 'pointer' }}>Glamarc</div>
              <h2 style={{ marginBottom: '.35rem' }}>Verify OTP</h2>
              <p style={{ fontSize: '.88rem', color: 'var(--ink-soft)', marginBottom: '1rem' }}>
                {otpInfo.devMode ? 'Dev mode: check the server terminal for the OTP sent to ' : 'Enter the 6-digit code sent to '}
                <strong style={{ color: 'var(--ink)' }}>{f.email.trim()}</strong>
                {' · '}
                <button type="button" onClick={resetOtpStep} style={{ background: 'none', border: 0, color: 'var(--berry)', fontWeight: 600, cursor: 'pointer', padding: 0, textDecoration: 'underline' }}>
                  Change
                </button>
              </p>

              <form onSubmit={submit} noValidate style={{ textAlign: 'left' }}>
                {otpInfo.isNewUser && (
                  <div className="field">
                    <label htmlFor="otp-name">Full name (optional)</label>
                    <input id="otp-name" value={f.name} onChange={on('name')} autoComplete="name" placeholder="How should we greet you?" />
                  </div>
                )}

                <div className="field">
                  <label htmlFor="otp">6-digit OTP</label>
                  <input
                    id="otp"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    autoFocus
                    maxLength={6}
                    value={f.otp}
                    onChange={(e) => setF({ ...f, otp: e.target.value.replace(/\D/g, '').slice(0, 6) })}
                    placeholder="••••••"
                    style={{ textAlign: 'center', letterSpacing: '.45em', fontSize: '1.35rem', fontWeight: 600 }}
                    required
                  />
                </div>

                {error && (
                  <div className="err-text" role="alert" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '.5rem' }}>
                    <span>{error}</span>
                    {cooldown === 0 && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => requestOtp('login')}
                        style={{ background: 'none', border: 0, color: 'var(--berry)', fontWeight: 600, fontSize: '.85rem', cursor: 'pointer', padding: 0, textDecoration: 'underline', whiteSpace: 'nowrap' }}
                      >
                        Resend OTP
                      </button>
                    )}
                  </div>
                )}

                <button className="btn btn-block" disabled={busy}>
                  {busy ? 'Verifying…' : 'Verify & Login'}
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-block"
                  style={{ marginTop: '.65rem' }}
                  disabled={busy || cooldown > 0}
                  onClick={() => requestOtp('login')}
                >
                  {cooldown > 0 ? `Resend OTP (${cooldown}s)` : 'Resend OTP'}
                </button>
              </form>
            </div>
          </Modal>
        )}
      </AnimatePresence>
    </div>
  );
}
export const Login = () => <AuthForm mode="login" />;
export const Register = () => <AuthForm mode="register" />;
