from pathlib import Path
import json
import numpy as np


class VectorStore:
    def __init__(self, storage_dir=None):
        self.documents = []
        self.embeddings = []
        self.metadata = []

        self.storage_dir = Path(storage_dir) if storage_dir else (
            Path(__file__).resolve().parents[2] / "storage"
        )
        self.storage_dir.mkdir(parents=True, exist_ok=True)
        self.storage_file = self.storage_dir / "vector_store.npz"
        self.metadata_file = self.storage_dir / "metadata.json"

        self.load()

    def add_documents(self, chunks, embeddings, metadata=None):
        if not chunks:
            raise ValueError("No chunks provided")

        embeddings = np.asarray(embeddings, dtype=np.float32)

        if embeddings.ndim != 2:
            raise ValueError("Embeddings must be a 2D array")

        if len(chunks) != len(embeddings):
            raise ValueError("Chunks and embeddings count mismatch")

        if self.embeddings and embeddings.shape[1] != self.embeddings[0].shape[0]:
            raise ValueError("Embedding dimensions do not match stored data")

        if metadata is None:
            metadata = [{} for _ in chunks]

        if len(metadata) != len(chunks):
            raise ValueError("Metadata count mismatch")

        self.documents.extend(chunks)
        self.embeddings.extend(embeddings)
        self.metadata.extend(metadata)

        self.save()

        return {
            "message": "Documents indexed and saved successfully",
            "total_documents": len(self.documents)
        }

    def search(self, query_embedding, top_k=3):
        if not self.documents:
            return []

        if top_k < 1:
            raise ValueError("top_k must be at least 1")

        query_embedding = np.asarray(
            query_embedding, dtype=np.float32
        ).reshape(-1)

        stored = np.asarray(self.embeddings, dtype=np.float32)

        if query_embedding.shape[0] != stored.shape[1]:
            raise ValueError("Embedding dimensions do not match")

        query_norm = np.linalg.norm(query_embedding)

        if query_norm == 0:
            raise ValueError("Query embedding cannot be zero")

        scores = (
            stored @ query_embedding
        ) / (
            np.linalg.norm(stored, axis=1) * query_norm + 1e-10
        )

        indices = np.argsort(scores)[::-1][
            :min(top_k, len(self.documents))
        ]

        return [
            {
                "chunk": self.documents[i],
                "score": float(scores[i]),
                "metadata": self.metadata[i]
            }
            for i in indices
        ]

    def save(self):
        if not self.embeddings:
            return

        np.savez_compressed(
            self.storage_file,
            embeddings=np.asarray(self.embeddings, dtype=np.float32)
        )

        with open(self.metadata_file, "w", encoding="utf-8") as file:
            json.dump(
                {
                    "documents": self.documents,
                    "metadata": self.metadata
                },
                file,
                ensure_ascii=False,
                indent=2
            )

    def load(self):
        if not self.storage_file.exists() or not self.metadata_file.exists():
            return

        with np.load(self.storage_file) as data:
            embeddings = data["embeddings"]

        with open(self.metadata_file, "r", encoding="utf-8") as file:
            saved = json.load(file)

        documents = saved["documents"]
        metadata = saved["metadata"]

        if len(documents) != len(embeddings) or len(metadata) != len(documents):
            raise ValueError("Saved vector store files are inconsistent")

        self.documents = documents
        self.embeddings = list(embeddings)
        self.metadata = metadata
