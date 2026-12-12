import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangle,
  Archive,
  Check,
  CloudDownload,
  CloudUpload,
  ExternalLink,
  FolderOpen,
  Laptop,
  Loader2,
  Pencil,
  RotateCcw,
  Star,
  Trash2,
  X,
} from "lucide-react";
import { useEffect, useState } from "react";
import {
  GlassAccordion,
  GlassAccordionContent,
  GlassAccordionItem,
  GlassAccordionTrigger,
} from "@/components/liquid-glass/glass-accordion";
import { GlassButton } from "@/components/liquid-glass/glass-button";
import {
  GlassButtonGroup,
  GlassButtonGroupItem,
  GlassButtonGroupSeparator,
} from "@/components/liquid-glass/glass-button-group";
import { GlassInput } from "@/components/liquid-glass/glass-input";
import {
  api,
  fallbackGradientForSlug,
  formatBytes,
  formatExactTime,
  formatRelativeTime,
  toAssetUrl,
} from "../lib/api";
import { useAppStore } from "../store/useAppStore";

const INITIAL_SNAPSHOT_LIMIT = 10;

export function GameDetailDrawer() {
  const selectedSlug = useAppStore((s) => s.selectedGameSlug);
  const selectGame = useAppStore((s) => s.selectGame);
  const games = useAppStore((s) => s.games);
  const snapshotsBySlug = useAppStore((s) => s.snapshotsBySlug);
  const syncBySlug = useAppStore((s) => s.syncBySlug);
  const coversBySlug = useAppStore((s) => s.coversBySlug);
  const githubStatus = useAppStore((s) => s.githubStatus);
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

  const [backupNote, setBackupNote] = useState("");
  const [showNoteInput, setShowNoteInput] = useState(false);
  const [editingSnapId, setEditingSnapId] = useState<string | null>(null);
  const [editingNoteText, setEditingNoteText] = useState("");
  const [showAllSnapshots, setShowAllSnapshots] = useState(false);

  useEffect(() => {
    setShowAllSnapshots(false);
    setEditingSnapId(null);
    setShowNoteInput(false);
    setBackupNote("");
  }, [selectedSlug]);

  const openSaveFolder = async (targetPath: string) => {
    try {
      await api.openInExplorer(targetPath);
    } catch (e) {
      showToast("error", String(e));
    }
  };

  const game = selectedSlug ? games.find((g) => g.slug === selectedSlug) ?? null : null;
  const localSnaps = selectedSlug ? snapshotsBySlug[selectedSlug] ?? [] : [];
  const syncInfo = selectedSlug ? syncBySlug[selectedSlug] : undefined;
  const coverAssets = selectedSlug ? coversBySlug[selectedSlug] : undefined;

  const localIds = new Set(localSnaps.map((s) => s.id));
  const cloudOnlySnaps = (syncInfo?.remote_snapshots ?? []).filter(
    (r) => !localIds.has(r.meta.id)
  );
  const cloudIds = new Set((syncInfo?.remote_snapshots ?? []).map((r) => r.meta.id));

  // Normalize all save entries into unique Windows directory paths for display & opening
  const saveFolders: string[] = [];
  if (game) {
    const seen = new Set<string>();
    for (const sp of game.save_paths) {
      const normalized = sp.resolved_path.replace(/\//g, "\\").replace(/\\+$/, "");
      let dirPath = normalized;
      if (!sp.is_dir) {
        const lastSep = normalized.lastIndexOf("\\");
        if (lastSep > 2) {
          dirPath = normalized.slice(0, lastSep);
        }
      }
      const key = dirPath.toLowerCase();
      if (dirPath && !seen.has(key)) {
        seen.add(key);
        saveFolders.push(dirPath);
      }
    }
  }

  const heroUrl = toAssetUrl(coverAssets?.hero_path ?? coverAssets?.cover_path);
  const latestLocal = localSnaps[0] ?? null;
  const isBackingUp = game ? busyAction === `backup:${game.slug}` : false;
  const canCloud = Boolean(githubStatus?.connected && githubStatus.repo_exists);

  const handleBackup = async () => {
    if (!game) return;
    const ok = await backupGame(game, backupNote.trim() || undefined);
    if (ok) {
      setBackupNote("");
      setShowNoteInput(false);
    }
  };

  return (
    <AnimatePresence>
      {game && (
        <>
          <motion.div
            key="drawer-backdrop"
            data-glass-skip=""
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16, ease: "easeOut" }}
            onClick={() => selectGame(null)}
            className="fixed inset-0 z-30 bg-black/28"
          />

          <motion.aside
            key="drawer-panel"
            initial={{ x: 36 }}
            animate={{ x: 0 }}
            exit={{ x: 36, opacity: 0 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            onAnimationComplete={() => {
              if (game) {
                window.dispatchEvent(new Event("resize"));
              }
            }}
            className="glass-elevated fixed bottom-3 right-3 top-14 z-40 flex w-[430px] max-w-[calc(100vw-24px)] flex-col overflow-hidden rounded-[24px]"
          >
            {/* Hero Banner */}
            <div className="relative h-40 shrink-0 overflow-hidden">
              {heroUrl ? (
                <img
                  src={heroUrl}
                  alt={game.name}
                  decoding="async"
                  className="h-full w-full object-cover"
                />
              ) : (
                <div
                  className={`h-full w-full bg-gradient-to-br ${fallbackGradientForSlug(game.slug)}`}
                />
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/35 to-black/15" />

              <div className="absolute right-3 top-3" data-theme="dark">
                <GlassButton
                  size="sm"
                  material="clear"
                  onClick={() => selectGame(null)}
                  icon={<X />}
                  aria-label="关闭详情"
                />
              </div>

              <div className="absolute inset-x-4 bottom-3.5">
                <h2 className="line-clamp-1 text-[19px] font-semibold text-white">{game.name}</h2>
                <div className="tabular mt-1 flex items-center gap-3 text-[12px] text-white/75">
                  <span>{game.file_count} 个文件</span>
                  <span>{formatBytes(game.total_bytes)}</span>
                  <span>{formatRelativeTime(game.last_modified)}</span>
                </div>
              </div>
            </div>

            {/* Conflict Banner if diverged */}
            {syncInfo?.state === "conflict" && (
              <div className="mx-4 mt-3 flex items-center justify-between gap-2 rounded-2xl bg-[var(--danger)]/12 px-3.5 py-2 text-[13px] font-medium text-[var(--danger)]">
                <span className="flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  <span>检测到多机存档冲突</span>
                </span>
                <GlassButton
                  size="sm"
                  material="tinted"
                  onClick={() => setConflictTarget(syncInfo)}
                  className="bg-[#E53935] text-white dark:bg-[#FF453A]"
                >
                  处理
                </GlassButton>
              </div>
            )}

            {/* Primary Actions */}
            <div className="shrink-0 px-4 pt-4">
              <div className="flex items-center gap-2">
                <GlassButton
                  size="md"
                  material="tinted"
                  onClick={() => void handleBackup()}
                  disabled={busyAction !== null}
                  icon={isBackingUp ? <Loader2 className="animate-spin" /> : <Archive />}
                  iconPosition="start"
                  className="flex-1 bg-[#007AFF] text-white dark:bg-[#0A84FF]"
                >
                  {isBackingUp ? "备份中..." : "一键备份"}
                </GlassButton>

                <GlassButton
                  size="md"
                  material="clear"
                  onClick={() => latestLocal && void restoreSnapshot(game.slug, latestLocal.id)}
                  disabled={!latestLocal || busyAction !== null}
                  icon={<RotateCcw />}
                  iconPosition="start"
                  className="flex-1"
                >
                  一键恢复
                </GlassButton>

                <GlassButton
                  size="md"
                  material={showNoteInput ? "tinted" : "clear"}
                  onClick={() => setShowNoteInput((v) => !v)}
                  icon={<Pencil />}
                  title="备份备注"
                  aria-label="备份备注"
                  className={showNoteInput ? "bg-[#007AFF] text-white dark:bg-[#0A84FF]" : undefined}
                />
              </div>

              {showNoteInput && (
                <div className="mt-2.5 flex items-center gap-2">
                  <GlassInput
                    size="sm"
                    value={backupNote}
                    onValueChange={setBackupNote}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") void handleBackup();
                    }}
                    placeholder="备注节点（如：打女武神前）"
                    clearLabel="清空备注"
                    aria-label="备份备注"
                    className="w-full"
                  />
                </div>
              )}
            </div>

            {/* Time Machine List */}
            <div className="flex-1 overflow-y-auto px-4 py-4">
              <div className="mb-2 flex items-center justify-between px-1">
                <span className="text-[12px] font-medium text-[var(--text-secondary)]">
                  时光机快照 ({localSnaps.length})
                </span>
                {game.custom && (
                  <GlassButton
                    size="sm"
                    material="clear"
                    onClick={() => void removeCustomGame(game.id)}
                    icon={<Trash2 />}
                    iconPosition="start"
                    className="text-rose-600 dark:text-rose-400"
                  >
                    移除自定义
                  </GlassButton>
                )}
              </div>

              {localSnaps.length === 0 && cloudOnlySnaps.length === 0 ? (
                <div className="glass-card rounded-2xl py-8 text-center text-[13px] text-[var(--text-secondary)]">
                  暂无备份快照
                </div>
              ) : (
                <div className="glass-card divide-y divide-[var(--glass-border)] rounded-2xl">
                  {(showAllSnapshots
                    ? localSnaps
                    : localSnaps.slice(0, INITIAL_SNAPSHOT_LIMIT)
                  ).map((snap) => {
                    const isRestoring = busyAction === `restore:${snap.id}`;
                    const isPushing = busyAction === `push:${snap.id}`;
                    const isInCloud = cloudIds.has(snap.id);
                    const isEditing = editingSnapId === snap.id;

                    return (
                      <div key={snap.id} className="px-3.5 py-3">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5">
                              <span
                                className="tabular text-[13px] font-semibold"
                                title={formatExactTime(snap.created_at)}
                              >
                                {formatRelativeTime(snap.created_at)}
                              </span>
                              {snap.is_pre_restore && (
                                <span className="rounded-full bg-[var(--warning)]/18 px-2 py-0.5 text-[10px] font-medium text-[var(--warning)]">
                                  自动保护
                                </span>
                              )}
                              {isInCloud && (
                                <span className="h-2 w-2 rounded-full bg-[var(--success)]" title="已同步云端" />
                              )}
                            </div>

                            <div className="tabular mt-0.5 flex items-center gap-2 text-[11px] text-[var(--text-secondary)]">
                              <span className="flex items-center gap-1">
                                <Laptop className="h-3 w-3" />
                                {snap.device_name}
                              </span>
                              <span>{formatBytes(snap.zip_bytes)}</span>
                              <span>{snap.file_count} 文件</span>
                            </div>

                            {isEditing ? (
                              <div className="mt-2 flex items-center gap-2">
                                <GlassInput
                                  size="sm"
                                  value={editingNoteText}
                                  onValueChange={setEditingNoteText}
                                  onKeyDown={(e) => {
                                    if (e.key === "Enter") {
                                      void updateSnapshotMeta(game.slug, snap.id, editingNoteText);
                                      setEditingSnapId(null);
                                    }
                                  }}
                                  autoFocus
                                  clearLabel="清空备注"
                                  aria-label="编辑快照备注"
                                  className="min-w-0 flex-1"
                                />
                                <GlassButton
                                  size="sm"
                                  material="tinted"
                                  onClick={() => {
                                    void updateSnapshotMeta(game.slug, snap.id, editingNoteText);
                                    setEditingSnapId(null);
                                  }}
                                  icon={<Check />}
                                  aria-label="保存备注"
                                  className="bg-[#007AFF] text-white dark:bg-[#0A84FF]"
                                />
                              </div>
                            ) : (
                              snap.note && (
                                <button
                                  onClick={() => {
                                    setEditingSnapId(snap.id);
                                    setEditingNoteText(snap.note ?? "");
                                  }}
                                  className="mt-1.5 inline-block rounded-full bg-[var(--glass-input)] px-2.5 py-0.5 text-[11px] text-[var(--text-primary)] hover:bg-[var(--glass-hover)]"
                                >
                                  {snap.note}
                                </button>
                              )
                            )}
                          </div>

                          {/* Row compact glass button group */}
                          <GlassButtonGroup
                            aria-label="快照快捷操作"
                            size="sm"
                            material="clear"
                            className="shrink-0"
                          >
                            <GlassButtonGroupItem
                              onClick={() =>
                                void updateSnapshotMeta(game.slug, snap.id, undefined, !snap.starred)
                              }
                              title={snap.starred ? "取消星标保护" : "星标保护（不自动清理）"}
                              aria-label={snap.starred ? "取消星标保护" : "星标保护"}
                              className={`px-2 ${snap.starred ? "text-amber-500 dark:text-amber-400" : ""}`}
                            >
                              <Star className={snap.starred ? "fill-current" : undefined} />
                            </GlassButtonGroupItem>

                            <GlassButtonGroupItem
                              onClick={() => {
                                setEditingSnapId(snap.id);
                                setEditingNoteText(snap.note ?? "");
                              }}
                              title="编辑备注"
                              aria-label="编辑备注"
                              className="px-2"
                            >
                              <Pencil />
                            </GlassButtonGroupItem>

                            {canCloud && !isInCloud && (
                              <GlassButtonGroupItem
                                onClick={() => void pushSnapshot(game.slug, snap.id)}
                                disabled={busyAction !== null}
                                title="上传到 GitHub"
                                aria-label="上传到 GitHub"
                                className="px-2 text-[#007AFF] dark:text-[#0A84FF]"
                              >
                                {isPushing ? <Loader2 className="animate-spin" /> : <CloudUpload />}
                              </GlassButtonGroupItem>
                            )}

                            <GlassButtonGroupItem
                              onClick={() => void restoreSnapshot(game.slug, snap.id)}
                              disabled={busyAction !== null}
                              title="恢复此快照"
                              aria-label="恢复此快照"
                              className="px-2"
                            >
                              {isRestoring ? <Loader2 className="animate-spin" /> : <RotateCcw />}
                            </GlassButtonGroupItem>

                            <GlassButtonGroupSeparator />

                            <GlassButtonGroupItem
                              onClick={() => void deleteSnapshot(game.slug, snap.id)}
                              disabled={busyAction !== null}
                              title="删除快照"
                              aria-label="删除快照"
                              className="px-2 text-rose-600/85 hover:text-rose-600 dark:text-rose-400/85 dark:hover:text-rose-300"
                            >
                              <Trash2 />
                            </GlassButtonGroupItem>
                          </GlassButtonGroup>
                        </div>
                      </div>
                    );
                  })}

                  {!showAllSnapshots && localSnaps.length > INITIAL_SNAPSHOT_LIMIT && (
                    <div className="flex justify-center px-3.5 py-2.5">
                      <GlassButton
                        size="sm"
                        material="clear"
                        onClick={() => setShowAllSnapshots(true)}
                      >
                        {`展开其余 ${localSnaps.length - INITIAL_SNAPSHOT_LIMIT} 条快照`}
                      </GlassButton>
                    </div>
                  )}

                  {cloudOnlySnaps.map((rec) => {
                    const isPulling = busyAction === `pull:${rec.meta.id}`;
                    return (
                      <div key={rec.meta.id} className="flex items-center justify-between px-3.5 py-3">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="tabular text-[13px] font-medium">
                              {formatRelativeTime(rec.meta.created_at)}
                            </span>
                            <span className="rounded-full bg-[var(--accent)]/15 px-2 py-0.5 text-[10px] font-medium text-[var(--accent)]">
                              仅云端
                            </span>
                          </div>
                          <div className="tabular mt-0.5 text-[11px] text-[var(--text-secondary)]">
                            {rec.meta.device_name} · {formatBytes(rec.meta.zip_bytes)}
                          </div>
                        </div>

                        <GlassButton
                          size="sm"
                          material="clear"
                          onClick={() => void pullSnapshot(game.slug, rec.meta.id, true)}
                          disabled={busyAction !== null}
                          icon={
                            isPulling ? (
                              <Loader2 className="animate-spin text-[#007AFF] dark:text-[#0A84FF]" />
                            ) : (
                              <CloudDownload className="text-[#007AFF] dark:text-[#0A84FF]" />
                            )
                          }
                          iconPosition="start"
                        >
                          {isPulling ? "拉取中" : "拉取恢复"}
                        </GlassButton>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Clickable save paths accordion */}
              <div className="mt-4">
                <GlassAccordion variant="tiles" defaultValue={["paths"]}>
                  <GlassAccordionItem value="paths">
                    <GlassAccordionTrigger className="items-center text-[13px]! font-medium hover:no-underline">
                      <span className="flex items-center gap-1.5">
                        <FolderOpen className="h-3.5 w-3.5 opacity-70" />
                        <span>
                          存档位置 ({saveFolders.length} 文件夹
                          {game.registry_keys.length > 0 ? ` · ${game.registry_keys.length} 注册表` : ""})
                        </span>
                      </span>
                    </GlassAccordionTrigger>
                    <GlassAccordionContent className="text-[12px]!">
                      <div className="divide-y divide-[var(--glass-border)] pt-1">
                        {saveFolders.map((folderPath) => (
                          <button
                            key={folderPath}
                            onClick={() => void openSaveFolder(folderPath)}
                            className="group flex w-full items-center justify-between gap-2 py-2 text-left transition-colors hover:text-[var(--accent)]"
                            title={`点击打开文件夹：${folderPath}`}
                          >
                            <span className="truncate text-[var(--text-primary)] group-hover:text-[var(--accent)]">
                              {folderPath}
                            </span>
                            <ExternalLink className="h-3.5 w-3.5 shrink-0 text-[var(--text-secondary)] group-hover:text-[var(--accent)]" />
                          </button>
                        ))}
                        {game.registry_keys.map((rk) => (
                          <div
                            key={rk.key_path}
                            className="truncate py-2 text-[11px] text-[var(--text-secondary)]"
                          >
                            REG: {rk.key_path}
                          </div>
                        ))}
                      </div>
                    </GlassAccordionContent>
                  </GlassAccordionItem>
                </GlassAccordion>
              </div>
            </div>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}
