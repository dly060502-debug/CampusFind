"""Generate a deterministic, demo-friendly campus dataset.

Run from the backend directory:
    python -m app.seed_data --reset

All images are generated locally with Pillow; no external assets or personal
information are used.
"""
from __future__ import annotations

import argparse
import json
import random
import sys
import uuid
from datetime import datetime, timedelta
from pathlib import Path

from sqlalchemy.orm import Session

from app.config import settings
from app.database import Base, SessionLocal, engine, init_db
from app.models import (
    ClaimAttempt,
    ClaimCode,
    ClaimRequest,
    Item,
    ItemImage,
    ItemReport,
    ItemStatus,
    ClaimStatus,
    Message,
    MessageType,
    SecretQuestion,
    User,
)
from app.utils.hashing import sha256_answer
from app.utils.image_utils import generate_placeholder_image
from app.utils.security import generate_claim_code, hash_password
from app.utils.serializers import iso

random.seed(20261109)

STUDENTS = [
    ("2024001", "林小满", "#2563EB"),
    ("2024002", "周予安", "#06B6D4"),
    ("2024003", "陈叙", "#8B5CF6"),
    ("2024004", "唐可乐", "#F59E0B"),
    ("2024005", "苏沐", "#10B981"),
    ("2024006", "何一川", "#EC4899"),
    ("2024007", "黎明宇", "#F97316"),
    ("2024008", "许知夏", "#14B8A6"),
]

POI_BY_NAME = {poi["name"]: poi for poi in settings.CAMPUS_POIS}


PAIR_SPECS = [
    {
        "key": "headphone",
        "category": "电子产品",
        "colors": ["黑色"],
        "poi": "图书馆",
        "lost": (
            "黑色降噪耳机不见了",
            "昨天下午在图书馆三楼自习时，把一副黑色无线降噪耳机放在靠窗桌上，离开时忘记拿走。耳机盒是磨砂黑色，右耳耳机有一道很细的划痕，盒盖内侧有划痕。",
            30,
        ),
        "found": (
            "图书馆捡到黑色降噪耳机",
            "在图书馆三楼靠窗自习区捡到一副黑色无线降噪耳机，磨砂黑色充电盒，右耳外观有细划痕，已交到本平台寻找失主。",
            27,
        ),
        "questions": [
            ("耳机盒是什么颜色？", "黑色"),
            ("哪一侧耳机有划痕？", "右耳"),
            ("你在哪里捡到的？", "图书馆"),
        ],
    },
    {
        "key": "thermos",
        "category": "水杯",
        "colors": ["蓝色"],
        "poi": "第一教学楼",
        "lost": (
            "蓝色保温杯落在教学楼",
            "一只蓝色 500ml 保温杯，杯身贴了卡通贴纸，杯盖内侧刻有英文字母。昨天下午在第一教学楼 A203 上完课后遗落在课桌抽屉里。",
            26,
        ),
        "found": (
            "蓝色保温杯，杯身有小猫贴纸",
            "第一教学楼 A203 清理课桌时发现一只蓝色保温杯，杯身贴着小猫贴纸，杯盖内侧有字母标记，已妥善保管。",
            22,
        ),
        "questions": [
            ("杯身主色是什么？", "蓝色"),
            ("杯身上的贴纸是什么图案？", "小猫"),
            ("杯盖内侧刻了什么字母？", "LX"),
        ],
    },
    {
        "key": "campus_card",
        "category": "证件",
        "colors": ["蓝色"],
        "poi": "中心食堂",
        "lost": (
            "校园卡丢了，姓林",
            "蓝色卡套的校园卡，姓名林小满，学号尾号 001。中午在中心食堂二楼窗口附近丢失，卡套背面贴了一张蓝白贴纸。",
            9,
        ),
        "found": (
            "食堂捡到一张蓝色卡套校园卡",
            "中心食堂二楼餐盘回收处捡到一张校园卡，蓝色卡套，卡面姓林，学号尾号 001，背面有蓝白贴纸。",
            5,
        ),
        "questions": [
            ("卡套是什么颜色？", "蓝色"),
            ("校园卡上的姓名是什么？", "林小满"),
            ("卡套背面贴纸的颜色组合？", "蓝白"),
        ],
    },
    {
        "key": "math_book",
        "category": "书籍",
        "colors": ["绿色"],
        "poi": "第二教学楼",
        "lost": (
            "《高等数学》上册教材",
            "绿色封面的高数上册教材，扉页写着班级和姓名，里面夹着一张橙色便利贴。前天在第二教学楼 305 自习后忘在桌上了。",
            52,
        ),
        "found": (
            "捡到一本绿色高数教材",
            "第二教学楼 305 捡到一本绿色封面的《高等数学》上册，扉页有姓名，书里夹着橙色便签，请失主描述姓名认领。",
            48,
        ),
        "questions": [
            ("教材封面是什么颜色？", "绿色"),
            ("扉页上写的姓名是什么？", "林小满"),
            ("书里夹着什么颜色的便签？", "橙色"),
        ],
    },
    {
        "key": "keys",
        "category": "钥匙",
        "colors": ["银色", "黄色"],
        "poi": "风雨操场",
        "lost": (
            "一串宿舍钥匙",
            "银色钥匙串，挂着黄色小鸭子钥匙扣，有三把钥匙和一张门禁卡。三天前在风雨操场跑道边丢失，宿舍在西区。",
            78,
        ),
        "found": (
            "操场捡到带小鸭子挂件的钥匙",
            "风雨操场跑道边捡到一串银色钥匙，上面有黄色小鸭子挂件和三把钥匙，还有门禁卡，已带走保管。",
            73,
        ),
        "questions": [
            ("钥匙串上挂件是什么动物？", "鸭子"),
            ("挂件是什么颜色？", "黄色"),
            ("钥匙串上一共有几把钥匙？", "三把"),
        ],
    },
    {
        "key": "hoodie",
        "category": "衣物",
        "colors": ["灰色"],
        "poi": "体育馆",
        "lost": (
            "灰色连帽卫衣",
            "灰色长袖连帽卫衣，左袖有白色英文图案，胸口有一个小口袋。昨天傍晚在体育馆看台看球时落下，帽绳是黑色。",
            23,
        ),
        "found": (
            "体育馆看台捡到灰色卫衣",
            "体育馆东侧看台捡到一件灰色连帽卫衣，左袖印着白色字母，帽绳是黑色，已叠好保管。",
            19,
        ),
        "questions": [
            ("卫衣是什么颜色？", "灰色"),
            ("左袖上的图案颜色？", "白色"),
            ("帽绳是什么颜色？", "黑色"),
        ],
    },
    {
        "key": "umbrella",
        "category": "其他",
        "colors": ["紫色"],
        "poi": "咖啡书屋",
        "lost": (
            "深紫色折叠雨伞",
            "深紫色八骨折叠伞，伞柄是木纹，伞套上写了一个“苏”字。四天前在咖啡书屋门口遗失。",
            102,
        ),
        "found": (
            "咖啡书屋门口捡到紫色雨伞",
            "咖啡书屋门口捡到一把深紫色折叠伞，八骨，木纹伞柄，伞套上有个手写的姓氏，请失主认领。",
            96,
        ),
        "questions": [
            ("雨伞是什么颜色？", "紫色"),
            ("伞柄是什么材质？", "木纹"),
            ("伞套上写了什么字？", "苏"),
        ],
    },
    {
        "key": "powerbank",
        "category": "电子产品",
        "colors": ["粉色"],
        "poi": "图书馆",
        "lost": (
            "粉色迷你充电宝",
            "粉色 10000mAh 充电宝，背面贴了白色小熊贴纸，自带一根短线。昨天中午在图书馆一楼咖啡区忘记拿，充电口旁有一道划痕。",
            29,
        ),
        "found": (
            "图书馆捡到粉色充电宝",
            "图书馆一楼咖啡区捡到一只粉色迷你充电宝，背面有白色小熊贴纸，带一根短线，已存放。",
            24,
        ),
        "questions": [
            ("充电宝是什么颜色？", "粉色"),
            ("背面贴纸是什么动物？", "小熊"),
            ("充电宝容量是多少？", "10000"),
        ],
    },
    {
        "key": "scarf",
        "category": "衣物",
        "colors": ["红色"],
        "poi": "南门",
        "lost": (
            "酒红色针织围巾",
            "酒红色粗针织围巾，边缘有流苏，上周五在南门公交站附近丢失。围巾内侧有一枚白色手缝标签。",
            122,
        ),
        "found": (
            "南门捡到红色针织围巾",
            "南门公交站附近的共享单车车筐里捡到一条酒红色粗针织围巾，有流苏，内侧有白色手缝标签。",
            116,
        ),
        "questions": [
            ("围巾是什么颜色？", "酒红色"),
            ("围巾边缘有什么装饰？", "流苏"),
            ("围巾内侧有什么标签？", "白色标签"),
        ],
    },
    {
        "key": "student_id",
        "category": "证件",
        "colors": ["黄色"],
        "poi": "实验楼",
        "lost": (
            "黄色卡套学生证",
            "黄色硅胶卡套，里面是学生证，背面夹着一张地铁票。三小时前在实验楼 201 门口掉的，卡套右下角有一块磨损。",
            4,
        ),
        "found": (
            "实验楼捡到黄色学生证",
            "实验楼 201 门口捡到一个黄色硅胶卡套，里面是学生证，背面还夹着一张地铁票，卡套右下角有磨损，已交还平台。",
            2,
        ),
        "questions": [
            ("卡套是什么颜色？", "黄色"),
            ("卡套里除了学生证还有什么？", "地铁票"),
            ("卡套哪里有明显磨损？", "右下角"),
        ],
    },
]


FILLER_LOST = [
    ("丢失白色无线耳机", "学生活动中心", "白色", "电子产品", 40, "白色无线耳机，充电盒右下角有一个小缺口，昨天在学生活动中心排练厅附近丢失。"),
    ("黑色长款钱包", "南门", "黑色", "其他", 60, "黑色长款钱包，内有少量现金和一张公交卡，在南门取快递时可能掉在路边。"),
    ("蓝色封面专业书", "学生活动中心", "蓝色", "书籍", 30, "《软件工程导论》蓝色封面，书里写满笔记，在活动中心社团办公室忘记拿走。"),
    ("银色车钥匙", "西区宿舍", "银色", "钥匙", 50, "一把银色自行车钥匙，钥匙圈是黑色皮质的，在西区宿舍楼下停车棚丢失。"),
    ("红色棒球帽", "风雨操场", "红色", "衣物", 8, "红色棒球帽，帽檐上有一个白色小标志，傍晚在风雨操场跑步时摘下后忘记拿。"),
    ("粉色运动水杯", "第二教学楼", "粉色", "水杯", 14, "粉色运动水杯，杯身上有一条白色弹力带，上午在第二教学楼 201 上课时丢失。"),
    ("白色卡套身份证", "行政楼", "白色", "证件", 40, "透明白色卡套里装着身份证，在行政楼一楼办事窗口附近遗失，卡套带挂绳。"),
    ("白色有线耳机", "第一教学楼", "白色", "电子产品", 10, "白色有线耳机，线材有点发黄，在第一教学楼 105 自习后落在课桌上。"),
    ("灰色双肩包", "咖啡书屋", "灰色", "其他", 70, "灰色双肩包，侧兜有一瓶水和一把蓝色折叠伞，在咖啡书屋靠窗座位遗忘。"),
    ("绿色长柄雨伞", "北门", "绿色", "其他", 26, "绿色长柄雨伞，伞面印着白色叶子图案，在北门校车停靠点丢失。"),
    ("黑色电子阅读器", "图书馆", "黑色", "电子产品", 150, "黑色墨水屏电子阅读器，带棕色皮套，上周在图书馆四楼阅览室遗失。"),
    ("紫色毛线围巾", "中心食堂", "紫色", "衣物", 65, "紫色毛线围巾，边缘有一个小毛球，在中心食堂一楼靠门的位置落下。"),
    ("蓝色硬壳笔记本", "第二教学楼", "蓝色", "书籍", 120, "A5 蓝色硬壳笔记本，里面是课程笔记，在第二教学楼 402 忘了带走。"),
    ("黄色 U 盘挂件", "实验楼", "黄色", "其他", 45, "黄色外壳 U 盘，挂在一条灰色挂绳上，在实验楼机房丢失。"),
    ("白色保温杯", "体育馆", "白色", "水杯", 6, "白色保温杯，杯身有几道浅灰色条纹，在体育馆羽毛球场边遗失。"),
    ("黑色耳机充电盒", "东区宿舍", "黑色", "电子产品", 200, "单独一个黑色无线耳机充电盒，盒盖内侧有编号，在东区宿舍三楼洗衣房丢失。"),
    ("绿色校园卡", "中心食堂", "绿色", "证件", 12, "绿色校园卡套，里面是校园卡，姓名许知夏，在中心食堂一楼收银台附近丢失。"),
    ("灰色运动外套", "风雨操场", "灰色", "衣物", 55, "灰色薄款运动外套，拉链头是橙色的，在风雨操场篮球架旁落下。"),
    ("银色车钥匙", "北门", "银色", "钥匙", 130, "银色车钥匙，挂着一个蓝色号码牌，上周在北门停车场附近丢失。"),
    ("粉色手机壳", "图书馆", "粉色", "其他", 5, "粉色手机壳，背面有透明气囊支架，在图书馆二楼自习区丢失。"),
]

FILLER_FOUND = [
    ("捡到白色无线耳机", "图书馆", "白色", "电子产品", 58, "图书馆二楼还书处捡到一副白色无线耳机，充电盒右下角有一个小缺口，已保管。"),
    ("南门捡到黑色钱包", "南门", "黑色", "其他", 70, "南门快递柜旁捡到一只黑色长款钱包，里面有公交卡，请失主描述现金金额后认领。"),
    ("活动中心捡到蓝色专业书", "学生活动中心", "蓝色", "书籍", 40, "学生活动中心社团办公室捡到一本蓝色封面的专业书，书里有大量笔记，扉页有名字。"),
    ("西区宿舍捡到自行车钥匙", "西区宿舍", "银色", "钥匙", 60, "西区宿舍停车棚捡到一把银色自行车钥匙，钥匙圈是黑色皮质，请失主描述钥匙数量。"),
    ("体育馆捡到红色棒球帽", "体育馆", "红色", "衣物", 20, "体育馆器材室门口捡到一顶红色棒球帽，帽檐有一个白色小标志，已交到前台。"),
    ("第二教学楼捡到粉色水杯", "第二教学楼", "粉色", "水杯", 22, "第二教学楼 201 讲台旁捡到一只粉色运动水杯，杯身有白色弹力带，已保管。"),
    ("行政楼捡到白色卡套身份证", "行政楼", "白色", "证件", 50, "行政楼一楼咨询台捡到透明白色卡套里的身份证，卡套带挂绳，请失主核对姓名。"),
    ("第一教学楼捡到白色耳机", "第一教学楼", "白色", "电子产品", 14, "第一教学楼 105 课桌上捡到一副白色有线耳机，线材有些发黄，已交到值班室。"),
    ("咖啡书屋捡到灰色双肩包", "咖啡书屋", "灰色", "其他", 90, "咖啡书屋靠窗座位捡到灰色双肩包，侧兜有一瓶水和一把蓝色折伞，请失主认领。"),
    ("北门捡到绿色雨伞", "北门", "绿色", "其他", 30, "北门校车停靠点捡到一把绿色长柄雨伞，伞面有白色叶子图案，放在门卫处。"),
    ("图书馆捡到黑色阅读器", "图书馆", "黑色", "电子产品", 170, "图书馆四楼阅览室捡到一台黑色电子阅读器，带棕色皮套，请失主描述屏幕内容。"),
    ("食堂捡到紫色围巾", "中心食堂", "紫色", "衣物", 75, "中心食堂一楼靠门位置捡到一条紫色毛线围巾，边缘有小毛球，已保管。"),
    ("第二教学楼捡到蓝色笔记本", "第二教学楼", "蓝色", "书籍", 130, "第二教学楼 402 捡到一本 A5 蓝色硬壳笔记本，内容为课程笔记，请失主认领。"),
    ("实验楼捡到黄色 U 盘", "实验楼", "黄色", "其他", 55, "实验楼机房捡到黄色外壳 U 盘，带灰色挂绳，已交给机房管理员。"),
    ("体育馆捡到白色保温杯", "体育馆", "白色", "水杯", 9, "体育馆羽毛球场边捡到一只白色保温杯，杯身有浅灰条纹，杯盖有轻微磕碰。"),
    ("东区宿舍捡到耳机盒", "东区宿舍", "黑色", "电子产品", 210, "东区宿舍三楼洗衣房捡到黑色无线耳机充电盒，盒盖内侧有编号，请失主核对。"),
    ("食堂捡到绿色校园卡", "中心食堂", "绿色", "证件", 18, "中心食堂一楼收银台捡到一张绿色卡套校园卡，卡面姓许，放在服务台。"),
    ("操场捡到灰色运动外套", "风雨操场", "灰色", "衣物", 65, "风雨操场篮球架旁捡到灰色薄款运动外套，橙色拉链头，已带至值班室。"),
    ("北门捡到银色车钥匙", "北门", "银色", "钥匙", 140, "北门停车场捡到一把银色车钥匙，挂着蓝色号码牌，请失主核对号码后领取。"),
    ("图书馆捡到粉色手机", "图书馆", "粉色", "电子产品", 7, "图书馆二楼自习区捡到一部带粉色保护壳的手机，壳后有透明气囊支架，已交给管理员。"),
]

FILLER_QUESTIONS = {
    "电子产品": [("设备背面或保护壳上有什么辨识标记？", "卡通贴纸"), ("设备主色是什么？", "白色")],
    "其他": [("物品上有什么特殊挂件或标记？", "蓝色挂件"), ("物品是什么颜色？", "蓝色")],
    "书籍": [("书的封面是什么颜色？", "蓝色"), ("书里夹着什么？", "便签")],
    "钥匙": [("钥匙圈上有什么装饰？", "黑色皮圈"), ("一共有几把钥匙？", "两把")],
    "衣物": [("衣物内侧有什么标记？", "手写名字"), ("衣物主色是什么？", "灰色")],
    "水杯": [("杯底有什么标记？", "防滑圈"), ("杯盖是什么颜色？", "白色")],
    "证件": [("卡套背面有什么特征？", "划痕"), ("证件上的姓名是什么？", "许知夏")],
}


def _create_placeholder_item(
    db: Session,
    *,
    seq: int,
    user: User,
    item_type: str,
    title: str,
    description: str,
    category: str,
    colors: list[str],
    poi_name: str,
    hours_ago: float,
    status: str,
    questions: list[tuple[str, str]] | None,
    extra_image: bool = False,
) -> Item:
    poi = POI_BY_NAME[poi_name]
    occurred = datetime.now() - timedelta(hours=hours_ago)
    item = Item(
        user_id=user.id,
        type=item_type,
        title=title,
        description=description,
        category=category,
        colors=colors,
        location_name=f"{poi_name}",
        location_lat=poi["lat"],
        location_lng=poi["lng"],
        occurred_at=occurred,
        status=status,
        embedding_status="ready",
        created_at=min(datetime.now(), occurred + timedelta(hours=1)),
        updated_at=datetime.now(),
    )
    db.add(item)
    db.flush()

    label = f"CF{seq:03d}"
    output = settings.UPLOAD_DIR / f"{uuid.uuid4().hex}.jpg"
    image_data = generate_placeholder_image(title, category, colors, item_type, label, output)
    db.add(
        ItemImage(
            item_id=item.id,
            file_path=image_data["file_path"],
            thumb_path=image_data["thumb_path"],
            width=image_data["width"],
            height=image_data["height"],
            order_index=0,
            feature_json=image_data["feature_json"],
        )
    )
    if extra_image:
        output2 = settings.UPLOAD_DIR / f"{uuid.uuid4().hex}.jpg"
        image_data2 = generate_placeholder_image(
            f"{category}细节", category, colors, item_type, f"{label}-B", output2
        )
        db.add(
            ItemImage(
                item_id=item.id,
                file_path=image_data2["file_path"],
                thumb_path=image_data2["thumb_path"],
                width=image_data2["width"],
                height=image_data2["height"],
                order_index=1,
                feature_json=image_data2["feature_json"],
            )
        )
    for index, (question_text, answer) in enumerate(questions or []):
        db.add(
            SecretQuestion(
                item_id=item.id,
                question_text=question_text,
                answer_hash=sha256_answer(answer),
                order_index=index,
            )
        )
    return item


def seed(reset: bool = False) -> None:
    settings.UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
    settings.THUMB_DIR.mkdir(parents=True, exist_ok=True)
    if reset:
        Base.metadata.drop_all(bind=engine)
        for path in list(settings.UPLOAD_DIR.glob("*.jpg")):
            path.unlink(missing_ok=True)
        for path in list(settings.THUMB_DIR.glob("*.jpg")):
            path.unlink(missing_ok=True)
        meta_path = settings.DATA_DIR / "seed_meta.json"
        meta_path.unlink(missing_ok=True)
    init_db()

    db = SessionLocal()
    try:
        if db.query(User).count() > 0:
            print("数据库已有数据。如需重建请运行: python -m app.seed_data --reset")
            return

        admin = User(
            student_no="admin",
            nickname="寻迹管理员",
            password_hash=hash_password("Admin@123"),
            role="admin",
            avatar_color="#0F172A",
        )
        db.add(admin)
        students = []
        for student_no, nickname, color in STUDENTS:
            user = User(
                student_no=student_no,
                nickname=nickname,
                password_hash=hash_password("Test@1234"),
                role="student",
                avatar_color=color,
            )
            db.add(user)
            students.append(user)
        db.flush()

        pair_items: list[dict] = []
        seq = 1
        now = datetime.now()
        for pair_index, spec in enumerate(PAIR_SPECS):
            lost_user = students[(pair_index * 2) % len(students)]
            found_user = students[(pair_index * 2 + 1) % len(students)]
            lost_title, lost_desc, lost_hours = spec["lost"]
            found_title, found_desc, found_hours = spec["found"]
            lost_item = _create_placeholder_item(
                db,
                seq=seq,
                user=lost_user,
                item_type="LOST",
                title=lost_title,
                description=lost_desc,
                category=spec["category"],
                colors=spec["colors"],
                poi_name=spec["poi"],
                hours_ago=lost_hours,
                status=ItemStatus.ACTIVE.value,
                questions=None,
                extra_image=pair_index < 4,
            )
            seq += 1
            found_item = _create_placeholder_item(
                db,
                seq=seq,
                user=found_user,
                item_type="FOUND",
                title=found_title,
                description=found_desc,
                category=spec["category"],
                colors=spec["colors"],
                poi_name=spec["poi"],
                hours_ago=found_hours,
                status=ItemStatus.ACTIVE.value,
                questions=spec["questions"],
                extra_image=pair_index < 4,
            )
            seq += 1
            pair_items.append(
                {
                    "key": spec["key"],
                    "lost": lost_item,
                    "found": found_item,
                    "lost_title": lost_title,
                    "lost_description": lost_desc,
                    "found_title": found_title,
                    "poi": spec["poi"],
                }
            )

        pending_found_titles = {"第二教学楼捡到蓝色笔记本", "东区宿舍捡到耳机盒"}
        pending_lost_titles = {"粉色手机壳"}
        filler_lost_items = []
        filler_found_items = []
        for index, (title, poi_name, color, category, hours, desc) in enumerate(FILLER_LOST):
            status = (
                ItemStatus.PENDING.value
                if title in pending_lost_titles
                else ItemStatus.ACTIVE.value
            )
            item = _create_placeholder_item(
                db,
                seq=seq,
                user=students[index % len(students)],
                item_type="LOST",
                title=title,
                description=desc,
                category=category,
                colors=[color],
                poi_name=poi_name,
                hours_ago=hours,
                status=status,
                questions=None,
            )
            seq += 1
            filler_lost_items.append(item)

        for index, (title, poi_name, color, category, hours, desc) in enumerate(FILLER_FOUND):
            status = (
                ItemStatus.PENDING.value
                if title in pending_found_titles
                else ItemStatus.ACTIVE.value
            )
            questions = FILLER_QUESTIONS.get(category, [("物品有什么特殊标记？", "蓝色"), ("物品主色是什么？", color)])
            item = _create_placeholder_item(
                db,
                seq=seq,
                user=students[(index + 2) % len(students)],
                item_type="FOUND",
                title=title,
                description=desc,
                category=category,
                colors=[color],
                poi_name=poi_name,
                hours_ago=hours,
                status=status,
                questions=questions,
            )
            seq += 1
            filler_found_items.append(item)

        db.flush()

        # 5 条已通过核验的认领记录（挂在补充拾物上，保证 10 组配对全部可检索）
        demo = students[0]
        seeded_found_indices = [0, 2, 4, 8, 10]
        claimed_claim_rows = []
        for order, found_index in enumerate(seeded_found_indices):
            found_item = filler_found_items[found_index]
            questions = sorted(found_item.secret_questions, key=lambda row: row.order_index)
            claim = ClaimRequest(
                item_id=found_item.id,
                claimant_id=demo.id,
                status=ClaimStatus.VERIFIED.value,
                attempt_count=1,
                verified_at=now - timedelta(days=1, hours=order),
                created_at=now - timedelta(days=1, hours=order, minutes=10),
            )
            db.add(claim)
            db.flush()
            for question in questions:
                db.add(
                    ClaimAttempt(
                        claim_request_id=claim.id,
                        question_id=question.id,
                        answer_hash=question.answer_hash,
                        is_correct=True,
                        ip_masked="30.27.*.*",
                        created_at=claim.created_at,
                    )
                )
            code = generate_claim_code()
            while db.query(ClaimCode).filter(ClaimCode.code == code).first():
                code = generate_claim_code()
            keep_valid = found_index in {2, 8}
            claim_code = ClaimCode(
                item_id=found_item.id,
                claim_request_id=claim.id,
                code=code,
                status="ISSUED" if keep_valid else "USED",
                issued_at=now - timedelta(hours=order + 2),
                used_at=None if keep_valid else now - timedelta(hours=order + 1),
            )
            db.add(claim_code)
            if not keep_valid:
                found_item.status = ItemStatus.RESOLVED.value
            claimed_claim_rows.append((claim, claim_code))

            db.add(
                Message(
                    user_id=demo.id,
                    type=MessageType.CLAIM_VERIFIED.value,
                    title="认领核验通过",
                    content=f"你已通过《{found_item.title}》的特征核验，认领码 {claim_code.code}。",
                    related_item_id=found_item.id,
                    is_read=False,
                    created_at=now - timedelta(hours=order + 5),
                )
            )
            db.add(
                Message(
                    user_id=found_item.user_id,
                    type=MessageType.CLAIM_CODE.value,
                    title="拾物产生认领申请",
                    content=f"你发布的《{found_item.title}》已有失主通过核验，认领码 {claim_code.code}。",
                    related_item_id=found_item.id,
                    is_read=False,
                    created_at=now - timedelta(hours=order + 5),
                )
            )
            if not keep_valid:
                db.add(
                    Message(
                        user_id=demo.id,
                        type=MessageType.ITEM_RESOLVED.value,
                        title="交接完成",
                        content=f"《{found_item.title}》已完成交接，感谢你使用寻迹。",
                        related_item_id=found_item.id,
                        is_read=True,
                        created_at=now - timedelta(hours=order + 3),
                    )
                )

        # 两条待处理举报，供管理员现场演示
        report_item = next(item for item in filler_found_items if item.status == ItemStatus.ACTIVE.value)
        db.add(
            ItemReport(
                item_id=report_item.id,
                reporter_id=students[4].id,
                reason="图片与描述可能不一致，请管理员核实",
                status="OPEN",
            )
        )
        other_active = next(
            item
            for item in filler_lost_items
            if item.status == ItemStatus.ACTIVE.value and item.id != report_item.id
        )
        db.add(
            ItemReport(
                item_id=other_active.id,
                reporter_id=students[5].id,
                reason="疑似包含联系方式，请检查是否违规",
                status="OPEN",
            )
        )

        db.commit()

        pair_ground_truth = [
            {
                "pair_id": pair["key"],
                "lost_item_id": pair["lost"].id,
                "found_item_id": pair["found"].id,
                "query": f"{pair['lost_title']}。{pair['lost_description']}",
                "found_title": pair["found_title"],
                "poi": pair["poi"],
            }
            for pair in pair_items
        ]
        meta = {
            "generated_at": iso(now),
            "pairs": pair_ground_truth,
            "negative_queries": [
                {
                    "lost_item_id": item.id,
                    "query": f"{item.title}。{item.description}",
                }
                for item in filler_lost_items
            ],
            "demo_claim": {
                "found_item_id": pair_items[1]["found"].id,
                "item_title": pair_items[1]["found_title"],
                "answers": [
                    {"question": spec[0], "answer": spec[1]}
                    for spec in PAIR_SPECS[1]["questions"]
                ],
            },
        }
        (settings.DATA_DIR / "seed_meta.json").write_text(
            json.dumps(meta, ensure_ascii=False, indent=2), encoding="utf-8"
        )

        total = db.query(Item).count()
        lost_count = db.query(Item).filter(Item.type == "LOST").count()
        found_count = db.query(Item).filter(Item.type == "FOUND").count()
        pending = db.query(Item).filter(Item.status == "PENDING").count()
        resolved = db.query(Item).filter(Item.status == "RESOLVED").count()
        print("种子数据生成完成")
        print(f"  用户: 1 管理员 + {len(students)} 学生")
        print(f"  物品: {total}（LOST {lost_count} / FOUND {found_count}，待审 {pending}，已解决 {resolved}）")
        print(f"  认领记录: {len(claimed_claim_rows)}，认领码有效: 2")
        print(f"  演示账号: 2024001 / Test@1234，管理员: admin / Admin@123")
        print(f"  演示物品《{pair_items[1]['found_title']}》ID={pair_items[1]['found'].id}")
        print(f"  元数据: {settings.DATA_DIR / 'seed_meta.json'}")
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()


def main() -> None:
    parser = argparse.ArgumentParser(description="生成寻迹演示数据")
    parser.add_argument("--reset", action="store_true", help="清空数据库和占位图后重建")
    args = parser.parse_args()
    seed(reset=args.reset)


if __name__ == "__main__":
    sys.exit(main())
