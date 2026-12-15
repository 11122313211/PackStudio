<div align="center">

# PackStudio

**轻量级本地包装结构与拼版装配台 · 18 类参数化刀版 × 图稿审计与轻量色彩预检**

[![CI](https://github.com/11122313211/PackStudio/actions/workflows/ci.yml/badge.svg)](https://github.com/11122313211/PackStudio/actions/workflows/ci.yml)
[![Python](https://img.shields.io/badge/Python-3.12%2B-3776AB?logo=python&logoColor=white)](pyproject.toml)
[![React](https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=black)](frontend/package.json)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.6-3178C6?logo=typescript&logoColor=white)](frontend/package.json)
[![Vite](https://img.shields.io/badge/Vite-6-646CFF?logo=vite&logoColor=white)](frontend/vite.config.ts)
[![Tests](https://img.shields.io/badge/Tests-510%2B%20Passed-22c55e)](#测试与质量保障)
[![License: AGPL-3.0](https://img.shields.io/badge/License-AGPL--3.0-blue.svg)](LICENSE)

</div>

---

**PackStudio** 定位为**轻量级本地包装结构与拼版装配台**（无状态、按单出片），将 **参数化刀版引擎（`packaging_engine`）** 与 **轻量化 ICC 预检引擎（`color_engine`）** 融为统一的 Photoshop 式三区桌面工作台：提供 **四阶段印前工作流**（渐进式披露 + 过期自动联动）与 **iOS 扁平磨砂玻璃深浅双主题**，仅依赖 4 个核心 Python 库（`Flask / Pillow / numpy / pikepdf`），全部在本地 `127.0.0.1` 离线安全运行。

<p align="center">
  <img src="docs/assets/preview-workbench.png" alt="PackStudio 包装印前工作台实景预览" width="920" />
</p>

## 四阶段印前工作流

```mermaid
flowchart LR
    S1["① 刀版结构\n18类盒型 · 工艺参数\n14项机械校验 · 3D折叠"]
    S2["② 图稿与图层\nPDF/图片拖放导入\n自动色彩审计 · 一键CMYK转档"]
    S3["③ 色彩预检\n输出ICC/体检 · 同屏软打样\nΔE00越界 · 可选CGATS实测"]
    S4["④ 输出交付\n五格式矢量刀版\n300 DPI展平 · CMYK产物汇集"]

    S1 --> S2 --> S3 --> S4
    S3 -. "越界偏高 / 变动过期 → 调整重跑" .-> S2
```

| 阶段 | 核心能力 |
|---|---|
| **① 刀版结构** | 内置 **18 类参数化盒型**（含 ECMA / FEFCO 标识），输入长宽高确定性生成刀版（插耳深/糊口宽/缩收量/出血折叠为按需工艺参数）、展开尺寸引擎真值、**14 项机械校验**（全通过自动折叠，异常自动展开）及离线 Three.js 3D 折叠预览 |
| **② 图稿与图层** | 支持随时点击或画布拖放导入 PDF（逐页高分渲染 + **自动执行印前色彩审计**：OutputIntent / 内嵌 ICC / 专色 / 未管理色空间）与位图（**不强锁前置刀版**）；图层居中对齐刀版、旋转命中与吸附、批量撤销；逐图层 ICC 转档自动继承全局输出档案（CMYK 自动输出无损 TIFF 并附画布 sRGB 预览） |
| **③ 色彩预检** | **同屏一站式配置与打样**：系统 ICC 库自动扫描并优先展示 CMYK/印刷机档案（支持类别筛选、关键词过滤、刷新与 19 条结构体检）；配置意图/黑点补偿/越界阈值后原地运行世界坐标离屏纯图稿软打样（纯 NumPy 标准 **`ΔE00` CIEDE2000** 越界掩图，兼容 `ΔE76`）；**分光光度计 CGATS.17 实测验证（ISO 12647-2 / Fogra39）作为进阶折叠项**，不阻塞常规用户绿灯交付；任意阶段按 `I` 取色实时在底部状态栏显示 `RGB / CMYK(TAC%) / Lab` |
| **④ 输出交付** | 紧凑 2 列导出 **专色分色 PDF / SVG / DXF (R12) / PDF / CF2** 五种矢量刀版；按真实目标 DPI（96 / 150 / 300）离屏高清展平 PNG（可选含/不含刀版）；统一汇集已转档的真实 CMYK TIFF 图层下载与发片前 3 项检查清单 |

## 支持的盒型一览（18 类参数化已实现）

| 族别 | 盒型名称 |
|---|---|
| **常规彩盒（Carton）** | 直线盒 (`A20.20.01.01`)、锁底盒 (`A01.55.00.01`)、飞机盒、上盖盒、同向盖 (`A20.20.03.01`)、粘底盒、挂耳盒、手提盒、插口锁底盒 (`A01.55.00.01`)、屋顶提手盒 (`FEFCO 0217`)、枕式盒、翻盖食品盒、卷边托盘锁扣盒 (`FEFCO 0427`)、菱形折面盒 |
| **运输箱（Shipping）** | 纸箱 (`FEFCO 0201`) |
| **托盘与套筒（Tray / Sleeve）** | 托盘盒、套筒托盘、四壁托盘带角扣 |

> 注：屋顶提手盒（`gable_top`）屋面为展示级近似结构，批量制版前需结合印厂工艺复核（`DESIGN_TEMPLATE + REQUIRES_MANUFACTURER_REVIEW`）。

## 快速开始

### 环境要求

- **Python** `>= 3.12`（仅依赖 `Flask / Pillow / numpy / pikepdf`）
- **Node.js** `>= 20`（用于前端开发或重新构建）

### Windows 一键启动

```bat
scripts\启动工作台.bat           :: 自动校验/重建 .venv + 按需构建前端 + 启动 :8001 并打开浏览器
scripts\启动工作台.bat --build   :: 强制重新构建前端后启动
```

### 手动安装与运行（跨平台）

```bash
# 1. 创建虚拟环境并安装后端依赖
python -m venv .venv
# Windows:
.venv\Scripts\python.exe -m pip install -e ".[dev]"
# macOS / Linux:
.venv/bin/python -m pip install -e ".[dev]"

# 2. 构建前端生产产物
cd frontend && npm install && npm run build && cd ..

# 3. 启动工作台（默认监听 http://127.0.0.1:8001）
python -m packstudio.app
```

### 开发模式（前后端热更新）

```bash
# 终端 1：后端 Flask API (:8001)
python -m packstudio.app

# 终端 2：前端 Vite Dev Server (:5173，/api 自动代理到 :8001)
cd frontend && npm run dev
```

## 项目架构

```text
PackStudio/
├── backend/
│   ├── packstudio/
│   │   ├── app.py                     # Flask 应用工厂（统一响应协议、本机 Origin CSRF 防护、127.0.0.1 绑定）
│   │   ├── api/                       # boxes / dieline / icc / pdf / export 五大蓝图 + 临时文件 TTL 自动清理
│   │   └── engines/
│   │       ├── packaging_engine/      # 参数化刀版引擎（几何生成 / 14 项机械校验 / 3D 折叠 / 五格式导出）
│   │       └── color_engine/          # ICC 色彩引擎（头部与 Tag 校验 / CMM 变换 / 图像流水线 / PDF 审计 / 纯 NumPy ΔE00）
│   └── tests/                         # 498 项后端单元测试、回归测试与 API 集成测试
├── frontend/                          # React 18 + TypeScript + Vite 6 + Zustand + Vitest（零第三方 UI 库）
│   └── src/
│       ├── editor/                    # 框架无关的画布引擎（视口/旋转命中/按需离屏渲染/SVG 解析/PDF 导入）
│       ├── flow/                      # 四阶段状态推导与步进器
│       ├── stages/                    # Structure / Artwork / Preflight / Deliver 四阶段面板
│       ├── layout/                    # 顶栏 / 工具列 / 中央画布与标尺 / 状态栏（含全局取色读数与断线重连）
│       ├── store/                     # Zustand 全局状态、历史撤销栈与过期联动
│       └── styles/                    # iOS 扁平磨砂玻璃深浅双主题 Token
├── docs/
│   ├── DESIGN.md                      # 产品定位、四阶段信息架构、API 契约与 iOS 视觉规范
│   └── assets/                        # 文档与工作台实景截图
├── .github/                           # GitHub Actions CI 工作流、Issue/PR 模板
└── scripts/启动工作台.bat              # Windows 智能一键启动脚本
```

## REST API 速查

所有接口遵循统一响应信封 `{"ok": true, "data": ...}` / `{"ok": false, "error": {"code": "...", "message": "...", "detail": {...}}}`：

| 方法与路径 | 说明 |
|---|---|
| `GET /api/health` | 服务健康检查与版本信息 |
| `GET /api/boxes` | 获取盒型目录、ECMA/FEFCO 编号与实现状态 |
| `POST /api/dieline` | 按盒型与尺寸/工艺参数生成 y-down 刀版 SVG、面板清单与 14 项机械校验 |
| `GET /api/dieline/fold` | 生成离线 3D 折叠预览 HTML（支持透传可选工艺参数） |
| `POST /api/pdf/audit` | PDF 印前色彩审计（OutputIntent / 逐页色空间 / 专色 / 内嵌档案） |
| `GET /api/icc/profiles` | 扫描系统 ICC 档案库（支持 `?refresh=1` 强制重扫） |
| `GET / POST /api/icc/validate` | 按 19 条结构规则体检系统或上传的 ICC 档案 |
| `POST /api/icc/convert` | 图像 ICC 赋档/嵌档/剥离/转换（CMYK 自动输出 TIFF 并附 sRGB 预览） |
| `POST /api/icc/lab` | 像素取色换算（`sRGB → 设备空间 CMYK/RGB/Gray → CIELAB` + 总墨量 TAC%） |
| `POST /api/icc/proof` | 离屏素材往返软打样 + `ΔE00`（兼容 `ΔE76`）越界掩图与统计 |
| `POST /api/icc/verify` | CGATS.17 实测文件 ΔE00 统计与 ISO 12647-2 / Fogra39 判定 |
| `POST /api/export` & `GET /api/download/<id>/<name>` | 五格式矢量刀版导出与白名单安全下载 |

## 安全设计与工程约束

- **本地最小暴露**：仅绑定 `127.0.0.1:8001`，不对外暴露端口；变更类请求校验本机 `Origin` 防御跨站写请求（CSRF）。
- **路径与输入防护**：上传体积限制 64 MB；下载严格按正则 ID + 安全文件名防路径穿越；ICC 路径校验系统目录白名单与合法后缀；SVG 解析拒绝 `DOCTYPE` / `ENTITY` 防 XXE。
- **磁盘生命周期管理**：临时上传与导出生成物均内置 6 小时 TTL 自动清理机制，防止长期运行堆积垃圾文件。

## 测试与质量保障

仓库已配置 [GitHub Actions CI](.github/workflows/ci.yml)，在每次 push 与 PR 时自动运行前后端全量检查：

```bash
# 后端全量测试（498 passed, 309 subtests passed）
pytest backend/tests -q

# 前端类型检查、Vitest 单元测试与生产构建（13 passed）
cd frontend
npm run typecheck
npm test
npm run build
```

## 路线图（Roadmap）

- [x] 参数化 18 类盒型刀版生成、14 项机械校验与离线 3D 折叠
- [x] 四阶段包装印前工作流（同屏色彩预检、全局取色、过期联动）与 iOS 扁平双主题 UI
- [x] 离屏高清渲染、CMYK 取色/转档链路、纯 NumPy CIEDE2000 与轻量化依赖治理
- [ ] 工程文件 `.packstudio.json` 保存/恢复与浏览器草稿自动暂存
- [ ] 一键打包印前交付包（ZIP：多格式刀版 + CMYK TIFF + 预检摘要）

## 与配套项目的定位边界

在包装与印刷印前工具矩阵中，三个核心仓库按 **「定标准 → 做装配 → 做审稿」** 明确分工、避免功能堆积：

| 项目 | 定位 | 核心专注域 |
|---|---|---|
| **PackStudio**（本仓库） | **单件包装结构与拼版装配台**（无状态 · 4 核心依赖） | 从零生成 18 类参数化刀版、14 项机械校验、3D 折叠、图稿拖放落位、轻量 ICC 体检/软打样/CMYK 转档与五格式刀版出片 |
| **[color-workshop](https://github.com/11122313211/color-workshop)** | **色彩工程与工艺中枢**（持久化 · 管设备与标准） | 工艺 ICC 生命周期库、零依赖二进制深度体检与 iccMAX/HDR（CICP·PQ·HLG）、LAB→CMYK 配方反查与 EMA 补偿、真 3D 色域、多轮印刷校准收敛、四光源光谱风险、PDF/X-4 与不可变工艺护照 |
| **[printguard-pro](https://github.com/11122313211/printguard-pro)** | **纯前端审稿与 Illustrator 插件桥接台**（零构建 · 即开即用） | 任意 DXF 刀模逆向折叠、Adobe Illustrator CEP 直推、GS1 条码 BWR / CITO 压痕 / CIP3 墨区损耗审计，并消费 `color-workshop` 工艺护照门禁 |

> 当需要进行设备工艺建档、专色配方反查、多轮印刷机校准收敛或签发工艺护照时，请使用 **[color-workshop](https://github.com/11122313211/color-workshop)**；本仓库坚持无状态轻量化定位，聚焦包装结构设计与按单出片。

## 参与贡献与许可

欢迎提交 Issue 或 Pull Request！详见 [CONTRIBUTING.md](CONTRIBUTING.md) 与 [CHANGELOG.md](CHANGELOG.md)。

本项目基于 [GNU AGPL-3.0](LICENSE)（GNU Affero General Public License v3.0）开源发布。
