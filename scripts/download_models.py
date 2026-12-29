"""Download the optional CPU models into backend/models.

Usage:
    pip install -r backend/requirements-models.txt
    python scripts/download_models.py

The app never downloads models at startup; it only reads local directories.
When downloading is impossible, keep models disabled and the automatic
TF-IDF / histogram fallback remains fully functional.
"""
from __future__ import annotations

import argparse
import os
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
BACKEND = ROOT / "backend"
MODELS = BACKEND / "models"

TEXT_REPO = "BAAI/bge-small-zh-v1.5"
IMAGE_REPO = "OFA-Sys/chinese-clip-vit-base-patch16"


def download(repo_id: str, target: Path) -> None:
    from huggingface_hub import snapshot_download

    print(f"[download] {repo_id} -> {target}")
    snapshot_download(
        repo_id=repo_id,
        local_dir=str(target),
        local_dir_use_symlinks=False,
        resume_download=True,
        ignore_patterns=["*.msgpack", "*.h5", "*.onnx", "*.png", "*.jpg"],
    )
    print(f"[ok] {repo_id}")


def main() -> int:
    parser = argparse.ArgumentParser(description="下载可选的本地嵌入模型")
    parser.add_argument("--text-only", action="store_true")
    parser.add_argument("--image-only", action="store_true")
    parser.add_argument(
        "--mirror",
        help="可选：设置 HuggingFace 镜像，例如 https://hf-mirror.com",
    )
    args = parser.parse_args()

    if args.mirror:
        os.environ["HF_ENDPOINT"] = args.mirror

    try:
        if not args.image_only:
            download(TEXT_REPO, MODELS / "bge-small-zh-v1.5")
        if not args.text_only:
            download(IMAGE_REPO, MODELS / "chinese-clip-vit-base-patch16")
    except ImportError:
        print("缺少依赖。请先执行: pip install -r backend/requirements-models.txt", file=sys.stderr)
        return 1
    except Exception as exc:
        print(f"模型下载失败：{exc}", file=sys.stderr)
        print("系统仍可在降级模式下完整运行，无需额外处理。", file=sys.stderr)
        return 1

    print("\n模型已放到 backend/models/。启用方式：")
    print("  Windows:  set CAMPUSFIND_ENABLE_HEAVY_MODELS=1")
    print("  macOS/Linux: export CAMPUSFIND_ENABLE_HEAVY_MODELS=1")
    print("然后重启后端，访问 /api/v1/health 应看到 bge-small 与 chinese-clip。")
    return 0


if __name__ == "__main__":
    sys.exit(main())
