use crate::models::GameSource;
use regex::Regex;
use std::fs;
use std::path::{Path, PathBuf};

#[derive(Debug, Clone)]
pub struct InstalledGame {
    pub name: String,
    pub source: GameSource,
    pub steam_app_id: Option<u32>,
    pub gog_id: Option<String>,
    pub install_dir: Option<PathBuf>,
    pub executable_hints: Vec<String>,
}

#[derive(Debug, Clone, Default)]
pub struct LauncherDiscovery {
    pub steam_root: Option<PathBuf>,
    pub steam_user_ids: Vec<String>,
    pub installed_games: Vec<InstalledGame>,
}

pub fn discover_launchers() -> LauncherDiscovery {
    let mut discovery = LauncherDiscovery::default();

    // 1. Steam
    if let Some(steam_root) = detect_steam_root() {
        discovery.steam_user_ids = detect_steam_users(&steam_root);
        let libs = parse_steam_libraries(&steam_root);
        for lib in libs {
            discovery.installed_games.extend(scan_steam_library(&lib));
        }
        discovery.steam_root = Some(steam_root);
    }

    // 2. Epic Games
    discovery.installed_games.extend(scan_epic_games());

    // 3. GOG
    discovery.installed_games.extend(scan_gog_games());

    // 4. Ubisoft Connect
    discovery.installed_games.extend(scan_ubisoft_games());

    // 5. EA App
    discovery.installed_games.extend(scan_ea_games());

    // 6. Xbox / Microsoft Store (UWP packages with wgs save folders)
    discovery.installed_games.extend(scan_xbox_games());

    discovery
}

fn detect_steam_root() -> Option<PathBuf> {
    #[cfg(windows)]
    {
        use winreg::enums::{HKEY_CURRENT_USER, HKEY_LOCAL_MACHINE};
        use winreg::RegKey;

        if let Ok(key) = RegKey::predef(HKEY_CURRENT_USER).open_subkey("Software\\Valve\\Steam") {
            if let Ok(p) = key.get_value::<String, _>("SteamPath") {
                let pb = PathBuf::from(p);
                if pb.exists() {
                    return Some(pb);
                }
            }
        }
        if let Ok(key) =
            RegKey::predef(HKEY_LOCAL_MACHINE).open_subkey("SOFTWARE\\WOW6432Node\\Valve\\Steam")
        {
            if let Ok(p) = key.get_value::<String, _>("InstallPath") {
                let pb = PathBuf::from(p);
                if pb.exists() {
                    return Some(pb);
                }
            }
        }
    }

    for candidate in [
        "C:\\Program Files (x86)\\Steam",
        "D:\\Steam",
        "E:\\Steam",
        "D:\\Program Files (x86)\\Steam",
    ] {
        let pb = PathBuf::from(candidate);
        if pb.exists() {
            return Some(pb);
        }
    }
    None
}

fn detect_steam_users(steam_root: &Path) -> Vec<String> {
    let ud = steam_root.join("userdata");
    let mut users = Vec::new();
    if let Ok(entries) = fs::read_dir(&ud) {
        for entry in entries.flatten() {
            if entry.path().is_dir() {
                if let Some(name) = entry.file_name().to_str() {
                    if name != "0" && name.chars().all(|c| c.is_ascii_digit()) {
                        users.push(name.to_string());
                    }
                }
            }
        }
    }
    users.sort();
    users
}

pub fn parse_steam_library_vdf(content: &str) -> Vec<PathBuf> {
    let re = Regex::new(r#""path"\s+"([^"]+)""#).unwrap();
    let mut libs = Vec::new();
    for cap in re.captures_iter(content) {
        let raw = cap[1].replace("\\\\", "\\");
        let pb = PathBuf::from(raw);
        if !libs.contains(&pb) {
            libs.push(pb);
        }
    }
    libs
}

fn parse_steam_libraries(steam_root: &Path) -> Vec<PathBuf> {
    let mut libs = vec![steam_root.to_path_buf()];
    let vdf_path = steam_root.join("steamapps").join("libraryfolders.vdf");
    if let Ok(content) = fs::read_to_string(&vdf_path) {
        for lib in parse_steam_library_vdf(&content) {
            if lib.exists() && !libs.contains(&lib) {
                libs.push(lib);
            }
        }
    }
    libs
}

pub fn parse_steam_acf(content: &str) -> Option<(u32, String, String)> {
    let re_id = Regex::new(r#""appid"\s+"(\d+)""#).ok()?;
    let re_name = Regex::new(r#""name"\s+"([^"]+)""#).ok()?;
    let re_dir = Regex::new(r#""installdir"\s+"([^"]+)""#).ok()?;

    let appid: u32 = re_id.captures(content)?.get(1)?.as_str().parse().ok()?;
    let name = re_name.captures(content)?.get(1)?.as_str().to_string();
    let installdir = re_dir.captures(content)?.get(1)?.as_str().to_string();
    Some((appid, name, installdir))
}

fn scan_steam_library(lib_root: &Path) -> Vec<InstalledGame> {
    let steamapps = lib_root.join("steamapps");
    let mut games = Vec::new();
    let Ok(entries) = fs::read_dir(&steamapps) else {
        return games;
    };
    for entry in entries.flatten() {
        let fname = entry.file_name();
        let Some(fname_str) = fname.to_str() else {
            continue;
        };
        if !fname_str.starts_with("appmanifest_") || !fname_str.ends_with(".acf") {
            continue;
        }
        if let Ok(content) = fs::read_to_string(entry.path()) {
            if let Some((appid, name, installdir)) = parse_steam_acf(&content) {
                // Skip Steamworks Common Redistributables (228980) & Proton/Runtime tools
                if appid == 228980 || name.contains("Steam Linux Runtime") || name.starts_with("Proton ") {
                    continue;
                }
                let full_dir = steamapps.join("common").join(&installdir);
                let exes = detect_root_executables(&full_dir);
                games.push(InstalledGame {
                    name,
                    source: GameSource::Steam,
                    steam_app_id: Some(appid),
                    gog_id: None,
                    install_dir: if full_dir.exists() { Some(full_dir) } else { None },
                    executable_hints: exes,
                });
            }
        }
    }
    games
}

fn scan_epic_games() -> Vec<InstalledGame> {
    let manifests_dir = std::env::var_os("PROGRAMDATA")
        .map(PathBuf::from)
        .unwrap_or_else(|| PathBuf::from("C:\\ProgramData"))
        .join("Epic\\EpicGamesLauncher\\Data\\Manifests");
    let mut games = Vec::new();
    let Ok(entries) = fs::read_dir(&manifests_dir) else {
        return games;
    };
    for entry in entries.flatten() {
        if entry.path().extension().and_then(|s| s.to_str()) != Some("item") {
            continue;
        }
        if let Ok(raw) = fs::read_to_string(entry.path()) {
            if let Ok(v) = serde_json::from_str::<serde_json::Value>(&raw) {
                let Some(name) = v.get("DisplayName").and_then(|s| s.as_str()) else {
                    continue;
                };
                let install_dir = v
                    .get("InstallLocation")
                    .and_then(|s| s.as_str())
                    .map(PathBuf::from)
                    .filter(|p| p.exists());
                let mut exes = Vec::new();
                if let Some(exe) = v.get("LaunchExecutable").and_then(|s| s.as_str()) {
                    if let Some(f) = Path::new(exe).file_name().and_then(|s| s.to_str()) {
                        exes.push(f.to_string());
                    }
                }
                games.push(InstalledGame {
                    name: name.to_string(),
                    source: GameSource::Epic,
                    steam_app_id: None,
                    gog_id: None,
                    install_dir,
                    executable_hints: exes,
                });
            }
        }
    }
    games
}

#[cfg(windows)]
fn scan_gog_games() -> Vec<InstalledGame> {
    use winreg::enums::HKEY_LOCAL_MACHINE;
    use winreg::RegKey;

    let mut games = Vec::new();
    let Ok(root) = RegKey::predef(HKEY_LOCAL_MACHINE)
        .open_subkey("SOFTWARE\\WOW6432Node\\GOG.com\\Games")
    else {
        return games;
    };
    for sub_name in root.enum_keys().flatten() {
        if let Ok(sub) = root.open_subkey(&sub_name) {
            let name: String = sub
                .get_value("gameName")
                .or_else(|_| sub.get_value("GAMENAME"))
                .unwrap_or_default();
            if name.is_empty() {
                continue;
            }
            let install_dir = sub
                .get_value::<String, _>("path")
                .or_else(|_| sub.get_value::<String, _>("PATH"))
                .ok()
                .map(PathBuf::from)
                .filter(|p| p.exists());
            let mut exes = Vec::new();
            if let Ok(exe) = sub.get_value::<String, _>("exe") {
                if let Some(f) = Path::new(&exe).file_name().and_then(|s| s.to_str()) {
                    exes.push(f.to_string());
                }
            }
            games.push(InstalledGame {
                name,
                source: GameSource::Gog,
                steam_app_id: None,
                gog_id: Some(sub_name),
                install_dir,
                executable_hints: exes,
            });
        }
    }
    games
}

#[cfg(not(windows))]
fn scan_gog_games() -> Vec<InstalledGame> {
    Vec::new()
}

#[cfg(windows)]
fn scan_ubisoft_games() -> Vec<InstalledGame> {
    use winreg::enums::HKEY_LOCAL_MACHINE;
    use winreg::RegKey;

    let mut games = Vec::new();
    let Ok(root) = RegKey::predef(HKEY_LOCAL_MACHINE)
        .open_subkey("SOFTWARE\\WOW6432Node\\Ubisoft\\Launcher\\Installs")
    else {
        return games;
    };
    for sub_name in root.enum_keys().flatten() {
        if let Ok(sub) = root.open_subkey(&sub_name) {
            if let Ok(dir) = sub.get_value::<String, _>("InstallDir") {
                let pb = PathBuf::from(&dir);
                if pb.exists() {
                    let name = pb
                        .file_name()
                        .and_then(|s| s.to_str())
                        .unwrap_or(&sub_name)
                        .to_string();
                    let exes = detect_root_executables(&pb);
                    games.push(InstalledGame {
                        name,
                        source: GameSource::Ubisoft,
                        steam_app_id: None,
                        gog_id: None,
                        install_dir: Some(pb),
                        executable_hints: exes,
                    });
                }
            }
        }
    }
    games
}

#[cfg(not(windows))]
fn scan_ubisoft_games() -> Vec<InstalledGame> {
    Vec::new()
}

#[cfg(windows)]
fn scan_ea_games() -> Vec<InstalledGame> {
    use winreg::enums::HKEY_LOCAL_MACHINE;
    use winreg::RegKey;

    let mut games = Vec::new();
    for path in [
        "SOFTWARE\\Electronic Arts",
        "SOFTWARE\\WOW6432Node\\Electronic Arts",
    ] {
        let Ok(root) = RegKey::predef(HKEY_LOCAL_MACHINE).open_subkey(path) else {
            continue;
        };
        for sub_name in root.enum_keys().flatten() {
            if sub_name.eq_ignore_ascii_case("EA Desktop")
                || sub_name.eq_ignore_ascii_case("Origin")
            {
                continue;
            }
            if let Ok(sub) = root.open_subkey(&sub_name) {
                if let Ok(dir) = sub.get_value::<String, _>("Install Dir") {
                    let pb = PathBuf::from(&dir);
                    if pb.exists() {
                        let exes = detect_root_executables(&pb);
                        games.push(InstalledGame {
                            name: sub_name,
                            source: GameSource::Ea,
                            steam_app_id: None,
                            gog_id: None,
                            install_dir: Some(pb),
                            executable_hints: exes,
                        });
                    }
                }
            }
        }
    }
    games
}

#[cfg(not(windows))]
fn scan_ea_games() -> Vec<InstalledGame> {
    Vec::new()
}

fn scan_xbox_games() -> Vec<InstalledGame> {
    // Xbox/Microsoft Store games store saves under %LOCALAPPDATA%\Packages\<PFN>\SystemAppData\wgs
    let local = std::env::var_os("LOCALAPPDATA")
        .map(PathBuf::from)
        .unwrap_or_default();
    let packages = local.join("Packages");
    let mut games = Vec::new();
    let Ok(entries) = fs::read_dir(&packages) else {
        return games;
    };
    for entry in entries.flatten() {
        let p = entry.path();
        let wgs = p.join("SystemAppData\\wgs");
        if !wgs.exists() {
            continue;
        }
        let Some(pfn) = p.file_name().and_then(|s| s.to_str()) else {
            continue;
        };
        // Skip core Windows system UWP packages
        if pfn.starts_with("Microsoft.Windows")
            || pfn.starts_with("Microsoft.Store")
            || pfn.starts_with("Microsoft.Xbox")
            || pfn.starts_with("Microsoft.Gaming")
            || pfn.starts_with("Microsoft.Desktop")
            || pfn.starts_with("Windows.")
        {
            continue;
        }
        // Only include if wgs actually has save container data (>0 files)
        let has_data = fs::read_dir(&wgs)
            .ok()
            .map(|it| it.flatten().any(|e| e.path().is_dir()))
            .unwrap_or(false);
        if has_data {
            let pretty = pfn
                .split('_')
                .next()
                .unwrap_or(pfn)
                .split('.')
                .last()
                .unwrap_or(pfn)
                .to_string();
            games.push(InstalledGame {
                name: pretty,
                source: GameSource::Xbox,
                steam_app_id: None,
                gog_id: None,
                install_dir: Some(wgs),
                executable_hints: Vec::new(),
            });
        }
    }
    games
}

fn detect_root_executables(dir: &Path) -> Vec<String> {
    let mut exes = Vec::new();
    let Ok(entries) = fs::read_dir(dir) else {
        return exes;
    };
    for entry in entries.flatten() {
        let p = entry.path();
        if p.is_file() {
            if let Some(name) = p.file_name().and_then(|s| s.to_str()) {
                let lower = name.to_ascii_lowercase();
                if lower.ends_with(".exe")
                    && !lower.contains("unins")
                    && !lower.contains("crash")
                    && !lower.contains("redist")
                    && !lower.contains("setup")
                {
                    exes.push(name.to_string());
                }
            }
        }
    }
    exes.truncate(4);
    exes
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_parse_steam_vdf_and_acf() {
        let vdf = r#"
"libraryfolders"
{
    "0"
    {
        "path"		"C:\\Program Files (x86)\\Steam"
    }
    "1"
    {
        "path"		"D:\\SteamLibrary"
    }
}
"#;
        let libs = parse_steam_library_vdf(vdf);
        assert_eq!(libs.len(), 2);
        assert_eq!(libs[1], PathBuf::from("D:\\SteamLibrary"));

        let acf = r#"
"AppState"
{
    "appid"		"1245620"
    "name"		"ELDEN RING"
    "installdir"		"ELDEN RING"
}
"#;
        let parsed = parse_steam_acf(acf).unwrap();
        assert_eq!(parsed.0, 1245620);
        assert_eq!(parsed.1, "ELDEN RING");
        assert_eq!(parsed.2, "ELDEN RING");
    }
}
