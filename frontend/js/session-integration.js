// AI CUSTOMER SUPPORT COACH - BACKEND CONNECTION

(function () {
    const API_BASE_URL = "http://127.0.0.1:8000";

    async function apiRequest(endpoint, options = {}) {
        const response = await fetch(API_BASE_URL + endpoint, {
            ...options,
            headers: {
                "Content-Type": "application/json",
                ...options.headers
            }
        });

        const result = await response.json();

        if (!response.ok) {
            throw new Error(
                result.detail || "Backend request failed"
            );
        }

        return result;
    }

    window.SessionAPI = {
        createSession(data) {
            return apiRequest("/api/sessions", {
                method: "POST",
                body: JSON.stringify(data)
            });
        },

        getSessions() {
            return apiRequest("/api/sessions");
        },

        getSession(sessionId) {
            return apiRequest("/api/sessions/" + sessionId);
        },

        getMessages(sessionId) {
            return apiRequest(
                "/api/sessions/" + sessionId + "/messages"
            );
        },

        sendMessage(sessionId, role, content) {
            return apiRequest(
                "/api/sessions/" + sessionId + "/messages",
                {
                    method: "POST",
                    body: JSON.stringify({ role, content })
                }
            );
        },

        nextSimulatorTurn(sessionId) {
            return apiRequest(
                "/api/sessions/" + sessionId + "/simulator/next",
                { method: "POST" }
            );
        },

        nextReplayTurn(sessionId) {
            return apiRequest(
                "/api/sessions/" + sessionId + "/replay/next",
                { method: "POST" }
            );
        },

        getCoachingReport(sessionId) {
            return apiRequest(
                "/api/sessions/" + sessionId + "/coaching-report",
                { method: "POST" }
            );
        }
    };

    console.log("AI Customer Support Coach API connected.");
})();
