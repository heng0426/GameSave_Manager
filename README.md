# GameSave Manager（游戏存档管理器）

一款面向 Windows 平台的现代化 iOS 毛玻璃风格单机游戏存档管理器，支持自动扫描主流 3A 单机游戏存档、多版本时光机本地备份与兜底恢复，以及基于纯 GitHub API 的私有仓库云同步。

## 核心特性

- **全平台自动识别**：接入开源 Ludusavi / PCGamingWiki 规则库（15,000+ PC 游戏），支持 Steam（含多账号）、Epic、GOG、Ubisoft、EA、Xbox、常见学习版目录、Windows 注册表存档与手动自定义路径。
- **多版本时光机与安全恢复**：Zip 快照 + 备注/星标保护 + 自动清理；恢复前自动拦截运行中的游戏并先做一份「恢复前保护备份」；快照内置抽象占位路径，支持换机自动映射。
- **GitHub 纯 API 私有云同步**：无需本机安装 Git，PAT 令牌加密存于 Windows 凭据管理器；`<= 50MB` 走 Git Blob，`> 50MB` 自动走 GitHub Releases 附件避开 100MB 限制；支持系统/手动代理与多机冲突对比。
- **现代化 iOS 毛玻璃体验**：Tauri v2（Rust + React/TS/Tailwind）+ Windows 原生 Mica/Acrylic 毛玻璃，浅/深色跟随系统，高清封面自动拉取，进程监控退出自动备份与托盘常驻。

## 开发环境约定

本项目依赖与缓存均隔离至非 C 盘目录：
- **Rust**：通过根目录 `rust-toolchain.toml` 使用 `D:\Develop\Rust` 中的 `stable` 工具链（`CARGO_HOME` / `RUSTUP_HOME` 均位于 `D:\Develop\Rust`）。
- **Node.js / npm**：通过根目录 `.npmrc` 指定 `cache=D:\Develop\npm-cache`，依赖位于工作区 `node_modules/`。

### 本地运行与校验

```powershell
# 安装前端依赖
npm.cmd install

# 前端类型检查与构建
npm.cmd run build

# Rust 后端编译与单元测试
cargo check --manifest-path src-tauri/Cargo.toml
cargo test --manifest-path src-tauri/Cargo.toml

# 启动桌面端开发模式
npm.cmd run tauri dev
```

## 开发进度

- [x] **Phase 0**：`D:\Develop` 工具链核验、Tauri v2 + React 19 + Tailwind v4 脚手架与 Windows 原生毛玻璃窗口初始化
- [x] **Phase 1**：全平台与 3A 游戏存档自动扫描引擎（内置 53,633 款 Ludusavi 离线规则库 + 在线更新 + Steam/Epic/GOG/Ubisoft/EA/Xbox + 学习版 + 注册表安全扫描 + 换机抽象路径映射，7/7 单元测试与本机 70ms 实测扫描通过）
- [x] **Phase 2**：本地多版本时光机备份、兜底安全恢复与非 C 盘 Vault 管理（Zip 快照 + SHA-256 去重 + 备注/星标防清理 + 恢复前进程拦截与自动兜底 + 跨机抽象路径映射，8/8 单元与端到端测试通过）
- [x] **Phase 3**：GitHub 纯 API 私有云同步（Windows 凭据管理加密存 PAT + 一键建私库 + `<=50MB` Git Blob / `>50MB` Releases 双通道 + 代理透传 + 多机冲突状态机与星标保留清理，11/11 项测试通过）
- [x] **Phase 4**：现代化 iOS 毛玻璃双栏 UI、详情抽屉与高清封面拉取（Steam CDN + 可选 SteamGridDB 封面缓存、Apple Games 风格 2:3 竖版大封面网格、弹簧滑出式时光机抽屉、多机冲突对比弹窗、首次非 C 盘 Vault 引导与浅/深色跟随系统，TS/Vite 与 Rust 编译均零报错通过）
- [x] **Phase 5**：进程监控退出自动备份、系统托盘常驻与开机静默自启（退出 3 秒防抖 + 无变动跳过 + 可选自动推送 GitHub + 托盘右键全量备份/同步 + 关闭最小化托盘 + `--silent` 自启，12/12 项测试与前端构建通过）
- [ ] **Phase 6**：全量回归测试与 Windows 安装包/便携版打包
