from __future__ import annotations

import secrets
from datetime import datetime, timedelta

import bcrypt
from jose import JWTError, jwt

from app.config import settings

CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"


def hash_password(password: str) -> str:
    # bcrypt 只处理前 72 字节，这里显式截断避免新版依赖直接抛错
    raw = password.encode("utf-8")[:72]
    return bcrypt.hashpw(raw, bcrypt.gensalt(rounds=settings.BCRYPT_ROUNDS)).decode()


def verify_password(password: str, password_hash: str) -> bool:
    try:
        return bcrypt.checkpw(password.encode("utf-8")[:72], password_hash.encode())
    except ValueError:
        return False


def create_access_token(user_id: int, student_no: str, role: str) -> tuple[str, int]:
    expires_in = settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60
    expire = datetime.utcnow() + timedelta(seconds=expires_in)
    payload = {
        "sub": str(user_id),
        "student_no": student_no,
        "role": role,
        "exp": expire,
    }
    token = jwt.encode(payload, settings.SECRET_KEY, algorithm=settings.JWT_ALGORITHM)
    return token, expires_in


def decode_access_token(token: str) -> dict | None:
    try:
        return jwt.decode(token, settings.SECRET_KEY, algorithms=[settings.JWT_ALGORITHM])
    except JWTError:
        return None


def generate_claim_code(length: int | None = None) -> str:
    length = length or settings.CLAIM_CODE_LENGTH
    return "".join(secrets.choice(CODE_ALPHABET) for _ in range(length))


def mask_ip(ip: str | None) -> str | None:
    if not ip:
        return None
    if ":" in ip:  # IPv6 保留前两段
        return ":".join(ip.split(":")[:2]) + ":****"
    parts = ip.split(".")
    if len(parts) == 4:
        return ".".join(parts[:2]) + ".*.*"
    return "***"
