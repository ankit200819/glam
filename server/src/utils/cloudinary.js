import crypto from 'crypto';
import fs from 'fs/promises';
import { env, cloudinaryConfigured } from '../config/env.js';
import { ApiError } from './helpers.js';

// Official Cloudinary upload signature: alphabetical "key=value" pairs joined with "&" + api_secret -> SHA-1 hex
export function signCloudinaryParams(params, apiSecret) {
  const toSign = Object.keys(params)
    .filter((k) => params[k] !== undefined && params[k] !== null && params[k] !== '')
    .sort()
    .map((k) => `${k}=${params[k]}`)
    .join('&');
  return crypto.createHash('sha1').update(toSign + apiSecret).digest('hex');
}

// Uploads the original untouched image bytes to Cloudinary and deletes the local temp file
export async function uploadOriginalToCloudinary(file, fetchImpl = fetch) {
  if (!cloudinaryConfigured()) return `/uploads/${file.filename}`;

  const timestamp = Math.floor(Date.now() / 1000);
  const signParams = {
    folder: env.CLOUDINARY_FOLDER,
    timestamp,
  };
  const signature = signCloudinaryParams(signParams, env.CLOUDINARY_API_SECRET);

  const buf = await fs.readFile(file.path);
  const fd = new FormData();
  fd.append('file', new Blob([buf], { type: file.mimetype }), file.originalname || file.filename);
  fd.append('api_key', env.CLOUDINARY_API_KEY);
  fd.append('timestamp', String(timestamp));
  fd.append('folder', env.CLOUDINARY_FOLDER);
  fd.append('signature', signature);

  const endpoint = `https://api.cloudinary.com/v1_1/${encodeURIComponent(env.CLOUDINARY_CLOUD_NAME)}/image/upload`;
  let res, data;
  try {
    res = await fetchImpl(endpoint, { method: 'POST', body: fd });
    data = await res.json().catch(() => ({}));
  } finally {
    // Always remove temp disk file once read for Cloudinary
    await fs.unlink(file.path).catch(() => {});
  }

  if (!res.ok || !data?.secure_url) {
    throw new ApiError(502, data?.error?.message || 'Cloudinary image upload failed');
  }
  return data.secure_url;
}
