#!/usr/bin/env bash
# 寻迹 CampusFind 一键启动（Linux / macOS）
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BACKEND="$ROOT/backend"
FRONTEND="$ROOT/frontend"

cyan() { printf '\033[36m%s\033[0m\n' "$1"; }
yellow() { printf '\033[33m%s\033[0m\n' "$1"; }
red() { printf '\033[31m%s\033[0m\n' "$1"; }

PYTHON_BIN="${PYTHON:-}"
if [ -z "$PYTHON_BIN" ]; then
  if command -v python3 >/dev/null 2>&1; then
    PYTHON_BIN="python3"
  elif command -v python >/dev/null 2>&1; then
    PYTHON_BIN="python"
  else
    red "未找到 Python 3.10+，请先安装 Python 并确保 python3 在 PATH 中。"
    exit 1
  fi
fi

if ! command -v node >/dev/null 2>&1 || ! command -v npm >/dev/null 2>&1; then
  red "未找到 Node.js / npm，请安装 Node.js 18+ 后重试。"
  exit 1
fi

"$PYTHON_BIN" -c 'import sys; assert sys.version_info >= (3, 10)' 2>/dev/null || {
  red "需要 Python 3.10 或更高版本。"
  exit 1
}

cyan "== 寻迹 CampusFind 一键启动 =="
cyan "项目目录: $ROOT"

cd "$BACKEND"
if [ ! -x .venv/bin/python ] || ! .venv/bin/python -c 'import sys' >/dev/null 2>&1; then
  cyan "创建或修复 Python 虚拟环境..."
  rm -rf .venv
  "$PYTHON_BIN" -m venv .venv
fi

PY="$BACKEND/.venv/bin/python"
"$PY" -m pip install --upgrade pip -q

if [ ! -f .venv/.deps_ok ]; then
  cyan "安装后端依赖（首次启动可能较慢）..."
  if ! "$PY" -m pip install -r requirements.txt; then
    yellow "完整依赖安装失败（常见原因是 ChromaDB 无预编译包）。"
    yellow "自动切换到核心依赖 + JSON 向量存储降级方案。"
    "$PY" -m pip install -r requirements-core.txt
  fi
  touch .venv/.deps_ok
fi

if [ ! -f data/campusfind.db ]; then
  cyan "首次启动：生成 60 条模拟物品和演示图片..."
  "$PY" -m app.seed_data
fi

cyan "启动 FastAPI 后端 http://127.0.0.1:8000 ..."
"$PY" -m uvicorn app.main:app --host 127.0.0.1 --port 8000 &
BACKEND_PID=$!

cd "$FRONTEND"
if [ ! -d node_modules ]; then
  cyan "安装前端依赖（首次启动可能较慢）..."
  npm install --no-audit --no-fund
fi

cyan "启动 Vite 前端 http://127.0.0.1:5173 ..."
rm -rf node_modules/.vite-temp
npm run dev -- --host 127.0.0.1 --port 5173 &
FRONTEND_PID=$!

cleanup() {
  echo
  yellow "正在停止服务..."
  kill "$BACKEND_PID" "$FRONTEND_PID" 2>/dev/null || true
  wait "$BACKEND_PID" "$FRONTEND_PID" 2>/dev/null || true
}
trap cleanup EXIT INT TERM

(
  sleep 4
  if command -v open >/dev/null 2>&1; then
    open http://127.0.0.1:5173 >/dev/null 2>&1 || true
  elif command -v xdg-open >/dev/null 2>&1; then
    xdg-open http://127.0.0.1:5173 >/dev/null 2>&1 || true
  fi
) &

echo
cyan "=============================================="
cyan " 寻迹 CampusFind 已启动"
cyan " 前端: http://127.0.0.1:5173"
cyan " 后端: http://127.0.0.1:8000/docs"
cyan " 学生演示账号: 2024001 / Test@1234"
cyan " 管理员账号: admin / Admin@123"
cyan " 按 Ctrl+C 停止全部服务"
cyan "=============================================="
echo

wait "$FRONTEND_PID"
