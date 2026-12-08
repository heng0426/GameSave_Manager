import { disable as disableAutostart, enable as enableAutostart } from "@tauri-apps/plugin-autostart";
import { open } from "@tauri-apps/plugin-dialog";
import { FolderOpen, Loader2, LogOut, RefreshCw } from "lucide-react";
import { useEffect, useState } from "react";
import { api } from "../lib/api";
import { useAppStore } from "../store/useAppStore";
import type { AppConfig } from "../types";

function ToggleSwitch({
  checked,
  onChange,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${
        checked ? "bg-[var(--success)]" : "bg-[var(--glass-input)]"
      }`}
    >
      <span
        className={`absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white shadow-sm transition-transform ${
          checked ? "translate-x-5" : "translate-x-0"
        }`}
      />
    </button>
  );
}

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
              <div className="flex rounded-full bg-[var(--glass-input)] p-0.5 text-[12px]">
                {(
                  [
                    ["system", "跟随系统"],
                    ["light", "浅色"],
                    ["dark", "深色"],
                  ] as const
                ).map(([val, label]) => (
                  <button
                    key={val}
                    onClick={() => void patchConfig({ theme: val })}
                    className={`rounded-full px-3 py-1 font-medium transition-all ${
                      config.theme === val
                        ? "bg-[var(--glass-elevated)] text-[var(--text-primary)] shadow-sm"
                        : "text-[var(--text-secondary)]"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between gap-4 px-4 py-3">
              <span className="text-[14px] shrink-0">本机名称</span>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={deviceName}
                  onChange={(e) => setDeviceName(e.target.value)}
                  onBlur={() =>
                    deviceName.trim() &&
                    deviceName !== config.device_name &&
                    void patchConfig({ device_name: deviceName.trim() })
                  }
                  className="ios-input h-8 w-44 rounded-lg px-2.5 text-right text-[13px]"
                />
              </div>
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
              <button
                onClick={() => void handlePickVault()}
                disabled={busyAction === "vault"}
                className="ios-btn-glass flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-3 text-[12px] font-medium"
              >
                {busyAction === "vault" ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <FolderOpen className="h-3.5 w-3.5" />
                )}
                <span>更换并迁移</span>
              </button>
            </div>

            <div className="flex items-center justify-between px-4 py-3">
              <span className="text-[14px]">单游戏非星标快照上限</span>
              <div className="flex items-center gap-2">
                {[5, 10, 20, 50].map((n) => (
                  <button
                    key={n}
                    onClick={() => void patchConfig({ retention_count: n })}
                    className={`tabular rounded-lg px-2.5 py-1 text-[12px] font-medium ${
                      config.retention_count === n
                        ? "bg-[var(--accent)] text-white"
                        : "bg-[var(--glass-input)] text-[var(--text-secondary)]"
                    }`}
                  >
                    {n}
                  </button>
                ))}
              </div>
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
              <ToggleSwitch
                checked={config.auto_backup_on_exit}
                onChange={(v) => void patchConfig({ auto_backup_on_exit: v })}
              />
            </div>

            <div className="flex items-center justify-between px-4 py-3">
              <span className="text-[14px]">备份后自动上传 GitHub</span>
              <ToggleSwitch
                checked={config.auto_push_on_backup}
                onChange={(v) => void patchConfig({ auto_push_on_backup: v })}
              />
            </div>

            <div className="flex items-center justify-between px-4 py-3">
              <span className="text-[14px]">关闭窗口最小化到托盘</span>
              <ToggleSwitch
                checked={config.minimize_to_tray}
                onChange={(v) => void patchConfig({ minimize_to_tray: v })}
              />
            </div>

            <div className="flex items-center justify-between px-4 py-3">
              <span className="text-[14px]">开机静默自启到托盘</span>
              <ToggleSwitch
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
              <ToggleSwitch
                checked={config.use_system_proxy}
                onChange={(v) => {
                  void patchConfig({ use_system_proxy: v });
                  if (v) refreshSystemProxy();
                }}
              />
            </div>

            {config.use_system_proxy ? (
              <div className="flex items-center justify-between gap-4 px-4 py-3">
                <span className="text-[14px] shrink-0">读取到的系统代理</span>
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
                  <button
                    onClick={refreshSystemProxy}
                    title="重新检测系统代理"
                    className="ios-btn-glass flex h-7 w-7 items-center justify-center rounded-lg"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex items-center justify-between gap-4 px-4 py-3">
                <span className="text-[14px] shrink-0">手动代理地址</span>
                <input
                  type="text"
                  value={proxyUrl}
                  onChange={(e) => setProxyUrl(e.target.value)}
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
                  className="ios-input h-8 w-56 rounded-lg px-2.5 text-right text-[13px]"
                />
              </div>
            )}

            <div className="flex items-center justify-between gap-4 px-4 py-3">
              <span className="text-[14px] shrink-0">SteamGridDB Key（可选）</span>
              <input
                type="password"
                value={sgdbKey}
                onChange={(e) => setSgdbKey(e.target.value)}
                onBlur={() =>
                  void patchConfig({ steamgriddb_api_key: sgdbKey.trim() || null })
                }
                placeholder="补全非 Steam 封面"
                className="ios-input h-8 w-56 rounded-lg px-2.5 text-right text-[13px]"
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
              <button
                onClick={() => void updateManifest()}
                disabled={busyAction === "manifest"}
                className="ios-btn-glass flex h-8 items-center gap-1.5 rounded-lg px-3 text-[12px] font-medium"
              >
                {busyAction === "manifest" ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <RefreshCw className="h-3.5 w-3.5" />
                )}
                <span>在线更新</span>
              </button>
            </div>

            {githubStatus?.connected && (
              <div className="flex items-center justify-between px-4 py-3">
                <div>
                  <div className="text-[14px]">GitHub 账号</div>
                  <div className="text-[12px] text-[var(--text-secondary)]">
                    @{githubStatus.username} / {githubStatus.repo_name}
                  </div>
                </div>
                <button
                  onClick={() => void handleDisconnectGitHub()}
                  className="flex h-8 items-center gap-1.5 rounded-lg bg-[var(--danger)]/12 px-3 text-[12px] font-medium text-[var(--danger)] hover:bg-[var(--danger)]/20"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span>断开</span>
                </button>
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
