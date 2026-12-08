use crate::manifest::ManifestIndex;
use crate::scanner::paths::KnownDirs;
use std::fs;
use std::path::PathBuf;

#[derive(Debug, Clone)]
pub struct StandaloneSaveHit {
    pub steam_app_id: u32,
    pub game_name: String,
    pub save_dir: PathBuf,
    pub emulator_tag: &'static str,
}

/// Scan common standalone / Steam-emulator save directories (Goldberg, GSE, CODEX, RUNE, EMPRESS, OnlineFix)
/// and match numeric AppID folders directly against the 15,000+ Ludusavi Steam AppID index.
pub fn scan_standalone_emulators(dirs: &KnownDirs, manifest: &ManifestIndex) -> Vec<StandaloneSaveHit> {
    let roots: [(&'static str, PathBuf); 9] = [
        ("Goldberg", dirs.win_app_data.join("Goldberg SteamEmu Saves")),
        ("GSE", dirs.win_app_data.join("GSE Saves")),
        ("EMPRESS", dirs.win_app_data.join("EMPRESS")),
        ("EMPRESS", dirs.win_public.join("Documents\\EMPRESS")),
        ("CODEX", dirs.win_public.join("Documents\\Steam\\CODEX")),
        ("RUNE", dirs.win_public.join("Documents\\Steam\\RUNE")),
        ("CODEX", dirs.win_app_data.join("Steam\\CODEX")),
        ("OnlineFix", dirs.win_public.join("Documents\\OnlineFix")),
        ("FLT", dirs.win_app_data.join("FLT")),
    ];

    let mut hits = Vec::new();
    for (tag, root) in roots {
        if !root.exists() {
            continue;
        }
        let Ok(entries) = fs::read_dir(&root) else {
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
            if appid == 0 {
                continue;
            }
            let name = manifest
                .by_steam_id
                .get(&appid)
                .cloned()
                .unwrap_or_else(|| format!("Steam Game #{appid}"));
            hits.push(StandaloneSaveHit {
                steam_app_id: appid,
                game_name: name,
                save_dir: p,
                emulator_tag: tag,
            });
        }
    }
    hits
}
