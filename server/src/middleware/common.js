import multer from 'multer';
import os from 'os';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import { ZodError, z } from 'zod';
import { env } from '../config/env.js';
import { ApiError } from '../utils/helpers.js';
import { logger, reportError } from '../utils/logger.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const UPLOAD_DIR = process.env.VERCEL
  ? path.join(os.tmpdir(), 'glamarc-uploads')
  : path.resolve(__dirname, '../../uploads');
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

export const oidParam = (name = 'id') =>
  z.object({ [name]: z.string().regex(/^[a-f\d]{24}$/i, `Invalid ${name}`) });

// zod validation: validate(schema, 'body' | 'query' | 'params')
export const validate =
  (schema, part = 'body') =>
  (req, _res, next) => {
    const r = schema.safeParse(req[part]);
    if (!r.success) return next(r.error);
    if (part === 'query') Object.defineProperty(req, 'query', { value: r.data, writable: true });
    else req[part] = r.data;
    next();
  };

const ALLOWED = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp' };

export function hasValidImageMagicBytes(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 12) return false;
  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return 'image/png';
  }
  // WEBP: "RIFF" .... "WEBP"
  if (
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'image/webp';
  }
  return false;
}

export const upload = multer({
  storage: multer.diskStorage({
    destination: UPLOAD_DIR,
    filename: (_req, file, cb) =>
      cb(null, `${Date.now()}-${crypto.randomBytes(12).toString('hex')}${ALLOWED[file.mimetype] || '.bin'}`),
  }),
  limits: { fileSize: 10 * 1024 * 1024, files: 6 },
  fileFilter: (_req, file, cb) =>
    ALLOWED[file.mimetype] ? cb(null, true) : cb(new ApiError(400, 'Only JPG, PNG or WEBP images allowed')),
});

// Post-upload magic-byte verification: prevents spoofed Content-Type headers (e.g. HTML/SVG disguised as image/png)
export function verifyUploadedImages(req, _res, next) {
  const files = req.files || [];
  for (const f of files) {
    let valid = false;
    try {
      const fd = fs.openSync(f.path, 'r');
      const head = Buffer.alloc(12);
      const bytesRead = fs.readSync(fd, head, 0, 12, 0);
      fs.closeSync(fd);
      const detected = bytesRead >= 12 ? hasValidImageMagicBytes(head) : false;
      valid = Boolean(detected && detected === f.mimetype);
    } catch {
      valid = false;
    }
    if (!valid) {
      for (const x of files) {
        try { fs.unlinkSync(x.path); } catch { /* ignore */ }
      }
      return next(new ApiError(400, 'Uploaded file content does not match allowed image formats'));
    }
  }
  next();
}

export function notFound(req, _res, next) {
  next(new ApiError(404, `Route not found: ${req.method} ${req.originalUrl}`));
}

// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, _next) {
  let status = err.status || 500;
  let message = err.isOperational ? err.message : 'Something went wrong';
  let details;

  if (err instanceof ZodError) {
    status = 400;
    message = 'Validation failed';
    details = err.issues.map((i) => ({ field: i.path.join('.'), message: i.message }));
  } else if (err.name === 'ValidationError') {
    status = 400;
    message = Object.values(err.errors).map((e) => e.message).join(', ');
  } else if (err.name === 'CastError') {
    status = 400;
    message = 'Invalid id';
  } else if (err.code === 11000) {
    status = 409;
    message = `${Object.keys(err.keyPattern || {})[0] || 'Value'} already exists`;
  } else if (err.name === 'MulterError') {
    status = 400;
    message = err.message;
  } else if (err.type === 'entity.too.large') {
    status = 413;
    message = 'Payload too large';
  } else if (err.message === 'Not allowed by CORS') {
    status = 403;
    message = 'Origin not allowed by CORS';
  }

  if (status >= 500) {
    logger.error(err.message || 'Unhandled error', { status, method: req.method, path: req.path });
    reportError(err, req);
  }
  res.status(status).json({
    success: false,
    message,
    ...(details && { details }),
    ...(!env.isProd && status >= 500 && { stack: err.stack }),
  });
}
