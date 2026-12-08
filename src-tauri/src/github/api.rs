use crate::github::{GitHubUserInfo, LARGE_BLOBS_RELEASE_TAG};
use base64::Engine;
use reqwest::header::{ACCEPT, AUTHORIZATION, CONTENT_TYPE};
use reqwest::{Client, StatusCode};
use serde::Deserialize;
use serde_json::json;

const GH_API: &str = "https://api.github.com";
const GH_UPLOADS: &str = "https://uploads.github.com";

fn auth_header(token: &str) -> String {
    format!("Bearer {}", token.trim())
}

pub async fn verify_token(client: &Client, token: &str) -> Result<GitHubUserInfo, String> {
    let resp = client
        .get(format!("{GH_API}/user"))
        .header(AUTHORIZATION, auth_header(token))
        .header(ACCEPT, "application/vnd.github+json")
        .send()
        .await
        .map_err(|e| format!("连接 GitHub 失败（请检查网络或代理设置）: {e}"))?;

    if !resp.status().is_success() {
        let code = resp.status();
        let body = resp.text().await.unwrap_or_default();
        return Err(format!("GitHub PAT 校验失败 (HTTP {code}): {body}"));
    }

    resp.json::<GitHubUserInfo>()
        .await
        .map_err(|e| format!("解析 GitHub 用户信息失败: {e}"))
}

pub async fn check_repo_exists(
    client: &Client,
    token: &str,
    owner: &str,
    repo: &str,
) -> Result<bool, String> {
    let resp = client
        .get(format!("{GH_API}/repos/{owner}/{repo}"))
        .header(AUTHORIZATION, auth_header(token))
        .header(ACCEPT, "application/vnd.github+json")
        .send()
        .await
        .map_err(|e| format!("查询仓库失败: {e}"))?;

    match resp.status() {
        StatusCode::OK => Ok(true),
        StatusCode::NOT_FOUND => Ok(false),
        code => {
            let body = resp.text().await.unwrap_or_default();
            Err(format!("查询仓库状态失败 (HTTP {code}): {body}"))
        }
    }
}

pub async fn create_private_repo(
    client: &Client,
    token: &str,
    repo_name: &str,
) -> Result<String, String> {
    let resp = client
        .post(format!("{GH_API}/user/repos"))
        .header(AUTHORIZATION, auth_header(token))
        .header(ACCEPT, "application/vnd.github+json")
        .json(&json!({
            "name": repo_name,
            "description": "GameSave Manager Private Cloud Vault",
            "private": true,
            "auto_init": true
        }))
        .send()
        .await
        .map_err(|e| format!("创建 GitHub 私有仓库失败: {e}"))?;

    if !resp.status().is_success() {
        let code = resp.status();
        let body = resp.text().await.unwrap_or_default();
        return Err(format!("创建私有仓库失败 (HTTP {code}): {body}"));
    }

    #[derive(Deserialize)]
    struct CreatedRepo {
        full_name: String,
    }
    let created: CreatedRepo = resp
        .json()
        .await
        .map_err(|e| format!("解析创建仓库响应失败: {e}"))?;
    Ok(created.full_name)
}

#[derive(Deserialize)]
struct ContentMetaResp {
    sha: String,
}

async fn get_file_sha(
    client: &Client,
    token: &str,
    owner: &str,
    repo: &str,
    path: &str,
) -> Result<Option<String>, String> {
    let resp = client
        .get(format!("{GH_API}/repos/{owner}/{repo}/contents/{path}"))
        .header(AUTHORIZATION, auth_header(token))
        .header(ACCEPT, "application/vnd.github+json")
        .send()
        .await
        .map_err(|e| format!("获取文件 SHA 失败: {e}"))?;

    if resp.status() == StatusCode::NOT_FOUND {
        return Ok(None);
    }
    if !resp.status().is_success() {
        let code = resp.status();
        let body = resp.text().await.unwrap_or_default();
        return Err(format!("读取远端文件元信息失败 (HTTP {code}): {body}"));
    }
    let meta: ContentMetaResp = resp.json().await.map_err(|e| e.to_string())?;
    Ok(Some(meta.sha))
}

/// Download raw bytes of a file in the repository (supports files up to 100 MB cleanly).
pub async fn download_repo_file(
    client: &Client,
    token: &str,
    owner: &str,
    repo: &str,
    path: &str,
) -> Result<Option<Vec<u8>>, String> {
    let resp = client
        .get(format!("{GH_API}/repos/{owner}/{repo}/contents/{path}"))
        .header(AUTHORIZATION, auth_header(token))
        .header(ACCEPT, "application/vnd.github.raw+json")
        .send()
        .await
        .map_err(|e| format!("下载仓库文件 {path} 失败: {e}"))?;

    if resp.status() == StatusCode::NOT_FOUND {
        return Ok(None);
    }
    if !resp.status().is_success() {
        let code = resp.status();
        let body = resp.text().await.unwrap_or_default();
        return Err(format!("下载仓库文件失败 (HTTP {code}): {body}"));
    }
    let bytes = resp.bytes().await.map_err(|e| format!("读取下载流失败: {e}"))?;
    Ok(Some(bytes.to_vec()))
}

pub async fn put_repo_file(
    client: &Client,
    token: &str,
    owner: &str,
    repo: &str,
    path: &str,
    bytes: &[u8],
    message: &str,
) -> Result<(), String> {
    let existing_sha = get_file_sha(client, token, owner, repo, path).await?;
    let encoded = base64::engine::general_purpose::STANDARD.encode(bytes);

    let mut payload = json!({
        "message": message,
        "content": encoded
    });
    if let Some(sha) = existing_sha {
        payload["sha"] = json!(sha);
    }

    let resp = client
        .put(format!("{GH_API}/repos/{owner}/{repo}/contents/{path}"))
        .header(AUTHORIZATION, auth_header(token))
        .header(ACCEPT, "application/vnd.github+json")
        .json(&payload)
        .send()
        .await
        .map_err(|e| format!("上传文件 {path} 失败: {e}"))?;

    if !resp.status().is_success() {
        let code = resp.status();
        let body = resp.text().await.unwrap_or_default();
        return Err(format!("上传文件 {path} 失败 (HTTP {code}): {body}"));
    }
    Ok(())
}

pub async fn delete_repo_file(
    client: &Client,
    token: &str,
    owner: &str,
    repo: &str,
    path: &str,
    message: &str,
) -> Result<(), String> {
    let Some(sha) = get_file_sha(client, token, owner, repo, path).await? else {
        return Ok(());
    };
    let resp = client
        .delete(format!("{GH_API}/repos/{owner}/{repo}/contents/{path}"))
        .header(AUTHORIZATION, auth_header(token))
        .header(ACCEPT, "application/vnd.github+json")
        .json(&json!({
            "message": message,
            "sha": sha
        }))
        .send()
        .await
        .map_err(|e| format!("删除远端文件 {path} 失败: {e}"))?;

    if !resp.status().is_success() && resp.status() != StatusCode::NOT_FOUND {
        let code = resp.status();
        let body = resp.text().await.unwrap_or_default();
        return Err(format!("删除远端文件失败 (HTTP {code}): {body}"));
    }
    Ok(())
}

#[derive(Deserialize)]
struct ReleaseResp {
    id: u64,
}

#[derive(Deserialize)]
struct AssetResp {
    id: u64,
    name: String,
}

/// Get or create the dedicated Release used to host >50MB large AAA save archives (up to 2GB each).
pub async fn ensure_large_blobs_release(
    client: &Client,
    token: &str,
    owner: &str,
    repo: &str,
) -> Result<u64, String> {
    let resp = client
        .get(format!(
            "{GH_API}/repos/{owner}/{repo}/releases/tags/{LARGE_BLOBS_RELEASE_TAG}"
        ))
        .header(AUTHORIZATION, auth_header(token))
        .header(ACCEPT, "application/vnd.github+json")
        .send()
        .await
        .map_err(|e| format!("查询大文件通道 Release 失败: {e}"))?;

    if resp.status().is_success() {
        let rel: ReleaseResp = resp.json().await.map_err(|e| e.to_string())?;
        return Ok(rel.id);
    }

    let create_resp = client
        .post(format!("{GH_API}/repos/{owner}/{repo}/releases"))
        .header(AUTHORIZATION, auth_header(token))
        .header(ACCEPT, "application/vnd.github+json")
        .json(&json!({
            "tag_name": LARGE_BLOBS_RELEASE_TAG,
            "name": "GameSave Manager Large Snapshots (>50MB)",
            "body": "Auto-managed storage channel for large game save archives exceeding 50MB.",
            "draft": false,
            "prerelease": false
        }))
        .send()
        .await
        .map_err(|e| format!("创建大文件通道 Release 失败: {e}"))?;

    if !create_resp.status().is_success() {
        let code = create_resp.status();
        let body = create_resp.text().await.unwrap_or_default();
        return Err(format!("创建大文件通道 Release 失败 (HTTP {code}): {body}"));
    }
    let rel: ReleaseResp = create_resp.json().await.map_err(|e| e.to_string())?;
    Ok(rel.id)
}

pub async fn upload_release_asset(
    client: &Client,
    token: &str,
    owner: &str,
    repo: &str,
    release_id: u64,
    asset_name: &str,
    bytes: Vec<u8>,
) -> Result<(u64, String), String> {
    // Clean up any stale/interrupted asset with the exact same name before uploading
    if let Ok(list_resp) = client
        .get(format!(
            "{GH_API}/repos/{owner}/{repo}/releases/{release_id}/assets?per_page=100"
        ))
        .header(AUTHORIZATION, auth_header(token))
        .header(ACCEPT, "application/vnd.github+json")
        .send()
        .await
    {
        if list_resp.status().is_success() {
            if let Ok(existing) = list_resp.json::<Vec<AssetResp>>().await {
                for a in existing {
                    if a.name == asset_name {
                        let _ = delete_release_asset(client, token, owner, repo, a.id).await;
                    }
                }
            }
        }
    }

    let url = format!(
        "{GH_UPLOADS}/repos/{owner}/{repo}/releases/{release_id}/assets?name={asset_name}"
    );
    let resp = client
        .post(&url)
        .header(AUTHORIZATION, auth_header(token))
        .header(ACCEPT, "application/vnd.github+json")
        .header(CONTENT_TYPE, "application/zip")
        .body(bytes)
        .send()
        .await
        .map_err(|e| format!("上传大存档附件 {asset_name} 失败: {e}"))?;

    if !resp.status().is_success() {
        let code = resp.status();
        let body = resp.text().await.unwrap_or_default();
        return Err(format!("上传大存档附件失败 (HTTP {code}): {body}"));
    }

    let asset: AssetResp = resp.json().await.map_err(|e| e.to_string())?;
    Ok((asset.id, asset.name))
}

pub async fn download_release_asset(
    client: &Client,
    token: &str,
    owner: &str,
    repo: &str,
    asset_id: u64,
) -> Result<Vec<u8>, String> {
    let url = format!("{GH_API}/repos/{owner}/{repo}/releases/assets/{asset_id}");
    let resp = client
        .get(&url)
        .header(AUTHORIZATION, auth_header(token))
        .header(ACCEPT, "application/octet-stream")
        .send()
        .await
        .map_err(|e| format!("下载大存档附件失败: {e}"))?;

    if !resp.status().is_success() {
        let code = resp.status();
        let body = resp.text().await.unwrap_or_default();
        return Err(format!("下载大存档附件失败 (HTTP {code}): {body}"));
    }
    let bytes = resp.bytes().await.map_err(|e| e.to_string())?;
    Ok(bytes.to_vec())
}

pub async fn delete_release_asset(
    client: &Client,
    token: &str,
    owner: &str,
    repo: &str,
    asset_id: u64,
) -> Result<(), String> {
    let url = format!("{GH_API}/repos/{owner}/{repo}/releases/assets/{asset_id}");
    let resp = client
        .delete(&url)
        .header(AUTHORIZATION, auth_header(token))
        .header(ACCEPT, "application/vnd.github+json")
        .send()
        .await
        .map_err(|e| format!("删除旧大存档附件失败: {e}"))?;

    if !resp.status().is_success() && resp.status() != StatusCode::NOT_FOUND {
        let code = resp.status();
        let body = resp.text().await.unwrap_or_default();
        return Err(format!("删除旧大存档附件失败 (HTTP {code}): {body}"));
    }
    Ok(())
}
