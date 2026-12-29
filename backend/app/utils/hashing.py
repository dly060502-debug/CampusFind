from __future__ import annotations

import hashlib
import hmac
import re


def normalize_answer(answer: str) -> str:
    """前端 utils/hash.ts 必须使用完全相同的归一化规则。"""
    value = answer.strip().lower()
    value = re.sub(r"\s+", "", value)
    return value


def sha256_answer(answer: str) -> str:
    return hashlib.sha256(normalize_answer(answer).encode("utf-8")).hexdigest()


def compare_hashes(submitted_hash: str, stored_hash: str) -> bool:
    return hmac.compare_digest(submitted_hash.lower(), stored_hash.lower())
