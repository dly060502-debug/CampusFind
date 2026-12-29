from __future__ import annotations

import logging
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.encoders import jsonable_encoder
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from starlette.exceptions import HTTPException as StarletteHTTPException

from app.api import admin, auth, claims, items, match, messages
from app.config import ensure_directories, settings
from app.database import SessionLocal, init_db
from app.services.embedding_service import embedding_service
from app.services.maintenance import run_maintenance
from app.utils.response import AppError, fail, ok

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s - %(message)s")
logger = logging.getLogger("campusfind")


@asynccontextmanager
async def lifespan(_app: FastAPI):
    ensure_directories()
    init_db()
    embedding_service.ensure_loaded()
    db = SessionLocal()
    try:
        result = run_maintenance(db)
        if result["expired_items"] or result["expired_codes"]:
            logger.info("启动维护完成: %s", result)
    finally:
        db.close()
    logger.info("寻迹后端已启动，向量存储: %s", embedding_service.vector_backend)
    yield


app = FastAPI(
    title="寻迹 · CampusFind API",
    description="校园失物招领多模态语义匹配与匿名认领核验平台",
    version=settings.VERSION,
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

for router in (auth.router, items.router, match.router, claims.router, admin.router, messages.router):
    app.include_router(router, prefix=settings.API_PREFIX)


@app.get("/health")
@app.get(f"{settings.API_PREFIX}/health", tags=["system"])
def health():
    db = SessionLocal()
    try:
        from app.models import ClaimRequest, Item, User

        data = {
            "status": "ok",
            "version": settings.VERSION,
            "models": embedding_service.health(),
            "database": {
                "users": db.query(User).count(),
                "items": db.query(Item).count(),
                "claims": db.query(ClaimRequest).count(),
            },
            "ocr": "disabled (optional)",
        }
    finally:
        db.close()
    return ok(data)


@app.get(f"{settings.API_PREFIX}", include_in_schema=False)
def api_index():
    return ok(
        {
            "name": settings.APP_NAME,
            "version": settings.VERSION,
            "docs": "/docs",
            "prefix": settings.API_PREFIX,
        }
    )


@app.exception_handler(AppError)
async def app_error_handler(_request: Request, exc: AppError):
    return JSONResponse(
        status_code=exc.status_code,
        content=jsonable_encoder(fail(exc.code, exc.message, exc.data)),
    )


@app.exception_handler(RequestValidationError)
async def validation_error_handler(_request: Request, exc: RequestValidationError):
    errors = [
        {"field": ".".join(str(part) for part in error.get("loc", [])), "message": error.get("msg")}
        for error in exc.errors()
    ]
    return JSONResponse(
        status_code=422,
        content=jsonable_encoder(fail(1001, "参数校验失败", errors)),
    )


@app.exception_handler(StarletteHTTPException)
async def http_error_handler(_request: Request, exc: StarletteHTTPException):
    if exc.status_code == 401:
        code, message = 1002, "未认证或登录已失效"
    elif exc.status_code == 403:
        code, message = 1003, "无权限执行该操作"
    elif exc.status_code == 404:
        code, message = 2001, "资源不存在"
    else:
        code, message = 1001, str(exc.detail)
    return JSONResponse(status_code=exc.status_code, content=fail(code, message))


@app.exception_handler(Exception)
async def unhandled_error_handler(_request: Request, exc: Exception):
    logger.exception("未处理异常: %s", exc)
    return JSONResponse(status_code=500, content=fail(5000, "服务异常，请稍后重试"))


app.mount("/uploads", StaticFiles(directory=str(settings.UPLOAD_DIR)), name="uploads")

frontend_dist = settings.FRONTEND_DIST
if frontend_dist.exists() and (frontend_dist / "index.html").exists():

    @app.get("/{full_path:path}", include_in_schema=False)
    def spa_fallback(full_path: str):
        if full_path.startswith(("api/", "uploads/", "health")):
            raise StarletteHTTPException(status_code=404, detail="Not Found")
        candidate = frontend_dist / full_path
        if candidate.is_file():
            return FileResponse(candidate)
        return FileResponse(frontend_dist / "index.html")


@app.get("/", include_in_schema=False)
def root():
    return ok({"name": settings.APP_NAME, "message": "寻迹 API 正在运行", "docs": "/docs"})
