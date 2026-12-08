import {
  AlertTriangle,
  CheckCircle2,
  Cloud,
  CloudDownload,
  CloudUpload,
  Github,
  Loader2,
  Plus,
  RefreshCw,
} from "lucide-react";
import { useState } from "react";
import { api, formatBytes, formatRelativeTime } from "../lib/api";
import { useAppStore } from "../store/useAppStore";
import type { GameSyncState } from "../types";

const STATE_META: Record<GameSyncState, { label: string; color: string }> = {
  synced: { label: "已同步", color: "text-[var(--success)]" },
  local_ahead: { label: "待上传", color: "text-[var(--warning)]" },
  local_only: { label: "仅本地", color: "text-[var(--accent)]" },
  remote_ahead: { label: "云端有新版", color: "text-[var(--accent)]" },
  remote_only: { label: "仅云端", color: "text-[var(--accent)]" },
  conflict: { label: "多机冲突", color: "text-[var(--danger)]" },
};

export function SyncPanel() {
  const githubStatus = useAppStore((s) => s.githubStatus);
  const config = useAppStore((s) => s.config);
  const syncBySlug = useAppStore((s) => s.syncBySlug);
  const busyAction = useAppStore((s) => s.busyAction);
  const refreshGitHub = useAppStore((s) => s.refreshGitHub);
  const syncAll = useAppStore((s) => s.syncAll);
  const pushSnapshot = useAppStore((s) => s.pushSnapshot);
  const pullSnapshot = useAppStore((s) => s.pullSnapshot);
  const setConflictTarget = useAppStore((s) => s.setConflictTarget);
  const showToast = useAppStore((s) => s.showToast);

  const [patInput, setPatInput] = useState("");
  const [repoInput, setRepoInput] = useState(config?.github_repo ?? "gamesave-vault");
  const [connecting, setConnecting] = useState(false);
  const [creatingRepo, setCreatingRepo] = useState(false);

  const summaries = Object.values(syncBySlug);

  const handleConnect = async () => {
    if (!patInput.trim()) return;
    setConnecting(true);
    try {
      const st = await api.githubConnect(patInput.trim(), repoInput.trim() || undefined);
      setPatInput("");
      await refreshGitHub();
      showToast("success", `已连接 GitHub (@${st.username})`);
    } catch (e) {
      showToast("error", String(e));
    } finally {
      setConnecting(false);
    }
  };

  const handleCreateRepo = async () => {
    setCreatingRepo(true);
    try {
      const full = await api.githubCreateRepo(repoInput.trim() || undefined);
      await refreshGitHub();
      showToast("success", `已创建私有仓库 ${full}`);
    } catch (e) {
      showToast("error", String(e));
    } finally {
      setCreatingRepo(false);
    }
  };

  return (
    <div className="flex h-full flex-col overflow-y-auto px-6 py-5">
      {/* GitHub Connection Card */}
      <div className="glass-card rounded-2xl p-5">
        {!githubStatus?.connected ? (
          <div className="space-y-3.5">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-black/85 text-white dark:bg-white dark:text-black">
                <Github className="h-5 w-5" />
              </div>
              <div className="text-[15px] font-semibold">连接 GitHub 私有仓库</div>
            </div>

            <div className="grid gap-2.5 sm:grid-cols-2">
              <input
                type="password"
                value={patInput}
                onChange={(e) => setPatInput(e.target.value)}
                placeholder="粘贴 GitHub PAT (需 repo 权限)"
                className="ios-input h-10 rounded-xl px-3.5 text-[13px]"
              />
              <input
                type="text"
                value={repoInput}
                onChange={(e) => setRepoInput(e.target.value)}
                placeholder="私有仓库名 (默认 gamesave-vault)"
                className="ios-input h-10 rounded-xl px-3.5 text-[13px]"
              />
            </div>

            <div className="flex items-center justify-between">
              {githubStatus?.error ? (
                <span className="text-[12px] text-[var(--danger)]">{githubStatus.error}</span>
              ) : (
                <span className="text-[12px] text-[var(--text-secondary)]">
                  令牌加密存于 Windows 凭据管理器
                </span>
              )}
              <button
                onClick={() => void handleConnect()}
                disabled={connecting || !patInput.trim()}
                className="ios-btn-primary flex h-9 items-center gap-2 rounded-xl px-4 text-[13px] font-medium disabled:opacity-50"
              >
                {connecting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>连接</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              {githubStatus.avatar_url ? (
                <img
                  src={githubStatus.avatar_url}
                  alt={githubStatus.username ?? ""}
                  className="h-10 w-10 rounded-full border border-[var(--glass-border)]"
                />
              ) : (
                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[var(--accent)] text-white">
                  <Cloud className="h-5 w-5" />
                </div>
              )}
              <div>
                <div className="text-[14px] font-semibold">
                  {githubStatus.repo_owner}/{githubStatus.repo_name}
                </div>
                <div className="text-[12px] text-[var(--text-secondary)]">
                  {githubStatus.repo_exists ? "私有仓库已就绪" : "仓库尚未创建"}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {!githubStatus.repo_exists ? (
                <button
                  onClick={() => void handleCreateRepo()}
                  disabled={creatingRepo}
                  className="ios-btn-primary flex h-9 items-center gap-1.5 rounded-xl px-4 text-[13px] font-medium"
                >
                  {creatingRepo ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Plus className="h-3.5 w-3.5" />
                  )}
                  <span>一键创建私有库</span>
                </button>
              ) : (
                <>
                  <button
                    onClick={() => void refreshGitHub()}
                    disabled={busyAction !== null}
                    className="ios-btn-glass flex h-9 w-9 items-center justify-center rounded-xl"
                    title="刷新云端状态"
                  >
                    <RefreshCw className="h-4 w-4" />
                  </button>
                  <button
                    onClick={() => void syncAll()}
                    disabled={busyAction !== null}
                    className="ios-btn-primary flex h-9 items-center gap-1.5 rounded-xl px-4 text-[13px] font-medium disabled:opacity-50"
                  >
                    {busyAction === "sync_all" ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Cloud className="h-4 w-4" />
                    )}
                    <span>全部同步</span>
                  </button>
                </>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Sync List */}
      {githubStatus?.connected && githubStatus.repo_exists && (
        <div className="mt-5">
          {summaries.length === 0 ? (
            <div className="glass-card rounded-2xl py-12 text-center text-[13px] text-[var(--text-secondary)]">
              暂无本地或云端快照，先在游戏库备份一款游戏
            </div>
          ) : (
            <div className="glass-card divide-y divide-[var(--glass-border)] overflow-hidden rounded-2xl">
              {summaries.map((item) => {
                const st = STATE_META[item.state];
                const latest = item.local_latest ?? item.remote_latest;

                return (
                  <div
                    key={item.game_slug}
                    className="flex items-center justify-between gap-4 px-4 py-3.5"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="truncate text-[14px] font-semibold">
                          {item.game_name}
                        </span>
                        <span className={`text-[12px] font-medium ${st.color}`}>
                          {st.label}
                        </span>
                      </div>
                      <div className="tabular mt-0.5 text-[12px] text-[var(--text-secondary)]">
                        本地 {item.local_count} · 云端 {item.remote_count}
                        {latest ? ` · ${formatBytes(latest.zip_bytes)} · ${formatRelativeTime(latest.created_at)}` : ""}
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      {item.state === "conflict" && (
                        <button
                          onClick={() => setConflictTarget(item)}
                          className="flex h-8 items-center gap-1.5 rounded-xl bg-[var(--danger)] px-3 text-[12px] font-medium text-white"
                        >
                          <AlertTriangle className="h-3.5 w-3.5" />
                          <span>解决冲突</span>
                        </button>
                      )}

                      {(item.state === "local_ahead" || item.state === "local_only") &&
                        item.local_latest && (
                          <button
                            onClick={() => void pushSnapshot(item.game_slug, item.local_latest!.id)}
                            disabled={busyAction !== null}
                            className="ios-btn-primary flex h-8 items-center gap-1.5 rounded-xl px-3 text-[12px] font-medium disabled:opacity-50"
                          >
                            <CloudUpload className="h-3.5 w-3.5" />
                            <span>上传</span>
                          </button>
                        )}

                      {(item.state === "remote_ahead" || item.state === "remote_only") &&
                        item.remote_latest && (
                          <button
                            onClick={() =>
                              void pullSnapshot(item.game_slug, item.remote_latest!.id, true)
                            }
                            disabled={busyAction !== null}
                            className="ios-btn-glass flex h-8 items-center gap-1.5 rounded-xl px-3 text-[12px] font-medium text-[var(--accent)] disabled:opacity-50"
                          >
                            <CloudDownload className="h-3.5 w-3.5" />
                            <span>拉取恢复</span>
                          </button>
                        )}

                      {item.state === "synced" && (
                        <CheckCircle2 className="h-4 w-4 text-[var(--success)]" />
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
