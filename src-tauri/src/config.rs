use crate::models::CustomGameRule;
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::{Path, PathBuf};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AppConfig {
    pub vault_path: String,
    pub vault_initialized: bool,
    pub device_name: String,
    pub retention_count: usize,
    pub use_system_proxy: bool,
    pub manual_proxy_url: Option<String>,
    pub theme: String, // "system" | "light" | "dark"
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
            use_system_proxy: true,
            manual_proxy_url: None,
            theme: "system".to_string(),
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
    if let Ok(exe) = std::env::current_exe() {
        if let Some(dir) = exe.parent() {
            let s = dir.to_string_lossy();
            if !s.to_ascii_uppercase().starts_with("C:") {
                return dir.join("Vault");
            }
        }
    }
    for drive in ["D:\\", "E:\\", "F:\\"] {
        let p = Path::new(drive);
        if p.exists() {
            return p.join("GameSaveVault");
        }
    }
    std::env::current_dir()
        .unwrap_or_else(|_| PathBuf::from("."))
        .join("Vault")
}

/// Tiny pointer file stored next to the executable (or fallback config dir)
/// so the actual Vault can live anywhere on D:/E: while staying portable.
fn pointer_file_path() -> PathBuf {
    if let Ok(exe) = std::env::current_exe() {
        if let Some(dir) = exe.parent() {
            let candidate = dir.join("gsm.vault.json");
            // Writable check when running from dev target or portable folder
            if candidate.exists() || fs::OpenOptions::new().create(true).append(true).open(&candidate).is_ok() {
                if candidate.metadata().map(|m| m.len() == 0).unwrap_or(false) {
                    let _ = fs::remove_file(&candidate);
                }
                return candidate;
            }
        }
    }
    dirs::config_dir()
        .unwrap_or_else(|| PathBuf::from("."))
        .join("GameSaveManager")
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
    let mut builder = reqwest::Client::builder()
        .user_agent("GameSaveManager/1.0")
        .connect_timeout(std::time::Duration::from_secs(20))
        .read_timeout(std::time::Duration::from_secs(180))
        .tcp_keepalive(Some(std::time::Duration::from_secs(30)))
        // HTTP/1.1 avoids HTTP/2 stream resets and stalls through local proxies on large uploads
        .http1_only();

    if cfg.use_system_proxy {
        if let Some(sys_proxy) = detect_windows_system_proxy() {
            let proxy = reqwest::Proxy::all(&sys_proxy)
                .map_err(|e| format!("系统代理格式无效 ({sys_proxy}): {e}"))?;
            builder = builder.proxy(proxy);
        } else {
            builder = builder.no_proxy();
        }
    } else if let Some(ref manual) = cfg.manual_proxy_url {
        let trimmed = manual.trim();
        if !trimmed.is_empty() {
            let normalized = if trimmed.contains("://") {
                trimmed.to_string()
            } else {
                format!("http://{trimmed}")
            };
            let proxy = reqwest::Proxy::all(&normalized)
                .map_err(|e| format!("手动代理格式无效 ({normalized}): {e}"))?;
            builder = builder.proxy(proxy);
        } else {
            builder = builder.no_proxy();
        }
    } else {
        builder = builder.no_proxy();
    }

    builder.build().map_err(|e| format!("创建网络客户端失败: {e}"))
}

#[cfg(windows)]
pub fn detect_windows_system_proxy() -> Option<String> {
    use winreg::enums::HKEY_CURRENT_USER;
    use winreg::RegKey;

    if let Ok(key) = RegKey::predef(HKEY_CURRENT_USER)
        .open_subkey("Software\\Microsoft\\Windows\\CurrentVersion\\Internet Settings")
    {
        let enabled: u32 = key.get_value("ProxyEnable").unwrap_or(0);
        if enabled != 0 {
            if let Ok(server) = key.get_value::<String, _>("ProxyServer") {
                let server = server.trim();
                if !server.is_empty() {
                    let addr = if server.contains('=') {
                        server.split(';').find_map(|part| {
                            let mut kv = part.splitn(2, '=');
                            let k = kv.next()?.trim().to_ascii_lowercase();
                            let v = kv.next()?.trim();
                            if k == "https" || k == "http" {
                                Some(v.to_string())
                            } else {
                                None
                            }
                        })
                    } else {
                        Some(server.to_string())
                    };
                    if let Some(a) = addr {
                        return Some(if a.contains("://") {
                            a
                        } else {
                            format!("http://{a}")
                        });
                    }
                }
            }
        }
    }

    for var in ["HTTPS_PROXY", "https_proxy", "HTTP_PROXY", "http_proxy", "ALL_PROXY", "all_proxy"] {
        if let Ok(val) = std::env::var(var) {
            let v = val.trim();
            if !v.is_empty() {
                return Some(if v.contains("://") {
                    v.to_string()
                } else {
                    format!("http://{v}")
                });
            }
        }
    }
    None
}

#[cfg(not(windows))]
pub fn detect_windows_system_proxy() -> Option<String> {
    None
}
