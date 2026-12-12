use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct RegistrySnapshot {
    pub keys: BTreeMap<String, RegistryKeyDump>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct RegistryKeyDump {
    pub values: BTreeMap<String, RegistryValueDump>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(tag = "kind", content = "data")]
pub enum RegistryValueDump {
    Sz(String),
    ExpandSz(String),
    MultiSz(Vec<String>),
    Dword(u32),
    Qword(u64),
    Binary(String), // hex-encoded bytes
}

/// Strictly block dangerous system/root keys so backup/restore can NEVER touch OS config.
pub fn is_safe_game_registry_key(full_path: &str) -> bool {
    let norm = full_path.replace('/', "\\");
    let upper = norm.to_ascii_uppercase();

    let (hive, sub) = match upper.split_once('\\') {
        Some(pair) => pair,
        None => return false,
    };

    // Require at least 2 path levels under Software (e.g. Software\Vendor\Game)
    let allowed_hive = matches!(
        hive,
        "HKEY_CURRENT_USER" | "HKCU" | "HKEY_LOCAL_MACHINE" | "HKLM"
    );
    if !allowed_hive {
        return false;
    }

    let parts: Vec<&str> = sub.split('\\').filter(|s| !s.is_empty()).collect();
    if parts.len() < 2 {
        return false;
    }

    // Must be under SOFTWARE\... (never SYSTEM, SECURITY, SAM, Policies, Windows)
    if parts[0] != "SOFTWARE" {
        return false;
    }
    let blocked_second = [
        "MICROSOFT",
        "CLASSES",
        "POLICIES",
        "CLIENTS",
        "REGISTEREDAPPLICATIONS",
    ];
    if blocked_second.contains(&parts[1]) {
        return false;
    }
    if parts[1] == "WOW6432NODE" {
        if parts.len() < 3 || blocked_second.contains(&parts[2]) {
            return false;
        }
    }
    true
}

#[cfg(windows)]
fn parse_hive_and_subkey(full_path: &str) -> Option<(winreg::HKEY, String)> {
    use winreg::enums::{HKEY_CURRENT_USER, HKEY_LOCAL_MACHINE};
    let norm = full_path.replace('/', "\\");
    let (hive, sub) = norm.split_once('\\')?;
    let hkey = match hive.to_ascii_uppercase().as_str() {
        "HKEY_CURRENT_USER" | "HKCU" => HKEY_CURRENT_USER,
        "HKEY_LOCAL_MACHINE" | "HKLM" => HKEY_LOCAL_MACHINE,
        _ => return None,
    };
    Some((hkey, sub.trim_start_matches('\\').to_string()))
}

#[cfg(windows)]
pub fn inspect_registry_key(full_path: &str) -> (bool, usize) {
    if !is_safe_game_registry_key(full_path) {
        return (false, 0);
    }
    let Some((hive, sub)) = parse_hive_and_subkey(full_path) else {
        return (false, 0);
    };
    let root = winreg::RegKey::predef(hive);
    let Ok(key) = root.open_subkey(&sub) else {
        return (false, 0);
    };
    let count = count_values_recursive(&key, 0);
    (true, count)
}

#[cfg(windows)]
fn count_values_recursive(key: &winreg::RegKey, depth: usize) -> usize {
    if depth > 6 {
        return 0;
    }
    let mut total = key.enum_values().count();
    for name in key.enum_keys().flatten() {
        if let Ok(child) = key.open_subkey(&name) {
            total += count_values_recursive(&child, depth + 1);
        }
    }
    total
}

#[cfg(windows)]
pub fn export_registry_keys(key_paths: &[String]) -> Result<RegistrySnapshot, String> {
    let mut keys = BTreeMap::new();
    for raw in key_paths {
        if !is_safe_game_registry_key(raw) {
            continue;
        }
        let Some((hive, sub)) = parse_hive_and_subkey(raw) else {
            continue;
        };
        let root = winreg::RegKey::predef(hive);
        if let Ok(key) = root.open_subkey(&sub) {
            let norm_root = raw.replace('/', "\\");
            dump_recursive(&key, &norm_root, &mut keys, 0);
        }
    }
    Ok(RegistrySnapshot { keys })
}

#[cfg(windows)]
fn dump_recursive(
    key: &winreg::RegKey,
    full_path: &str,
    out: &mut BTreeMap<String, RegistryKeyDump>,
    depth: usize,
) {
    use winreg::enums::RegType;
    if depth > 6 {
        return;
    }
    let mut values = BTreeMap::new();
    for (name, val) in key.enum_values().flatten() {
        let converted = match val.vtype {
            RegType::REG_SZ => {
                let s: String = key.get_value(&name).unwrap_or_default();
                RegistryValueDump::Sz(s)
            }
            RegType::REG_EXPAND_SZ => {
                let s: String = key.get_value(&name).unwrap_or_default();
                RegistryValueDump::ExpandSz(s)
            }
            RegType::REG_MULTI_SZ => {
                let v: Vec<String> = key.get_value(&name).unwrap_or_default();
                RegistryValueDump::MultiSz(v)
            }
            RegType::REG_DWORD => {
                let n: u32 = key.get_value(&name).unwrap_or_default();
                RegistryValueDump::Dword(n)
            }
            RegType::REG_QWORD => {
                let n: u64 = key.get_value(&name).unwrap_or_default();
                RegistryValueDump::Qword(n)
            }
            _ => RegistryValueDump::Binary(hex::encode(&val.bytes)),
        };
        values.insert(name, converted);
    }
    out.insert(full_path.to_string(), RegistryKeyDump { values });

    for sub_name in key.enum_keys().flatten() {
        if let Ok(child) = key.open_subkey(&sub_name) {
            let child_path = format!("{full_path}\\{sub_name}");
            dump_recursive(&child, &child_path, out, depth + 1);
        }
    }
}

#[cfg(windows)]
pub fn restore_registry_snapshot(snapshot: &RegistrySnapshot) -> Result<usize, String> {
    use winreg::enums::RegType;
    use winreg::RegValue;

    let mut restored_values = 0usize;
    for (full_path, dump) in &snapshot.keys {
        if !is_safe_game_registry_key(full_path) {
            return Err(format!("拒绝写入受保护的注册表路径: {full_path}"));
        }
        let Some((hive, sub)) = parse_hive_and_subkey(full_path) else {
            continue;
        };
        let root = winreg::RegKey::predef(hive);
        let (key, _) = root
            .create_subkey(&sub)
            .map_err(|e| format!("创建注册表键 {full_path} 失败: {e}"))?;

        for (name, val) in &dump.values {
            match val {
                RegistryValueDump::Sz(s) => key.set_value(name, s),
                RegistryValueDump::ExpandSz(s) => {
                    let bytes: Vec<u8> = s
                        .encode_utf16()
                        .chain(std::iter::once(0))
                        .flat_map(|u| u.to_le_bytes())
                        .collect();
                    key.set_raw_value(
                        name,
                        &RegValue {
                            bytes,
                            vtype: RegType::REG_EXPAND_SZ,
                        },
                    )
                }
                RegistryValueDump::MultiSz(list) => key.set_value(name, list),
                RegistryValueDump::Dword(n) => key.set_value(name, n),
                RegistryValueDump::Qword(n) => key.set_value(name, n),
                RegistryValueDump::Binary(h) => {
                    let bytes = hex::decode(h).map_err(|e| format!("解码注册表二进制失败: {e}"))?;
                    key.set_raw_value(
                        name,
                        &RegValue {
                            bytes,
                            vtype: RegType::REG_BINARY,
                        },
                    )
                }
            }
            .map_err(|e| format!("写入注册表值 {full_path}\\{name} 失败: {e}"))?;
            restored_values += 1;
        }
    }
    Ok(restored_values)
}

#[cfg(not(windows))]
pub fn inspect_registry_key(_full_path: &str) -> (bool, usize) {
    (false, 0)
}
#[cfg(not(windows))]
pub fn export_registry_keys(_key_paths: &[String]) -> Result<RegistrySnapshot, String> {
    Ok(RegistrySnapshot {
        keys: BTreeMap::new(),
    })
}
#[cfg(not(windows))]
pub fn restore_registry_snapshot(_snapshot: &RegistrySnapshot) -> Result<usize, String> {
    Ok(0)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_registry_safety_guard() {
        assert!(is_safe_game_registry_key(
            "HKEY_CURRENT_USER\\Software\\Team Cherry\\Hollow Knight"
        ));
        assert!(is_safe_game_registry_key(
            "HKCU/Software/Larian Studios/Baldur's Gate 3"
        ));
        assert!(!is_safe_game_registry_key("HKEY_LOCAL_MACHINE\\SYSTEM\\CurrentControlSet"));
        assert!(!is_safe_game_registry_key("HKEY_CURRENT_USER\\Software\\Microsoft\\Windows"));
        assert!(!is_safe_game_registry_key("HKEY_CURRENT_USER\\Software"));
    }

    #[test]
    fn test_registry_snapshot_json_roundtrip() {
        let mut vals = BTreeMap::new();
        vals.insert("Slot1".into(), RegistryValueDump::Sz("chapter3".into()));
        vals.insert("Volume".into(), RegistryValueDump::Dword(80));
        vals.insert("Raw".into(), RegistryValueDump::Binary("deadbeef".into()));
        let mut keys = BTreeMap::new();
        keys.insert(
            "HKEY_CURRENT_USER\\Software\\Example\\Game".into(),
            RegistryKeyDump { values: vals },
        );
        let snap = RegistrySnapshot { keys };
        let json = serde_json::to_string(&snap).unwrap();
        let back: RegistrySnapshot = serde_json::from_str(&json).unwrap();
        assert_eq!(snap, back);
    }
}
