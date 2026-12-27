import { create } from "zustand";
import { api } from "../lib/api";
import { notify, readStoredUiStyle, setDocumentUiStyle } from "../lib/notify";
import type {
  AppConfig,
  AppUpdateStatus,
  ConflictResolution,
  CoverAssets,
  CustomGameInput,
  DetectedGame,
  GameSyncSummary,
  GitHubStatus,
  ManifestStats,
  SnapshotMeta,
  UiStyle,
} from "../types";

export type NavTab = "library" | "sync" | "settings";

export type ToastKind = "success" | "error" | "info";

interface AppStore {
  config: AppConfig | null;
  games: DetectedGame[];
  steamAccounts: string[];
  manifestStats: ManifestStats | null;
  snapshotsBySlug: Record<string, SnapshotMeta[]>;
  syncBySlug: Record<string, GameSyncSummary>;
  coversBySlug: Record<string, CoverAssets>;
  githubStatus: GitHubStatus | null;
  updateStatus: AppUpdateStatus | null;
  updateDialogOpen: boolean;

  activeTab: NavTab;
  uiStyle: UiStyle;
  searchQuery: string;
  sourceFilter: string;
  selectedGameSlug: string | null;
  conflictTarget: GameSyncSummary | null;
  showAddCustomModal: boolean;

  scanning: boolean;
  busyAction: string | null;

  setActiveTab: (tab: NavTab) => void;
  setUiStyle: (style: UiStyle) => Promise<void>;
  setSearchQuery: (q: string) => void;
  setSourceFilter: (f: string) => void;
  selectGame: (slug: string | null) => void;
  setConflictTarget: (item: GameSyncSummary | null) => void;
  setShowAddCustomModal: (open: boolean) => void;
  setUpdateStatus: (status: AppUpdateStatus | null) => void;
  setUpdateDialogOpen: (open: boolean) => void;
  setConfig: (cfg: AppConfig) => void;
  showToast: (kind: ToastKind, message: string) => void;

  bootstrap: () => Promise<void>;
  rescan: () => Promise<void>;
  refreshSnapshots: () => Promise<void>;
  refreshGitHub: () => Promise<void>;
  saveConfig: (cfg: AppConfig) => Promise<void>;
  setVaultPath: (newPath: string, moveExisting: boolean) => Promise<void>;

  backupGame: (game: DetectedGame, note?: string) => Promise<boolean>;
  restoreSnapshot: (
    gameSlug: string,
    snapshotId: string,
    forceIgnoreRunning?: boolean
  ) => Promise<boolean>;
  updateSnapshotMeta: (
    gameSlug: string,
    snapshotId: string,
    note?: string,
    starred?: boolean
  ) => Promise<void>;
  deleteSnapshot: (gameSlug: string, snapshotId: string) => Promise<void>;
  batchBackupAll: () => Promise<void>;

  pushSnapshot: (gameSlug: string, snapshotId: string) => Promise<void>;
  pullSnapshot: (
    gameSlug: string,
    snapshotId: string,
    restoreImmediately?: boolean
  ) => Promise<void>;
  resolveConflict: (gameSlug: string, resolution: ConflictResolution) => Promise<void>;
  syncAll: () => Promise<void>;

  addCustomGame: (input: CustomGameInput) => Promise<void>;
  removeCustomGame: (gameId: string) => Promise<void>;
  updateManifest: () => Promise<void>;
  fetchCoversForGames: (games: DetectedGame[]) => Promise<void>;
}

export const useAppStore = create<AppStore>((set, get) => ({
  config: null,
  games: [],
  steamAccounts: [],
  manifestStats: null,
  snapshotsBySlug: {},
  syncBySlug: {},
  coversBySlug: {},
  githubStatus: null,
  updateStatus: null,
  updateDialogOpen: false,

  activeTab: "library",
  uiStyle: readStoredUiStyle(),
  searchQuery: "",
  sourceFilter: "all",
  selectedGameSlug: null,
  conflictTarget: null,
  showAddCustomModal: false,

  scanning: false,
  busyAction: null,

  setActiveTab: (activeTab) => set({ activeTab }),
  setUiStyle: async (nextStyle) => {
    const normalized: UiStyle = nextStyle === "glass" ? "glass" : "heroui";
    setDocumentUiStyle(normalized);
    set((s) => ({
      uiStyle: normalized,
      selectedGameSlug: normalized === "glass" ? null : s.selectedGameSlug,
    }));
    const cfg = get().config;
    if (cfg) {
      try {
        const saved = await api.saveConfig({ ...cfg, ui_style: normalized });
        set({ config: saved });
      } catch (e) {
        notify.error(String(e));
        return;
      }
    }
    notify.success(
      normalized === "heroui"
        ? "已切换为 HeroUI 现代控制台"
        : "已切换为液态玻璃（经典版）"
    );
  },
  setSearchQuery: (searchQuery) => set({ searchQuery }),
  setSourceFilter: (sourceFilter) => set({ sourceFilter }),
  selectGame: (selectedGameSlug) => set({ selectedGameSlug }),
  setConflictTarget: (conflictTarget) => set({ conflictTarget }),
  setShowAddCustomModal: (showAddCustomModal) => set({ showAddCustomModal }),
  setUpdateStatus: (updateStatus) => set({ updateStatus }),
  setUpdateDialogOpen: (updateDialogOpen) => set({ updateDialogOpen }),
  setConfig: (config) => set({ config }),

  showToast: (kind, message) => {
    if (kind === "success") {
      notify.success(message);
    } else if (kind === "error") {
      notify.error(message);
    } else {
      notify.info(message);
    }
  },

  bootstrap: async () => {
    try {
      const cfg = await api.getConfig();
      const nextStyle: UiStyle = cfg.ui_style === "glass" ? "glass" : "heroui";
      setDocumentUiStyle(nextStyle);
      set({ config: cfg, uiStyle: nextStyle });
      await Promise.all([get().rescan(), get().refreshSnapshots(), get().refreshGitHub()]);
    } catch (e) {
      get().showToast("error", String(e));
    }
  },

  rescan: async () => {
    set({ scanning: true });
    try {
      const res = await api.scanGames();
      set({
        games: res.games,
        steamAccounts: res.steam_accounts,
        manifestStats: {
          game_count: res.manifest_game_count,
          source: "ready",
          updated_at: null,
        },
        scanning: false,
      });
      void get().fetchCoversForGames(res.games);
      void api.getManifestStats().then((stats) => set({ manifestStats: stats }));
    } catch (e) {
      set({ scanning: false });
      get().showToast("error", `扫描失败: ${e}`);
    }
  },

  fetchCoversForGames: async (games) => {
    const existing = get().coversBySlug;
    const queue = games.filter((g) => !existing[g.slug]);
    const concurrency = 4;
    let idx = 0;

    async function worker() {
      while (idx < queue.length) {
        const g = queue[idx++];
        try {
          const assets = await api.getGameCover(g.slug, g.name, g.steam_app_id);
          set((s) => ({
            coversBySlug: { ...s.coversBySlug, [g.slug]: assets },
          }));
        } catch {
          // ignore individual cover miss
        }
      }
    }

    await Promise.all(Array.from({ length: Math.min(concurrency, queue.length) }, worker));
  },

  refreshSnapshots: async () => {
    try {
      const all = await api.listAllSnapshots();
      set({ snapshotsBySlug: all });
    } catch {
      // ignore if vault not yet created
    }
  },

  refreshGitHub: async () => {
    try {
      const status = await api.githubStatus();
      set({ githubStatus: status });
      if (status.connected && status.repo_exists) {
        const summaries = await api.githubFetchSyncOverview();
        const map: Record<string, GameSyncSummary> = {};
        for (const s of summaries) {
          map[s.game_slug] = s;
        }
        set({ syncBySlug: map });
      } else {
        set({ syncBySlug: {} });
      }
    } catch {
      // keep silent when offline
    }
  },

  saveConfig: async (cfg) => {
    const saved = await api.saveConfig(cfg);
    set({ config: saved });
  },

  setVaultPath: async (newPath, moveExisting) => {
    set({ busyAction: "vault" });
    try {
      const updated = await api.setVaultPath(newPath, moveExisting);
      set({ config: updated, busyAction: null });
      await get().refreshSnapshots();
      get().showToast("success", "存储库目录已就绪");
    } catch (e) {
      set({ busyAction: null });
      get().showToast("error", String(e));
    }
  },

  backupGame: async (game, note) => {
    set({ busyAction: `backup:${game.slug}` });
    try {
      const outcome = await api.backupGame(game, note ?? null, false);
      await get().refreshSnapshots();
      const cfg = get().config;
      const gh = get().githubStatus;
      if (cfg?.auto_push_on_backup && gh?.connected && gh.repo_exists && outcome.snapshot) {
        try {
          await api.githubPushSnapshot(game.slug, outcome.snapshot.id);
          await get().refreshGitHub();
          get().showToast("success", `已备份并上传「${game.name}」`);
        } catch (pushErr) {
          get().showToast("info", `本地已备份，云端上传失败: ${pushErr}`);
        }
      } else {
        get().showToast("success", `已备份「${game.name}」`);
      }
      set({ busyAction: null });
      return true;
    } catch (e) {
      set({ busyAction: null });
      get().showToast("error", String(e));
      return false;
    }
  },

  restoreSnapshot: async (gameSlug, snapshotId, forceIgnoreRunning = false) => {
    set({ busyAction: `restore:${snapshotId}` });
    try {
      const liveGame = get().games.find((g) => g.slug === gameSlug) ?? null;
      const outcome = await api.restoreSnapshot(
        gameSlug,
        snapshotId,
        liveGame,
        null,
        forceIgnoreRunning
      );
      await Promise.all([get().refreshSnapshots(), get().rescan()]);
      const safetyHint = outcome.safety_backup_id ? "（已自动保护原存档）" : "";
      get().showToast("success", `已恢复 ${outcome.restored_files} 个文件${safetyHint}`);
      set({ busyAction: null });
      return true;
    } catch (e) {
      set({ busyAction: null });
      get().showToast("error", String(e));
      return false;
    }
  },

  updateSnapshotMeta: async (gameSlug, snapshotId, note, starred) => {
    try {
      await api.updateSnapshot(gameSlug, snapshotId, note ?? null, starred ?? null);
      await get().refreshSnapshots();
    } catch (e) {
      get().showToast("error", String(e));
    }
  },

  deleteSnapshot: async (gameSlug, snapshotId) => {
    try {
      await api.deleteSnapshot(gameSlug, snapshotId);
      await get().refreshSnapshots();
      get().showToast("info", "快照已删除");
    } catch (e) {
      get().showToast("error", String(e));
    }
  },

  batchBackupAll: async () => {
    const games = get().games;
    if (games.length === 0) {
      get().showToast("info", "暂无可备份的游戏");
      return;
    }
    set({ busyAction: "batch_backup" });
    try {
      const results = await api.batchBackupAll(games);
      await get().refreshSnapshots();
      const created = results.filter((r) => r.ok && !r.skipped_unchanged).length;
      const skipped = results.filter((r) => r.ok && r.skipped_unchanged).length;
      const failed = results.filter((r) => !r.ok).length;
      get().showToast(
        failed > 0 ? "info" : "success",
        `全量备份完成：新增 ${created}，无变动 ${skipped}${failed > 0 ? `，失败 ${failed}` : ""}`
      );
    } catch (e) {
      get().showToast("error", String(e));
    } finally {
      set({ busyAction: null });
    }
  },

  pushSnapshot: async (gameSlug, snapshotId) => {
    set({ busyAction: `push:${snapshotId}` });
    try {
      await api.githubPushSnapshot(gameSlug, snapshotId);
      await get().refreshGitHub();
      get().showToast("success", "已上传至 GitHub 私有库");
    } catch (e) {
      get().showToast("error", String(e));
    } finally {
      set({ busyAction: null });
    }
  },

  pullSnapshot: async (gameSlug, snapshotId, restoreImmediately = false) => {
    set({ busyAction: `pull:${snapshotId}` });
    try {
      const liveGame = get().games.find((g) => g.slug === gameSlug) ?? null;
      await api.githubPullSnapshot(gameSlug, snapshotId, restoreImmediately, liveGame);
      await Promise.all([get().refreshSnapshots(), get().refreshGitHub()]);
      if (restoreImmediately) {
        await get().rescan();
        get().showToast("success", "已从 GitHub 拉取并恢复存档");
      } else {
        get().showToast("success", "已下载至本地时光机");
      }
    } catch (e) {
      get().showToast("error", String(e));
    } finally {
      set({ busyAction: null });
    }
  },

  resolveConflict: async (gameSlug, resolution) => {
    set({ busyAction: `conflict:${gameSlug}` });
    try {
      const liveGame = get().games.find((g) => g.slug === gameSlug) ?? null;
      const msg = await api.githubResolveConflict(gameSlug, liveGame, resolution);
      set({ conflictTarget: null });
      await Promise.all([get().refreshSnapshots(), get().refreshGitHub(), get().rescan()]);
      get().showToast("success", msg);
    } catch (e) {
      get().showToast("error", String(e));
    } finally {
      set({ busyAction: null });
    }
  },

  syncAll: async () => {
    const gh = get().githubStatus;
    if (!gh?.connected || !gh.repo_exists) {
      set({ activeTab: "sync" });
      get().showToast("info", "请先连接 GitHub 并确认私有仓库");
      return;
    }
    set({ busyAction: "sync_all" });
    try {
      const out = await api.githubSyncAll();
      await Promise.all([get().refreshSnapshots(), get().refreshGitHub()]);
      if (out.conflicts.length > 0) {
        set({ conflictTarget: out.conflicts[0] });
        get().showToast("info", `发现 ${out.conflicts.length} 个多机冲突需确认`);
      } else {
        get().showToast(
          "success",
          `云同步完成：上传 ${out.pushed.length}，拉取 ${out.pulled.length}`
        );
      }
    } catch (e) {
      get().showToast("error", String(e));
    } finally {
      set({ busyAction: null });
    }
  },

  addCustomGame: async (input) => {
    try {
      await api.addCustomGame(input);
      const cfg = await api.getConfig();
      set({ config: cfg, showAddCustomModal: false });
      await get().rescan();
      get().showToast("success", `已添加「${input.name}」`);
    } catch (e) {
      get().showToast("error", String(e));
    }
  },

  removeCustomGame: async (gameId) => {
    try {
      await api.removeCustomGame(gameId);
      const cfg = await api.getConfig();
      set({ config: cfg, selectedGameSlug: null });
      await get().rescan();
      get().showToast("info", "已移除自定义游戏");
    } catch (e) {
      get().showToast("error", String(e));
    }
  },

  updateManifest: async () => {
    set({ busyAction: "manifest" });
    try {
      const stats = await api.updateManifest();
      set({ manifestStats: stats });
      await get().rescan();
      get().showToast("success", `规则库已更新（${stats.game_count.toLocaleString()} 款游戏）`);
    } catch (e) {
      get().showToast("error", String(e));
    } finally {
      set({ busyAction: null });
    }
  },
}));
