import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import User from '../models/User.js';
import { ApiError, asyncHandler } from '../utils/helpers.js';

export const COOKIE_NAME = 'glamarc_token';

export function signToken(user) {
  return jwt.sign({ id: user._id, role: user.role }, env.JWT_SECRET, {
    expiresIn: env.JWT_EXPIRES_IN,
    algorithm: 'HS256',
  });
}

export function setAuthCookie(res, token) {
  res.cookie(COOKIE_NAME, token, {
    httpOnly: true,
    secure: env.COOKIE_SECURE,
    sameSite: env.COOKIE_SAMESITE,
    maxAge: 7 * 24 * 60 * 60 * 1000,
    path: '/',
  });
}

export const clearAuthCookie = (res) =>
  res.clearCookie(COOKIE_NAME, { httpOnly: true, secure: env.COOKIE_SECURE, sameSite: env.COOKIE_SAMESITE, path: '/' });

async function loadUser(req) {
  const token = req.cookies?.[COOKIE_NAME];
  if (!token) return null;
  try {
    const payload = jwt.verify(token, env.JWT_SECRET, { algorithms: ['HS256'] });
    const user = await User.findById(payload.id).select('+passwordChangedAt');
    if (!user || !user.isActive) return null;
    if (user.passwordChangedAt && payload.iat * 1000 < user.passwordChangedAt.getTime()) return null;
    return user;
  } catch {
    return null;
  }
}

export const protect = asyncHandler(async (req, _res, next) => {
  const user = await loadUser(req);
  if (!user) throw new ApiError(401, 'Please login to continue');
  req.user = user;
  next();
});

export const optionalAuth = asyncHandler(async (req, _res, next) => {
  req.user = await loadUser(req);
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
