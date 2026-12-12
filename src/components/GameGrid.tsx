import { Archive, Loader2, Plus, RefreshCw } from "lucide-react";
import { useMemo, useState } from "react";
import { GlassButton } from "@/components/liquid-glass/glass-button";
import { GlassTabs } from "@/components/liquid-glass/glass-tabs";
import { fallbackGradientForSlug, formatBytes, toAssetUrl } from "../lib/api";
import { useAppStore } from "../store/useAppStore";
import type { DetectedGame } from "../types";

const SOURCE_FILTERS = [
  { value: "all", label: "全部" },
  { value: "steam", label: "Steam" },
  { value: "standalone", label: "独立" },
  { value: "custom", label: "自定义" },
] as const;

export function GameGrid() {
  const games = useAppStore((s) => s.games);
  const snapshotsBySlug = useAppStore((s) => s.snapshotsBySlug);
  const syncBySlug = useAppStore((s) => s.syncBySlug);
  const coversBySlug = useAppStore((s) => s.coversBySlug);
  const searchQuery = useAppStore((s) => s.searchQuery);
  const sourceFilter = useAppStore((s) => s.sourceFilter);
  const setSourceFilter = useAppStore((s) => s.setSourceFilter);
  const selectGame = useAppStore((s) => s.selectGame);
  const setShowAddCustomModal = useAppStore((s) => s.setShowAddCustomModal);
  const rescan = useAppStore((s) => s.rescan);
  const scanning = useAppStore((s) => s.scanning);
  const backupGame = useAppStore((s) => s.backupGame);
  const busyAction = useAppStore((s) => s.busyAction);
  const [hoveredSlug, setHoveredSlug] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return games.filter((g) => {
      if (sourceFilter !== "all" && g.source !== sourceFilter) {
        if (sourceFilter === "standalone") {
          if (g.source === "steam" || g.source === "custom") return false;
        } else {
          return false;
        }
      }
      if (q && !g.name.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [games, searchQuery, sourceFilter]);

  const getStatusDot = (game: DetectedGame): { color: string; title: string } => {
    const sync = syncBySlug[game.slug];
    if (sync?.state === "conflict") {
      return { color: "bg-[var(--danger)]", title: "多机冲突" };
    }
    if (sync?.state === "synced") {
      return { color: "bg-[var(--success)]", title: "已同步" };
    }
    if (sync?.state === "local_ahead" || sync?.state === "remote_ahead") {
      return { color: "bg-[var(--warning)]", title: "待同步" };
    }
    const localCount = snapshotsBySlug[game.slug]?.length ?? 0;
    if (localCount > 0) {
      return { color: "bg-[var(--accent)]", title: "已本地备份" };
    }
    return { color: "bg-white/40", title: "未备份" };
  };

  return (
    <div className="flex h-full flex-col overflow-hidden">
      <div className="flex shrink-0 items-center justify-between px-6 py-4">
        <GlassTabs
          aria-label="游戏来源筛选"
          size="sm"
          value={sourceFilter}
          onValueChange={setSourceFilter}
          highlightClassName="bg-white dark:bg-[#232A38]"
          options={SOURCE_FILTERS}
        />

        <div className="flex items-center gap-2">
          <GlassButton
            size="sm"
            material="clear"
            onClick={() => setShowAddCustomModal(true)}
            icon={<Plus />}
            iconPosition="start"
          >
            添加
          </GlassButton>
          <GlassButton
            size="sm"
            material="clear"
            onClick={() => void rescan()}
            disabled={scanning}
            icon={
              <RefreshCw
                className={scanning ? "animate-spin text-[#007AFF] dark:text-[#0A84FF]" : undefined}
              />
            }
            aria-label="重新扫描"
            title="重新扫描"
          />
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-6 pb-8">
        {scanning && games.length === 0 ? (
          <div className="grid grid-cols-2 gap-5 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5">
            {Array.from({ length: 8 }).map((_, i) => (
              <div
                key={i}
                className="aspect-[2/3] animate-pulse rounded-[20px] bg-[var(--glass-input)]"
              />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex h-[60vh] flex-col items-center justify-center gap-4">
            <p className="text-[15px] text-[var(--text-secondary)]">
              {games.length === 0 ? "暂未发现本地游戏存档" : "无匹配游戏"}
            </p>
            <GlassButton
              size="md"
              material="tinted"
              onClick={() => setShowAddCustomModal(true)}
              icon={<Plus />}
              iconPosition="start"
              className="bg-[#007AFF] text-white dark:bg-[#0A84FF]"
            >
              手动添加游戏
            </GlassButton>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-5 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5">
            {filtered.map((game) => {
              const coverUrl = toAssetUrl(coversBySlug[game.slug]?.cover_path);
              const dot = getStatusDot(game);
              const isBackingUp = busyAction === `backup:${game.slug}`;
              const initials = game.name.slice(0, 2).toUpperCase();

              return (
                <div
                  key={game.id}
                  onClick={() => selectGame(game.slug)}
                  onMouseEnter={() => setHoveredSlug(game.slug)}
                  onMouseLeave={() =>
                    setHoveredSlug((cur) => (cur === game.slug ? null : cur))
                  }
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      selectGame(game.slug);
                    }
                  }}
                  className="group relative aspect-[2/3] cursor-pointer overflow-hidden rounded-[20px] border border-[var(--glass-border)] shadow-md transition-transform duration-200 hover:-translate-y-1 hover:shadow-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                >
                  {coverUrl ? (
                    <img
                      src={coverUrl}
                      alt={game.name}
                      loading="lazy"
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                    />
                  ) : (
                    <div
                      className={`flex h-full w-full items-center justify-center bg-gradient-to-br ${fallbackGradientForSlug(
                        game.slug
                      )}`}
                    >
                      <span className="text-4xl font-bold tracking-tight text-white/30">
                        {initials}
                      </span>
                    </div>
                  )}

                  {/* Top-right single status dot */}
                  <span
                    title={dot.title}
                    className={`absolute right-3 top-3 h-2.5 w-2.5 rounded-full ring-2 ring-black/35 ${dot.color}`}
                  />

                  {/* Hover quick one-click backup button */}
                  {(hoveredSlug === game.slug || isBackingUp) && (
                    <div
                      data-theme="dark"
                      className="absolute left-3 top-3"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <GlassButton
                        size="sm"
                        material="clear"
                        onClick={() => void backupGame(game)}
                        disabled={busyAction !== null}
                        title="一键备份"
                        aria-label={`一键备份 ${game.name}`}
                        icon={isBackingUp ? <Loader2 className="animate-spin" /> : <Archive />}
                      />
                    </div>
                  )}

                  {/* Bottom gradient scrim + title + compact size */}
                  <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/45 to-transparent px-3.5 pb-3.5 pt-12">
                    <div className="line-clamp-2 text-[14px] font-semibold leading-snug text-white">
                      {game.name}
                    </div>
                    <div className="tabular mt-1 text-[11px] text-white/70">
                      {formatBytes(game.total_bytes)}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
