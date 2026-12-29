from __future__ import annotations

import colorsys
import io
import math
import uuid
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont, ImageOps
from sqlalchemy.orm import Session

from app.config import settings
from app.utils.response import AppError

COLOR_HEX = {
    "黑色": "#1F2937",
    "白色": "#F8FAFC",
    "蓝色": "#2563EB",
    "粉色": "#F472B6",
    "灰色": "#94A3B8",
    "绿色": "#10B981",
    "红色": "#EF4444",
    "黄色": "#F59E0B",
    "紫色": "#8B5CF6",
    "银色": "#CBD5E1",
}

COLOR_NAMES_RGB = {
    "黑色": (31, 41, 55),
    "白色": (248, 250, 252),
    "蓝色": (37, 99, 235),
    "粉色": (244, 114, 182),
    "灰色": (148, 163, 184),
    "绿色": (16, 185, 129),
    "红色": (239, 68, 68),
    "黄色": (245, 158, 11),
    "紫色": (139, 92, 246),
    "银色": (203, 213, 225),
}

FONT_CANDIDATES = [
    "C:/Windows/Fonts/msyh.ttc",
    "C:/Windows/Fonts/msyhl.ttc",
    "C:/Windows/Fonts/simhei.ttf",
    "/System/Library/Fonts/PingFang.ttc",
    "/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc",
    "/usr/share/fonts/truetype/wqy/wqy-microhei.ttc",
]


def _font(size: int, bold: bool = False) -> ImageFont.FreeTypeFont:
    candidates = []
    if bold:
        candidates.extend(["C:/Windows/Fonts/msyhbd.ttc", "C:/Windows/Fonts/simhei.ttf"])
    candidates.extend(FONT_CANDIDATES)
    for path in candidates:
        if Path(path).exists():
            try:
                return ImageFont.truetype(path, size=size)
            except OSError:
                continue
    return ImageFont.load_default(size=size)


def _hex_to_rgb(value: str) -> tuple[int, int, int]:
    value = value.lstrip("#")
    if len(value) != 6:
        return (37, 99, 235)
    return tuple(int(value[i : i + 2], 16) for i in (0, 2, 4))  # type: ignore[return-value]


def _blend(a: tuple[int, int, int], b: tuple[int, int, int], ratio: float) -> tuple[int, int, int]:
    return tuple(int(a[i] * (1 - ratio) + b[i] * ratio) for i in range(3))  # type: ignore[return-value]


def _nearest_color_name(rgb: tuple[int, int, int]) -> str:
    best_name = "其他"
    best_distance = float("inf")
    for name, ref in COLOR_NAMES_RGB.items():
        distance = sum((rgb[i] - ref[i]) ** 2 for i in range(3))
        if distance < best_distance:
            best_distance = distance
            best_name = name
    return best_name


def extract_visual_features(image_path: Path) -> dict:
    """轻量视觉特征，模型不可用时作为图像通道的降级表示。"""
    with Image.open(image_path) as source:
        img = ImageOps.exif_transpose(source).convert("RGB")
        width, height = img.size
        sample = img.resize((72, 72))
        pixels = np.asarray(sample, dtype=np.float32) / 255.0

    try:
        import cv2  # 有 OpenCV 时用它做色彩空间转换，速度更快

        rgb = np.asarray(sample, dtype=np.uint8)
        hsv_cv = cv2.cvtColor(rgb, cv2.COLOR_RGB2HSV)
        hues = hsv_cv[:, :, 0].reshape(-1).astype(np.float32) / 180.0
        saturation = hsv_cv[:, :, 1].reshape(-1).astype(np.float32) / 255.0
        brightness = float(hsv_cv[:, :, 2].mean() / 255.0)
    except Exception:  # OpenCV 未安装时保持纯 Pillow 路径
        hsv = np.asarray(sample.convert("HSV"), dtype=np.float32)
        hues = hsv[:, :, 0].reshape(-1) / 255.0
        saturation = hsv[:, :, 1].reshape(-1) / 255.0
        brightness = float(hsv[:, :, 2].mean() / 255.0)

    # 低饱和度的白色背景不应淹没物品本身的颜色
    weights = np.where(saturation > 0.08, saturation ** 1.5, 0.0)
    if float(weights.sum()) <= 0:
        weights = 0.15 + saturation
    bins = np.zeros(12, dtype=np.float32)
    for hue, weight in zip(hues, weights):
        bin_index = min(11, int(hue * 12))
        bins[bin_index] += weight
    total = float(bins.sum()) or 1.0
    bins = (bins / total).tolist()

    # 量化颜色桶，按饱和度加权选出主色，避免纯白背景抢占主色
    quantized = (pixels.reshape(-1, 3) * 7).astype(np.int16)
    scores: dict[tuple[int, ...], float] = {}
    sums: dict[tuple[int, ...], list[float]] = {}
    flat = pixels.reshape(-1, 3)
    sat_flat = saturation.reshape(-1)
    for idx, key in enumerate(map(tuple, quantized)):
        weight = 0.03 + float(sat_flat[idx]) ** 2
        scores[key] = scores.get(key, 0.0) + weight
        sums.setdefault(key, [0.0, 0.0, 0.0])
        rgb = flat[idx]
        sums[key][0] += float(rgb[0]) * weight
        sums[key][1] += float(rgb[1]) * weight
        sums[key][2] += float(rgb[2]) * weight
    top_keys = sorted(scores, key=scores.get, reverse=True)[:3]
    dominant = []
    for key in top_keys:
        avg = sums[key]
        weight = scores[key] or 1.0
        rgb = (int(avg[0] / weight * 255), int(avg[1] / weight * 255), int(avg[2] / weight * 255))
        dominant.append(_nearest_color_name(rgb))

    return {
        "hist": [round(value, 5) for value in bins],
        "dominant_colors": list(dict.fromkeys(dominant)),
        "aspect": round(width / max(height, 1), 4),
        "brightness": round(brightness, 4),
        "size": [width, height],
    }


def histogram_similarity(a: dict | None, b: dict | None) -> float:
    if not a or not b:
        return 0.0
    hist_a = np.asarray(a.get("hist") or [], dtype=np.float32)
    hist_b = np.asarray(b.get("hist") or [], dtype=np.float32)
    if hist_a.size == 0 or hist_b.size == 0 or hist_a.size != hist_b.size:
        return 0.0
    hist_a = hist_a / (hist_a.sum() or 1.0)
    hist_b = hist_b / (hist_b.sum() or 1.0)
    color_score = float(np.sqrt(hist_a * hist_b).sum())
    aspect_score = math.exp(-abs(math.log((a.get("aspect") or 1) / (b.get("aspect") or 1))) * 1.2)
    brightness_score = math.exp(-abs((a.get("brightness") or 0) - (b.get("brightness") or 0)) * 2.5)
    return round(min(1.0, 0.72 * color_score + 0.18 * aspect_score + 0.10 * brightness_score), 4)


def validate_and_save_upload(upload, index: int = 0) -> dict:
    if upload.content_type not in {"image/jpeg", "image/png", "image/webp", "image/gif"}:
        raise AppError(1001, "仅支持 JPG / PNG / WebP / GIF 图片", 400)
    raw = upload.file.read()
    if len(raw) > settings.MAX_IMAGE_BYTES:
        raise AppError(1001, "单张图片不能超过 8MB", 400)
    if not raw:
        raise AppError(1001, "图片内容为空", 400)
    try:
        with Image.open(io.BytesIO(raw)) as probe:
            probe.verify()
        with Image.open(io.BytesIO(raw)) as source:
            img = ImageOps.exif_transpose(source).convert("RGB")
    except Exception:
        raise AppError(1001, "图片无法解析，请换一张重试", 400) from None

    img.thumbnail((1600, 1600), Image.Resampling.LANCZOS)
    name = uuid.uuid4().hex
    full_path = settings.UPLOAD_DIR / f"{name}.jpg"
    thumb_path = settings.THUMB_DIR / f"{name}.jpg"

    if img.mode in {"RGBA", "LA"}:
        background = Image.new("RGB", img.size, (255, 255, 255))
        background.paste(img, mask=img.getchannel("A"))
        img = background

    img.save(full_path, "JPEG", quality=88, optimize=True)
    thumb = img.copy()
    thumb.thumbnail((480, 480), Image.Resampling.LANCZOS)
    thumb.save(thumb_path, "JPEG", quality=82, optimize=True)

    features = extract_visual_features(full_path)
    return {
        "file_path": f"{name}.jpg",
        "thumb_path": f"thumbs/{name}.jpg",
        "width": img.width,
        "height": img.height,
        "order_index": index,
        "feature_json": features,
    }


def _draw_category_glyph(draw: ImageDraw.ImageDraw, category: str, center: tuple[int, int], color: str):
    cx, cy = center
    ink = (255, 255, 255, 235)
    accent = (255, 255, 255, 150)
    if category == "电子产品":
        draw.rounded_rectangle((cx - 85, cy - 120, cx + 85, cy + 120), radius=28, outline=ink, width=8)
        draw.rounded_rectangle((cx - 65, cy - 96, cx + 65, cy + 66), radius=10, fill=(255, 255, 255, 38), outline=accent, width=3)
        draw.ellipse((cx - 9, cy + 82, cx + 9, cy + 100), fill=ink)
    elif category == "水杯":
        draw.rounded_rectangle((cx - 62, cy - 115, cx + 62, cy + 105), radius=32, outline=ink, width=8)
        draw.rounded_rectangle((cx - 76, cy - 140, cx + 76, cy - 104), radius=18, fill=ink)
        draw.line((cx - 55, cy - 20, cx + 55, cy - 20), fill=accent, width=5)
        draw.line((cx - 55, cy + 20, cx + 55, cy + 20), fill=accent, width=5)
    elif category == "书籍":
        draw.rounded_rectangle((cx - 105, cy - 115, cx + 105, cy + 110), radius=16, outline=ink, width=8)
        draw.line((cx, cy - 112, cx, cy + 107), fill=ink, width=6)
        for offset in (-70, -35, 0, 35):
            draw.line((cx - 82, cy + offset, cx - 22, cy + offset), fill=accent, width=4)
            draw.line((cx + 22, cy + offset, cx + 82, cy + offset), fill=accent, width=4)
    elif category == "证件":
        draw.rounded_rectangle((cx - 125, cy - 80, cx + 125, cy + 80), radius=20, outline=ink, width=8)
        draw.ellipse((cx - 95, cy - 38, cx - 31, cy + 26), outline=ink, width=6)
        draw.ellipse((cx - 78, cy - 30, cx - 48, cy, ), outline=accent, width=4)
        draw.line((cx - 10, cy - 36, cx + 92, cy - 36), fill=ink, width=6)
        draw.line((cx - 10, cy, cx + 92, cy), fill=accent, width=5)
        draw.line((cx - 10, cy + 36, cx + 60, cy + 36), fill=accent, width=5)
    elif category == "钥匙":
        draw.ellipse((cx - 120, cy - 70, cx + 10, cy + 60), outline=ink, width=10)
        draw.ellipse((cx - 100, cy - 50, cx - 10, cy + 40), outline=accent, width=4)
        draw.line((cx + 5, cy - 5, cx + 135, cy - 5), fill=ink, width=12)
        draw.line((cx + 95, cy - 5, cx + 95, cy + 42), fill=ink, width=12)
        draw.line((cx + 125, cy - 5, cx + 125, cy + 28), fill=ink, width=12)
    elif category == "衣物":
        points = [
            (cx - 45, cy - 120), (cx + 45, cy - 120), (cx + 135, cy - 55),
            (cx + 95, cy + 10), (cx + 75, cy - 5), (cx + 85, cy + 125),
            (cx - 85, cy + 125), (cx - 75, cy - 5), (cx - 95, cy + 10),
            (cx - 135, cy - 55),
        ]
        draw.polygon(points, fill=(255, 255, 255, 32), outline=ink)
        draw.arc((cx - 45, cy - 145, cx + 45, cy - 85), 20, 160, fill=ink, width=8)
    else:
        draw.arc((cx - 130, cy - 125, cx + 130, cy + 125), 180, 360, fill=ink, width=12)
        draw.line((cx, cy - 125, cx, cy + 115), fill=ink, width=10)
        draw.line((cx, cy + 115, cx - 35, cy + 135), fill=ink, width=10)
        draw.arc((cx - 130, cy - 125, cx + 130, cy + 125), 200, 340, fill=accent, width=4)


def generate_placeholder_image(
    title: str,
    category: str,
    colors: list[str],
    item_type: str,
    label: str,
    output_path: Path,
) -> dict:
    width, height = 960, 680
    base_hex = COLOR_HEX.get((colors or ["蓝色"])[0], "#2563EB")
    base = _hex_to_rgb(base_hex)
    light = _blend(base, (255, 255, 255), 0.78)
    deep = _blend(base, (17, 24, 39), 0.35)

    top = np.asarray(light, dtype=np.float32)
    bottom = np.asarray(deep, dtype=np.float32)
    gradient = np.zeros((height, width, 3), dtype=np.float32)
    for y in range(height):
        ratio = y / max(height - 1, 1)
        gradient[y, :, :] = top * (1 - ratio) + bottom * ratio
    img = Image.fromarray(gradient.astype(np.uint8), "RGB")

    decoration = Image.new("RGBA", (width, height), (0, 0, 0, 0))
    draw = ImageDraw.Draw(decoration)
    draw.ellipse((-160, -220, 420, 360), fill=(255, 255, 255, 34))
    draw.ellipse((690, 390, 1130, 850), fill=(255, 255, 255, 26))
    draw.ellipse((640, -160, 1030, 220), fill=(255, 255, 255, 18))
    draw.rounded_rectangle((75, 65, width - 75, height - 65), radius=38, fill=(255, 255, 255, 20), outline=(255, 255, 255, 54), width=2)
    img = Image.alpha_composite(img.convert("RGBA"), decoration).convert("RGB")

    art = Image.new("RGBA", (width, height), (0, 0, 0, 0))
    art_draw = ImageDraw.Draw(art)
    _draw_category_glyph(art_draw, category, (width // 2, 280), base_hex)
    art = art.filter(ImageFilter.GaussianBlur(0.2))
    img = Image.alpha_composite(img.convert("RGBA"), art).convert("RGB")

    draw = ImageDraw.Draw(img)
    font_big = _font(58, bold=True)
    font_mid = _font(30)
    font_small = _font(22)
    font_tag = _font(20, bold=True)

    display_title = title if len(title) <= 15 else title[:14] + "…"
    text_color = (255, 255, 255)
    try:
        draw.text((width // 2, 492), display_title, font=font_big, fill=text_color, anchor="mm")
    except Exception:
        draw.text((width // 2, 492), label, font=font_big, fill=text_color, anchor="mm")

    tag_text = f"{category} · {'失物' if item_type == 'LOST' else '拾物'}"
    tag_bbox = draw.textbbox((0, 0), tag_text, font=font_tag)
    tag_w = tag_bbox[2] - tag_bbox[0] + 42
    draw.rounded_rectangle((width // 2 - tag_w // 2, 545, width // 2 + tag_w // 2, 589), radius=22, fill=(25, 33, 50))
    draw.text((width // 2, 567), tag_text, font=font_tag, fill=(255, 255, 255), anchor="mm")

    try:
        draw.text((width - 105, height - 100), "寻迹 CampusFind", font=font_small, fill=(255, 255, 255), anchor="rm")
        draw.text((105, height - 100), label, font=font_mid, fill=(255, 255, 255), anchor="lm")
    except Exception:
        draw.text((105, height - 100), label, font=font_mid, fill=(255, 255, 255), anchor="lm")

    output_path.parent.mkdir(parents=True, exist_ok=True)
    img.save(output_path, "JPEG", quality=90, optimize=True)

    thumb_path = settings.THUMB_DIR / output_path.name
    thumb = img.copy()
    thumb.thumbnail((480, 480), Image.Resampling.LANCZOS)
    thumb.save(thumb_path, "JPEG", quality=82, optimize=True)
    return {
        "file_path": output_path.name,
        "thumb_path": f"thumbs/{thumb_path.name}",
        "width": width,
        "height": height,
        "feature_json": extract_visual_features(output_path),
    }


def attach_image(db: Session, item, image_data: dict):  # local import avoids a model/schema cycle
    from app.models import ItemImage

    image = ItemImage(
        item_id=item.id,
        file_path=image_data["file_path"],
        thumb_path=image_data["thumb_path"],
        width=image_data["width"],
        height=image_data["height"],
        order_index=image_data["order_index"],
        feature_json=image_data.get("feature_json"),
    )
    db.add(image)
    return image
