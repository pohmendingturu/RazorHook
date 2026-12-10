mod auth;
mod db;
mod handlers;
mod models;

use axum::{
    extract::{DefaultBodyLimit, Request},
    http::{header, HeaderName, HeaderValue, Method},
    middleware::{self, Next},
    response::Response,
    routing::{get, post, put},
    Json, Router,
};
use models::{AppState, AuthRateLimiter};
use serde_json::json;
use std::{
    env,
    net::SocketAddr,
    sync::{Arc, Mutex},
};
use totp_rs::{Builder, Secret};
use tower_http::cors::{AllowOrigin, CorsLayer};

const MAX_REQUEST_BODY_BYTES: usize = 2 * 1024 * 1024;

fn run_totp_setup() {
    let raw_email = env::var("ADMIN_EMAIL")
        .unwrap_or_else(|_| "admin@razorhook.local".to_string())
        .trim()
        .replace(':', "_");
    let account_name = if raw_email.is_empty() {
        "admin@razorhook.local".to_string()
    } else {
        raw_email
    };

    let secret = Secret::generate();
    let secret_base32 = secret.to_base32();

    let totp = Builder::new()
        .with_secret(secret)
        .with_issuer(Some("RazorHook Vault"))
        .with_account_name(account_name.as_str())
        .build()
        .expect("Gagal membuat konfigurasi TOTP");

    let otpauth_url = totp
        .to_url()
        .expect("Gagal menyusun URL otpauth:// untuk Google Authenticator");

    println!("\n=== SETUP GOOGLE AUTHENTICATOR (RAZORHOOK VAULT) ===\n");
    println!("1. Tambahkan atau perbarui baris berikut di file server/.env:");
    println!("   ADMIN_TOTP_SECRET={secret_base32}\n");
    println!("2. Buka aplikasi Google Authenticator di HP, ketuk tombol '+',");
    println!("   pilih 'Masukkan kunci penyiapan' (Enter a setup key), lalu isi:");
    println!("   - Nama akun   : RazorHook Vault ({account_name})");
    println!("   - Kunci Anda  : {secret_base32}");
    println!("   - Jenis kunci : Berdasarkan waktu (Time based)\n");
    println!("3. URI otpauth:// (opsional jika ingin membuat QR code sendiri):");
    println!("   {otpauth_url}\n");
}

fn build_cors_layer() -> CorsLayer {
    let raw_origins = env::var("ALLOWED_ORIGINS").unwrap_or_default();
    let trimmed = raw_origins.trim();

    let allow_origin = if trimmed == "*" {
        AllowOrigin::any()
    } else if !trimmed.is_empty() {
        let origins: Vec<HeaderValue> = trimmed
            .split(',')
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .map(|origin| {
                HeaderValue::from_str(origin)
                    .expect("Format URL pada ALLOWED_ORIGINS di server/.env tidak valid")
            })
            .collect();
        assert!(
            !origins.is_empty(),
            "ALLOWED_ORIGINS di server/.env tidak boleh hanya berisi spasi atau koma"
        );
        AllowOrigin::list(origins)
    } else {
        AllowOrigin::list([
            HeaderValue::from_static("http://localhost:5173"),
            HeaderValue::from_static("http://127.0.0.1:5173"),
        ])
    };

    CorsLayer::new()
        .allow_origin(allow_origin)
        .allow_methods([
            Method::GET,
            Method::POST,
            Method::PUT,
            Method::DELETE,
            Method::OPTIONS,
        ])
        .allow_headers([header::AUTHORIZATION, header::CONTENT_TYPE, header::ACCEPT])
}

async fn security_headers_middleware(req: Request, next: Next) -> Response {
    let is_auth_path = req.uri().path().starts_with("/api/auth/");
    let mut res = next.run(req).await;
    let headers = res.headers_mut();

    headers.insert(
        header::X_CONTENT_TYPE_OPTIONS,
        HeaderValue::from_static("nosniff"),
    );
    headers.insert(header::X_FRAME_OPTIONS, HeaderValue::from_static("DENY"));
    headers.insert(
        HeaderName::from_static("referrer-policy"),
        HeaderValue::from_static("no-referrer"),
    );

    if is_auth_path {
        headers.insert(
            header::CACHE_CONTROL,
            HeaderValue::from_static("no-store"),
        );
    }

    res
}

#[tokio::main]
async fn main() {
    dotenvy::dotenv().ok();

    if env::args().any(|arg| arg == "--setup-totp") {
        run_totp_setup();
        return;
    }

    // Prioritaskan SERVER_ADDR; jika kosong (seperti di Render), gunakan 0.0.0.0:$PORT
    let server_addr = env::var("SERVER_ADDR")
        .ok()
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| match env::var("PORT") {
            Ok(port) if !port.trim().is_empty() => format!("0.0.0.0:{}", port.trim()),
            _ => "127.0.0.1:8080".to_string(),
        });

    let database_url =
        env::var("DATABASE_URL").expect("DATABASE_URL wajib diisi di file server/.env");

    let jwt_secret = env::var("JWT_SECRET")
        .expect("JWT_SECRET wajib diisi di file server/.env")
        .trim()
        .to_string();
    assert!(
        jwt_secret.len() >= 32,
        "JWT_SECRET di server/.env harus minimal 32 karakter"
    );

    let admin_email = env::var("ADMIN_EMAIL")
        .expect("ADMIN_EMAIL wajib diisi di file server/.env")
        .trim()
        .to_string();
    assert!(
        !admin_email.is_empty(),
        "ADMIN_EMAIL di server/.env tidak boleh kosong"
    );

    let admin_password =
        env::var("ADMIN_PASSWORD").expect("ADMIN_PASSWORD wajib diisi di file server/.env");
    assert!(
        !admin_password.is_empty(),
        "ADMIN_PASSWORD di server/.env tidak boleh kosong"
    );

    // Kunci rahasia Base32 untuk Google Authenticator (standar RFC 6238: SHA1, 6 digit, 30 detik)
    let admin_totp_secret = env::var("ADMIN_TOTP_SECRET")
        .expect("ADMIN_TOTP_SECRET wajib diisi di file server/.env");
    let parsed_secret = Secret::try_from_base32(admin_totp_secret.trim())
        .expect("ADMIN_TOTP_SECRET di server/.env harus berupa string Base32 yang valid");
    let admin_totp = Builder::new()
        .with_secret(parsed_secret)
        .build()
        .expect("ADMIN_TOTP_SECRET tidak memenuhi panjang minimal TOTP (minimal 16 byte / 26 karakter Base32)");

    let trust_proxy = matches!(
        env::var("TRUST_PROXY")
            .unwrap_or_default()
            .trim()
            .to_lowercase()
            .as_str(),
        "1" | "true" | "yes"
    );

    println!("Menghubungkan server Rust ke Supabase PostgreSQL...");
    let pool = db::init_pool(&database_url)
        .await
        .expect("Gagal terhubung ke Supabase PostgreSQL. Periksa DATABASE_URL di server/.env");
    println!("Terhubung ke Supabase PostgreSQL!");

    let state = AppState {
        db: pool,
        jwt_secret,
        admin_email,
        admin_password,
        admin_totp,
        auth_limiter: AuthRateLimiter::new(),
        last_totp_step: Arc::new(Mutex::new(None)),
        trust_proxy,
    };

    let cors = build_cors_layer();

    let app = Router::new()
        .route("/api/health", get(|| async { Json(json!({ "status": "ok" })) }))
        .route("/api/auth/login", post(auth::login_handler))
        .route("/api/auth/verify-code", post(auth::verify_code_handler))
        .route("/api/auth/me", get(auth::me_handler))
        .route(
            "/api/animations",
            get(handlers::list_animations).post(handlers::create_animation),
        )
        .route("/api/animations/import", post(handlers::import_animations))
        .route("/api/animations/seed", post(handlers::seed_animations))
        .route(
            "/api/animations/:id",
            put(handlers::update_animation).delete(handlers::delete_animation),
        )
        .layer(DefaultBodyLimit::max(MAX_REQUEST_BODY_BYTES))
        .layer(middleware::from_fn(security_headers_middleware))
        .layer(cors)
        .with_state(state);

    let listener = tokio::net::TcpListener::bind(&server_addr)
        .await
        .expect("Gagal membuka port server");
    println!("RazorHook Rust API aktif di http://{server_addr}");

    axum::serve(
        listener,
        app.into_make_service_with_connect_info::<SocketAddr>(),
    )
    .await
    .unwrap();
}