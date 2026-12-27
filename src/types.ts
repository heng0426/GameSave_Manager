export type GameSource =
  | "steam"
  | "epic"
  | "gog"
  | "ubisoft"
  | "ea"
  | "xbox"
  | "standalone"
  | "custom";

export interface SavePathEntry {
  abstract_path: string;
  resolved_path: string;
  exists: boolean;
  is_dir: boolean;
  file_count: number;
  total_bytes: number;
}

export interface RegistryKeyEntry {
  key_path: string;
  exists: boolean;
  value_count: number;
}

export interface DetectedGame {
  id: string;
  name: string;
  slug: string;
  source: GameSource;
  steam_app_id: number | null;
  gog_id: string | null;
  steam_account_id: string | null;
  install_dir: string | null;
  executable_hints: string[];
  save_paths: SavePathEntry[];
  registry_keys: RegistryKeyEntry[];
  file_count: number;
  total_bytes: number;
  last_modified: string | null;
  custom: boolean;
}

export interface CustomGameRule {
  id: string;
  name: string;
  save_paths: string[];
  registry_keys: string[];
  executable_name: string | null;
  steam_app_id: number | null;
}

export interface CustomGameInput {
  name: string;
  save_paths: string[];
  registry_keys?: string[];
  executable_name?: string | null;
  steam_app_id?: number | null;
}

export type ProxyMode = "system" | "custom" | "direct";

export interface ProxyConfig {
  mode: ProxyMode;
  url: string;
}

export interface UpdateConfig {
  autoCheck: boolean;
  skippedVersion: string;
  lastCheckedAt: number;
}

export type AppUpdatePhase =
  | "idle"
  | "checking"
  | "up_to_date"
  | "available"
  | "downloading"
  | "verifying"
  | "ready_to_install"
  | "installing"
  | "error";

export interface WindowsUpdateInfo {
  version: string;
  fileName: string;
  sha256: string;
  sizeBytes: number;
}

export interface AppUpdateStatus {
  phase: AppUpdatePhase;
  currentVersion: string;
  latestWindows: WindowsUpdateInfo | null;
  changelog: string[];
  publishedAt: string | null;
  downloadedBytes: number;
  totalBytes: number;
  speedBps: number;
  percent: number;
  stagedReady: boolean;
  canSelfReplace: boolean;
  selfReplaceBlockReason: string | null;
  lastCheckedAt: number;
  error: string | null;
  skipped: boolean;
  postUpdateNotice: string | null;
}

export type UiStyle = "heroui" | "glass";

export interface AppConfig {
  vault_path: string;
  vault_initialized: boolean;
  device_name: string;
  retention_count: number;
  proxy: ProxyConfig;
  update: UpdateConfig;
  theme: "system" | "light" | "dark";
  ui_style?: UiStyle;
  auto_backup_on_exit: boolean;
  auto_push_on_backup: boolean;
  minimize_to_tray: boolean;
  launch_at_startup: boolean;
  steamgriddb_api_key: string | null;
  github_owner: string | null;
  github_repo: string;
  custom_games: CustomGameRule[];
}

export interface ScanResult {
  games: DetectedGame[];
  manifest_game_count: number;
  elapsed_ms: number;
  steam_accounts: string[];
}

export interface ManifestStats {
  game_count: number;
  source: string;
  updated_at: string | null;
}

export interface SnapshotRootMapping {
  index: number;
  abstract_path: string;
  is_dir: boolean;
}

export interface SnapshotMeta {
  id: string;
  game_id: string;
  game_name: string;
  game_slug: string;
  steam_app_id: number | null;
  device_name: string;
  created_at: string;
  note: string | null;
  starred: boolean;
  is_pre_restore: boolean;
  content_hash: string;
  file_count: number;
  raw_bytes: number;
  zip_bytes: number;
  entries: SnapshotRootMapping[];
  has_registry: boolean;
}

export interface BackupOutcome {
  snapshot: SnapshotMeta | null;
  skipped_unchanged: boolean;
  pruned_count: number;
}

export interface RestoreOutcome {
  restored_files: number;
  restored_registry_values: number;
  safety_backup_id: string | null;
  target_paths: string[];
}

export interface BatchBackupItem {
  game_id: string;
  game_name: string;
  ok: boolean;
  skipped_unchanged: boolean;
  error: string | null;
}

export interface GitHubStatus {
  connected: boolean;
  has_token: boolean;
  username: string | null;
  avatar_url: string | null;
  repo_owner: string | null;
  repo_name: string;
  repo_exists: boolean;
  error: string | null;
}

export type CloudStorageKind =
  | { kind: "contents"; path: string }
  | { kind: "release_asset"; release_id: number; asset_id: number; asset_name: string };

export interface CloudSnapshotRecord {
  meta: SnapshotMeta;
  storage: CloudStorageKind;
}

export type GameSyncState =
  | "synced"
  | "local_ahead"
  | "remote_ahead"
  | "conflict"
  | "local_only"
  | "remote_only";

export interface GameSyncSummary {
  game_slug: string;
  game_name: string;
  steam_app_id: number | null;
  state: GameSyncState;
  local_latest: SnapshotMeta | null;
  remote_latest: SnapshotMeta | null;
  local_count: number;
  remote_count: number;
  remote_snapshots: CloudSnapshotRecord[];
}

export type ConflictResolution = "pull_overwrite" | "push_local" | "keep_both";

export interface SyncAllOutcome {
  pushed: string[];
  pulled: string[];
  conflicts: GameSyncSummary[];
  errors: string[];
}

export interface CoverAssets {
  cover_path: string | null;
  hero_path: string | null;
}
