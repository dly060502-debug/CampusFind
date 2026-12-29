"""Evaluate the matching pipeline against the seeded ground truth.

Run from the repository root:
    python scripts/eval_match.py

The seed metadata contains 10 known lost/found pairs and 20 unrelated queries.
Metrics are computed with the same fusion implementation used by the API.
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
BACKEND = ROOT / "backend"
if str(BACKEND) not in sys.path:
    sys.path.insert(0, str(BACKEND))

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")

from app.config import settings  # noqa: E402
from app.database import SessionLocal  # noqa: E402
from app.schemas.match import MatchFilters  # noqa: E402
from app.services.match_service import run_match  # noqa: E402

WEIGHT_VARIANTS = {
    "默认权重": {"text": 0.45, "image": 0.35, "struct": 0.20},
    "文本优先": {"text": 0.70, "image": 0.10, "struct": 0.20},
    "结构化优先": {"text": 0.20, "image": 0.10, "struct": 0.70},
    "均衡融合": {"text": 0.34, "image": 0.33, "struct": 0.33},
}

# 负样本刻意选择种子库中不存在的物品，避免把“相似但确实相关”的干扰项错当负例
NEGATIVE_QUERIES = [
    "棕色皮质吉他拨片在北门丢了",
    "蓝色滑板停在实验楼门口不见了",
    "一只仓鼠笼子在南门遗失",
    "橙色机械键盘在图书馆丢失",
    "数学作业本落在第二教学楼",
    "银色手环在体育馆更衣室丢失",
    "白色运动鞋在操场看台不见了",
    "粉色化妆包在咖啡书屋遗失",
    "绿色水彩笔套装在行政楼丢失",
    "黑色游戏手柄在东区宿舍丢了",
    "灰色相机包落在风雨操场",
    "蓝色游泳镜在体育馆丢失",
    "黄色尤克里里在活动中心遗失",
    "白色充电线在第一教学楼丢了",
    "红色自行车在食堂门口丢了",
    "紫色文件夹在实验楼遗失",
    "银色保温饭盒在图书馆丢了",
    "粉色羽毛球拍在体育馆丢失",
    "黑色滑板鞋在北门遗失",
    "绿色计算器在第二教学楼丢失",
]


def load_meta() -> dict:
    path = settings.DATA_DIR / "seed_meta.json"
    if not path.exists():
        raise SystemExit("未找到 seed_meta.json，请先在 backend 目录运行: python -m app.seed_data --reset")
    return json.loads(path.read_text(encoding="utf-8"))


def evaluate(meta: dict, weights: dict, top_k: int = 5) -> dict:
    old_weights = dict(settings.FUSION_WEIGHTS)
    settings.FUSION_WEIGHTS = weights
    db = SessionLocal()
    try:
        positive_ranks: list[int | None] = []
        positive_rows = []
        retrieved_positive = 0
        returned_total = 0

        for pair in meta["pairs"]:
            result = run_match(
                db,
                query_type="TEXT",
                query_text=pair["query"],
                filters=MatchFilters(item_type="FOUND"),
                page_size=top_k,
                write_log=False,
            )
            ids = [row["item"]["id"] for row in result.matches]
            returned_total += len(ids)
            rank = ids.index(pair["found_item_id"]) + 1 if pair["found_item_id"] in ids else None
            positive_ranks.append(rank)
            if rank:
                retrieved_positive += 1
            positive_rows.append(
                {
                    "pair": pair["pair_id"],
                    "target": pair["found_title"],
                    "rank": rank,
                    "top_score": result.matches[0]["scores"]["total"] if result.matches else 0.0,
                }
            )

        # P@5 的分母取正样本查询实际返回的候选数；负样本单独报告误报率
        precision = retrieved_positive / returned_total if returned_total else 0.0
        recall = retrieved_positive / len(positive_ranks) if positive_ranks else 0.0
        mrr = sum(1.0 / rank for rank in positive_ranks if rank) / len(positive_ranks) if positive_ranks else 0.0

        negative_alerted = 0
        for query in NEGATIVE_QUERIES:
            result = run_match(
                db,
                query_type="TEXT",
                query_text=query,
                filters=MatchFilters(item_type="FOUND"),
                page_size=top_k,
                write_log=False,
            )
            if result.matches:
                negative_alerted += 1

        return {
            "precision@5": precision,
            "recall@5": recall,
            "mrr": mrr,
            "hits": retrieved_positive,
            "queries": len(positive_ranks),
            "negative_fpr": negative_alerted / len(NEGATIVE_QUERIES),
            "rows": positive_rows,
        }
    finally:
        db.close()
        settings.FUSION_WEIGHTS = old_weights


def main() -> None:
    meta = load_meta()
    print("=" * 74)
    print("寻迹 CampusFind · 多模态匹配评测")
    print(f"正样本 {len(meta['pairs'])} 组 · 负样本 {len(NEGATIVE_QUERIES)} 组 · Top-5")
    print(f"最低候选分 {settings.MATCH_MIN_SCORE} · 融合权重可配置 · 结果可复现")
    print("=" * 74)

    summaries = []
    all_rows = {}
    for name, weights in WEIGHT_VARIANTS.items():
        result = evaluate(meta, weights)
        summaries.append((name, weights, result))
        all_rows[name] = result["rows"]

    print(f"{'方案':<12}{'P@5':>9}{'R@5':>9}{'MRR':>9}{'命中':>9}{'负样本告警率':>13}")
    print("-" * 74)
    for name, _weights, result in summaries:
        print(
            f"{name:<12}{result['precision@5']:>9.3f}{result['recall@5']:>9.3f}"
            f"{result['mrr']:>9.3f}{result['hits']:>7}/{result['queries']:<2}"
            f"{result['negative_fpr']:>12.1%}"
        )

    print("\n默认权重下的逐条排序：")
    print(f"{'配对':<16}{'目标拾物':<28}{'排名':>6}{'最高分':>9}")
    print("-" * 74)
    for row in all_rows["默认权重"]:
        rank = str(row["rank"]) if row["rank"] else "未命中"
        print(f"{row['pair']:<16}{row['target'][:24]:<28}{rank:>6}{row['top_score']:>9.3f}")

    print("\n说明：P@5 只统计 10 条正样本查询，分母为其实际返回的 Top-5 候选数；")
    print("      20 条负样本均为库中不存在的物品，单独统计“至少返回 1 条候选”的告警率。")
    print("      负样本告警不等同于语义错误，候选生成阶段偏召回，最终由用户人工判断。")


if __name__ == "__main__":
    main()
