use axum::{
    async_trait,
    extract::{ConnectInfo, FromRequestParts, State},
    http::{header, request::Parts, HeaderMap, StatusCode},
    Json,
};
use chrono::{Duration, Utc};
use jsonwebtoken::{decode, encode, DecodingKey, EncodingKey, Header, Validation};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::{
    net::{IpAddr, SocketAddr},
    time::Duration as StdDuration,
};

use crate::models::{
    AdminUser, AppState, AuthSuccessResponse, LoginRequest, LoginResponse, VerifyCodeRequest,
};

const AUTH_MAX_ATTEMPTS: usize = 5;
const AUTH_WINDOW_SECS: u64 = 60;
const ADMIN_SESSION_MINUTES: i64 = 60 * 8;

#[derive(Debug, Serialize, Deserialize)]
struct Claims {
    sub: String,
    role: String,
    exp: usize,
}

pub struct AdminAuth {
    pub email: String,
}

fn create_token(secret: &str, email: &str, role: &str, valid_minutes: i64) -> Result<String, String> {
    let exp = (Utc::now() + Duration::minutes(valid_minutes)).timestamp() as usize;
    let claims = Claims {
        sub: email.to_string(),
        role: role.to_string(),
        exp,
    };

    encode(
        &Header::default(),
        &claims,
        &EncodingKey::from_secret(secret.as_bytes()),
    )
    .map_err(|e| e.to_string())
}

fn verify_token(secret: &str, token: &str, expected_role: &str) -> Result<Claims, ()> {
    let data = decode::<Claims>(
        token,
        &DecodingKey::from_secret(secret.as_bytes()),
        &Validation::default(),
    )
    .map_err(|_| ())?;

    if data.claims.role != expected_role {
        return Err(());
    }

    Ok(data.claims)
}

fn constant_time_eq(a: &[u8], b: &[u8]) -> bool {
    if a.len() != b.len() {
        return false;
    }

    let mut diff = 0u8;
    for (&x, &y) in a.iter().zip(b.iter()) {
        diff |= x ^ y;
    }
    diff == 0
}

// Header proxy hanya dipercaya bila TRUST_PROXY=true agar klien tidak bisa memalsukan IP
fn extract_client_ip(headers: &HeaderMap, peer_addr: SocketAddr, trust_proxy: bool) -> IpAddr {
    if trust_proxy {
        if let Some(forwarded) = headers.get("x-forwarded-for").and_then(|v| v.to_str().ok()) {
            if let Some(first_ip) = forwarded.split(',').next() {
                if let Ok(ip) = first_ip.trim().parse::<IpAddr>() {
                    return ip;
                }
            }
        }

        if let Some(real_ip) = headers.get("x-real-ip").and_then(|v| v.to_str().ok()) {
            if let Ok(ip) = real_ip.trim().parse::<IpAddr>() {
                return ip;
            }
        }
    }

    peer_addr.ip()
}

#[async_trait]
impl FromRequestParts<AppState> for AdminAuth {
    type Rejection = (StatusCode, Json<Value>);

    async fn from_request_parts(
        parts: &mut Parts,
        state: &AppState,
    ) -> Result<Self, Self::Rejection> {
        let auth_header = parts
            .headers
            .get(header::AUTHORIZATION)
            .and_then(|v| v.to_str().ok())
            .unwrap_or("");

        let token = auth_header.strip_prefix("Bearer ").unwrap_or("");
        if token.is_empty() {
            return Err((
                StatusCode::UNAUTHORIZED,
                Json(json!({ "error": "Sesi tidak ditemukan. Silakan login kembali." })),
            ));
        }

        let claims = verify_token(&state.jwt_secret, token, "admin").map_err(|_| {
            (
                StatusCode::UNAUTHORIZED,
                Json(json!({ "error": "Sesi admin tidak valid atau sudah kedaluwarsa." })),
            )
        })?;

        Ok(AdminAuth { email: claims.sub })
    }
}

pub async fn login_handler(
    State(state): State<AppState>,
    ConnectInfo(addr): ConnectInfo<SocketAddr>,
    headers: HeaderMap,
    Json(payload): Json<LoginRequest>,
) -> Result<Json<LoginResponse>, (StatusCode, Json<Value>)> {
    let client_ip = extract_client_ip(&headers, addr, state.trust_proxy);
    let rate_key = format!("login:{client_ip}");

    if let Err(retry_after) = state.auth_limiter.check_and_record(
        &rate_key,
        AUTH_MAX_ATTEMPTS,
        StdDuration::from_secs(AUTH_WINDOW_SECS),
    ) {
        return Err((
            StatusCode::TOO_MANY_REQUESTS,
            Json(json!({
                "error": format!("Terlalu banyak percobaan login. Silakan coba lagi dalam {retry_after} detik.")
            })),
        ));
    }

    let clean_email = payload.email.trim().to_lowercase();

    if clean_email.is_empty() || payload.password.is_empty() {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(json!({ "error": "Email dan kata sandi admin wajib diisi." })),
        ));
    }

    let email_matches = clean_email == state.admin_email.to_lowercase();
    let password_matches =
        constant_time_eq(payload.password.as_bytes(), state.admin_password.as_bytes());

    if !email_matches || !password_matches {
        return Err((
            StatusCode::UNAUTHORIZED,
            Json(json!({ "error": "Akses ditolak. Email atau kata sandi admin tidak sesuai." })),
        ));
    }

    let pre_auth_token = create_token(&state.jwt_secret, &clean_email, "pre_auth", 10)
        .map_err(|_| {
            (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(json!({ "error": "Gagal membuat token verifikasi." })),
            )
        })?;

    Ok(Json(LoginResponse {
        pre_auth_token,
        email: clean_email,
    }))
}

pub async fn verify_code_handler(
    State(state): State<AppState>,
    ConnectInfo(addr): ConnectInfo<SocketAddr>,
    headers: HeaderMap,
    Json(payload): Json<VerifyCodeRequest>,
) -> Result<Json<AuthSuccessResponse>, (StatusCode, Json<Value>)> {
    let client_ip = extract_client_ip(&headers, addr, state.trust_proxy);
    let rate_key = format!("verify:{client_ip}");

    if let Err(retry_after) = state.auth_limiter.check_and_record(
        &rate_key,
        AUTH_MAX_ATTEMPTS,
        StdDuration::from_secs(AUTH_WINDOW_SECS),
    ) {
        return Err((
            StatusCode::TOO_MANY_REQUESTS,
            Json(json!({
                "error": format!("Terlalu banyak percobaan verifikasi kode. Silakan tunggu {retry_after} detik.")
            })),
        ));
    }

    let claims = verify_token(&state.jwt_secret, &payload.pre_auth_token, "pre_auth")
        .map_err(|_| {
            (
                StatusCode::UNAUTHORIZED,
                Json(json!({ "error": "Sesi verifikasi kedaluwarsa. Geser ulang tombol login." })),
            )
        })?;

    let clean_code = payload.code.trim();
    let is_valid_format = clean_code.len() == 6 && clean_code.chars().all(|c| c.is_ascii_digit());

    let matched_step = if is_valid_format {
        state.admin_totp.check_current(clean_code)
    } else {
        None
    };

    let Some(step) = matched_step else {
        return Err((
            StatusCode::UNAUTHORIZED,
            Json(json!({ "error": "Kode Authenticator salah atau kedaluwarsa. Masukkan 6 digit terbaru." })),
        ));
    };

    // Tolak penggunaan ulang kode OTP yang sama pada interval waktu 30 detik yang sedang berjalan
    {
        let mut last_step = state
            .last_totp_step
            .lock()
            .unwrap_or_else(|e| e.into_inner());
        if *last_step == Some(step) {
            return Err((
                StatusCode::UNAUTHORIZED,
                Json(json!({ "error": "Kode Authenticator sudah digunakan. Tunggu kode 6 digit berikutnya." })),
            ));
        }
        *last_step = Some(step);
    }

    let token = create_token(
        &state.jwt_secret,
        &claims.sub,
        "admin",
        ADMIN_SESSION_MINUTES,
    )
    .map_err(|_| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({ "error": "Gagal menerbitkan sesi administrator." })),
        )
    })?;

    Ok(Json(AuthSuccessResponse {
        token,
        user: AdminUser {
            role: "admin".to_string(),
            name: "Admin RazorHook".to_string(),
            email: claims.sub,
            avatar: "/ppig.svg".to_string(),
        },
    }))
}

pub async fn me_handler(auth: AdminAuth) -> Json<AdminUser> {
    Json(AdminUser {
        role: "admin".to_string(),
        name: "Admin RazorHook".to_string(),
        email: auth.email,
        avatar: "/ppig.svg".to_string(),
    })
}