import { disable as disableAutostart, enable as enableAutostart } from "@tauri-apps/plugin-autostart";
import { open } from "@tauri-apps/plugin-dialog";
import { FolderOpen, Loader2, LogOut, Monitor, Moon, RefreshCw, Sun } from "lucide-react";
import { useEffect, useState } from "react";
import { Switch } from "@/components/liquid-glass/controls/Switch";
import { GlassButton } from "@/components/liquid-glass/glass-button";
import { GlassInput } from "@/components/liquid-glass/glass-input";
import { GlassTabs } from "@/components/liquid-glass/glass-tabs";
import { api } from "../lib/api";
import { useAppStore } from "../store/useAppStore";
import type { AppConfig } from "../types";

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

  const [deviceName, setDeviceName] = useState("");
  const [proxyUrl, setProxyUrl] = useState("");
  const [systemProxy, setSystemProxy] = useState<string | null>(null);
  const [sgdbKey, setSgdbKey] = useState("");
  const [appVersion, setAppVersion] = useState("1.0.1");

  const refreshSystemProxy = () => {
    api
      .getSystemProxy()
      .then(setSystemProxy)
      .catch(() => setSystemProxy(null));
  };

  useEffect(() => {
    api
      .getAppInfo()
      .then((info) => setAppVersion(info.version))
      .catch(() => {});
    refreshSystemProxy();
  }, []);

  useEffect(() => {
    if (config) {
      setDeviceName(config.device_name);
      setProxyUrl(config.manual_proxy_url ?? "");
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
            <div className="flex items-center justify-between px-4 py-3">
              <span className="text-[14px]">自动读取 Windows 系统代理</span>
              <Switch
                size="sm"
                color="#30D158"
                label=""
                checked={config.use_system_proxy}
                onChange={(v) => {
                  void patchConfig({ use_system_proxy: v });
                  if (v) refreshSystemProxy();
                }}
              />
            </div>

            {config.use_system_proxy ? (
              <div className="flex items-center justify-between gap-4 px-4 py-3">
                <span className="shrink-0 text-[14px]">读取到的系统代理</span>
                <div className="flex items-center gap-2">
                  <span
                    className={`tabular rounded-lg px-2.5 py-1 text-[12px] font-medium ${
                      systemProxy
                        ? "bg-[var(--success)]/12 text-[var(--success)]"
                        : "bg-[var(--glass-input)] text-[var(--text-secondary)]"
                    }`}
                  >
                    {systemProxy ?? "未检测到系统代理（当前直连）"}
                  </span>
                  <GlassButton
                    size="sm"
                    material="clear"
                    onClick={refreshSystemProxy}
                    icon={<RefreshCw />}
                    title="重新检测系统代理"
                    aria-label="重新检测系统代理"
                  />
                </div>
              </div>
            ) : (
              <div className="flex items-center justify-between gap-4 px-4 py-3">
                <span className="shrink-0 text-[14px]">手动代理地址</span>
                <GlassInput
                  size="sm"
                  value={proxyUrl}
                  onValueChange={setProxyUrl}
                  onBlur={() =>
                    void patchConfig({ manual_proxy_url: proxyUrl.trim() || null })
                  }
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      void patchConfig({ manual_proxy_url: proxyUrl.trim() || null });
                      showToast("success", "手动代理已保存");
                    }
                  }}
                  placeholder="http://127.0.0.1:7897"
                  clearLabel="清空代理地址"
                  aria-label="手动代理地址"
                  className="w-60"
                />
              </div>
            )}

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

        {/* About */}
        <section>
          <div className="mb-2 px-1 text-[12px] font-medium text-[var(--text-secondary)]">
            关于
          </div>
          <div className="glass-card rounded-2xl">
            <div className="flex items-center justify-between px-4 py-3">
              <span className="text-[14px]">当前版本</span>
              <span className="tabular rounded-full bg-[var(--glass-input)] px-3 py-0.5 text-[12px] font-medium text-[var(--text-secondary)]">
                V{appVersion}
              </span>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
