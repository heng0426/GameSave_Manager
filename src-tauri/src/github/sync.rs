use crate::backup::{
    game_backup_dir, list_all_snapshots, list_snapshots, restore_snapshot, snapshot_meta_path,
    snapshot_zip_path, SnapshotMeta,
};
use crate::config::{build_http_client, ensure_vault_dirs, AppConfig};
use crate::github::api::{
    delete_release_asset, delete_repo_file, download_release_asset, download_repo_file,
    ensure_large_blobs_release, put_repo_file, upload_release_asset,
};
use crate::github::{
    should_use_release_channel, CloudIndex, CloudSnapshotRecord, CloudStorageKind,
    ConflictResolution, GameSyncState, GameSyncSummary, SyncAllOutcome,
};
use crate::models::DetectedGame;
use reqwest::Client;
use std::collections::HashSet;
use std::fs;
use std::path::{Path, PathBuf};

const INDEX_PATH: &str = "index.json";

pub async fn fetch_cloud_index(
    client: &Client,
    token: &str,
    owner: &str,
    repo: &str,
) -> Result<CloudIndex, String> {
    match download_repo_file(client, token, owner, repo, INDEX_PATH).await? {
        Some(bytes) => {
            let mut idx: CloudIndex = serde_json::from_slice(&bytes)
                .map_err(|e| format!("解析云端 index.json 失败: {e}"))?;
            for list in idx.games.values_mut() {
                list.sort_by(|a, b| b.meta.created_at.cmp(&a.meta.created_at));
            }
            Ok(idx)
        }
        None => Ok(CloudIndex::default()),
    }
}

pub async fn save_cloud_index(
    client: &Client,
    token: &str,
    owner: &str,
    repo: &str,
    index: &mut CloudIndex,
) -> Result<(), String> {
    index.updated_at = chrono::Utc::now().to_rfc3339();
    for list in index.games.values_mut() {
        list.sort_by(|a, b| b.meta.created_at.cmp(&a.meta.created_at));
    }
    let bytes = serde_json::to_vec_pretty(index).map_err(|e| e.to_string())?;
    put_repo_file(
        client,
        token,
        owner,
        repo,
        INDEX_PATH,
        &bytes,
        "chore: update GameSave Manager cloud index",
    )
    .await
}

/// Pure deterministic sync state classifier comparing local Time Machine snapshots vs cloud records.
pub fn classify_game_sync(
    local: &[SnapshotMeta],
    remote: &[CloudSnapshotRecord],
) -> GameSyncState {
    match (local.first(), remote.first()) {
        (None, None) => GameSyncState::Synced,
        (Some(_), None) => GameSyncState::LocalOnly,
        (None, Some(_)) => GameSyncState::RemoteOnly,
        (Some(loc_latest), Some(rem_latest)) => {
            if loc_latest.id == rem_latest.meta.id
                || loc_latest.content_hash == rem_latest.meta.content_hash
            {
                return GameSyncState::Synced;
            }
            let local_ids: HashSet<&str> = local.iter().map(|s| s.id.as_str()).collect();
            let remote_ids: HashSet<&str> = remote.iter().map(|r| r.meta.id.as_str()).collect();

            let local_has_remote_latest = local_ids.contains(rem_latest.meta.id.as_str());
            let remote_has_local_latest = remote_ids.contains(loc_latest.id.as_str());

            match (local_has_remote_latest, remote_has_local_latest) {
                (true, false) => GameSyncState::LocalAhead,
                (false, true) => GameSyncState::RemoteAhead,
                // Neither side has the other's latest snapshot -> true multi-PC divergence!
                (false, false) => GameSyncState::Conflict,
                (true, true) => {
                    if loc_latest.created_at >= rem_latest.meta.created_at {
                        GameSyncState::LocalAhead
                    } else {
                        GameSyncState::RemoteAhead
                    }
                }
            }
        }
    }
}

pub fn build_sync_overview(
    vault: &Path,
    cloud_index: &CloudIndex,
) -> Vec<GameSyncSummary> {
    let local_all = list_all_snapshots(vault);
    let mut all_slugs: HashSet<String> = local_all.keys().cloned().collect();
    all_slugs.extend(cloud_index.games.keys().cloned());

    let mut summaries = Vec::new();
    for slug in all_slugs {
        let local_snaps = local_all.get(&slug).cloned().unwrap_or_default();
        let remote_recs = cloud_index.games.get(&slug).cloned().unwrap_or_default();
        let state = classify_game_sync(&local_snaps, &remote_recs);

        let (game_name, steam_app_id) = local_snaps
            .first()
            .map(|s| (s.game_name.clone(), s.steam_app_id))
            .or_else(|| {
                remote_recs
                    .first()
                    .map(|r| (r.meta.game_name.clone(), r.meta.steam_app_id))
            })
            .unwrap_or_else(|| (slug.clone(), None));

        summaries.push(GameSyncSummary {
            game_slug: slug,
            game_name,
            steam_app_id,
            state,
            local_latest: local_snaps.first().cloned(),
            remote_latest: remote_recs.first().map(|r| r.meta.clone()),
            local_count: local_snaps.len(),
            remote_count: remote_recs.len(),
            remote_snapshots: remote_recs,
        });
    }

    summaries.sort_by(|a, b| a.game_name.to_lowercase().cmp(&b.game_name.to_lowercase()));
    summaries
}

/// Compute which remote non-starred records exceed `max_unstarred` and should be pruned.
pub fn select_cloud_prunable(
    records: &[CloudSnapshotRecord],
    max_unstarred: usize,
) -> Vec<CloudSnapshotRecord> {
    if max_unstarred == 0 {
        return Vec::new();
    }
    let mut sorted = records.to_vec();
    sorted.sort_by(|a, b| b.meta.created_at.cmp(&a.meta.created_at));
    let mut unstarred_seen = 0usize;
    let mut prunable = Vec::new();
    for rec in sorted {
        if rec.meta.starred {
            continue;
        }
        unstarred_seen += 1;
        if unstarred_seen > max_unstarred {
            prunable.push(rec);
        }
    }
    prunable
}

pub async fn push_snapshot_to_github(
    cfg: &AppConfig,
    token: &str,
    owner: &str,
    repo: &str,
    game_slug: &str,
    snapshot_id: &str,
) -> Result<CloudSnapshotRecord, String> {
    let vault = PathBuf::from(&cfg.vault_path);
    let zip_p = snapshot_zip_path(&vault, game_slug, snapshot_id);
    let meta_p = snapshot_meta_path(&vault, game_slug, snapshot_id);

    let meta_raw = fs::read_to_string(&meta_p).map_err(|_| "本地快照元数据不存在".to_string())?;
    let meta: SnapshotMeta = serde_json::from_str(&meta_raw).map_err(|e| e.to_string())?;
    let zip_bytes = fs::read(&zip_p).map_err(|e| format!("读取本地快照压缩包失败: {e}"))?;

    let client = build_http_client(cfg)?;
    let mut index = fetch_cloud_index(&client, token, owner, repo).await?;

    // Avoid re-uploading an identical snapshot ID already in cloud
    if let Some(existing) = index
        .games
        .get(game_slug)
        .and_then(|list| list.iter().find(|r| r.meta.id == snapshot_id))
        .cloned()
    {
        return Ok(existing);
    }

    let storage = if should_use_release_channel(zip_bytes.len() as u64) {
        let release_id = ensure_large_blobs_release(&client, token, owner, repo).await?;
        let asset_name = format!("{game_slug}__{snapshot_id}.zip");
        let (asset_id, final_name) = upload_release_asset(
            &client,
            token,
            owner,
            repo,
            release_id,
            &asset_name,
            zip_bytes,
        )
        .await?;
        CloudStorageKind::ReleaseAsset {
            release_id,
            asset_id,
            asset_name: final_name,
        }
    } else {
        let path = format!("games/{game_slug}/blobs/{snapshot_id}.zip");
        put_repo_file(
            &client,
            token,
            owner,
            repo,
            &path,
            &zip_bytes,
            &format!("backup({game_slug}): upload snapshot {snapshot_id}"),
        )
        .await?;
        CloudStorageKind::Contents { path }
    };

    let record = CloudSnapshotRecord {
        meta: meta.clone(),
        storage,
    };

    let entry = index.games.entry(game_slug.to_string()).or_default();
    entry.retain(|r| r.meta.id != snapshot_id);
    entry.push(record.clone());

    // Prune remote non-starred snapshots beyond retention_count
    let to_prune = select_cloud_prunable(entry, cfg.retention_count);
    for old in to_prune {
        match &old.storage {
            CloudStorageKind::Contents { path } => {
                let _ = delete_repo_file(
                    &client,
                    token,
                    owner,
                    repo,
                    path,
                    &format!("prune({game_slug}): remove old snapshot {}", old.meta.id),
                )
                .await;
            }
            CloudStorageKind::ReleaseAsset { asset_id, .. } => {
                let _ = delete_release_asset(&client, token, owner, repo, *asset_id).await;
            }
        }
        entry.retain(|r| r.meta.id != old.meta.id);
    }

    save_cloud_index(&client, token, owner, repo, &mut index).await?;
    Ok(record)
}

pub async fn pull_snapshot_from_github(
    cfg: &AppConfig,
    token: &str,
    owner: &str,
    repo: &str,
    game_slug: &str,
    snapshot_id: &str,
) -> Result<SnapshotMeta, String> {
    let vault = PathBuf::from(&cfg.vault_path);
    ensure_vault_dirs(&vault)?;

    let client = build_http_client(cfg)?;
    let index = fetch_cloud_index(&client, token, owner, repo).await?;
    let record = index
        .games
        .get(game_slug)
        .and_then(|list| list.iter().find(|r| r.meta.id == snapshot_id))
        .ok_or_else(|| format!("云端未找到快照 {snapshot_id}"))?;

    let zip_bytes = match &record.storage {
        CloudStorageKind::Contents { path } => {
            download_repo_file(&client, token, owner, repo, path)
                .await?
                .ok_or_else(|| format!("云端快照文件 {path} 不存在"))?
        }
        CloudStorageKind::ReleaseAsset { asset_id, .. } => {
            download_release_asset(&client, token, owner, repo, *asset_id).await?
        }
    };

    let game_dir = game_backup_dir(&vault, game_slug);
    fs::create_dir_all(&game_dir).map_err(|e| format!("创建本地目录失败: {e}"))?;

    let zip_p = snapshot_zip_path(&vault, game_slug, snapshot_id);
    let tmp_p = game_dir.join(format!("{snapshot_id}.zip.tmp"));
    fs::write(&tmp_p, &zip_bytes).map_err(|e| format!("写入下载快照失败: {e}"))?;
    fs::rename(&tmp_p, &zip_p).map_err(|e| format!("提交下载快照失败: {e}"))?;

    let meta_p = snapshot_meta_path(&vault, game_slug, snapshot_id);
    let meta_json = serde_json::to_string_pretty(&record.meta).map_err(|e| e.to_string())?;
    fs::write(&meta_p, meta_json).map_err(|e| format!("写入快照元数据失败: {e}"))?;

    Ok(record.meta.clone())
}

pub async fn resolve_game_conflict(
    cfg: &AppConfig,
    token: &str,
    owner: &str,
    repo: &str,
    game_slug: &str,
    live_game: Option<&DetectedGame>,
    resolution: ConflictResolution,
) -> Result<String, String> {
    let vault = PathBuf::from(&cfg.vault_path);
    let client = build_http_client(cfg)?;
    let index = fetch_cloud_index(&client, token, owner, repo).await?;

    let local_latest = list_snapshots(&vault, game_slug).into_iter().next();
    let remote_latest = index
        .games
        .get(game_slug)
        .and_then(|l| l.first())
        .map(|r| r.meta.clone());

    match resolution {
        ConflictResolution::PullOverwrite => {
            let rem = remote_latest.ok_or_else(|| "云端无可用快照".to_string())?;
            pull_snapshot_from_github(cfg, token, owner, repo, game_slug, &rem.id).await?;
            let outcome = restore_snapshot(game_slug, &rem.id, live_game, cfg, None, false)?;
            Ok(format!(
                "已拉取云端版本并恢复 {} 个文件（已自动建立恢复前本地兜底）",
                outcome.restored_files
            ))
        }
        ConflictResolution::PushLocal => {
            let loc = local_latest.ok_or_else(|| "本地无可用快照".to_string())?;
            push_snapshot_to_github(cfg, token, owner, repo, game_slug, &loc.id).await?;
            Ok(format!("已推送本地快照 {} 覆盖云端最新节点", loc.id))
        }
        ConflictResolution::KeepBoth => {
            if let Some(rem) = remote_latest {
                pull_snapshot_from_github(cfg, token, owner, repo, game_slug, &rem.id).await?;
            }
            if let Some(loc) = local_latest {
                push_snapshot_to_github(cfg, token, owner, repo, game_slug, &loc.id).await?;
            }
            Ok("双版本已同时保留在本地与云端时光机中".to_string())
        }
    }
}

pub async fn sync_all_with_github(
    cfg: &AppConfig,
    token: &str,
    owner: &str,
    repo: &str,
) -> Result<SyncAllOutcome, String> {
    let vault = PathBuf::from(&cfg.vault_path);
    let client = build_http_client(cfg)?;
    let index = fetch_cloud_index(&client, token, owner, repo).await?;
    let overview = build_sync_overview(&vault, &index);

    let mut outcome = SyncAllOutcome {
        pushed: Vec::new(),
        pulled: Vec::new(),
        conflicts: Vec::new(),
        errors: Vec::new(),
    };

    for item in overview {
        match item.state {
            GameSyncState::Synced => {}
            GameSyncState::LocalAhead | GameSyncState::LocalOnly => {
                if let Some(loc) = item.local_latest {
                    match push_snapshot_to_github(cfg, token, owner, repo, &item.game_slug, &loc.id)
                        .await
                    {
                        Ok(_) => outcome.pushed.push(item.game_name),
                        Err(e) => outcome.errors.push(format!("{}: {e}", item.game_name)),
                    }
                }
            }
            GameSyncState::RemoteAhead | GameSyncState::RemoteOnly => {
                if let Some(rem) = item.remote_latest {
                    match pull_snapshot_from_github(
                        cfg,
                        token,
                        owner,
                        repo,
                        &item.game_slug,
                        &rem.id,
                    )
                    .await
                    {
                        Ok(_) => outcome.pulled.push(item.game_name),
                        Err(e) => outcome.errors.push(format!("{}: {e}", item.game_name)),
                    }
                }
            }
            GameSyncState::Conflict => {
                outcome.conflicts.push(item);
            }
        }
    }

    Ok(outcome)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn fake_meta(id: &str, hash: &str, ts: &str, starred: bool) -> SnapshotMeta {
        SnapshotMeta {
            id: id.into(),
            game_id: "steam:1245620".into(),
            game_name: "Elden Ring".into(),
            game_slug: "elden-ring".into(),
            steam_app_id: Some(1245620),
            device_name: "PC".into(),
            created_at: ts.into(),
            note: None,
            starred,
            is_pre_restore: false,
            content_hash: hash.into(),
            file_count: 2,
            raw_bytes: 1000,
            zip_bytes: 500,
            entries: vec![],
            has_registry: false,
        }
    }

    fn fake_cloud(meta: SnapshotMeta) -> CloudSnapshotRecord {
        CloudSnapshotRecord {
            storage: CloudStorageKind::Contents {
                path: format!("games/elden-ring/blobs/{}.zip", meta.id),
            },
            meta,
        }
    }

    #[test]
    fn test_dual_channel_size_routing() {
        assert!(!should_use_release_channel(1024));
        assert!(!should_use_release_channel(50 * 1024 * 1024));
        assert!(should_use_release_channel(50 * 1024 * 1024 + 1));
        assert!(should_use_release_channel(80 * 1024 * 1024)); // e.g. Black Myth: Wukong
    }

    #[test]
    fn test_sync_state_classification() {
        let s1 = fake_meta("s1", "h1", "2026-01-01T00:00:00Z", false);
        let s2_local = fake_meta("s2", "h2", "2026-01-02T00:00:00Z", false);
        let s2_remote = fake_meta("s3", "h3", "2026-01-02T01:00:00Z", false);

        assert_eq!(classify_game_sync(&[s1.clone()], &[]), GameSyncState::LocalOnly);
        assert_eq!(
            classify_game_sync(&[], &[fake_cloud(s1.clone())]),
            GameSyncState::RemoteOnly
        );
        assert_eq!(
            classify_game_sync(&[s1.clone()], &[fake_cloud(s1.clone())]),
            GameSyncState::Synced
        );
        assert_eq!(
            classify_game_sync(&[s2_local.clone(), s1.clone()], &[fake_cloud(s1.clone())]),
            GameSyncState::LocalAhead
        );
        assert_eq!(
            classify_game_sync(
                &[s1.clone()],
                &[fake_cloud(s2_remote.clone()), fake_cloud(s1.clone())]
            ),
            GameSyncState::RemoteAhead
        );
        // Diverged on two PCs -> Conflict!
        assert_eq!(
            classify_game_sync(
                &[s2_local.clone(), s1.clone()],
                &[fake_cloud(s2_remote.clone()), fake_cloud(s1.clone())]
            ),
            GameSyncState::Conflict
        );
    }

    #[test]
    fn test_cloud_pruning_preserves_starred() {
        let recs = vec![
            fake_cloud(fake_meta("s4", "h4", "2026-01-04T00:00:00Z", false)),
            fake_cloud(fake_meta("s3", "h3", "2026-01-03T00:00:00Z", false)),
            fake_cloud(fake_meta("s2", "h2", "2026-01-02T00:00:00Z", false)),
            fake_cloud(fake_meta("s1", "h1", "2026-01-01T00:00:00Z", true)),
        ];
        let prunable = select_cloud_prunable(&recs, 2);
        assert_eq!(prunable.len(), 1);
        assert_eq!(prunable[0].meta.id, "s2");
    }
}
