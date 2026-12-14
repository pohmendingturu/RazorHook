use sqlx::{
    postgres::{PgConnectOptions, PgPoolOptions},
    PgPool,
};
use std::str::FromStr;

pub async fn init_pool(database_url: &str) -> Result<PgPool, sqlx::Error> {
    let connect_options = PgConnectOptions::from_str(database_url)?
        .statement_cache_capacity(0);

    let pool = PgPoolOptions::new()
        .max_connections(5)
        .connect_with(connect_options)
        .await?;

    sqlx::query(
        r#"
        CREATE TABLE IF NOT EXISTS animations (
          id TEXT PRIMARY KEY,
          title TEXT NOT NULL,
          category TEXT NOT NULL,
          is_new BOOLEAN NOT NULL DEFAULT TRUE,
          dependencies TEXT NOT NULL DEFAULT '',
          description TEXT NOT NULL DEFAULT '',
          usage_code TEXT NOT NULL DEFAULT '',
          props_table TEXT NOT NULL DEFAULT '',
          component_code TEXT NOT NULL DEFAULT '',
          css_code TEXT NOT NULL DEFAULT '',
          preview_html TEXT NOT NULL DEFAULT '',
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
        "#,
    )
    .execute(&pool)
    .await?;

    sqlx::query(
        r#"
        ALTER TABLE animations
        ADD COLUMN IF NOT EXISTS description TEXT NOT NULL DEFAULT '',
        ADD COLUMN IF NOT EXISTS usage_code TEXT NOT NULL DEFAULT '',
        ADD COLUMN IF NOT EXISTS props_table TEXT NOT NULL DEFAULT ''
        "#,
    )
    .execute(&pool)
    .await?;

    Ok(pool)
}