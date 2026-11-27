const API_BASE = "http://127.0.0.1:8000";

async function request(path, options = {}) {
    const response = await fetch(`${API_BASE}${path}`, options);
    const data = await response.json();

    if (!response.ok) {
        const detail = data.detail;
        const message = Array.isArray(detail)
            ? detail.map(item => item.msg).join(", ")
            : detail || "API request failed";
        throw new Error(message);
    }

    return data;
}

export function createSession(payload) {
    return request("/api/sessions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
    });
}

export function getSessions() {
    return request("/api/sessions");
}
