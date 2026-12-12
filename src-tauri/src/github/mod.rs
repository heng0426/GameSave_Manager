pub mod api;
pub mod sync;

use crate::backup::SnapshotMeta;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;

// Files > 5 MB upload as raw binary GitHub Release Assets (avoids +33% Base64 JSON bloat & Contents API throttling)
pub const LARGE_FILE_THRESHOLD_BYTES: u64 = 5 * 1024 * 1024; // 5 MB
pub const LARGE_BLOBS_RELEASE_TAG: &str = "vault-large-blobs";

const KEYRING_SERVICE: &str = "GameSaveManager";
const KEYRING_ACCOUNT: &str = "github_pat";

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GitHubUserInfo {
    pub login: String,
    pub name: Option<String>,
    pub avatar_url: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GitHubStatus {
    pub connected: bool,
    pub has_token: bool,
    pub username: Option<String>,
    pub avatar_url: Option<String>,
    pub repo_owner: Option<String>,
    pub repo_name: String,
    pub repo_exists: bool,
    pub error: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(tag = "kind", rename_all = "snake_case")]
pub enum CloudStorageKind {
    Contents {
        path: String,
    },
    ReleaseAsset {
        release_id: u64,
        asset_id: u64,
        asset_name: String,
    },
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CloudSnapshotRecord {
    pub meta: SnapshotMeta,
    pub storage: CloudStorageKind,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CloudIndex {
    pub version: u32,
    pub updated_at: String,
    pub games: HashMap<String, Vec<CloudSnapshotRecord>>,
}

impl Default for CloudIndex {
    fn default() -> Self {
        Self {
            version: 1,
            updated_at: chrono::Utc::now().to_rfc3339(),
            games: HashMap::new(),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum GameSyncState {
    Synced,
    LocalAhead,
    RemoteAhead,
    Conflict,
    LocalOnly,
    RemoteOnly,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GameSyncSummary {
    pub game_slug: String,
    pub game_name: String,
    pub steam_app_id: Option<u32>,
    pub state: GameSyncState,
    pub local_latest: Option<SnapshotMeta>,
    pub remote_latest: Option<SnapshotMeta>,
    pub local_count: usize,
    pub remote_count: usize,
    pub remote_snapshots: Vec<CloudSnapshotRecord>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum ConflictResolution {
    PullOverwrite,
    PushLocal,
    KeepBoth,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SyncAllOutcome {
    pub pushed: Vec<String>,
    pub pulled: Vec<String>,
    pub conflicts: Vec<GameSyncSummary>,
    pub errors: Vec<String>,
}

pub fn save_github_token(token: &str) -> Result<(), String> {
    let entry = keyring::Entry::new(KEYRING_SERVICE, KEYRING_ACCOUNT)
        .map_err(|e| format!("初始化系统凭据管理器失败: {e}"))?;
    entry
        .set_password(token.trim())
        .map_err(|e| format!("写入 Windows 凭据管理器失败: {e}"))
}

pub fn load_github_token() -> Result<Option<String>, String> {
    let entry = keyring::Entry::new(KEYRING_SERVICE, KEYRING_ACCOUNT)
        .map_err(|e| format!("初始化系统凭据管理器失败: {e}"))?;
    match entry.get_password() {
        Ok(pw) if !pw.trim().is_empty() => Ok(Some(pw)),
        Ok(_) => Ok(None),
        Err(keyring::Error::NoEntry) => Ok(None),
        Err(e) => Err(format!("读取 Windows 凭据管理器失败: {e}")),
    }
}

pub fn delete_github_token() -> Result<(), String> {
    let entry = keyring::Entry::new(KEYRING_SERVICE, KEYRING_ACCOUNT)
        .map_err(|e| format!("初始化系统凭据管理器失败: {e}"))?;
    match entry.delete_credential() {
        Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
        Err(e) => Err(format!("删除凭据失败: {e}")),
    }
}

pub fn should_use_release_channel(byte_len: u64) -> bool {
    byte_len > LARGE_FILE_THRESHOLD_BYTES
}
