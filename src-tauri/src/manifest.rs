use crate::config::{build_http_client, ensure_vault_dirs, AppConfig};
use crate::models::ManifestStats;
use flate2::read::GzDecoder;
use flate2::write::GzEncoder;
use flate2::Compression;
use serde::Deserialize;
use std::collections::HashMap;
use std::fs;
use std::io::{Read, Write};
use std::path::{Path, PathBuf};

const BUNDLED_MANIFEST_GZ: &[u8] = include_bytes!("../resources/manifest.yaml.gz");

const MANIFEST_URLS: &[&str] = &[
    "https://raw.githubusercontent.com/mtkennerly/ludusavi-manifest/master/data/manifest.yaml",
    "https://gh-proxy.com/https://raw.githubusercontent.com/mtkennerly/ludusavi-manifest/master/data/manifest.yaml",
];

#[derive(Debug, Clone, Deserialize, Default)]
pub struct ManifestGame {
    #[serde(default)]
    pub files: HashMap<String, ManifestFileRule>,
    #[serde(default)]
    pub registry: HashMap<String, ManifestRegistryRule>,
    #[serde(default)]
    pub steam: Option<SteamMeta>,
    #[serde(default)]
    pub gog: Option<GogMeta>,
    #[serde(default, rename = "installDir")]
    pub install_dir: HashMap<String, serde_yaml::Value>,
    #[serde(default)]
    pub launch: HashMap<String, Vec<LaunchEntry>>,
}

#[derive(Debug, Clone, Deserialize, Default)]
pub struct ManifestFileRule {
    #[serde(default)]
    pub tags: Vec<String>,
    #[serde(default)]
    pub when: Vec<WhenConstraint>,
}

#[derive(Debug, Clone, Deserialize, Default)]
pub struct ManifestRegistryRule {
    #[serde(default)]
    pub tags: Vec<String>,
    #[serde(default)]
    pub when: Vec<WhenConstraint>,
}

#[derive(Debug, Clone, Deserialize, Default)]
pub struct WhenConstraint {
    #[serde(default)]
    pub os: Option<String>,
    #[serde(default)]
    pub store: Option<String>,
}

#[derive(Debug, Clone, Deserialize, Default)]
pub struct SteamMeta {
    pub id: Option<u32>,
}

#[derive(Debug, Clone, Deserialize, Default)]
pub struct GogMeta {
    pub id: Option<u64>,
}

#[derive(Debug, Clone, Deserialize, Default)]
pub struct LaunchEntry {
    #[serde(default)]
    pub when: Vec<WhenConstraint>,
}

pub struct ManifestIndex {
    pub games: HashMap<String, ManifestGame>,
    pub by_steam_id: HashMap<u32, String>,
    pub by_gog_id: HashMap<String, String>,
    pub by_install_dir: HashMap<String, Vec<String>>,
    pub by_norm_name: HashMap<String, String>,
    /// Fast first-segment index: (placeholder_lower, first_dir_lower) -> game names
    pub by_root_segment: HashMap<(String, String), Vec<String>>,
    pub source: String,
    pub updated_at: Option<String>,
}

impl ManifestGame {
    pub fn applies_to_windows(when: &[WhenConstraint]) -> bool {
        if when.is_empty() {
            return true;
        }
        when.iter()
            .any(|w| w.os.as_deref().map(|o| o.eq_ignore_ascii_case("windows")).unwrap_or(true))
    }

    pub fn is_save_tag(tags: &[String]) -> bool {
        if tags.is_empty() {
            return true;
        }
        tags.iter().any(|t| t == "save" || t == "config")
    }

    pub fn windows_executables(&self) -> Vec<String> {
        let mut exes = Vec::new();
        for (path, entries) in &self.launch {
            let ok = entries.is_empty()
                || entries.iter().any(|e| Self::applies_to_windows(&e.when));
            if ok {
                if let Some(fname) = Path::new(path).file_name().and_then(|s| s.to_str()) {
                    if fname.to_ascii_lowercase().ends_with(".exe") && !exes.contains(&fname.to_string()) {
                        exes.push(fname.to_string());
                    }
                }
            }
        }
        exes
    }
}

pub fn normalize_title(name: &str) -> String {
    name.chars()
        .filter(|c| c.is_alphanumeric())
        .flat_map(|c| c.to_lowercase())
        .collect()
}

pub fn vault_manifest_path(vault: &Path) -> PathBuf {
    vault.join("manifest").join("manifest.yaml.gz")
}

pub fn load_manifest(vault: &Path) -> Result<ManifestIndex, String> {
    let custom_path = vault_manifest_path(vault);
    let (gz_bytes, source, updated_at) = if custom_path.exists() {
        let bytes = fs::read(&custom_path).map_err(|e| format!("读取本地规则库失败: {e}"))?;
        let modified = fs::metadata(&custom_path)
            .ok()
            .and_then(|m| m.modified().ok())
            .map(|t| chrono::DateTime::<chrono::Utc>::from(t).to_rfc3339());
        (bytes, "vault".to_string(), modified)
    } else {
        (BUNDLED_MANIFEST_GZ.to_vec(), "bundled".to_string(), None)
    };

    let mut decoder = GzDecoder::new(&gz_bytes[..]);
    let mut yaml_str = String::new();
    decoder
        .read_to_string(&mut yaml_str)
        .map_err(|e| format!("解压 Ludusavi 规则库失败: {e}"))?;

    parse_manifest_yaml(&yaml_str, source, updated_at)
}

pub fn parse_manifest_yaml(
    yaml_str: &str,
    source: String,
    updated_at: Option<String>,
) -> Result<ManifestIndex, String> {
    let games: HashMap<String, ManifestGame> =
        serde_yaml::from_str(yaml_str).map_err(|e| format!("解析 Ludusavi YAML 失败: {e}"))?;

    let mut by_steam_id = HashMap::new();
    let mut by_gog_id = HashMap::new();
    let mut by_install_dir: HashMap<String, Vec<String>> = HashMap::new();
    let mut by_norm_name = HashMap::new();
    let mut by_root_segment: HashMap<(String, String), Vec<String>> = HashMap::new();

    for (title, game) in &games {
        if let Some(id) = game.steam.as_ref().and_then(|s| s.id) {
            by_steam_id.entry(id).or_insert_with(|| title.clone());
        }
        if let Some(id) = game.gog.as_ref().and_then(|g| g.id) {
            by_gog_id.entry(id.to_string()).or_insert_with(|| title.clone());
        }
        for dir_name in game.install_dir.keys() {
            by_install_dir
                .entry(dir_name.to_ascii_lowercase())
                .or_default()
                .push(title.clone());
        }
        by_norm_name
            .entry(normalize_title(title))
            .or_insert_with(|| title.clone());

        // Index first concrete directory segment after Windows placeholders for <500ms full-disk scan
        for (raw_path, rule) in &game.files {
            if !ManifestGame::applies_to_windows(&rule.when) || !ManifestGame::is_save_tag(&rule.tags) {
                continue;
            }
            if let Some((ph, seg)) = extract_placeholder_first_segment(raw_path) {
                let entry = by_root_segment.entry((ph, seg)).or_default();
                if entry.last().map(|s| s != title).unwrap_or(true) {
                    entry.push(title.clone());
                }
            }
        }
    }

    Ok(ManifestIndex {
        games,
        by_steam_id,
        by_gog_id,
        by_install_dir,
        by_norm_name,
        by_root_segment,
        source,
        updated_at,
    })
}

fn extract_placeholder_first_segment(raw: &str) -> Option<(String, String)> {
    let norm = raw.replace('\\', "/");
    if !norm.starts_with('<') {
        return None;
    }
    let close = norm.find('>')?;
    let placeholder = norm[..=close].to_ascii_lowercase();
    let rest = norm[close + 1..].trim_start_matches('/');
    let mut parts = rest.split('/').filter(|s| !s.is_empty());
    let first = parts.next()?;
    // For <winDocuments>/My Games/<Game>, index "my games/<game>" so we don't match every My Games title!
    if placeholder == "<windocuments>" && first.eq_ignore_ascii_case("my games") {
        if let Some(second) = parts.next() {
            if !second.contains('*') && !second.contains('<') {
                return Some((
                    "<windocuments>/my games".to_string(),
                    second.to_ascii_lowercase(),
                ));
            }
        }
        return None;
    }
    if first.contains('*') || first.contains('<') {
        return None;
    }
    Some((placeholder, first.to_ascii_lowercase()))
}

pub async fn update_manifest_online(cfg: &AppConfig) -> Result<ManifestStats, String> {
    let vault = PathBuf::from(&cfg.vault_path);
    ensure_vault_dirs(&vault)?;
    let client = build_http_client(cfg)?;

    let mut yaml_bytes: Option<Vec<u8>> = None;
    let mut last_err = String::new();

    for url in MANIFEST_URLS {
        match client.get(*url).send().await {
            Ok(resp) if resp.status().is_success() => match resp.bytes().await {
                Ok(b) if !b.is_empty() => {
                    yaml_bytes = Some(b.to_vec());
                    break;
                }
                Ok(_) => last_err = "响应内容为空".to_string(),
                Err(e) => last_err = e.to_string(),
            },
            Ok(resp) => last_err = format!("HTTP {}", resp.status()),
            Err(e) => last_err = e.to_string(),
        }
    }

    let raw = yaml_bytes.ok_or_else(|| format!("下载 Ludusavi 规则库失败: {last_err}"))?;
    let yaml_str = String::from_utf8(raw.clone()).map_err(|e| format!("规则库编码无效: {e}"))?;
    // Validate YAML before overwriting cache
    let idx = parse_manifest_yaml(&yaml_str, "vault".to_string(), None)?;

    let mut encoder = GzEncoder::new(Vec::new(), Compression::best());
    encoder
        .write_all(&raw)
        .map_err(|e| format!("压缩规则库失败: {e}"))?;
    let gz = encoder.finish().map_err(|e| format!("完成压缩失败: {e}"))?;

    let target = vault_manifest_path(&vault);
    fs::write(&target, gz).map_err(|e| format!("保存规则库失败: {e}"))?;

    Ok(ManifestStats {
        game_count: idx.games.len(),
        source: "vault".to_string(),
        updated_at: Some(chrono::Utc::now().to_rfc3339()),
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_extract_placeholder_segment() {
        assert_eq!(
            extract_placeholder_first_segment("<winAppData>/EldenRing/*"),
            Some(("<winappdata>".to_string(), "eldenring".to_string()))
        );
        assert_eq!(
            extract_placeholder_first_segment("<winDocuments>/My Games/Skyrim Special Edition/Saves"),
            Some((
                "<windocuments>/my games".to_string(),
                "skyrim special edition".to_string()
            ))
        );
        assert_eq!(
            extract_placeholder_first_segment("<winAppData>/*.sav"),
            None
        );
    }

    #[test]
    fn test_parse_sample_manifest() {
        let yaml = r#"
Elden Ring:
  files:
    "<winAppData>/EldenRing/*":
      tags:
        - save
      when:
        - os: windows
  steam:
    id: 1245620
  installDir:
    ELDEN RING: {}
"#;
        let idx = parse_manifest_yaml(yaml, "test".into(), None).unwrap();
        assert_eq!(idx.games.len(), 1);
        assert_eq!(idx.by_steam_id.get(&1245620).map(String::as_str), Some("Elden Ring"));
        assert!(idx
            .by_root_segment
            .get(&("<winappdata>".to_string(), "eldenring".to_string()))
            .is_some());
    }
}
