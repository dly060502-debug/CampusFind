"""TF-IDF fallback for Chinese text similarity.

The fallback is deliberately deterministic and dependency-light: jieba for
segmentation, character bigrams to survive unseen compounds, and a few campus
domain synonyms so "杯子" and "保温杯" remain close even without a dense model.
"""
from __future__ import annotations

import math
import re
from collections import Counter

import jieba

STOPWORDS = {
    "的", "了", "在", "是", "我", "有", "和", "就", "不", "人", "都", "一个",
    "上", "也", "很", "到", "说", "要", "去", "你", "会", "着", "没有", "看",
    "好", "自己", "这", "那", "它", "与", "及", "被", "把", "着", "吧", "呢",
    "啊", "呀", "的话", "一个", "一下", "可能", "应该", "大概", "今天", "昨天",
    "发现", "丢失", "捡到", "遗失", "拾到", "物品", "东西",
}

TOKEN_RE = re.compile(r"[a-zA-Z0-9一-鿿]+")

SYNONYMS = {
    "耳机": ["蓝牙耳机", "无线耳机"],
    "保温杯": ["水杯", "杯子"],
    "水杯": ["杯子", "水壶"],
    "杯子": ["水杯"],
    "校园卡": ["学生证", "证件", "一卡通"],
    "学生证": ["校园卡", "证件"],
    "身份证": ["证件"],
    "充电宝": ["移动电源"],
    "手机": ["智能手机"],
    "电脑": ["笔记本", "电脑"],
    "雨伞": ["伞"],
    "钥匙串": ["钥匙", "门钥"],
    "卫衣": ["外套", "衣服"],
    "外套": ["衣服"],
    "围巾": ["衣物"],
    "钱包": ["卡包", "钱夹"],
    "教材": ["课本", "书"],
    "课本": ["教材", "书"],
    "眼镜": ["镜框", "近视镜"],
    "数据线": ["充电线"],
    "笔记本": ["电脑", "本子"],
}

CATEGORY_HINTS = {
    "电子产品": ["电子", "无线", "蓝牙", "充电", "耳机", "手机", "电脑", "平板", "充电宝", "数据线"],
    "水杯": ["杯子", "保温杯", "水壶", "马克杯", "饮品"],
    "证件": ["卡", "校园卡", "学生证", "身份证", "卡套", "银行卡"],
    "书籍": ["书", "教材", "课本", "笔记", "小说", "本子"],
    "钥匙": ["钥匙", "门钥", "车钥", "钥匙扣"],
    "衣物": ["衣服", "外套", "卫衣", "围巾", "帽子", "裤子", "鞋"],
    "其他": ["雨伞", "眼镜", "手表", "钱包", "包", "饰品"],
}


def tokenize(text: str) -> list[str]:
    text = (text or "").lower()
    words: list[str] = []
    for raw in TOKEN_RE.findall(text):
        if raw.isascii():
            if len(raw) > 1:
                words.append(raw)
            continue
        for token in jieba.lcut(raw):
            token = token.strip()
            if token and token not in STOPWORDS and len(token) > 0:
                words.append(token)
        # 中文双字片段补足未登录词，例如“降噪”“保温”
        if len(raw) >= 2:
            for i in range(len(raw) - 1):
                pair = raw[i : i + 2]
                if pair not in STOPWORDS:
                    words.append(pair)
    return words


def expand_text(text: str) -> str:
    text = (text or "").lower()
    extras: list[str] = []
    for key, values in SYNONYMS.items():
        if key in text:
            extras.extend(values)
    for hints in CATEGORY_HINTS.values():
        for hint in hints:
            if hint in text and hint not in text.split():
                extras.append(hint)
    if extras:
        return text + " " + " ".join(dict.fromkeys(extras))
    return text


def build_item_text(
    title: str,
    description: str,
    category: str,
    colors: list[str] | None = None,
    location: str | None = None,
) -> str:
    parts = [title or "", description or "", category or ""]
    if colors:
        parts.append(" ".join(colors))
    if location:
        parts.append(location)
    return " ".join(part for part in parts if part).strip()


class TfidfScorer:
    def __init__(self, documents: list[str]):
        self.tk_docs = [tokenize(expand_text(doc)) for doc in documents]
        n_docs = len(self.tk_docs)
        df: Counter[str] = Counter()
        for tokens in self.tk_docs:
            df.update(set(tokens))
        self.idf = {
            term: math.log((1 + n_docs) / (1 + count)) + 1.0
            for term, count in df.items()
        }
        self.vectors = [self._vector(tokens) for tokens in self.tk_docs]

    def _vector(self, tokens: list[str]) -> dict[str, float]:
        if not tokens:
            return {}
        tf = Counter(tokens)
        vector = {
            term: (1 + math.log(count)) * self.idf.get(term, 0.0)
            for term, count in tf.items()
            if term in self.idf
        }
        norm = math.sqrt(sum(value * value for value in vector.values())) or 1.0
        return {term: value / norm for term, value in vector.items()}

    def scores(self, query: str) -> list[float]:
        tokens = tokenize(expand_text(query))
        query_vector = self._vector(tokens)
        if not query_vector:
            return [0.0] * len(self.vectors)
        results = []
        for vector in self.vectors:
            dot = sum(value * vector.get(term, 0.0) for term, value in query_vector.items())
            results.append(round(max(0.0, min(1.0, dot)), 4))
        return results


def tfidf_scores(query: str, documents: list[str]) -> list[float]:
    if not documents:
        return []
    return TfidfScorer(documents).scores(query)
