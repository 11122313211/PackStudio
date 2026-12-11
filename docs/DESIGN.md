# PackStudio 设计规范（轻量本地包装印前工作台 · iOS 扁平）

**产品定位**：轻量级本地「包装印前组装与色彩预检工作台」——10 秒生成参数化刀版并校验折叠结构，快速导入客户 PDF/位图落位与色彩审计，同屏完成输出 ICC 指定、离屏软打样与 CMYK 转档，最终一站式导出印厂矢量刀版与高清展平图。

交互原型：Photoshop 式三区工作台——左工具列 / 中画布（标尺+参考线）/ 右四阶段工作流面板。
视觉语言：**iOS 扁平**——系统蓝、无边框填充控件、分组卡片、大圆角、SF 风格线性图标；
框架为磨砂玻璃悬浮（即 iOS 材质），画布全屏铺底。

## 一、四阶段印前工作流（信息架构）

| # | 阶段 | 内容 | 退出条件（done） | issue 条件 |
|---|------|------|------------------|------------|
| ① | 刀版结构 | 18 类盒型选型 + 主尺寸 + 折叠工艺参数 → 刀版生成 + 智能折叠 14 项机械校验 + 3D 折叠 | `dieline && validation.passed` | 校验未通过 |
| ② | 图稿与图层 | 随时导入 PDF/图片（**PDF 自动色彩审计**）→ 图层管理/居中对齐 → 继承全局输出档案一键 ICC/CMYK 转档 | 有图稿图层且审计无警告 | 审计有警告 |
| ③ | 色彩预检 | **同屏一站式**：输出 ICC 选择/筛选/体检 + 意图/BPC/阈值配置 + 离屏软打样与越界掩图 + **可选进阶：CGATS.17 分光实测验证** | 软打样越界 ≤ 2%（或分光实测通过）且未过期 | 越界 > 2%、状态过期或实测超差 |
| ④ | 输出交付 | 紧凑 2 列刀版五格式 + 高清离屏展平 PNG + 已转档 CMYK 产物汇集 + 发片前 3 项检查清单 | 已导出 ≥1 次 | — |

**防熵增交互原则**（`frontend/src/flow/stages.ts::deriveStageViews`，纯函数推导）：

- **不设虚假前置锁**：①②③ 均始终可进入（支持先拖入客户 PDF 审计再建刀版，或先配置输出 ICC）；仅 ④ 在既无刀版也无图稿时锁定；
- **同屏闭环**：输出档案选择、意图/阈值调整、离屏软打样与越界开关全部在同一屏（③ 色彩预检），消除跨 Tab 反复横跳；
- **可选能力不绑架主流程**：分光光度计 CGATS.17 实测验证作为 ③ 底部折叠项，常规用户跑完软打样越界可控即可绿灯交付；上传实测文件后则按 ISO 12647-2 严格判定；
- **全局取色反馈**：任意阶段按 `I` 吸管取色，底部状态栏即时显示 `RGB / CMYK(TAC%) / L*a*b*`；
- **过期联动（Stale）**：刀版、图稿或色彩参数修改后自动将旧打样与旧实测标为过期，防止误放行出片；
- 状态点语义：灰=锁定 · 蓝=就绪 · 绿=完成 · 橙=异常；状态栏胶囊点击可直达 ① / ③。

代码映射：阶段定义与推导 `flow/stages.ts`；步进器 `flow/FlowTracker.tsx`；
阶段容器 `panels/RightPanel.tsx`；阶段组件 `stages/{Structure,Artwork,Preflight,Deliver}Stage.tsx`。

## 二、视觉系统（iOS 扁平）

### 硬规则

1. **框架为磨砂玻璃**：顶栏/工具列/右面板/状态栏/标尺 = 半透明底
   `backdrop-filter: blur(28px) saturate(180%)`，朝画布边缘 1px 亮缘描边；
   **画布全屏铺底，框架悬浮其上**——禁止改回不透明并列布局（玻璃无内容可模糊）。
2. **控件无边框填充式**（iOS）：控件底 `--fill`（8px 圆角、无边框），hover 加深；
   主按钮 = 强调色胶囊；布尔量 = iOS 开关（checkbox 变体）；分隔 = 发丝线。
3. 圆角三档：卡片 12px（`--radius-card`）/ 控件 8px（`--radius`）/ 胶囊 999px（`--radius-pill`）。
4. 字号四档：11 / 12 / 14 / 15（`--fs-1..4`）；阶段标题 15 加粗。
5. 强调色 = iOS 系统蓝（深色 `#0A84FF` / 浅色 `#007AFF`）；语义色 = iOS 系统
   绿/橙/红（`--ok/--warn/--bad`）。刀线行业色**固定不随主题**：
   切线红 `#e5484d` 实线、压线青 `#12a594` 虚线、糊线蓝点线。
6. 图标 = SF 风格内联 SVG（1.8px 圆帽描边，`components/icons.tsx`），**禁止 emoji 字形**。
7. 动效：交互态 `160ms ease-out` 过渡；`prefers-reduced-motion` 时全部归零。

### 双主题 token（`styles/tokens.css`）

- 机制：`<html data-theme="dark|light">`，深色为默认；`main.tsx` 首帧前写入，
  localStorage（`packstudio.theme`）持久化；顶栏太阳/月亮图标切换。
- **画布侧调色板在 `editor/theme.ts`**：井底（dark `#1b1b1d` / light `#ececf1`）、
  纸张描边、纸面网格、标尺刻度/文字、度量气泡、参考线强调色。
  **与 CSS `--well` 必须同步修改**。

### 画布主题化规则

- **纸面恒白**（`#ffffff`，它是印刷品本身），刀线行业色固定（行业规范）；
- 井底/标尺/度量提示/参考线随主题（`renderer.ts` 接收 `theme` 参数取 `getPalette()`）；
- 网格**只画在纸张盒内**（`drawGrid` 按内容盒 clip）——深色井底不出现浅色网格；
- 布局尺寸 token（`--topbar-h:48 / --toolbar-w:48 / --rightbar-w:312 /
  --statusbar-h:26 / --ruler-h:24`）与 `CanvasStage.tsx` 的 `SHELL_INSET`
  `{left:48, right:312, top:48+24, bottom:26}` **必须同步修改**。

## 三、印前核心 API 契约

| 环节 | 接口 | 说明 |
|---|---|---|
| ① 结构 | `GET /api/boxes` / `POST /api/dieline` / `GET /api/dieline/fold` | 盒型目录、刀版 SVG + 14 项机械校验、离线 3D 折叠 |
| ② 审计与转档 | `POST /api/pdf/audit` / `POST /api/icc/convert` | PDF 色彩审计；逐图层 assign/embed/convert（CMYK 自动输出 TIFF + sRGB 预览） |
| ③ 预检与实测 | `GET /api/icc/profiles` / `GET,POST /api/icc/validate` / `POST /api/icc/lab` / `POST /api/icc/proof` / `POST /api/icc/verify` | 系统档案扫描、19 条结构体检、设备色取色、离屏往返软打样（默认 `ΔE00`）、可选 CGATS.17 ISO 12647-2 判定 |
| ④ 交付 | `POST /api/export` & `GET /api/download/<id>/<name>` | svg/dxf/pdf/pdf_spot/cf2 导出与白名单下载 |

后端保持**无状态**且依赖极简（仅 `Flask / Pillow / numpy / pikepdf`）；工作流状态由前端 Zustand 持有。

## 四、布局

```
┌──────────────────────────────────────────────┐
│ 顶栏 48px 玻璃：品牌 · 文档名 · 导入 · 撤销重做 · 缩放 · 适配 · 主题 │
├──┬────────────────────────────────────────┬──┤
│工│ 24px 玻璃标尺                           │①② │
│具│ ┌──────────────────────────┐           │③④ │
│列│ │ 画布（全屏铺底，可滑到玻璃下方） │           │步进│
│48│ └──────────────────────────┘           │器+ │
│px│                                        │阶段│
│  │                                        │312px│
├──┴────────────────────────────────────────┴──┤
│ 状态栏 26px 玻璃：后端 · 光标 · 单位 · 缩放 · 全局取色 · 校验 · 预检胶囊 │
└──────────────────────────────────────────────┘
```

- 画布坐标：世界单位毫米（mm），y-down（与 SVG 导出一致）；mm/pt 状态栏切换。
- 快捷键：V 选择 · H 平移 · M 度量 · I 取色 · G 网格 · 空格临时平移 ·
  Ctrl+Z/Shift+Z 撤销重做 · Ctrl+0 适配 · Delete 删除选中图层 ·
  标尺拖出参考线 · 右键删除附近参考线。

## 五、代码映射

- token 与组件样式：`frontend/src/styles/tokens.css`
- 画布调色板：`frontend/src/editor/theme.ts`（与 CSS `--well` 同步）
- 刀线颜色（画布渲染）：`frontend/src/editor/renderer.ts` `LAYER_COLORS`（固定）
- 阶段定义与推导：`frontend/src/flow/stages.ts`；步进器：`frontend/src/flow/FlowTracker.tsx`
- 阶段组件：`frontend/src/stages/{Structure,Artwork,Preflight,Deliver}Stage.tsx`
- 阶段容器：`frontend/src/panels/RightPanel.tsx`
- 图标：`frontend/src/components/icons.tsx`
- 后端路由：`backend/packstudio/api/{boxes,dieline,icc,pdf,export}.py`
