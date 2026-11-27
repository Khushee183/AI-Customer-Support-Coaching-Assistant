import { createSession, getSessions } from "./api.js";

const form = document.getElementById("sessionForm");
const modeInput = document.getElementById("mode");
const simulatorFields = document.getElementById("simulatorFields");
const replayFields = document.getElementById("replayFields");
const message = document.getElementById("message");
const createBtn = document.getElementById("createBtn");

document.querySelectorAll(".mode").forEach(button => {
    button.addEventListener("click", () => {
        document.querySelectorAll(".mode").forEach(item =>
            item.classList.remove("active")
        );

        button.classList.add("active");
        const mode = button.dataset.mode;
        modeInput.value = mode;

        simulatorFields.classList.toggle("hidden", mode !== "simulator");
        replayFields.classList.toggle("hidden", mode !== "replay");

        document.getElementById("persona").required = mode === "simulator";
        document.getElementById("emotion").required = mode === "simulator";
        document.getElementById("transcript").required = mode === "replay";

        message.textContent = "";
    });
});

form.addEventListener("submit", async event => {
    event.preventDefault();

    const mode = modeInput.value;

    const payload = {
        mode,
        product_context: document.getElementById("product").value.trim(),
        scenario: document.getElementById("scenario").value.trim()
    };

    if (mode === "simulator") {
        payload.persona = document.getElementById("persona").value.trim();
        payload.emotional_progression = document.getElementById("emotion").value.trim();
    }

    if (mode === "replay") {
        payload.replay_transcript = document.getElementById("transcript").value.trim();
    }

    createBtn.disabled = true;
    createBtn.textContent = "Creating...";
    message.className = "";
    message.textContent = "Connecting to backend...";

    try {
        const result = await createSession(payload);
        const session = result.session;

        document.getElementById("sessionId").textContent = session.session_id;
        document.getElementById("sessionMode").textContent =
            `Mode: ${session.mode.toUpperCase()}`;

        document.getElementById("result").classList.remove("hidden");

        message.textContent = "Session saved successfully!";
        message.className = "success";

        await loadSessions();
    } catch (error) {
        message.textContent = error.message;
        message.className = "error";
    } finally {
        createBtn.disabled = false;
        createBtn.textContent = "Create Session";
    }
});

async function loadSessions() {
    const list = document.getElementById("sessionsList");
    list.textContent = "Loading sessions...";

    try {
        const result = await getSessions();

        if (!result.sessions.length) {
            list.textContent = "No sessions created yet.";
            return;
        }

        list.innerHTML = "";

        result.sessions.forEach(session => {
            const card = document.createElement("div");
            card.className = "session-card";

            const heading = document.createElement("strong");
            heading.textContent = session.mode.toUpperCase() + " MODE";

            const scenario = document.createElement("p");
            scenario.textContent = session.scenario;

            const id = document.createElement("p");
            id.textContent = "Session ID: " + session.session_id;

            const date = document.createElement("p");
            date.textContent = "Created: " + new Date(session.created_at).toLocaleString();

            card.append(heading, scenario, id, date);
            list.appendChild(card);
        });
    } catch (error) {
        list.textContent = "Could not load sessions: " + error.message;
    }
}

document.getElementById("refreshBtn").addEventListener("click", loadSessions);

loadSessions();
