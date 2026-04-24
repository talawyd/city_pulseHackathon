/**
 * /send route module.
 *
 * This route receives notification payloads from the frontend,
 * resolves the target audience, and forwards messages to the
 * upstream Hackathon API for creation.
 *
 * It also includes helper utilities to normalize request data
 * coming from different frontend payload shapes.
 */
import { Router } from "express";
import { processNotification } from "../services/notificationEngine.js";
import { hackathonRequest } from "../services/hackathonApi.js";

const router = Router();

function toArray(payload) {
  if (Array.isArray(payload)) return payload;
  if (!payload || typeof payload !== "object") return [];

  const candidates = [
    payload.data,
    payload.items,
    payload.results,
    payload.clients,
    payload.notifications
  ];

  for (const candidate of candidates) {
    if (Array.isArray(candidate)) return candidate;
  }

  return [];
}

function valueFrom(item, keys, fallback = "") {
  for (const key of keys) {
    const value = item?.[key];
    if (value !== undefined && value !== null && value !== "") return value;
  }
  return fallback;
}

async function resolveRecipients(payload) {
  const directUserId = valueFrom(payload, ["userId", "UserId", "clientId", "ClientId"], "");
  if (directUserId) return [directUserId];

  const audienceIds = toArray(payload?.audience?.ids || payload?.audience?.userIds || payload?.audience?.recipientIds)
    .map(id => String(id || "").trim())
    .filter(Boolean);
  if (audienceIds.length) return audienceIds;

  const scope = valueFrom(payload?.audience, ["scope", "label", "name"], "All Citizens");
  const normalizedScope = String(scope).trim();

  if (!normalizedScope || normalizedScope.toLowerCase() === "all citizens" || normalizedScope.toLowerCase() === "all") {
    const allClients = await hackathonRequest("/clients");
    return toArray(allClients)
      .map(client => valueFrom(client, ["Id", "id", "UserId", "userId"], ""))
      .filter(Boolean);
  }

  if (normalizedScope.toLowerCase() === "individual") {
    return audienceIds;
  }

  const townshipClients = await hackathonRequest(`/notifications/townshipclients/${encodeURIComponent(normalizedScope)}`);
  return toArray(townshipClients)
    .map(client => valueFrom(client, ["Id", "id", "UserId", "userId"], ""))
    .filter(Boolean);
}

router.post("/", async (req, res, next) => {
  try {
    const orchestrated = await processNotification(req.body);
    const recipients = await resolveRecipients(req.body);

    if (!recipients.length) {
      return res.status(400).json({
        message: "No recipients resolved for selected audience. Choose a township or pass a specific userId."
      });
    }

    const subject = valueFrom(req.body, ["title", "subject", "Subject"], "City Pulse Notification");
    const body = valueFrom(req.body, ["message", "body", "Body"], "");
    const audienceScope = valueFrom(req.body?.audience, ["scope", "label"], "");
    const department = valueFrom(req.body, ["department", "Department"], "");
    const category = valueFrom(req.body, ["category", "Category"], "");
    const location = valueFrom(req.body, ["location", "Location"], "");
    const priority = valueFrom(req.body, ["priority", "Priority"], "");

    if (!body) {
      return res.status(400).json({
        message: "Message body is required."
      });
    }

    const createResults = await Promise.allSettled(
      recipients.map(userId =>
        hackathonRequest("/notifications/create", {
          method: "POST",
          body: {
            Subject: subject,
            Body: body,
            UserId: userId,
            AudienceScope: audienceScope,
            Department: department,
            Category: category,
            Location: location,
            Priority: priority
          }
        })
      )
    );

    const successes = createResults.filter(result => result.status === "fulfilled").map(result => result.value);
    const failures = createResults
      .filter(result => result.status === "rejected")
      .map(result => ({ message: result.reason?.message || "Notification create failed" }));

    if (!successes.length) {
      return res.status(502).json({
        message: "Failed to create notifications for all recipients.",
        failures
      });
    }

    const firstCreated = successes[0];
    const createdId = valueFrom(firstCreated, ["id", "Id", "notificationId", "NotificationId"], null);

    res.status(202).json({
      status: "queued",
      orchestrated,
      created: {
        id: createdId,
        count: successes.length
      },
      failedCount: failures.length,
      failures
    });
  } catch (error) {
    next(error);
  }
});

export default router;
