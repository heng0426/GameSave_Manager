use std::collections::HashSet;
use std::path::{Path, PathBuf};

#[derive(Debug, Clone)]
pub struct KnownDirs {
    pub home: PathBuf,
    pub win_app_data: PathBuf,
    pub win_local_app_data: PathBuf,
    pub win_local_app_data_low: PathBuf,
    pub win_documents: PathBuf,
    pub win_public: PathBuf,
    pub win_saved_games: PathBuf,
    pub win_program_data: PathBuf,
    pub os_user_name: String,
    pub steam_root: Option<PathBuf>,
    pub steam_user_ids: Vec<String>,
}

impl KnownDirs {
    pub fn detect(steam_root: Option<PathBuf>, steam_user_ids: Vec<String>) -> Self {
        let home = dirs::home_dir().unwrap_or_else(|| PathBuf::from("C:\\Users\\Public"));
        let win_app_data = std::env::var_os("APPDATA")
            .map(PathBuf::from)
            .or_else(dirs::config_dir)
            .unwrap_or_else(|| home.join("AppData\\Roaming"));
        let win_local_app_data = std::env::var_os("LOCALAPPDATA")
            .map(PathBuf::from)
            .or_else(dirs::data_local_dir)
            .unwrap_or_else(|| home.join("AppData\\Local"));
        let win_local_app_data_low = home.join("AppData\\LocalLow");
        let win_documents = dirs::document_dir().unwrap_or_else(|| home.join("Documents"));
        let win_public = std::env::var_os("PUBLIC")
            .map(PathBuf::from)
            .unwrap_or_else(|| PathBuf::from("C:\\Users\\Public"));
        let win_saved_games = home.join("Saved Games");
        let win_program_data = std::env::var_os("PROGRAMDATA")
            .map(PathBuf::from)
            .unwrap_or_else(|| PathBuf::from("C:\\ProgramData"));
        let os_user_name = std::env::var("USERNAME")
            .or_else(|_| std::env::var("USER"))
            .unwrap_or_else(|_| "User".to_string());

        Self {
            home,
            win_app_data,
            win_local_app_data,
            win_local_app_data_low,
            win_documents,
            win_public,
            win_saved_games,
            win_program_data,
            os_user_name,
            steam_root,
            steam_user_ids,
        }
    }

    pub fn dir_for_placeholder(&self, placeholder_lower: &str) -> Option<PathBuf> {
        match placeholder_lower {
            "<winappdata>" | "<xdgconfig>" | "<xdgdata>" => Some(self.win_app_data.clone()),
            "<winlocalappdata>" => Some(self.win_local_app_data.clone()),
            "<winlocalappdatalow>" => Some(self.win_local_app_data_low.clone()),
            "<windocuments>" => Some(self.win_documents.clone()),
            "<windocuments>/my games" => Some(self.win_documents.join("My Games")),
            "<winpublic>" => Some(self.win_public.clone()),
            "<winsavedgames>" => Some(self.win_saved_games.clone()),
            "<winprogramdata>" => Some(self.win_program_data.clone()),
            "<home>" => Some(self.home.clone()),
            _ => None,
        }
    }
}

/// Normalize path separators to '/' for abstract storage and strip trailing slashes.
pub fn normalize_slashes(p: &str) -> String {
    let s = p.replace('\\', "/");
    s.trim_end_matches('/').to_string()
}

/// Convert a path to native Windows backslashes so display & `explorer.exe` always work cleanly.
pub fn to_native_path(p: &Path) -> PathBuf {
    #[cfg(windows)]
    {
        let s = p.to_string_lossy().replace('/', "\\");
        let trimmed = s.trim_end_matches('\\');
        if trimmed.ends_with(':') {
            PathBuf::from(format!("{trimmed}\\"))
        } else {
            PathBuf::from(trimmed)
        }
    }
    #[cfg(not(windows))]
    {
        p.to_path_buf()
    }
}

/// Expand a Ludusavi placeholder template into 0..N concrete candidate filesystem paths.
/// Supports `<storeUserId>` expanding across all discovered Steam accounts and glob wildcards.
pub fn expand_template_paths(
    template: &str,
    dirs: &KnownDirs,
    install_dir: Option<&Path>,
    preferred_steam_user: Option<&str>,
) -> Vec<(String, PathBuf)> {
    let norm = normalize_slashes(template);

    // Handle <root> (launcher root, e.g. Steam root) and <base>/<game> (game install dir)
    let mut seeds: Vec<String> = vec![norm];

    // Replace <root> with steam_root if present
    if seeds[0].contains("<root>") {
        let Some(ref sr) = dirs.steam_root else {
            return Vec::new();
        };
        let sr_s = normalize_slashes(&sr.to_string_lossy());
        seeds = seeds.into_iter().map(|s| s.replace("<root>", &sr_s)).collect();
    }

    // Replace <base> / <game> / <gameDir> with install_dir
    if seeds[0].contains("<base>") || seeds[0].contains("<game>") || seeds[0].contains("<gameDir>") {
        let Some(inst) = install_dir else {
            return Vec::new();
        };
        let inst_s = normalize_slashes(&inst.to_string_lossy());
        seeds = seeds
            .into_iter()
            .map(|s| {
                s.replace("<base>", &inst_s)
                    .replace("<game>", &inst_s)
                    .replace("<gameDir>", &inst_s)
            })
            .collect();
    }

    // Replace <storeUserId> with discovered Steam user IDs (or wildcard)
    if seeds.iter().any(|s| s.contains("<storeUserId>")) {
        let users: Vec<String> = if let Some(u) = preferred_steam_user {
            vec![u.to_string()]
        } else if !dirs.steam_user_ids.is_empty() {
            dirs.steam_user_ids.clone()
        } else {
            vec!["*".to_string()]
        };
        let mut next = Vec::new();
        for s in seeds {
            if s.contains("<storeUserId>") {
                for u in &users {
                    next.push(s.replace("<storeUserId>", u));
                }
            } else {
                next.push(s);
            }
        }
        seeds = next;
    }

    // Replace standard Windows placeholders
    let replacements: [(&str, String); 11] = [
        ("<winAppData>", normalize_slashes(&dirs.win_app_data.to_string_lossy())),
        ("<winLocalAppData>", normalize_slashes(&dirs.win_local_app_data.to_string_lossy())),
        ("<winLocalAppDataLow>", normalize_slashes(&dirs.win_local_app_data_low.to_string_lossy())),
        ("<winDocuments>", normalize_slashes(&dirs.win_documents.to_string_lossy())),
        ("<winPublic>", normalize_slashes(&dirs.win_public.to_string_lossy())),
        ("<winSavedGames>", normalize_slashes(&dirs.win_saved_games.to_string_lossy())),
        ("<winProgramData>", normalize_slashes(&dirs.win_program_data.to_string_lossy())),
        ("<home>", normalize_slashes(&dirs.home.to_string_lossy())),
        ("<osUserName>", dirs.os_user_name.clone()),
        ("<xdgConfig>", normalize_slashes(&dirs.win_app_data.to_string_lossy())),
        ("<xdgData>", normalize_slashes(&dirs.win_app_data.to_string_lossy())),
    ];

    let mut out = Vec::new();
    let mut seen = HashSet::new();

    for mut candidate in seeds {
        for (ph, val) in &replacements {
            if candidate.contains(ph) {
                candidate = candidate.replace(ph, val);
            }
        }
        // Skip unresolved unknown placeholders
        if candidate.contains('<') && candidate.contains('>') {
            continue;
        }

        if candidate.contains('*') || candidate.contains('?') {
            if let Ok(paths) = glob::glob(&candidate) {
                for entry in paths.flatten() {
                    let native = to_native_path(&entry);
                    let key = native.to_string_lossy().to_ascii_lowercase();
                    if seen.insert(key) {
                        let abs = abstract_local_path(&native, dirs, install_dir, preferred_steam_user);
                        out.push((abs, native));
                    }
                }
            }
        } else {
            let pb = to_native_path(&PathBuf::from(&candidate));
            if pb.exists() {
                let key = pb.to_string_lossy().to_ascii_lowercase();
                if seen.insert(key) {
                    let abs = abstract_local_path(&pb, dirs, install_dir, preferred_steam_user);
                    out.push((abs, pb));
                }
            }
        }
    }

    out
}

/// Convert a concrete Windows path into a portable abstract placeholder path
/// so snapshots pulled from GitHub on another PC map seamlessly to the new PC's real path.
pub fn abstract_local_path(
    local_path: &Path,
    dirs: &KnownDirs,
    install_dir: Option<&Path>,
    steam_user_id: Option<&str>,
) -> String {
    let norm = normalize_slashes(&local_path.to_string_lossy());
    let norm_lower = norm.to_ascii_lowercase();

    // 1. Check Steam userdata/<userId>/... first (highest portability value for Steam games)
    if let Some(ref sr) = dirs.steam_root {
        let ud_prefix = format!("{}/userdata/", normalize_slashes(&sr.to_string_lossy()));
        let ud_lower = ud_prefix.to_ascii_lowercase();
        if norm_lower.starts_with(&ud_lower) {
            let rest = &norm[ud_prefix.len()..];
            if let Some((uid, tail)) = rest.split_once('/') {
                let matched_uid = steam_user_id.unwrap_or(uid);
                if uid.eq_ignore_ascii_case(matched_uid) && uid.chars().all(|c| c.is_ascii_digit()) {
                    return format!("<steamUserData>/{tail}");
                }
            }
        }
    }

    // 2. Check install_dir (<gameDir>)
    if let Some(inst) = install_dir {
        let inst_norm = normalize_slashes(&inst.to_string_lossy());
        if let Some(rel) = strip_prefix_ci(&norm, &inst_norm) {
            return if rel.is_empty() {
                "<gameDir>".to_string()
            } else {
                format!("<gameDir>/{rel}")
            };
        }
    }

    // 3. Check standard Windows user folders (longest/most-specific prefixes first!)
    let roots: [(&str, &Path); 8] = [
        ("<winLocalAppDataLow>", &dirs.win_local_app_data_low),
        ("<winLocalAppData>", &dirs.win_local_app_data),
        ("<winAppData>", &dirs.win_app_data),
        ("<winDocuments>", &dirs.win_documents),
        ("<winSavedGames>", &dirs.win_saved_games),
        ("<winPublic>", &dirs.win_public),
        ("<winProgramData>", &dirs.win_program_data),
        ("<home>", &dirs.home),
    ];

    for (token, root_path) in roots {
        let root_norm = normalize_slashes(&root_path.to_string_lossy());
        if let Some(rel) = strip_prefix_ci(&norm, &root_norm) {
            return if rel.is_empty() {
                token.to_string()
            } else {
                format!("{token}/{rel}")
            };
        }
    }

    norm
}

/// Resolve a portable abstract path back to a concrete local PathBuf on the current PC
/// (used when restoring a snapshot from local vault or pulled from GitHub on a new PC).
pub fn resolve_abstract_path(
    abstract_path: &str,
    dirs: &KnownDirs,
    install_dir: Option<&Path>,
    target_steam_user: Option<&str>,
) -> Result<PathBuf, String> {
    let norm = normalize_slashes(abstract_path);

    if let Some(rest) = norm.strip_prefix("<steamUserData>/") {
        let sr = dirs
            .steam_root
            .as_ref()
            .ok_or_else(|| "当前电脑未检测到 Steam 安装目录，无法自动映射 <steamUserData>".to_string())?;
        let uid = target_steam_user
            .map(String::from)
            .or_else(|| dirs.steam_user_ids.first().cloned())
            .ok_or_else(|| "当前电脑未检测到 Steam 账号目录，请先登录一次 Steam".to_string())?;
        return Ok(sr.join("userdata").join(uid).join(rest));
    }

    if norm == "<gameDir>" || norm.starts_with("<gameDir>/") {
        let inst = install_dir
            .ok_or_else(|| "未找到该游戏的本机安装目录，无法映射 <gameDir>".to_string())?;
        let rest = norm.strip_prefix("<gameDir>").unwrap_or("").trim_start_matches('/');
        return Ok(if rest.is_empty() {
            inst.to_path_buf()
        } else {
            inst.join(rest)
        });
    }

    let roots: [(&str, &Path); 8] = [
        ("<winLocalAppDataLow>", &dirs.win_local_app_data_low),
        ("<winLocalAppData>", &dirs.win_local_app_data),
        ("<winAppData>", &dirs.win_app_data),
        ("<winDocuments>", &dirs.win_documents),
        ("<winSavedGames>", &dirs.win_saved_games),
        ("<winPublic>", &dirs.win_public),
        ("<winProgramData>", &dirs.win_program_data),
        ("<home>", &dirs.home),
    ];

    for (token, root_path) in roots {
        if norm == token {
            return Ok(root_path.to_path_buf());
        }
        if let Some(rest) = norm.strip_prefix(&format!("{token}/")) {
            return Ok(root_path.join(rest));
        }
    }

    Ok(PathBuf::from(norm))
}

fn strip_prefix_ci<'a>(path: &'a str, prefix: &str) -> Option<&'a str> {
    if prefix.is_empty() {
        return None;
    }
    let p_lower = path.to_ascii_lowercase();
    let pre_lower = prefix.to_ascii_lowercase();
    if p_lower == pre_lower {
        return Some("");
    }
    if p_lower.starts_with(&pre_lower) {
        let rest = &path[prefix.len()..];
        if let Some(trimmed) = rest.strip_prefix('/') {
            return Some(trimmed);
        }
    }
    None
}

#[cfg(test)]
mod tests {
    use super::*;

    fn mock_dirs(user: &str, steam_uid: &str) -> KnownDirs {
        KnownDirs {
            home: PathBuf::from(format!("C:\\Users\\{user}")),
            win_app_data: PathBuf::from(format!("C:\\Users\\{user}\\AppData\\Roaming")),
            win_local_app_data: PathBuf::from(format!("C:\\Users\\{user}\\AppData\\Local")),
            win_local_app_data_low: PathBuf::from(format!("C:\\Users\\{user}\\AppData\\LocalLow")),
            win_documents: PathBuf::from(format!("C:\\Users\\{user}\\Documents")),
            win_public: PathBuf::from("C:\\Users\\Public"),
            win_saved_games: PathBuf::from(format!("C:\\Users\\{user}\\Saved Games")),
            win_program_data: PathBuf::from("C:\\ProgramData"),
            os_user_name: user.to_string(),
            steam_root: Some(PathBuf::from("D:\\Steam")),
            steam_user_ids: vec![steam_uid.to_string()],
        }
    }

    #[test]
    fn test_cross_pc_abstract_and_resolve_roundtrip() {
        let pc_a = mock_dirs("Alice", "111111");
        let pc_b = mock_dirs("Bob", "222222");

        let save_a = PathBuf::from("C:\\Users\\Alice\\Documents\\My Games\\Skyrim\\Saves");
        let abstract_p = abstract_local_path(&save_a, &pc_a, None, None);
        assert_eq!(abstract_p, "<winDocuments>/My Games/Skyrim/Saves");

        let resolved_b = resolve_abstract_path(&abstract_p, &pc_b, None, None).unwrap();
        assert_eq!(
            normalize_slashes(&resolved_b.to_string_lossy()),
            "C:/Users/Bob/Documents/My Games/Skyrim/Saves"
        );

        let steam_save_a = PathBuf::from("D:\\Steam\\userdata\\111111\\1245620\\remote");
        let abs_steam = abstract_local_path(&steam_save_a, &pc_a, None, Some("111111"));
        assert_eq!(abs_steam, "<steamUserData>/1245620/remote");

        let resolved_steam_b = resolve_abstract_path(&abs_steam, &pc_b, None, None).unwrap();
        assert_eq!(
            normalize_slashes(&resolved_steam_b.to_string_lossy()),
            "D:/Steam/userdata/222222/1245620/remote"
        );
    }
}
