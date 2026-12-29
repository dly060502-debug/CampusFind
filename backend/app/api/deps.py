from __future__ import annotations

from fastapi import Depends
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import User
from app.utils.response import AppError
from app.utils.security import decode_access_token

bearer = HTTPBearer(auto_error=False)


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer),
    db: Session = Depends(get_db),
) -> User:
    if credentials is None or not credentials.credentials:
        raise AppError(1002, "请先登录", 401)
    payload = decode_access_token(credentials.credentials)
    if not payload or not payload.get("sub"):
        raise AppError(1002, "登录状态已失效，请重新登录", 401)
    user = db.get(User, int(payload["sub"]))
    if not user:
        raise AppError(1002, "用户不存在或已注销", 401)
    return user


def get_optional_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer),
    db: Session = Depends(get_db),
) -> User | None:
    if credentials is None or not credentials.credentials:
        return None
    payload = decode_access_token(credentials.credentials)
    if not payload or not payload.get("sub"):
        return None
    return db.get(User, int(payload["sub"]))


def require_admin(user: User = Depends(get_current_user)) -> User:
    if user.role != "admin":
        raise AppError(1003, "需要管理员权限", 403)
    return user
