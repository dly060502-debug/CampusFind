from __future__ import annotations

import re

from pydantic import BaseModel, Field, field_validator


class RegisterRequest(BaseModel):
    student_no: str = Field(min_length=4, max_length=24)
    nickname: str = Field(min_length=1, max_length=20)
    password: str = Field(min_length=8, max_length=64)

    @field_validator("student_no")
    @classmethod
    def validate_student_no(cls, value: str) -> str:
        value = value.strip()
        if not re.fullmatch(r"[A-Za-z0-9_-]{4,24}", value):
            raise ValueError("学号/工号只能包含字母、数字、下划线或短横线")
        return value

    @field_validator("nickname")
    @classmethod
    def strip_nickname(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("昵称不能为空")
        return value


class LoginRequest(BaseModel):
    student_no: str
    password: str


class UserOut(BaseModel):
    id: int
    student_no: str
    nickname: str
    role: str
    avatar_color: str
    created_at: str | None = None


class TokenOut(BaseModel):
    access_token: str
    token_type: str = "bearer"
    expires_in: int
    user: UserOut
