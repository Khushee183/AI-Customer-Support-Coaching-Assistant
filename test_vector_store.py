import numpy as np
from rag_service.retrieval import VectorStore

store = VectorStore()

print("Existing documents:", len(store.documents))

test_store = VectorStore(storage_dir="./storage/vector_test")

test_store.add_documents(
    [
        "Delivery takes 3 days",
        "Refund takes 5 days",
        "Delivery takes 4 days"
    ],
    np.array([
        [1, 0],
        [0, 1],
        [0.9, 0.1]
    ], dtype=np.float32)
)

print("\nSearch Results:")
print(test_store.search(np.array([1, 0]), top_k=2))

reloaded_store = VectorStore(storage_dir="./storage/vector_test")

print("\nPersistence Test:")
print("Reloaded documents:", len(reloaded_store.documents))
print("Reloaded search:", reloaded_store.search(np.array([1, 0]), top_k=2))

assert len(reloaded_store.documents) == 3
assert reloaded_store.search(np.array([1, 0]), top_k=1)[0]["chunk"] == "Delivery takes 3 days"

print("\nALL VECTOR STORE TESTS PASSED")
