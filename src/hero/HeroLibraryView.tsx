import {
  AlertTriangle,
  Archive,
  ArrowUpDown,
  Check,
  CloudDownload,
  CloudUpload,
  Copy,
  ExternalLink,
  FolderOpen,
  Gamepad2,
  Laptop,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Star,
  Trash2,
  X,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import {
  Alert,
  Button,
  Card,
  Chip,
  Input,
  SearchField,
  Skeleton,
  Surface,
  Tabs,
  Tooltip,
} from "@heroui/react";
import {
  api,
  fallbackGradientForSlug,
  formatBytes,
  formatExactTime,
  formatRelativeTime,
  toAssetUrl,
} from "../lib/api";
import { notify } from "../lib/notify";
import { useAppStore } from "../store/useAppStore";
import type { GameSource, GameSyncSummary } from "../types";

type SortKey = "recent" | "name" | "size";
type SnapshotFilter = "all" | "starred" | "cloud";

const INITIAL_SNAPSHOT_LIMIT = 10;

const SOURCE_LABELS: Record<GameSource, string> = {
  steam: "Steam",
  epic: "Epic",
  gog: "GOG",
  ubisoft: "Ubisoft",
  ea: "EA",
  xbox: "Xbox",
  standalone: "独立",
  custom: "自定义",
};

const SORT_LABELS: Record<SortKey, string> = {
  recent: "最近修改",
  name: "名称",
  size: "存档体积",
};

function getGameStatus(
  localCount: number,
  sync: GameSyncSummary | undefined
): { label: string; color: "danger" | "success" | "warning" | "accent" | "default" } {
  if (sync?.state === "conflict") return { label: "冲突", color: "danger" };
  if (sync?.state === "synced") return { label: "已同步", color: "success" };
  if (sync?.state === "local_ahead" || sync?.state === "remote_ahead") {
    return { label: "待同步", color: "warning" };
  }
  if (localCount > 0) return { label: `${localCount} 档`, color: "accent" };
  return { label: "未备份", color: "default" };
}

export function HeroLibraryView() {
  const games = useAppStore((s) => s.games);
  const snapshotsBySlug = useAppStore((s) => s.snapshotsBySlug);
  const syncBySlug = useAppStore((s) => s.syncBySlug);
  const coversBySlug = useAppStore((s) => s.coversBySlug);
  const githubStatus = useAppStore((s) => s.githubStatus);
  const searchQuery = useAppStore((s) => s.searchQuery);
  const setSearchQuery = useAppStore((s) => s.setSearchQuery);
  const sourceFilter = useAppStore((s) => s.sourceFilter);
  const selectedSlug = useAppStore((s) => s.selectedGameSlug);
  const selectGame = useAppStore((s) => s.selectGame);
  const setShowAddCustomModal = useAppStore((s) => s.setShowAddCustomModal);
  const rescan = useAppStore((s) => s.rescan);
  const scanning = useAppStore((s) => s.scanning);
  const busyAction = useAppStore((s) => s.busyAction);
  const backupGame = useAppStore((s) => s.backupGame);
  const restoreSnapshot = useAppStore((s) => s.restoreSnapshot);
  const updateSnapshotMeta = useAppStore((s) => s.updateSnapshotMeta);
  const deleteSnapshot = useAppStore((s) => s.deleteSnapshot);
  const pushSnapshot = useAppStore((s) => s.pushSnapshot);
  const pullSnapshot = useAppStore((s) => s.pullSnapshot);
  const setConflictTarget = useAppStore((s) => s.setConflictTarget);
  const removeCustomGame = useAppStore((s) => s.removeCustomGame);
  const showToast = useAppStore((s) => s.showToast);

  const [sortBy, setSortBy] = useState<SortKey>("recent");
  const [snapFilter, setSnapFilter] = useState<SnapshotFilter>("all");
  const [showNoteInput, setShowNoteInput] = useState(false);
  const [backupNote, setBackupNote] = useState("");
  const [editingSnapId, setEditingSnapId] = useState<string | null>(null);
  const [editingNoteText, setEditingNoteText] = useState("");
  const [showAllSnapshots, setShowAllSnapshots] = useState(false);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = games.filter((g) => {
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

    const sorted = [...list];
    if (sortBy === "recent") {
      sorted.sort((a, b) => {
        const ta = a.last_modified ? Date.parse(a.last_modified) : 0;
        const tb = b.last_modified ? Date.parse(b.last_modified) : 0;
        if (tb !== ta) return tb - ta;
        return a.name.localeCompare(b.name, "zh-CN");
      });
    } else if (sortBy === "size") {
      sorted.sort((a, b) => b.total_bytes - a.total_bytes || a.name.localeCompare(b.name, "zh-CN"));
    } else {
      sorted.sort((a, b) => a.name.localeCompare(b.name, "zh-CN"));
    }
    return sorted;
  }, [games, searchQuery, sourceFilter, sortBy]);

  const activeGame = useMemo(() => {
    if (selectedSlug) {
      const exact = games.find((g) => g.slug === selectedSlug);
      if (exact) return exact;
    }
    return filtered[0] ?? games[0] ?? null;
  }, [selectedSlug, games, filtered]);

  useEffect(() => {
    setShowAllSnapshots(false);
    setEditingSnapId(null);
    setShowNoteInput(false);
    setBackupNote("");
    setSnapFilter("all");
  }, [activeGame?.slug]);

  const filteredBytes = useMemo(
    () => filtered.reduce((acc, g) => acc + g.total_bytes, 0),
    [filtered]
  );

  const cycleSort = () => {
    setSortBy((prev) =>
      prev === "recent" ? "name" : prev === "name" ? "size" : "recent"
    );
  };

  const openSaveFolder = async (targetPath: string) => {
    try {
      await api.openInExplorer(targetPath);
    } catch (e) {
      showToast("error", String(e));
    }
  };

  if (scanning && games.length === 0) {
    return (
      <div className="grid h-full min-h-0 grid-cols-12 gap-4">
        <Card className="col-span-5 flex h-full flex-col gap-3 p-4">
          <Skeleton className="h-9 w-full rounded-xl" />
          <div className="space-y-2 pt-1">
            {Array.from({ length: 7 }).map((_, i) => (
              <Skeleton key={i} className="h-16 w-full rounded-xl" />
            ))}
          </div>
        </Card>
        <div className="col-span-7 space-y-4">
          <Skeleton className="h-44 w-full rounded-2xl" />
          <Skeleton className="h-72 w-full rounded-2xl" />
        </div>
      </div>
    );
  }

  if (games.length === 0) {
    return (
      <div className="mx-auto flex h-full max-w-[640px] items-center justify-center">
        <Card className="w-full p-6">
          <Surface
            variant="secondary"
            className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-border px-6 py-12 text-center"
          >
            <div className="flex size-11 items-center justify-center rounded-xl bg-default text-muted">
              <Gamepad2 className="size-5" />
            </div>
            <div className="space-y-1">
              <div className="text-[14px] font-semibold text-foreground">
                暂未检测到本地游戏存档
              </div>
              <p className="text-xs text-muted">
                可重新触发全盘规则扫描，或手动指定独立游戏的存档文件夹。
              </p>
            </div>
            <div className="flex items-center gap-2 pt-1">
              <Button
                size="sm"
                variant="primary"
                onPress={() => setShowAddCustomModal(true)}
                className="[&_svg]:size-3.5"
              >
                <Plus />
                添加自定义游戏
              </Button>
              <Button
                size="sm"
                variant="secondary"
                isDisabled={scanning}
                onPress={() => void rescan()}
                className="[&_svg]:size-3.5"
              >
                <RefreshCw className={scanning ? "animate-spin" : undefined} />
                重新扫描
              </Button>
            </div>
          </Surface>
        </Card>
      </div>
    );
  }

  const localSnaps = activeGame ? snapshotsBySlug[activeGame.slug] ?? [] : [];
  const syncInfo = activeGame ? syncBySlug[activeGame.slug] : undefined;
  const activeCover = activeGame
    ? toAssetUrl(coversBySlug[activeGame.slug]?.cover_path)
    : null;
  const localIds = new Set(localSnaps.map((s) => s.id));
  const cloudOnlySnaps = (syncInfo?.remote_snapshots ?? []).filter(
    (r) => !localIds.has(r.meta.id)
  );
  const cloudIds = new Set((syncInfo?.remote_snapshots ?? []).map((r) => r.meta.id));
  const starredCount = localSnaps.filter((s) => s.starred).length;
  const latestLocal = localSnaps[0] ?? null;
  const canCloud = Boolean(githubStatus?.connected && githubStatus.repo_exists);
  const isBackingUpActive = activeGame ? busyAction === `backup:${activeGame.slug}` : false;

  const saveFolders: string[] = [];
  if (activeGame) {
    const seen = new Set<string>();
    for (const sp of activeGame.save_paths) {
      const normalized = sp.resolved_path.replace(/\//g, "\\").replace(/\\+$/, "");
      let dirPath = normalized;
      if (!sp.is_dir) {
        const lastSep = normalized.lastIndexOf("\\");
        if (lastSep > 2) dirPath = normalized.slice(0, lastSep);
      }
      const key = dirPath.toLowerCase();
      if (dirPath && !seen.has(key)) {
        seen.add(key);
        saveFolders.push(dirPath);
      }
    }
  }

  const visibleLocalSnaps =
    snapFilter === "cloud"
      ? []
      : snapFilter === "starred"
        ? localSnaps.filter((s) => s.starred)
        : localSnaps;

  const shownLocalSnaps = showAllSnapshots
    ? visibleLocalSnaps
    : visibleLocalSnaps.slice(0, INITIAL_SNAPSHOT_LIMIT);

  const visibleCloudSnaps =
    snapFilter === "starred" ? [] : cloudOnlySnaps;

  const handleBackupActive = async () => {
    if (!activeGame) return;
    const ok = await backupGame(activeGame, backupNote.trim() || undefined);
    if (ok) {
      setBackupNote("");
      setShowNoteInput(false);
    }
  };

  return (
    <div className="grid h-full min-h-0 grid-cols-12 gap-4">
      {/* Left Master Game Index (5 cols) */}
      <Card className="col-span-5 flex h-full min-h-0 flex-col p-4">
        <div className="shrink-0 space-y-2.5 border-b border-separator pb-3">
          <div className="flex items-center gap-1.5">
            <SearchField
              aria-label="搜索游戏"
              variant="secondary"
              value={searchQuery}
              onChange={setSearchQuery}
              className="min-w-0 flex-1"
            >
              <SearchField.Group className="h-8.5">
                <SearchField.SearchIcon />
                <SearchField.Input placeholder="筛选游戏名称..." className="text-xs" />
                <SearchField.ClearButton />
              </SearchField.Group>
            </SearchField>

            <Tooltip>
              <Button
                isIconOnly
                size="sm"
                variant="secondary"
                aria-label="添加自定义游戏"
                onPress={() => setShowAddCustomModal(true)}
                className="size-8.5 min-w-8.5 shrink-0 [&_svg]:size-3.5"
              >
                <Plus />
              </Button>
              <Tooltip.Content>添加自定义游戏</Tooltip.Content>
            </Tooltip>

            <Tooltip>
              <Button
                isIconOnly
                size="sm"
                variant="secondary"
                isDisabled={scanning}
                aria-label="重新扫描"
                onPress={() => void rescan()}
                className="size-8.5 min-w-8.5 shrink-0 [&_svg]:size-3.5"
              >
                <RefreshCw className={scanning ? "animate-spin" : undefined} />
              </Button>
              <Tooltip.Content>重新扫描存档</Tooltip.Content>
            </Tooltip>
          </div>

          <div className="flex h-6 items-center justify-between gap-2 text-[11.5px] text-muted">
            <span className="truncate font-mono tabular-nums">
              {filtered.length} 款 · {formatBytes(filteredBytes)}
            </span>
            <button
              type="button"
              onClick={cycleSort}
              className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-md px-1.5 py-0.5 text-[11.5px] text-muted transition-colors hover:bg-default hover:text-foreground"
            >
              <ArrowUpDown className="size-3" />
              <span>{SORT_LABELS[sortBy]}</span>
            </button>
          </div>
        </div>

        <div className="scroll-stable -mx-1.5 mt-2.5 flex-1 min-h-0 space-y-1.5 overflow-y-auto px-1.5 pt-0.5 pb-1">
          {filtered.length === 0 ? (
            <Surface
              variant="secondary"
              className="rounded-xl py-10 text-center text-xs text-muted"
            >
              当前筛选条件下无匹配游戏
            </Surface>
          ) : (
            filtered.map((game) => {
              const isSelected = activeGame?.slug === game.slug;
              const coverUrl = toAssetUrl(coversBySlug[game.slug]?.cover_path);
              const snapCount = snapshotsBySlug[game.slug]?.length ?? 0;
              const status = getGameStatus(snapCount, syncBySlug[game.slug]);
              const isRowBackingUp = busyAction === `backup:${game.slug}`;

              return (
                <div
                  key={game.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => selectGame(game.slug)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      selectGame(game.slug);
                    }
                  }}
                  style={{ contentVisibility: "auto", containIntrinsicSize: "auto 64px" }}
                  className={`group flex cursor-pointer items-center gap-3 rounded-xl px-2.5 py-2 transition-colors focus-visible:ring-2 focus-visible:ring-focus ${
                    isSelected
                      ? "bg-accent-soft/85 ring-1 ring-accent/35"
                      : "bg-surface-secondary/75 hover:bg-surface-tertiary/80"
                  }`}
                >
                  {/* Mini 3:4 Cover Art */}
                  <div className="h-12 w-9 shrink-0 overflow-hidden rounded-lg bg-default ring-1 ring-border/70">
                    {coverUrl ? (
                      <img
                        src={coverUrl}
                        alt={game.name}
                        loading="lazy"
                        decoding="async"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div
                        className={`flex h-full w-full items-center justify-center bg-gradient-to-br ${fallbackGradientForSlug(
                          game.slug
                        )}`}
                      >
                        <span className="text-[11px] font-bold text-white/65">
                          {game.name.slice(0, 2).toUpperCase()}
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Fixed-height 2-row telemetry */}
                  <div className="min-w-0 flex-1">
                    <div className="flex h-6 min-w-0 flex-nowrap items-center justify-between gap-2">
                      <span
                        className={`min-w-0 truncate text-[13px] ${
                          isSelected
                            ? "font-semibold text-foreground"
                            : "font-medium text-foreground"
                        }`}
                      >
                        {game.name}
                      </span>

                      <div className="flex shrink-0 items-center gap-1">
                        <Chip
                          size="sm"
                          variant="soft"
                          color={status.color}
                          className="shrink-0 font-mono text-[10.5px] tabular-nums"
                        >
                          {status.label}
                        </Chip>
                      </div>
                    </div>

                    <div className="mt-0.5 flex h-4.5 min-w-0 flex-nowrap items-center justify-between gap-2 overflow-hidden whitespace-nowrap font-mono text-[11px] text-muted tabular-nums">
                      <span className="min-w-0 truncate">
                        {SOURCE_LABELS[game.source]} · {formatBytes(game.total_bytes)}
                      </span>
                      <span className="shrink-0">{formatRelativeTime(game.last_modified)}</span>
                    </div>
                  </div>

                  {/* Quick inline backup button on hover or while running */}
                  <div
                    className={`shrink-0 ${
                      isRowBackingUp
                        ? "flex"
                        : "hidden group-hover:flex"
                    }`}
                    onClick={(e) => e.stopPropagation()}
                  >
                    <Tooltip>
                      <Button
                        isIconOnly
                        size="sm"
                        variant="secondary"
                        isDisabled={busyAction !== null}
                        aria-label={`快速备份 ${game.name}`}
                        onPress={() => void backupGame(game)}
                        className="size-7 min-w-7 [&_svg]:size-3.5"
                      >
                        {isRowBackingUp ? (
                          <Loader2 className="animate-spin" />
                        ) : (
                          <Archive />
                        )}
                      </Button>
                      <Tooltip.Content>立即备份</Tooltip.Content>
                    </Tooltip>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </Card>

      {/* Right Live Inspector & Time Machine Console (7 cols) */}
      <div className="scroll-stable col-span-7 flex min-h-0 flex-col space-y-4 overflow-y-auto pr-0.5">
        {activeGame && (
          <>
            {/* Card 1: Game Command Header */}
            <Card className="shrink-0 p-5">
              <div className="flex items-center gap-3.5">
                <div className="h-[78px] w-[58px] shrink-0 overflow-hidden rounded-xl bg-surface-secondary ring-1 ring-border">
                  {activeCover ? (
                    <img
                      src={activeCover}
                      alt={activeGame.name}
                      decoding="async"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div
                      className={`flex h-full w-full items-center justify-center bg-gradient-to-br ${fallbackGradientForSlug(
                        activeGame.slug
                      )}`}
                    >
                      <span className="text-base font-bold text-white/60">
                        {activeGame.name.slice(0, 2).toUpperCase()}
                      </span>
                    </div>
                  )}
                </div>

                <div className="min-w-0 flex-1 space-y-2.5">
                  {/* Title + Badges + Custom Delete */}
                  <div className="flex min-h-7 items-center justify-between gap-2">
                    <div className="flex min-w-0 flex-nowrap items-center gap-1.5 overflow-hidden">
                      <Tooltip>
                        <Tooltip.Trigger className="min-w-0 truncate text-[15.5px] font-semibold tracking-[-0.015em] text-foreground">
                          {activeGame.name}
                        </Tooltip.Trigger>
                        <Tooltip.Content>{activeGame.name}</Tooltip.Content>
                      </Tooltip>
                      <Chip size="sm" variant="soft" color="default" className="shrink-0">
                        {SOURCE_LABELS[activeGame.source]}
                      </Chip>
                      {(() => {
                        const st = getGameStatus(localSnaps.length, syncInfo);
                        return (
                          <Chip size="sm" variant="soft" color={st.color} className="shrink-0">
                            {st.label}
                          </Chip>
                        );
                      })()}
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                      {saveFolders.length > 0 && (
                        <Tooltip>
                          <Button
                            isIconOnly
                            size="sm"
                            variant="ghost"
                            aria-label="打开存档目录"
                            onPress={() => void openSaveFolder(saveFolders[0])}
                            className="size-7 min-w-7 text-muted hover:text-foreground [&_svg]:size-3.5"
                          >
                            <FolderOpen />
                          </Button>
                          <Tooltip.Content>打开存档文件夹</Tooltip.Content>
                        </Tooltip>
                      )}

                      {activeGame.custom && (
                        <Tooltip>
                          <Button
                            isIconOnly
                            size="sm"
                            variant="danger-soft"
                            aria-label="移除自定义游戏"
                            onPress={() => void removeCustomGame(activeGame.id)}
                            className="size-7 min-w-7 [&_svg]:size-3.5"
                          >
                            <Trash2 />
                          </Button>
                          <Tooltip.Content>移除自定义游戏</Tooltip.Content>
                        </Tooltip>
                      )}
                    </div>
                  </div>

                  {/* Single-Row Command Bar (no-wrap even at 940px) */}
                  <div className="flex flex-nowrap items-center gap-2">
                    <Button
                      size="sm"
                      variant="primary"
                      isPending={isBackingUpActive}
                      isDisabled={busyAction !== null && !isBackingUpActive}
                      onPress={() => void handleBackupActive()}
                      className="shrink-0 [&_svg]:size-3.5"
                    >
                      <Archive />
                      {isBackingUpActive ? "备份中..." : "立即备份"}
                    </Button>

                    <Button
                      size="sm"
                      variant="secondary"
                      isDisabled={!latestLocal || busyAction !== null}
                      onPress={() =>
                        latestLocal && void restoreSnapshot(activeGame.slug, latestLocal.id)
                      }
                      className="shrink-0 [&_svg]:size-3.5"
                    >
                      <RotateCcw />
                      恢复最新
                    </Button>

                    <Button
                      size="sm"
                      variant="tertiary"
                      onPress={() => setShowNoteInput((v) => !v)}
                      className="shrink-0 [&_svg]:size-3.5"
                    >
                      <Pencil />
                      {showNoteInput ? "收起" : "备注"}
                    </Button>
                  </div>
                </div>
              </div>

              {/* Full-Width 3-Up Telemetry Strip (never truncates at 940px) */}
              <div className="mt-3.5 grid grid-cols-3 gap-2">
                <Surface variant="secondary" className="rounded-xl px-2.5 py-2">
                  <div className="text-[11px] text-muted">本地存档</div>
                  <div className="mt-0.5 truncate font-mono text-[12.5px] font-semibold text-foreground tabular-nums">
                    {formatBytes(activeGame.total_bytes)}
                    <span className="ml-1 text-[11px] font-normal text-muted">
                      {activeGame.file_count} 项
                    </span>
                  </div>
                </Surface>

                <Surface variant="secondary" className="rounded-xl px-2.5 py-2">
                  <div className="text-[11px] text-muted">最近变动</div>
                  <div className="mt-0.5 truncate font-mono text-[12.5px] font-semibold text-foreground tabular-nums">
                    {formatRelativeTime(activeGame.last_modified)}
                  </div>
                </Surface>

                <Surface variant="secondary" className="rounded-xl px-2.5 py-2">
                  <div className="text-[11px] text-muted">时光机节点</div>
                  <div className="mt-0.5 truncate font-mono text-[12.5px] font-semibold text-foreground tabular-nums">
                    {localSnaps.length} 本地
                    {starredCount > 0 && (
                      <span className="ml-1 text-[11px] font-normal text-warning">
                        ★{starredCount}
                      </span>
                    )}
                  </div>
                </Surface>
              </div>

              {showNoteInput && (
                <div className="mt-3.5 flex items-center gap-2 border-t border-separator pt-3.5">
                  <Input
                    variant="secondary"
                    autoFocus
                    value={backupNote}
                    onChange={(e) => setBackupNote(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") void handleBackupActive();
                      if (e.key === "Escape") {
                        setShowNoteInput(false);
                        setBackupNote("");
                      }
                    }}
                    placeholder="输入备份备注（如：打 Boss 前），按回车立即备份"
                    className="h-8.5 flex-1 text-[12.5px]"
                  />
                  <Button
                    size="sm"
                    variant="secondary"
                    isDisabled={busyAction !== null}
                    onPress={() => void handleBackupActive()}
                    className="h-8.5 shrink-0"
                  >
                    确认备份
                  </Button>
                </div>
              )}

              {syncInfo?.state === "conflict" && (
                <Alert status="danger" className="mt-3.5">
                  <Alert.Indicator>
                    <AlertTriangle className="size-4" />
                  </Alert.Indicator>
                  <Alert.Content>
                    <Alert.Title className="text-[13px]">检测到多机存档冲突</Alert.Title>
                    <Alert.Description className="text-xs">
                      本机与 GitHub 云端均有更新，请对比后选择保留方案。
                    </Alert.Description>
                  </Alert.Content>
                  <Button
                    size="sm"
                    variant="danger-soft"
                    className="shrink-0"
                    onPress={() => setConflictTarget(syncInfo)}
                  >
                    处理冲突
                  </Button>
                </Alert>
              )}
            </Card>

            {/* Card 2: Time Machine Snapshots */}
            <Card className="shrink-0 p-5">
              <Card.Header className="min-h-8 flex-row items-center justify-between gap-3">
                <div className="flex min-w-0 items-center gap-2">
                  <Card.Title className="truncate text-[15px]">时光机快照</Card.Title>
                  <Chip
                    size="sm"
                    variant="soft"
                    color="default"
                    className="shrink-0 font-mono tabular-nums"
                  >
                    {localSnaps.length + cloudOnlySnaps.length}
                  </Chip>
                </div>

                {(starredCount > 0 || cloudOnlySnaps.length > 0) && (
                  <Tabs
                    selectedKey={snapFilter}
                    onSelectionChange={(key) => {
                      if (key === "all" || key === "starred" || key === "cloud") {
                        setSnapFilter(key);
                      }
                    }}
                    className="w-auto shrink-0"
                  >
                    <Tabs.ListContainer>
                      <Tabs.List aria-label="筛选快照" className="p-0.5">
                        <Tabs.Tab id="all" className="h-7 px-2.5 text-xs">
                          全部
                          <Tabs.Indicator />
                        </Tabs.Tab>
                        {starredCount > 0 && (
                          <Tabs.Tab id="starred" className="h-7 px-2.5 text-xs">
                            星标 ({starredCount})
                            <Tabs.Indicator />
                          </Tabs.Tab>
                        )}
                        {cloudOnlySnaps.length > 0 && (
                          <Tabs.Tab id="cloud" className="h-7 px-2.5 text-xs">
                            仅云端 ({cloudOnlySnaps.length})
                            <Tabs.Indicator />
                          </Tabs.Tab>
                        )}
                      </Tabs.List>
                    </Tabs.ListContainer>
                  </Tabs>
                )}
              </Card.Header>

              <Card.Content className="space-y-2 pt-2">
                {shownLocalSnaps.length === 0 && visibleCloudSnaps.length === 0 ? (
                  <Surface
                    variant="secondary"
                    className="rounded-xl border border-dashed border-border py-8 text-center text-xs text-muted"
                  >
                    {localSnaps.length === 0 && cloudOnlySnaps.length === 0
                      ? "暂无备份快照，点击上方「立即备份」创建首个时光机节点"
                      : "当前筛选条件下无快照"}
                  </Surface>
                ) : (
                  <>
                    {shownLocalSnaps.map((snap) => {
                      const isRestoring = busyAction === `restore:${snap.id}`;
                      const isPushing = busyAction === `push:${snap.id}`;
                      const isInCloud = cloudIds.has(snap.id);
                      const isEditing = editingSnapId === snap.id;

                      return (
                        <Surface
                          key={snap.id}
                          variant="secondary"
                          className="rounded-xl px-3.5 py-2.5 transition-colors hover:bg-surface-tertiary/75"
                        >
                          <div className="flex h-7 items-center justify-between gap-2">
                            <div className="flex min-w-0 flex-nowrap items-center gap-1.5 overflow-hidden whitespace-nowrap">
                              <Tooltip>
                                <Tooltip.Trigger className="shrink-0 font-mono text-[13px] font-medium text-foreground tabular-nums">
                                  {formatRelativeTime(snap.created_at)}
                                </Tooltip.Trigger>
                                <Tooltip.Content>{formatExactTime(snap.created_at)}</Tooltip.Content>
                              </Tooltip>

                              {snap.starred && (
                                <Chip size="sm" variant="soft" color="warning" className="shrink-0">
                                  星标保护
                                </Chip>
                              )}
                              {snap.is_pre_restore && (
                                <Chip size="sm" variant="soft" color="warning" className="shrink-0">
                                  自动保护
                                </Chip>
                              )}
                              {isInCloud && (
                                <Chip size="sm" variant="soft" color="success" className="shrink-0">
                                  已上云
                                </Chip>
                              )}
                            </div>

                            <div className="flex shrink-0 items-center gap-0.5">
                              <Tooltip>
                                <Button
                                  isIconOnly
                                  size="sm"
                                  variant="ghost"
                                  aria-label={snap.starred ? "取消星标保护" : "星标保护"}
                                  onPress={() =>
                                    void updateSnapshotMeta(
                                      activeGame.slug,
                                      snap.id,
                                      undefined,
                                      !snap.starred
                                    )
                                  }
                                  className={`size-7 min-w-7 [&_svg]:size-3.5 ${
                                    snap.starred
                                      ? "text-warning"
                                      : "text-muted hover:text-foreground"
                                  }`}
                                >
                                  <Star className={snap.starred ? "fill-current" : undefined} />
                                </Button>
                                <Tooltip.Content>
                                  {snap.starred ? "取消星标保护" : "星标保护（免自动清理）"}
                                </Tooltip.Content>
                              </Tooltip>

                              <Tooltip>
                                <Button
                                  isIconOnly
                                  size="sm"
                                  variant="ghost"
                                  aria-label="编辑备注"
                                  onPress={() => {
                                    setEditingSnapId(snap.id);
                                    setEditingNoteText(snap.note ?? "");
                                  }}
                                  className="size-7 min-w-7 text-muted hover:text-foreground [&_svg]:size-3.5"
                                >
                                  <Pencil />
                                </Button>
                                <Tooltip.Content>编辑备注</Tooltip.Content>
                              </Tooltip>

                              {canCloud && !isInCloud && (
                                <Tooltip>
                                  <Button
                                    isIconOnly
                                    size="sm"
                                    variant="ghost"
                                    isDisabled={busyAction !== null}
                                    aria-label="上传到 GitHub"
                                    onPress={() => void pushSnapshot(activeGame.slug, snap.id)}
                                    className="size-7 min-w-7 text-accent [&_svg]:size-3.5"
                                  >
                                    {isPushing ? (
                                      <Loader2 className="animate-spin" />
                                    ) : (
                                      <CloudUpload />
                                    )}
                                  </Button>
                                  <Tooltip.Content>上传至 GitHub</Tooltip.Content>
                                </Tooltip>
                              )}

                              <Tooltip>
                                <Button
                                  isIconOnly
                                  size="sm"
                                  variant="ghost"
                                  isDisabled={busyAction !== null}
                                  aria-label="恢复此快照"
                                  onPress={() => void restoreSnapshot(activeGame.slug, snap.id)}
                                  className="size-7 min-w-7 text-muted hover:text-foreground [&_svg]:size-3.5"
                                >
                                  {isRestoring ? (
                                    <Loader2 className="animate-spin" />
                                  ) : (
                                    <RotateCcw />
                                  )}
                                </Button>
                                <Tooltip.Content>恢复此快照</Tooltip.Content>
                              </Tooltip>

                              <Tooltip>
                                <Button
                                  isIconOnly
                                  size="sm"
                                  variant="ghost"
                                  isDisabled={busyAction !== null}
                                  aria-label="删除快照"
                                  onPress={() => void deleteSnapshot(activeGame.slug, snap.id)}
                                  className="size-7 min-w-7 text-muted hover:bg-danger/12 hover:text-danger [&_svg]:size-3.5"
                                >
                                  <Trash2 />
                                </Button>
                                <Tooltip.Content>删除快照</Tooltip.Content>
                              </Tooltip>
                            </div>
                          </div>

                          <div className="mt-0.5 flex h-4.5 min-w-0 flex-nowrap items-center gap-2.5 overflow-hidden whitespace-nowrap font-mono text-[11px] text-muted tabular-nums">
                            <span className="inline-flex min-w-0 items-center gap-1 truncate font-sans">
                              <Laptop className="size-3 shrink-0" />
                              <span className="truncate">{snap.device_name}</span>
                            </span>
                            <span className="shrink-0">{formatBytes(snap.zip_bytes)}</span>
                            <span className="shrink-0">{snap.file_count} 文件</span>
                            {snap.has_registry && <span className="shrink-0">含注册表</span>}
                          </div>

                          {isEditing ? (
                            <div className="mt-2 flex h-7 items-center gap-1.5">
                              <Input
                                variant="secondary"
                                autoFocus
                                value={editingNoteText}
                                onChange={(e) => setEditingNoteText(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === "Enter") {
                                    void updateSnapshotMeta(
                                      activeGame.slug,
                                      snap.id,
                                      editingNoteText
                                    );
                                    setEditingSnapId(null);
                                  }
                                  if (e.key === "Escape") setEditingSnapId(null);
                                }}
                                placeholder="快照备注..."
                                className="h-7 flex-1 text-xs"
                              />
                              <Button
                                isIconOnly
                                size="sm"
                                variant="primary"
                                aria-label="保存备注"
                                onPress={() => {
                                  void updateSnapshotMeta(
                                    activeGame.slug,
                                    snap.id,
                                    editingNoteText
                                  );
                                  setEditingSnapId(null);
                                }}
                                className="size-7 min-w-7 [&_svg]:size-3.5"
                              >
                                <Check />
                              </Button>
                              <Button
                                isIconOnly
                                size="sm"
                                variant="ghost"
                                aria-label="取消编辑"
                                onPress={() => setEditingSnapId(null)}
                                className="size-7 min-w-7 [&_svg]:size-3.5"
                              >
                                <X />
                              </Button>
                            </div>
                          ) : (
                            snap.note && (
                              <div className="mt-2 flex h-7 items-center">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingSnapId(snap.id);
                                    setEditingNoteText(snap.note ?? "");
                                  }}
                                  className="inline-flex h-6 max-w-full cursor-pointer items-center truncate rounded-full bg-default px-2.5 text-[11.5px] text-foreground transition-colors hover:bg-default-hover"
                                >
                                  {snap.note}
                                </button>
                              </div>
                            )
                          )}
                        </Surface>
                      );
                    })}

                    {!showAllSnapshots && visibleLocalSnaps.length > INITIAL_SNAPSHOT_LIMIT && (
                      <div className="flex justify-center pt-1">
                        <Button
                          size="sm"
                          variant="tertiary"
                          onPress={() => setShowAllSnapshots(true)}
                        >
                          展开其余 {visibleLocalSnaps.length - INITIAL_SNAPSHOT_LIMIT} 条快照
                        </Button>
                      </div>
                    )}

                    {visibleCloudSnaps.map((rec) => {
                      const isPulling = busyAction === `pull:${rec.meta.id}`;
                      return (
                        <Surface
                          key={rec.meta.id}
                          variant="secondary"
                          className="flex items-center justify-between gap-3 rounded-xl px-3.5 py-2.5"
                        >
                          <div className="min-w-0">
                            <div className="flex h-6 flex-nowrap items-center gap-1.5 overflow-hidden whitespace-nowrap">
                              <span className="font-mono text-[13px] font-medium text-foreground tabular-nums">
                                {formatRelativeTime(rec.meta.created_at)}
                              </span>
                              <Chip size="sm" variant="soft" color="accent" className="shrink-0">
                                仅云端
                              </Chip>
                            </div>
                            <div className="mt-0.5 truncate font-mono text-[11px] text-muted tabular-nums">
                              {rec.meta.device_name} · {formatBytes(rec.meta.zip_bytes)}
                            </div>
                          </div>

                          <Button
                            size="sm"
                            variant="secondary"
                            isPending={isPulling}
                            isDisabled={busyAction !== null && !isPulling}
                            onPress={() =>
                              void pullSnapshot(activeGame.slug, rec.meta.id, true)
                            }
                            className="shrink-0 [&_svg]:size-3.5"
                          >
                            <CloudDownload />
                            {isPulling ? "拉取中" : "拉取恢复"}
                          </Button>
                        </Surface>
                      );
                    })}
                  </>
                )}
              </Card.Content>
            </Card>

            {/* Card 3: Save Paths & Registry */}
            <Card className="shrink-0 p-5">
              <Card.Header className="min-h-7 flex-row items-center justify-between gap-2">
                <Card.Title className="text-[15px]">存档位置与注册表</Card.Title>
                <span className="shrink-0 font-mono text-xs text-muted tabular-nums">
                  {saveFolders.length} 文件夹
                  {activeGame.registry_keys.length > 0
                    ? ` · ${activeGame.registry_keys.length} 注册表`
                    : ""}
                </span>
              </Card.Header>

              <Card.Content className="space-y-1.5 pt-2">
                {saveFolders.map((folderPath) => (
                  <Surface
                    key={folderPath}
                    variant="secondary"
                    className="flex items-center justify-between gap-2 rounded-xl px-3 py-2"
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-2">
                      <FolderOpen className="size-3.5 shrink-0 text-accent" />
                      <Tooltip>
                        <Tooltip.Trigger
                          onClick={() => void openSaveFolder(folderPath)}
                          className="min-w-0 cursor-pointer truncate text-left font-mono text-[12px] text-foreground transition-colors hover:text-accent"
                        >
                          {folderPath}
                        </Tooltip.Trigger>
                        <Tooltip.Content>{folderPath}</Tooltip.Content>
                      </Tooltip>
                    </div>

                    <div className="flex shrink-0 items-center gap-0.5">
                      <Tooltip>
                        <Button
                          isIconOnly
                          size="sm"
                          variant="ghost"
                          aria-label="复制路径"
                          onPress={() => {
                            void navigator.clipboard.writeText(folderPath);
                            notify.success("已复制存档目录路径");
                          }}
                          className="size-7 min-w-7 text-muted hover:text-foreground [&_svg]:size-3.5"
                        >
                          <Copy />
                        </Button>
                        <Tooltip.Content>复制路径</Tooltip.Content>
                      </Tooltip>

                      <Tooltip>
                        <Button
                          isIconOnly
                          size="sm"
                          variant="ghost"
                          aria-label="在资源管理器打开"
                          onPress={() => void openSaveFolder(folderPath)}
                          className="size-7 min-w-7 text-muted hover:text-accent [&_svg]:size-3.5"
                        >
                          <ExternalLink />
                        </Button>
                        <Tooltip.Content>打开文件夹</Tooltip.Content>
                      </Tooltip>
                    </div>
                  </Surface>
                ))}

                {activeGame.registry_keys.map((rk) => (
                  <Surface
                    key={rk.key_path}
                    variant="secondary"
                    className="flex items-center justify-between gap-2 rounded-xl px-3 py-2"
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-2">
                      <Chip size="sm" variant="soft" color="default" className="shrink-0 font-mono">
                        REG
                      </Chip>
                      <Tooltip>
                        <Tooltip.Trigger className="min-w-0 truncate font-mono text-[11.5px] text-muted">
                          {rk.key_path}
                        </Tooltip.Trigger>
                        <Tooltip.Content>{rk.key_path}</Tooltip.Content>
                      </Tooltip>
                    </div>
                    <Tooltip>
                      <Button
                        isIconOnly
                        size="sm"
                        variant="ghost"
                        aria-label="复制注册表路径"
                        onPress={() => {
                          void navigator.clipboard.writeText(rk.key_path);
                          notify.success("已复制注册表路径");
                        }}
                        className="size-7 min-w-7 shrink-0 text-muted hover:text-foreground [&_svg]:size-3.5"
                      >
                        <Copy />
                      </Button>
                      <Tooltip.Content>复制注册表键</Tooltip.Content>
                    </Tooltip>
                  </Surface>
                ))}
              </Card.Content>
            </Card>
          </>
        )}
      </div>
    </div>
  );
}
