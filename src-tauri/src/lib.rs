pub mod app_update;
pub mod backup;
pub mod config;
pub mod cover;
pub mod github;
pub mod manifest;
pub mod models;
pub mod proxy;
pub mod scanner;
pub mod tray;
pub mod watcher;

use backup::{
    batch_backup_games, compute_live_content_hash, create_backup, delete_snapshot,
    find_running_process, init_or_move_vault, list_all_snapshots, list_snapshots,
    restore_snapshot, update_snapshot_meta, BackupOutcome, BatchBackupItem, RestoreOutcome,
    SnapshotMeta,
};
use config::{build_http_client, load_config, save_config, AppConfig};
use github::api::{check_repo_exists, create_private_repo, verify_token};
use github::sync::{
    build_sync_overview, fetch_cloud_index, pull_snapshot_from_github, push_snapshot_to_github,
    resolve_game_conflict, sync_all_with_github,
};
use github::{
    delete_github_token, load_github_token, save_github_token, CloudSnapshotRecord,
    ConflictResolution, GameSyncSummary, GitHubStatus, SyncAllOutcome,
};
use manifest::{load_manifest, update_manifest_online, ManifestIndex};
use models::{slugify, CustomGameInput, CustomGameRule, DetectedGame, ManifestStats, ScanResult};
use serde::Serialize;
use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::{Arc, RwLock};
use tauri::{AppHandle, Emitter, Manager, State};
use tokio::sync::broadcast;

pub struct AppState {
    pub config: RwLock<AppConfig>,
    pub manifest: RwLock<Option<Arc<ManifestIndex>>>,
    pub last_scan: RwLock<Vec<DetectedGame>>,
    pub app_update: app_update::AppUpdateManager,
    pub update_status_tx: broadcast::Sender<app_update::AppUpdateStatus>,
}

impl AppState {
    pub fn new_with_update_notice(post_update_notice: Option<String>) -> Self {
        let mut cfg = load_config();
        if !cfg.update.skipped_version.trim().is_empty()
            && !app_update::is_newer_version(&cfg.update.skipped_version, app_update::APP_VERSION)
        {
            cfg.update.skipped_version.clear();
            let _ = save_config(&cfg);
        }
        let last_checked = cfg.update.last_checked_at;
        let (update_status_tx, _) = broadcast::channel(32);
        Self {
            config: RwLock::new(cfg),
            manifest: RwLock::new(None),
            last_scan: RwLock::new(Vec::new()),
            app_update: app_update::AppUpdateManager::new(last_checked, post_update_notice),
            update_status_tx,
        }
    }

    pub fn emit_app_update_status(&self) {
        let _ = self.update_status_tx.send(self.app_update.snapshot());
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
fn get_system_proxy() -> Option<String> {
    config::detect_windows_system_proxy()
}

#[tauri::command]
fn save_app_config(
    state: State<'_, Arc<AppState>>,
    mut new_config: AppConfig,
) -> Result<AppConfig, String> {
    if new_config.proxy.mode == proxy::ProxyMode::Custom {
        let trimmed = new_config.proxy.url.trim().to_string();
        if trimmed.is_empty() {
            return Err("请输入代理地址，或切换为系统代理 / 直连".to_string());
        }
        new_config.proxy.url = proxy::validate_proxy_url(&trimmed)?;
    } else {
        new_config.proxy.url = new_config.proxy.url.trim().to_string();
    }
    new_config.ui_style = if new_config.ui_style == "glass" {
        "glass".to_string()
    } else {
        "heroui".to_string()
    };
    save_config(&new_config)?;
    *state.config.write().unwrap() = new_config.clone();
    Ok(new_config)
}

#[tauri::command]
fn get_app_update_state(state: State<'_, Arc<AppState>>) -> app_update::AppUpdateStatus {
    state.app_update.snapshot()
}

#[tauri::command]
fn consume_post_update_notice(state: State<'_, Arc<AppState>>) -> Option<String> {
    let notice = state.app_update.consume_post_update_notice();
    if notice.is_some() {
        state.emit_app_update_status();
    }
    notice
}

#[tauri::command]
async fn check_app_update(
    state: State<'_, Arc<AppState>>,
) -> Result<app_update::AppUpdateStatus, String> {
    Ok(app_update::check_for_updates(Arc::clone(&state), true).await)
}

#[tauri::command]
fn start_app_update_download(state: State<'_, Arc<AppState>>) -> Result<(), String> {
    app_update::spawn_windows_update_download(Arc::clone(&state))
}

#[tauri::command]
fn cancel_app_update(state: State<'_, Arc<AppState>>) -> app_update::AppUpdateStatus {
    app_update::cancel_active_update(&state)
}

#[tauri::command]
fn apply_app_update(app: AppHandle, state: State<'_, Arc<AppState>>) -> Result<(), String> {
    let silent = app
        .get_webview_window("main")
        .and_then(|w| w.is_visible().ok())
        .map(|visible| !visible)
        .unwrap_or(false);
    app_update::apply_staged_windows_update(&state, silent)?;
    app.exit(0);
    Ok(())
}

#[tauri::command]
fn skip_app_update_version(
    state: State<'_, Arc<AppState>>,
    version: String,
) -> Result<app_update::AppUpdateStatus, String> {
    app_update::skip_update_version(&state, version)
}

#[tauri::command]
fn export_staged_windows_update(state: State<'_, Arc<AppState>>) -> Result<String, String> {
    app_update::export_staged_windows_update_to_downloads(&state)
}

#[tauri::command]
fn save_update_settings(
    state: State<'_, Arc<AppState>>,
    auto_check: bool,
) -> Result<AppConfig, String> {
    let mut cfg = state.config.write().unwrap();
    cfg.update.auto_check = auto_check;
    save_config(&cfg)?;
    Ok(cfg.clone())
}

#[tauri::command]
fn relaunch_as_admin(app: AppHandle) -> Result<(), String> {
    app_update::relaunch_as_admin()?;
    app.exit(0);
    Ok(())
}

#[tauri::command]
async fn set_vault_path(
    state: State<'_, Arc<AppState>>,
    new_path: String,
    move_existing: bool,
) -> Result<AppConfig, String> {
    let st = Arc::clone(&state);
    tokio::task::spawn_blocking(move || {
        let old = st.config.read().unwrap().clone();
        let updated = init_or_move_vault(&old, &new_path, move_existing)?;
        *st.config.write().unwrap() = updated.clone();
        *st.manifest.write().unwrap() = None;
        Ok(updated)
    })
    .await
    .map_err(|e| format!("配置 Vault 异常: {e}"))?
}

#[tauri::command]
async fn scan_games(state: State<'_, Arc<AppState>>) -> Result<ScanResult, String> {
    let st = Arc::clone(&state);
    tokio::task::spawn_blocking(move || {
        let manifest = st.get_or_load_manifest()?;
        let cfg = st.config.read().unwrap().clone();
        let res = scanner::scan_all_games(&manifest, &cfg);
        *st.last_scan.write().unwrap() = res.games.clone();
        Ok(res)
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

#[tauri::command]
async fn backup_game(
    state: State<'_, Arc<AppState>>,
    game: DetectedGame,
    note: Option<String>,
    skip_if_unchanged: Option<bool>,
) -> Result<BackupOutcome, String> {
    let cfg = state.config.read().unwrap().clone();
    tokio::task::spawn_blocking(move || {
        create_backup(&game, &cfg, note, false, skip_if_unchanged.unwrap_or(false))
    })
    .await
    .map_err(|e| format!("备份线程异常: {e}"))?
}

#[tauri::command]
async fn batch_backup_all(
    state: State<'_, Arc<AppState>>,
    games: Vec<DetectedGame>,
) -> Result<Vec<BatchBackupItem>, String> {
    let cfg = state.config.read().unwrap().clone();
    tokio::task::spawn_blocking(move || Ok(batch_backup_games(&games, &cfg)))
        .await
        .map_err(|e| format!("批量备份异常: {e}"))?
}

#[tauri::command]
async fn restore_game_snapshot(
    state: State<'_, Arc<AppState>>,
    game_slug: String,
    snapshot_id: String,
    live_game: Option<DetectedGame>,
    target_steam_user: Option<String>,
    force_ignore_running: Option<bool>,
) -> Result<RestoreOutcome, String> {
    let cfg = state.config.read().unwrap().clone();
    tokio::task::spawn_blocking(move || {
        restore_snapshot(
            &game_slug,
            &snapshot_id,
            live_game.as_ref(),
            &cfg,
            target_steam_user.as_deref(),
            force_ignore_running.unwrap_or(false),
        )
    })
    .await
    .map_err(|e| format!("恢复线程异常: {e}"))?
}

#[tauri::command]
fn list_game_snapshots(state: State<'_, Arc<AppState>>, game_slug: String) -> Vec<SnapshotMeta> {
    let vault = PathBuf::from(&state.config.read().unwrap().vault_path);
    list_snapshots(&vault, &game_slug)
}

#[tauri::command]
fn list_all_game_snapshots(
    state: State<'_, Arc<AppState>>,
) -> HashMap<String, Vec<SnapshotMeta>> {
    let vault = PathBuf::from(&state.config.read().unwrap().vault_path);
    list_all_snapshots(&vault)
}

#[tauri::command]
fn update_snapshot(
    state: State<'_, Arc<AppState>>,
    game_slug: String,
    snapshot_id: String,
    note: Option<String>,
    starred: Option<bool>,
) -> Result<SnapshotMeta, String> {
    let vault = PathBuf::from(&state.config.read().unwrap().vault_path);
    update_snapshot_meta(&vault, &game_slug, &snapshot_id, note, starred)
}

#[tauri::command]
fn delete_game_snapshot(
    state: State<'_, Arc<AppState>>,
    game_slug: String,
    snapshot_id: String,
) -> Result<(), String> {
    let vault = PathBuf::from(&state.config.read().unwrap().vault_path);
    delete_snapshot(&vault, &game_slug, &snapshot_id)
}

#[tauri::command]
fn check_game_running(executable_hints: Vec<String>) -> Option<String> {
    find_running_process(&executable_hints)
}

#[tauri::command]
async fn get_game_live_hash(game: DetectedGame) -> Result<String, String> {
    tokio::task::spawn_blocking(move || compute_live_content_hash(&game))
        .await
        .map_err(|e| format!("计算哈希异常: {e}"))?
}

fn require_github_creds(cfg: &AppConfig) -> Result<(String, String, String), String> {
    let token = load_github_token()?.ok_or_else(|| "请先在设置中连接 GitHub PAT 令牌".to_string())?;
    let owner = cfg
        .github_owner
        .clone()
        .filter(|s| !s.trim().is_empty())
        .ok_or_else(|| "未检测到 GitHub 用户名，请重新验证 PAT".to_string())?;
    let repo = cfg.github_repo.trim().to_string();
    if repo.is_empty() {
        return Err("请先设置 GitHub 私有仓库名称".to_string());
    }
    Ok((token, owner, repo))
}

#[tauri::command]
async fn github_connect(
    state: State<'_, Arc<AppState>>,
    token: String,
    repo_name: Option<String>,
) -> Result<GitHubStatus, String> {
    let token = token.trim().to_string();
    if token.is_empty() {
        return Err("PAT 令牌不能为空".to_string());
    }
    let mut cfg = state.config.read().unwrap().clone();
    if let Some(rn) = repo_name {
        if !rn.trim().is_empty() {
            cfg.github_repo = rn.trim().to_string();
        }
    }
    let client = build_http_client(&cfg)?;
    let user = verify_token(&client, &token).await?;
    save_github_token(&token)?;

    cfg.github_owner = Some(user.login.clone());
    save_config(&cfg)?;
    *state.config.write().unwrap() = cfg.clone();

    let repo_exists = check_repo_exists(&client, &token, &user.login, &cfg.github_repo)
        .await
        .unwrap_or(false);

    Ok(GitHubStatus {
        connected: true,
        has_token: true,
        username: Some(user.login.clone()),
        avatar_url: user.avatar_url,
        repo_owner: Some(user.login),
        repo_name: cfg.github_repo,
        repo_exists,
        error: None,
    })
}

#[tauri::command]
fn github_disconnect(state: State<'_, Arc<AppState>>) -> Result<(), String> {
    delete_github_token()?;
    let mut cfg = state.config.write().unwrap();
    cfg.github_owner = None;
    save_config(&cfg)?;
    Ok(())
}

#[tauri::command]
async fn github_status(state: State<'_, Arc<AppState>>) -> Result<GitHubStatus, String> {
    let cfg = state.config.read().unwrap().clone();
    let token_opt = load_github_token()?;
    let Some(token) = token_opt else {
        return Ok(GitHubStatus {
            connected: false,
            has_token: false,
            username: None,
            avatar_url: None,
            repo_owner: cfg.github_owner,
            repo_name: cfg.github_repo,
            repo_exists: false,
            error: None,
        });
    };

    let client = build_http_client(&cfg)?;
    match verify_token(&client, &token).await {
        Ok(user) => {
            let repo_exists = check_repo_exists(&client, &token, &user.login, &cfg.github_repo)
                .await
                .unwrap_or(false);
            Ok(GitHubStatus {
                connected: true,
                has_token: true,
                username: Some(user.login.clone()),
                avatar_url: user.avatar_url,
                repo_owner: Some(user.login),
                repo_name: cfg.github_repo,
                repo_exists,
                error: None,
            })
        }
        Err(err) => Ok(GitHubStatus {
            connected: false,
            has_token: true,
            username: cfg.github_owner.clone(),
            avatar_url: None,
            repo_owner: cfg.github_owner,
            repo_name: cfg.github_repo,
            repo_exists: false,
            error: Some(err),
        }),
    }
}

#[tauri::command]
async fn github_create_repo(
    state: State<'_, Arc<AppState>>,
    repo_name: Option<String>,
) -> Result<String, String> {
    let mut cfg = state.config.read().unwrap().clone();
    if let Some(rn) = repo_name {
        if !rn.trim().is_empty() {
            cfg.github_repo = rn.trim().to_string();
        }
    }
    let token = load_github_token()?.ok_or_else(|| "请先连接 GitHub PAT".to_string())?;
    let client = build_http_client(&cfg)?;
    let full_name = create_private_repo(&client, &token, &cfg.github_repo).await?;
    save_config(&cfg)?;
    *state.config.write().unwrap() = cfg;
    Ok(full_name)
}

#[tauri::command]
async fn github_fetch_sync_overview(
    state: State<'_, Arc<AppState>>,
) -> Result<Vec<GameSyncSummary>, String> {
    let cfg = state.config.read().unwrap().clone();
    let (token, owner, repo) = require_github_creds(&cfg)?;
    let client = build_http_client(&cfg)?;
    let index = fetch_cloud_index(&client, &token, &owner, &repo).await?;
    let vault = PathBuf::from(&cfg.vault_path);
    Ok(build_sync_overview(&vault, &index))
}

#[tauri::command]
async fn github_push_snapshot(
    state: State<'_, Arc<AppState>>,
    game_slug: String,
    snapshot_id: String,
) -> Result<CloudSnapshotRecord, String> {
    let cfg = state.config.read().unwrap().clone();
    let (token, owner, repo) = require_github_creds(&cfg)?;
    push_snapshot_to_github(&cfg, &token, &owner, &repo, &game_slug, &snapshot_id).await
}

#[tauri::command]
async fn github_pull_snapshot(
    state: State<'_, Arc<AppState>>,
    game_slug: String,
    snapshot_id: String,
    restore_immediately: Option<bool>,
    live_game: Option<DetectedGame>,
) -> Result<SnapshotMeta, String> {
    let cfg = state.config.read().unwrap().clone();
    let (token, owner, repo) = require_github_creds(&cfg)?;
    let meta = pull_snapshot_from_github(&cfg, &token, &owner, &repo, &game_slug, &snapshot_id).await?;
    if restore_immediately.unwrap_or(false) {
        let cfg_clone = cfg.clone();
        let slug_clone = game_slug.clone();
        let id_clone = snapshot_id.clone();
        tokio::task::spawn_blocking(move || {
            restore_snapshot(&slug_clone, &id_clone, live_game.as_ref(), &cfg_clone, None, false)
        })
        .await
        .map_err(|e| format!("恢复线程异常: {e}"))??;
    }
    Ok(meta)
}

#[tauri::command]
async fn github_resolve_conflict(
    state: State<'_, Arc<AppState>>,
    game_slug: String,
    live_game: Option<DetectedGame>,
    resolution: ConflictResolution,
) -> Result<String, String> {
    let cfg = state.config.read().unwrap().clone();
    let (token, owner, repo) = require_github_creds(&cfg)?;
    resolve_game_conflict(
        &cfg,
        &token,
        &owner,
        &repo,
        &game_slug,
        live_game.as_ref(),
        resolution,
    )
    .await
}

#[tauri::command]
async fn github_sync_all(state: State<'_, Arc<AppState>>) -> Result<SyncAllOutcome, String> {
    let cfg = state.config.read().unwrap().clone();
    let (token, owner, repo) = require_github_creds(&cfg)?;
    sync_all_with_github(&cfg, &token, &owner, &repo).await
}

#[tauri::command]
async fn get_game_cover(
    state: State<'_, Arc<AppState>>,
    game_slug: String,
    game_name: String,
    steam_app_id: Option<u32>,
) -> Result<cover::CoverAssets, String> {
    let cfg = state.config.read().unwrap().clone();
    cover::fetch_or_get_cover(&cfg, &game_slug, &game_name, steam_app_id).await
}

#[tauri::command]
fn open_in_explorer(path: String) -> Result<(), String> {
    let normalized = path.trim().replace('/', "\\");
    let raw_target = PathBuf::from(&normalized);
    if !raw_target.exists() {
        return Err(format!("路径不存在: {}", raw_target.display()));
    }
    // Always open the containing save folder directly
    let folder = if raw_target.is_file() {
        raw_target
            .parent()
            .map(PathBuf::from)
            .unwrap_or(raw_target)
    } else {
        raw_target
    };
    let folder_str = folder.to_string_lossy().replace('/', "\\");
    #[cfg(target_os = "windows")]
    {
        std::process::Command::new("explorer.exe")
            .arg(&folder_str)
            .spawn()
            .map_err(|e| format!("无法打开资源管理器: {e}"))?;
        Ok(())
    }
    #[cfg(not(target_os = "windows"))]
    {
        let _ = folder_str;
        Err("当前仅支持 Windows 资源管理器打开".to_string())
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let post_update_notice = app_update::handle_startup_update_args();
    let app_state = Arc::new(AppState::new_with_update_notice(post_update_notice));
    let state_for_setup = Arc::clone(&app_state);
    let state_for_close = Arc::clone(&app_state);

    tauri::Builder::default()
        .manage(app_state)
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_autostart::init(
            tauri_plugin_autostart::MacosLauncher::LaunchAgent,
            Some(vec!["--silent"]),
        ))
        .on_window_event(move |window, event| {
            if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                let minimize_to_tray = state_for_close.config.read().unwrap().minimize_to_tray;
                if minimize_to_tray {
                    api.prevent_close();
                    let _ = window.hide();
                }
            }
        })
        .setup(move |app| {
            let silent = std::env::args().any(|a| a == "--silent");
            if let Some(window) = app.get_webview_window("main") {
                #[cfg(target_os = "windows")]
                {
                    if window_vibrancy::apply_mica(&window, None).is_err() {
                        let _ = window_vibrancy::apply_acrylic(&window, Some((24, 26, 32, 180)));
                    }
                }
                if silent {
                    let _ = window.hide();
                }
            }

            // Pre-populate scan cache silently in background so watcher & tray work even before UI opens
            let st_bg = Arc::clone(&state_for_setup);
            tauri::async_runtime::spawn(async move {
                let _ = tokio::task::spawn_blocking(move || {
                    if let Ok(manifest) = st_bg.get_or_load_manifest() {
                        let cfg = st_bg.config.read().unwrap().clone();
                        let res = scanner::scan_all_games(&manifest, &cfg);
                        *st_bg.last_scan.write().unwrap() = res.games;
                    }
                })
                .await;
            });

            let _ = tray::setup_system_tray(app.handle(), Arc::clone(&state_for_setup));
            watcher::spawn_process_watcher(app.handle().clone(), Arc::clone(&state_for_setup));

            let app_handle_for_update = app.handle().clone();
            let mut rx_for_update = state_for_setup.update_status_tx.subscribe();
            tauri::async_runtime::spawn(async move {
                while let Ok(status) = rx_for_update.recv().await {
                    let _ = app_handle_for_update.emit("app-update-state", &status);
                }
            });

            let state_for_auto_update = Arc::clone(&state_for_setup);
            tauri::async_runtime::spawn(async move {
                tokio::time::sleep(std::time::Duration::from_secs(8)).await;
                app_update::maybe_auto_check_on_startup(state_for_auto_update).await;
            });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            get_app_info,
            get_config,
            get_system_proxy,
            save_app_config,
            set_vault_path,
            scan_games,
            get_manifest_stats,
            update_manifest,
            add_custom_game,
            remove_custom_game,
            backup_game,
            batch_backup_all,
            restore_game_snapshot,
            list_game_snapshots,
            list_all_game_snapshots,
            update_snapshot,
            delete_game_snapshot,
            check_game_running,
            get_game_live_hash,
            github_connect,
            github_disconnect,
            github_status,
            github_create_repo,
            github_fetch_sync_overview,
            github_push_snapshot,
            github_pull_snapshot,
            github_resolve_conflict,
            github_sync_all,
            get_game_cover,
            open_in_explorer,
            get_app_update_state,
            consume_post_update_notice,
            check_app_update,
            start_app_update_download,
            cancel_app_update,
            apply_app_update,
            skip_app_update_version,
            export_staged_windows_update,
            save_update_settings,
            relaunch_as_admin
        ])
        .run(tauri::generate_context!())
        .expect("error while running GameSave Manager");
}
