use crate::backup::batch_backup_games;
use crate::github::load_github_token;
use crate::github::sync::sync_all_with_github;
use crate::AppState;
use serde::Serialize;
use std::sync::Arc;
use tauri::menu::{Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Emitter, Manager};

#[derive(Debug, Clone, Serialize)]
pub struct TrayActionEvent {
    pub kind: String,
    pub message: String,
}

pub fn show_main_window(app: &AppHandle) {
    if let Some(win) = app.get_webview_window("main") {
        let _ = win.unminimize();
        let _ = win.show();
        let _ = win.set_focus();
    }
}

pub fn setup_system_tray(app: &AppHandle, state: Arc<AppState>) -> Result<(), tauri::Error> {
    let show_item = MenuItem::with_id(app, "show", "显示主界面", true, None::<&str>)?;
    let backup_item = MenuItem::with_id(app, "backup_all", "一键全量备份", true, None::<&str>)?;
    let sync_item = MenuItem::with_id(app, "sync_all", "一键云端同步", true, None::<&str>)?;
    let sep = PredefinedMenuItem::separator(app)?;
    let quit_item = MenuItem::with_id(app, "quit", "退出 GameSave Manager", true, None::<&str>)?;

    let menu = Menu::with_items(app, &[&show_item, &backup_item, &sync_item, &sep, &quit_item])?;

    let state_for_menu = Arc::clone(&state);
    let mut builder = TrayIconBuilder::with_id("main-tray")
        .menu(&menu)
        .tooltip("GameSave Manager")
        .show_menu_on_left_click(false)
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                show_main_window(tray.app_handle());
            }
        })
        .on_menu_event(move |app_handle, event| match event.id.as_ref() {
            "show" => show_main_window(app_handle),
            "quit" => app_handle.exit(0),
            "backup_all" => {
                let app_c = app_handle.clone();
                let st_c = Arc::clone(&state_for_menu);
                tauri::async_runtime::spawn(async move {
                    let games = st_c.last_scan.read().unwrap().clone();
                    let cfg = st_c.config.read().unwrap().clone();
                    if games.is_empty() {
                        let _ = app_c.emit(
                            "tray-action-event",
                            TrayActionEvent {
                                kind: "info".into(),
                                message: "暂无已扫描游戏可备份".into(),
                            },
                        );
                        return;
                    }
                    if let Ok(results) =
                        tokio::task::spawn_blocking(move || batch_backup_games(&games, &cfg)).await
                    {
                        let created = results.iter().filter(|r| r.ok && !r.skipped_unchanged).length_u();
                        let skipped = results.iter().filter(|r| r.ok && r.skipped_unchanged).length_u();
                        let _ = app_c.emit(
                            "tray-action-event",
                            TrayActionEvent {
                                kind: "success".into(),
                                message: format!("托盘全量备份完成：新增 {created}，无变动 {skipped}"),
                            },
                        );
                    }
                });
            }
            "sync_all" => {
                let app_c = app_handle.clone();
                let st_c = Arc::clone(&state_for_menu);
                tauri::async_runtime::spawn(async move {
                    let cfg = st_c.config.read().unwrap().clone();
                    let token = match load_github_token() {
                        Ok(Some(t)) => t,
                        _ => {
                            let _ = app_c.emit(
                                "tray-action-event",
                                TrayActionEvent {
                                    kind: "info".into(),
                                    message: "请先在主界面连接 GitHub 账号".into(),
                                },
                            );
                            return;
                        }
                    };
                    let Some(owner) = cfg.github_owner.clone() else {
                        return;
                    };
                    match sync_all_with_github(&cfg, &token, &owner, &cfg.github_repo).await {
                        Ok(out) => {
                            let msg = if !out.conflicts.is_empty() {
                                format!("云同步发现 {} 个冲突，请打开主界面确认", out.conflicts.len())
                            } else {
                                format!(
                                    "托盘云同步完成：上传 {}，拉取 {}",
                                    out.pushed.len(),
                                    out.pulled.len()
                                )
                            };
                            let _ = app_c.emit(
                                "tray-action-event",
                                TrayActionEvent {
                                    kind: if out.conflicts.is_empty() { "success" } else { "info" }.into(),
                                    message: msg,
                                },
                            );
                        }
                        Err(e) => {
                            let _ = app_c.emit(
                                "tray-action-event",
                                TrayActionEvent {
                                    kind: "error".into(),
                                    message: format!("托盘云同步失败: {e}"),
                                },
                            );
                        }
                    }
                });
            }
            _ => {}
        });

    if let Some(icon) = app.default_window_icon().cloned() {
        builder = builder.icon(icon);
    }

    builder.build(app)?;
    Ok(())
}

trait IterLenExt: Iterator {
    fn length_u(self) -> usize
    where
        Self: Sized,
    {
        self.count()
    }
}
impl<T: Iterator> IterLenExt for T {}
