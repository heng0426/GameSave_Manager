import { Archive, Cloud, LayoutGrid, Loader2, RefreshCw, Settings } from "lucide-react";
import { type NavTab, useAppStore } from "../store/useAppStore";

export function Sidebar() {
  const activeTab = useAppStore((s) => s.activeTab);
  const setActiveTab = useAppStore((s) => s.setActiveTab);
  const games = useAppStore((s) => s.games);
  const syncBySlug = useAppStore((s) => s.syncBySlug);
  const busyAction = useAppStore((s) => s.busyAction);
  const batchBackupAll = useAppStore((s) => s.batchBackupAll);
  const syncAll = useAppStore((s) => s.syncAll);

  const conflictCount = Object.values(syncBySlug).filter((s) => s.state === "conflict").length;
  const pendingCount = Object.values(syncBySlug).filter(
    (s) => s.state !== "synced" && s.state !== "conflict"
  ).length;

  const navItems: { id: NavTab; label: string; icon: typeof LayoutGrid; badge?: number; alert?: boolean }[] = [
    { id: "library", label: "游戏库", icon: LayoutGrid, badge: games.length || undefined },
    {
      id: "sync",
      label: "云端同步",
      icon: Cloud,
      badge: conflictCount > 0 ? conflictCount : pendingCount > 0 ? pendingCount : undefined,
      alert: conflictCount > 0,
    },
    { id: "settings", label: "设置", icon: Settings },
  ];

  const isBatchBackingUp = busyAction === "batch_backup";
  const isSyncingAll = busyAction === "sync_all";

  return (
    <aside className="glass-sidebar flex w-[212px] shrink-0 flex-col justify-between p-3">
      <nav className="flex flex-col gap-1">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => setActiveTab(item.id)}
              className={`group flex h-10 items-center justify-between rounded-xl px-3 text-[14px] font-medium transition-all ${
                active
                  ? "bg-[var(--accent)] text-white shadow-sm"
                  : "text-[var(--text-primary)] hover:bg-[var(--glass-hover)]"
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Icon className="h-[18px] w-[18px]" />
                <span>{item.label}</span>
              </span>
              {item.badge !== undefined && (
                <span
                  className={`tabular flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[11px] font-semibold ${
                    item.alert
                      ? "bg-[var(--danger)] text-white"
                      : active
                      ? "bg-white/25 text-white"
                      : "bg-[var(--glass-input)] text-[var(--text-secondary)]"
                  }`}
                >
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="flex flex-col gap-2 pt-3 border-t border-[var(--glass-border)]">
        <button
          onClick={() => void batchBackupAll()}
          disabled={busyAction !== null}
          className="ios-btn-primary flex h-9 items-center justify-center gap-2 rounded-xl text-[13px] font-medium disabled:opacity-50"
        >
          {isBatchBackingUp ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Archive className="h-4 w-4" />
          )}
          <span>全量备份</span>
        </button>

        <button
          onClick={() => void syncAll()}
          disabled={busyAction !== null}
          className="ios-btn-glass flex h-9 items-center justify-center gap-2 rounded-xl text-[13px] font-medium disabled:opacity-50"
        >
          {isSyncingAll ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <RefreshCw className="h-4 w-4" />
          )}
          <span>云端同步</span>
        </button>
      </div>
    </aside>
  );
}
