/**
 * Helper for making requests to the external hackathon API.
 *
 * The backend uses this module to forward client and notification
 * operations to the external service using the configured API base URL.
 */
function buildUrl(path) {
  const base = process.env.HACKATHON_API_BASE_URL;
  if (!base) {
    throw new Error("Missing HACKATHON_API_BASE_URL in environment");
  }

  const normalizedBase = base.endsWith("/") ? base.slice(0, -1) : base;
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  return `${normalizedBase}${normalizedPath}`;
}

export async function hackathonRequest(path, options = {}) {
  const {
    method = "GET",
    body,
    includeApiKey = true,
    headers = {}
  } = options;

  const requestHeaders = {
    Accept: "application/json",
    ...headers
  };

  if (includeApiKey) {
    const apiKey = process.env.HACKATHON_API_KEY;
    if (!apiKey) {
      throw new Error("Missing HACKATHON_API_KEY in environment");
    }
    requestHeaders["X-API-Key"] = apiKey;
  }

  const config = {
    method,
    headers: requestHeaders
  };

  if (body !== undefined) {
    config.body = JSON.stringify(body);
    requestHeaders["Content-Type"] = "application/json";
  }

  const response = await fetch(buildUrl(path), config);
  const raw = await response.text();

  let payload;
  try {
    payload = raw ? JSON.parse(raw) : null;
  } catch {
    payload = { raw };
  }

  if (!response.ok) {
    const error = new Error(`Hackathon API request failed (${response.status})`);
    error.status = response.status;
    error.payload = payload;
    throw error;
  }

  return payload;
}
