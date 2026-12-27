import { openUrl } from "@tauri-apps/plugin-opener";
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Cloud,
  CloudDownload,
  CloudUpload,
  ExternalLink,
  Github,
  KeyRound,
  Plus,
  RefreshCw,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import {
  Alert,
  Button,
  Card,
  Chip,
  Input,
  Label,
  Separator,
  Surface,
  Tabs,
  TextField,
  Tooltip,
} from "@heroui/react";
import { api, formatBytes, formatRelativeTime } from "../lib/api";
import { useAppStore } from "../store/useAppStore";
import type { GameSyncState } from "../types";

type SyncFilter = "all" | "attention" | "synced";

const STATE_META: Record<
  GameSyncState,
  { label: string; color: "success" | "warning" | "accent" | "danger" }
> = {
  synced: { label: "已同步", color: "success" },
  local_ahead: { label: "待上传", color: "warning" },
  local_only: { label: "仅本地", color: "accent" },
  remote_ahead: { label: "云端有新版", color: "accent" },
  remote_only: { label: "仅云端", color: "accent" },
  conflict: { label: "多机冲突", color: "danger" },
};

const PAT_CREATE_URL =
  "https://github.com/settings/tokens/new?description=GameSave+Manager&scopes=repo";

export function HeroSyncView() {
  const githubStatus = useAppStore((s) => s.githubStatus);
  const config = useAppStore((s) => s.config);
  const syncBySlug = useAppStore((s) => s.syncBySlug);
  const busyAction = useAppStore((s) => s.busyAction);
  const refreshGitHub = useAppStore((s) => s.refreshGitHub);
  const syncAll = useAppStore((s) => s.syncAll);
  const pushSnapshot = useAppStore((s) => s.pushSnapshot);
  const pullSnapshot = useAppStore((s) => s.pullSnapshot);
  const setConflictTarget = useAppStore((s) => s.setConflictTarget);
  const selectGame = useAppStore((s) => s.selectGame);
  const setActiveTab = useAppStore((s) => s.setActiveTab);
  const showToast = useAppStore((s) => s.showToast);

  const [patInput, setPatInput] = useState("");
  const [repoInput, setRepoInput] = useState(config?.github_repo ?? "gamesave-vault");
  const [connecting, setConnecting] = useState(false);
  const [creatingRepo, setCreatingRepo] = useState(false);
  const [filter, setFilter] = useState<SyncFilter>("all");
  const [avatarLoaded, setAvatarLoaded] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);

  useEffect(() => {
    setAvatarLoaded(false);
    setAvatarFailed(false);
  }, [githubStatus?.avatar_url]);

  const summaries = useMemo(() => Object.values(syncBySlug), [syncBySlug]);

  const counts = useMemo(() => {
    let synced = 0;
    let pending = 0;
    let conflict = 0;
    for (const s of summaries) {
      if (s.state === "synced") synced += 1;
      else if (s.state === "conflict") conflict += 1;
      else pending += 1;
    }
    return { synced, pending, conflict };
  }, [summaries]);

  const filteredSummaries = useMemo(() => {
    if (filter === "attention") {
      return summaries.filter((s) => s.state !== "synced");
    }
    if (filter === "synced") {
      return summaries.filter((s) => s.state === "synced");
    }
    return summaries;
  }, [summaries, filter]);

  const handleConnect = async () => {
    if (!patInput.trim() || connecting) return;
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

  if (!githubStatus?.connected) {
    return (
      <div className="grid grid-cols-12 items-start gap-5">
        {/* Left 7 cols: GitHub PAT Connection Form */}
        <Card className="col-span-7 p-5">
          <Card.Header className="min-h-8 flex-row items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent">
                <Github className="size-4" />
              </div>
              <Card.Title className="text-[15px]">连接 GitHub 私有存档库</Card.Title>
            </div>
            <Chip size="sm" variant="soft" color="default">
              Windows 凭据加密
            </Chip>
          </Card.Header>

          <Card.Content className="space-y-4 pt-3">
            <TextField
              fullWidth
              variant="secondary"
              value={patInput}
              onChange={setPatInput}
            >
              <Label className="text-xs text-muted">
                Personal Access Token (Classic，需勾选 repo 权限)
              </Label>
              <Input
                variant="secondary"
                type="password"
                placeholder="ghp_xxxxxxxxxxxxxxxxxxxx"
                className="h-9 font-mono text-[12.5px]"
              />
            </TextField>

            <TextField
              fullWidth
              variant="secondary"
              value={repoInput}
              onChange={setRepoInput}
            >
              <Label className="text-xs text-muted">私有仓库名称</Label>
              <Input
                variant="secondary"
                placeholder="gamesave-vault"
                className="h-9 font-mono text-[12.5px]"
              />
            </TextField>

            {githubStatus?.error && (
              <Alert status="danger">
                <Alert.Indicator />
                <Alert.Content>
                  <Alert.Description className="text-xs">
                    {githubStatus.error}
                  </Alert.Description>
                </Alert.Content>
              </Alert>
            )}

            <Separator />

            <div className="flex items-center justify-between gap-3">
              <span className="text-xs text-muted">
                无需安装 Git，全部通过 GitHub REST API 同步
              </span>
              <Button
                size="sm"
                variant="primary"
                isPending={connecting}
                isDisabled={!patInput.trim()}
                onPress={() => void handleConnect()}
                className="shrink-0 [&_svg]:size-3.5"
              >
                <KeyRound />
                {connecting ? "验证中..." : "验证并连接"}
              </Button>
            </div>
          </Card.Content>
        </Card>

        {/* Right 5 cols: PAT Setup Guide */}
        <Card className="col-span-5 p-5">
          <Card.Header className="min-h-8 flex-row items-center justify-between gap-2">
            <Card.Title className="text-[15px]">获取 PAT 快速指引</Card.Title>
            <Button
              size="sm"
              variant="secondary"
              onPress={() => void openUrl(PAT_CREATE_URL)}
              className="shrink-0 [&_svg]:size-3.5"
            >
              <ExternalLink />
              打开 GitHub
            </Button>
          </Card.Header>

          <Card.Content className="space-y-2.5 pt-2">
            {[
              "点击右上「打开 GitHub」直达 Personal Access Token (Classic) 创建页。",
              "Expiration 建议选长期或 No expiration，勾选 repo 权限用于读写私有库与 Releases。",
              "点击 Generate token，复制 ghp_ 开头的令牌粘贴到左侧输入框并连接。",
              "≤ 5 MB 存档走 Git Blob，> 5 MB 3A 大存档自动切 Releases 原始二进制加速（单档 2 GB）。",
            ].map((step, i) => (
              <Surface
                key={i}
                variant="secondary"
                className="flex items-start gap-2.5 rounded-xl px-3 py-2.5 text-xs leading-relaxed text-foreground/90"
              >
                <span className="mt-0.5 flex size-4.5 shrink-0 items-center justify-center rounded-full bg-accent-soft font-mono text-[10.5px] font-semibold text-accent tabular-nums">
                  {i + 1}
                </span>
                <span>{step}</span>
              </Surface>
            ))}
          </Card.Content>
        </Card>
      </div>
    );
  }

  const repoFullName = `${githubStatus.repo_owner}/${githubStatus.repo_name}`;
  const repoWebUrl = `https://github.com/${repoFullName}`;

  return (
    <div className="grid grid-cols-12 items-start gap-5">
      {/* Left 7 cols: Game Sync Matrix */}
      <Card className="col-span-7 p-5">
        <Card.Header className="min-h-8 flex-row items-center justify-between gap-2">
          <div className="flex shrink-0 items-center gap-2">
            <Card.Title className="whitespace-nowrap text-[15px]">同步队列</Card.Title>
            <Chip
              size="sm"
              variant="soft"
              color="default"
              className="shrink-0 font-mono tabular-nums"
            >
              {summaries.length}
            </Chip>
          </div>

          <Tabs
            selectedKey={filter}
            onSelectionChange={(key) => {
              if (key === "all" || key === "attention" || key === "synced") {
                setFilter(key);
              }
            }}
            className="w-auto shrink-0"
          >
            <Tabs.ListContainer>
              <Tabs.List aria-label="筛选同步状态" className="p-0.5">
                <Tabs.Tab id="all" className="h-7 px-2.5 text-xs">
                  全部
                  <Tabs.Indicator />
                </Tabs.Tab>
                <Tabs.Tab id="attention" className="h-7 px-2.5 text-xs">
                  待处理{counts.pending + counts.conflict > 0 ? ` (${counts.pending + counts.conflict})` : ""}
                  <Tabs.Indicator />
                </Tabs.Tab>
                <Tabs.Tab id="synced" className="h-7 px-2.5 text-xs">
                  已同步
                  <Tabs.Indicator />
                </Tabs.Tab>
              </Tabs.List>
            </Tabs.ListContainer>
          </Tabs>
        </Card.Header>

        <Card.Content className="space-y-2 pt-2">
          {!githubStatus.repo_exists ? (
            <Surface
              variant="secondary"
              className="rounded-xl border border-dashed border-border py-10 text-center text-xs text-muted"
            >
              私有仓库尚未创建，点击右侧「一键创建私有库」即可启用多机云同步。
            </Surface>
          ) : filteredSummaries.length === 0 ? (
            <Surface
              variant="secondary"
              className="rounded-xl border border-dashed border-border py-10 text-center text-xs text-muted"
            >
              {summaries.length === 0
                ? "暂无本地或云端快照，先在游戏存档控制台备份一款游戏"
                : "当前筛选分类下暂无游戏"}
            </Surface>
          ) : (
            filteredSummaries.map((item) => {
              const meta = STATE_META[item.state];
              const latest = item.local_latest ?? item.remote_latest;

              return (
                <Surface
                  key={item.game_slug}
                  variant="secondary"
                  className="flex items-center justify-between gap-3 rounded-xl px-3.5 py-2.5 transition-colors hover:bg-surface-tertiary/75"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex h-6 min-w-0 flex-nowrap items-center gap-2 overflow-hidden whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => {
                          selectGame(item.game_slug);
                          setActiveTab("library");
                        }}
                        className="group inline-flex min-w-0 cursor-pointer items-center gap-1 truncate text-[13.5px] font-medium text-foreground transition-colors hover:text-accent"
                      >
                        <span className="truncate">{item.game_name}</span>
                        <ArrowUpRight className="size-3 shrink-0 opacity-0 transition-opacity group-hover:opacity-100" />
                      </button>

                      <Chip size="sm" variant="soft" color={meta.color} className="shrink-0">
                        {meta.label}
                      </Chip>
                    </div>

                    <div className="mt-0.5 flex h-4.5 min-w-0 flex-nowrap items-center gap-2 overflow-hidden whitespace-nowrap font-mono text-[11px] text-muted tabular-nums">
                      <span>本地 {item.local_count}</span>
                      <span>· 云端 {item.remote_count}</span>
                      {latest && (
                        <>
                          <span>· {formatBytes(latest.zip_bytes)}</span>
                          <span className="truncate">
                            · {formatRelativeTime(latest.created_at)}
                          </span>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5">
                    {item.state === "conflict" && (
                      <Button
                        size="sm"
                        variant="danger-soft"
                        onPress={() => setConflictTarget(item)}
                        className="[&_svg]:size-3.5"
                      >
                        <AlertTriangle />
                        解决冲突
                      </Button>
                    )}

                    {(item.state === "local_ahead" || item.state === "local_only") &&
                      item.local_latest && (
                        <Button
                          size="sm"
                          variant="secondary"
                          isDisabled={busyAction !== null}
                          onPress={() =>
                            void pushSnapshot(item.game_slug, item.local_latest!.id)
                          }
                          className="[&_svg]:size-3.5"
                        >
                          <CloudUpload />
                          上传
                        </Button>
                      )}

                    {(item.state === "remote_ahead" || item.state === "remote_only") &&
                      item.remote_latest && (
                        <Button
                          size="sm"
                          variant="secondary"
                          isDisabled={busyAction !== null}
                          onPress={() =>
                            void pullSnapshot(item.game_slug, item.remote_latest!.id, true)
                          }
                          className="[&_svg]:size-3.5"
                        >
                          <CloudDownload />
                          拉取恢复
                        </Button>
                      )}

                    {item.state === "synced" && (
                      <Tooltip>
                        <Tooltip.Trigger className="inline-flex size-7 items-center justify-center text-success">
                          <CheckCircle2 className="size-4" />
                        </Tooltip.Trigger>
                        <Tooltip.Content>本地与云端已一致</Tooltip.Content>
                      </Tooltip>
                    )}
                  </div>
                </Surface>
              );
            })
          )}
        </Card.Content>
      </Card>

      {/* Right 5 cols: Repo Control Station + Channel Summary */}
      <div className="col-span-5 space-y-5">
        <Card className="p-5">
          <Card.Header className="min-h-8 flex-row items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2.5">
              <div className="relative flex size-8 shrink-0 items-center justify-center overflow-hidden rounded-full bg-accent-soft text-accent ring-1 ring-border/70">
                <Github className="size-4" />
                {githubStatus.avatar_url && !avatarFailed && (
                  <img
                    src={githubStatus.avatar_url}
                    alt={githubStatus.username ?? ""}
                    onLoad={() => setAvatarLoaded(true)}
                    onError={() => setAvatarFailed(true)}
                    className={`absolute inset-0 size-full object-cover transition-opacity duration-150 ${
                      avatarLoaded ? "opacity-100" : "opacity-0"
                    }`}
                  />
                )}
              </div>
              <div className="min-w-0">
                <div className="truncate font-mono text-[13px] font-semibold text-foreground">
                  {repoFullName}
                </div>
                <div className="text-[11.5px] text-muted">
                  {githubStatus.repo_exists ? "私有仓库已就绪" : "仓库尚未创建"}
                </div>
              </div>
            </div>

            {githubStatus.repo_exists && (
              <Tooltip>
                <Button
                  isIconOnly
                  size="sm"
                  variant="ghost"
                  aria-label="在浏览器打开 GitHub 仓库"
                  onPress={() => void openUrl(repoWebUrl)}
                  className="shrink-0 text-muted hover:text-foreground [&_svg]:size-3.5"
                >
                  <ExternalLink />
                </Button>
                <Tooltip.Content>在 GitHub 查看仓库</Tooltip.Content>
              </Tooltip>
            )}
          </Card.Header>

          <Card.Content className="space-y-4 pt-3">
            <div className="grid grid-cols-3 gap-2">
              <Surface variant="secondary" className="rounded-xl px-3 py-2.5 text-center">
                <div className="font-mono text-[18px] font-semibold text-success tabular-nums">
                  {counts.synced}
                </div>
                <div className="mt-0.5 text-[11px] text-muted">已同步</div>
              </Surface>
              <Surface variant="secondary" className="rounded-xl px-3 py-2.5 text-center">
                <div className="font-mono text-[18px] font-semibold text-warning tabular-nums">
                  {counts.pending}
                </div>
                <div className="mt-0.5 text-[11px] text-muted">待同步</div>
              </Surface>
              <Surface variant="secondary" className="rounded-xl px-3 py-2.5 text-center">
                <div className="font-mono text-[18px] font-semibold text-danger tabular-nums">
                  {counts.conflict}
                </div>
                <div className="mt-0.5 text-[11px] text-muted">多机冲突</div>
              </Surface>
            </div>

            {!githubStatus.repo_exists ? (
              <Button
                size="sm"
                fullWidth
                variant="primary"
                isPending={creatingRepo}
                onPress={() => void handleCreateRepo()}
                className="[&_svg]:size-3.5"
              >
                <Plus />
                {creatingRepo ? "创建中..." : "一键创建私有库"}
              </Button>
            ) : (
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant="primary"
                  isPending={busyAction === "sync_all"}
                  isDisabled={busyAction !== null && busyAction !== "sync_all"}
                  onPress={() => void syncAll()}
                  className="flex-1 [&_svg]:size-3.5"
                >
                  <Cloud />
                  {busyAction === "sync_all" ? "同步中..." : "全部同步"}
                </Button>

                <Button
                  size="sm"
                  variant="secondary"
                  isDisabled={busyAction !== null}
                  onPress={() => void refreshGitHub()}
                  className="shrink-0 [&_svg]:size-3.5"
                >
                  <RefreshCw />
                  刷新
                </Button>
              </div>
            )}
          </Card.Content>
        </Card>

        <Card className="p-5">
          <Card.Header className="min-h-7 flex-row items-center justify-between gap-2">
            <Card.Title className="text-[15px]">双通道传输规格</Card.Title>
            <Button
              size="sm"
              variant="tertiary"
              onPress={() => void openUrl(PAT_CREATE_URL)}
              className="shrink-0 [&_svg]:size-3.5"
            >
              <ExternalLink />
              管理 PAT
            </Button>
          </Card.Header>
          <Card.Content className="space-y-2 pt-2">
            <Surface
              variant="secondary"
              className="flex items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-xs whitespace-nowrap"
            >
              <span className="font-medium text-foreground">≤ 5 MB 常规快照</span>
              <span className="font-mono text-muted">Git Blob</span>
            </Surface>
            <Surface
              variant="secondary"
              className="flex items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-xs whitespace-nowrap"
            >
              <span className="font-medium text-foreground">&gt; 5 MB 3A 大档</span>
              <span className="font-mono text-muted">Releases 二进制</span>
            </Surface>
          </Card.Content>
        </Card>
      </div>
    </div>
  );
}
