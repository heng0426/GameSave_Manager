pub mod launchers;
pub mod paths;
pub mod registry;
pub mod standalone;

use crate::config::AppConfig;
use crate::manifest::{normalize_title, ManifestGame, ManifestIndex};
use crate::models::{
    slugify, DetectedGame, GameSource, RegistryKeyEntry, SavePathEntry, ScanResult,
};
use launchers::{discover_launchers, InstalledGame};
use paths::{abstract_local_path, expand_template_paths, KnownDirs};
use std::collections::{HashMap, HashSet};
use std::fs;
use std::path::{Path, PathBuf};
use std::time::{Instant, SystemTime};
use walkdir::WalkDir;

pub fn scan_all_games(manifest: &ManifestIndex, cfg: &AppConfig) -> ScanResult {
    let started = Instant::now();
    let discovery = discover_launchers();
    let dirs = KnownDirs::detect(discovery.steam_root.clone(), discovery.steam_user_ids.clone());

    // Map canonical key -> DetectedGame for clean deduplication & merging
    let mut games_map: HashMap<String, DetectedGame> = HashMap::new();
    let mut matched_manifest_titles: HashSet<String> = HashSet::new();

    // 1. Installed launcher games matched against Ludusavi manifest
    for inst in &discovery.installed_games {
        if inst.source == GameSource::Xbox {
            if let Some(ref wgs) = inst.install_dir {
                let entry = inspect_save_path(
                    abstract_local_path(wgs, &dirs, None, None),
                    wgs,
                );
                if entry.file_count > 0 {
                    let slug = slugify(&inst.name);
                    let id = format!("xbox:{slug}");
                    let mut g = make_base_game(
                        id.clone(),
                        inst.name.clone(),
                        slug,
                        GameSource::Xbox,
                        None,
                        None,
                        None,
                        inst.executable_hints.clone(),
                        false,
                    );
                    g.save_paths.push(entry);
                    finalize_stats(&mut g);
                    games_map.insert(id, g);
                }
            }
            continue;
        }

        if let Some((title, mgame)) = match_installed_to_manifest(inst, manifest) {
            matched_manifest_titles.insert(title.clone());
            if let Some(game) = build_game_from_manifest(
                &title,
                mgame,
                inst.source.clone(),
                inst.steam_app_id.or_else(|| mgame.steam.as_ref().and_then(|s| s.id)),
                inst.gog_id.clone().or_else(|| mgame.gog.as_ref().and_then(|g| g.id.map(|i| i.to_string()))),
                inst.install_dir.as_deref(),
                &inst.executable_hints,
                &dirs,
            ) {
                merge_game(&mut games_map, game);
            }
        }
    }

    // 2. Steam userdata/<uid>/<appid> fast discovery (catches Steam games even if uninstalled!)
    if let Some(ref steam_root) = dirs.steam_root {
        let userdata = steam_root.join("userdata");
        for uid in &dirs.steam_user_ids {
            let user_dir = userdata.join(uid);
            let Ok(entries) = fs::read_dir(&user_dir) else {
                continue;
            };
            for entry in entries.flatten() {
                let p = entry.path();
                if !p.is_dir() {
                    continue;
                }
                let Some(folder) = p.file_name().and_then(|s| s.to_str()) else {
                    continue;
                };
                let Ok(appid) = folder.parse::<u32>() else {
                    continue;
                };
                if appid == 7 || appid == 760 || appid == 241100 {
                    // Skip Steam client config / screenshots / controller configs
                    continue;
                }
                let Some(title) = manifest.by_steam_id.get(&appid) else {
                    continue;
                };
                if let Some(mgame) = manifest.games.get(title) {
                    if let Some(mut game) = build_game_from_manifest(
                        title,
                        mgame,
                        GameSource::Steam,
                        Some(appid),
                        mgame.gog.as_ref().and_then(|g| g.id.map(|i| i.to_string())),
                        None,
                        &[],
                        &dirs,
                    ) {
                        game.steam_account_id = Some(uid.clone());
                        matched_manifest_titles.insert(title.clone());
                        merge_game(&mut games_map, game);
                    }
                }
            }
        }
    }

    // 3. Fast first-segment full-disk discovery across 15,000+ Ludusavi titles
    //    Catches portable, standalone, uninstalled, and non-Steam AAA saves in <500ms!
    let candidate_titles = discover_disk_candidate_titles(&dirs, manifest);
    for title in candidate_titles {
        if matched_manifest_titles.contains(&title) {
            continue;
        }
        if let Some(mgame) = manifest.games.get(&title) {
            let steam_id = mgame.steam.as_ref().and_then(|s| s.id);
            let gog_id = mgame.gog.as_ref().and_then(|g| g.id.map(|i| i.to_string()));
            if let Some(game) = build_game_from_manifest(
                &title,
                mgame,
                GameSource::Standalone,
                steam_id,
                gog_id,
                None,
                &[],
                &dirs,
            ) {
                merge_game(&mut games_map, game);
            }
        }
    }

    // 4. Standalone / Steam-emulator save roots (Goldberg/CODEX/RUNE/EMPRESS/OnlineFix)
    let emu_hits = standalone::scan_standalone_emulators(&dirs, manifest);
    for hit in emu_hits {
        let entry = inspect_save_path(
            abstract_local_path(&hit.save_dir, &dirs, None, None),
            &hit.save_dir,
        );
        if entry.file_count == 0 {
            continue;
        }
        let slug = slugify(&hit.game_name);
        let id = format!("steam:{}", hit.steam_app_id);
        let exes = manifest
            .by_steam_id
            .get(&hit.steam_app_id)
            .and_then(|t| manifest.games.get(t))
            .map(|m| m.windows_executables())
            .unwrap_or_default();
        let mut g = make_base_game(
            id,
            hit.game_name,
            slug,
            GameSource::Standalone,
            Some(hit.steam_app_id),
            None,
            None,
            exes,
            false,
        );
        g.save_paths.push(entry);
        finalize_stats(&mut g);
        merge_game(&mut games_map, g);
    }

    // 5. User custom games (always shown even if directory is currently empty)
    for custom in &cfg.custom_games {
        let slug = slugify(&custom.name);
        let exes = custom
            .executable_name
            .clone()
            .map(|e| vec![e])
            .unwrap_or_default();
        let mut g = make_base_game(
            custom.id.clone(),
            custom.name.clone(),
            slug,
            GameSource::Custom,
            custom.steam_app_id,
            None,
            None,
            exes,
            true,
        );
        for raw in &custom.save_paths {
            let pb = PathBuf::from(raw);
            let abs = abstract_local_path(&pb, &dirs, None, None);
            g.save_paths.push(inspect_save_path(abs, &pb));
        }
        for reg in &custom.registry_keys {
            let (exists, count) = registry::inspect_registry_key(reg);
            g.registry_keys.push(RegistryKeyEntry {
                key_path: reg.clone(),
                exists,
                value_count: count,
            });
        }
        finalize_stats(&mut g);
        games_map.insert(custom.id.clone(), g);
    }

    let mut games: Vec<DetectedGame> = games_map.into_values().collect();
    // Sort: recently modified saves first, then alphabetically
    games.sort_by(|a, b| {
        b.last_modified
            .cmp(&a.last_modified)
            .then_with(|| a.name.to_lowercase().cmp(&b.name.to_lowercase()))
    });

    ScanResult {
        games,
        manifest_game_count: manifest.games.len(),
        elapsed_ms: started.elapsed().as_millis() as u64,
        steam_accounts: discovery.steam_user_ids,
    }
}

fn match_installed_to_manifest<'a>(
    inst: &InstalledGame,
    manifest: &'a ManifestIndex,
) -> Option<(String, &'a ManifestGame)> {
    if let Some(appid) = inst.steam_app_id {
        if let Some(title) = manifest.by_steam_id.get(&appid) {
            if let Some(g) = manifest.games.get(title) {
                return Some((title.clone(), g));
            }
        }
    }
    if let Some(ref gog_id) = inst.gog_id {
        if let Some(title) = manifest.by_gog_id.get(gog_id) {
            if let Some(g) = manifest.games.get(title) {
                return Some((title.clone(), g));
            }
        }
    }
    let norm = normalize_title(&inst.name);
    if let Some(title) = manifest.by_norm_name.get(&norm) {
        if let Some(g) = manifest.games.get(title) {
            return Some((title.clone(), g));
        }
    }
    if let Some(ref dir) = inst.install_dir {
        if let Some(folder) = dir.file_name().and_then(|s| s.to_str()) {
            if let Some(titles) = manifest.by_install_dir.get(&folder.to_ascii_lowercase()) {
                if let Some(first) = titles.first() {
                    if let Some(g) = manifest.games.get(first) {
                        return Some((first.clone(), g));
                    }
                }
            }
        }
    }
    None
}

fn discover_disk_candidate_titles(dirs: &KnownDirs, manifest: &ManifestIndex) -> HashSet<String> {
    let mut candidates = HashSet::new();
    let probe_roots = [
        "<winappdata>",
        "<winlocalappdata>",
        "<winlocalappdatalow>",
        "<windocuments>",
        "<windocuments>/my games",
        "<winsavedgames>",
        "<winpublic>",
        "<winprogramdata>",
    ];

    for ph in probe_roots {
        let Some(root_dir) = dirs.dir_for_placeholder(ph) else {
            continue;
        };
        let Ok(entries) = fs::read_dir(&root_dir) else {
            continue;
        };
        for entry in entries.flatten() {
            if let Some(name) = entry.file_name().to_str() {
                let key = (ph.to_string(), name.to_ascii_lowercase());
                if let Some(titles) = manifest.by_root_segment.get(&key) {
                    for t in titles {
                        candidates.insert(t.clone());
                    }
                }
            }
        }
    }
    candidates
}

#[allow(clippy::too_many_arguments)]
fn build_game_from_manifest(
    title: &str,
    mgame: &ManifestGame,
    source: GameSource,
    steam_app_id: Option<u32>,
    gog_id: Option<String>,
    install_dir: Option<&Path>,
    extra_exes: &[String],
    dirs: &KnownDirs,
) -> Option<DetectedGame> {
    let mut raw_paths: Vec<(String, PathBuf)> = Vec::new();
    for (template, rule) in &mgame.files {
        if !ManifestGame::applies_to_windows(&rule.when) || !ManifestGame::is_save_tag(&rule.tags) {
            continue;
        }
        raw_paths.extend(expand_template_paths(template, dirs, install_dir, None));
    }

    // Deduplicate and prune child paths already covered by a parent directory entry
    let pruned = prune_nested_paths(raw_paths);
    let mut save_entries: Vec<SavePathEntry> = Vec::new();
    for (abs, pb) in pruned {
        let entry = inspect_save_path(abs, &pb);
        if entry.exists && entry.file_count > 0 {
            save_entries.push(entry);
        }
    }

    let mut reg_entries: Vec<RegistryKeyEntry> = Vec::new();
    for (key_path, rule) in &mgame.registry {
        if !ManifestGame::applies_to_windows(&rule.when) || !ManifestGame::is_save_tag(&rule.tags) {
            continue;
        }
        let (exists, count) = registry::inspect_registry_key(key_path);
        if exists && count > 0 {
            reg_entries.push(RegistryKeyEntry {
                key_path: key_path.replace('/', "\\"),
                exists,
                value_count: count,
            });
        }
    }

    if save_entries.is_empty() && reg_entries.is_empty() {
        return None;
    }

    let slug = slugify(title);
    let id = match steam_app_id {
        Some(appid) => format!("steam:{appid}"),
        None => format!("game:{slug}"),
    };

    let mut exes = mgame.windows_executables();
    for e in extra_exes {
        if !exes.iter().any(|x| x.eq_ignore_ascii_case(e)) {
            exes.push(e.clone());
        }
    }

    let mut game = make_base_game(
        id,
        title.to_string(),
        slug,
        source,
        steam_app_id,
        gog_id,
        install_dir.map(|p| p.to_string_lossy().to_string()),
        exes,
        false,
    );
    game.save_paths = save_entries;
    game.registry_keys = reg_entries;
    finalize_stats(&mut game);
    Some(game)
}

#[allow(clippy::too_many_arguments)]
fn make_base_game(
    id: String,
    name: String,
    slug: String,
    source: GameSource,
    steam_app_id: Option<u32>,
    gog_id: Option<String>,
    install_dir: Option<String>,
    executable_hints: Vec<String>,
    custom: bool,
) -> DetectedGame {
    DetectedGame {
        id,
        name,
        slug,
        source,
        steam_app_id,
        gog_id,
        steam_account_id: None,
        install_dir,
        executable_hints,
        save_paths: Vec::new(),
        registry_keys: Vec::new(),
        file_count: 0,
        total_bytes: 0,
        last_modified: None,
        custom,
    }
}

fn merge_game(map: &mut HashMap<String, DetectedGame>, incoming: DetectedGame) {
    if let Some(existing) = map.get_mut(&incoming.id) {
        for sp in incoming.save_paths {
            let already = existing.save_paths.iter().any(|e| {
                e.resolved_path.eq_ignore_ascii_case(&sp.resolved_path)
            });
            if !already {
                existing.save_paths.push(sp);
            }
        }
        for rk in incoming.registry_keys {
            let already = existing.registry_keys.iter().any(|e| {
                e.key_path.eq_ignore_ascii_case(&rk.key_path)
            });
            if !already {
                existing.registry_keys.push(rk);
            }
        }
        if existing.install_dir.is_none() {
            existing.install_dir = incoming.install_dir;
        }
        if existing.steam_account_id.is_none() {
            existing.steam_account_id = incoming.steam_account_id;
        }
        for exe in incoming.executable_hints {
            if !existing.executable_hints.iter().any(|x| x.eq_ignore_ascii_case(&exe)) {
                existing.executable_hints.push(exe);
            }
        }
        finalize_stats(existing);
    } else {
        map.insert(incoming.id.clone(), incoming);
    }
}

fn prune_nested_paths(mut items: Vec<(String, PathBuf)>) -> Vec<(String, PathBuf)> {
    // Shorter paths first so parent directories come before child files/folders
    items.sort_by_key(|(_, p)| p.to_string_lossy().len());
    let mut kept: Vec<(String, PathBuf)> = Vec::new();
    for (abs, pb) in items {
        let lower = pb.to_string_lossy().to_ascii_lowercase();
        let covered = kept.iter().any(|(_, parent)| {
            if !parent.is_dir() {
                return parent.to_string_lossy().to_ascii_lowercase() == lower;
            }
            let p_low = parent.to_string_lossy().to_ascii_lowercase();
            lower == p_low
                || lower.starts_with(&format!("{p_low}\\"))
                || lower.starts_with(&format!("{p_low}/"))
        });
        if !covered {
            kept.push((abs, pb));
        }
    }
    kept
}

pub fn inspect_save_path(abstract_path: String, path: &Path) -> SavePathEntry {
    if !path.exists() {
        return SavePathEntry {
            abstract_path,
            resolved_path: path.to_string_lossy().to_string(),
            exists: false,
            is_dir: false,
            file_count: 0,
            total_bytes: 0,
        };
    }
    if path.is_file() {
        let bytes = fs::metadata(path).map(|m| m.len()).unwrap_or(0);
        return SavePathEntry {
            abstract_path,
            resolved_path: path.to_string_lossy().to_string(),
            exists: true,
            is_dir: false,
            file_count: 1,
            total_bytes: bytes,
        };
    }

    let mut file_count = 0u64;
    let mut total_bytes = 0u64;
    for entry in WalkDir::new(path).max_depth(8).into_iter().flatten() {
        if entry.file_type().is_file() {
            file_count += 1;
            total_bytes += entry.metadata().map(|m| m.len()).unwrap_or(0);
        }
    }
    SavePathEntry {
        abstract_path,
        resolved_path: path.to_string_lossy().to_string(),
        exists: true,
        is_dir: true,
        file_count,
        total_bytes,
    }
}

fn finalize_stats(game: &mut DetectedGame) {
    game.file_count = game.save_paths.iter().map(|s| s.file_count).sum();
    game.total_bytes = game.save_paths.iter().map(|s| s.total_bytes).sum();

    let mut newest: Option<SystemTime> = None;
    for sp in &game.save_paths {
        let p = Path::new(&sp.resolved_path);
        if !p.exists() {
            continue;
        }
        if p.is_file() {
            if let Ok(m) = fs::metadata(p).and_then(|m| m.modified()) {
                if newest.map(|n| m > n).unwrap_or(true) {
                    newest = Some(m);
                }
            }
        } else {
            for entry in WalkDir::new(p).max_depth(8).into_iter().flatten() {
                if entry.file_type().is_file() {
                    if let Some(m) = entry.metadata().ok().and_then(|m| m.modified().ok()) {
                        if newest.map(|n| m > n).unwrap_or(true) {
                            newest = Some(m);
                        }
                    }
                }
            }
        }
    }
    game.last_modified = newest.map(|t| chrono::DateTime::<chrono::Utc>::from(t).to_rfc3339());
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::manifest::load_manifest;

    #[test]
    fn test_bundled_manifest_and_local_scan() {
        let dummy_vault = std::env::temp_dir().join("gsm_test_nonexistent_vault");
        let idx = load_manifest(&dummy_vault).expect("bundled Ludusavi manifest must parse");
        assert!(idx.games.len() > 10_000, "expected >10,000 games, got {}", idx.games.len());
        let cfg = AppConfig::default();
        let res = scan_all_games(&idx, &cfg);
        println!(
            "Manifest games: {}, detected local games: {}, elapsed: {}ms",
            res.manifest_game_count,
            res.games.len(),
            res.elapsed_ms
        );
        for g in res.games.iter().take(10) {
            println!("  - {} [{:?}] ({} files, {} bytes)", g.name, g.source, g.file_count, g.total_bytes);
        }
    }
}
