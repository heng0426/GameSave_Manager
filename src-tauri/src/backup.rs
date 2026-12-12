use crate::config::{ensure_vault_dirs, save_config, AppConfig};
use crate::models::DetectedGame;
use crate::scanner::launchers::discover_launchers;
use crate::scanner::paths::{normalize_slashes, resolve_abstract_path, KnownDirs};
use crate::scanner::registry::{
    export_registry_keys, restore_registry_snapshot, RegistrySnapshot,
};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::collections::HashMap;
use std::fs::{self, File};
use std::io::{Read, Write};
use std::path::{Path, PathBuf};
use sysinfo::{ProcessesToUpdate, System};
use walkdir::WalkDir;
use zip::write::SimpleFileOptions;
use zip::{CompressionMethod, ZipArchive, ZipWriter};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SnapshotRootMapping {
    pub index: usize,
    pub abstract_path: String,
    pub is_dir: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SnapshotMeta {
    pub id: String,
    pub game_id: String,
    pub game_name: String,
    pub game_slug: String,
    pub steam_app_id: Option<u32>,
    pub device_name: String,
    pub created_at: String,
    pub note: Option<String>,
    pub starred: bool,
    pub is_pre_restore: bool,
    pub content_hash: String,
    pub file_count: u64,
    pub raw_bytes: u64,
    pub zip_bytes: u64,
    pub entries: Vec<SnapshotRootMapping>,
    pub has_registry: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BackupOutcome {
    pub snapshot: Option<SnapshotMeta>,
    pub skipped_unchanged: bool,
    pub pruned_count: usize,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RestoreOutcome {
    pub restored_files: u64,
    pub restored_registry_values: usize,
    pub safety_backup_id: Option<String>,
    pub target_paths: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BatchBackupItem {
    pub game_id: String,
    pub game_name: String,
    pub ok: bool,
    pub skipped_unchanged: bool,
    pub error: Option<String>,
}

pub fn game_backup_dir(vault: &Path, game_slug: &str) -> PathBuf {
    vault.join("backups").join(game_slug)
}

pub fn snapshot_zip_path(vault: &Path, game_slug: &str, snapshot_id: &str) -> PathBuf {
    game_backup_dir(vault, game_slug).join(format!("{snapshot_id}.zip"))
}

pub fn snapshot_meta_path(vault: &Path, game_slug: &str, snapshot_id: &str) -> PathBuf {
    game_backup_dir(vault, game_slug).join(format!("{snapshot_id}.meta.json"))
}

/// Check if any of the game's known executables is currently running.
pub fn find_running_process(executable_hints: &[String]) -> Option<String> {
    if executable_hints.is_empty() {
        return None;
    }
    let targets: Vec<String> = executable_hints
        .iter()
        .map(|s| s.to_ascii_lowercase())
        .collect();
    let mut sys = System::new();
    sys.refresh_processes(ProcessesToUpdate::All, true);
    for proc_info in sys.processes().values() {
        let pname = proc_info.name().to_string_lossy().to_ascii_lowercase();
        if targets.iter().any(|t| t == &pname) {
            return Some(proc_info.name().to_string_lossy().to_string());
        }
    }
    None
}

/// Compute a deterministic SHA-256 fingerprint of all live save files + registry values.
pub fn compute_live_content_hash(game: &DetectedGame) -> Result<String, String> {
    let mut hasher = Sha256::new();
    let mut items: Vec<(String, PathBuf)> = Vec::new();

    for sp in &game.save_paths {
        let p = PathBuf::from(&sp.resolved_path);
        if !p.exists() {
            continue;
        }
        if p.is_file() {
            items.push((sp.abstract_path.clone(), p));
        } else {
            for entry in WalkDir::new(&p).into_iter().flatten() {
                if entry.file_type().is_file() {
                    if let Ok(rel) = entry.path().strip_prefix(&p) {
                        let key = format!(
                            "{}/{}",
                            sp.abstract_path,
                            normalize_slashes(&rel.to_string_lossy())
                        );
                        items.push((key, entry.path().to_path_buf()));
                    }
                }
            }
        }
    }

    items.sort_by(|a, b| a.0.cmp(&b.0));

    let mut buf = [0u8; 64 * 1024];
    for (key, path) in items {
        hasher.update(key.as_bytes());
        hasher.update(b"\0");
        if let Ok(mut f) = File::open(&path) {
            loop {
                match f.read(&mut buf) {
                    Ok(0) => break,
                    Ok(n) => hasher.update(&buf[..n]),
                    Err(e) => return Err(format!("读取存档文件 {} 失败: {e}", path.display())),
                }
            }
        }
        hasher.update(b"\n");
    }

    let reg_paths: Vec<String> = game
        .registry_keys
        .iter()
        .filter(|r| r.exists)
        .map(|r| r.key_path.clone())
        .collect();
    if !reg_paths.is_empty() {
        let reg_snap = export_registry_keys(&reg_paths)?;
        let reg_json = serde_json::to_vec(&reg_snap).map_err(|e| e.to_string())?;
        hasher.update(b"__REGISTRY__\0");
        hasher.update(&reg_json);
    }

    Ok(hex::encode(hasher.finalize()))
}

pub fn create_backup(
    game: &DetectedGame,
    cfg: &AppConfig,
    note: Option<String>,
    is_pre_restore: bool,
    skip_if_unchanged: bool,
) -> Result<BackupOutcome, String> {
    let vault = PathBuf::from(&cfg.vault_path);
    ensure_vault_dirs(&vault)?;

    let content_hash = compute_live_content_hash(game)?;
    if skip_if_unchanged {
        let existing = list_snapshots(&vault, &game.slug);
        if let Some(latest) = existing.first() {
            if latest.content_hash == content_hash {
                return Ok(BackupOutcome {
                    snapshot: None,
                    skipped_unchanged: true,
                    pruned_count: 0,
                });
            }
        }
    }

    let game_dir = game_backup_dir(&vault, &game.slug);
    fs::create_dir_all(&game_dir).map_err(|e| format!("创建备份目录失败: {e}"))?;

    let now = chrono::Utc::now();
    let short_uid = &uuid::Uuid::new_v4().simple().to_string()[..8];
    let snapshot_id = format!("{}_{}", now.format("%Y%m%dT%H%M%SZ"), short_uid);

    let zip_path = snapshot_zip_path(&vault, &game.slug, &snapshot_id);
    let tmp_zip_path = game_dir.join(format!("{snapshot_id}.zip.tmp"));

    let file = File::create(&tmp_zip_path).map_err(|e| format!("创建临时快照包失败: {e}"))?;
    let mut zip = ZipWriter::new(file);
    let options = SimpleFileOptions::default()
        .compression_method(CompressionMethod::Deflated)
        .compression_level(Some(5));

    let mut entries_map = Vec::new();
    let mut file_count = 0u64;
    let mut raw_bytes = 0u64;
    let mut buf = [0u8; 64 * 1024];

    for (idx, sp) in game.save_paths.iter().enumerate() {
        let p = Path::new(&sp.resolved_path);
        if !p.exists() {
            continue;
        }
        let is_dir = p.is_dir();
        entries_map.push(SnapshotRootMapping {
            index: idx,
            abstract_path: sp.abstract_path.clone(),
            is_dir,
        });

        if is_dir {
            for entry in WalkDir::new(p).into_iter().flatten() {
                if !entry.file_type().is_file() {
                    continue;
                }
                let Ok(rel) = entry.path().strip_prefix(p) else {
                    continue;
                };
                let archive_name = format!(
                    "files/{idx}/{}",
                    normalize_slashes(&rel.to_string_lossy())
                );
                zip.start_file(&archive_name, options)
                    .map_err(|e| format!("写入压缩条目失败: {e}"))?;
                let mut src = File::open(entry.path())
                    .map_err(|e| format!("读取存档文件 {} 失败: {e}", entry.path().display()))?;
                loop {
                    let n = src.read(&mut buf).map_err(|e| e.to_string())?;
                    if n == 0 {
                        break;
                    }
                    zip.write_all(&buf[..n]).map_err(|e| e.to_string())?;
                    raw_bytes += n as u64;
                }
                file_count += 1;
            }
        } else {
            let fname = p
                .file_name()
                .and_then(|s| s.to_str())
                .unwrap_or("save.dat");
            let archive_name = format!("files/{idx}/{fname}");
            zip.start_file(&archive_name, options)
                .map_err(|e| format!("写入压缩条目失败: {e}"))?;
            let mut src = File::open(p)
                .map_err(|e| format!("读取存档文件 {} 失败: {e}", p.display()))?;
            loop {
                let n = src.read(&mut buf).map_err(|e| e.to_string())?;
                if n == 0 {
                    break;
                }
                zip.write_all(&buf[..n]).map_err(|e| e.to_string())?;
                raw_bytes += n as u64;
            }
            file_count += 1;
        }
    }

    // Export registry keys if present
    let reg_paths: Vec<String> = game
        .registry_keys
        .iter()
        .filter(|r| r.exists)
        .map(|r| r.key_path.clone())
        .collect();
    let mut has_registry = false;
    if !reg_paths.is_empty() {
        let reg_snap = export_registry_keys(&reg_paths)?;
        if !reg_snap.keys.is_empty() {
            let reg_bytes = serde_json::to_vec_pretty(&reg_snap).map_err(|e| e.to_string())?;
            zip.start_file("registry.json", options)
                .map_err(|e| format!("写入注册表快照失败: {e}"))?;
            zip.write_all(&reg_bytes).map_err(|e| e.to_string())?;
            has_registry = true;
        }
    }

    if file_count == 0 && !has_registry {
        drop(zip);
        let _ = fs::remove_file(&tmp_zip_path);
        return Err("未找到可备份的存档文件或注册表项".to_string());
    }

    let mut meta = SnapshotMeta {
        id: snapshot_id.clone(),
        game_id: game.id.clone(),
        game_name: game.name.clone(),
        game_slug: game.slug.clone(),
        steam_app_id: game.steam_app_id,
        device_name: cfg.device_name.clone(),
        created_at: now.to_rfc3339(),
        note: note.filter(|s| !s.trim().is_empty()),
        starred: false,
        is_pre_restore,
        content_hash,
        file_count,
        raw_bytes,
        zip_bytes: 0,
        entries: entries_map,
        has_registry,
    };

    let meta_bytes = serde_json::to_vec_pretty(&meta).map_err(|e| e.to_string())?;
    zip.start_file("snapshot.json", options)
        .map_err(|e| format!("写入快照元数据失败: {e}"))?;
    zip.write_all(&meta_bytes).map_err(|e| e.to_string())?;

    zip.finish().map_err(|e| format!("完成压缩包失败: {e}"))?;
    fs::rename(&tmp_zip_path, &zip_path).map_err(|e| format!("提交快照文件失败: {e}"))?;

    meta.zip_bytes = fs::metadata(&zip_path).map(|m| m.len()).unwrap_or(0);
    let sidecar_path = snapshot_meta_path(&vault, &game.slug, &snapshot_id);
    let sidecar_json = serde_json::to_string_pretty(&meta).map_err(|e| e.to_string())?;
    fs::write(&sidecar_path, sidecar_json).map_err(|e| format!("写入元数据缓存失败: {e}"))?;

    let pruned_count = if !is_pre_restore {
        enforce_retention(&vault, &game.slug, cfg.retention_count)
    } else {
        0
    };

    Ok(BackupOutcome {
        snapshot: Some(meta),
        skipped_unchanged: false,
        pruned_count,
    })
}

/// Keep all starred snapshots forever; keep up to `max_unstarred` newest non-starred snapshots.
pub fn enforce_retention(vault: &Path, game_slug: &str, max_unstarred: usize) -> usize {
    if max_unstarred == 0 {
        return 0;
    }
    let snapshots = list_snapshots(vault, game_slug);
    let mut unstarred_seen = 0usize;
    let mut pruned = 0usize;
    for snap in snapshots {
        if snap.starred {
            continue;
        }
        unstarred_seen += 1;
        if unstarred_seen > max_unstarred {
            if delete_snapshot(vault, game_slug, &snap.id).is_ok() {
                pruned += 1;
            }
        }
    }
    pruned
}

pub fn list_snapshots(vault: &Path, game_slug: &str) -> Vec<SnapshotMeta> {
    let dir = game_backup_dir(vault, game_slug);
    let Ok(entries) = fs::read_dir(&dir) else {
        return Vec::new();
    };
    let mut list = Vec::new();
    for entry in entries.flatten() {
        let p = entry.path();
        if p.file_name()
            .and_then(|s| s.to_str())
            .map(|n| n.ends_with(".meta.json"))
            .unwrap_or(false)
        {
            if let Ok(raw) = fs::read_to_string(&p) {
                if let Ok(meta) = serde_json::from_str::<SnapshotMeta>(&raw) {
                    list.push(meta);
                }
            }
        }
    }
    list.sort_by(|a, b| b.created_at.cmp(&a.created_at));
    list
}

pub fn list_all_snapshots(vault: &Path) -> HashMap<String, Vec<SnapshotMeta>> {
    let root = vault.join("backups");
    let mut map = HashMap::new();
    let Ok(entries) = fs::read_dir(&root) else {
        return map;
    };
    for entry in entries.flatten() {
        let p = entry.path();
        if p.is_dir() {
            if let Some(slug) = p.file_name().and_then(|s| s.to_str()) {
                let snaps = list_snapshots(vault, slug);
                if !snaps.is_empty() {
                    map.insert(slug.to_string(), snaps);
                }
            }
        }
    }
    map
}

pub fn update_snapshot_meta(
    vault: &Path,
    game_slug: &str,
    snapshot_id: &str,
    note: Option<String>,
    starred: Option<bool>,
) -> Result<SnapshotMeta, String> {
    let meta_path = snapshot_meta_path(vault, game_slug, snapshot_id);
    let raw = fs::read_to_string(&meta_path).map_err(|_| "未找到指定快照".to_string())?;
    let mut meta: SnapshotMeta =
        serde_json::from_str(&raw).map_err(|e| format!("解析快照元数据失败: {e}"))?;
    if let Some(n) = note {
        let trimmed = n.trim().to_string();
        meta.note = if trimmed.is_empty() {
            None
        } else {
            Some(trimmed)
        };
    }
    if let Some(s) = starred {
        meta.starred = s;
    }
    let json = serde_json::to_string_pretty(&meta).map_err(|e| e.to_string())?;
    fs::write(&meta_path, json).map_err(|e| format!("保存快照元数据失败: {e}"))?;
    Ok(meta)
}

pub fn delete_snapshot(vault: &Path, game_slug: &str, snapshot_id: &str) -> Result<(), String> {
    let zip_p = snapshot_zip_path(vault, game_slug, snapshot_id);
    let meta_p = snapshot_meta_path(vault, game_slug, snapshot_id);
    if zip_p.exists() {
        fs::remove_file(&zip_p).map_err(|e| format!("删除快照压缩包失败: {e}"))?;
    }
    if meta_p.exists() {
        fs::remove_file(&meta_p).map_err(|e| format!("删除快照元数据失败: {e}"))?;
    }
    Ok(())
}

pub fn restore_snapshot(
    game_slug: &str,
    snapshot_id: &str,
    live_game: Option<&DetectedGame>,
    cfg: &AppConfig,
    target_steam_user: Option<&str>,
    force_ignore_running: bool,
) -> Result<RestoreOutcome, String> {
    // 1. Running process guard to prevent save corruption
    if !force_ignore_running {
        if let Some(g) = live_game {
            if let Some(proc_name) = find_running_process(&g.executable_hints) {
                return Err(format!(
                    "检测到游戏进程 ({proc_name}) 正在运行，请先关闭游戏后再恢复存档以防坏档"
                ));
            }
        }
    }

    let discovery = discover_launchers();
    let dirs = KnownDirs::detect(discovery.steam_root, discovery.steam_user_ids);
    let install_dir = live_game
        .and_then(|g| g.install_dir.as_deref())
        .map(Path::new);

    restore_snapshot_with_dirs(
        game_slug,
        snapshot_id,
        live_game,
        cfg,
        &dirs,
        install_dir,
        target_steam_user,
    )
}

/// Core restore implementation parameterized with `KnownDirs` so cross-PC path remapping
/// can be verified cleanly in automated tests.
pub fn restore_snapshot_with_dirs(
    game_slug: &str,
    snapshot_id: &str,
    live_game: Option<&DetectedGame>,
    cfg: &AppConfig,
    dirs: &KnownDirs,
    install_dir: Option<&Path>,
    target_steam_user: Option<&str>,
) -> Result<RestoreOutcome, String> {
    let vault = PathBuf::from(&cfg.vault_path);
    let zip_path = snapshot_zip_path(&vault, game_slug, snapshot_id);
    if !zip_path.exists() {
        return Err(format!("快照文件不存在: {}", zip_path.display()));
    }

    // 2. Auto pre-restore safety backup if live game has existing files/registry
    let mut safety_backup_id = None;
    if let Some(g) = live_game {
        let has_live_data = g.file_count > 0 || g.registry_keys.iter().any(|r| r.exists);
        if has_live_data {
            if let Ok(outcome) = create_backup(
                g,
                cfg,
                Some("恢复前自动保护".to_string()),
                true,
                false,
            ) {
                safety_backup_id = outcome.snapshot.map(|s| s.id);
            }
        }
    }

    // 3. Open zip and parse snapshot.json
    let file = File::open(&zip_path).map_err(|e| format!("打开快照压缩包失败: {e}"))?;
    let mut archive = ZipArchive::new(file).map_err(|e| format!("解析快照压缩包失败: {e}"))?;

    let meta: SnapshotMeta = {
        let mut meta_file = archive
            .by_name("snapshot.json")
            .map_err(|_| "快照包缺少 snapshot.json 元数据".to_string())?;
        let mut s = String::new();
        meta_file.read_to_string(&mut s).map_err(|e| e.to_string())?;
        serde_json::from_str(&s).map_err(|e| format!("解析 snapshot.json 失败: {e}"))?
    };

    // Resolve all target root paths first before mutating disk!
    let mut resolved_roots: HashMap<usize, (PathBuf, bool)> = HashMap::new();
    let mut target_paths = Vec::new();
    for mapping in &meta.entries {
        let target = resolve_abstract_path(
            &mapping.abstract_path,
            dirs,
            install_dir,
            target_steam_user,
        )?;
        target_paths.push(target.to_string_lossy().to_string());
        resolved_roots.insert(mapping.index, (target, mapping.is_dir));
    }

    // Prepare directories (clear existing directory roots cleanly to avoid ghost files from newer saves)
    for (target, is_dir) in resolved_roots.values() {
        if *is_dir {
            if target.exists() {
                fs::remove_dir_all(target)
                    .map_err(|e| format!("清理旧存档目录 {} 失败: {e}", target.display()))?;
            }
            fs::create_dir_all(target)
                .map_err(|e| format!("创建目标存档目录 {} 失败: {e}", target.display()))?;
        } else if let Some(parent) = target.parent() {
            fs::create_dir_all(parent)
                .map_err(|e| format!("创建父目录 {} 失败: {e}", parent.display()))?;
        }
    }

    // 4. Extract files
    let mut restored_files = 0u64;
    let mut registry_json_raw: Option<String> = None;

    for i in 0..archive.len() {
        let mut entry = archive.by_index(i).map_err(|e| e.to_string())?;
        let name = entry.name().to_string();

        if name == "registry.json" {
            let mut s = String::new();
            entry.read_to_string(&mut s).map_err(|e| e.to_string())?;
            registry_json_raw = Some(s);
            continue;
        }
        if !name.starts_with("files/") || entry.is_dir() {
            continue;
        }
        let rest = &name["files/".len()..];
        let Some((idx_str, rel_path)) = rest.split_once('/') else {
            continue;
        };
        let Ok(idx) = idx_str.parse::<usize>() else {
            continue;
        };
        let Some((root_target, is_dir)) = resolved_roots.get(&idx) else {
            continue;
        };

        // Guard against zip-slip path traversal
        if rel_path.contains("..") {
            return Err(format!("快照包含非法路径: {name}"));
        }

        let dest_path = if *is_dir {
            root_target.join(rel_path)
        } else {
            root_target.clone()
        };
        if let Some(parent) = dest_path.parent() {
            fs::create_dir_all(parent)
                .map_err(|e| format!("创建子目录 {} 失败: {e}", parent.display()))?;
        }
        let mut out_file = File::create(&dest_path)
            .map_err(|e| format!("写入恢复文件 {} 失败: {e}", dest_path.display()))?;
        std::io::copy(&mut entry, &mut out_file)
            .map_err(|e| format!("解压恢复文件 {} 失败: {e}", dest_path.display()))?;
        restored_files += 1;
    }

    // 5. Restore registry if snapshot had registry entries
    let mut restored_registry_values = 0usize;
    if let Some(reg_raw) = registry_json_raw {
        let reg_snap: RegistrySnapshot =
            serde_json::from_str(&reg_raw).map_err(|e| format!("解析注册表快照失败: {e}"))?;
        restored_registry_values = restore_registry_snapshot(&reg_snap)?;
    }

    Ok(RestoreOutcome {
        restored_files,
        restored_registry_values,
        safety_backup_id,
        target_paths,
    })
}

pub fn batch_backup_games(games: &[DetectedGame], cfg: &AppConfig) -> Vec<BatchBackupItem> {
    games
        .iter()
        .map(|g| match create_backup(g, cfg, None, false, true) {
            Ok(outcome) => BatchBackupItem {
                game_id: g.id.clone(),
                game_name: g.name.clone(),
                ok: true,
                skipped_unchanged: outcome.skipped_unchanged,
                error: None,
            },
            Err(e) => BatchBackupItem {
                game_id: g.id.clone(),
                game_name: g.name.clone(),
                ok: false,
                skipped_unchanged: false,
                error: Some(e),
            },
        })
        .collect()
}

/// Initialize or move the Vault directory cleanly (keeping C: drive clean).
pub fn init_or_move_vault(
    old_cfg: &AppConfig,
    new_vault_path: &str,
    move_existing: bool,
) -> Result<AppConfig, String> {
    let trimmed = new_vault_path.trim();
    if trimmed.is_empty() {
        return Err("备份库目录不能为空".to_string());
    }
    let old_vault = PathBuf::from(&old_cfg.vault_path);
    let new_vault = PathBuf::from(trimmed);
    ensure_vault_dirs(&new_vault)?;

    if move_existing && old_vault.exists() && old_vault != new_vault {
        for sub in ["backups", "covers", "manifest"] {
            let src = old_vault.join(sub);
            let dst = new_vault.join(sub);
            if src.exists() {
                copy_dir_recursive(&src, &dst)?;
            }
        }
    }

    let mut updated = old_cfg.clone();
    updated.vault_path = trimmed.to_string();
    updated.vault_initialized = true;
    save_config(&updated)?;
    Ok(updated)
}

fn copy_dir_recursive(src: &Path, dst: &Path) -> Result<(), String> {
    fs::create_dir_all(dst).map_err(|e| format!("创建目录失败: {e}"))?;
    for entry in WalkDir::new(src).into_iter().flatten() {
        let Ok(rel) = entry.path().strip_prefix(src) else {
            continue;
        };
        let target = dst.join(rel);
        if entry.file_type().is_dir() {
            fs::create_dir_all(&target).map_err(|e| e.to_string())?;
        } else if entry.file_type().is_file() {
            if let Some(p) = target.parent() {
                fs::create_dir_all(p).map_err(|e| e.to_string())?;
            }
            fs::copy(entry.path(), &target).map_err(|e| format!("迁移文件失败: {e}"))?;
        }
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::models::{GameSource, SavePathEntry};

    fn make_test_dirs(root: &Path, user: &str) -> KnownDirs {
        let base = root.join(user);
        KnownDirs {
            home: base.clone(),
            win_app_data: base.join("AppData\\Roaming"),
            win_local_app_data: base.join("AppData\\Local"),
            win_local_app_data_low: base.join("AppData\\LocalLow"),
            win_documents: base.join("Documents"),
            win_public: root.join("Public"),
            win_saved_games: base.join("Saved Games"),
            win_program_data: root.join("ProgramData"),
            os_user_name: user.to_string(),
            steam_root: Some(root.join("Steam")),
            steam_user_ids: vec![format!("user_{user}")],
        }
    }

    #[test]
    fn test_backup_restore_safety_net_and_cross_pc_remap() {
        let tmp = std::env::temp_dir().join(format!("gsm_p2_test_{}", uuid::Uuid::new_v4().simple()));
        let vault = tmp.join("Vault");
        let dirs_a = make_test_dirs(&tmp, "PC_A");
        let dirs_b = make_test_dirs(&tmp, "PC_B");

        let save_dir_a = dirs_a.win_documents.join("My Games\\EldenTest");
        fs::create_dir_all(&save_dir_a).unwrap();
        fs::write(save_dir_a.join("slot1.sl2"), b"BOSS_DEFEATED_V1").unwrap();
        fs::write(save_dir_a.join("meta.bin"), b"META_V1").unwrap();

        let mut cfg = AppConfig::default();
        cfg.vault_path = vault.to_string_lossy().to_string();
        cfg.retention_count = 2;

        let game = DetectedGame {
            id: "steam:1245620".into(),
            name: "Elden Test".into(),
            slug: "elden-test".into(),
            source: GameSource::Steam,
            steam_app_id: Some(1245620),
            gog_id: None,
            steam_account_id: None,
            install_dir: None,
            executable_hints: vec![],
            save_paths: vec![SavePathEntry {
                abstract_path: "<winDocuments>/My Games/EldenTest".into(),
                resolved_path: save_dir_a.to_string_lossy().to_string(),
                exists: true,
                is_dir: true,
                file_count: 2,
                total_bytes: 23,
            }],
            registry_keys: vec![],
            file_count: 2,
            total_bytes: 23,
            last_modified: None,
            custom: false,
        };

        // 1. Backup V1
        let b1 = create_backup(&game, &cfg, Some("打女武神前".into()), false, false).unwrap();
        let snap1 = b1.snapshot.expect("snap1 created");
        assert_eq!(snap1.file_count, 2);
        assert_eq!(snap1.note.as_deref(), Some("打女武神前"));

        // 2. Skip unchanged check
        let b_skip = create_backup(&game, &cfg, None, false, true).unwrap();
        assert!(b_skip.skipped_unchanged);

        // 3. Mutate live save to V2 & restore V1 -> verify content restored + pre-restore safety backup created!
        fs::write(save_dir_a.join("slot1.sl2"), b"CORRUPTED_V2").unwrap();
        fs::write(save_dir_a.join("ghost_file.tmp"), b"SHOULD_BE_REMOVED").unwrap();

        let restored = restore_snapshot_with_dirs(
            "elden-test",
            &snap1.id,
            Some(&game),
            &cfg,
            &dirs_a,
            None,
            None,
        )
        .unwrap();
        assert_eq!(restored.restored_files, 2);
        assert!(restored.safety_backup_id.is_some());
        assert_eq!(fs::read(save_dir_a.join("slot1.sl2")).unwrap(), b"BOSS_DEFEATED_V1");
        assert!(!save_dir_a.join("ghost_file.tmp").exists());

        // 4. Cross-PC remap test: restore snap1 onto brand new PC_B where folder didn't even exist yet!
        let restored_b = restore_snapshot_with_dirs(
            "elden-test",
            &snap1.id,
            None,
            &cfg,
            &dirs_b,
            None,
            None,
        )
        .unwrap();
        assert_eq!(restored_b.restored_files, 2);
        let save_dir_b = dirs_b.win_documents.join("My Games\\EldenTest");
        assert_eq!(fs::read(save_dir_b.join("slot1.sl2")).unwrap(), b"BOSS_DEFEATED_V1");

        // 5. Starred protection + retention=2 test
        update_snapshot_meta(&vault, "elden-test", &snap1.id, None, Some(true)).unwrap();
        fs::write(save_dir_a.join("slot1.sl2"), b"V3").unwrap();
        create_backup(&game, &cfg, None, false, false).unwrap();
        fs::write(save_dir_a.join("slot1.sl2"), b"V4").unwrap();
        create_backup(&game, &cfg, None, false, false).unwrap();
        fs::write(save_dir_a.join("slot1.sl2"), b"V5").unwrap();
        create_backup(&game, &cfg, None, false, false).unwrap();

        let remaining = list_snapshots(&vault, "elden-test");
        assert!(remaining.iter().any(|s| s.id == snap1.id && s.starred));
        let unstarred_count = remaining.iter().filter(|s| !s.starred).count();
        assert_eq!(unstarred_count, 2);

        let _ = fs::remove_dir_all(&tmp);
    }
}
