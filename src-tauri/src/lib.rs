pub mod config;
pub mod manifest;
pub mod models;
pub mod scanner;

use config::{load_config, save_config, AppConfig};
use manifest::{load_manifest, update_manifest_online, ManifestIndex};
use models::{slugify, CustomGameInput, CustomGameRule, ManifestStats, ScanResult};
use serde::Serialize;
use std::path::PathBuf;
use std::sync::{Arc, RwLock};
use tauri::{Manager, State};

pub struct AppState {
    pub config: RwLock<AppConfig>,
    pub manifest: RwLock<Option<Arc<ManifestIndex>>>,
}

impl AppState {
    pub fn new() -> Self {
        Self {
            config: RwLock::new(load_config()),
            manifest: RwLock::new(None),
        }
    }

    pub fn get_or_load_manifest(&self) -> Result<Arc<ManifestIndex>, String> {
        if let Some(existing) = self.manifest.read().unwrap().as_ref() {
            return Ok(Arc::clone(existing));
        }
        let vault = PathBuf::from(&self.config.read().unwrap().vault_path);
        let idx = Arc::new(load_manifest(&vault)?);
        *self.manifest.write().unwrap() = Some(Arc::clone(&idx));
        Ok(idx)
    }
}

#[derive(Serialize)]
pub struct AppInfo {
    pub name: String,
    pub version: String,
    pub platform: String,
}

#[tauri::command]
fn get_app_info() -> AppInfo {
    AppInfo {
        name: "GameSave Manager".to_string(),
        version: env!("CARGO_PKG_VERSION").to_string(),
        platform: std::env::consts::OS.to_string(),
    }
}

#[tauri::command]
fn get_config(state: State<'_, Arc<AppState>>) -> AppConfig {
    state.config.read().unwrap().clone()
}

#[tauri::command]
fn save_app_config(state: State<'_, Arc<AppState>>, new_config: AppConfig) -> Result<AppConfig, String> {
    save_config(&new_config)?;
    *state.config.write().unwrap() = new_config.clone();
    Ok(new_config)
}

#[tauri::command]
async fn scan_games(state: State<'_, Arc<AppState>>) -> Result<ScanResult, String> {
    let st = Arc::clone(&state);
    tokio::task::spawn_blocking(move || {
        let manifest = st.get_or_load_manifest()?;
        let cfg = st.config.read().unwrap().clone();
        Ok(scanner::scan_all_games(&manifest, &cfg))
    })
    .await
    .map_err(|e| format!("扫描线程异常: {e}"))?
}

#[tauri::command]
async fn get_manifest_stats(state: State<'_, Arc<AppState>>) -> Result<ManifestStats, String> {
    let st = Arc::clone(&state);
    tokio::task::spawn_blocking(move || {
        let m = st.get_or_load_manifest()?;
        Ok(ManifestStats {
            game_count: m.games.len(),
            source: m.source.clone(),
            updated_at: m.updated_at.clone(),
        })
    })
    .await
    .map_err(|e| format!("加载规则库失败: {e}"))?
}

#[tauri::command]
async fn update_manifest(state: State<'_, Arc<AppState>>) -> Result<ManifestStats, String> {
    let cfg = state.config.read().unwrap().clone();
    let stats = update_manifest_online(&cfg).await?;
    // Invalidate cached manifest so next scan uses updated rules
    *state.manifest.write().unwrap() = None;
    Ok(stats)
}

#[tauri::command]
fn add_custom_game(
    state: State<'_, Arc<AppState>>,
    input: CustomGameInput,
) -> Result<CustomGameRule, String> {
    let name = input.name.trim().to_string();
    if name.is_empty() {
        return Err("游戏名称不能为空".to_string());
    }
    if input.save_paths.is_empty() && input.registry_keys.is_empty() {
        return Err("请至少添加一个存档路径或注册表键".to_string());
    }
    let rule = CustomGameRule {
        id: format!("custom:{}", slugify(&name)),
        name,
        save_paths: input.save_paths,
        registry_keys: input.registry_keys,
        executable_name: input.executable_name.filter(|s| !s.trim().is_empty()),
        steam_app_id: input.steam_app_id,
    };
    let mut cfg = state.config.write().unwrap();
    cfg.custom_games.retain(|g| g.id != rule.id);
    cfg.custom_games.push(rule.clone());
    save_config(&cfg)?;
    Ok(rule)
}

#[tauri::command]
fn remove_custom_game(state: State<'_, Arc<AppState>>, game_id: String) -> Result<(), String> {
    let mut cfg = state.config.write().unwrap();
    cfg.custom_games.retain(|g| g.id != game_id);
    save_config(&cfg)?;
    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let app_state = Arc::new(AppState::new());

    tauri::Builder::default()
        .manage(app_state)
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_autostart::init(
            tauri_plugin_autostart::MacosLauncher::LaunchAgent,
            Some(vec!["--silent"]),
        ))
        .setup(|app| {
            #[cfg(target_os = "windows")]
            if let Some(window) = app.get_webview_window("main") {
                if window_vibrancy::apply_mica(&window, None).is_err() {
                    let _ = window_vibrancy::apply_acrylic(&window, Some((24, 26, 32, 180)));
                }
            }
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            get_app_info,
            get_config,
            save_app_config,
            scan_games,
            get_manifest_stats,
            update_manifest,
            add_custom_game,
            remove_custom_game
        ])
        .run(tauri::generate_context!())
        .expect("error while running GameSave Manager");
}
