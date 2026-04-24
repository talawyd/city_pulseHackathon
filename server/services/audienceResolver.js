/**
 * Audience resolver service.
 *
 * This module builds a normalized audience object from the incoming
 * notification payload. The resolved audience object can later be used
 * by the notification engine or by other routing logic.
 */
export function resolveAudience(audience = {}) {
  return {
    scope: audience.scope || "city",
    filters: audience.filters || {},
    recipients: []
  };
}
