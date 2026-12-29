# 寻迹 · CampusFind

南京航空航天大学《软件工程原理与应用》课程设计。校园里的一条拾物信息可能只有图片，一条寻物信息可能只有文字。寻迹结合描述、图片特征、地点和时间寻找候选物品，再通过核验问题和认领码协助双方交接。

## 使用流程

1. 在登录页选用学生演示账号，或注册一个本地账号。可浏览物品、按条件筛选，用文字或图片搜索并查看匹配理由。
2. 发布寻物或拾物信息。管理员在后台审核待审内容、处理举报、查看统计与匹配日志。
3. 在拾物详情发起认领，回答核验问题。核验通过后按页面提示使用认领码交接。可在个人中心查看认领记录，在消息页查看通知。

## 目录和架构

| 位置 | 职责 |
| --- | --- |
| frontend/src | React、TypeScript、Tailwind CSS 页面和 Axios 客户端，组件测试位于 test |
| frontend/public | 本地 SVG 标志和校园示意图 |
| backend/app/api、schemas | FastAPI 路由、Pydantic 请求与响应模型 |
| backend/app/models、database.py | SQLAlchemy 表定义、SQLite 连接及建表 |
| backend/app/services | 检索、向量存储、核验、通知及过期维护 |
| backend/app/seed_data.py | 创建模拟账号、物品、核验数据及 Pillow 占位图 |
| backend/tests | pytest、隔离数据库和上传文件夹 |
| scripts | 匹配评测和可选模型下载工具 |
| start.sh、start.bat | macOS / Linux 和 Windows 本地启动辅助脚本 |

浏览器通过 Vite 请求同源 `/api/v1` 和 `/uploads`，由开发代理转发至本机 8000 端口。后端使用 bcrypt 和 JWT。轻量模式结合 jieba 分词、TF-IDF、颜色特征及结构化条件，向量以 JSON 保存。图片放在 backend/uploads，数据库和索引放在 backend/data。

## 本机复现

推荐 Python 3.12、Node.js 24、npm 和支持中文的系统字体。首次安装需要网络。两个终端分别从仓库根目录开始，以下使用 macOS / Linux shell。

### 终端一 · 后端

```sh
cd backend
python3.12 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements-dev.txt
export CAMPUSFIND_VECTOR_BACKEND=json
python -m app.seed_data
python -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

开发依赖包含 requirements-core.txt。首次运行自动创建 SQLite 文件 campusfind.db 和表，无需手工导入 SQL。已有用户时种子脚本跳过填充。请勿对保留数据使用重置参数。仅需空库时略过种子步骤，此时没有演示用户。检查 [健康接口](http://127.0.0.1:8000/api/v1/health) 和 [交互接口文档](http://127.0.0.1:8000/docs)。

### 终端二 · 前端

```sh
cd frontend
npm ci
npm run dev -- --host 127.0.0.1 --port 5173 --strictPort
```

打开 [本地首页](http://127.0.0.1:5173)。种子学生为 2024001，管理员为 admin，登录页提供演示密码。仅限本机模拟数据，切勿暴露端口或使用真实个人信息。结束时在两个终端按 Ctrl+C。

Windows PowerShell 可用 `py -3.12 -m venv .venv`、`.\.venv\Scripts\Activate.ps1` 和 `$env:CAMPUSFIND_VECTOR_BACKEND="json"` 替换对应命令。根目录辅助脚本会尝试安装额外依赖，并可能重建不可用的 backend/.venv，请在独立副本使用。

## 配置与限制

- backend/.env.example 列出常用环境变量，后端仅读取进程环境。未设 CAMPUSFIND_SECRET_KEY 时每次进程启动生成随机密钥，重启后需要重新登录。需要固定密钥时在本机生成并通过环境注入，勿提交。可用 CAMPUSFIND_DATABASE_URL、CAMPUSFIND_DATA_DIR、CAMPUSFIND_UPLOAD_DIR 指定独立存储。
- 前端默认无需配置。需要更换 API 地址时按 frontend/.env.example 设置 VITE_API_BASE。前端变量对浏览器可见。
- requirements.txt 提供 Chroma 和 OpenCV，requirements-models.txt 及 scripts/download_models.py 用于可选语义模型。默认关闭重模型。仓库不含权重，使用前需自行核对模型授权。轻量模式对相似颜色或占位图的区分有限，搜索结果需要人工判断。
- 本仓库用于课程检查，未附开源许可证。

## 测试与构建

后端在已激活上述环境的 backend 目录执行，评测需要先生成演示数据并保持相同的向量配置。

```sh
python -m pytest
python ../scripts/eval_match.py
```

前端在已安装依赖的 frontend 目录执行。构建先检查 TypeScript，再输出至 dist。

```sh
npm test
npm run build
```
