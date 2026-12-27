---
name: Precision Console UI
description: Calm, high-density modern desktop & cross-device control surface built on HeroUI v3 OKLCH tokens, crisp surface hierarchy, and zero-shift layout invariants.
colors:
  canvas-light: "oklch(0.958 0.004 265)"
  surface-light: "oklch(1 0 0)"
  surface-inset-light: "oklch(0.952 0.005 265)"
  surface-raised-light: "oklch(0.928 0.006 265)"
  ink-light: "oklch(0.2103 0.0059 285.89)"
  muted-light: "oklch(0.5517 0.0138 285.94)"
  control-light: "oklch(0.925 0.005 265)"
  control-hover-light: "oklch(0.89 0.007 265)"
  border-light: "oklch(0.885 0.006 265)"
  separator-light: "oklch(0.905 0.006 265)"
  field-border-light: "oklch(0.875 0.007 265)"
  accent-light: "oklch(0.575 0.205 256)"
  accent-ink: "oklch(0.9911 0 0)"
  canvas-dark: "oklch(0.135 0.007 265)"
  surface-dark: "oklch(0.188 0.009 265)"
  surface-inset-dark: "oklch(0.232 0.01 265)"
  surface-raised-dark: "oklch(0.272 0.011 265)"
  overlay-dark: "oklch(0.21 0.01 265)"
  ink-dark: "oklch(0.9911 0 0)"
  muted-dark: "oklch(0.705 0.015 286.067)"
  control-dark: "oklch(0.268 0.011 265)"
  control-hover-dark: "oklch(0.312 0.012 265)"
  border-dark: "oklch(0.285 0.011 265)"
  separator-dark: "oklch(0.255 0.01 265)"
  field-border-dark: "oklch(0.315 0.012 265)"
  accent-dark: "oklch(0.675 0.182 256)"
  status-success: "oklch(0.7329 0.1935 150.81)"
  status-warning: "oklch(0.7819 0.1585 72.33)"
  status-danger: "oklch(0.6532 0.2328 25.74)"
typography:
  page-title:
    fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI Variable", "Segoe UI", "Microsoft YaHei UI", sans-serif'
    fontSize: "15px"
    fontWeight: 600
    lineHeight: 1.4
    letterSpacing: "-0.015em"
  card-title:
    fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI Variable", "Segoe UI", "Microsoft YaHei UI", sans-serif'
    fontSize: "15px"
    fontWeight: 500
    lineHeight: 1.6
  body:
    fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI Variable", "Segoe UI", "Microsoft YaHei UI", sans-serif'
    fontSize: "13px"
    fontWeight: 400
    lineHeight: 1.5
  caption:
    fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI Variable", "Segoe UI", "Microsoft YaHei UI", sans-serif'
    fontSize: "11.5px"
    fontWeight: 400
    lineHeight: 1.45
  mono-metric:
    fontFamily: 'ui-monospace, "Cascadia Mono", "Consolas", monospace'
    fontSize: "15px"
    fontWeight: 600
    lineHeight: 1.35
    fontFeature: '"tnum" 1'
  mono-code:
    fontFamily: 'ui-monospace, "Cascadia Mono", "Consolas", monospace'
    fontSize: "24px"
    fontWeight: 700
    lineHeight: 1.2
    letterSpacing: "0.2em"
    fontFeature: '"tnum" 1'
rounded:
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "20px"
  pill: "9999px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "20px"
  2xl: "24px"
components:
  sidebar-shell:
    backgroundColor: "{colors.surface-light}"
    textColor: "{colors.ink-light}"
    width: "216px"
    padding: "8px 10px"
  topbar-shell:
    backgroundColor: "{colors.canvas-light}"
    textColor: "{colors.ink-light}"
    height: "48px"
    padding: "0 20px"
  nav-item:
    textColor: "{colors.ink-light}"
    rounded: "{rounded.md}"
    height: "36px"
    padding: "0 12px"
  card-primary:
    backgroundColor: "{colors.surface-light}"
    textColor: "{colors.ink-light}"
    rounded: "{rounded.lg}"
    padding: "20px"
  surface-inset:
    backgroundColor: "{colors.surface-inset-light}"
    textColor: "{colors.ink-light}"
    rounded: "{rounded.md}"
    padding: "12px 16px"
  button-primary:
    backgroundColor: "{colors.accent-light}"
    textColor: "{colors.accent-ink}"
    rounded: "{rounded.pill}"
    height: "32px"
    padding: "0 12px"
  button-secondary:
    backgroundColor: "{colors.control-light}"
    textColor: "{colors.ink-light}"
    rounded: "{rounded.pill}"
    height: "32px"
    padding: "0 12px"
  input-field:
    backgroundColor: "{colors.surface-inset-light}"
    textColor: "{colors.ink-light}"
    rounded: "{rounded.md}"
    height: "36px"
    padding: "0 12px"
  chip-sm:
    backgroundColor: "{colors.control-light}"
    textColor: "{colors.ink-light}"
    rounded: "{rounded.pill}"
    height: "20px"
    padding: "0 8px"
---

# Design System: Precision Console UI

> 本文档提炼自 `Muse Helm` Windows 端（HeroUI v3 + Tailwind CSS v4 桌面控制台，`windows/src/hero/` 与 `windows/src/index.css`），既作为本仓 `android/`、`web-lite/`、`browser-extension/` 统一视觉改造的规范基准，也可直接复制到其他 Windows 桌面（Tauri / Electron）或 Web 工具项目供人工与 AI Agent 照单实施。

---

## Overview

**Creative North Star: "The Precision Instrument Console"**

Precision Console UI 是一套面向高频操作型桌面软件与跨端工具的现代控制台设计语言（Operate 模式）。它以「克制、利落、零视觉噪音、高频一步直达」为核心原则：用冷静的低饱和中性石板灰构筑三层明度阶梯，用高辨识度的钴蓝作为唯一主交互强调色，把视觉注意力完整留给实时状态、设备连接、滑块控制与数据指标本身。

它明确拒绝以下视觉反例：
- **拒绝装饰性毛玻璃、多层背景光晕、彩虹/紫青渐变底图**（除 AMOLED 待机防烧屏或刻意保留的独立主题外，工作台一律保持干净实色层级）。
- **拒绝靠长段说明文字和营销标语撑界面**：删掉解释文案后依然能靠布局、分组与控件状态一眼看懂怎么操作。
- **拒绝动态状态引发的页面抖动**：标签出现、按钮切换、实时数值跳动都不允许拉高或压低卡片与行高。

**Key Characteristics:**
- **三层中性表面**：画布底色 → 卡片主层 → 内部嵌槽（Inset），层次清晰、严禁卡片套卡片。
- **高对比桌面触感**：针对高亮度桌面显示器补齐 `1px` 表单描边与次级按钮微弱内描边，杜绝白底白框“隐身控件”。
- **单主色 + 三语义色**：全局唯一主色钴蓝（Cobalt），绿/琥珀/红严格限定于在线/警告/危险状态。
- **零跳动布局纪律**：所有卡片顶栏、元信息行、页签切换槽位与等宽数字全部锁定高度或宽度，杜绝布局抖动。
- **原生桌面壳层**：固定 `216px` 左侧导航栏 + `48px` 细顶栏，最大化右侧工作区画布面积。

---

## Colors

整套色盘在 OKLCH 感知均匀色彩空间中定义，中性灰统一锁定 `265°` 冷石板微色相（极低彩度 `0.004–0.012`），避免纯灰发死、也避免偏紫/偏绿的廉价感。下表同时给出 **OKLCH 规范值**（Web/CSS 首选）与精确换算的 **sRGB Hex / Compose 色值**（供 Android、纯 CSS、扩展复用）。

### Primary（唯一主交互色）

| Token | 浅色模式 (OKLCH / Hex) | 深色模式 (OKLCH / Hex) | 用途 |
|---|---|---|---|
| **Precision Cobalt** (`--accent`) | `oklch(0.575 0.205 256)` (`#0074EE`) | `oklch(0.675 0.182 256)` (`#3F96FF`) | 主按钮、开关激活态、选中导航文字、滑块/进度填充、聚焦环、一次性配对码 |
| **Cobalt Ink** (`--accent-foreground`) | `oklch(0.9911 0 0)` (`#FCFCFC`) | `oklch(0.9911 0 0)` (`#FCFCFC`) | 主色按钮上的文字与图标 |
| **Cobalt Soft** (`--accent-soft`) | `15%` 透明主色混白 | `12%` 透明主色混黑 | 左侧导航选中底色、图标徽章底、选中态选项卡片底 |

### Neutral（三层表面与文字阶梯）

| Token | 浅色模式 (OKLCH / Hex) | 深色模式 (OKLCH / Hex) | 用途 |
|---|---|---|---|
| **Console Canvas** (`--background`) | `oklch(0.958 0.004 265)` (`#F0F1F4`) | `oklch(0.135 0.007 265)` (`#07080B`) | 窗口主工作区底色、顶部细标题栏背景 |
| **Card Surface** (`--surface`) | `oklch(1 0 0)` (`#FFFFFF`) | `oklch(0.188 0.009 265)` (`#111317`) | 左侧边栏底色、所有主卡片（`Card`）底色 |
| **Recessed Inset** (`--surface-secondary`) | `oklch(0.952 0.005 265)` (`#EDEFF3`) | `oklch(0.232 0.01 265)` (`#1B1D22`) | 卡片内部嵌槽、指标小格、代码块、空状态底、历史列表条目、次级输入框底 |
| **Inset Hover** (`--surface-tertiary`) | `oklch(0.928 0.006 265)` (`#E5E7EB`) | `oklch(0.272 0.011 265)` (`#24272C`) | 嵌槽条目悬停态（`hover:bg-surface-tertiary/75`） |
| **Floating Overlay** (`--overlay`) | `oklch(1 0 0)` (`#FFFFFF`) | `oklch(0.21 0.01 265)` (`#16181D`) | 弹窗（Modal）、下拉菜单、Popover、Tooltip 浮层底色 |
| **Primary Ink** (`--foreground`) | `oklch(0.2103 0.0059 285.89)` (`#18181B`) | `oklch(0.9911 0 0)` (`#FCFCFC`) | 正文、标题、核心数据、次级按钮文字 |
| **Muted Ink** (`--muted`) | `oklch(0.5517 0.0138 285.94)` (`#71717A`) | `oklch(0.705 0.015 286.067)` (`#9F9FA9`) | 辅助标签、时间戳、次要说明、未选中图标 |
| **Control Fill** (`--default`) | `oklch(0.925 0.005 265)` (`#E4E6EA`) | `oklch(0.268 0.011 265)` (`#23262B`) | 次级/三级按钮底、滑块轨道、未选中开关轨道 |
| **Control Hover** (`--default-hover`) | `oklch(0.89 0.007 265)` (`#D8DBDF`) | `oklch(0.312 0.012 265)` (`#2E3137`) | 次级按钮与导航项悬停底 |
| **Track Fill** (`--fill`) | `oklch(0.956 0.005 265)` (`#EFF0F4`) | `oklch(0.238 0.01 265)` (`#1C1F24`) | 分段页签（`Tabs`）轨道槽底色 |
| **Hairline Border** (`--border`) | `oklch(0.885 0.006 265)` (`#D7D9DD`) | `oklch(0.285 0.011 265)` (`#272A30`) | 容器描边、按钮内描边、进度条轨道加强对比 |
| **Inner Separator** (`--separator`) | `oklch(0.905 0.006 265)` (`#DEE0E4`) | `oklch(0.255 0.01 265)` (`#202328`) | 侧栏分割线、卡片内部分隔线（`Separator` / `divide-separator`） |
| **Field Border** (`--field-border`) | `oklch(0.875 0.007 265)` (`#D3D6DB`) | `oklch(0.315 0.012 265)` (`#2F3238`) | 输入框、搜索框、下拉选择触发器的 `1px` 实线边框 |
| **Field Hover** (`--field-border-hover`) | `oklch(0.78 0.012 265)` (`#B4B7BF`) | `oklch(0.41 0.014 265)` (`#474A52`) | 表单控件悬停边框 |

### Semantic Status（严格限状态，不作装饰）

| Token | 浅色模式 (OKLCH / Hex) | 深色模式 (OKLCH / Hex) | 语义范围 |
|---|---|---|---|
| **Online Emerald** (`--success`) | `oklch(0.7329 0.1935 150.81)` (`#17C964`) | `oklch(0.7329 0.1935 150.81)` (`#17C964`) | 设备在线圆点、Tailscale/直连就绪、传输完成、双向互通、已是最新 |
| **Caution Amber** (`--warning`) | `oklch(0.7819 0.1585 72.33)` (`#F5A524`) | `oklch(0.8203 0.1388 76.34)` (`#F7B750`) | 管理员权限提示、中负载（65%–84%）、待重连/待对方确认、仅 SMTC 回退 |
| **Alert Crimson** (`--danger`) | `oklch(0.6532 0.2328 25.74)` (`#FF383C`) | `oklch(0.594 0.1967 24.63)` (`#DB3B3E`) | 撤销授权、清空历史、删除操作、高负载（≥85%）、错误告警、更新红点 |

### Named Rules

- **The Single-Accent Discipline Rule.** 整个界面只允许一个品牌强调色（Precision Cobalt）；其余颜色仅承担语义反馈（绿=正常/在线，琥珀=注意/待确认，红=破坏性/失败）。同一张卡片内主色实心按钮（`variant="primary"`）不超过 1 个。
- **The Surface-Step Rule.** 浅色模式下画布 `#F0F1F4`、卡片 `#FFFFFF`、嵌槽 `#EDEFF3`、描边 `#D7D9DD` 构成清晰阶梯；深色模式下画布 `#07080B`、卡片 `#111317`、嵌槽 `#1B1D22`、浮层 `#16181D` 逐级提亮。白色卡片内部绝不再放白色输入框或白色子卡片，必须降级为 `surface-secondary` 嵌槽。
- **The High-Brightness Monitor Rule.** 桌面显示器亮度远高于手机，控件不能靠 4% 透明度勉强区分：`--field-border-width` 必须设为 `1px`，次级/三级按钮必须加 75% 不透明度的 `1px inset` 描边且前景文字统一使用 `--foreground`。

---

## Typography

**Body & UI Font:** `-apple-system, BlinkMacSystemFont, "Segoe UI Variable", "Segoe UI", "Microsoft YaHei UI", sans-serif`（Windows 上优先启用 Segoe UI Variable 与微软雅黑 UI，零外链字体加载延迟）。
**Monospace Font:** `ui-monospace, "Cascadia Mono", "Consolas", monospace`（用于 IP、端口、版本号、配对码、字节大小、快捷键、文件路径与百分比）。

### Hierarchy

| 角色 | 字重 | 字号 | 行高 / 字距 | 使用场景 |
|---|---|---|---|---|
| **Code Display** (`mono-code`) | 700 | `24px` (`32px` 弹窗验证码) | `1.2` / `tracking-[0.2em]` | 6 位配对码、配对确认弹窗验证码，强制 `tabular-nums` |
| **Page Title** (`page-title`) | 600 | `15px` | `1.4` / `tracking-[-0.015em]` | 顶部 `48px` 标题栏当前页名（单行 `truncate`） |
| **Card Title** (`card-title`) | 500–600 | `15px` | `1.6` (`leading-6`, 24px) | 所有一级 `Card.Title` |
| **Brand Title** | 600 | `14px` | `1.4` / `tracking-[-0.015em]` | 侧栏顶部应用名 |
| **Item Primary** | 500–600 | `13.5px` | `1.45` | 设备名、单选方案卡片标题、文件名、当前播放标题（`16px`） |
| **Body & Control** (`body`) | 400–500 | `13px` | `1.5` | 导航项、设置行标题、开关标签、表单输入值 |
| **Compact Control / Label** | 400–500 | `12px–12.5px` | `1.4` | 表单 `Label`、页签文字、次级说明、辅助操作按钮 |
| **Meta & Telemetry** (`caption`) | 400–500 | `11px–11.5px` | `1.45` | 时间戳、设备型号/IP、路径、字节数、状态芯片 |
| **Micro Metric** | 400–500 | `10.5px` | `1.3` | 侧栏版本号、端口号、CPU/内存微小指标 |

### Named Rules

- **The Tabular Numerals Rule.** 所有实时跳动或列对齐的数字（CPU%、内存%、端口、音量%、网速、倒计时、计数徽章、配对码）必须带 `tabular-nums`（`font-variant-numeric: tabular-nums`）和等宽字体，防止数字宽度变化导致整行左右微抖。
- **The No-Wrap CJK Control Rule.** 所有页签（`Tabs.Tab`）、按钮（`Button`）、状态芯片（`Chip`）必须强制 `white-space: nowrap`，杜绝中文四字标签（如「跟随系统」「系统代理」「USB 隧道」）在窄槽中折成两行。

---

## Layout

### Application Shell（桌面双栏骨架）

```text
+--------------------+------------------------------------------------------+
|  Sidebar (216px)   |  Slim Draggable Top Bar (48px, border-b)             |
|  bg-surface        |  [Page Title]  [Optional Sub-Tabs]         [- □ ×]   |
|  border-r          +------------------------------------------------------+
|                    |  Main Scrollable Viewport (bg-background)            |
|  - Brand + Ver     |  px-6 py-5, scroll-stable (scrollbar-gutter: stable) |
|  - Nav Links (h-9) |  max-w-[1140px] mx-auto, space-y-5                   |
|                    |  (Full-bleed studio tabs: p-3.5 overflow-hidden)     |
|  - Update Banner   |                                                      |
|  - Live Host Dock  |  [Primary 7 cols]            [Secondary 5 cols]      |
+--------------------+------------------------------------------------------+
```

- **窗口基线尺寸**：默认 `1160 × 760`，最小 `940 × 640`，无系统原生标题栏（`decorations: false`），顶栏与侧栏品牌头标记拖拽区。
- **内容区最大宽度**：普通表单/列表页 `max-w-[1140px]` 居中；多栏编辑器工作台（如布局画布、按键组）占满剩余视口 `h-full w-full` 内部独立滚动。
- **滚动条稳定性**：滚动容器一律加 `scrollbar-gutter: stable`（`.scroll-stable`），避免页面内容超过一屏后滚动条显隐导致整页横向跳动 `6px`。
- **网格与节奏**：
  - 双栏主次布局：`grid-cols-12 items-start gap-5`（必须加 `items-start` 防止左右卡片互相拉高），比例优先 `7:5`（左为主列表/控制台，右为辅助面板/扫码/配置）。
  - 卡片纵向间距：`space-y-5`（`20px`）；卡片内边距：`p-5`（`20px`）；卡片内块间距：`space-y-4`（`16px`）；嵌槽内边距：`p-3`～`p-3.5`（`12–14px`）；相邻按钮间距：`gap-2`（`8px`）。

### Named Rules

- **The Zero-Height-Shift Rule（零高度抖动铁律）.** 任何动态状态标志、操作按钮或行内编辑态的出现与消失，都不允许改变卡片顶栏、列表行或整张卡片的高度：
  1. **顶栏锁定最小高度**：凡右侧存在条件显隐按钮（如「刷新码」「复制扩展路径」「清空历史」）的 `Card.Header`，必须锁定 `min-h-8`（`32px`）且取消不必要的 `flex-wrap`，右侧按钮组加 `shrink-0`。
  2. **列表单行不折行**：含动态徽章（在线传输方式、送达回执、状态标签、IP）的元信息行必须使用固定高度单行布局（主行 `h-7`、次行 `h-4.5` 或 `h-6`，配合 `flex-nowrap overflow-hidden whitespace-nowrap`），对可变长文本（设备名、型号、路径、送达列表）使用 `min-w-0 truncate` 并在需要时挂 `Tooltip` 展示全文。
  3. **行内编辑等高替换**：查看态与行内编辑态（如设备改名）使用完全相同的行高（均为 `h-7` 输入框与 `size-7` 确认/取消图标按钮），切换编辑 0px 跳动。
  4. **页签切换双态等高**：同一张卡片内多页签切换（如「快速连接」的 Android 扫码 ↔ Web 控制台），两侧使用对称的顶栏操作槽（均放 `h-8` 按钮）、等高主内容块（`h-[60px]`）与等高说明行（`min-h-[38px]`），切页 0px 跳动。
  5. **并排滚动列表定高**：当左右两栏 `items-stretch` 并排且一侧是动态增长的列表（如媒体源列表）时，列表容器使用固定高度（如 `h-[144px]`）配合 `ScrollShadow` 内部滚动，而不是 `max-h-*` 随条目数伸缩。

---

## Elevation & Depth

本体系采用**结构化微浮起 + 明度分层**策略（非重阴影、非模糊玻璃）：

### Shadow Vocabulary

| 层级 | 浅色模式 `box-shadow` | 深色模式 `box-shadow` | 用途 |
|---|---|---|---|
| **Surface Shadow** (`--surface-shadow`) | `0 0 0 1px rgba(15, 23, 42, 0.06), 0 1px 3px 0 rgba(15, 23, 42, 0.05)` | `0 0 0 1px rgba(255, 255, 255, 0.08), 0 2px 6px 0 rgba(0, 0, 0, 0.35)` | 一级 `Card`、顶置控制条 |
| **Control Hairline**（次级/三级按钮） | `inset 0 0 0 1px color-mix(in oklab, var(--border) 75%, transparent)` | 同左（自动随深色 `--border` 切换） | 次级与三级按钮边界，消除浅灰按钮在白底上发虚 |
| **Overlay Shadow** (`--overlay-shadow`) | `0 2px 8px rgba(0,0,0,0.06), 0 -6px 12px rgba(0,0,0,0.03), 0 14px 28px rgba(0,0,0,0.08)` | `0 0 1px 0 rgba(255, 255, 255, 0.3) inset` | Modal、Popover、Select 下拉面板、Tooltip、Toast |
| **Inset Surface**（无阴影） | `none`（纯靠 `--surface-secondary` 明度差区分） | `none` | 卡片内部的指标块、历史项、代码框 |

- **动效节奏**：颜色与边框过渡 `150ms ease`；控件按压微缩放 `scale(0.97–0.98)`；列表重排使用 `240ms cubic-bezier(0.22, 1, 0.36, 1)` FLIP 动画；始终尊重 `prefers-reduced-motion: reduce`。

---

## Shapes

圆角按**容器层级递减**，形成“外稳内利、控件胶囊化”的清晰几何语言：

| 层级 | 圆角值 | Tailwind / Token | 对应元素 |
|---|---|---|---|
| **一级卡片 / 弹窗** | `16px` (`1rem`) | `rounded-2xl` / `.card` 覆盖默认 `24px` | 所有主 `Card`、顶置工具条、风格选择卡片、宏按键卡片 |
| **内部嵌槽 / 导航项 / 输入框** | `12px` (`0.75rem`) | `rounded-xl` | `Surface variant="secondary"`、侧栏导航按钮、表单输入框、Select 触发器、设备图标框 |
| **紧凑小块 / 窗口控制按钮** | `8px` (`0.5rem`) | `rounded-lg` | 顶栏最小化/最大化/关闭按钮、小图标底框、文件路径胶囊、小型步进按钮 |
| **交互操作胶囊** | `9999px` | `rounded-full` / `rounded-3xl` | `Button`、`Tabs` 轨道与选中指示器、`Chip`、路由切换胶囊、`Switch`、进度条轨道 |

---

## Components

所有基础组件均源自 HeroUI v3（`@heroui/react` + `@heroui/styles`），辅以极少量桌面精修规则。

### Navigation（左侧边栏 + 顶部细栏）
- **形态**：左侧固定 `216px`（`bg-surface border-r border-separator`），顶部 `48px` 品牌区 + 中部 `h-9 rounded-xl px-3` 导航按钮列表 + 底部固定主机遥测 Dock（`Surface variant="secondary"` 内含在线圆点、端口、CPU/内存 `Meter`）。
- **状态**：未选中 `text-foreground/80 hover:bg-default/75 hover:text-foreground`；选中 `bg-accent-soft font-medium text-accent`；在线/待办计数挂右侧 `Chip size="sm"`（`h-5 px-1.5`），有更新挂 `size-2 rounded-full bg-danger` 红点。
- **顶栏**：高 `48px`（`bg-background border-b border-separator/80`），左侧展示页标题及上下文二级 `Tabs`（如剪贴板/文件传输），右侧三个 `size-8 rounded-lg variant="ghost"` 原生感窗口控制按钮（关闭按钮悬停 `hover:bg-danger/15 hover:text-danger`）。

### Cards & Surfaces
- **主卡片（`Card`）**：`bg-surface rounded-[16px] p-5 shadow-surface`。顶栏用 `Card.Header`（单行水平排布 `flex-row items-center justify-between`），正文用 `Card.Content`。
- **内部嵌槽（`Surface variant="secondary"`）**：`bg-surface-secondary rounded-xl p-3.5`，无阴影。用于承托卡片内的次级分组、指标块、空状态（加 `border border-dashed border-border py-10`）与列表条目。
- **分组分割线**：同卡片内多行设置或设备列表使用 `divide-y divide-separator`，区块间使用 `<Separator />`。

### Buttons
- **尺寸**：桌面界面统一以 `size="sm"`（`h-8`, `32px`, `px-3`, 图标 `size-3.5`）为主力；仅核心媒体播放等主操按钮用 `size="md"`（`h-9`）；行内编辑确认与紧凑图标按钮用 `size-7 min-w-7` 或 `size-6 min-w-6`。
- **变体分工**：
  - `primary`：蓝底白字，每张卡片最多 1 个主动作（保存配置、推送当前剪贴板、选择文件发送、添加组件）。
  - `secondary`：浅灰底深字 + `1px inset` 描边，高频平级操作（USB 隧道、选择目录、检查更新、配置目录）。
  - `tertiary`：辅助低权重操作（测试唤醒、刷新码、管理员重启）。
  - `ghost`：纯图标微操作（重命名、复制、删除记录、窗口控制），悬停显底。
  - `danger-soft`：柔红底红字，用于可逆或高频破坏操作（撤销授权、清空历史、删除组件、静音态）。
- **状态**：按压 `scale(0.97–0.98)`；异步操作传 `isPending` 或 `isDisabled`；禁用态 `opacity: 0.5`、`cursor: not-allowed`。

### Chips & Status Badges
- **形态**：默认 `size="sm" variant="soft"`，全圆角，`h-5`（`20px`）、水平内边距 `8px`（`padding-inline: 0.5rem`）、`12px` 字号、`whitespace-nowrap`。
- **配色**：常规计数/平台用 `color="default"`；在线/成功/Tailscale 用 `color="success"`；局域网/USB/传输中用 `color="accent"`；警告/反代/未下载用 `color="warning"`；失败用 `color="danger"`。

### Inputs, Select & SearchField
- **形态**：卡片内的所有 `<Input>` 必须显式传 `variant="secondary"`（使用 `--surface-secondary` 底 + `1px solid --field-border` 描边），标准高度 `h-9`（`36px`），紧凑区域 `h-8.5`（`34px`）或 `h-7`（行内编辑）。
- **选择器**：统一封装 `HeroSelect`（`Select` + `ListBox`），触发器 `variant="secondary"` 加 `1px solid --field-border` 描边，支持前置状态圆点与语义图标。
- **搜索框**：`SearchField variant="secondary"`，高度 `h-8.5`，内置放大镜图标与一键清空按钮。
- **聚焦态**：鼠标点击隐藏生硬浏览器默认 `outline`（`*:focus:not(:focus-visible) { outline: none; }`），键盘聚焦保留清晰 `--focus` 聚焦环。

### Tabs, Switches, Sliders & Meters
- **分段页签（`Tabs`）**：`Tabs.ListContainer`（`bg-fill` 槽底）+ `Tabs.List className="p-0.5"` + `Tabs.Tab`（`h-7`～`h-8`，强制不换行）+ 滑动 `<Tabs.Indicator />`。
- **开关（`Switch`）**：统一 `size="sm"`；设置项使用标准 `SettingSwitchRow`（左侧标题 `13px font-medium` + 一行副说明 `12px text-muted`，右侧无标签 `Switch`）。
- **滑块与仪表（`Slider` / `Meter` / `ProgressBar`）**：无标签的 `Meter` 和 `Slider` 必须加 `className="block w-full"`，且 `Meter.Track` 在嵌槽内显式加 `bg-border/80` 确保未填充轨道清晰可见；负载色按阈值切换（`<65%` `accent`、`65%–84%` `warning`、`≥85%` `danger`）。

### Overlays（Modal / AlertDialog / Tooltip / Toast）
- **弹窗**：统一 `variant="blur"` 蒙层、居中弹出；常规编辑用 `Modal`，不可误触取消的敏感确认（如新设备配对审批）用 `AlertDialog`（`isDismissable={false}`）。
- **悬停提示**：全应用禁止使用原生浏览器黑色 `title=` 属性，统一使用 HeroUI `<Tooltip>`（延迟 `350ms`，关闭延迟 `140ms`）；含快捷键的按钮在 `Tooltip.Content` 中配 `<Kbd>`。
- **轻提示（Toast）**：固定右下角（`placement="bottom end"`），成功 `2600ms`、信息 `2800ms`、警告 `3200ms`、错误 `3800ms`。

---

## Do's and Don'ts

### Do:
- **Do** 用三层明度阶梯（`background` → `surface` → `surface-secondary`）组织页面，所有卡片内部嵌槽使用 `Surface variant="secondary"`。
- **Do** 在白色卡片内的每一个 `<Input>` 上显式声明 `variant="secondary"`，并在全局 CSS 设 `--field-border-width: 1px`。
- **Do** 给所有带条件按钮的 `Card.Header` 锁定 `min-h-8`，给所有含动态 `Chip` 的列表行锁定单行固定高度（`flex-nowrap` + `truncate`）。
- **Do** 对所有动态数值、端口、版本、百分比、计时器使用 `font-mono tabular-nums`。
- **Do** 在双栏网格上显式使用 `items-start`（需要等高时给动态列表设固定高度内部滚动）。
- **Do** 统一使用 HeroUI `<Tooltip>` 替代原生 `title=`，并对非 HeroUI `<Button>` 的触发元素包一层 `<Tooltip.Trigger>`。
- **Do** 在非输入框区域屏蔽桌面 WebView2 默认右键菜单，保持原生客户端质感。

### Don't:
- **Don't** 在卡片内部再嵌套带阴影的 `Card`（禁止卡片套卡片）。
- **Don't** 在普通控制台界面引入装饰性全屏渐变背景、背景发光球或过度毛玻璃模糊。
- **Don't** 省略 `<Switch.Content>`——HeroUI v3 中无文字的开关也必须用 `<Switch.Content>` 包裹 `<Switch.Control><Switch.Thumb /></Switch.Content>`，否则点击无响应。
- **Don't** 在运行期通过 React 19 `<style precedence="default">` 或 JS 往 `<head>` 顶部插入含 `@layer components` 的样式表——这会把 `components` 层反转到 Tailwind `@layer base` 之下，导致全部组件退化为无样式原生控件。
- **Don't** 用大段说明文案、口号或引导横幅填补界面；若删掉文字就看不懂怎么点，直接重做布局。
- **Don't** 在同一张卡片里堆叠多个 `variant="primary"` 实心蓝按钮，或把同一操作在标题旁和右上角重复放两遍。

---

## HeroUI v3 工程模板与实战避坑

以下内容可直接复制到任意新的 React 19 + Tailwind CSS v4 + HeroUI v3（`>=3.2.9`）桌面/Web 项目中启动。

### 1. 推荐依赖组合

```json
{
  "dependencies": {
    "@heroui/react": "^3.2.9",
    "@heroui/styles": "^3.2.9",
    "lucide-react": "^0.511.0",
    "react": "^19.1.0",
    "react-dom": "^19.1.0"
  },
  "devDependencies": {
    "@tailwindcss/vite": "^4.1.7",
    "tailwindcss": "^4.1.7"
  }
}
```

### 2. 全局样式基座（`src/index.css` 模板）

```css
/* 若混用其他声明自有 @layer 的库（如 @ui-sdk），必须在此先声明其 layer 位于最底层 */
@import "@heroui/styles";
@custom-variant dark (&:where(.dark, .dark *, [data-theme="dark"], [data-theme="dark"] *));

:root {
  --background: oklch(0.958 0.004 265);
  --surface: oklch(1 0 0);
  --surface-secondary: oklch(0.952 0.005 265);
  --surface-tertiary: oklch(0.928 0.006 265);
  --default: oklch(0.925 0.005 265);
  --default-hover: oklch(0.89 0.007 265);
  --fill: oklch(0.956 0.005 265);
  --fill-hover: oklch(0.932 0.006 265);
  --accent: oklch(0.575 0.205 256);
  --border: oklch(0.885 0.006 265);
  --separator: oklch(0.905 0.006 265);
  --field-border-width: 1px;
  --field-border: oklch(0.875 0.007 265);
  --field-border-hover: oklch(0.78 0.012 265);
  --field-border-focus: var(--accent);
  --surface-shadow: 0 0 0 1px rgba(15, 23, 42, 0.06), 0 1px 3px 0 rgba(15, 23, 42, 0.05);
  --tooltip-delay: 350ms;
  --tooltip-close-delay: 140ms;
}

.dark,
[data-theme="dark"] {
  --background: oklch(0.135 0.007 265);
  --surface: oklch(0.188 0.009 265);
  --surface-secondary: oklch(0.232 0.01 265);
  --surface-tertiary: oklch(0.272 0.011 265);
  --overlay: oklch(0.21 0.01 265);
  --default: oklch(0.268 0.011 265);
  --default-hover: oklch(0.312 0.012 265);
  --fill: oklch(0.238 0.01 265);
  --fill-hover: oklch(0.272 0.011 265);
  --accent: oklch(0.675 0.182 256);
  --border: oklch(0.285 0.011 265);
  --separator: oklch(0.255 0.01 265);
  --field-border-width: 1px;
  --field-border: oklch(0.315 0.012 265);
  --field-border-hover: oklch(0.41 0.014 265);
  --field-border-focus: var(--accent);
  --surface-shadow: 0 0 0 1px rgba(255, 255, 255, 0.08), 0 2px 6px 0 rgba(0, 0, 0, 0.35);
}

html,
body,
#root {
  height: 100%;
  margin: 0;
  padding: 0;
  background-color: var(--background);
  color: var(--foreground);
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI Variable", "Segoe UI", "Microsoft YaHei UI", sans-serif;
  overflow: hidden;
  -webkit-font-smoothing: antialiased;
}

input:focus:not(:focus-visible),
textarea:focus:not(:focus-visible),
select:focus:not(:focus-visible),
button:focus:not(:focus-visible) {
  outline: none;
}

@layer components {
  .chip--sm {
    padding-inline: 0.5rem;
  }
}

.card {
  border-radius: 1rem;
}

.tabs__tab {
  white-space: nowrap;
}

.button--secondary,
.button--tertiary {
  --button-fg: var(--foreground);
  box-shadow: inset 0 0 0 1px color-mix(in oklab, var(--border) 75%, transparent);
}

.select__trigger--secondary,
.search-field--secondary .search-field__group {
  border: 1px solid var(--field-border);
}

.scroll-stable {
  scrollbar-gutter: stable;
}
```

> 若项目像 `Muse Helm` 一样支持多界面风格动态切换，请把上述 `:root` 与 `.card` / `.tabs__tab` 等选择器整体限定在 `[data-ui-style="heroui"]` 下，避免污染另一套主题。

### 3. 已验证的 6 个 HeroUI v3 实战避坑点

1. **无标签 `Switch` 必须包 `<Switch.Content>`**：HeroUI v3 的点击触发器在 `SwitchContent` 上，省略会导致开关无法点击。
2. **`TextField` 不会把 `variant="secondary"` 透传给 `<Input>`**：必须同时在 `<Input variant="secondary" />` 上显式声明，否则白色卡片内会渲染成纯白隐身输入框。
3. **`Tooltip` 包非 `<Button>` 元素必须加 `<Tooltip.Trigger>`**：`div`、原生 `button`、`Chip`、`Surface` 不消费 React Aria `FocusableContext`，直接放在 `<Tooltip>` 下不会弹出提示。
4. **无标签 `<Meter>` 需显式 `className="block w-full"`**：其默认是两行 CSS Grid（`"label output" / "track track"`），无标签时需转成块级并给 `<Meter.Track>` 加 `bg-border/80`。
5. **`.tabs__tab` 中文折行**：HeroUI 默认允许折行，必须在全局 CSS 统一加 `.tabs__tab { white-space: nowrap; }`。
6. **严禁运行期向 `<head>` 头部注入 `@layer components`**：所有第三方组件 CSS 必须静态 `@import` 在 `@import "@heroui/styles";` 之后，保证 `theme < base < components < utilities` 级联顺序不被破坏。

---

## 跨端与跨项目迁移映射

### 1. 外部独立项目（Windows Tauri / Electron / Web 桌面工具）

把本文件复制为新项目根目录的 `DESIGN.md`，即可直接按以下 4 步落地同款 UI：
1. 安装上节依赖，拷贝 `src/index.css` 模板，并在 `index.html` `<head>` 内联同步读取 `localStorage` 主题与系统深浅偏好，消除首帧白闪。
2. 搭建双栏 Shell：`216px` 侧栏（品牌头 + `h-9` 导航列表 + 底部状态 Dock）+ `48px` 细顶栏（标题 + 可选子页签 + 窗口三键）+ `scroll-stable` 主视口 + `<Toast.Provider placement="bottom end" />`。
3. 封装一个约 70 行的 `HeroSelect`（统一 `Select` + `ListBox` 样式与尺寸）和一个 `SettingSwitchRow`（统一设置页行结构）。
4. 每个页面严格按「主次 `7:5` 网格 / 单列分组卡片 + 内部 `Surface variant="secondary"` 嵌槽 + 零高度抖动铁律」组织。

### 2. `web-lite/index.html`（零构建纯 HTML/CSS 伴生页）

当前 `web-lite/index.html` 仍使用旧版紫青渐变（`#f4f1ff → #ecfeff → #f0fdf4`）与靛紫主色（`#6366f1`）。改造方向：
- **去掉渐变底色与紫色文字**，直接替换为本规范的浅/深两套精确 CSS 变量，并补充 `@media (prefers-color-scheme: dark)` 自动深色适配：
  - 浅色：`--bg: #F0F1F4; --card: #FFFFFF; --inset: #EDEFF3; --border: #D7D9DD; --text: #18181B; --muted: #71717A; --accent: #0074EE; --accent-soft: rgba(0, 116, 238, 0.12); --success: #17C964; --warning: #F5A524; --danger: #FF383C;`
  - 深色：`--bg: #07080B; --card: #111317; --inset: #1B1D22; --border: #272A30; --text: #FCFCFC; --muted: #9F9FA9; --accent: #3F96FF; --accent-soft: rgba(63, 150, 255, 0.16);`
- **圆角与阴影对齐**：`.card` 圆角从 `22px` 改为 `16px`，使用 `--surface-shadow`；`.btn` 改为全胶囊 `9999px`（主按钮实心钴蓝 `#0074EE`，取消蓝青渐变）；`.input` 使用 `--inset` 底色 + `1px solid` 实线边框、`12px` 圆角；触控板点阵改用中性石板点阵 + 拖动时切换钴蓝/翠绿描边。
- **顶部 HUD 卡片**：锁定最小行高，RTT 与前台程序名加 `tabular-nums` 与单行 `ellipsis`，防止前台应用名变长时把 HUD 顶栏撑成两行。

### 3. `browser-extension/popup.html`（Chrome / Edge MV3 扩展弹层）

当前 `popup.html`（宽 `280px`）仅支持浅色且采用 `#f5f7fc` + `#007aff` + `8px` 直方按钮。改造方向：
- 保持 `280px`（或微扩至 `300px`）紧凑单列卡片布局，替换底色与卡片色为 `#F0F1F4` / `#FFFFFF`（深色自动切换 `#07080B` / `#111317`）。
- 卡片采用 `16px` 圆角 + `1px` 微弱阴影描边；内部标签页列表项 `.tab-item` 使用 `--inset`（`#EDEFF3` / `#1B1D22`）+ `10px–12px` 圆角；保存按钮改为全胶囊钴蓝（`#0074EE` / `#3F96FF`），端口输入框加 `tabular-nums` 与 `12px` 圆角。
- 顶部状态行与标题行锁定单行高度 + `ellipsis`，避免浏览器名称或网页标题过长撑歪弹层。

### 4. `android/` Jetpack Compose（`ExpressiveTheme.kt`）

Android 端需**保留两大原生硬约束**：（1）物理键帽微立体触感与 120Hz 弹簧振感（盲操手感核心）；（2）待机防烧屏模式仍严格保留纯黑 `#000000`。其余视觉系统从旧版“紫青极光渐变”收敛到与 Windows 端完全一致的 **Precision Console** 色盘与几何语言：

| Android `ExpressivePalette` 槽位 | 新浅色值（对齐 Windows Light） | 新深色值（对齐 Windows Dark） | 说明 |
|---|---|---|---|
| `bgTop` / `bgMid` / `bgBottom` | 统一 `Color(0xFFF0F1F4)` | 统一 `Color(0xFF07080B)` | 取消三色极光背景，改为纯中性石板画布 |
| `deckSurface` / `deckElevated` | `Color(0xFFFFFFFF)` | `Color(0xFF111317)` | 一级模块卡片（`16.dp` 圆角） |
| `deckRecessed` / `padSurface` | `Color(0xFFEDEFF3)` | `Color(0xFF1B1D22)` | 内部嵌槽与触控板底（`12.dp` 圆角） |
| `deckBorder` | `Color(0xFFD7D9DD)` | `Color(0xFF272A30)` | `1.dp` 清晰细边，取消紫色半透明描边 |
| `pillTrack` / `pillIndicator` | `Color(0xFFEFF0F4)` / `Color(0xFFFFFFFF)` | `Color(0xFF1C1F24)` / `Color(0xFF2E3137)` | 顶/底页签与分段切换轨道 |
| `inkPrimary` / `inkMuted` | `Color(0xFF18181B)` / `Color(0xFF71717A)` | `Color(0xFFFCFCFC)` / `Color(0xFF9F9FA9)` | 高对比正文与次级说明 |
| `accentPrimary` | `Color(0xFF0074EE)` | `Color(0xFF3F96FF)` | 全局唯一主色（替代 `#5B5CE6`） |
| `accentMint` / `accentCoral` / `accentDanger` | `Color(0xFF17C964)` / `Color(0xFFF5A524)` / `Color(0xFFFF383C)` | `Color(0xFF17C964)` / `Color(0xFFF7B750)` / `Color(0xFFDB3B3E)` | 语义三色与 Windows 端像素级一致 |
| `KeycapTone`（五组色系键帽） | 保留微压感底唇（`lip`）与按压弹簧，将 `keyNeutral` 改基于 `#F0F1F4`/`#E4E6EA`，`keyPrimary` 改基于钴蓝系 `#E6F1FE`/`#0074EE` | `keyNeutral` 改基于 `#1B1D22`/`#23262B`，`keyPrimary` 改基于深钴蓝 `#132B4A`/`#3F96FF` | 保留物理键帽易盲操识别度，同时去紫化、统一中性控制台气质 |
| 字体与数字 | 所有 HUD 指标（CPU/RAM/RTT/音量%）加 `fontFeatureSettings = "tnum"` | 同左 | 与桌面端保持同款等宽零抖动数字表现 |
