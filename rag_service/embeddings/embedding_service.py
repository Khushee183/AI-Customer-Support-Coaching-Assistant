from sentence_transformers import SentenceTransformer
import numpy as np

MODEL_NAME = "all-MiniLM-L6-v2"

_model = None


def get_model():
    global _model

    if _model is None:
        _model = SentenceTransformer(MODEL_NAME)

    return _model


def generate_embeddings(texts: list[str]) -> np.ndarray:
    if not texts:
        raise ValueError("Text list cannot be empty.")

    if not all(isinstance(text, str) and text.strip() for text in texts):
        raise ValueError("All texts must be non-empty strings.")

    model = get_model()

    embeddings = model.encode(
        texts,
        normalize_embeddings=True,
        convert_to_numpy=True
    )

    return embeddings


def generate_query_embedding(query: str) -> np.ndarray:
    if not isinstance(query, str) or not query.strip():
        raise ValueError("Query cannot be empty.")

    return generate_embeddings([query])[0]
