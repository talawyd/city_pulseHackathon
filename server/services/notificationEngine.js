/**
 * Notification orchestration service.
 *
 * This module models the end-to-end flow of a notification:
 * - resolve the target audience
 * - dispatch to the selected delivery channels
 *
 * It currently returns a stubbed delivery result and is extensible
 * for channel-specific providers.
 */
import { resolveAudience } from "./audienceResolver.js";
import { dispatchToChannels } from "./channelDispatcher.js";

export async function processNotification(payload) {
  const audience = resolveAudience(payload.audience);

  const deliveryResult = await dispatchToChannels({
    ...payload,
    recipients: audience.recipients
  });

  return {
    status: "queued",
    audience,
    deliveryResult
  };
}
