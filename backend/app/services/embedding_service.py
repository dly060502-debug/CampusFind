from __future__ import annotations

import logging
import threading
from datetime import datetime
from pathlib import Path

import numpy as np

from app.config import settings
from app.database import SessionLocal
from app.models import EmbeddingStatus, Item
from app.services.text_features import build_item_text, tfidf_scores
from app.services.vector_store import vector_store
from app.utils.image_utils import extract_visual_features

logger = logging.getLogger(__name__)


class EmbeddingService:
    """Loads dense models when available; otherwise reports and uses fallbacks."""

    def __init__(self):
        self.text_model_name = "tfidf-fallback"
        self.image_model_name = "histogram-fallback"
        self.text_model = None
        self.image_model = None
        self.image_processor = None
        self._loaded = False
        self._load_lock = threading.Lock()
        self.load_error: str | None = None

    def ensure_loaded(self, force: bool = False) -> None:
        with self._load_lock:
            if self._loaded and not force:
                return
            self._loaded = True
            if not settings.ENABLE_HEAVY_MODELS:
                logger.info("未启用重量级模型，文本/图像通道使用启发式降级方案")
                return
            self._load_text_model()
            self._load_image_model()

    def _load_text_model(self) -> None:
        try:  # pragma: no cover - requires optional model packages
            from sentence_transformers import SentenceTransformer

            source = (
                str(settings.TEXT_MODEL_DIR)
                if settings.TEXT_MODEL_DIR.exists()
                else settings.TEXT_MODEL_ID
            )
            self.text_model = SentenceTransformer(source, device="cpu", local_files_only=True)
            self.text_model_name = "bge-small"
            logger.info("文本模型已加载: %s", settings.TEXT_MODEL_ID)
        except Exception as exc:  # pragma: no cover
            self.load_error = str(exc)[:300]
            self.text_model = None
            self.text_model_name = "tfidf-fallback"
            logger.warning("bge-small 加载失败，文本通道降级为 TF-IDF: %s", exc)

    def _load_image_model(self) -> None:
        try:  # pragma: no cover - requires optional model packages
            import torch
            from transformers import ChineseCLIPModel, ChineseCLIPProcessor

            source = (
                str(settings.IMAGE_MODEL_DIR)
                if settings.IMAGE_MODEL_DIR.exists()
                else settings.IMAGE_MODEL_ID
            )
            self.image_model = ChineseCLIPModel.from_pretrained(
                source, local_files_only=True
            ).to("cpu").eval()
            self.image_processor = ChineseCLIPProcessor.from_pretrained(
                source, local_files_only=True
            )
            self.image_model_name = "chinese-clip"
            logger.info("图像模型已加载: %s (torch %s)", settings.IMAGE_MODEL_ID, torch.__version__)
        except Exception as exc:  # pragma: no cover
            self.load_error = (self.load_error or "") + " | " + str(exc)[:300]
            self.image_model = None
            self.image_model_name = "histogram-fallback"
            logger.warning("Chinese-CLIP 加载失败，图像通道降级为主色直方图: %s", exc)

    @property
    def text_degraded(self) -> bool:
        return self.text_model is None

    @property
    def image_degraded(self) -> bool:
        return self.image_model is None

    @property
    def vector_backend(self) -> str:
        return vector_store.backend

    def health(self) -> dict:
        if not self._loaded:
            self.ensure_loaded()
        return {
            "text_model": self.text_model_name,
            "image_model": self.image_model_name,
            "text_loaded": self.text_model is not None,
            "image_loaded": self.image_model is not None,
            "vector_backend": self.vector_backend,
            "ocr": "disabled",
            "heavy_models_enabled": settings.ENABLE_HEAVY_MODELS,
            "load_error": self.load_error,
        }

    def embed_texts(self, texts: list[str]) -> np.ndarray | None:
        if self.text_model is None:
            return None
        vectors = self.text_model.encode(
            texts, normalize_embeddings=True, batch_size=8, show_progress_bar=False
        )
        return np.asarray(vectors, dtype=np.float32)

    def embed_images(self, paths: list[Path]) -> np.ndarray | None:
        if self.image_model is None or self.image_processor is None:
            return None
        try:  # pragma: no cover
            import torch
            from PIL import Image, ImageOps

            images = []
            for path in paths:
                with Image.open(path) as raw:
                    images.append(ImageOps.exif_transpose(raw).convert("RGB"))
            inputs = self.image_processor(images=images, return_tensors="pt")
            with torch.no_grad():
                features = self.image_model.get_image_features(**inputs)
            features = features / features.norm(dim=-1, keepdim=True).clamp_min(1e-8)
            return features.cpu().numpy().astype(np.float32)
        except Exception as exc:  # pragma: no cover
            logger.warning("图像编码失败: %s", exc)
            return None

    def text_scores(self, query: str, item_ids: list[int], documents: list[str]) -> tuple[list[float], bool]:
        """Returns (scores aligned with item_ids, degraded_flag)."""
        if not documents:
            return [], self.text_degraded
        if self.text_model is None:
            return tfidf_scores(query, documents), True

        stored = vector_store.get("text", item_ids)
        missing = [(item_id, doc) for item_id, doc in zip(item_ids, documents) if item_id not in stored]
        if missing:
            vectors = self.embed_texts([doc for _, doc in missing])
            if vectors is not None:
                for (item_id, _), vector in zip(missing, vectors):
                    vector_store.upsert("text", item_id, vector)
                    stored[item_id] = vector
        query_vector = self.embed_texts([query])
        if query_vector is None:
            return tfidf_scores(query, documents), True
        q = query_vector[0]
        scores = []
        for item_id in item_ids:
            vector = stored.get(item_id)
            if vector is None:
                scores.append(0.0)
            else:
                scores.append(float(np.clip(np.dot(q, vector), 0.0, 1.0)))
        return scores, False

    def image_scores(self, query_path: Path, item_ids: list[int], valid_ids: list[int]) -> tuple[list[float], bool]:
        if self.image_model is None:
            return [], True
        stored = vector_store.get("image", valid_ids)
        missing = [item_id for item_id in valid_ids if item_id not in stored]
        if missing:
            from app.database import SessionLocal
            from app.models import Item

            db = SessionLocal()
            try:
                paths = []
                ids = []
                for item_id in missing:
                    item = db.get(Item, item_id)
                    if item and item.images:
                        paths.append(settings.UPLOAD_DIR / item.images[0].file_path)
                        ids.append(item_id)
                if paths:
                    vectors = self.embed_images(paths)
                    if vectors is not None:
                        for item_id, vector in zip(ids, vectors):
                            vector_store.upsert("image", item_id, vector)
                            stored[item_id] = vector
            finally:
                db.close()

        query_vectors = self.embed_images([query_path])
        if query_vectors is None:
            return [], True
        q = query_vectors[0]
        scores = []
        for item_id in item_ids:
            vector = stored.get(item_id)
            scores.append(float(np.clip(np.dot(q, vector), 0.0, 1.0)) if vector is not None else 0.0)
        return scores, False

    def item_text(self, item: Item) -> str:
        return build_item_text(
            item.title, item.description, item.category, item.colors, item.location_name
        )

    def process_item(self, item_id: int) -> None:
        """Background task. Opens its own session because the request scope is gone."""
        db = SessionLocal()
        try:
            item = db.get(Item, item_id)
            if not item:
                return
            try:
                if self.text_model is not None:
                    vector = self.embed_texts([self.item_text(item)])
                    if vector is not None:
                        vector_store.upsert("text", item.id, vector[0])
                else:
                    vector_store.delete("text", item.id)

                if item.images:
                    cover = item.images[0]
                    cover_path = settings.UPLOAD_DIR / cover.file_path
                    if cover.feature_json is None and cover_path.exists():
                        cover.feature_json = extract_visual_features(cover_path)
                    if self.image_model is not None:
                        vector = self.embed_images([cover_path])
                        if vector is not None:
                            vector_store.upsert("image", item.id, vector[0])
                    else:
                        vector_store.delete("image", item.id)
                item.embedding_status = EmbeddingStatus.READY.value
                db.commit()
            except Exception as exc:
                logger.exception("嵌入计算失败 item=%s: %s", item_id, exc)
                item.embedding_status = EmbeddingStatus.FAILED.value
                db.commit()
        finally:
            db.close()

    def reindex_all(self) -> None:
        from app.models import ItemStatus

        db = SessionLocal()
        try:
            ids = [item.id for item in db.query(Item).filter(Item.status != ItemStatus.REJECTED.value).all()]
        finally:
            db.close()
        for item_id in ids:
            self.process_item(item_id)


embedding_service = EmbeddingService()
