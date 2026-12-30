import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import compression from 'compression';
import morgan from 'morgan';
import hpp from 'hpp';
import cookieParser from 'cookie-parser';
import mongoSanitize from 'express-mongo-sanitize';
import { rateLimit } from 'express-rate-limit';
import mongoose from 'mongoose';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { env } from './config/env.js';
import routes from './routes/index.js';
import Product from './models/Product.js';
import { webhook } from './controllers/order.controller.js';
import { csrfHeaderCheck } from './middleware/security.js';
import { notFound, errorHandler, UPLOAD_DIR } from './middleware/common.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const xmlEscape = (s) =>
  String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1); // behind Nginx / Render / Railway etc.

  // Enforce HTTPS behind reverse proxies in production
  if (env.FORCE_HTTPS) {
    app.use((req, res, next) => {
      const proto = req.headers['x-forwarded-proto'];
      if (proto && proto !== 'https') {
        return res.redirect(301, `https://${req.headers.host}${req.originalUrl}`);
      }
      next();
    });
  }

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' }, // allow client (other origin) to load /uploads images
      referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
      frameguard: { action: 'deny' },
      hsts: env.isProd ? { maxAge: 31536000, includeSubDomains: true, preload: true } : false,
      contentSecurityPolicy: {
        useDefaults: true,
        directives: {
          'default-src': ["'self'"],
          'base-uri': ["'self'"],
          'object-src': ["'none'"],
          'frame-ancestors': ["'none'"],
          'form-action': ["'self'"],
          'script-src': ["'self'", 'https://checkout.razorpay.com'],
          'frame-src': ["'self'", 'https://api.razorpay.com', 'https://checkout.razorpay.com'],
          'connect-src': ["'self'", 'https://*.razorpay.com', 'https://lumberjack.razorpay.com'],
          'img-src': ["'self'", 'data:', 'blob:', 'https:'],
          'font-src': ["'self'", 'data:', 'https://fonts.gstatic.com'],
          'style-src': ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
        },
      },
    })
  );

  app.use((_req, res, next) => {
    res.setHeader(
      'Permissions-Policy',
      'camera=(), microphone=(), geolocation=(), usb=(), payment=(self "https://checkout.razorpay.com")'
    );
    next();
  });

  app.use(
    cors((req, cb) => {
      const origin = req.header('Origin');
      let sameHost = false;
      if (origin) {
        try {
          const originHost = new URL(origin).host.toLowerCase();
          const reqHost = (req.header('host') || '').split(',')[0].trim().toLowerCase();
          const fwdHost = process.env.VERCEL
            ? (req.header('x-forwarded-host') || '').split(',')[0].trim().toLowerCase()
            : '';
          sameHost = Boolean((reqHost && originHost === reqHost) || (fwdHost && originHost === fwdHost));
        } catch {
          sameHost = false;
        }
      }
      if (origin && !sameHost && !env.CLIENT_URLS.includes(origin)) {
        return cb(new Error('Not allowed by CORS'));
      }
      cb(null, {
        origin: Boolean(origin),
        credentials: true,
        methods: ['GET', 'POST', 'PUT', 'DELETE'],
        allowedHeaders: ['Content-Type', 'X-Requested-With'],
      });
    })
  );
  app.use(compression());
  if (env.NODE_ENV !== 'test') app.use(morgan(env.isProd ? 'combined' : 'dev'));

  // Razorpay webhook needs the RAW body for signature verification -> must be BEFORE express.json()
  app.post('/api/payments/webhook', express.raw({ type: 'application/json', limit: '100kb' }), webhook);

  app.use(express.json({ limit: '20kb' }));
  app.use(cookieParser());
  app.use(mongoSanitize()); // strips $ and . operators from body/params/query (NoSQL injection)
  app.use(hpp()); // HTTP parameter pollution
  app.use(
    '/api',
    rateLimit({
      windowMs: 15 * 60 * 1000,
      limit: 600,
      standardHeaders: true,
      legacyHeaders: false,
      message: { success: false, message: 'Too many requests' },
    })
  );
  app.use('/api', csrfHeaderCheck);

  app.use(
    '/uploads',
    express.static(UPLOAD_DIR, {
      maxAge: '7d',
      setHeaders: (res) => {
        res.set('X-Content-Type-Options', 'nosniff');
        res.set('Content-Security-Policy', "default-src 'none'; img-src 'self'");
      },
    })
  );
  app.use('/api', routes);

  // Dynamic XML sitemap for SEO
  app.get('/sitemap.xml', async (_req, res) => {
    const origin = (env.CLIENT_URLS[0] || 'https://glamarc.in').replace(/\/$/, '');
    const staticPaths = [
      '/',
      '/shop',
      '/blog',
      '/page/about',
      '/page/contact',
      '/page/shipping-policy',
      '/page/return-policy',
      '/page/privacy-policy',
      '/page/terms',
      '/page/faqs',
    ];
    let productPaths = [];
    if (mongoose.connection.readyState === 1) {
      const prods = await Product.find({ isActive: true }).select('slug updatedAt').limit(1000).lean().catch(() => []);
      productPaths = prods.map((p) => `/product/${encodeURIComponent(p.slug)}`);
    }
    const urls = [...staticPaths, ...productPaths]
      .map((p) => `  <url><loc>${xmlEscape(origin + p)}</loc><changefreq>weekly</changefreq></url>`)
      .join('\n');
    res
      .type('application/xml')
      .set('Cache-Control', 'public, max-age=3600')
      .send(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>`);
  });

  // Optional: serve the built React app from the same host
  const dist = path.resolve(__dirname, '../../client/dist');
  if (env.SERVE_CLIENT && fs.existsSync(dist)) {
    app.use('/assets', express.static(path.join(dist, 'assets'), { maxAge: '365d', immutable: true }));
    app.use(express.static(dist, { maxAge: '1h', index: false }));
    app.get(/^\/(?!api|uploads|sitemap\.xml).*/, (_req, res) => {
      res.set('Cache-Control', 'no-cache');
      res.sendFile(path.join(dist, 'index.html'));
    });
  }

  app.use(notFound);
  app.use(errorHandler);
  return app;
}
