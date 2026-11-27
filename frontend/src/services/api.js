const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:8000";

async function request(endpoint, options = {}) {
  const response = await fetch(`${API_BASE_URL}${endpoint}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...options.headers,
    },
  });

  const data = await response.json().catch(() => ({
    detail: "Invalid server response",
  }));

  if (!response.ok) {
    throw new Error(
      data.detail || `Request failed: ${response.status}`
    );
  }

  return data;
}

export const api = {
  createSession: (sessionData) =>
    request("/api/sessions", {
      method: "POST",
      body: JSON.stringify(sessionData),
    }),

  getSessions: () =>
    request("/api/sessions"),

  getSession: (sessionId) =>
    request(`/api/sessions/${sessionId}`),

  sendMessage: (sessionId, role, content) =>
    request(`/api/sessions/${sessionId}/messages`, {
      method: "POST",
      body: JSON.stringify({ role, content }),
    }),

  getMessages: (sessionId) =>
    request(`/api/sessions/${sessionId}/messages`),

  nextSimulatorTurn: (sessionId) =>
    request(`/api/sessions/${sessionId}/simulator/next`, {
      method: "POST",
    }),

  nextReplayTurn: (sessionId) =>
    request(`/api/sessions/${sessionId}/replay/next`, {
      method: "POST",
    }),

  getCoachingReport: (sessionId) =>
    request(`/api/sessions/${sessionId}/coaching-report`, {
      method: "POST",
    }),
};

export default api;
