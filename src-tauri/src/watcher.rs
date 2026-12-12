use crate::backup::create_backup;
use crate::github::load_github_token;
use crate::github::sync::push_snapshot_to_github;
use crate::models::DetectedGame;
use crate::AppState;
use serde::Serialize;
use std::collections::{HashMap, HashSet};
use std::sync::Arc;
use std::time::Duration;
use sysinfo::{ProcessesToUpdate, System};
use tauri::{AppHandle, Emitter};

#[derive(Debug, Clone, Serialize)]
pub struct AutoBackupEvent {
    pub game_slug: String,
    pub game_name: String,
    pub ok: bool,
    pub pushed: bool,
    pub message: String,
}

/// Pure process state tracker: tracks which known games are currently running
/// and yields games that just transitioned from running -> exited.
#[derive(Default)]
pub struct WatcherTracker {
    running: HashMap<String, DetectedGame>,
}

impl WatcherTracker {
    pub fn step(&mut self, known_games: &[DetectedGame], live_proc_names_lower: &HashSet<String>) -> Vec<DetectedGame> {
        let mut currently_running_slugs = HashSet::new();

        for game in known_games {
            if game.executable_hints.is_empty() {
                continue;
            }
            let is_active = game
                .executable_hints
                .iter()
                .any(|exe| live_proc_names_lower.contains(&exe.to_ascii_lowercase()));
            if is_active {
                currently_running_slugs.insert(game.slug.clone());
                self.running.insert(game.slug.clone(), game.clone());
            }
        }

        let exited_slugs: Vec<String> = self
            .running
            .keys()
            .filter(|slug| !currently_running_slugs.contains(*slug))
            .cloned()
            .collect();

        let mut exited_games = Vec::new();
        for slug in exited_slugs {
            if let Some(g) = self.running.remove(&slug) {
                exited_games.push(g);
            }
        }
        exited_games
    }
}

pub fn spawn_process_watcher(app: AppHandle, state: Arc<AppState>) {
    tauri::async_runtime::spawn(async move {
        let mut tracker = WatcherTracker::default();
        let mut sys = System::new();

        loop {
            tokio::time::sleep(Duration::from_secs(4)).await;

            let cfg = state.config.read().unwrap().clone();
            if !cfg.auto_backup_on_exit {
                tracker.running.clear();
                continue;
            }

            let known_games = state.last_scan.read().unwrap().clone();
            if known_games.is_empty() {
                continue;
            }

            sys.refresh_processes(ProcessesToUpdate::All, true);
            let live_procs: HashSet<String> = sys
                .processes()
                .values()
                .map(|p| p.name().to_string_lossy().to_ascii_lowercase())
                .collect();

            let exited = tracker.step(&known_games, &live_procs);
            for game in exited {
                let app_clone = app.clone();
                let st_clone = Arc::clone(&state);
                tauri::async_runtime::spawn(async move {
                    // 3-second debounce to ensure game finishes flushing save files to disk
                    tokio::time::sleep(Duration::from_secs(3)).await;
                    let cfg_now = st_clone.config.read().unwrap().clone();
                    let game_for_backup = game.clone();
                    let cfg_for_backup = cfg_now.clone();

                    let backup_res = tokio::task::spawn_blocking(move || {
                        create_backup(
                            &game_for_backup,
                            &cfg_for_backup,
                            Some("退出游戏自动备份".to_string()),
                            false,
                            true,
                        )
                    })
                    .await;

                    match backup_res {
                        Ok(Ok(outcome)) => {
                            if outcome.skipped_unchanged {
                                return;
                            }
                            let mut pushed = false;
                            let mut msg = format!("检测到「{}」退出，已自动备份", game.name);

                            if cfg_now.auto_push_on_backup {
                                if let (Some(snap), Ok(Some(token)), Some(owner)) = (
                                    outcome.snapshot.as_ref(),
                                    load_github_token(),
                                    cfg_now.github_owner.as_deref(),
                                ) {
                                    if push_snapshot_to_github(
                                        &cfg_now,
                                        &token,
                                        owner,
                                        &cfg_now.github_repo,
                                        &game.slug,
                                        &snap.id,
                                    )
                                    .await
                                    .is_ok()
                                    {
                                        pushed = true;
                                        msg = format!("「{}」退出已自动备份并同步至 GitHub", game.name);
                                    }
                                }
                            }

                            let _ = app_clone.emit(
                                "auto-backup-event",
                                AutoBackupEvent {
                                    game_slug: game.slug,
                                    game_name: game.name,
                                    ok: true,
                                    pushed,
                                    message: msg,
                                },
                            );
                        }
                        Ok(Err(e)) => {
                            let _ = app_clone.emit(
                                "auto-backup-event",
                                AutoBackupEvent {
                                    game_slug: game.slug,
                                    game_name: game.name.clone(),
                                    ok: false,
                                    pushed: false,
                                    message: format!("「{}」自动备份失败: {e}", game.name),
                                },
                            );
                        }
                        Err(_) => {}
                    }
                });
            }
        }
    });
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::models::GameSource;

    fn mock_game(slug: &str, exe: &str) -> DetectedGame {
        DetectedGame {
            id: format!("game:{slug}"),
            name: slug.to_string(),
            slug: slug.to_string(),
            source: GameSource::Steam,
            steam_app_id: None,
            gog_id: None,
            steam_account_id: None,
            install_dir: None,
            executable_hints: vec![exe.to_string()],
            save_paths: vec![],
            registry_keys: vec![],
            file_count: 1,
            total_bytes: 100,
            last_modified: None,
            custom: false,
        }
    }

    #[test]
    fn test_watcher_tracks_launch_and_exit_once() {
        let mut tracker = WatcherTracker::default();
        let games = vec![mock_game("elden-ring", "eldenring.exe")];

        // Idle -> nothing exited
        let empty = HashSet::new();
        assert!(tracker.step(&games, &empty).is_empty());

        // Running -> nothing exited yet
        let mut procs = HashSet::new();
        procs.insert("eldenring.exe".to_string());
        assert!(tracker.step(&games, &procs).is_empty());

        // Still running -> still nothing exited
        assert!(tracker.step(&games, &procs).is_empty());

        // Exited -> fires exactly once
        let exited = tracker.step(&games, &empty);
        assert_eq!(exited.len(), 1);
        assert_eq!(exited[0].slug, "elden-ring");

        // Next tick idle -> does NOT fire again
        assert!(tracker.step(&games, &empty).is_empty());
    }
}
