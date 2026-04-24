/**
 * Frontend API wrapper for the admin app.
 *
 * This module centralizes all backend requests used by admin features,
 * including notification sending, client lookups, and location data.
 */
const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "http://localhost:5000";

async function request(path, options = {}) {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {})
    },
    ...options
  });

  if (!response.ok) {
    const body = await response.text();
    throw new Error(`Request failed (${response.status}): ${body}`);
  }

  return response.json();
}

export function healthCheck() {
  return request("/health");
}

export function sendNotification(payload) {
  return request("/send", {
    method: "POST",
    body: JSON.stringify(payload)
  });
}

export function getTownships() {
  return request("/notifications/townships");
}

export function getStreetsByTownship(township) {
  return request(`/notifications/streets/${encodeURIComponent(township)}`);
}

export function getTownshipClients(township) {
  return request(`/notifications/townshipclients/${encodeURIComponent(township)}`);
}

export function getStreetClients(street, township) {
  return request(
    `/notifications/streetclients/${encodeURIComponent(street)}/${encodeURIComponent(township)}`
  );
}

export function createNotification(payload) {
  return request("/notifications/create", {
    method: "POST",
    body: JSON.stringify(payload)
  });
}

export function getNotifications() {
  return request("/notifications");
}

export function getNotificationsForClient(clientId) {
  return request(`/notifications/client/${encodeURIComponent(clientId)}`);
}

export function getNotificationById(notificationId) {
  return request(`/notifications/item/${encodeURIComponent(notificationId)}`);
}

export function markNotificationRead(notificationId) {
  return request(`/notifications/read/${encodeURIComponent(notificationId)}`);
}

export function markNotificationUnread(notificationId) {
  return request(`/notifications/unread/${encodeURIComponent(notificationId)}`);
}

export function createClient(payload) {
  return request("/clients/create", {
    method: "POST",
    body: JSON.stringify(payload)
  });
}

export function updateClient(payload) {
  return request("/clients/update", {
    method: "POST",
    body: JSON.stringify(payload)
  });
}

export function getClients() {
  return request("/clients");
}

export function getClientById(clientId) {
  return request(`/clients/${encodeURIComponent(clientId)}`);
}
