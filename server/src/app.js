import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import compression from 'compression';
import morgan from 'morgan';
import hpp from 'hpp';
import cookieParser from 'cookie-parser';
import mongoSanitize from 'express-mongo-sanitize';
import rateLimit from 'express-rate-limit';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { env } from './config/env.js';
import routes from './routes/index.js';
import { webhook } from './controllers/order.controller.js';
import { csrfHeaderCheck } from './middleware/security.js';
import { notFound, errorHandler, UPLOAD_DIR } from './middleware/common.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1); // behind Nginx / Render / Railway etc.

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' }, // allow client (other origin) to load /uploads images
      contentSecurityPolicy: {
        useDefaults: true,
        directives: {
          'script-src': ["'self'", 'https://checkout.razorpay.com'],
          'frame-src': ["'self'", 'https://api.razorpay.com', 'https://checkout.razorpay.com'],
          'connect-src': ["'self'", 'https://*.razorpay.com', 'https://lumberjack.razorpay.com'],
          'img-src': ["'self'", 'data:', 'blob:', 'https:'],
          'font-src': ["'self'", 'data:'],
          'style-src': ["'self'", "'unsafe-inline'"],
        },
      },
    })
  );
  app.use(
    cors({
      origin: (origin, cb) => (!origin || env.CLIENT_URLS.includes(origin) ? cb(null, true) : cb(new Error('Not allowed by CORS'))),
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'DELETE'],
      allowedHeaders: ['Content-Type', 'X-Requested-With'],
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
  app.use('/api', rateLimit({ windowMs: 15 * 60 * 1000, limit: 600, standardHeaders: true, legacyHeaders: false, message: { success: false, message: 'Too many requests' } }));
  app.use('/api', csrfHeaderCheck);

  app.use('/uploads', express.static(UPLOAD_DIR, { maxAge: '7d', setHeaders: (res) => res.set('X-Content-Type-Options', 'nosniff') }));
  app.use('/api', routes);

  // Optional: serve the built React app from the same host
  const dist = path.resolve(__dirname, '../../client/dist');
  if (env.SERVE_CLIENT && fs.existsSync(dist)) {
    app.use(express.static(dist, { maxAge: '1h', index: false }));
    app.get(/^\/(?!api|uploads).*/, (_req, res) => res.sendFile(path.join(dist, 'index.html')));
  }

  app.use(notFound);
  app.use(errorHandler);
  return app;
}
