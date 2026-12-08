import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangle,
  Archive,
  Check,
  ChevronDown,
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
import { useState } from "react";
import {
  api,
  fallbackGradientForSlug,
  formatBytes,
  formatExactTime,
  formatRelativeTime,
  toAssetUrl,
} from "../lib/api";
import { useAppStore } from "../store/useAppStore";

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
  const [showPaths, setShowPaths] = useState(true);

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
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={() => selectGame(null)}
            className="fixed inset-0 z-30 bg-black/28 backdrop-blur-[2px]"
          />

          <motion.aside
            key="drawer-panel"
            initial={{ x: 460, opacity: 0.9 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: 460, opacity: 0.9 }}
            transition={{ type: "spring", stiffness: 390, damping: 35 }}
            className="glass-elevated fixed bottom-3 right-3 top-14 z-40 flex w-[430px] max-w-[calc(100vw-24px)] flex-col overflow-hidden rounded-[24px]"
          >
            {/* Hero Banner */}
            <div className="relative h-40 shrink-0 overflow-hidden">
              {heroUrl ? (
                <img src={heroUrl} alt={game.name} className="h-full w-full object-cover" />
              ) : (
                <div
                  className={`h-full w-full bg-gradient-to-br ${fallbackGradientForSlug(game.slug)}`}
                />
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/35 to-black/15" />

              <button
                onClick={() => selectGame(null)}
                className="absolute right-3 top-3 flex h-8 w-8 items-center justify-center rounded-full bg-black/40 text-white backdrop-blur-md hover:bg-black/60"
                aria-label="关闭详情"
              >
                <X className="h-4 w-4" />
              </button>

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
              <button
                onClick={() => setConflictTarget(syncInfo)}
                className="mx-4 mt-3 flex items-center justify-between rounded-xl bg-[var(--danger)]/14 px-3.5 py-2.5 text-left text-[13px] font-medium text-[var(--danger)]"
              >
                <span className="flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4" />
                  <span>检测到多机存档冲突</span>
                </span>
                <span className="text-[12px] underline">处理</span>
              </button>
            )}

            {/* Primary Actions */}
            <div className="shrink-0 px-4 pt-4">
              <div className="flex items-center gap-2">
                <button
                  onClick={() => void handleBackup()}
                  disabled={busyAction !== null}
                  className="ios-btn-primary flex h-10 flex-1 items-center justify-center gap-2 rounded-xl text-[14px] font-medium disabled:opacity-50"
                >
                  {isBackingUp ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Archive className="h-4 w-4" />
                  )}
                  <span>一键备份</span>
                </button>

                <button
                  onClick={() => latestLocal && void restoreSnapshot(game.slug, latestLocal.id)}
                  disabled={!latestLocal || busyAction !== null}
                  className="ios-btn-glass flex h-10 flex-1 items-center justify-center gap-2 rounded-xl text-[14px] font-medium disabled:opacity-40"
                >
                  <RotateCcw className="h-4 w-4" />
                  <span>一键恢复</span>
                </button>

                <button
                  onClick={() => setShowNoteInput((v) => !v)}
                  title="备份备注"
                  className={`ios-btn-glass flex h-10 w-10 items-center justify-center rounded-xl ${
                    showNoteInput ? "text-[var(--accent)]" : ""
                  }`}
                >
                  <Pencil className="h-4 w-4" />
                </button>
              </div>

              {showNoteInput && (
                <div className="mt-2.5 flex items-center gap-2">
                  <input
                    type="text"
                    value={backupNote}
                    onChange={(e) => setBackupNote(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") void handleBackup();
                    }}
                    placeholder="备注节点（如：打女武神前）"
                    className="ios-input h-9 flex-1 rounded-xl px-3 text-[13px]"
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
                  <button
                    onClick={() => void removeCustomGame(game.id)}
                    className="text-[12px] text-[var(--danger)] hover:underline"
                  >
                    移除自定义游戏
                  </button>
                )}
              </div>

              {localSnaps.length === 0 && cloudOnlySnaps.length === 0 ? (
                <div className="glass-card rounded-2xl py-8 text-center text-[13px] text-[var(--text-secondary)]">
                  暂无备份快照
                </div>
              ) : (
                <div className="glass-card divide-y divide-[var(--glass-border)] overflow-hidden rounded-2xl">
                  {localSnaps.map((snap) => {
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
                              <div className="mt-2 flex items-center gap-1.5">
                                <input
                                  type="text"
                                  value={editingNoteText}
                                  onChange={(e) => setEditingNoteText(e.target.value)}
                                  onKeyDown={(e) => {
                                    if (e.key === "Enter") {
                                      void updateSnapshotMeta(game.slug, snap.id, editingNoteText);
                                      setEditingSnapId(null);
                                    }
                                  }}
                                  autoFocus
                                  className="ios-input h-7 flex-1 rounded-lg px-2 text-[12px]"
                                />
                                <button
                                  onClick={() => {
                                    void updateSnapshotMeta(game.slug, snap.id, editingNoteText);
                                    setEditingSnapId(null);
                                  }}
                                  className="flex h-7 w-7 items-center justify-center rounded-lg bg-[var(--accent)] text-white"
                                >
                                  <Check className="h-3.5 w-3.5" />
                                </button>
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

                          {/* Row compact icon controls */}
                          <div className="flex shrink-0 items-center gap-1">
                            <button
                              onClick={() =>
                                void updateSnapshotMeta(game.slug, snap.id, undefined, !snap.starred)
                              }
                              title={snap.starred ? "取消星标保护" : "星标保护（不自动清理）"}
                              className={`flex h-7 w-7 items-center justify-center rounded-lg hover:bg-[var(--glass-hover)] ${
                                snap.starred ? "text-[var(--warning)]" : "text-[var(--text-secondary)]"
                              }`}
                            >
                              <Star className={`h-3.5 w-3.5 ${snap.starred ? "fill-current" : ""}`} />
                            </button>

                            <button
                              onClick={() => {
                                setEditingSnapId(snap.id);
                                setEditingNoteText(snap.note ?? "");
                              }}
                              title="编辑备注"
                              className="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--glass-hover)]"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>

                            {canCloud && !isInCloud && (
                              <button
                                onClick={() => void pushSnapshot(game.slug, snap.id)}
                                disabled={busyAction !== null}
                                title="上传到 GitHub"
                                className="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--accent)] hover:bg-[var(--glass-hover)] disabled:opacity-40"
                              >
                                {isPushing ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <CloudUpload className="h-3.5 w-3.5" />
                                )}
                              </button>
                            )}

                            <button
                              onClick={() => void restoreSnapshot(game.slug, snap.id)}
                              disabled={busyAction !== null}
                              title="恢复此快照"
                              className="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--text-primary)] hover:bg-[var(--glass-hover)] disabled:opacity-40"
                            >
                              {isRestoring ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <RotateCcw className="h-3.5 w-3.5" />
                              )}
                            </button>

                            <button
                              onClick={() => void deleteSnapshot(game.slug, snap.id)}
                              disabled={busyAction !== null}
                              title="删除快照"
                              className="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--danger)]/15 hover:text-[var(--danger)] disabled:opacity-40"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}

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

                        <button
                          onClick={() => void pullSnapshot(game.slug, rec.meta.id, true)}
                          disabled={busyAction !== null}
                          className="ios-btn-glass flex h-7 items-center gap-1.5 rounded-lg px-2.5 text-[12px] font-medium text-[var(--accent)] disabled:opacity-40"
                        >
                          {isPulling ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <CloudDownload className="h-3.5 w-3.5" />
                          )}
                          <span>拉取恢复</span>
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Clickable save paths section */}
              <div className="mt-4">
                <button
                  onClick={() => setShowPaths((v) => !v)}
                  className="flex w-full items-center justify-between px-1 text-[12px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                >
                  <span className="flex items-center gap-1.5">
                    <FolderOpen className="h-3.5 w-3.5" />
                    <span>
                      存档位置 ({saveFolders.length} 文件夹
                      {game.registry_keys.length > 0 ? ` · ${game.registry_keys.length} 注册表` : ""})
                    </span>
                  </span>
                  <ChevronDown
                    className={`h-3.5 w-3.5 transition-transform ${showPaths ? "rotate-180" : ""}`}
                  />
                </button>
                {showPaths && (
                  <div className="glass-card mt-2 divide-y divide-[var(--glass-border)] overflow-hidden rounded-2xl text-[12px]">
                    {saveFolders.map((folderPath) => (
                      <button
                        key={folderPath}
                        onClick={() => void openSaveFolder(folderPath)}
                        className="group flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left transition-colors hover:bg-[var(--glass-hover)]"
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
                        className="truncate px-3 py-2 text-[11px] text-[var(--text-secondary)]"
                      >
                        REG: {rk.key_path}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}
