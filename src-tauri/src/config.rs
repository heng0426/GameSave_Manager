use crate::app_update::UpdateConfig;
use crate::models::CustomGameRule;
use crate::proxy::{self, ProxyConfig};
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::{Path, PathBuf};

fn default_ui_style() -> String {
    "heroui".to_string()
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AppConfig {
    pub vault_path: String,
    pub vault_initialized: bool,
    pub device_name: String,
    pub retention_count: usize,
    #[serde(default)]
    pub proxy: ProxyConfig,
    #[serde(default)]
    pub update: UpdateConfig,
    pub theme: String, // "system" | "light" | "dark"
    #[serde(default = "default_ui_style")]
    pub ui_style: String, // "heroui" | "glass"
    pub auto_backup_on_exit: bool,
    pub auto_push_on_backup: bool,
    pub minimize_to_tray: bool,
    pub launch_at_startup: bool,
    pub steamgriddb_api_key: Option<String>,
    pub github_owner: Option<String>,
    pub github_repo: String,
    pub custom_games: Vec<CustomGameRule>,
}

impl Default for AppConfig {
    fn default() -> Self {
        let default_vault = recommend_non_c_vault_path();
        let host = std::env::var("COMPUTERNAME")
            .or_else(|_| std::env::var("HOSTNAME"))
            .unwrap_or_else(|_| "My-PC".to_string());
        Self {
            vault_path: default_vault.to_string_lossy().to_string(),
            vault_initialized: false,
            device_name: host,
            retention_count: 10,
            proxy: ProxyConfig::default(),
            update: UpdateConfig::default(),
            theme: "system".to_string(),
            ui_style: default_ui_style(),
            auto_backup_on_exit: true,
            auto_push_on_backup: false,
            minimize_to_tray: true,
            launch_at_startup: false,
            steamgriddb_api_key: None,
            github_owner: None,
            github_repo: "gamesave-vault".to_string(),
            custom_games: Vec::new(),
        }
    }
}

/// Prefer a non-C: drive location so heavy AAA save backups never consume C: space.
pub fn recommend_non_c_vault_path() -> PathBuf {
    for drive in ["D:\\", "E:\\", "F:\\"] {
        let p = Path::new(drive);
        if p.exists() {
            return p.join("GameSaveVault");
        }
    }
    dirs::document_dir()
        .or_else(|| dirs::home_dir().map(|h| h.join("Documents")))
        .unwrap_or_else(|| PathBuf::from("."))
        .join("HengSwDoc")
        .join("GameSave_Manager")
        .join("Vault")
}

/// Vault pointer file stored under `<Documents>\HengSwDoc\GameSave_Manager\gsm.vault.json`
/// so running the executable leaves no sidecar files beside it.
fn pointer_file_path() -> PathBuf {
    dirs::document_dir()
        .or_else(|| dirs::home_dir().map(|h| h.join("Documents")))
        .unwrap_or_else(|| PathBuf::from("."))
        .join("HengSwDoc")
        .join("GameSave_Manager")
        .join("gsm.vault.json")
}

#[derive(Serialize, Deserialize)]
struct VaultPointer {
    vault_path: String,
}

pub fn load_config() -> AppConfig {
    let ptr_path = pointer_file_path();
    if let Ok(raw) = fs::read_to_string(&ptr_path) {
        if let Ok(ptr) = serde_json::from_str::<VaultPointer>(&raw) {
            let cfg_path = PathBuf::from(&ptr.vault_path).join("config.json");
            if let Ok(cfg_raw) = fs::read_to_string(&cfg_path) {
                if let Ok(mut cfg) = serde_json::from_str::<AppConfig>(&cfg_raw) {
                    cfg.vault_path = ptr.vault_path;
                    return cfg;
                }
            }
        }
    }
    AppConfig::default()
}

pub fn save_config(cfg: &AppConfig) -> Result<(), String> {
    let vault = PathBuf::from(&cfg.vault_path);
    ensure_vault_dirs(&vault)?;

    let cfg_path = vault.join("config.json");
    let json = serde_json::to_string_pretty(cfg).map_err(|e| e.to_string())?;
    fs::write(&cfg_path, json).map_err(|e| format!("写入配置失败: {e}"))?;

    let ptr_path = pointer_file_path();
    if let Some(parent) = ptr_path.parent() {
        let _ = fs::create_dir_all(parent);
    }
    let ptr = VaultPointer {
        vault_path: cfg.vault_path.clone(),
    };
    let ptr_json = serde_json::to_string_pretty(&ptr).map_err(|e| e.to_string())?;
    fs::write(&ptr_path, ptr_json).map_err(|e| format!("写入 Vault 指针失败: {e}"))?;
    Ok(())
}

pub fn ensure_vault_dirs(vault: &Path) -> Result<(), String> {
    for sub in ["", "backups", "covers", "manifest", "logs"] {
        let dir = if sub.is_empty() {
            vault.to_path_buf()
        } else {
            vault.join(sub)
        };
        fs::create_dir_all(&dir).map_err(|e| format!("创建目录 {} 失败: {e}", dir.display()))?;
    }
    Ok(())
}

pub fn build_http_client(cfg: &AppConfig) -> Result<reqwest::Client, String> {
    let ua = format!("GameSaveManager/{}", env!("CARGO_PKG_VERSION"));
    let (client, _) = proxy::build_http_client(&cfg.proxy, 20, None, Some(180), Some(&ua), true)?;
    Ok(client)
}

pub fn detect_windows_system_proxy() -> Option<String> {
    proxy::detect_system_proxy()
}
