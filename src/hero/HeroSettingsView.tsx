import {
  disable as disableAutostart,
  enable as enableAutostart,
} from "@tauri-apps/plugin-autostart";
import { open } from "@tauri-apps/plugin-dialog";
import {
  Ban,
  Download,
  ExternalLink,
  FolderOpen,
  Globe,
  Layers,
  LogOut,
  Monitor,
  Moon,
  RefreshCw,
  SlidersHorizontal,
  Sparkles,
  Sun,
} from "lucide-react";
import { useEffect, useState } from "react";
import {
  Button,
  Card,
  Chip,
  Description,
  Input,
  Label,
  Radio,
  RadioGroup,
  Separator,
  Surface,
  Switch,
  Tabs,
  TextField,
  Tooltip,
} from "@heroui/react";
import { api } from "../lib/api";
import { useAppStore } from "../store/useAppStore";
import type { AppConfig, ProxyMode, UiStyle } from "../types";

const RETENTION_OPTIONS = ["5", "10", "20", "50"] as const;

function SettingSwitchRow({
  label,
  description,
  checked,
  onChange,
}: {
  label: string;
  description: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-4 py-2.5 first:pt-0 last:pb-0">
      <div className="min-w-0 space-y-0.5">
        <div className="text-[13px] font-medium text-foreground">{label}</div>
        <div className="text-xs text-muted">{description}</div>
      </div>
      <Switch
        size="sm"
        aria-label={label}
        isSelected={checked}
        onChange={onChange}
        className="shrink-0"
      >
        <Switch.Content>
          <Switch.Control>
            <Switch.Thumb />
          </Switch.Control>
        </Switch.Content>
      </Switch>
    </div>
  );
}

export function HeroSettingsView() {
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

  const refreshSystemProxy = async (notifyUser = false) => {
    setScanningProxy(true);
    try {
      const detected = await api.getSystemProxy();
      setSystemProxy(detected);
      if (notifyUser) {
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
    const selected = await open({
      directory: true,
      multiple: false,
      title: "选择新的备份库目录",
    });
    if (typeof selected === "string" && selected !== config.vault_path) {
      await setVaultPath(selected, true);
    }
  };

  const handleOpenVaultDir = async () => {
    try {
      await api.openInExplorer(config.vault_path);
    } catch (e) {
      showToast("error", String(e));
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

  const handleSaveProxy = async (
    nextMode: ProxyMode,
    nextUrl: string,
    notifyUser = false
  ) => {
    if (nextMode === "custom" && !nextUrl.trim()) {
      showToast("error", "请输入代理地址，或切换为系统代理 / 直连");
      return;
    }
    try {
      await saveConfig({
        ...config,
        proxy: { mode: nextMode, url: nextUrl.trim() },
      });
      if (notifyUser) showToast("success", "网络代理已保存");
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

  const commitDeviceName = () => {
    const trimmed = deviceName.trim();
    if (trimmed && trimmed !== config.device_name) {
      void patchConfig({ device_name: trimmed });
    }
  };

  return (
    <div className="space-y-5">
      {/* Section 1: Appearance & UI Theme Style Switcher */}
      <Card className="p-5">
        <Card.Header className="min-h-7">
          <Card.Title className="text-[15px]">外观与界面风格</Card.Title>
        </Card.Header>

        <Card.Content className="space-y-4 pt-2">
          <RadioGroup
            aria-label="界面风格"
            variant="secondary"
            value={uiStyle}
            onChange={(val) => {
              if (val === "heroui" || val === "glass") {
                void setUiStyle(val as UiStyle);
              }
            }}
            className="gap-2.5"
          >
            <Label className="text-xs text-muted">界面主题风格（一键实时切换）</Label>
            <div className="grid grid-cols-2 gap-3">
              <Radio value="heroui" className="group h-full w-full">
                <Radio.Content className="relative flex h-full w-full cursor-pointer items-start gap-3 rounded-2xl border border-border bg-surface-secondary/70 p-4 transition-all data-[hovered=true]:bg-surface-secondary data-[selected=true]:border-accent data-[selected=true]:bg-accent-soft/65 group-data-[selected=true]:border-accent group-data-[selected=true]:bg-accent-soft/65">
                  <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent">
                    <Sparkles className="size-4" />
                  </div>
                  <div className="min-w-0 flex-1 pr-6">
                    <div className="text-[13.5px] font-semibold text-foreground">
                      HeroUI 现代控制台
                    </div>
                    <Description className="mt-0.5 text-xs">
                      三层中性表面与主从双栏控制台，高频备份恢复一步直达
                    </Description>
                  </div>
                  <Radio.Control className="absolute top-3.5 right-3.5 border border-field-border-hover/70">
                    <Radio.Indicator />
                  </Radio.Control>
                </Radio.Content>
              </Radio>

              <Radio value="glass" className="group h-full w-full">
                <Radio.Content className="relative flex h-full w-full cursor-pointer items-start gap-3 rounded-2xl border border-border bg-surface-secondary/70 p-4 transition-all data-[hovered=true]:bg-surface-secondary data-[selected=true]:border-accent data-[selected=true]:bg-accent-soft/65 group-data-[selected=true]:border-accent group-data-[selected=true]:bg-accent-soft/65">
                  <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-default text-foreground">
                    <Layers className="size-4" />
                  </div>
                  <div className="min-w-0 flex-1 pr-6">
                    <div className="text-[13.5px] font-semibold text-foreground">
                      液态玻璃（经典版）
                    </div>
                    <Description className="mt-0.5 text-xs">
                      保留海报封面墙、时光机抽屉与 WebGL 折射质感
                    </Description>
                  </div>
                  <Radio.Control className="absolute top-3.5 right-3.5 border border-field-border-hover/70">
                    <Radio.Indicator />
                  </Radio.Control>
                </Radio.Content>
              </Radio>
            </div>
          </RadioGroup>

          <Separator />

          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-[13px] font-medium text-foreground">深浅主题模式</span>
            <Tabs
              selectedKey={config.theme}
              onSelectionChange={(key) => {
                if (key === "system" || key === "light" || key === "dark") {
                  void patchConfig({ theme: key });
                }
              }}
              className="w-auto"
            >
              <Tabs.ListContainer>
                <Tabs.List aria-label="深浅主题模式" className="p-0.5">
                  <Tabs.Tab id="system" className="h-8 gap-1.5 px-3 text-xs">
                    <Monitor className="size-3.5" />
                    跟随系统
                    <Tabs.Indicator />
                  </Tabs.Tab>
                  <Tabs.Tab id="light" className="h-8 gap-1.5 px-3 text-xs">
                    <Sun className="size-3.5" />
                    浅色
                    <Tabs.Indicator />
                  </Tabs.Tab>
                  <Tabs.Tab id="dark" className="h-8 gap-1.5 px-3 text-xs">
                    <Moon className="size-3.5" />
                    深色
                    <Tabs.Indicator />
                  </Tabs.Tab>
                </Tabs.List>
              </Tabs.ListContainer>
            </Tabs>
          </div>
        </Card.Content>
      </Card>

      {/* Main 7:5 Operational Settings Grid */}
      <div className="grid grid-cols-12 items-start gap-5">
        {/* Left 7 cols: Vault + Network & Services */}
        <div className="col-span-7 space-y-5">
          {/* Storage & Device */}
          <Card className="p-5">
            <Card.Header className="min-h-7">
              <Card.Title className="text-[15px]">本地存储库与设备</Card.Title>
            </Card.Header>

            <Card.Content className="space-y-4 pt-2">
              <TextField
                fullWidth
                variant="secondary"
                value={deviceName}
                onChange={setDeviceName}
              >
                <Label className="text-xs text-muted">本机设备标识（记录于快照元信息）</Label>
                <Input
                  variant="secondary"
                  onBlur={commitDeviceName}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") commitDeviceName();
                  }}
                  className="h-9 text-[13px]"
                />
              </TextField>

              <div className="space-y-1.5">
                <span className="text-xs text-muted">Vault 存储目录</span>
                <Surface
                  variant="secondary"
                  className="flex items-center justify-between gap-2 rounded-xl px-3 py-2"
                >
                  <Tooltip>
                    <Tooltip.Trigger className="min-w-0 flex-1 truncate font-mono text-[12px] text-foreground">
                      {config.vault_path}
                    </Tooltip.Trigger>
                    <Tooltip.Content>{config.vault_path}</Tooltip.Content>
                  </Tooltip>

                  <div className="flex shrink-0 items-center gap-1.5">
                    <Tooltip>
                      <Button
                        isIconOnly
                        size="sm"
                        variant="ghost"
                        aria-label="打开 Vault 目录"
                        onPress={() => void handleOpenVaultDir()}
                        className="size-7 min-w-7 text-muted hover:text-foreground [&_svg]:size-3.5"
                      >
                        <ExternalLink />
                      </Button>
                      <Tooltip.Content>在资源管理器打开</Tooltip.Content>
                    </Tooltip>

                    <Button
                      size="sm"
                      variant="secondary"
                      isPending={busyAction === "vault"}
                      onPress={() => void handlePickVault()}
                      className="[&_svg]:size-3.5"
                    >
                      <FolderOpen />
                      {busyAction === "vault" ? "迁移中..." : "更换并迁移"}
                    </Button>
                  </div>
                </Surface>
              </div>

              <Separator />

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="text-[13px] font-medium text-foreground">
                    单游戏非星标快照保留上限
                  </div>
                  <div className="text-xs text-muted">
                    超出后自动清理最旧的非星标快照，星标节点永久保留
                  </div>
                </div>
                <Tabs
                  selectedKey={String(config.retention_count)}
                  onSelectionChange={(key) => {
                    if (typeof key === "string") {
                      void patchConfig({ retention_count: Number(key) });
                    }
                  }}
                  className="w-auto"
                >
                  <Tabs.ListContainer>
                    <Tabs.List aria-label="快照保留上限" className="p-0.5">
                      {RETENTION_OPTIONS.map((v) => (
                        <Tabs.Tab
                          key={v}
                          id={v}
                          className="h-7 px-3 font-mono text-xs tabular-nums"
                        >
                          {v}
                          <Tabs.Indicator />
                        </Tabs.Tab>
                      ))}
                    </Tabs.List>
                  </Tabs.ListContainer>
                </Tabs>
              </div>
            </Card.Content>
          </Card>

          {/* Network Proxy, Covers, Manifest & Account */}
          <Card className="p-5">
            <Card.Header className="min-h-7">
              <Card.Title className="text-[15px]">网络代理与数据服务</Card.Title>
            </Card.Header>

            <Card.Content className="space-y-4 pt-2">
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[13px] font-medium text-foreground">网络代理</span>
                  <Tabs
                    selectedKey={proxyMode}
                    onSelectionChange={(key) => {
                      if (key === "system" || key === "custom" || key === "direct") {
                        setProxyMode(key);
                        if (key === "custom") {
                          const seed = proxyUrl.trim() || systemProxy || "";
                          setProxyUrl(seed);
                          if (seed) void handleSaveProxy("custom", seed, false);
                        } else {
                          void handleSaveProxy(key, proxyUrl, false);
                          if (key === "system") void refreshSystemProxy(false);
                        }
                      }
                    }}
                    className="w-auto"
                  >
                    <Tabs.ListContainer>
                      <Tabs.List aria-label="网络代理模式" className="p-0.5">
                        <Tabs.Tab id="system" className="h-8 gap-1.5 px-3 text-xs">
                          <Globe className="size-3.5" />
                          系统代理
                          <Tabs.Indicator />
                        </Tabs.Tab>
                        <Tabs.Tab id="custom" className="h-8 gap-1.5 px-3 text-xs">
                          <SlidersHorizontal className="size-3.5" />
                          自定义
                          <Tabs.Indicator />
                        </Tabs.Tab>
                        <Tabs.Tab id="direct" className="h-8 gap-1.5 px-3 text-xs">
                          <Ban className="size-3.5" />
                          直连
                          <Tabs.Indicator />
                        </Tabs.Tab>
                      </Tabs.List>
                    </Tabs.ListContainer>
                  </Tabs>
                </div>

                {proxyMode !== "direct" && (
                  <div className="flex items-center gap-2">
                    <Input
                      variant="secondary"
                      value={proxyMode === "system" ? (systemProxy ?? "") : proxyUrl}
                      onChange={(e) => {
                        if (proxyMode === "system") setProxyMode("custom");
                        setProxyUrl(e.target.value);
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
                      className="h-9 flex-1 font-mono text-[12.5px]"
                    />
                    {proxyMode === "custom" && (
                      <Button
                        size="sm"
                        variant="primary"
                        onPress={() => void handleSaveProxy("custom", proxyUrl, true)}
                        className="h-9 shrink-0"
                      >
                        保存
                      </Button>
                    )}
                    <Button
                      size="sm"
                      variant="secondary"
                      isDisabled={scanningProxy}
                      onPress={async () => {
                        const detected = await refreshSystemProxy(true);
                        if (detected && proxyMode === "custom" && !proxyUrl.trim()) {
                          setProxyUrl(detected);
                        }
                      }}
                      className="h-9 shrink-0 [&_svg]:size-3.5"
                    >
                      <RefreshCw className={scanningProxy ? "animate-spin" : undefined} />
                      扫描
                    </Button>
                  </div>
                )}
              </div>

              <Separator />

              <TextField
                fullWidth
                variant="secondary"
                value={sgdbKey}
                onChange={setSgdbKey}
              >
                <Label className="text-xs text-muted">
                  SteamGridDB API Key（可选，用于补全非 Steam 游戏封面）
                </Label>
                <Input
                  variant="secondary"
                  type="password"
                  placeholder="留空则默认使用 Steam CDN"
                  onBlur={() =>
                    void patchConfig({ steamgriddb_api_key: sgdbKey.trim() || null })
                  }
                  className="h-9 font-mono text-[12.5px]"
                />
              </TextField>

              <Separator />

              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0 space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span className="text-[13px] font-medium text-foreground">
                      Ludusavi 游戏规则库
                    </span>
                    {manifestStats && (
                      <Chip
                        size="sm"
                        variant="soft"
                        color="default"
                        className="font-mono tabular-nums"
                      >
                        {manifestStats.game_count.toLocaleString()} 款
                      </Chip>
                    )}
                  </div>
                  <div className="text-xs text-muted">
                    用于自动识别各平台单机游戏存档路径与注册表键
                  </div>
                </div>
                <Button
                  size="sm"
                  variant="secondary"
                  isPending={busyAction === "manifest"}
                  onPress={() => void updateManifest()}
                  className="shrink-0 [&_svg]:size-3.5"
                >
                  <RefreshCw />
                  {busyAction === "manifest" ? "更新中..." : "在线更新"}
                </Button>
              </div>

              {githubStatus?.connected && (
                <>
                  <Separator />
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0 space-y-0.5">
                      <div className="text-[13px] font-medium text-foreground">
                        已绑定 GitHub 账号
                      </div>
                      <div className="truncate font-mono text-xs text-muted">
                        @{githubStatus.username} / {githubStatus.repo_name}
                      </div>
                    </div>
                    <Button
                      size="sm"
                      variant="danger-soft"
                      onPress={() => void handleDisconnectGitHub()}
                      className="shrink-0 [&_svg]:size-3.5"
                    >
                      <LogOut />
                      断开连接
                    </Button>
                  </div>
                </>
              )}
            </Card.Content>
          </Card>
        </div>

        {/* Right 5 cols: Automation + Updates */}
        <div className="col-span-5 space-y-5">
          <Card className="p-5">
            <Card.Header className="min-h-7">
              <Card.Title className="text-[15px]">自动化与后台守护</Card.Title>
            </Card.Header>
            <Card.Content className="divide-y divide-separator pt-2">
              <SettingSwitchRow
                label="退出游戏后自动本地备份"
                description="监测游戏进程退出并防抖 3 秒自动创建快照"
                checked={config.auto_backup_on_exit}
                onChange={(v) => void patchConfig({ auto_backup_on_exit: v })}
              />
              <SettingSwitchRow
                label="备份后自动上传 GitHub"
                description="完成本地快照后自动推送至私有云仓库"
                checked={config.auto_push_on_backup}
                onChange={(v) => void patchConfig({ auto_push_on_backup: v })}
              />
              <SettingSwitchRow
                label="关闭窗口最小化到托盘"
                description="常驻系统托盘以持续守护游戏退出备份"
                checked={config.minimize_to_tray}
                onChange={(v) => void patchConfig({ minimize_to_tray: v })}
              />
              <SettingSwitchRow
                label="开机静默自启到托盘"
                description="登录 Windows 后以 --silent 无感启动"
                checked={config.launch_at_startup}
                onChange={(v) => void handleToggleAutostart(v)}
              />
            </Card.Content>
          </Card>

          <Card className="p-5">
            <Card.Header className="min-h-8 flex-row items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2">
                <Card.Title className="shrink-0 text-[15px]">
                  GameSave <span className="font-mono text-accent">V{appVersion}</span>
                </Card.Title>
                {updateStatus?.latestWindows ? (
                  <Chip size="sm" variant="soft" color="accent" className="shrink-0">
                    {updateStatus.phase === "downloading"
                      ? `下载中 ${updateStatus.percent}%`
                      : updateStatus.phase === "verifying"
                        ? "校验中…"
                        : updateStatus.phase === "ready_to_install"
                          ? "待重启"
                          : `新版 V${updateStatus.latestWindows.version}`}
                  </Chip>
                ) : updateStatus?.phase === "up_to_date" && !updateStatus.error ? (
                  <Chip size="sm" variant="soft" color="success" className="shrink-0">
                    已是最新
                  </Chip>
                ) : null}
              </div>

              {updateStatus?.latestWindows &&
              (!updateStatus.skipped ||
                updateStatus.phase === "downloading" ||
                updateStatus.phase === "verifying" ||
                updateStatus.phase === "ready_to_install") ? (
                <Button
                  size="sm"
                  variant="primary"
                  onPress={() => setUpdateDialogOpen(true)}
                  className="shrink-0 [&_svg]:size-3.5"
                >
                  <Download />
                  {updateStatus.phase === "ready_to_install" ? "重启更新" : "查看更新"}
                </Button>
              ) : (
                <Button
                  size="sm"
                  variant="secondary"
                  isDisabled={updateStatus?.phase === "checking"}
                  onPress={() => void handleCheckUpdate()}
                  className="shrink-0 [&_svg]:size-3.5"
                >
                  <RefreshCw
                    className={
                      updateStatus?.phase === "checking" ? "animate-spin" : undefined
                    }
                  />
                  {updateStatus?.phase === "checking" ? "检查中" : "检查更新"}
                </Button>
              )}
            </Card.Header>

            <Separator className="my-3" />

            <Card.Content>
              <SettingSwitchRow
                label="启动时自动检查更新"
                description="后台静默检查 GitHub Release，发现新版仅轻提示"
                checked={config.update?.autoCheck ?? true}
                onChange={(v) => void handleToggleAutoCheck(v)}
              />
            </Card.Content>
          </Card>
        </div>
      </div>
    </div>
  );
}
