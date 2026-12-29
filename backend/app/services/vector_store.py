"""Persistent vector storage.

ChromaDB is the primary backend. If it is unavailable on a lab machine, a JSON
backed store keeps the demo alive with the exact same call surface.
"""
from __future__ import annotations

import json
import logging
import threading
from pathlib import Path

import numpy as np

from app.config import ensure_directories, settings

logger = logging.getLogger(__name__)

TEXT_COLLECTION = "lost_items_text"
IMAGE_COLLECTION = "lost_items_image"


class JsonVectorStore:
    def __init__(self, directory: Path):
        self.directory = directory
        self.directory.mkdir(parents=True, exist_ok=True)
        self._lock = threading.Lock()

    def _path(self, kind: str) -> Path:
        return self.directory / f"{kind}.json"

    def _load(self, kind: str) -> dict:
        path = self._path(kind)
        if not path.exists():
            return {}
        try:
            return json.loads(path.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError):
            return {}

    def upsert(self, kind: str, item_id: int, vector: list[float], metadata: dict | None = None) -> None:
        with self._lock:
            data = self._load(kind)
            data[str(item_id)] = {"vector": vector, "metadata": metadata or {}}
            self._path(kind).write_text(json.dumps(data), encoding="utf-8")

    def delete(self, kind: str, item_id: int) -> None:
        with self._lock:
            data = self._load(kind)
            data.pop(str(item_id), None)
            self._path(kind).write_text(json.dumps(data), encoding="utf-8")

    def get(self, kind: str, ids: list[int]) -> dict[int, list[float]]:
        data = self._load(kind)
        result = {}
        for item_id in ids:
            entry = data.get(str(item_id))
            if entry and entry.get("vector"):
                result[item_id] = entry["vector"]
        return result


class ChromaVectorStore:
    def __init__(self):
        import chromadb

        ensure_directories()
        self.client = chromadb.PersistentClient(path=str(settings.CHROMA_DIR))
        self.collections = {
            "text": self.client.get_or_create_collection(
                TEXT_COLLECTION, metadata={"hnsw:space": "cosine"}
            ),
            "image": self.client.get_or_create_collection(
                IMAGE_COLLECTION, metadata={"hnsw:space": "cosine"}
            ),
        }

    def upsert(self, kind: str, item_id: int, vector: list[float], metadata: dict | None = None) -> None:
        self.collections[kind].upsert(
            ids=[str(item_id)],
            embeddings=[vector],
            metadatas=[metadata or {"item_id": item_id}],
        )

    def delete(self, kind: str, item_id: int) -> None:
        try:
            self.collections[kind].delete(ids=[str(item_id)])
        except Exception:  # 删除不存在的向量不应影响业务流程
            pass

    def get(self, kind: str, ids: list[int]) -> dict[int, list[float]]:
        if not ids:
            return {}
        result = self.collections[kind].get(
            ids=[str(item_id) for item_id in ids], include=["embeddings"]
        )
        vectors = {}
        for raw_id, embedding in zip(result.get("ids", []), result.get("embeddings", [])):
            try:
                vectors[int(raw_id)] = list(map(float, embedding))
            except (TypeError, ValueError):
                continue
        return vectors


class VectorStore:
    def __init__(self):
        self.backend = "json"
        self._store = JsonVectorStore(settings.DATA_DIR / "vectors")
        if settings.VECTOR_BACKEND != "json":
            try:
                self._store = ChromaVectorStore()
                self.backend = "chromadb"
            except Exception as exc:  # pragma: no cover - depends on local install
                logger.warning("ChromaDB 初始化失败，切换 JSON 向量存储: %s", exc)

    def upsert(self, kind: str, item_id: int, vector: list[float] | np.ndarray) -> None:
        payload = np.asarray(vector, dtype=np.float32).flatten().tolist()
        self._store.upsert(kind, item_id, payload, {"item_id": item_id})

    def delete(self, kind: str, item_id: int) -> None:
        self._store.delete(kind, item_id)

    def get(self, kind: str, ids: list[int]) -> dict[int, np.ndarray]:
        return {
            item_id: np.asarray(vector, dtype=np.float32)
            for item_id, vector in self._store.get(kind, ids).items()
        }


vector_store = VectorStore()
