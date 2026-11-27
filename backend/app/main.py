from contextlib import asynccontextmanager
from pathlib import Path
import json
import sqlite3
import uuid
from datetime import datetime, timezone
from typing import Literal, Optional

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field, model_validator


PROJECT_ROOT = Path(__file__).resolve().parents[2]
DATABASE_DIR = PROJECT_ROOT / "database"
DATABASE_PATH = DATABASE_DIR / "sessions.db"


def get_connection():
    DATABASE_DIR.mkdir(parents=True, exist_ok=True)
    connection = sqlite3.connect(DATABASE_PATH)
    connection.row_factory = sqlite3.Row
    return connection


def initialize_database():
    with get_connection() as connection:
        connection.execute("""
            CREATE TABLE IF NOT EXISTS sessions (
                session_id TEXT PRIMARY KEY,
                mode TEXT NOT NULL,
                product_context TEXT NOT NULL,
                scenario TEXT NOT NULL,
                persona TEXT,
                emotional_progression TEXT,
                replay_transcript TEXT,
                created_at TEXT NOT NULL
            )
        """)
        connection.commit()


@asynccontextmanager
async def lifespan(app: FastAPI):
    initialize_database()
    initialize_conversation_table()
    yield


app = FastAPI(
    title="AI Customer Support Coaching Assistant",
    description="Session Configuration API",
    version="1.0.0",
    lifespan=lifespan
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class SessionCreate(BaseModel):
    mode: Literal["simulator", "manual", "replay"]
    product_context: str = Field(min_length=1)
    scenario: str = Field(min_length=1)
    persona: Optional[str] = None
    emotional_progression: Optional[str] = None
    replay_transcript: Optional[str] = None

    @model_validator(mode="after")
    def validate_mode_fields(self):
        if self.mode == "simulator":
            if not self.persona or not self.emotional_progression:
                raise ValueError(
                    "Simulator requires persona and emotional_progression"
                )

        if self.mode == "replay":
            if not self.replay_transcript:
                raise ValueError(
                    "Replay requires replay_transcript"
                )

        return self


def row_to_dict(row):
    return {
        "session_id": row["session_id"],
        "mode": row["mode"],
        "product_context": row["product_context"],
        "scenario": row["scenario"],
        "persona": row["persona"],
        "emotional_progression": row["emotional_progression"],
        "replay_transcript": row["replay_transcript"],
        "created_at": row["created_at"]
    }


@app.get("/")
def root():
    return {
        "message": "AI Customer Support Coaching Assistant API",
        "status": "running"
    }


@app.get("/health")
def health():
    return {"status": "healthy"}


@app.post("/api/sessions", status_code=201)
def create_session(data: SessionCreate):
    session_id = str(uuid.uuid4())
    created_at = datetime.now(timezone.utc).isoformat()

    try:
        with get_connection() as connection:
            connection.execute(
                """
                INSERT INTO sessions (
                    session_id, mode, product_context, scenario,
                    persona, emotional_progression,
                    replay_transcript, created_at
                )
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    session_id,
                    data.mode,
                    data.product_context,
                    data.scenario,
                    data.persona,
                    data.emotional_progression,
                    data.replay_transcript,
                    created_at
                )
            )
            connection.commit()

        return {
            "message": "Session created successfully",
            "session": {
                "session_id": session_id,
                **data.model_dump(),
                "created_at": created_at
            }
        }

    except sqlite3.Error as error:
        raise HTTPException(
            status_code=500,
            detail=f"Database error: {error}"
        )


@app.get("/api/sessions")
def get_all_sessions():
    with get_connection() as connection:
        rows = connection.execute(
            "SELECT * FROM sessions ORDER BY created_at DESC"
        ).fetchall()

    return {
        "total": len(rows),
        "sessions": [row_to_dict(row) for row in rows]
    }


@app.get("/api/sessions/{session_id}")
def get_session(session_id: str):
    with get_connection() as connection:
        row = connection.execute(
            "SELECT * FROM sessions WHERE session_id = ?",
            (session_id,)
        ).fetchone()

    if row is None:
        raise HTTPException(
            status_code=404,
            detail="Session not found"
        )

    return {"session": row_to_dict(row)}


# RAG API Integration
from rag_service.api import router as rag_router
app.include_router(rag_router)



# Conversation History Database

def initialize_conversation_table():
    with get_connection() as connection:
        connection.execute("""
            CREATE TABLE IF NOT EXISTS conversation_messages (
                message_id TEXT PRIMARY KEY,
                session_id TEXT NOT NULL,
                role TEXT NOT NULL,
                content TEXT NOT NULL,
                created_at TEXT NOT NULL,
                FOREIGN KEY (session_id)
                    REFERENCES sessions(session_id)
            )
        """)

        connection.execute("""
            CREATE INDEX IF NOT EXISTS idx_conversation_session
            ON conversation_messages(session_id)
        """)

        connection.commit()


# ==========================================
# CONVERSATION MANAGEMENT APIs
# ==========================================

class ConversationMessageCreate(BaseModel):
    role: Literal["customer", "agent"]
    content: str = Field(min_length=1)


@app.post("/api/sessions/{session_id}/messages", status_code=201)
def save_conversation_message(
    session_id: str,
    data: ConversationMessageCreate
):
    with get_connection() as connection:
        session = connection.execute(
            "SELECT session_id FROM sessions WHERE session_id = ?",
            (session_id,)
        ).fetchone()

        if session is None:
            raise HTTPException(
                status_code=404,
                detail="Session not found"
            )

        message_id = str(uuid.uuid4())
        created_at = datetime.now(timezone.utc).isoformat()

        connection.execute(
            """
            INSERT INTO conversation_messages
            (message_id, session_id, role, content, created_at)
            VALUES (?, ?, ?, ?, ?)
            """,
            (
                message_id,
                session_id,
                data.role,
                data.content.strip(),
                created_at
            )
        )
        connection.commit()

    return {
        "status": "success",
        "message": {
            "message_id": message_id,
            "session_id": session_id,
            "role": data.role,
            "content": data.content.strip(),
            "created_at": created_at
        }
    }


@app.get("/api/sessions/{session_id}/messages")
def get_conversation_history(session_id: str):

    with get_connection() as connection:
        session = connection.execute(
            "SELECT session_id FROM sessions WHERE session_id = ?",
            (session_id,)
        ).fetchone()

        if session is None:
            raise HTTPException(
                status_code=404,
                detail="Session not found"
            )

        rows = connection.execute(
            """
            SELECT * FROM conversation_messages
            WHERE session_id = ?
            ORDER BY created_at ASC
            """,
            (session_id,)
        ).fetchall()

    return {
        "session_id": session_id,
        "total_messages": len(rows),
        "messages": [
            {
                "message_id": row["message_id"],
                "role": row["role"],
                "content": row["content"],
                "created_at": row["created_at"]
            }
            for row in rows
        ]
    }


@app.get("/api/sessions/{session_id}/report")
def get_session_report(session_id: str):

    with get_connection() as connection:
        session = connection.execute(
            "SELECT * FROM sessions WHERE session_id = ?",
            (session_id,)
        ).fetchone()

        if session is None:
            raise HTTPException(
                status_code=404,
                detail="Session not found"
            )

        rows = connection.execute(
            """
            SELECT role, content, created_at
            FROM conversation_messages
            WHERE session_id = ?
            ORDER BY created_at ASC
            """,
            (session_id,)
        ).fetchall()

    customer_count = sum(
        1 for row in rows if row["role"] == "customer"
    )
    agent_count = sum(
        1 for row in rows if row["role"] == "agent"
    )

    return {
        "status": "success",
        "session_id": session_id,
        "mode": session["mode"],
        "total_messages": len(rows),
        "customer_messages": customer_count,
        "agent_messages": agent_count,
        "conversation_complete": len(rows) > 0 and agent_count > 0,
        "transcript": [
            {
                "role": row["role"],
                "content": row["content"],
                "created_at": row["created_at"]
            }
            for row in rows
        ]
    }

# SESSION AI INTEGRATION


# SESSION AI INTEGRATION

@app.post("/api/sessions/{session_id}/simulator/next")
def session_simulator_next(session_id: str):

    from rag_service.api import (
        CustomerSimulatorRequest,
        simulate_customer_turn
    )

    with get_connection() as connection:
        session = connection.execute(
            "SELECT * FROM sessions WHERE session_id = ?",
            (session_id,)
        ).fetchone()

        if session is None:
            raise HTTPException(404, "Session not found")

        if session["mode"] != "simulator":
            raise HTTPException(
                400, "Session is not in simulator mode"
            )

        rows = connection.execute(
            """
            SELECT role, content
            FROM conversation_messages
            WHERE session_id = ?
            ORDER BY created_at ASC
            """,
            (session_id,)
        ).fetchall()

    history = [
        {"role": row["role"], "content": row["content"]}
        for row in rows
    ]

    request_data = CustomerSimulatorRequest(
        product_context=session["product_context"],
        scenario=session["scenario"],
        persona=session["persona"],
        emotional_progression=session["emotional_progression"],
        conversation_history=history
    )

    result = simulate_customer_turn(request_data)
    customer = result["customer"]

    with get_connection() as connection:
        connection.execute(
            """
            INSERT INTO conversation_messages
            (message_id, session_id, role, content, created_at)
            VALUES (?, ?, ?, ?, ?)
            """,
            (
                str(uuid.uuid4()),
                session_id,
                "customer",
                customer["customer_message"],
                datetime.now(timezone.utc).isoformat()
            )
        )
        connection.commit()

    return {
        "status": "success",
        "session_id": session_id,
        "customer": customer,
        "turn": result["turn"]
    }


@app.post("/api/sessions/{session_id}/coaching-report")
def session_coaching_report(session_id: str):

    from rag_service.api import (
        AgentCoachingRequest,
        evaluate_agent_response
    )

    with get_connection() as connection:
        session = connection.execute(
            "SELECT session_id FROM sessions WHERE session_id = ?",
            (session_id,)
        ).fetchone()

        if session is None:
            raise HTTPException(404, "Session not found")

        rows = connection.execute(
            """
            SELECT role, content
            FROM conversation_messages
            WHERE session_id = ?
            ORDER BY created_at ASC
            """,
            (session_id,)
        ).fetchall()

    customer_messages = [
        row["content"] for row in rows
        if row["role"] == "customer"
    ]

    agent_messages = [
        row["content"] for row in rows
        if row["role"] == "agent"
    ]

    if not customer_messages or not agent_messages:
        raise HTTPException(
            400,
            "At least one customer message and agent response are required"
        )

    result = evaluate_agent_response(
        AgentCoachingRequest(
            customer_message=customer_messages[-1],
            agent_response=agent_messages[-1]
        )
    )

    return {
        "status": "success",
        "session_id": session_id,
        "conversation_messages": len(rows),
        "coaching_report": result["coaching"],
        "knowledge_base_used": result["knowledge_base_used"]
    }


# REPLAY MODE INTEGRATION

def parse_replay_transcript(transcript):
    import json
    import re

    messages = []

    try:
        parsed = json.loads(transcript)

        if isinstance(parsed, dict):
            parsed = parsed.get("messages", [])

        if isinstance(parsed, list):
            for item in parsed:
                if not isinstance(item, dict):
                    continue

                speaker = str(
                    item.get("role") or item.get("speaker") or item.get("sender") or "customer"
                ).lower()

                content = (
                    item.get("content")
                    or item.get("message")
                    or item.get("text")
                    or ""
                )

                content = str(content).strip()

                if not content:
                    continue

                role = "agent" if any(
                    word in speaker for word in ["agent", "assistant", "support"]
                ) else "customer"

                messages.append({"role": role, "content": content})

            if messages:
                return messages

    except (ValueError, TypeError):
        pass

    lines = [
        line.strip()
        for line in str(transcript or "").splitlines()
        if line.strip()
    ]

    for index, line in enumerate(lines):
        match = re.match(
            r"^(customer|agent|assistant|support|user)\s*:\s*(.*)$",
            line,
            re.IGNORECASE
        )

        if match:
            speaker = match.group(1).lower()
            content = match.group(2).strip()

            role = "agent" if speaker in ["agent", "assistant", "support"] else "customer"
        else:
            content = line
            role = "customer" if index % 2 == 0 else "agent"

        if content:
            messages.append({"role": role, "content": content})

    return messages


@app.post("/api/sessions/{session_id}/replay/next")
def replay_next_message(session_id: str):
    with get_connection() as connection:
        session_row = connection.execute(
            "SELECT * FROM sessions WHERE session_id = ?",
            (session_id,)
        ).fetchone()

        if session_row is None:
            raise HTTPException(status_code=404, detail="Session not found")

        session = row_to_dict(session_row)

        if session["mode"] != "replay":
            raise HTTPException(
                status_code=400,
                detail="This endpoint is only available for replay sessions"
            )

        transcript_messages = parse_replay_transcript(
            session.get("replay_transcript") or ""
        )

        saved_count = connection.execute(
            """
            SELECT COUNT(*) AS total
            FROM conversation_messages
            WHERE session_id = ?
            """,
            (session_id,)
        ).fetchone()["total"]

        if saved_count >= len(transcript_messages):
            return {
                "session_id": session_id,
                "completed": True,
                "message": "Replay completed",
                "total_messages": len(transcript_messages)
            }

        next_message = transcript_messages[saved_count]

        connection.execute(
            """
            INSERT INTO conversation_messages
            (message_id, session_id, role, content, created_at)
            VALUES (?, ?, ?, ?, ?)
            """,
            (
                str(uuid.uuid4()),
                session_id,
                next_message["role"],
                next_message["content"],
                datetime.now(timezone.utc).isoformat()
            )
        )

        connection.commit()

    return {
        "session_id": session_id,
        "completed": False,
        "turn": saved_count + 1,
        "total_messages": len(transcript_messages),
        "message": next_message
    }

# CONVERSATION MANAGEMENT INTEGRATION


# CONVERSATION MANAGEMENT INTEGRATION

@app.post("/api/sessions/{session_id}/messages")
def save_session_message(session_id: str, data: dict):

    role = str(data.get("role", "agent")).lower().strip()
    content = str(data.get("content", "")).strip()

    if role not in ("agent", "customer"):
        raise HTTPException(
            400, "Role must be agent or customer"
        )

    if not content:
        raise HTTPException(
            400, "Message content cannot be empty"
        )

    with get_connection() as connection:
        session = connection.execute(
            "SELECT session_id FROM sessions WHERE session_id = ?",
            (session_id,)
        ).fetchone()

        if session is None:
            raise HTTPException(404, "Session not found")

        message_id = str(uuid.uuid4())
        created_at = datetime.now(timezone.utc).isoformat()

        connection.execute(
            """
            INSERT INTO conversation_messages
            (message_id, session_id, role, content, created_at)
            VALUES (?, ?, ?, ?, ?)
            """,
            (
                message_id,
                session_id,
                role,
                content,
                created_at
            )
        )
        connection.commit()

    return {
        "status": "success",
        "message": {
            "message_id": message_id,
            "session_id": session_id,
            "role": role,
            "content": content,
            "created_at": created_at
        }
    }


@app.get("/api/sessions/{session_id}/messages")
def get_session_messages(session_id: str):

    with get_connection() as connection:
        session = connection.execute(
            "SELECT session_id FROM sessions WHERE session_id = ?",
            (session_id,)
        ).fetchone()

        if session is None:
            raise HTTPException(404, "Session not found")

        rows = connection.execute(
            """
            SELECT message_id, session_id, role, content, created_at
            FROM conversation_messages
            WHERE session_id = ?
            ORDER BY created_at ASC, rowid ASC
            """,
            (session_id,)
        ).fetchall()

    return {
        "status": "success",
        "session_id": session_id,
        "total_messages": len(rows),
        "messages": [
            dict(row) for row in rows
        ]
    }

