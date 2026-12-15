import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import User from '../models/User.js';
import { ApiError, asyncHandler, safeEqual } from '../utils/helpers.js';

export const COOKIE_NAME = 'glamarc_token';
export const REFRESH_COOKIE_NAME = 'glamarc_refresh';

const sha256 = (s) => crypto.createHash('sha256').update(String(s)).digest('hex');

export function signAccessToken(user) {
  return jwt.sign(
    { id: user._id, role: user.role, tv: user.tokenVersion || 0, typ: 'access' },
    env.JWT_SECRET,
    { expiresIn: env.JWT_ACCESS_EXPIRES_IN, algorithm: 'HS256' }
  );
}

// Backwards-compatible alias
export const signToken = signAccessToken;

export function signRefreshToken(user, jti) {
  return jwt.sign(
    { id: user._id, jti, tv: user.tokenVersion || 0, typ: 'refresh' },
    env.JWT_REFRESH_SECRET,
    { expiresIn: env.JWT_REFRESH_EXPIRES_IN, algorithm: 'HS256' }
  );
}

export function setAuthCookie(res, accessToken, refreshToken) {
  const base = {
    httpOnly: true,
    secure: env.COOKIE_SECURE,
    sameSite: env.COOKIE_SAMESITE,
  };
  res.cookie(COOKIE_NAME, accessToken, {
    ...base,
    maxAge: 15 * 60 * 1000, // 15 minutes
    path: '/',
  });
  if (refreshToken) {
    res.cookie(REFRESH_COOKIE_NAME, refreshToken, {
      ...base,
      maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
      path: '/api',
    });
  }
}

export async function issueSession(res, user) {
  const jti = crypto.randomBytes(24).toString('hex');
  const hash = sha256(jti);
  await User.updateOne({ _id: user._id }, { $set: { refreshTokenHash: hash } });
  const access = signAccessToken(user);
  const refresh = signRefreshToken(user, jti);
  setAuthCookie(res, access, refresh);
  return { access, refresh };
}

export const clearAuthCookie = (res) => {
  const base = { httpOnly: true, secure: env.COOKIE_SECURE, sameSite: env.COOKIE_SAMESITE };
  res.clearCookie(COOKIE_NAME, { ...base, path: '/' });
  res.clearCookie(REFRESH_COOKIE_NAME, { ...base, path: '/api' });
};

export async function revokeUserSession(res, userId) {
  clearAuthCookie(res);
  if (userId) {
    await User.updateOne({ _id: userId }, { $unset: { refreshTokenHash: 1 }, $inc: { tokenVersion: 1 } }).catch(() => {});
  }
}

export async function rotateRefreshSession(req, res) {
  return tryRefresh(req, res);
}

async function tryRefresh(req, res) {
  const raw = req.cookies?.[REFRESH_COOKIE_NAME];
  if (!raw) return null;
  try {
    const payload = jwt.verify(raw, env.JWT_REFRESH_SECRET, { algorithms: ['HS256'] });
    if (payload.typ !== 'refresh' || !payload.jti) return null;
    const user = await User.findById(payload.id).select('+passwordChangedAt +refreshTokenHash +tokenVersion');
    if (!user || !user.isActive || !user.refreshTokenHash) return null;
    if ((user.tokenVersion || 0) !== (payload.tv || 0)) return null;
    if (user.passwordChangedAt && payload.iat * 1000 < user.passwordChangedAt.getTime()) return null;
    if (!safeEqual(user.refreshTokenHash, sha256(payload.jti))) {
      // Refresh token reuse detected -> invalidate all sessions for this user
      await User.updateOne({ _id: user._id }, { $unset: { refreshTokenHash: 1 }, $inc: { tokenVersion: 1 } });
      if (res) clearAuthCookie(res);
      return null;
    }
    if (res && !res.headersSent) await issueSession(res, user);
    return user;
  } catch {
    return null;
  }
}

export async function loadUser(req, res) {
  const token = req.cookies?.[COOKIE_NAME];
  if (token) {
    try {
      const payload = jwt.verify(token, env.JWT_SECRET, { algorithms: ['HS256'] });
      if (!payload.typ || payload.typ === 'access') {
        const user = await User.findById(payload.id).select('+passwordChangedAt +tokenVersion');
        if (user && user.isActive) {
          const tvOk = payload.tv === undefined || (user.tokenVersion || 0) === payload.tv;
          const pwOk = !user.passwordChangedAt || payload.iat * 1000 >= user.passwordChangedAt.getTime();
          if (tvOk && pwOk) return user;
        }
      }
    } catch {
      // Access token expired or invalid -> fall through to refresh token check
    }
  }
  return tryRefresh(req, res);
}

export const protect = asyncHandler(async (req, res, next) => {
  const user = await loadUser(req, res);
  if (!user) throw new ApiError(401, 'Please login to continue');
  req.user = user;
  next();
});

export const optionalAuth = asyncHandler(async (req, res, next) => {
  req.user = await loadUser(req, res);
  next();
});

export const adminOnly = (req, _res, next) => {
  if (req.user?.role !== 'admin') return next(new ApiError(403, 'Admin access only'));
  next();
};

// Lightweight CSRF defence: state-changing requests must carry a custom header.
// Cross-site HTML forms cannot set it, and cross-origin fetch needs a CORS preflight we only allow for CLIENT_URL.
export function csrfHeaderCheck(req, _res, next) {
  const safe = ['GET', 'HEAD', 'OPTIONS'].includes(req.method);
  if (safe) return next();
  if (req.originalUrl.startsWith('/api/payments/webhook')) return next(); // verified by HMAC signature instead
  if (req.get('x-requested-with') !== 'XMLHttpRequest') return next(new ApiError(403, 'Blocked by CSRF protection'));
  next();
}
