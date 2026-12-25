import { convertFileSrc, invoke } from "@tauri-apps/api/core";
import type {
  AppConfig,
  AppUpdateStatus,
  BackupOutcome,
  BatchBackupItem,
  CloudSnapshotRecord,
  ConflictResolution,
  CoverAssets,
  CustomGameInput,
  CustomGameRule,
  DetectedGame,
  GameSyncSummary,
  GitHubStatus,
  ManifestStats,
  RestoreOutcome,
  ScanResult,
  SnapshotMeta,
  SyncAllOutcome,
} from "../types";

export const api = {
  getAppInfo: () =>
    invoke<{ name: string; version: string; platform: string }>("get_app_info"),
  getConfig: () => invoke<AppConfig>("get_config"),
  getSystemProxy: () => invoke<string | null>("get_system_proxy"),
  saveConfig: (newConfig: AppConfig) =>
    invoke<AppConfig>("save_app_config", { newConfig }),
  setVaultPath: (newPath: string, moveExisting: boolean) =>
    invoke<AppConfig>("set_vault_path", { newPath, moveExisting }),

  scanGames: () => invoke<ScanResult>("scan_games"),
  getManifestStats: () => invoke<ManifestStats>("get_manifest_stats"),
  updateManifest: () => invoke<ManifestStats>("update_manifest"),
  addCustomGame: (input: CustomGameInput) =>
    invoke<CustomGameRule>("add_custom_game", { input }),
  removeCustomGame: (gameId: string) =>
    invoke<void>("remove_custom_game", { gameId }),

  backupGame: (game: DetectedGame, note?: string | null, skipIfUnchanged = false) =>
    invoke<BackupOutcome>("backup_game", { game, note: note ?? null, skipIfUnchanged }),
  batchBackupAll: (games: DetectedGame[]) =>
    invoke<BatchBackupItem[]>("batch_backup_all", { games }),
  restoreSnapshot: (
    gameSlug: string,
    snapshotId: string,
    liveGame: DetectedGame | null,
    targetSteamUser?: string | null,
    forceIgnoreRunning = false
  ) =>
    invoke<RestoreOutcome>("restore_game_snapshot", {
      gameSlug,
      snapshotId,
      liveGame,
      targetSteamUser: targetSteamUser ?? null,
      forceIgnoreRunning,
    }),
  listGameSnapshots: (gameSlug: string) =>
    invoke<SnapshotMeta[]>("list_game_snapshots", { gameSlug }),
  listAllSnapshots: () =>
    invoke<Record<string, SnapshotMeta[]>>("list_all_game_snapshots"),
  updateSnapshot: (
    gameSlug: string,
    snapshotId: string,
    note?: string | null,
    starred?: boolean | null
  ) =>
    invoke<SnapshotMeta>("update_snapshot", {
      gameSlug,
      snapshotId,
      note: note ?? null,
      starred: starred ?? null,
    }),
  deleteSnapshot: (gameSlug: string, snapshotId: string) =>
    invoke<void>("delete_game_snapshot", { gameSlug, snapshotId }),
  checkGameRunning: (executableHints: string[]) =>
    invoke<string | null>("check_game_running", { executableHints }),

  githubConnect: (token: string, repoName?: string) =>
    invoke<GitHubStatus>("github_connect", { token, repoName: repoName ?? null }),
  githubDisconnect: () => invoke<void>("github_disconnect"),
  githubStatus: () => invoke<GitHubStatus>("github_status"),
  githubCreateRepo: (repoName?: string) =>
    invoke<string>("github_create_repo", { repoName: repoName ?? null }),
  githubFetchSyncOverview: () =>
    invoke<GameSyncSummary[]>("github_fetch_sync_overview"),
  githubPushSnapshot: (gameSlug: string, snapshotId: string) =>
    invoke<CloudSnapshotRecord>("github_push_snapshot", { gameSlug, snapshotId }),
  githubPullSnapshot: (
    gameSlug: string,
    snapshotId: string,
    restoreImmediately = false,
    liveGame: DetectedGame | null = null
  ) =>
    invoke<SnapshotMeta>("github_pull_snapshot", {
      gameSlug,
      snapshotId,
      restoreImmediately,
      liveGame,
    }),
  githubResolveConflict: (
    gameSlug: string,
    liveGame: DetectedGame | null,
    resolution: ConflictResolution
  ) =>
    invoke<string>("github_resolve_conflict", { gameSlug, liveGame, resolution }),
  githubSyncAll: () => invoke<SyncAllOutcome>("github_sync_all"),

  getGameCover: (gameSlug: string, gameName: string, steamAppId: number | null) =>
    invoke<CoverAssets>("get_game_cover", { gameSlug, gameName, steamAppId }),
  openInExplorer: (path: string) => invoke<void>("open_in_explorer", { path }),

  getAppUpdateState: () => invoke<AppUpdateStatus>("get_app_update_state"),
  consumePostUpdateNotice: () => invoke<string | null>("consume_post_update_notice"),
  checkAppUpdate: () => invoke<AppUpdateStatus>("check_app_update"),
  startAppUpdateDownload: () => invoke<void>("start_app_update_download"),
  cancelAppUpdate: () => invoke<AppUpdateStatus>("cancel_app_update"),
  applyAppUpdate: () => invoke<void>("apply_app_update"),
  skipAppUpdateVersion: (version: string) =>
    invoke<AppUpdateStatus>("skip_app_update_version", { version }),
  exportStagedWindowsUpdate: () => invoke<string>("export_staged_windows_update"),
  saveUpdateSettings: (autoCheck: boolean) =>
    invoke<AppConfig>("save_update_settings", { autoCheck }),
  relaunchAsAdmin: () => invoke<void>("relaunch_as_admin"),
};

export function toAssetUrl(localPath: string | null | undefined): string | null {
  if (!localPath) return null;
  try {
    return convertFileSrc(localPath);
  } catch {
    return null;
  }
}

export function formatBytes(bytes: number): string {
  if (bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  let idx = 0;
  let val = bytes;
  while (val >= 1024 && idx < units.length - 1) {
    val /= 1024;
    idx++;
  }
  return `${val < 10 && idx > 0 ? val.toFixed(1) : Math.round(val)} ${units[idx]}`;
}

export function formatRelativeTime(iso: string | null | undefined): string {
  if (!iso) return "从未";
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso;
  const diffSec = Math.floor((Date.now() - dt.getTime()) / 1000);
  if (diffSec < 60) return "刚刚";
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)} 分钟前`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)} 小时前`;
  if (diffSec < 86400 * 7) return `${Math.floor(diffSec / 86400)} 天前`;
  return `${dt.getMonth() + 1}月${dt.getDate()}日 ${String(dt.getHours()).padStart(2, "0")}:${String(
    dt.getMinutes()
  ).padStart(2, "0")}`;
}

export function formatExactTime(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso;
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(
    dt.getDate()
  ).padStart(2, "0")} ${String(dt.getHours()).padStart(2, "0")}:${String(
    dt.getMinutes()
  ).padStart(2, "0")}`;
}

const COVER_PALETTES = [
  "from-[#1d3557] via-[#2b5876] to-[#4e4376]",
  "from-[#2c3e50] via-[#4ca1af] to-[#2c3e50]",
  "from-[#3a1c71] via-[#7f3c8d] to-[#d76d77]",
  "from-[#16222a] via-[#3a6073] to-[#1f4037]",
  "from-[#232526] via-[#414345] to-[#1e3c72]",
  "from-[#42275a] via-[#734b6d] to-[#2c3e50]",
  "from-[#141e30] via-[#243b55] to-[#0f2027]",
];

export function fallbackGradientForSlug(slug: string): string {
  let hash = 0;
  for (let i = 0; i < slug.length; i++) {
    hash = (hash * 31 + slug.charCodeAt(i)) >>> 0;
  }
  return COVER_PALETTES[hash % COVER_PALETTES.length];
}
