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
            activeSessionId = id;
            activeMode = session.mode;
            $("mode").value = activeMode || "manual";
            await loadMessages();
        });

        $("sessionsList").appendChild(item);
    });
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
        if (!activeSessionId) throw new Error("Select a session first.");
        if (activeMode !== "simulator") {
            throw new Error("Select a Simulator Mode session.");
        }

        const result = await SessionAPI.nextSimulatorTurn(activeSessionId);
        if (result.customer && result.customer.customer_message) {
            addMessage({
                role: "customer",
                content: result.customer.customer_message
            });
        } else {
            await loadMessages();
        }
    } catch (error) {
        showError(error);
    }
});

$("replayNext").addEventListener("click", async () => {
    try {
        if (!activeSessionId) throw new Error("Select a session first.");
        if (activeMode !== "replay") {
            throw new Error("Select a Replay Mode session.");
        }

        const result = await SessionAPI.nextReplayTurn(activeSessionId);

        if (result.replay_message) {
            addMessage(result.replay_message);
        } else if (result.status === "completed") {
            alert("Replay completed.");
        }
    } catch (error) {
        showError(error);
    }
});


function reportLabel(key) {
    return String(key)
        .replace(/_/g, " ")
        .replace(/\b\w/g, char => char.toUpperCase());
}

function appendReportValue(parent, label, value) {
    if (value === null || value === undefined) return;

    if (typeof value === "object") {
        const section = document.createElement("section");
        section.className = "ai-report-section";

        const heading = document.createElement("h4");
        heading.textContent = label;
        section.appendChild(heading);

        if (Array.isArray(value)) {
            if (!value.length) {
                const empty = document.createElement("p");
                empty.textContent = "No information available.";
                section.appendChild(empty);
            } else {
                value.forEach((item, index) => {
                    appendReportValue(
                        section,
                        "Item " + (index + 1),
                        item
                    );
                });
            }
        } else {
            Object.entries(value).forEach(([key, item]) => {
                appendReportValue(section, reportLabel(key), item);
            });
        }

        parent.appendChild(section);
        return;
    }

    const row = document.createElement("div");
    row.className = "ai-report-row";

    const title = document.createElement("strong");
    title.textContent = label;

    const content = document.createElement("span");
    content.textContent = String(value);

    row.append(title, content);
    parent.appendChild(row);
}

function renderCoachingReport(result) {
    const container = $("reportContent");
    container.innerHTML = "";

    const report = result.coaching_report ?? result.coaching;

    const summary = document.createElement("div");
    summary.className = "ai-report-summary";

    const heading = document.createElement("h3");
    heading.textContent = "Coaching Analysis";

    const message = document.createElement("p");
    message.textContent =
        "AI analysis of the completed customer support conversation.";

    summary.append(heading, message);
    container.appendChild(summary);

    if (report !== undefined && report !== null) {
        if (typeof report === "string") {
            const content = document.createElement("p");
            content.textContent = report;
            container.appendChild(content);
        } else {
            appendReportValue(container, "Coaching Results", report);
        }
    } else {
        const notice = document.createElement("p");
        notice.textContent = "No coaching details were returned by the API.";
        container.appendChild(notice);
    }

    if (result.knowledge_base_used !== undefined) {
        appendReportValue(
            container,
            "Knowledge Base Used",
            result.knowledge_base_used
        );
    }

    if (result.conversation_messages !== undefined) {
        appendReportValue(
            container,
            "Conversation Messages",
            result.conversation_messages
        );
    }
}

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

