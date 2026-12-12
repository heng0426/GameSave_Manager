use crate::config::{build_http_client, ensure_vault_dirs, AppConfig};
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::PathBuf;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CoverAssets {
    pub cover_path: Option<String>,
    pub hero_path: Option<String>,
}

pub async fn fetch_or_get_cover(
    cfg: &AppConfig,
    game_slug: &str,
    game_name: &str,
    steam_app_id: Option<u32>,
) -> Result<CoverAssets, String> {
    let vault = PathBuf::from(&cfg.vault_path);
    ensure_vault_dirs(&vault)?;
    let covers_dir = vault.join("covers");

    let cover_file = covers_dir.join(format!("{game_slug}_cover.jpg"));
    let hero_file = covers_dir.join(format!("{game_slug}_hero.jpg"));

    let mut cover_path = if cover_file.exists() && fs::metadata(&cover_file).map(|m| m.len() > 256).unwrap_or(false) {
        Some(cover_file.to_string_lossy().to_string())
    } else {
        None
    };
    let mut hero_path = if hero_file.exists() && fs::metadata(&hero_file).map(|m| m.len() > 256).unwrap_or(false) {
        Some(hero_file.to_string_lossy().to_string())
    } else {
        None
    };

    if cover_path.is_some() && hero_path.is_some() {
        return Ok(CoverAssets {
            cover_path,
            hero_path,
        });
    }

    let client = build_http_client(cfg)?;

    // 1. Zero-config Steam CDN (covers virtually all AAA & Steam titles)
    if let Some(appid) = steam_app_id {
        if cover_path.is_none() {
            let candidates = [
                format!("https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/{appid}/library_600x900_2x.jpg"),
                format!("https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/{appid}/library_600x900.jpg"),
                format!("https://cdn.cloudflare.steamstatic.com/steam/apps/{appid}/library_600x900.jpg"),
                format!("https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/{appid}/header.jpg"),
            ];
            for url in candidates {
                if let Some(bytes) = download_image(&client, &url, None).await {
                    if fs::write(&cover_file, bytes).is_ok() {
                        cover_path = Some(cover_file.to_string_lossy().to_string());
                        break;
                    }
                }
            }
        }
        if hero_path.is_none() {
            let hero_urls = [
                format!("https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/{appid}/library_hero.jpg"),
                format!("https://cdn.cloudflare.steamstatic.com/steam/apps/{appid}/library_hero.jpg"),
            ];
            for url in hero_urls {
                if let Some(bytes) = download_image(&client, &url, None).await {
                    if fs::write(&hero_file, bytes).is_ok() {
                        hero_path = Some(hero_file.to_string_lossy().to_string());
                        break;
                    }
                }
            }
        }
    }

    // 2. Optional SteamGridDB fallback for non-Steam / custom games
    if cover_path.is_none() {
        if let Some(ref api_key) = cfg.steamgriddb_api_key {
            let key = api_key.trim();
            if !key.is_empty() {
                if let Some((grid_url, sgdb_hero)) =
                    search_steamgriddb(&client, key, game_name).await
                {
                    if let Some(url) = grid_url {
                        if let Some(bytes) = download_image(&client, &url, None).await {
                            if fs::write(&cover_file, bytes).is_ok() {
                                cover_path = Some(cover_file.to_string_lossy().to_string());
                            }
                        }
                    }
                    if hero_path.is_none() {
                        if let Some(url) = sgdb_hero {
                            if let Some(bytes) = download_image(&client, &url, None).await {
                                if fs::write(&hero_file, bytes).is_ok() {
                                    hero_path = Some(hero_file.to_string_lossy().to_string());
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    Ok(CoverAssets {
        cover_path,
        hero_path,
    })
}

async fn download_image(
    client: &reqwest::Client,
    url: &str,
    bearer: Option<&str>,
) -> Option<Vec<u8>> {
    let mut req = client.get(url);
    if let Some(token) = bearer {
        req = req.header("Authorization", format!("Bearer {token}"));
    }
    let resp = req.send().await.ok()?;
    if !resp.status().is_success() {
        return None;
    }
    let bytes = resp.bytes().await.ok()?;
    if bytes.len() < 512 {
        return None;
    }
    Some(bytes.to_vec())
}

async fn search_steamgriddb(
    client: &reqwest::Client,
    api_key: &str,
    game_name: &str,
) -> Option<(Option<String>, Option<String>)> {
    #[derive(Deserialize)]
    struct SearchResp {
        data: Vec<SgdbGame>,
    }
    #[derive(Deserialize)]
    struct SgdbGame {
        id: u64,
    }
    #[derive(Deserialize)]
    struct MediaResp {
        data: Vec<SgdbMedia>,
    }
    #[derive(Deserialize)]
    struct SgdbMedia {
        url: String,
    }

    let encoded: String = game_name
        .bytes()
        .map(|b| {
            if b.is_ascii_alphanumeric() || b == b'-' || b == b'_' {
                (b as char).to_string()
            } else {
                format!("%{b:02X}")
            }
        })
        .collect();

    let auth = format!("Bearer {api_key}");
    let search_url = format!("https://www.steamgriddb.com/api/v2/search/autocomplete/{encoded}");
    let resp = client
        .get(&search_url)
        .header("Authorization", &auth)
        .send()
        .await
        .ok()?;
    if !resp.status().is_success() {
        return None;
    }
    let search: SearchResp = resp.json().await.ok()?;
    let game_id = search.data.first()?.id;

    let grid_url = client
        .get(format!(
            "https://www.steamgriddb.com/api/v2/grids/game/{game_id}?dimensions=600x900"
        ))
        .header("Authorization", &auth)
        .send()
        .await
        .ok()
        .and_then(|r| if r.status().is_success() { Some(r) } else { None });
    let grid = match grid_url {
        Some(r) => r
            .json::<MediaResp>()
            .await
            .ok()
            .and_then(|m| m.data.into_iter().next().map(|x| x.url)),
        None => None,
    };

    let hero_resp = client
        .get(format!(
            "https://www.steamgriddb.com/api/v2/heroes/game/{game_id}"
        ))
        .header("Authorization", &auth)
        .send()
        .await
        .ok()
        .and_then(|r| if r.status().is_success() { Some(r) } else { None });
    let hero = match hero_resp {
        Some(r) => r
            .json::<MediaResp>()
            .await
            .ok()
            .and_then(|m| m.data.into_iter().next().map(|x| x.url)),
        None => None,
    };

    Some((grid, hero))
}
