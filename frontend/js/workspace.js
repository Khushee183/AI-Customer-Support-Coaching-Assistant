let activeSessionId = null;
let activeMode = null;

const $ = (id) => document.getElementById(id);

function showError(error) {
    alert(error.message || String(error));
}

function addMessage(message) {
    const conversation = $("conversation");
    const empty = conversation.querySelector(".empty");
    if (empty) empty.remove();

    const item = document.createElement("div");
    item.className = "message " +
        (message.role === "agent" ? "agent" : "customer");

    const heading = document.createElement("strong");
    heading.textContent = message.role === "agent" ? "AGENT" : "CUSTOMER";

    const content = document.createElement("div");
    content.textContent = message.content || "";

    item.append(heading, content);
    conversation.appendChild(item);
    conversation.scrollTop = conversation.scrollHeight;
}

function clearConversation() {
    $("conversation").innerHTML = "";
}

async function loadMessages() {
    if (!activeSessionId) throw new Error("Select a session first.");

    const result = await SessionAPI.getMessages(activeSessionId);
    clearConversation();

    (result.messages || []).forEach(addMessage);

    $("sessionStatus").textContent =
        "Session: " + activeSessionId + " | " +
        (result.total_messages || 0) + " messages";
}

async function refreshSessions() {
    try {
        const result = await SessionAPI.getSessions();

        const sessions = Array.isArray(result)
            ? result
            : (result.sessions || result.items || []);

        $("sessionsList").innerHTML = "";

        sessions.forEach(session => {
            const id = session.session_id || session.id;
            if (!id) return;

            const item = document.createElement("div");
            item.className = "session-item";

            const title = document.createElement("strong");
            title.textContent = session.mode || "Session";

            const detail = document.createElement("div");
            detail.textContent = id;

            item.append(title, detail);

            item.addEventListener("click", async () => {
                try {
                    activeSessionId = id;
                    activeMode = session.mode;
                    $("mode").value = activeMode || "manual";

                    $("sessionStatus").textContent =
                        "Loading session: " + id;

                    await loadMessages();

                    $("sessionStatus").textContent =
                        "Session loaded: " + id;
                } catch (error) {
                    showError(error);
                }
            });

            $("sessionsList").appendChild(item);
        });
    } catch (error) {
        showError(error);
    }
}

$("createSession").addEventListener("click", async () => {
    try {
        const mode = $("mode").value;
        const data = {
            mode,
            product_context: $("product").value.trim(),
            scenario: $("scenario").value.trim(),
            persona: $("persona").value.trim(),
            emotional_progression: $("emotion").value.trim()
        };

        if (mode === "replay") {
            data.replay_transcript = $("transcript").value.trim();
            if (!data.replay_transcript) {
                throw new Error("Enter a replay transcript.");
            }
        }

        const result = await SessionAPI.createSession(data);
        activeSessionId = result.session_id ||
            (result.session && result.session.session_id);
        activeMode = mode;

        if (!activeSessionId) {
            throw new Error("Session created but session ID was not returned.");
        }

        clearConversation();
        $("sessionStatus").textContent = "Active session: " + activeSessionId;

        await refreshSessions();
        await loadMessages();
    } catch (error) {
        showError(error);
    }
});

$("refreshSessions").addEventListener("click", async () => {
    try {
        await refreshSessions();
    } catch (error) {
        showError(error);
    }
});

$("loadMessages").addEventListener("click", async () => {
    try {
        await loadMessages();
    } catch (error) {
        showError(error);
    }
});

$("sendMessage").addEventListener("click", async () => {
    try {
        if (!activeSessionId) throw new Error("Create or select a session first.");

        const content = $("agentMessage").value.trim();
        if (!content) throw new Error("Enter an agent message.");

        await SessionAPI.sendMessage(activeSessionId, "agent", content);
        $("agentMessage").value = "";
        await loadMessages();
    } catch (error) {
        showError(error);
    }
});

$("simulatorNext").addEventListener("click", async () => {
    try {
        if (!activeSessionId) {
            throw new Error("Select a session first.");
        }

        if (activeMode !== "simulator") {
            throw new Error("Select a Simulator Mode session.");
        }

        await SessionAPI.nextSimulatorTurn(activeSessionId);
        await loadMessages();

    } catch (error) {
        showError(error);
    }
});

$("replayNext").addEventListener("click", async () => {
    try {
        if (!activeSessionId) {
            throw new Error("Select a session first.");
        }

        if (activeMode !== "replay") {
            throw new Error("Select a Replay Mode session.");
        }

        await SessionAPI.nextReplayTurn(activeSessionId);
        await loadMessages();

    } catch (error) {
        showError(error);
    }
});

$("coachingReport").addEventListener("click", async () => {
    try {
        if (!activeSessionId) {
            throw new Error("Select a session first.");
        }

        $("reportContent").textContent = "Generating AI coaching report...";

        const result = await SessionAPI.getCoachingReport(activeSessionId);
        renderCoachingReport(result);

    } catch (error) {
        showError(error);
    }
});


refreshSessions().catch(() => {
    $("sessionStatus").textContent =
        "Backend session list will load when the API is available.";
});

// ==========================================



// ==========================================
// PROFESSIONAL AI COACHING REPORT RENDERER
// ==========================================

(function () {
    const panel = document.getElementById("reportContent");
    if (!panel || panel.dataset.rendererReady) return;

    panel.dataset.rendererReady = "true";

    function escapeHTML(value) {
        return String(value ?? "").replace(/[&<>"']/g, ch => ({
            "&": "&amp;", "<": "&lt;", ">": "&gt;",
            '"': "&quot;", "'": "&#39;"
        })[ch]);
    }

    function renderList(items) {
        if (!Array.isArray(items) || !items.length) {
            return "<p>No information available.</p>";
        }
        return "<ul>" + items.map(
            item => `<li>${escapeHTML(item)}</li>`
        ).join("") + "</ul>";
    }

    function renderReport(data) {
        const report = data.coaching_report ||
                       data.coaching ||
                       data;

        const fields = [
            ["Customer Sentiment", report.customer_sentiment || report.sentiment],
            ["Customer Intent", report.customer_intent || report.intent],
            ["Agent Score", report.agent_score ?? report.score],
            ["Escalation Risk", report.escalation_risk],
            ["Agent Tone", report.agent_tone || report.tone_analysis]
        ];

        panel.innerHTML = `
            <div class="ai-report-summary">
                ${fields.filter(item => item[1] !== undefined)
                    .map(item => `
                        <div class="ai-report-section">
                            <strong>${escapeHTML(item[0])}</strong>
                            <p>${escapeHTML(item[1])}</p>
                        </div>
                    `).join("")}
            </div>

            <div class="ai-report-section">
                <h4>Strengths</h4>
                ${renderList(report.strengths)}
            </div>

            <div class="ai-report-section">
                <h4>Areas of Improvement</h4>
                ${renderList(report.improvements)}
            </div>

            <div class="ai-report-section">
                <h4>AI Suggested Reply</h4>
                <p>${escapeHTML(report.suggested_reply || "Not available")}</p>
            </div>
        `;
    }

    const observer = new MutationObserver(() => {
        const raw = panel.textContent.trim();

        if (!raw.startsWith("{")) return;

        try {
            const data = JSON.parse(raw);
            renderReport(data);
        } catch (_) {
            // Ignore incomplete JSON while content is updating.
        }
    });

    observer.observe(panel, {
        childList: true,
        subtree: true,
        characterData: true
    });
})();

