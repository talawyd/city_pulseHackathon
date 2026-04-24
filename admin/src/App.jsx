/**
 * Admin App root component.
 *
 * This component manages admin state for composing and sending
 * notifications, viewing notification history, and managing clients.
 * It loads data from the backend, provides helper functions to normalize
 * payload fields, and renders the admin UI panels.
 */
import React, { useEffect, useMemo, useState } from "react";
import {
  createClient,
  getClients,
  getNotificationsForClient,
  getNotifications,
  getStreetsByTownship,
  getTownships,
  markNotificationRead,
  markNotificationUnread,
  sendNotification
} from "./api/citypulse.js";

const titles = {
  dashboard: "Dashboard Overview",
  compose: "Compose Message",
  inbox: "Citizen Inbox",
  analytics: "Analytics",
  clients: "Client Management",
  history: "Message History"
};

const channelOptions = [
  { id: "email", label: "Email" },
  { id: "sms", label: "SMS" },
  { id: "push", label: "Mobile Push" },
  { id: "portal", label: "Portal" }
];

const messageTypes = [
  "Service Downtime",
  "Service Delay",
  "Incident Alert",
  "City Event",
  "Public Announcement",
  "Additional Services"
];

const templates = [
  {
    id: "water",
    label: "Water outage template",
    type: "Incident Alert",
    title: "Water supply interrupted — {township}",
    message:
      "Dear resident, please be advised that the water supply in your area will be interrupted from 08:00 to 16:00 today due to emergency pipe repairs. We apologise for the inconvenience.",
    channels: ["sms", "email", "portal"]
  },
  {
    id: "road",
    label: "Road maintenance template",
    type: "Service Delay",
    title: "Road maintenance scheduled — {township}",
    message:
      "Please note that road maintenance will affect traffic flow in your area this week. Expect delays and use alternate routes where possible.",
    channels: ["email", "portal"]
  },
  {
    id: "event",
    label: "City event template",
    type: "City Event",
    title: "City event this weekend — {township}",
    message:
      "Join us for the community event this weekend. Activities, vendors, and public services will be available on site.",
    channels: ["sms", "email", "push"]
  }
];

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, character => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[character]));
}

function valueFrom(item, keys, fallback = "") {
  for (const key of keys) {
    const value = item?.[key];
    if (value !== undefined && value !== null && value !== "") return value;
  }
  return fallback;
}

function toArray(payload) {
  if (Array.isArray(payload)) return payload;
  if (!payload || typeof payload !== "object") return [];

  const candidates = [
    payload.data,
    payload.items,
    payload.townships,
    payload.streets,
    payload.notifications,
    payload.clients,
    payload.results,
    payload.result
  ];

  for (const candidate of candidates) {
    if (Array.isArray(candidate)) return candidate;
  }

  return [];
}

function normalizeChannels(source) {
  const channels = valueFrom(source, ["channels", "channel", "deliveryChannels"], []);
  if (Array.isArray(channels)) return channels.map(channel => String(channel).trim().toLowerCase()).filter(Boolean);
  if (typeof channels === "string") return channels.split(",").map(channel => channel.trim().toLowerCase()).filter(Boolean);
  return [];
}

function formatChannelList(channels) {
  if (!channels.length) return "No channels";
  return channels
    .map(channel => {
      if (channel === "sms") return "SMS";
      if (channel === "email") return "Email";
      if (channel === "push" || channel === "mobile push") return "Push";
      if (channel === "portal") return "Portal";
      return channel;
    })
    .join(", ");
}

function messageMeta(item) {
  const rawType = String(valueFrom(item, ["type", "category", "messageType", "kind", "title"], "Notification")).toLowerCase();
  if (rawType.includes("incident") || rawType.includes("alert") || rawType.includes("timeout")) {
    return { badge: "badge-red", dot: "red", label: "Incident Alert" };
  }
  if (rawType.includes("downtime") || rawType.includes("outage")) {
    return { badge: "badge-purple", dot: "purple", label: "Service Downtime" };
  }
  if (rawType.includes("delay") || rawType.includes("maintenance") || rawType.includes("postpon")) {
    return { badge: "badge-amber", dot: "amber", label: "Service Delay" };
  }
  if (rawType.includes("event")) {
    return { badge: "badge-green", dot: "green", label: "City Event" };
  }
  if (rawType.includes("announcement") || rawType.includes("notice")) {
    return { badge: "badge-blue", dot: "blue", label: "Public Announcement" };
  }
  return { badge: "badge-gray", dot: "blue", label: valueFrom(item, ["type", "category", "messageType"], "Notification") };
}

function formatTimestamp(value) {
  if (!value) return "Now";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
}

const CLIENT_PREFS_STORAGE_KEY = "cityPulseClientPrefs";

function normalizeContact(value) {
  return String(value || "").replace(/\s+/g, "").toLowerCase();
}

function clientIdentity(client) {
  return {
    id: valueFrom(client, ["id", "Id", "userId", "UserId"], ""),
    email: normalizeContact(valueFrom(client, ["email", "Email", "emailAddress", "EmailAddress"], "")),
    phone: normalizeContact(valueFrom(client, ["phoneNumber", "PhoneNumber", "phone", "Phone"], ""))
  };
}

function readStoredPreferences() {
  try {
    const raw = globalThis.localStorage?.getItem(CLIENT_PREFS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function App() {
  const [workspaceMode, setWorkspaceMode] = useState("admin");
  const [panel, setPanel] = useState("dashboard");
  const [notifications, setNotifications] = useState([]);
  const [clients, setClients] = useState([]);
  const [townships, setTownships] = useState([]);
  const [loading, setLoading] = useState(true);
  const [statusMessage, setStatusMessage] = useState("Connected to backend once the API is reachable.");
  const [messageType, setMessageType] = useState("Incident Alert");
  const [title, setTitle] = useState("Water supply interrupted — Katutura Central");
  const [body, setBody] = useState(
    "Dear resident, please be advised that the water supply in your area will be interrupted from 08:00 to 16:00 on 23 April 2026 due to emergency pipe repairs. We apologise for the inconvenience."
  );
  const [selectedAudience, setSelectedAudience] = useState("Katutura Central");
  const [selectedChannels, setSelectedChannels] = useState(["email", "sms", "portal"]);
  const [selectedClientIds, setSelectedClientIds] = useState([]);
  const [citizenAuthMode, setCitizenAuthMode] = useState("login");
  const [citizenUser, setCitizenUser] = useState(null);
  const [citizenNotifications, setCitizenNotifications] = useState([]);
  const [citizenBusy, setCitizenBusy] = useState(false);
  const [loginIdentifier, setLoginIdentifier] = useState("");
  const [signupStreets, setSignupStreets] = useState([]);
  const [signupForm, setSignupForm] = useState({
    firstName: "",
    lastName: "",
    email: "",
    phoneNumber: "",
    township: "",
    street: "",
    channels: ["sms", "email"]
  });
  const [clientPreferenceMap, setClientPreferenceMap] = useState(readStoredPreferences);

  const isCitizenMode = workspaceMode === "citizen";
  const isAdminMode = workspaceMode === "admin";

  const loadData = async () => {
    setLoading(true);
    try {
      const [notificationsPayload, clientsPayload, townshipsPayload] = await Promise.allSettled([
        getNotifications(),
        getClients(),
        getTownships()
      ]);

      if (notificationsPayload.status === "fulfilled") {
        setNotifications(toArray(notificationsPayload.value));
      }
      if (clientsPayload.status === "fulfilled") {
        setClients(toArray(clientsPayload.value));
      }
      if (townshipsPayload.status === "fulfilled") {
        const list = toArray(townshipsPayload.value)
          .map(item => (typeof item === "string" ? item : valueFrom(item, ["name", "township", "label", "title"], "")))
          .filter(Boolean);
        setTownships(list);
        setSelectedAudience(current => (current && current !== "All Citizens" ? current : list[0] || "Katutura Central"));
      }

      const failures = [notificationsPayload, clientsPayload, townshipsPayload].filter(result => result.status === "rejected").length;
      setStatusMessage(failures ? `Backend loaded with ${failures} partial failure(s).` : "Connected to backend successfully.");
    } catch (error) {
      setStatusMessage(`Backend connection failed: ${error.message}`);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const recentNotifications = useMemo(() => notifications.slice(0, 5), [notifications]);
  const historyNotifications = useMemo(() => notifications, [notifications]);
  const inboxNotifications = useMemo(() => notifications.slice(0, 4), [notifications]);
  const sentToday = notifications.length;
  const unread = notifications.filter(item => Boolean(valueFrom(item, ["unread", "isUnread"], false)) || !valueFrom(item, ["readAt", "read_at"], "")).length;
  const activeAlerts = notifications.filter(item => /incident|alert|timeout/i.test(String(valueFrom(item, ["type", "category", "messageType"], "")))).length;
  const citizensReached = Math.max(notifications.length * 250, 0);

  const audienceOptions = ["All Citizens", ...townships.filter(Boolean), "Individual"];

  React.useEffect(() => {
    if (selectedAudience !== "Individual") {
      setSelectedClientIds([]);
    }
  }, [selectedAudience]);

  const audienceLabel = selectedAudience || "All Citizens";
  const channelsLabel = formatChannelList(selectedChannels);

  const dashboardChannelStats = [
    ["SMS", 82],
    ["Email", 68],
    ["Portal", 54],
    ["Push", 39]
  ];

  const notificationTypeStats = [
    ["Announcements", 45],
    ["Service issues", 30],
    ["City events", 25]
  ];

  const analyticsChannelStats = [
    ["SMS", 99],
    ["Email", 96],
    ["Portal", 100],
    ["Push", 93]
  ];

  const analyticsTypeStats = [
    ["Announcements", 575],
    ["Svc Downtime", 282],
    ["City Events", 231],
    ["Incidents", 128],
    ["Svc Delays", 68]
  ];

  const handleToggleChannel = channelId => {
    setSelectedChannels(current =>
      current.includes(channelId) ? current.filter(entry => entry !== channelId) : [...current, channelId]
    );
  };

  const handleApplyTemplate = template => {
    setMessageType(template.type);
    setTitle(template.title.replace("{township}", selectedAudience || "Katutura Central"));
    setBody(template.message.replace("{township}", selectedAudience || "Katutura Central"));
    setSelectedChannels(template.channels);
    setStatusMessage(`Template "${template.label}" loaded.`);
    setPanel("compose");
  };

  const toggleClientSelection = clientId => {
    setSelectedClientIds(current =>
      current.includes(clientId) ? current.filter(id => id !== clientId) : [...current, clientId]
    );
  };

  const handleSelectAllClients = () => {
    if (selectedClientIds.length === clients.length) {
      setSelectedClientIds([]);
    } else {
      setSelectedClientIds(clients.map(client => valueFrom(client, ["Id", "id", "UserId", "userId"], "")).filter(Boolean));
    }
  };

  const openAdminWorkspace = () => {
    setWorkspaceMode("admin");
    setPanel("dashboard");
  };

  const persistPreferences = updater => {
    setClientPreferenceMap(current => {
      const next = typeof updater === "function" ? updater(current) : updater;
      try {
        globalThis.localStorage?.setItem(CLIENT_PREFS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage errors in private browsing modes.
      }
      return next;
    });
  };

  const resolveClientChannels = client => {
    const identity = clientIdentity(client);
    const fromStored = clientPreferenceMap[identity.id] || clientPreferenceMap[identity.email] || clientPreferenceMap[identity.phone] || [];
    if (Array.isArray(fromStored) && fromStored.length) return fromStored;
    return normalizeChannels(client);
  };

  const rememberClientChannels = (client, channels) => {
    const normalized = Array.from(new Set((channels || []).map(channel => String(channel).trim().toLowerCase()).filter(Boolean)));
    if (!normalized.length) return;

    const identity = clientIdentity(client);
    const keys = [identity.id, identity.email, identity.phone].filter(Boolean);
    if (!keys.length) return;

    persistPreferences(current => {
      const next = { ...current };
      keys.forEach(key => {
        next[key] = normalized;
      });
      return next;
    });
  };

  const loadCitizenInbox = async client => {
    const identity = clientIdentity(client);
    if (!identity.id) {
      const matched = notifications.filter(item => {
        const itemEmail = normalizeContact(valueFrom(item, ["email", "Email", "emailAddress", "EmailAddress"], ""));
        const itemPhone = normalizeContact(valueFrom(item, ["phoneNumber", "PhoneNumber", "phone", "Phone"], ""));
        return (identity.email && identity.email === itemEmail) || (identity.phone && identity.phone === itemPhone);
      });
      setCitizenNotifications(matched);
      return;
    }

    try {
      const payload = await getNotificationsForClient(identity.id);
      setCitizenNotifications(toArray(payload));
    } catch {
      setCitizenNotifications([]);
    }
  };

  const handleSignupTownshipChange = async township => {
    setSignupForm(current => ({ ...current, township, street: "" }));
    if (!township) {
      setSignupStreets([]);
      return;
    }

    try {
      const payload = await getStreetsByTownship(township);
      const streets = toArray(payload)
        .map(item => (typeof item === "string" ? item : valueFrom(item, ["name", "street", "label", "title"], "")))
        .filter(Boolean);
      setSignupStreets(streets);
    } catch {
      setSignupStreets([]);
    }
  };

  const toggleSignupChannel = channelId => {
    setSignupForm(current => ({
      ...current,
      channels: current.channels.includes(channelId)
        ? current.channels.filter(channel => channel !== channelId)
        : [...current.channels, channelId]
    }));
  };

  const handleCitizenSignup = async () => {
    const { firstName, lastName, email, phoneNumber, township, street, channels } = signupForm;
    if (!firstName.trim() || !lastName.trim() || !email.trim() || !phoneNumber.trim() || !township.trim() || !street.trim()) {
      setStatusMessage("Please complete all signup fields.");
      return;
    }
    if (!channels.length) {
      setStatusMessage("Please choose at least one preferred communication channel.");
      return;
    }

    setCitizenBusy(true);
    try {
      await createClient({
        FirstName: firstName.trim(),
        LastName: lastName.trim(),
        Email: email.trim(),
        PhoneNumber: phoneNumber.trim(),
        Township: township,
        Street: street,
        channels
      });

      const clientsPayload = await getClients();
      const allClients = toArray(clientsPayload);
      setClients(allClients);

      const normalizedEmail = normalizeContact(email);
      const normalizedPhone = normalizeContact(phoneNumber);
      const createdClient = allClients.find(client => {
        const identity = clientIdentity(client);
        return (normalizedEmail && identity.email === normalizedEmail) || (normalizedPhone && identity.phone === normalizedPhone);
      }) || {
        FirstName: firstName.trim(),
        LastName: lastName.trim(),
        Email: email.trim(),
        PhoneNumber: phoneNumber.trim(),
        Township: township,
        Street: street
      };

      rememberClientChannels(createdClient, channels);
      setCitizenUser(createdClient);
      await loadCitizenInbox(createdClient);
      setCitizenAuthMode("login");
      setLoginIdentifier(email.trim());
      setSignupForm({
        firstName: "",
        lastName: "",
        email: "",
        phoneNumber: "",
        township: "",
        street: "",
        channels: ["sms", "email"]
      });
      setSignupStreets([]);
      await loadData();
      setStatusMessage("Signup successful. You are now logged in on the citizen mobile view.");
    } catch (error) {
      setStatusMessage(`Signup failed: ${error.message}`);
    } finally {
      setCitizenBusy(false);
    }
  };

  const handleCitizenLogin = async () => {
    const identifier = normalizeContact(loginIdentifier);
    if (!identifier) {
      setStatusMessage("Enter your email or phone number to log in.");
      return;
    }

    setCitizenBusy(true);
    try {
      const foundClient = clients.find(client => {
        const identity = clientIdentity(client);
        return identity.email === identifier || identity.phone === identifier;
      });

      if (!foundClient) {
        setStatusMessage("No user found. Please sign up first.");
        return;
      }

      setCitizenUser(foundClient);
      await loadCitizenInbox(foundClient);
      setStatusMessage("Login successful. Welcome to your citizen inbox.");
    } finally {
      setCitizenBusy(false);
    }
  };

  const handleCitizenLogout = () => {
    setCitizenUser(null);
    setCitizenNotifications([]);
    setStatusMessage("Citizen session ended.");
  };

  const handleSend = async () => {
    if (!title.trim() || !body.trim()) {
      setStatusMessage("Add both a title and message before sending.");
      return;
    }

    if (!selectedChannels.length) {
      setStatusMessage("Select at least one channel before sending.");
      return;
    }

    if (selectedAudience === "Individual" && !selectedClientIds.length) {
      setStatusMessage("Choose one or more individual recipients before sending.");
      return;
    }

    try {
      setStatusMessage("Sending message through backend...");
      const response = await sendNotification({
        type: messageType,
        title,
        message: body,
        audience: {
          scope: audienceLabel,
          label: audienceLabel,
          ids: selectedAudience === "Individual" ? selectedClientIds : undefined
        },
        channels: selectedChannels
      });

      if (response?.created?.id) {
        setStatusMessage(`Sent successfully. Notification ID: ${response.created.id}`);
      } else if (response?.created?.count) {
        setStatusMessage(`Sent successfully to ${response.created.count} recipient(s).`);
      } else {
        setStatusMessage("Sent successfully.");
      }
      await loadData();
    } catch (error) {
      setStatusMessage(`Send failed: ${error.message}`);
    }
  };

  const toggleNotificationRead = async item => {
    const id = valueFrom(item, ["id", "_id", "notificationId", "notification_id"], "");
    if (!id) return;
    const isUnread = Boolean(valueFrom(item, ["unread", "isUnread"], false)) || !valueFrom(item, ["readAt", "read_at"], "");

    try {
      if (isUnread) {
        await markNotificationRead(id);
      } else {
        await markNotificationUnread(id);
      }
      await loadData();
    } catch (error) {
      setStatusMessage(`Could not update read state: ${error.message}`);
    }
  };

  const renderNotificationList = (items, options = {}) => {
    if (!items.length) {
      return <div className="empty-state">No records found from the backend.</div>;
    }

    return items.map((item, index) => {
      const meta = messageMeta(item);
      const id = valueFrom(item, ["id", "_id", "notificationId", "notification_id"], `${index}`);
      const titleText = valueFrom(item, ["title", "subject", "name"], "Untitled notification");
      const bodyText = valueFrom(item, ["message", "body", "description", "text"], "");
      const channels = formatChannelList(normalizeChannels(item));
      const time = formatTimestamp(valueFrom(item, ["createdAt", "created_at", "sentAt", "sent_at", "updatedAt", "updated_at", "time"], ""));
      const isUnread = Boolean(valueFrom(item, ["unread", "isUnread"], false)) || !valueFrom(item, ["readAt", "read_at", "readAtUtc"], "");
      const status = valueFrom(item, ["status"], isUnread ? "Unread" : "Delivered");
        const hasBackendId = Boolean(valueFrom(item, ["id", "_id", "notificationId", "notification_id"], ""));

      return (
        <div
          key={id}
          className="notif-item"
            data-clickable={options.clickable && hasBackendId ? "true" : "false"}
            onClick={options.clickable && hasBackendId ? () => toggleNotificationRead(item) : undefined}
        >
          <div className={`notif-dot ${meta.dot}`} />
          <div className="notif-content">
            <div className="notif-title">{titleText}</div>
            {bodyText ? (
              <div className="notif-meta">
                <span className={`badge ${meta.badge}`}>{meta.label}</span>
                <span>{channels}</span>
                <span style={{ marginLeft: "auto" }}>{time}</span>
              </div>
            ) : (
              <div className="notif-meta">
                <span className={`badge ${meta.badge}`}>{meta.label}</span>
                <span>{time}</span>
              </div>
            )}
          </div>
          {options.showStatus ? (
            <span className={`badge ${isUnread ? "badge-amber" : "badge-green"}`} style={{ marginLeft: "auto", flexShrink: 0 }}>
              {status}
            </span>
          ) : null}
        </div>
      );
    });
  };

  return isCitizenMode ? (
    <div className="app app-citizen">
      <main className="main" style={{ width: "100%", marginLeft: 0 }}>
        <header className="topbar">
          <div className="topbar-title">Citizen Mobile</div>
          <div className="topbar-right">
            <button className="btn btn-outline" onClick={openAdminWorkspace}>
              Open Admin Portal
            </button>
          </div>
        </header>

        <div className="content">
          <div className="status-banner">{statusMessage}</div>
          <section className="panel active">
            <div className="inbox-grid" style={{ gridTemplateColumns: "1fr" }}>
              <div>
                <div className="section-label">Citizen mobile</div>
                <div className="phone-frame" style={{ maxWidth: 420, margin: "0 auto" }}>
                  <div className="inbox-header">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" /><path d="M13.73 21a2 2 0 0 1-3.46 0" /></svg>
                    <span style={{ fontSize: 13, fontWeight: 600 }}>{citizenUser ? "My Notifications" : "Signup / Login"}</span>
                    {citizenUser ? (
                      <button
                        type="button"
                        onClick={handleCitizenLogout}
                        style={{ marginLeft: "auto", background: "transparent", border: "1px solid rgba(255,255,255,0.5)", borderRadius: 6, color: "white", fontSize: 10, padding: "3px 8px", cursor: "pointer" }}
                      >
                        Logout
                      </button>
                    ) : (
                      <span style={{ marginLeft: "auto", fontSize: 10, opacity: 0.7 }}>Guest</span>
                    )}
                  </div>
                  <div className="inbox-list">
                    {!citizenUser ? (
                      <div style={{ padding: 10 }}>
                        <div style={{ display: "flex", gap: 8, marginBottom: 10 }}>
                          <button
                            type="button"
                            className={`btn ${citizenAuthMode === "login" ? "btn-primary" : "btn-outline"}`}
                            style={{ fontSize: 11, padding: "6px 10px" }}
                            onClick={() => setCitizenAuthMode("login")}
                          >
                            Login
                          </button>
                          <button
                            type="button"
                            className={`btn ${citizenAuthMode === "signup" ? "btn-primary" : "btn-outline"}`}
                            style={{ fontSize: 11, padding: "6px 10px" }}
                            onClick={() => setCitizenAuthMode("signup")}
                          >
                            Sign up
                          </button>
                        </div>

                        {citizenAuthMode === "login" ? (
                          <div style={{ display: "grid", gap: 8 }}>
                            <input className="form-input" type="text" placeholder="Email or phone number" value={loginIdentifier} onChange={event => setLoginIdentifier(event.target.value)} />
                            <button className="btn btn-primary" type="button" onClick={handleCitizenLogin} disabled={citizenBusy} style={{ fontSize: 11 }}>
                              {citizenBusy ? "Please wait..." : "Login"}
                            </button>
                          </div>
                        ) : (
                          <div style={{ display: "grid", gap: 8 }}>
                            <input className="form-input" type="text" placeholder="First name" value={signupForm.firstName} onChange={event => setSignupForm(current => ({ ...current, firstName: event.target.value }))} />
                            <input className="form-input" type="text" placeholder="Last name" value={signupForm.lastName} onChange={event => setSignupForm(current => ({ ...current, lastName: event.target.value }))} />
                            <input className="form-input" type="email" placeholder="Email" value={signupForm.email} onChange={event => setSignupForm(current => ({ ...current, email: event.target.value }))} />
                            <input className="form-input" type="text" placeholder="Phone number" value={signupForm.phoneNumber} onChange={event => setSignupForm(current => ({ ...current, phoneNumber: event.target.value }))} />
                            <select className="form-select" value={signupForm.township} onChange={event => handleSignupTownshipChange(event.target.value)}>
                              <option value="">Select township</option>
                              {townships.map(township => (
                                <option key={township} value={township}>
                                  {township}
                                </option>
                              ))}
                            </select>
                            <select className="form-select" value={signupForm.street} onChange={event => setSignupForm(current => ({ ...current, street: event.target.value }))}>
                              <option value="">Select street</option>
                              {signupStreets.map(street => (
                                <option key={street} value={street}>
                                  {street}
                                </option>
                              ))}
                            </select>
                            <div className="channel-grid">
                              {channelOptions.map(channel => (
                                <button key={channel.id} type="button" className={`channel-option ${signupForm.channels.includes(channel.id) ? "selected" : ""}`} onClick={() => toggleSignupChannel(channel.id)}>
                                  {channel.label}
                                </button>
                              ))}
                            </div>
                            <button className="btn btn-primary" type="button" onClick={handleCitizenSignup} disabled={citizenBusy} style={{ fontSize: 11 }}>
                              {citizenBusy ? "Creating account..." : "Create account"}
                            </button>
                          </div>
                        )}
                      </div>
                    ) : (
                      <>
                        <div style={{ padding: "8px 10px", borderBottom: "1px solid var(--gray-100)", fontSize: 11, color: "var(--gray-500)" }}>
                          Logged in as {valueFrom(citizenUser, ["FirstName", "firstName"], "Citizen")} {valueFrom(citizenUser, ["LastName", "lastName"], "")}
                        </div>
                        {renderNotificationList(citizenNotifications, { showStatus: true, clickable: true })}
                      </>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </section>
        </div>
      </main>
    </div>
  ) : (
    <div className="app">
      <aside className="sidebar">
        <div className="sidebar-logo">
          <div className="logo-badge">
            <div className="logo-circle">
              <svg viewBox="0 0 24 24" fill="none" stroke="#003B7A" strokeWidth="2" strokeLinecap="round">
                <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
                <polyline points="9 22 9 12 15 12 15 22" />
              </svg>
            </div>
            <div className="logo-text">
              <div className="app-name">City Pulse</div>
              <div className="app-sub">City of Windhoek</div>
            </div>
          </div>
        </div>

        <nav className="nav">
          <div className="nav-section">
            <div className="nav-label">Main</div>
            <button className={`nav-item ${panel === "dashboard" ? "active" : ""}`} onClick={() => setPanel("dashboard")}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><rect x="3" y="3" width="7" height="7" /><rect x="14" y="3" width="7" height="7" /><rect x="3" y="14" width="7" height="7" /><rect x="14" y="14" width="7" height="7" /></svg>
              Dashboard
            </button>
            <button className={`nav-item ${panel === "compose" ? "active" : ""}`} onClick={() => setPanel("compose")}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M12 20h9" /><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z" /></svg>
              Compose Message
            </button>
            <button className={`nav-item ${panel === "history" ? "active" : ""}`} onClick={() => setPanel("history")}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="12" cy="12" r="10" /><polyline points="12 6 12 12 16 14" /></svg>
              Message History
              <span className="nav-badge blue">{notifications.length}</span>
            </button>
            <button className={`nav-item ${panel === "analytics" ? "active" : ""}`} onClick={() => setPanel("analytics")}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><line x1="18" y1="20" x2="18" y2="10" /><line x1="12" y1="20" x2="12" y2="4" /><line x1="6" y1="20" x2="6" y2="14" /></svg>
              Analytics
            </button>
          </div>

          <div className="nav-section">
            <div className="nav-label">Management</div>
            <button className={`nav-item ${panel === "clients" ? "active" : ""}`} onClick={() => setPanel("clients")}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M23 21v-2a4 4 0 0 0-3-3.87" /><path d="M16 3.13a4 4 0 0 1 0 7.75" /></svg>
              Clients
            </button>
          </div>
        </nav>

        <div className="sidebar-footer">
          <div className="user-row">
            <div className="user-avatar">CP</div>
            <div className="user-info">
              <div className="user-name">City Pulse Admin</div>
              <div className="user-role">Prototype connected to backend</div>
            </div>
          </div>
        </div>
      </aside>

      <main className="main">
        <header className="topbar">
          <div className="topbar-title">{titles[panel]}</div>
          <div className="topbar-right">
            <button className="btn btn-outline" onClick={loadData} disabled={loading}>
              {loading ? "Refreshing..." : "Refresh"}
            </button>
            <button className="btn btn-primary" onClick={() => setPanel("compose")}>
              + New Message
            </button>
          </div>
        </header>

        <div className="content">
          <div className="status-banner">{statusMessage}</div>

          {panel === "dashboard" ? (
            <section className="panel active">
              <div className="stats-row">
                <div className="stat-card primary">
                  <div className="stat-label">Sent Today</div>
                  <div className="stat-value">{sentToday}</div>
                  <div className="stat-delta" style={{ color: "rgba(255,255,255,0.65)" }}>
                    Across all channels
                  </div>
                </div>
                <div className="stat-card">
                  <div className="stat-label">Citizens Reached</div>
                  <div className="stat-value">{citizensReached.toLocaleString()}</div>
                  <div className="stat-delta">↑ 8% vs yesterday</div>
                </div>
                <div className="stat-card">
                  <div className="stat-label">Unread (Citizen)</div>
                  <div className="stat-value">{unread}</div>
                  <div className="stat-delta" style={{ color: "var(--amber)" }}>
                    2 urgent
                  </div>
                </div>
                <div className="stat-card">
                  <div className="stat-label">Active Alerts</div>
                  <div className="stat-value">{activeAlerts}</div>
                  <div className="stat-delta" style={{ color: "var(--red)" }}>
                    1 incident ongoing
                  </div>
                </div>
              </div>

              <div className="two-col">
                <div className="card">
                  <div className="card-header">
                    <div className="card-title">Recent Notifications</div>
                    <span className="badge badge-blue">Live</span>
                  </div>
                  <div className="card-body">{renderNotificationList(recentNotifications)}</div>
                </div>

                <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                  <div className="card">
                    <div className="card-header">
                      <div className="card-title">Channel breakdown</div>
                    </div>
                    <div className="card-body">
                      <div className="bar-chart">
                        {dashboardChannelStats.map(([label, value]) => (
                          <div className="bar-row" key={label}>
                            <div className="bar-label">{label}</div>
                            <div className="bar-track">
                              <div className="bar-fill" style={{ width: `${value}%`, background: label === "SMS" ? "var(--cow-blue)" : label === "Email" ? "var(--cow-blue-mid)" : label === "Portal" ? "#5B8FC4" : "var(--cow-accent)" }} />
                            </div>
                            <div className="bar-val">{value}%</div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="card">
                    <div className="card-header">
                      <div className="card-title">By message type</div>
                    </div>
                    <div className="card-body">
                      <div className="bar-chart">
                        {notificationTypeStats.map(([label, value]) => (
                          <div className="bar-row" key={label}>
                            <div className="bar-label" style={{ width: 90 }}>
                              {label}
                            </div>
                            <div className="bar-track">
                              <div className="bar-fill" style={{ width: `${value}%`, background: label === "Announcements" ? "var(--cow-blue)" : label === "Service issues" ? "#E55" : "var(--green)" }} />
                            </div>
                            <div className="bar-val">{value}%</div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </section>
          ) : null}

          {panel === "compose" ? (
            <section className="panel active">
              <div className="compose-layout">
                <div className="card">
                  <div className="card-header">
                    <div className="card-title">New Notification</div>
                  </div>
                  <div className="card-body">
                    <div className="compose-form">
                      <div className="form-group">
                        <div className="form-label">Message Type</div>
                        <select className="form-select" value={messageType} onChange={event => setMessageType(event.target.value)}>
                          {messageTypes.map(type => (
                            <option key={type} value={type}>
                              {type}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="form-group">
                        <div className="form-label">Title</div>
                        <input className="form-input" type="text" value={title} onChange={event => setTitle(event.target.value)} />
                      </div>

                      <div className="form-group">
                        <div className="form-label">Message</div>
                        <textarea className="form-textarea" value={body} onChange={event => setBody(event.target.value)} />
                      </div>

                      <div className="form-group">
                        <div className="form-label">Delivery Channels</div>
                        <div className="channel-grid">
                          {channelOptions.map(channel => (
                            <button
                              key={channel.id}
                              type="button"
                              className={`channel-option ${selectedChannels.includes(channel.id) ? "selected" : ""}`}
                              onClick={() => handleToggleChannel(channel.id)}
                            >
                              {channel.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="form-group">
                        <div className="form-label">Target Audience</div>
                        <select className="form-select" value={selectedAudience} onChange={event => setSelectedAudience(event.target.value)}>
                          {audienceOptions.map(option => (
                            <option key={option} value={option}>
                              {option}
                            </option>
                          ))}
                        </select>
                      </div>

                      {selectedAudience === "Individual" ? (
                        <div className="card card-panel individual-picker-card">
                          <div className="card-header">
                            <div className="card-title">Pick individual recipients</div>
                            <button type="button" className="btn btn-outline" onClick={handleSelectAllClients}>
                              {selectedClientIds.length === clients.length ? "Clear all" : "Select all"}
                            </button>
                          </div>
                          <div className="card-body individual-picker">
                            {clients.length ? (
                              clients.map(client => {
                                const clientId = valueFrom(client, ["Id", "id", "UserId", "userId"], "");
                                const clientName = `${valueFrom(client, ["FirstName", "firstName"], "")} ${valueFrom(client, ["LastName", "lastName"], "")}`.trim() || valueFrom(client, ["Email", "email", "PhoneNumber", "phoneNumber"], "Unknown client");
                                const clientTownship = valueFrom(client, ["Township", "township"], "");
                                return (
                                  <label key={clientId} className="picker-row">
                                    <input
                                      type="checkbox"
                                      checked={selectedClientIds.includes(clientId)}
                                      onChange={() => toggleClientSelection(clientId)}
                                    />
                                    <span>
                                      <strong>{clientName}</strong>
                                      <div className="picker-meta">{clientTownship || "Township unknown"}</div>
                                    </span>
                                  </label>
                                );
                              })
                            ) : (
                              <div className="empty-state">Loading available clients…</div>
                            )}
                          </div>
                        </div>
                      ) : null}

                      <div className="send-bar">
                        <div className="send-preview">
                          Sending to <strong>{escapeHtml(audienceLabel)}</strong>{selectedAudience === "Individual" ? ` (${selectedClientIds.length} selected)` : ""} via <strong>{escapeHtml(channelsLabel)}</strong>
                        </div>
                        <button className="btn btn-primary" style={{ padding: "8px 18px", fontSize: 12 }} onClick={handleSend}>
                          Send Now
                        </button>
                      </div>
                    </div>
                  </div>
                </div>

                <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                  <div className="card">
                    <div className="card-header">
                      <div className="card-title">Preview</div>
                    </div>
                    <div className="card-body">
                      <div style={{ background: "var(--cow-blue-pale)", borderRadius: 8, padding: 12, borderLeft: "3px solid var(--red)" }}>
                        <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 6 }}>
                          <span className={`badge ${messageMeta({ type: messageType }).badge}`}>{messageType}</span>
                          <span style={{ fontSize: 10, color: "var(--gray-400)" }}>Now</span>
                        </div>
                        <div style={{ fontSize: 13, fontWeight: 600, color: "var(--gray-800)", marginBottom: 4 }}>{title}</div>
                        <div style={{ fontSize: 11, color: "var(--gray-600)", lineHeight: 1.6 }}>{body.slice(0, 180)}{body.length > 180 ? "..." : ""}</div>
                      </div>
                    </div>
                  </div>

                  <div className="card">
                    <div className="card-header">
                      <div className="card-title">Quick templates</div>
                    </div>
                    <div className="card-body templates-list">
                      {templates.map(template => (
                        <button key={template.id} type="button" className="template-item" onClick={() => handleApplyTemplate(template)}>
                          <span className={`notif-dot ${messageMeta({ type: template.type }).dot}`} />
                          <div className="notif-content">
                            <div className="notif-title">{template.label}</div>
                            <div className="notif-meta">
                              <span className={`badge ${messageMeta({ type: template.type }).badge}`}>{template.type}</span>
                            </div>
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </section>
          ) : null}

          {panel === "inbox" ? (
            <section className="panel active">
              <div className="inbox-grid">
                <div>
                  <div className="section-label">Admin sent view</div>
                  <div className="card">
                    <div className="card-body">{renderNotificationList(inboxNotifications, { showStatus: true })}</div>
                  </div>
                </div>

                <div>
                  <div className="section-label">Citizen mobile</div>
                  <div className="phone-frame">
                    <div className="inbox-header">
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" /><path d="M13.73 21a2 2 0 0 1-3.46 0" /></svg>
                      <span style={{ fontSize: 13, fontWeight: 600 }}>{citizenUser ? "My Notifications" : "Signup / Login"}</span>
                      {citizenUser ? (
                        <button
                          type="button"
                          onClick={handleCitizenLogout}
                          style={{ marginLeft: "auto", background: "transparent", border: "1px solid rgba(255,255,255,0.5)", borderRadius: 6, color: "white", fontSize: 10, padding: "3px 8px", cursor: "pointer" }}
                        >
                          Logout
                        </button>
                      ) : (
                        <span style={{ marginLeft: "auto", fontSize: 10, opacity: 0.7 }}>Guest</span>
                      )}
                    </div>
                    <div className="inbox-list">
                      {!citizenUser ? (
                        <div style={{ padding: 10 }}>
                          <div style={{ display: "flex", gap: 8, marginBottom: 10 }}>
                            <button
                              type="button"
                              className={`btn ${citizenAuthMode === "login" ? "btn-primary" : "btn-outline"}`}
                              style={{ fontSize: 11, padding: "6px 10px" }}
                              onClick={() => setCitizenAuthMode("login")}
                            >
                              Login
                            </button>
                            <button
                              type="button"
                              className={`btn ${citizenAuthMode === "signup" ? "btn-primary" : "btn-outline"}`}
                              style={{ fontSize: 11, padding: "6px 10px" }}
                              onClick={() => setCitizenAuthMode("signup")}
                            >
                              Sign up
                            </button>
                          </div>

                          {citizenAuthMode === "login" ? (
                            <div style={{ display: "grid", gap: 8 }}>
                              <input
                                className="form-input"
                                type="text"
                                placeholder="Email or phone number"
                                value={loginIdentifier}
                                onChange={event => setLoginIdentifier(event.target.value)}
                              />
                              <button className="btn btn-primary" type="button" onClick={handleCitizenLogin} disabled={citizenBusy} style={{ fontSize: 11 }}>
                                {citizenBusy ? "Please wait..." : "Login"}
                              </button>
                            </div>
                          ) : (
                            <div style={{ display: "grid", gap: 8 }}>
                              <input
                                className="form-input"
                                type="text"
                                placeholder="First name"
                                value={signupForm.firstName}
                                onChange={event => setSignupForm(current => ({ ...current, firstName: event.target.value }))}
                              />
                              <input
                                className="form-input"
                                type="text"
                                placeholder="Last name"
                                value={signupForm.lastName}
                                onChange={event => setSignupForm(current => ({ ...current, lastName: event.target.value }))}
                              />
                              <input
                                className="form-input"
                                type="email"
                                placeholder="Email"
                                value={signupForm.email}
                                onChange={event => setSignupForm(current => ({ ...current, email: event.target.value }))}
                              />
                              <input
                                className="form-input"
                                type="text"
                                placeholder="Phone number"
                                value={signupForm.phoneNumber}
                                onChange={event => setSignupForm(current => ({ ...current, phoneNumber: event.target.value }))}
                              />
                              <select className="form-select" value={signupForm.township} onChange={event => handleSignupTownshipChange(event.target.value)}>
                                <option value="">Select township</option>
                                {townships.map(township => (
                                  <option key={township} value={township}>
                                    {township}
                                  </option>
                                ))}
                              </select>
                              <select className="form-select" value={signupForm.street} onChange={event => setSignupForm(current => ({ ...current, street: event.target.value }))}>
                                <option value="">Select street</option>
                                {signupStreets.map(street => (
                                  <option key={street} value={street}>
                                    {street}
                                  </option>
                                ))}
                              </select>
                              <div className="channel-grid">
                                {channelOptions.map(channel => (
                                  <button
                                    key={channel.id}
                                    type="button"
                                    className={`channel-option ${signupForm.channels.includes(channel.id) ? "selected" : ""}`}
                                    onClick={() => toggleSignupChannel(channel.id)}
                                  >
                                    {channel.label}
                                  </button>
                                ))}
                              </div>
                              <button className="btn btn-primary" type="button" onClick={handleCitizenSignup} disabled={citizenBusy} style={{ fontSize: 11 }}>
                                {citizenBusy ? "Creating account..." : "Create account"}
                              </button>
                            </div>
                          )}
                        </div>
                      ) : (
                        <>
                          <div style={{ padding: "8px 10px", borderBottom: "1px solid var(--gray-100)", fontSize: 11, color: "var(--gray-500)" }}>
                            Logged in as {valueFrom(citizenUser, ["FirstName", "firstName"], "Citizen")} {valueFrom(citizenUser, ["LastName", "lastName"], "")}
                          </div>
                          {renderNotificationList(citizenNotifications, { showStatus: true, clickable: true })}
                        </>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </section>
          ) : null}

          {panel === "analytics" ? (
            <section className="panel active">
              <div className="stats-row" style={{ marginBottom: 16 }}>
                <div className="stat-card">
                  <div className="stat-label">Total sent (30d)</div>
                  <div className="stat-value">1,284</div>
                  <div className="stat-delta">↑ 12% vs last month</div>
                </div>
                <div className="stat-card">
                  <div className="stat-label">Avg. delivery rate</div>
                  <div className="stat-value">97.2%</div>
                  <div className="stat-delta">↑ 0.4%</div>
                </div>
                <div className="stat-card">
                  <div className="stat-label">Open rate (portal)</div>
                  <div className="stat-value">63%</div>
                </div>
                <div className="stat-card">
                  <div className="stat-label">Escalations</div>
                  <div className="stat-value">4</div>
                  <div className="stat-delta" style={{ color: "var(--amber)" }}>Resent via alt. channel</div>
                </div>
              </div>

              <div className="analytics-grid">
                <div className="card">
                  <div className="card-header">
                    <div className="card-title">Delivery by channel</div>
                  </div>
                  <div className="card-body">
                    <div className="bar-chart">
                      {analyticsChannelStats.map(([label, value]) => (
                        <div className="bar-row" key={label}>
                          <div className="bar-label" style={{ width: 50 }}>
                            {label}
                          </div>
                          <div className="bar-track">
                            <div className="bar-fill" style={{ width: `${value}%`, background: label === "SMS" ? "var(--cow-blue)" : label === "Email" ? "var(--cow-blue-mid)" : label === "Portal" ? "#5B8FC4" : "var(--cow-accent)" }} />
                          </div>
                          <div className="bar-val">{value}%</div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="card">
                  <div className="card-header">
                    <div className="card-title">Messages by type (30d)</div>
                  </div>
                  <div className="card-body">
                    <div className="bar-chart">
                      {analyticsTypeStats.map(([label, value]) => (
                        <div className="bar-row" key={label}>
                          <div className="bar-label" style={{ width: 90 }}>
                            {label}
                          </div>
                          <div className="bar-track">
                            <div className="bar-fill" style={{ width: `${Math.min(value / 10, 100)}%`, background: label === "Announcements" ? "var(--cow-blue)" : label === "Svc Downtime" ? "var(--red)" : label === "City Events" ? "var(--green)" : label === "Incidents" ? "#F59E0B" : "var(--purple)" }} />
                          </div>
                          <div className="bar-val">{value}</div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </section>
          ) : null}

          {panel === "clients" ? (
            <section className="panel active">
              <div className="card clients-card">
                <div className="card-header">
                  <div className="card-title">Registered Clients</div>
                  <span className="helper-text">Read-only. Clients can only be created in citizen mobile signup.</span>
                </div>
                <div className="card-body">
                  <div className="clients-grid clients-header">
                    <div>Name</div>
                    <div>Township</div>
                    <div>Channels</div>
                  </div>
                  <div className="clients-divider" />
                  {clients.length ? (
                    clients.map((client, index) => {
                      const firstName = valueFrom(client, ["firstName", "FirstName", "first_name"], "");
                      const lastName = valueFrom(client, ["lastName", "LastName", "last_name"], "");
                      const name = firstName || lastName ? `${firstName} ${lastName}`.trim() : valueFrom(client, ["name", "fullName", "clientName"], "Unnamed client");
                      const township = valueFrom(client, ["township", "Township", "town", "location"], "Unknown township");
                      const channels = formatChannelList(resolveClientChannels(client));

                      return (
                        <div className="clients-grid client-row" key={`${name}-${index}`}>
                          <div>{name}</div>
                          <div>{township}</div>
                          <div>
                            <span className="badge badge-blue">{channels || "All channels"}</span>
                          </div>
                        </div>
                      );
                    })
                  ) : (
                    <div className="empty-state">No clients loaded yet.</div>
                  )}
                </div>
              </div>
            </section>
          ) : null}

          {panel === "history" ? (
            <section className="panel active">
              <div className="card history-card">
                <div className="card-header">
                  <div className="card-title">All notifications</div>
                  <span className="helper-text">Calls GET /notifications</span>
                </div>
                <div className="card-body">{renderNotificationList(historyNotifications, { showStatus: true, clickable: true })}</div>
              </div>
            </section>
          ) : null}
        </div>
      </main>
    </div>
  );
}

export default App;
