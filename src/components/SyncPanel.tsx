import { openUrl } from "@tauri-apps/plugin-opener";
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Cloud,
  CloudDownload,
  CloudUpload,
  ExternalLink,
  Github,
  Loader2,
  Plus,
  RefreshCw,
} from "lucide-react";
import { useState } from "react";
import {
  GlassAccordion,
  GlassAccordionContent,
  GlassAccordionItem,
  GlassAccordionTrigger,
} from "@/components/liquid-glass/glass-accordion";
import { GlassButton } from "@/components/liquid-glass/glass-button";
import { GlassInput } from "@/components/liquid-glass/glass-input";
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
              <GlassInput
                size="md"
                type="password"
                value={patInput}
                onValueChange={setPatInput}
                placeholder="粘贴 GitHub PAT (需 repo 权限)"
                clearLabel="清空令牌"
                aria-label="GitHub PAT 令牌"
                className="w-full"
              />
              <GlassInput
                size="md"
                value={repoInput}
                onValueChange={setRepoInput}
                placeholder="私有仓库名 (默认 gamesave-vault)"
                clearLabel="清空仓库名"
                aria-label="私有仓库名"
                className="w-full"
              />
            </div>

            <div className="flex items-center justify-between gap-3">
              {githubStatus?.error ? (
                <span className="text-[12px] text-[var(--danger)]">{githubStatus.error}</span>
              ) : (
                <span className="text-[12px] text-[var(--text-secondary)]">
                  令牌加密存于 Windows 凭据管理器
                </span>
              )}
              <GlassButton
                size="sm"
                material="tinted"
                onClick={() => void handleConnect()}
                disabled={connecting || !patInput.trim()}
                icon={connecting ? <Loader2 className="animate-spin" /> : undefined}
                iconPosition="start"
                className="bg-[#007AFF] text-white dark:bg-[#0A84FF]"
              >
                {connecting ? "连接中..." : "连接"}
              </GlassButton>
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
                <GlassButton
                  size="sm"
                  material="tinted"
                  onClick={() => void handleCreateRepo()}
                  disabled={creatingRepo}
                  icon={creatingRepo ? <Loader2 className="animate-spin" /> : <Plus />}
                  iconPosition="start"
                  className="bg-[#007AFF] text-white dark:bg-[#0A84FF]"
                >
                  {creatingRepo ? "创建中..." : "一键创建私有库"}
                </GlassButton>
              ) : (
                <>
                  <GlassButton
                    size="sm"
                    material="clear"
                    onClick={() => void refreshGitHub()}
                    disabled={busyAction !== null}
                    icon={<RefreshCw />}
                    title="刷新云端状态"
                    aria-label="刷新云端状态"
                  />
                  <GlassButton
                    size="sm"
                    material="tinted"
                    onClick={() => void syncAll()}
                    disabled={busyAction !== null}
                    icon={busyAction === "sync_all" ? <Loader2 className="animate-spin" /> : <Cloud />}
                    iconPosition="start"
                    className="bg-[#007AFF] text-white dark:bg-[#0A84FF]"
                  >
                    {busyAction === "sync_all" ? "同步中..." : "全部同步"}
                  </GlassButton>
                </>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Collapsible GitHub PAT Connection Guide */}
      <div className="mt-3">
        <GlassAccordion variant="tiles">
          <GlassAccordionItem value="pat-guide">
            <GlassAccordionTrigger className="items-center text-[13px]! font-medium hover:no-underline">
              <span className="flex items-center gap-2">
                <BookOpen className="h-4 w-4 text-[var(--accent)]" />
                <span>连接教程：如何获取 GitHub PAT 令牌</span>
              </span>
            </GlassAccordionTrigger>
            <GlassAccordionContent className="text-[13px]!">
              <div className="space-y-2.5 pt-1 leading-relaxed text-[var(--text-secondary)]">
                <ol className="list-decimal space-y-1.5 pl-4">
                  <li>
                    点击下方按钮进入 GitHub 的{" "}
                    <strong className="text-[var(--text-primary)]">
                      Personal Access Token (Classic)
                    </strong>{" "}
                    创建页面。
                  </li>
                  <li>
                    <strong className="text-[var(--text-primary)]">Expiration</strong> 建议选长期或 No
                    expiration，确保勾选 <strong className="text-[var(--text-primary)]">repo</strong>{" "}
                    权限（用于读写私有存档库与大文件 Releases）。
                  </li>
                  <li>
                    点击页面底部{" "}
                    <strong className="text-[var(--text-primary)]">Generate token</strong>，复制生成的{" "}
                    <code className="rounded bg-[var(--glass-input)] px-1.5 py-0.5 text-[12px] text-[var(--text-primary)]">
                      ghp_...
                    </code>{" "}
                    令牌粘贴到上方输入框并点击「连接」。
                  </li>
                  <li>
                    首次连接后若提示仓库尚未创建，点击「一键创建私有库」即可自动建库；后续 &gt;5MB
                    中大体积 3A 存档会自动走 Releases 原始二进制通道加速上传（免 Base64 膨胀，单档支持
                    2GB）。
                  </li>
                </ol>

                <div className="pt-1">
                  <GlassButton
                    size="sm"
                    material="clear"
                    onClick={() =>
                      void openUrl(
                        "https://github.com/settings/tokens/new?description=GameSave+Manager&scopes=repo"
                      )
                    }
                    icon={<ExternalLink className="text-[#007AFF] dark:text-[#0A84FF]" />}
                    iconPosition="start"
                  >
                    打开 GitHub 一键创建 PAT 页面
                  </GlassButton>
                </div>
              </div>
            </GlassAccordionContent>
          </GlassAccordionItem>
        </GlassAccordion>
      </div>

      {/* Sync List */}
      {githubStatus?.connected && githubStatus.repo_exists && (
        <div className="mt-5">
          {summaries.length === 0 ? (
            <div className="glass-card rounded-2xl py-12 text-center text-[13px] text-[var(--text-secondary)]">
              暂无本地或云端快照，先在游戏库备份一款游戏
            </div>
          ) : (
            <div className="glass-card divide-y divide-[var(--glass-border)] rounded-2xl">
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
                        <GlassButton
                          size="sm"
                          material="tinted"
                          onClick={() => setConflictTarget(item)}
                          icon={<AlertTriangle />}
                          iconPosition="start"
                          className="bg-[#E53935] text-white dark:bg-[#FF453A]"
                        >
                          解决冲突
                        </GlassButton>
                      )}

                      {(item.state === "local_ahead" || item.state === "local_only") &&
                        item.local_latest && (
                          <GlassButton
                            size="sm"
                            material="tinted"
                            onClick={() => void pushSnapshot(item.game_slug, item.local_latest!.id)}
                            disabled={busyAction !== null}
                            icon={<CloudUpload />}
                            iconPosition="start"
                            className="bg-[#007AFF] text-white dark:bg-[#0A84FF]"
                          >
                            上传
                          </GlassButton>
                        )}

                      {(item.state === "remote_ahead" || item.state === "remote_only") &&
                        item.remote_latest && (
                          <GlassButton
                            size="sm"
                            material="clear"
                            onClick={() =>
                              void pullSnapshot(item.game_slug, item.remote_latest!.id, true)
                            }
                            disabled={busyAction !== null}
                            icon={<CloudDownload className="text-[#007AFF] dark:text-[#0A84FF]" />}
                            iconPosition="start"
                          >
                            拉取恢复
                          </GlassButton>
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
