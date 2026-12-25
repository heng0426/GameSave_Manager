import { Archive, Cloud, LayoutGrid, Loader2, RefreshCw, Settings } from "lucide-react";
import { GlassButton } from "@/components/liquid-glass/glass-button";
import { GlassTabs } from "@/components/liquid-glass/glass-tabs";
import { type NavTab, useAppStore } from "../store/useAppStore";

export function Sidebar() {
  const activeTab = useAppStore((s) => s.activeTab);
  const setActiveTab = useAppStore((s) => s.setActiveTab);
  const games = useAppStore((s) => s.games);
  const syncBySlug = useAppStore((s) => s.syncBySlug);
  const busyAction = useAppStore((s) => s.busyAction);
  const batchBackupAll = useAppStore((s) => s.batchBackupAll);
  const syncAll = useAppStore((s) => s.syncAll);
  const updateStatus = useAppStore((s) => s.updateStatus);
  const hasUpdateBadge = Boolean(
    updateStatus?.latestWindows &&
      (!updateStatus.skipped || updateStatus.phase === "ready_to_install")
  );

  const conflictCount = Object.values(syncBySlug).filter((s) => s.state === "conflict").length;
  const pendingCount = Object.values(syncBySlug).filter(
    (s) => s.state !== "synced" && s.state !== "conflict"
  ).length;

  const renderNavLabel = (label: string, badge?: number, alert?: boolean, dot?: boolean) => (
    <span className="flex w-full items-center justify-between gap-2">
      <span>{label}</span>
      {badge !== undefined ? (
        <span
          className={`tabular flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[11px] font-semibold ${
            alert
              ? "bg-[var(--danger)] text-white"
              : "bg-black/[0.08] text-current dark:bg-white/[0.12]"
          }`}
        >
          {badge}
        </span>
      ) : dot ? (
        <span className="h-2 w-2 rounded-full bg-rose-500" />
      ) : null}
    </span>
  );

  const isBatchBackingUp = busyAction === "batch_backup";
  const isSyncingAll = busyAction === "sync_all";

  return (
    <aside className="glass-sidebar flex w-[212px] shrink-0 flex-col justify-between p-3">
      <nav aria-label="主导航">
        <GlassTabs<NavTab>
          aria-label="主导航"
          orientation="vertical"
          size="lg"
          value={activeTab}
          onValueChange={setActiveTab}
          highlightClassName="bg-white dark:bg-[#232A38]"
          className="w-full [&_[role=radio]]:justify-start [&_[role=radio]>span:last-child]:flex-1"
          options={[
            {
              value: "library",
              icon: <LayoutGrid />,
              label: renderNavLabel("游戏库", games.length || undefined),
            },
            {
              value: "sync",
              icon: <Cloud />,
              label: renderNavLabel(
                "云端同步",
                conflictCount > 0 ? conflictCount : pendingCount > 0 ? pendingCount : undefined,
                conflictCount > 0
              ),
            },
            {
              value: "settings",
              icon: <Settings />,
              label: renderNavLabel("设置", undefined, false, hasUpdateBadge),
            },
          ]}
        />
      </nav>

      <div className="flex flex-col gap-2 border-t border-[var(--glass-border)] pt-3">
        <GlassButton
          size="md"
          material="tinted"
          onClick={() => void batchBackupAll()}
          disabled={busyAction !== null}
          icon={isBatchBackingUp ? <Loader2 className="animate-spin" /> : <Archive />}
          iconPosition="start"
          className="w-full bg-[#007AFF] text-white dark:bg-[#0A84FF]"
        >
          {isBatchBackingUp ? "备份中..." : "全量备份"}
        </GlassButton>

        <GlassButton
          size="md"
          material="clear"
          onClick={() => void syncAll()}
          disabled={busyAction !== null}
          icon={
            isSyncingAll ? (
              <Loader2 className="animate-spin text-[#007AFF] dark:text-[#0A84FF]" />
            ) : (
              <RefreshCw />
            )
          }
          iconPosition="start"
          className="w-full"
        >
          {isSyncingAll ? "同步中..." : "云端同步"}
        </GlassButton>
      </div>
    </aside>
  );
}
