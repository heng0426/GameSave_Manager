import { disable as disableAutostart, enable as enableAutostart } from "@tauri-apps/plugin-autostart";
import { open } from "@tauri-apps/plugin-dialog";
import {
  Ban,
  Download,
  FolderOpen,
  Globe,
  Layers,
  Loader2,
  LogOut,
  Monitor,
  Moon,
  RefreshCw,
  SlidersHorizontal,
  Sparkles,
  Sun,
} from "lucide-react";
import { useEffect, useState } from "react";
import { Switch } from "@/components/liquid-glass/controls/Switch";
import { GlassButton } from "@/components/liquid-glass/glass-button";
import { GlassInput } from "@/components/liquid-glass/glass-input";
import { GlassTabs } from "@/components/liquid-glass/glass-tabs";
import { api } from "../lib/api";
import { useAppStore } from "../store/useAppStore";
import type { AppConfig, ProxyMode, UiStyle } from "../types";

const RETENTION_OPTIONS = [
  { value: "5", label: "5" },
  { value: "10", label: "10" },
  { value: "20", label: "20" },
  { value: "50", label: "50" },
] as const;

export function SettingsView() {
  const config = useAppStore((s) => s.config);
  const saveConfig = useAppStore((s) => s.saveConfig);
  const setVaultPath = useAppStore((s) => s.setVaultPath);
  const githubStatus = useAppStore((s) => s.githubStatus);
  const refreshGitHub = useAppStore((s) => s.refreshGitHub);
  const manifestStats = useAppStore((s) => s.manifestStats);
  const updateManifest = useAppStore((s) => s.updateManifest);
  const busyAction = useAppStore((s) => s.busyAction);
  const showToast = useAppStore((s) => s.showToast);
  const updateStatus = useAppStore((s) => s.updateStatus);
  const setUpdateStatus = useAppStore((s) => s.setUpdateStatus);
  const setUpdateDialogOpen = useAppStore((s) => s.setUpdateDialogOpen);
  const setConfig = useAppStore((s) => s.setConfig);
  const uiStyle = useAppStore((s) => s.uiStyle);
  const setUiStyle = useAppStore((s) => s.setUiStyle);

  const [deviceName, setDeviceName] = useState("");
  const [proxyMode, setProxyMode] = useState<ProxyMode>("system");
  const [proxyUrl, setProxyUrl] = useState("");
  const [systemProxy, setSystemProxy] = useState<string | null>(null);
  const [scanningProxy, setScanningProxy] = useState(false);
  const [sgdbKey, setSgdbKey] = useState("");
  const [appVersion, setAppVersion] = useState("1.3.0");

  const refreshSystemProxy = async (notify = false) => {
    setScanningProxy(true);
    try {
      const detected = await api.getSystemProxy();
      setSystemProxy(detected);
      if (notify) {
        if (detected) {
          showToast("success", `已检测到系统代理：${detected}`);
        } else {
          showToast("info", "未检测到系统代理（将直连）");
        }
      }
      return detected;
    } catch {
      setSystemProxy(null);
      return null;
    } finally {
      setScanningProxy(false);
    }
  };

  useEffect(() => {
    api
      .getAppInfo()
      .then((info) => setAppVersion(info.version))
      .catch(() => {});
    void refreshSystemProxy(false);
  }, []);

  useEffect(() => {
    if (config) {
      setDeviceName(config.device_name);
      setProxyMode(config.proxy?.mode ?? "system");
      setProxyUrl(config.proxy?.url ?? "");
      setSgdbKey(config.steamgriddb_api_key ?? "");
    }
  }, [config]);

  if (!config) return null;

  const patchConfig = async (partial: Partial<AppConfig>) => {
    try {
      await saveConfig({ ...config, ...partial });
    } catch (e) {
      showToast("error", String(e));
    }
  };

  const handleToggleAutostart = async (enabled: boolean) => {
    try {
      if (enabled) {
        await enableAutostart();
      } else {
        await disableAutostart();
      }
      await patchConfig({ launch_at_startup: enabled });
    } catch (e) {
      showToast("error", `开机自启设置失败: ${e}`);
    }
  };

  const handlePickVault = async () => {
    const selected = await open({ directory: true, multiple: false, title: "选择新的备份库目录" });
    if (typeof selected === "string" && selected !== config.vault_path) {
      await setVaultPath(selected, true);
    }
  };

  const handleDisconnectGitHub = async () => {
    try {
      await api.githubDisconnect();
      await refreshGitHub();
      showToast("info", "已断开 GitHub 连接");
    } catch (e) {
      showToast("error", String(e));
    }
  };

  const handleSaveProxy = async (nextMode: ProxyMode, nextUrl: string, notify = false) => {
    if (nextMode === "custom" && !nextUrl.trim()) {
      showToast("error", "请输入代理地址，或切换为系统代理 / 直连");
      return;
    }
    try {
      await saveConfig({
        ...config,
        proxy: { mode: nextMode, url: nextUrl.trim() },
      });
      if (notify) showToast("success", "网络代理已保存");
    } catch (e) {
      showToast("error", String(e));
    }
  };

  const handleCheckUpdate = async () => {
    try {
      const st = await api.checkAppUpdate();
      setUpdateStatus(st);
      if (st.phase === "available" || st.phase === "ready_to_install") {
        setUpdateDialogOpen(true);
      } else if (st.phase === "up_to_date") {
        showToast("info", `当前已是最新版本 V${st.currentVersion}`);
      } else if (st.phase === "error") {
        showToast("error", st.error ?? "检查更新失败");
      }
    } catch (e) {
      showToast("error", String(e));
    }
  };

  const handleToggleAutoCheck = async (checked: boolean) => {
    try {
      const updated = await api.saveUpdateSettings(checked);
      setConfig(updated);
    } catch (e) {
      showToast("error", String(e));
    }
  };

  return (
    <div className="h-full overflow-y-auto px-6 py-5">
      <div className="mx-auto max-w-2xl space-y-5">
        {/* Appearance & Device */}
        <section>
          <div className="mb-2 px-1 text-[12px] font-medium text-[var(--text-secondary)]">
            外观与设备
          </div>
          <div className="glass-card divide-y divide-[var(--glass-border)] rounded-2xl">
            <div className="flex items-center justify-between px-4 py-3">
              <span className="text-[14px]">界面风格</span>
              <GlassTabs<UiStyle>
                aria-label="界面风格"
                size="sm"
                value={uiStyle}
                onValueChange={(style) => void setUiStyle(style)}
                highlightClassName="bg-white dark:bg-[#232A38]"
                options={[
                  { value: "heroui", label: "HeroUI", icon: <Sparkles /> },
                  { value: "glass", label: "液态玻璃", icon: <Layers /> },
                ]}
              />
            </div>

            <div className="flex items-center justify-between px-4 py-3">
              <span className="text-[14px]">主题模式</span>
              <GlassTabs<"system" | "light" | "dark">
                aria-label="主题模式"
                size="sm"
                value={config.theme}
                onValueChange={(mode) => void patchConfig({ theme: mode })}
                highlightClassName="bg-white dark:bg-[#232A38]"
                options={[
                  { value: "system", label: "跟随系统", icon: <Monitor /> },
                  { value: "light", label: "浅色", icon: <Sun /> },
                  { value: "dark", label: "深色", icon: <Moon /> },
                ]}
              />
            </div>

            <div className="flex items-center justify-between gap-4 px-4 py-3">
              <span className="shrink-0 text-[14px]">本机名称</span>
              <GlassInput
                size="sm"
                value={deviceName}
                onValueChange={setDeviceName}
                onBlur={() =>
                  deviceName.trim() &&
                  deviceName !== config.device_name &&
                  void patchConfig({ device_name: deviceName.trim() })
                }
                clearLabel="清空本机名称"
                aria-label="本机名称"
                className="w-52"
              />
            </div>
          </div>
        </section>

        {/* Storage & Retention */}
        <section>
          <div className="mb-2 px-1 text-[12px] font-medium text-[var(--text-secondary)]">
            本地存储库
          </div>
          <div className="glass-card divide-y divide-[var(--glass-border)] rounded-2xl">
            <div className="flex items-center justify-between gap-3 px-4 py-3">
              <div className="min-w-0">
                <div className="text-[14px]">Vault 目录</div>
                <div className="truncate text-[12px] text-[var(--text-secondary)]">
                  {config.vault_path}
                </div>
              </div>
              <GlassButton
                size="sm"
                material="clear"
                onClick={() => void handlePickVault()}
                disabled={busyAction === "vault"}
                icon={
                  busyAction === "vault" ? (
                    <Loader2 className="animate-spin text-[#007AFF] dark:text-[#0A84FF]" />
                  ) : (
                    <FolderOpen />
                  )
                }
                iconPosition="start"
                className="shrink-0"
              >
                {busyAction === "vault" ? "迁移中..." : "更换并迁移"}
              </GlassButton>
            </div>

            <div className="flex items-center justify-between px-4 py-3">
              <span className="text-[14px]">单游戏非星标快照上限</span>
              <GlassTabs
                aria-label="单游戏非星标快照上限"
                size="sm"
                value={String(config.retention_count)}
                onValueChange={(v) => void patchConfig({ retention_count: Number(v) })}
                highlightClassName="bg-white dark:bg-[#232A38]"
                options={RETENTION_OPTIONS}
              />
            </div>
          </div>
        </section>

        {/* Automation & Tray */}
        <section>
          <div className="mb-2 px-1 text-[12px] font-medium text-[var(--text-secondary)]">
            自动化与后台
          </div>
          <div className="glass-card divide-y divide-[var(--glass-border)] rounded-2xl">
            <div className="flex items-center justify-between px-4 py-3">
              <span className="text-[14px]">退出游戏后自动本地备份</span>
              <Switch
                size="sm"
                color="#30D158"
                label=""
                checked={config.auto_backup_on_exit}
                onChange={(v) => void patchConfig({ auto_backup_on_exit: v })}
              />
            </div>

            <div className="flex items-center justify-between px-4 py-3">
              <span className="text-[14px]">备份后自动上传 GitHub</span>
              <Switch
                size="sm"
                color="#30D158"
                label=""
                checked={config.auto_push_on_backup}
                onChange={(v) => void patchConfig({ auto_push_on_backup: v })}
              />
            </div>

            <div className="flex items-center justify-between px-4 py-3">
              <span className="text-[14px]">关闭窗口最小化到托盘</span>
              <Switch
                size="sm"
                color="#30D158"
                label=""
                checked={config.minimize_to_tray}
                onChange={(v) => void patchConfig({ minimize_to_tray: v })}
              />
            </div>

            <div className="flex items-center justify-between px-4 py-3">
              <span className="text-[14px]">开机静默自启到托盘</span>
              <Switch
                size="sm"
                color="#30D158"
                label=""
                checked={config.launch_at_startup}
                onChange={(v) => void handleToggleAutostart(v)}
              />
            </div>
          </div>
        </section>

        {/* Network, Covers & Rules */}
        <section>
          <div className="mb-2 px-1 text-[12px] font-medium text-[var(--text-secondary)]">
            网络、封面与规则库
          </div>
          <div className="glass-card divide-y divide-[var(--glass-border)] rounded-2xl">
            <div className="space-y-2.5 px-4 py-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[14px]">网络代理</span>
                <GlassTabs<ProxyMode>
                  aria-label="网络代理模式"
                  size="sm"
                  value={proxyMode}
                  onValueChange={(next) => {
                    setProxyMode(next);
                    if (next === "custom") {
                      const seed = proxyUrl.trim() || systemProxy || "";
                      setProxyUrl(seed);
                      if (seed) {
                        void handleSaveProxy("custom", seed, false);
                      }
                    } else {
                      void handleSaveProxy(next, proxyUrl, false);
                      if (next === "system") void refreshSystemProxy(false);
                    }
                  }}
                  highlightClassName="bg-white dark:bg-[#232A38]"
                  options={[
                    { value: "system", label: "系统代理", icon: <Globe /> },
                    { value: "custom", label: "自定义", icon: <SlidersHorizontal /> },
                    { value: "direct", label: "直连", icon: <Ban /> },
                  ]}
                />
              </div>

              {proxyMode !== "direct" && (
                <div className="flex items-center gap-2">
                  <GlassInput
                    size="sm"
                    clearable={false}
                    value={proxyMode === "system" ? (systemProxy ?? "") : proxyUrl}
                    onValueChange={(next) => {
                      if (proxyMode === "system") {
                        setProxyMode("custom");
                      }
                      setProxyUrl(next);
                    }}
                    onBlur={() => {
                      if (proxyMode === "custom" && proxyUrl.trim()) {
                        void handleSaveProxy("custom", proxyUrl, false);
                      }
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && proxyMode === "custom") {
                        void handleSaveProxy("custom", proxyUrl, true);
                      }
                    }}
                    placeholder={
                      proxyMode === "system"
                        ? "未检测到系统代理（可直接输入覆盖）"
                        : "http://127.0.0.1:7897 或 socks5://127.0.0.1:7897"
                    }
                    aria-label="网络代理地址"
                    className="w-full min-w-0 flex-1"
                    inputClassName="font-mono"
                  />
                  {proxyMode === "custom" && (
                    <GlassButton
                      size="sm"
                      material="tinted"
                      onClick={() => void handleSaveProxy("custom", proxyUrl, true)}
                      className="shrink-0 bg-[#007AFF] text-white dark:bg-[#0A84FF]"
                    >
                      保存
                    </GlassButton>
                  )}
                  <GlassButton
                    size="sm"
                    material="clear"
                    disabled={scanningProxy}
                    onClick={async () => {
                      const detected = await refreshSystemProxy(true);
                      if (detected && proxyMode === "custom" && !proxyUrl.trim()) {
                        setProxyUrl(detected);
                      }
                    }}
                    icon={<RefreshCw className={scanningProxy ? "animate-spin" : ""} />}
                    iconPosition="start"
                    className="shrink-0"
                  >
                    扫描系统代理
                  </GlassButton>
                </div>
              )}
            </div>

            <div className="flex items-center justify-between gap-4 px-4 py-3">
              <span className="shrink-0 text-[14px]">SteamGridDB Key（可选）</span>
              <GlassInput
                size="sm"
                type="password"
                value={sgdbKey}
                onValueChange={setSgdbKey}
                onBlur={() =>
                  void patchConfig({ steamgriddb_api_key: sgdbKey.trim() || null })
                }
                placeholder="补全非 Steam 封面"
                clearLabel="清空 API Key"
                aria-label="SteamGridDB API Key"
                className="w-60"
              />
            </div>

            <div className="flex items-center justify-between px-4 py-3">
              <div>
                <div className="text-[14px]">Ludusavi 游戏规则库</div>
                <div className="tabular text-[12px] text-[var(--text-secondary)]">
                  {manifestStats
                    ? `已收录 ${manifestStats.game_count.toLocaleString()} 款游戏`
                    : "已就绪"}
                </div>
              </div>
              <GlassButton
                size="sm"
                material="clear"
                onClick={() => void updateManifest()}
                disabled={busyAction === "manifest"}
                icon={
                  busyAction === "manifest" ? (
                    <Loader2 className="animate-spin text-[#007AFF] dark:text-[#0A84FF]" />
                  ) : (
                    <RefreshCw />
                  )
                }
                iconPosition="start"
              >
                {busyAction === "manifest" ? "更新中..." : "在线更新"}
              </GlassButton>
            </div>

            {githubStatus?.connected && (
              <div className="flex items-center justify-between px-4 py-3">
                <div>
                  <div className="text-[14px]">GitHub 账号</div>
                  <div className="text-[12px] text-[var(--text-secondary)]">
                    @{githubStatus.username} / {githubStatus.repo_name}
                  </div>
                </div>
                <GlassButton
                  size="sm"
                  material="tinted"
                  onClick={() => void handleDisconnectGitHub()}
                  icon={<LogOut />}
                  iconPosition="start"
                  className="bg-[#E53935] text-white dark:bg-[#FF453A]"
                >
                  断开
                </GlassButton>
              </div>
            )}
          </div>
        </section>

        {/* About & Update */}
        <section>
          <div className="mb-2 px-1 text-[12px] font-medium text-[var(--text-secondary)]">
            关于与软件更新
          </div>
          <div className="glass-card divide-y divide-[var(--glass-border)] rounded-2xl">
            <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[14px]">当前版本</span>
                <span className="tabular rounded-full bg-[var(--glass-input)] px-3 py-0.5 font-mono text-[12px] font-medium text-[var(--text-secondary)]">
                  V{appVersion}
                </span>
                {updateStatus?.latestWindows ? (
                  <button
                    type="button"
                    onClick={() => setUpdateDialogOpen(true)}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-[#007AFF]/14 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-[#007AFF] transition-colors hover:bg-[#007AFF]/22 dark:bg-[#0A84FF]/20 dark:text-[#60A5FA]"
                  >
                    {updateStatus.phase === "downloading"
                      ? `下载中 ${updateStatus.percent}%`
                      : updateStatus.phase === "verifying"
                        ? "校验中…"
                        : updateStatus.phase === "ready_to_install"
                          ? `待重启更新 V${updateStatus.latestWindows.version}`
                          : `发现新版 V${updateStatus.latestWindows.version}`}
                  </button>
                ) : updateStatus?.phase === "up_to_date" && !updateStatus.error ? (
                  <span className="rounded-full bg-emerald-500/12 px-2 py-0.5 text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                    已是最新
                  </span>
                ) : null}
              </div>
              <div className="flex items-center gap-2">
                {updateStatus?.latestWindows &&
                (!updateStatus.skipped ||
                  updateStatus.phase === "downloading" ||
                  updateStatus.phase === "verifying" ||
                  updateStatus.phase === "ready_to_install") ? (
                  <GlassButton
                    size="sm"
                    material="tinted"
                    onClick={() => setUpdateDialogOpen(true)}
                    icon={<Download />}
                    iconPosition="start"
                    className="bg-[#007AFF] text-white dark:bg-[#0A84FF]"
                  >
                    {updateStatus.phase === "downloading"
                      ? `下载中 ${updateStatus.percent}%`
                      : updateStatus.phase === "ready_to_install"
                        ? "重启并更新"
                        : `升级至 V${updateStatus.latestWindows.version}`}
                  </GlassButton>
                ) : (
                  <GlassButton
                    size="sm"
                    material="clear"
                    disabled={updateStatus?.phase === "checking"}
                    onClick={() => void handleCheckUpdate()}
                    icon={
                      <RefreshCw
                        className={updateStatus?.phase === "checking" ? "animate-spin" : ""}
                      />
                    }
                    iconPosition="start"
                  >
                    {updateStatus?.phase === "checking" ? "检查中..." : "检查更新"}
                  </GlassButton>
                )}
              </div>
            </div>

            <div className="flex items-center justify-between px-4 py-3">
              <span className="text-[14px]">启动时自动检查更新</span>
              <Switch
                size="sm"
                color="#007AFF"
                label=""
                checked={config.update?.autoCheck ?? true}
                onChange={(v) => void handleToggleAutoCheck(v)}
              />
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
