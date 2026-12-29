import { AuditLog } from '../models/Misc.js';
import { logger } from './logger.js';

export async function recordAudit(req, { entityType, entityId, action, changes = {} }) {
  if (!req?.user?._id) return null;
  const entry = await AuditLog.create({
    adminId: req.user._id,
    adminEmail: req.user.email || 'admin',
    entityType,
    entityId: String(entityId),
    action,
    changes,
  });
  logger.info(`admin_audit:${entityType}:${action}`, {
    adminId: String(req.user._id),
    entityId: String(entityId),
  });
  return entry;
}
