# GameSave Manager（游戏存档管理器）

一款面向 Windows 平台的现代化单机游戏存档管理器，支持自动扫描市面上绝大多数单机 3A 游戏存档、多版本时光机本地备份与兜底恢复，以及基于纯 GitHub REST API 的私有仓库云同步。内置遵循 [DESIGN.md](DESIGN.md)（Precision Console UI）的全新 **HeroUI v3 现代控制台界面**，同时完整保留原版 **液态玻璃（经典版）** 主题，可在设置中一键实时切换。

## 核心特性

- **全平台自动识别（53,633+ 款游戏）**：内置压缩版开源 Ludusavi / PCGamingWiki 规则库（支持一键在线更新），覆盖 **Steam（含多账号） / Epic / GOG / Ubisoft / EA / Xbox**、常见学习版目录（Goldberg/GSE/CODEX/RUNE/EMPRESS/OnlineFix/FLT）、Windows 注册表存档与手动自定义路径，本机全盘扫描仅约 50–70ms。
- **多版本时光机与安全恢复**：标准 Zip 快照 + SHA-256 变更去重 + 备注/星标保护（星标节点免自动清理）；恢复前自动拦截运行中的游戏进程并先创建「恢复前自动保护」快照；快照内使用抽象占位路径（如 `<winDocuments>`、`<steamUserData>`），换机从 GitHub 下拉可自动映射到新电脑真实路径。
- **GitHub 纯 API 私有云同步**：无需本机安装 Git，PAT 令牌加密存入 Windows 凭据管理器，支持一键创建私有仓库；`<= 5MB` 走 Git Contents/Blob，`> 5MB` 自动切换 GitHub Releases 原始二进制附件通道（无 Base64 膨胀、单档最高支持 2GB）；支持三档网络代理（系统代理 / 自定义 / 直连），多机冲突可视化三选一处理。
- **双设计语言一键切换**：默认采用基于 HeroUI v3 + Tailwind v4 的 **Precision Console UI** 主从双栏游戏存档控制台与 7:5 同步/设置工作台（OKLCH 浅/深三层表面与零高度抖动布局），同时完整保留原版 **液态玻璃（经典版）** 海报墙与滑出时光机抽屉，可在设置中一键无缝切换。
- **非 C 盘存储隔离与软件内升级**：运行时本地备份库、封面缓存与规则库集中存放在用户指定的非 C 盘 Vault 目录；Vault 路径指针统一保存于系统 `文档\HengSwDoc\GameSave_Manager\gsm.vault.json`，不在可执行文件同级目录产生任何文件；支持软件内检查更新、校验下载与自替换重启。

## 开发环境约定

- **Rust**：通过根目录 `rust-toolchain.toml` 选用 `D:\Develop\Rust` 中的 `stable` 工具链（`CARGO_HOME` / `RUSTUP_HOME` 均位于 `D:\Develop\Rust`）；通过根目录 [.cargo/config.toml](.cargo/config.toml) 将 `target-dir` 隔离至 `D:/Develop/Build/cargo-target/GameSave_Manager`，不设全局 `CARGO_TARGET_DIR`，也不污染仓库目录。
- **Node.js / npm**：通过根目录 [.npmrc](.npmrc) 指定 `cache=D:/Develop/npm/cache`，依赖位于工作区 `node_modules/`。
- **当前版本**：`V1.3.0`。

## 本地运行、测试与打包

```powershell
# 安装前端依赖
npm.cmd install

# 前端 TypeScript 校验与生产构建
npm.cmd run build

# Rust 后端编译与全量单元测试（12 项，输出隔离至 D:\Develop\Build\cargo-target\GameSave_Manager）
npm.cmd run test:rust

# 启动桌面端开发模式
npm.cmd run tauri dev

# 构建精简独立便携版 Release EXE（输出至 D:\Develop\Build\cargo-target\GameSave_Manager\release\gamesave-manager.exe）
npm.cmd run tauri -- build --no-bundle

# 构建完整 Windows NSIS 安装包（输出至 D:\Develop\Build\cargo-target\GameSave_Manager\release\bundle\nsis\）
npm.cmd run tauri -- build
```

## 开发进度

- [x] **Phase 0**：`D:\Develop` 工具链核验、Tauri v2 + React 19 + Tailwind v4 脚手架与 Windows 原生毛玻璃窗口初始化
- [x] **Phase 1**：全平台与 3A 游戏存档自动扫描引擎（内置 53,633 款 Ludusavi 离线规则库 + 在线更新 + Steam/Epic/GOG/Ubisoft/EA/Xbox + 学习版 + 注册表安全扫描 + 换机抽象路径映射，7/7 单元测试与本机实测扫描通过）
- [x] **Phase 2**：本地多版本时光机备份、兜底安全恢复与非 C 盘 Vault 管理（Zip 快照 + SHA-256 去重 + 备注/星标防清理 + 恢复前进程拦截与自动兜底 + 跨机抽象路径映射，8/8 单元与端到端测试通过）
- [x] **Phase 3**：GitHub 纯 API 私有云同步（Windows 凭据管理加密存 PAT + 一键建私库 + `<=50MB` Git Blob / `>50MB` Releases 双通道 + 代理透传 + 多机冲突状态机与星标保留清理，11/11 项测试通过）
- [x] **Phase 4**：现代化 iOS 毛玻璃双栏 UI、详情抽屉与高清封面拉取（Steam CDN + 可选 SteamGridDB 封面缓存、Apple Games 风格 2:3 竖版大封面网格、弹簧滑出式时光机抽屉、多机冲突对比弹窗、首次非 C 盘 Vault 引导与浅/深色跟随系统）
- [x] **Phase 5**：进程监控退出自动备份、系统托盘常驻与开机静默自启（退出 3 秒防抖 + 无变动跳过 + 可选自动推送 GitHub + 托盘右键全量备份/同步 + 关闭最小化托盘 + `--silent` 自启，12/12 项测试通过）
- [x] **Phase 6**：Release LTO 体积优化、全量回归测试通过（12/12 Rust 测试 + TypeScript/Vite 构建零报错），生成 9.26 MB 独立便携版 `gamesave-manager.exe`
