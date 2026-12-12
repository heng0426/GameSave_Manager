use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq, Hash)]
#[serde(rename_all = "lowercase")]
pub enum GameSource {
    Steam,
    Epic,
    Gog,
    Ubisoft,
    Ea,
    Xbox,
    Standalone,
    Custom,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SavePathEntry {
    /// Portable placeholder path, e.g. "<winDocuments>/My Games/EldenRing"
    pub abstract_path: String,
    /// Actual local filesystem path on this machine
    pub resolved_path: String,
    pub exists: bool,
    pub is_dir: bool,
    pub file_count: u64,
    pub total_bytes: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RegistryKeyEntry {
    /// Full registry key path, e.g. "HKEY_CURRENT_USER\\Software\\Team Cherry\\Hollow Knight"
    pub key_path: String,
    pub exists: bool,
    pub value_count: usize,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DetectedGame {
    /// Deterministic stable ID (slug or steam:<appid> or custom:<hash>)
    pub id: String,
    pub name: String,
    pub slug: String,
    pub source: GameSource,
    pub steam_app_id: Option<u32>,
    pub gog_id: Option<String>,
    pub steam_account_id: Option<String>,
    pub install_dir: Option<String>,
    pub executable_hints: Vec<String>,
    pub save_paths: Vec<SavePathEntry>,
    pub registry_keys: Vec<RegistryKeyEntry>,
    pub file_count: u64,
    pub total_bytes: u64,
    /// ISO-8601 UTC timestamp of latest modified save file
    pub last_modified: Option<String>,
    pub custom: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CustomGameRule {
    pub id: String,
    pub name: String,
    pub save_paths: Vec<String>,
    pub registry_keys: Vec<String>,
    pub executable_name: Option<String>,
    pub steam_app_id: Option<u32>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CustomGameInput {
    pub name: String,
    pub save_paths: Vec<String>,
    #[serde(default)]
    pub registry_keys: Vec<String>,
    pub executable_name: Option<String>,
    pub steam_app_id: Option<u32>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ManifestStats {
    pub game_count: usize,
    pub source: String,
    pub updated_at: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ScanResult {
    pub games: Vec<DetectedGame>,
    pub manifest_game_count: usize,
    pub elapsed_ms: u64,
    pub steam_accounts: Vec<String>,
}

pub fn slugify(name: &str) -> String {
    let mut out = String::with_capacity(name.len());
    let mut prev_dash = false;
    for ch in name.chars() {
        if ch.is_ascii_alphanumeric() {
            out.push(ch.to_ascii_lowercase());
            prev_dash = false;
        } else if !prev_dash && !out.is_empty() {
            out.push('-');
            prev_dash = true;
        }
    }
    let trimmed = out.trim_matches('-').to_string();
    if trimmed.is_empty() {
        use sha2::{Digest, Sha256};
        let hash = hex::encode(Sha256::digest(name.as_bytes()));
        format!("game-{}", &hash[..12])
    } else {
        trimmed
    }
}
