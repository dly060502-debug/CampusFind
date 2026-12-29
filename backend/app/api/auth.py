from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.config import settings
from app.database import get_db
from app.models import User
from app.schemas.auth import LoginRequest, RegisterRequest
from app.utils.response import AppError, ok
from app.utils.security import create_access_token, hash_password, verify_password
from app.utils.serializers import user_public

router = APIRouter(prefix="/auth", tags=["auth"])

AVATAR_COLORS = ["#2563EB", "#06B6D4", "#8B5CF6", "#F59E0B", "#10B981", "#EC4899", "#F97316", "#14B8A6"]


@router.post("/register", status_code=201)
def register(payload: RegisterRequest, db: Session = Depends(get_db)):
    exists = db.query(User).filter(User.student_no == payload.student_no).first()
    if exists:
        raise AppError(1001, "该学号/工号已注册", 409)
    color = AVATAR_COLORS[len(payload.student_no) % len(AVATAR_COLORS)]
    user = User(
        student_no=payload.student_no,
        nickname=payload.nickname,
        password_hash=hash_password(payload.password),
        role="student",
        avatar_color=color,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    token, expires_in = create_access_token(user.id, user.student_no, user.role)
    return ok(
        {"access_token": token, "token_type": "bearer", "expires_in": expires_in, "user": user_public(user)},
        "注册成功",
    )


@router.post("/login")
def login(payload: LoginRequest, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.student_no == payload.student_no.strip()).first()
    if not user or not verify_password(payload.password, user.password_hash):
        raise AppError(1001, "学号/工号或密码错误", 401)
    token, expires_in = create_access_token(user.id, user.student_no, user.role)
    return ok(
        {"access_token": token, "token_type": "bearer", "expires_in": expires_in, "user": user_public(user)},
        "登录成功",
    )


@router.get("/me")
def me(user: User = Depends(get_current_user)):
    return ok(user_public(user))


@router.get("/config")
def public_config():
    return ok(
        {
            "categories": settings.CATEGORIES,
            "colors": settings.COLORS,
            "pois": settings.CAMPUS_POIS,
            "claim_max_attempts": settings.CLAIM_MAX_ATTEMPTS,
        }
    )
