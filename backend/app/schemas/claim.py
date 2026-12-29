from __future__ import annotations

import re

from pydantic import BaseModel, Field, field_validator


class ClaimAnswer(BaseModel):
    question_id: int
    answer_hash: str = Field(min_length=64, max_length=64)

    @field_validator("answer_hash")
    @classmethod
    def sha256_hex(cls, value: str) -> str:
        if not re.fullmatch(r"[0-9a-fA-F]{64}", value):
            raise ValueError("答案哈希必须是 SHA-256 十六进制字符串")
        return value.lower()


class ClaimSubmitRequest(BaseModel):
    answers: list[ClaimAnswer] = Field(min_length=1, max_length=3)


class ClaimCodeOut(BaseModel):
    code: str = ""
    status: str = "ISSUED"
    issued_at: str | None = None
    used_at: str | None = None


class ClaimOut(BaseModel):
    id: int
    item_id: int
    item_title: str
    item_type: str
    item_status: str
    claimant_id: int
    claimant_nickname: str
    status: str
    attempt_count: int
    cooldown_until: str | None = None
    verified_at: str | None = None
    created_at: str | None = None
    questions_count: int = 0
    required_correct: int = 0
    code: ClaimCodeOut | None = None
    cover_url: str | None = None


class ClaimVerifyResult(BaseModel):
    passed: bool
    message: str
    claim_id: int
    status: str
    correct_count: int | None = None
    total_questions: int
    required_correct: int
    attempts_left: int
    cooldown_until: str | None = None
    claim_code: str | None = None


class ConfirmCodeRequest(BaseModel):
    code: str = Field(min_length=6, max_length=6)
