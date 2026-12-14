use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use sqlx::{FromRow, PgPool};
use std::{
    collections::HashMap,
    sync::{Arc, Mutex},
    time::{Duration, Instant},
};
use totp_rs::Totp;

#[derive(Clone, Default)]
pub struct AuthRateLimiter {
    attempts: Arc<Mutex<HashMap<String, Vec<Instant>>>>,
}

impl AuthRateLimiter {
    pub fn new() -> Self {
        Self {
            attempts: Arc::new(Mutex::new(HashMap::new())),
        }
    }

    pub fn check_and_record(
        &self,
        key: &str,
        max_attempts: usize,
        window: Duration,
    ) -> Result<(), u64> {
        let now = Instant::now();
        let mut map = self.attempts.lock().unwrap_or_else(|e| e.into_inner());

        if map.len() > 256 {
            map.retain(|_, timestamps| {
                timestamps.retain(|&t| now.duration_since(t) < window);
                !timestamps.is_empty()
            });
        }

        let entry = map.entry(key.to_string()).or_default();
        entry.retain(|&t| now.duration_since(t) < window);

        if entry.len() >= max_attempts {
            let retry_after = window
                .saturating_sub(now.duration_since(entry[0]))
                .as_secs()
                .max(1);
            return Err(retry_after);
        }

        entry.push(now);
        Ok(())
    }
}

#[derive(Clone)]
pub struct AppState {
    pub db: PgPool,
    pub jwt_secret: String,
    pub admin_email: String,
    pub admin_password: String,
    pub admin_totp: Totp,
    pub auth_limiter: AuthRateLimiter,
    pub last_totp_step: Arc<Mutex<Option<u64>>>,
    pub trust_proxy: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AnimationItem {
    pub id: String,
    pub title: String,
    pub category: String,
    #[serde(default = "default_is_new")]
    pub is_new: bool,
    #[serde(default)]
    pub dependencies: String,
    #[serde(default)]
    pub description: String,
    #[serde(default)]
    pub usage_code: String,
    #[serde(default)]
    pub props_table: String,
    #[serde(default)]
    pub component_code: String,
    #[serde(default)]
    pub css_code: String,
    #[serde(default)]
    pub preview_html: String,
}

fn default_is_new() -> bool {
    true
}

#[derive(Debug, FromRow)]
pub struct AnimationRow {
    pub id: String,
    pub title: String,
    pub category: String,
    pub is_new: bool,
    pub dependencies: String,
    pub description: String,
    pub usage_code: String,
    pub props_table: String,
    pub component_code: String,
    pub css_code: String,
    pub preview_html: String,
    #[allow(dead_code)]
    pub created_at: DateTime<Utc>,
    #[allow(dead_code)]
    pub updated_at: DateTime<Utc>,
}

impl From<AnimationRow> for AnimationItem {
    fn from(row: AnimationRow) -> Self {
        Self {
            id: row.id,
            title: row.title,
            category: row.category,
            is_new: row.is_new,
            dependencies: row.dependencies,
            description: row.description,
            usage_code: row.usage_code,
            props_table: row.props_table,
            component_code: row.component_code,
            css_code: row.css_code,
            preview_html: row.preview_html,
        }
    }
}

#[derive(Debug, Deserialize)]
pub struct LoginRequest {
    pub email: String,
    pub password: String,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LoginResponse {
    pub pre_auth_token: String,
    pub email: String,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct VerifyCodeRequest {
    #[serde(alias = "pre_auth_token", alias = "challenge_token", alias = "challengeToken")]
    pub pre_auth_token: String,
    pub code: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct AdminUser {
    pub role: String,
    pub name: String,
    pub email: String,
    pub avatar: String,
}

#[derive(Debug, Serialize)]
pub struct AuthSuccessResponse {
    pub token: String,
    pub user: AdminUser,
}

#[derive(Debug, Deserialize)]
pub struct BulkItemsRequest {
    pub items: Vec<AnimationItem>,
}