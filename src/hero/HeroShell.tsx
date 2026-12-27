import { getCurrentWindow } from "@tauri-apps/api/window";
import {
  Archive,
  ArrowDownToLine,
  Cloud,
  Copy,
  HardDrive,
  Loader2,
  Minus,
  RefreshCw,
  Settings,
  Square,
  X,
} from "lucide-react";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Button, Chip, Meter, Surface, Tabs, Toast, Tooltip } from "@heroui/react";
import appIconUrl from "../../src-tauri/icons/128x128.png";
import { api, formatBytes } from "../lib/api";
import { type NavTab, useAppStore } from "../store/useAppStore";
import { HeroAddCustomGameModal } from "./HeroAddCustomGameModal";
import { HeroAppUpdateDialog } from "./HeroAppUpdateDialog";
import { HeroConflictModal } from "./HeroConflictModal";
import { HeroLibraryView } from "./HeroLibraryView";
import { HeroSettingsView } from "./HeroSettingsView";
import { HeroSyncView } from "./HeroSyncView";
import { HeroVaultOnboardingModal } from "./HeroVaultOnboardingModal";

const NAV_ITEMS: Array<{
  id: NavTab;
  label: string;
  pageTitle: string;
  icon: ReactNode;
}> = [
  {
    id: "library",
    label: "游戏存档",
    pageTitle: "游戏存档控制台",
    icon: <HardDrive className="size-4" />,
  },
  {
    id: "sync",
    label: "云端同步",
    pageTitle: "GitHub 云端同步",
    icon: <Cloud className="size-4" />,
  },
  {
    id: "settings",
    label: "应用设置",
    pageTitle: "应用设置",
    icon: <Settings className="size-4" />,
  },
];

const SOURCE_TABS = [
  { id: "all", label: "全部" },
  { id: "steam", label: "Steam" },
  { id: "standalone", label: "独立" },
  { id: "custom", label: "自定义" },
] as const;

export function HeroShell() {
  const activeTab = useAppStore((s) => s.activeTab);
  const setActiveTab = useAppStore((s) => s.setActiveTab);
  const sourceFilter = useAppStore((s) => s.sourceFilter);
  const setSourceFilter = useAppStore((s) => s.setSourceFilter);
  const games = useAppStore((s) => s.games);
  const snapshotsBySlug = useAppStore((s) => s.snapshotsBySlug);
  const syncBySlug = useAppStore((s) => s.syncBySlug);
  const githubStatus = useAppStore((s) => s.githubStatus);
  const minimizeToTray = useAppStore((s) => s.config?.minimize_to_tray ?? false);
  const busyAction = useAppStore((s) => s.busyAction);
  const batchBackupAll = useAppStore((s) => s.batchBackupAll);
  const syncAll = useAppStore((s) => s.syncAll);
  const updateStatus = useAppStore((s) => s.updateStatus);
  const updateDialogOpen = useAppStore((s) => s.updateDialogOpen);
  const setUpdateStatus = useAppStore((s) => s.setUpdateStatus);
  const setUpdateDialogOpen = useAppStore((s) => s.setUpdateDialogOpen);
  const showToast = useAppStore((s) => s.showToast);

  const [version, setVersion] = useState("1.3.0");
  const [maximized, setMaximized] = useState(false);

  const win = useMemo(
    () =>
      typeof window !== "undefined" && "__TAURI_INTERNALS__" in window
        ? getCurrentWindow()
        : null,
    []
  );

  useEffect(() => {
    api
      .getAppInfo()
      .then((info) => setVersion(info.version))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!win) return;
    void win.isMaximized().then(setMaximized).catch(() => {});
    let unlisten: (() => void) | undefined;
    void win
      .onResized(() => {
        void win.isMaximized().then(setMaximized).catch(() => {});
      })
      .then((fn) => {
        unlisten = fn;
      });
    return () => {
      unlisten?.();
    };
  }, [win]);

  const handleClose = () => {
    if (!win) return;
    if (minimizeToTray) {
      void win.hide();
    } else {
      void win.close();
    }
  };

  const currentNav = NAV_ITEMS.find((item) => item.id === activeTab) ?? NAV_ITEMS[0];

  const hasUpdateBadge = Boolean(
    updateStatus?.latestWindows &&
      (!updateStatus.skipped || updateStatus.phase === "ready_to_install")
  );

  const syncSummaryList = Object.values(syncBySlug);
  const conflictCount = syncSummaryList.filter((s) => s.state === "conflict").length;
  const pendingCount = syncSummaryList.filter(
    (s) => s.state !== "synced" && s.state !== "conflict"
  ).length;

  const { backedUpCount, totalSnapshots, totalZipBytes } = useMemo(() => {
    let backed = 0;
    let snaps = 0;
    let zipBytes = 0;
    const detectedSlugs = new Set(games.map((g) => g.slug));
    for (const [slug, list] of Object.entries(snapshotsBySlug)) {
      if (list.length > 0 && detectedSlugs.has(slug)) {
        backed += 1;
      }
      snaps += list.length;
      for (const item of list) {
        zipBytes += item.zip_bytes;
      }
    }
    return { backedUpCount: backed, totalSnapshots: snaps, totalZipBytes: zipBytes };
  }, [games, snapshotsBySlug]);

  const coveragePct =
    games.length > 0 ? Math.round((backedUpCount / games.length) * 100) : 0;

  const dockStatus = (() => {
    if (conflictCount > 0) {
      return { dot: "bg-danger", text: `${conflictCount} 项同步冲突` };
    }
    if (githubStatus?.connected && githubStatus.repo_exists) {
      if (pendingCount > 0) {
        return { dot: "bg-warning", text: `${pendingCount} 项待云同步` };
      }
      return { dot: "bg-success", text: "GitHub 已同步" };
    }
    if (githubStatus?.connected) {
      return { dot: "bg-warning", text: "待创建私有库" };
    }
    return { dot: "bg-accent", text: "本地 Vault 模式" };
  })();

  const isBatchBackingUp = busyAction === "batch_backup";
  const isSyncingAll = busyAction === "sync_all";

  return (
    <div
      className={`flex h-screen w-screen overflow-hidden bg-background text-foreground ${
        maximized ? "rounded-none border-0" : "rounded-xl border border-border/80"
      }`}
    >
      {/* Left Navigation Sidebar (216px) */}
      <aside className="flex w-[216px] shrink-0 flex-col border-r border-separator bg-surface select-none">
        {/* Brand Header (draggable 48px) */}
        <div
          data-tauri-drag-region
          className="flex h-12 shrink-0 items-center justify-between gap-2 px-4"
        >
          <div data-tauri-drag-region className="flex min-w-0 items-center gap-2.5">
            <img
              src={appIconUrl}
              alt="GameSave"
              draggable={false}
              className="pointer-events-none size-6 shrink-0 object-contain"
            />
            <span
              data-tauri-drag-region
              className="truncate text-[14px] font-semibold tracking-[-0.015em] text-foreground"
            >
              GameSave
            </span>
          </div>
          <span
            data-tauri-drag-region
            className="shrink-0 font-mono text-[10.5px] text-muted tabular-nums"
          >
            V{version}
          </span>
        </div>

        {/* Navigation Links */}
        <nav aria-label="主功能导航" className="flex-1 space-y-1 overflow-y-auto px-2.5 py-2">
          {NAV_ITEMS.map((item) => {
            const active = item.id === activeTab;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`group flex h-9 w-full cursor-pointer items-center justify-between gap-2 rounded-xl px-3 text-[13px] transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-focus ${
                  active
                    ? "bg-accent-soft font-medium text-accent"
                    : "text-foreground/80 hover:bg-default/75 hover:text-foreground"
                }`}
              >
                <span className="flex min-w-0 items-center gap-2.5">
                  <span
                    className={`shrink-0 transition-colors ${
                      active ? "text-accent" : "text-muted group-hover:text-foreground"
                    }`}
                  >
                    {item.icon}
                  </span>
                  <span className="truncate">{item.label}</span>
                </span>

                {item.id === "library" && games.length > 0 && (
                  <Chip
                    size="sm"
                    color="default"
                    variant="soft"
                    className="h-5 px-1.5 font-mono text-[10.5px] tabular-nums"
                  >
                    {games.length}
                  </Chip>
                )}

                {item.id === "sync" && conflictCount > 0 && (
                  <Chip
                    size="sm"
                    color="danger"
                    variant="soft"
                    className="h-5 px-1.5 font-mono text-[10.5px] tabular-nums"
                  >
                    {conflictCount}
                  </Chip>
                )}

                {item.id === "sync" && conflictCount === 0 && pendingCount > 0 && (
                  <Chip
                    size="sm"
                    color="warning"
                    variant="soft"
                    className="h-5 px-1.5 font-mono text-[10.5px] tabular-nums"
                  >
                    {pendingCount}
                  </Chip>
                )}

                {item.id === "settings" && hasUpdateBadge && (
                  <span
                    aria-label="有可用更新"
                    className="size-2 shrink-0 rounded-full bg-danger"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Sidebar Footer: Update Banner + Quick Operations + Live Vault Dock */}
        <div className="shrink-0 space-y-2 border-t border-separator p-2.5">
          {hasUpdateBadge && updateStatus && (
            <button
              type="button"
              onClick={() => setUpdateDialogOpen(true)}
              className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl bg-accent-soft px-3 py-2 text-left text-[12px] font-medium text-accent transition-colors hover:bg-accent-soft-hover"
            >
              <span className="flex min-w-0 items-center gap-1.5 truncate">
                <ArrowDownToLine className="size-3.5 shrink-0" />
                <span className="truncate">
                  {updateStatus.phase === "ready_to_install"
                    ? "重启安装新版本"
                    : updateStatus.latestWindows
                      ? `新版 V${updateStatus.latestWindows.version}`
                      : "有可用更新"}
                </span>
              </span>
            </button>
          )}

          <div className="grid grid-cols-2 gap-1.5">
            <Button
              size="sm"
              variant="primary"
              fullWidth
              isDisabled={busyAction !== null}
              onPress={() => void batchBackupAll()}
              className="px-2 text-[12px] [&_svg]:size-3.5"
            >
              {isBatchBackingUp ? <Loader2 className="animate-spin" /> : <Archive />}
              <span>{isBatchBackingUp ? "备份中" : "全量备份"}</span>
            </Button>

            <Button
              size="sm"
              variant="secondary"
              fullWidth
              isDisabled={busyAction !== null}
              onPress={() => void syncAll()}
              className="px-2 text-[12px] [&_svg]:size-3.5"
            >
              {isSyncingAll ? <Loader2 className="animate-spin" /> : <RefreshCw />}
              <span>{isSyncingAll ? "同步中" : "云同步"}</span>
            </Button>
          </div>

          <Surface variant="secondary" className="space-y-2 rounded-xl px-3 py-2.5">
            <div className="flex items-center justify-between gap-2 text-[11.5px]">
              <span className="flex min-w-0 items-center gap-1.5 font-medium text-foreground">
                <span className={`size-2 shrink-0 rounded-full ${dockStatus.dot}`} />
                <span className="truncate">{dockStatus.text}</span>
              </span>
              <span className="shrink-0 font-mono text-[10.5px] text-muted tabular-nums">
                {totalSnapshots} 档
              </span>
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between text-[10.5px] text-muted">
                <span>
                  保护覆盖 {backedUpCount}/{games.length}
                </span>
                <span className="font-mono tabular-nums">{formatBytes(totalZipBytes)}</span>
              </div>
              <Meter
                aria-label="已备份游戏覆盖率"
                size="sm"
                color={coveragePct >= 80 ? "success" : "accent"}
                value={coveragePct}
                className="block w-full"
              >
                <Meter.Track className="h-1.5 bg-border/80">
                  <Meter.Fill />
                </Meter.Track>
              </Meter>
            </div>
          </Surface>
        </div>
      </aside>

      {/* Right Main Column */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* Slim Draggable Window Header (48px) */}
        <header
          data-tauri-drag-region
          className="flex h-12 shrink-0 items-center justify-between gap-3 border-b border-separator/80 bg-background px-5 select-none"
        >
          <div data-tauri-drag-region className="flex min-w-0 items-center gap-4">
            <h1
              data-tauri-drag-region
              className="truncate text-[15px] font-semibold tracking-[-0.015em] text-foreground"
            >
              {currentNav.pageTitle}
            </h1>

            {activeTab === "library" && (
              <Tabs
                selectedKey={sourceFilter}
                onSelectionChange={(key) => {
                  if (typeof key === "string") setSourceFilter(key);
                }}
                variant="primary"
                className="w-auto"
              >
                <Tabs.ListContainer>
                  <Tabs.List aria-label="游戏来源筛选" className="p-0.5">
                    {SOURCE_TABS.map((tab) => (
                      <Tabs.Tab
                        key={tab.id}
                        id={tab.id}
                        className="h-7 px-3 text-[12px]"
                      >
                        {tab.label}
                        <Tabs.Indicator />
                      </Tabs.Tab>
                    ))}
                  </Tabs.List>
                </Tabs.ListContainer>
              </Tabs>
            )}

            {activeTab === "sync" && githubStatus?.connected && (
              <Chip
                size="sm"
                variant="soft"
                color={githubStatus.repo_exists ? "success" : "warning"}
                className="font-mono text-[11px]"
              >
                {githubStatus.repo_owner}/{githubStatus.repo_name}
              </Chip>
            )}
          </div>

          {/* Native-Feel Window Controls */}
          <div className="flex shrink-0 items-center gap-1">
            <Tooltip>
              <Button
                isIconOnly
                size="sm"
                variant="ghost"
                aria-label="最小化"
                onPress={() => void win?.minimize()}
                className="size-8 rounded-lg text-muted hover:text-foreground [&_svg]:size-3.5"
              >
                <Minus />
              </Button>
              <Tooltip.Content>最小化</Tooltip.Content>
            </Tooltip>

            <Tooltip>
              <Button
                isIconOnly
                size="sm"
                variant="ghost"
                aria-label={maximized ? "还原窗口" : "最大化窗口"}
                onPress={() => void win?.toggleMaximize()}
                className="size-8 rounded-lg text-muted hover:text-foreground [&_svg]:size-3.5"
              >
                {maximized ? <Copy /> : <Square />}
              </Button>
              <Tooltip.Content>{maximized ? "还原" : "最大化"}</Tooltip.Content>
            </Tooltip>

            <Tooltip>
              <Button
                isIconOnly
                size="sm"
                variant="ghost"
                aria-label="关闭窗口"
                onPress={handleClose}
                className="size-8 rounded-lg text-muted hover:bg-danger/15 hover:text-danger [&_svg]:size-3.5"
              >
                <X />
              </Button>
              <Tooltip.Content>{minimizeToTray ? "隐藏至托盘" : "关闭"}</Tooltip.Content>
            </Tooltip>
          </div>
        </header>

        {/* Main Content Viewport */}
        <main
          className={`min-h-0 flex-1 overflow-x-hidden ${
            activeTab === "library"
              ? "overflow-hidden p-4"
              : "scroll-stable overflow-y-auto px-6 py-5"
          }`}
        >
          {activeTab === "library" && <HeroLibraryView />}
          {activeTab === "sync" && (
            <div className="mx-auto max-w-[1140px]">
              <HeroSyncView />
            </div>
          )}
          {activeTab === "settings" && (
            <div className="mx-auto max-w-[1140px]">
              <HeroSettingsView />
            </div>
          )}
        </main>
      </div>

      {/* Modals & Overlays */}
      <HeroConflictModal />
      <HeroAddCustomGameModal />
      <HeroVaultOnboardingModal />
      <HeroAppUpdateDialog
        open={updateDialogOpen}
        status={updateStatus}
        onOpenChange={setUpdateDialogOpen}
        onStartDownload={async () => {
          try {
            await api.startAppUpdateDownload();
          } catch (e) {
            showToast("error", String(e));
          }
        }}
        onCancelDownload={async () => {
          try {
            const st = await api.cancelAppUpdate();
            setUpdateStatus(st);
          } catch (e) {
            showToast("error", String(e));
          }
        }}
        onApplyUpdate={async () => {
          try {
            await api.applyAppUpdate();
          } catch (e) {
            showToast("error", String(e));
          }
        }}
        onSkipVersion={async (ver) => {
          try {
            const st = await api.skipAppUpdateVersion(ver);
            setUpdateStatus(st);
            showToast("info", `已跳过 V${ver}`);
          } catch (e) {
            showToast("error", String(e));
          }
        }}
        onExportManual={async () => {
          try {
            const dest = await api.exportStagedWindowsUpdate();
            showToast("success", `已导出至 ${dest}`);
          } catch (e) {
            showToast("error", String(e));
          }
        }}
        onRelaunchAdmin={async () => {
          try {
            await api.relaunchAsAdmin();
          } catch (e) {
            showToast("error", String(e));
          }
        }}
        onRetryCheck={async () => {
          try {
            const st = await api.checkAppUpdate();
            setUpdateStatus(st);
            if (st.phase === "up_to_date") {
              showToast("info", `当前已是最新版本 V${st.currentVersion}`);
              setUpdateDialogOpen(false);
            }
          } catch (e) {
            showToast("error", String(e));
          }
        }}
      />

      <Toast.Provider placement="bottom end" />
    </div>
  );
}
