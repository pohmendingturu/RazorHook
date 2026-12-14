use axum::{
    extract::{Path, State},
    http::StatusCode,
    Json,
};
use serde_json::{json, Value};

use crate::{
    auth::AdminAuth,
    models::{AnimationItem, AnimationRow, AppState, BulkItemsRequest},
};

type ApiError = (StatusCode, Json<Value>);

fn db_err(err: sqlx::Error) -> ApiError {
    eprintln!("Database error: {err:?}");
    (
        StatusCode::INTERNAL_SERVER_ERROR,
        Json(json!({ "error": "Terjadi kesalahan pada database PostgreSQL." })),
    )
}

pub async fn list_animations(
    _auth: AdminAuth,
    State(state): State<AppState>,
) -> Result<Json<Vec<AnimationItem>>, ApiError> {
    let rows = sqlx::query_as::<_, AnimationRow>(
        r#"
        SELECT id, title, category, is_new, dependencies, description, usage_code, props_table, component_code, css_code, preview_html, created_at, updated_at
        FROM animations
        ORDER BY created_at DESC
        "#,
    )
    .fetch_all(&state.db)
    .await
    .map_err(db_err)?;

    Ok(Json(rows.into_iter().map(AnimationItem::from).collect()))
}

pub async fn create_animation(
    _auth: AdminAuth,
    State(state): State<AppState>,
    Json(payload): Json<AnimationItem>,
) -> Result<(StatusCode, Json<AnimationItem>), ApiError> {
    let clean_title = payload.title.trim();
    if clean_title.is_empty() {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(json!({ "error": "Judul animasi tidak boleh kosong." })),
        ));
    }

    let clean_category = if payload.category.trim().is_empty() {
        "Components".to_string()
    } else {
        payload.category.trim().to_string()
    };

    let row = sqlx::query_as::<_, AnimationRow>(
        r#"
        INSERT INTO animations (
          id, title, category, is_new, dependencies, description, usage_code, props_table, component_code, css_code, preview_html
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
        ON CONFLICT (id) DO UPDATE SET
          title = EXCLUDED.title,
          category = EXCLUDED.category,
          is_new = EXCLUDED.is_new,
          dependencies = EXCLUDED.dependencies,
          description = EXCLUDED.description,
          usage_code = EXCLUDED.usage_code,
          props_table = EXCLUDED.props_table,
          component_code = EXCLUDED.component_code,
          css_code = EXCLUDED.css_code,
          preview_html = EXCLUDED.preview_html,
          updated_at = NOW()
        RETURNING id, title, category, is_new, dependencies, description, usage_code, props_table, component_code, css_code, preview_html, created_at, updated_at
        "#,
    )
    .bind(&payload.id)
    .bind(clean_title)
    .bind(&clean_category)
    .bind(payload.is_new)
    .bind(payload.dependencies.trim())
    .bind(payload.description.trim())
    .bind(payload.usage_code.trim())
    .bind(payload.props_table.trim())
    .bind(&payload.component_code)
    .bind(&payload.css_code)
    .bind(&payload.preview_html)
    .fetch_one(&state.db)
    .await
    .map_err(db_err)?;

    Ok((StatusCode::CREATED, Json(AnimationItem::from(row))))
}

pub async fn update_animation(
    _auth: AdminAuth,
    State(state): State<AppState>,
    Path(id): Path<String>,
    Json(payload): Json<AnimationItem>,
) -> Result<Json<AnimationItem>, ApiError> {
    let clean_title = payload.title.trim();
    if clean_title.is_empty() {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(json!({ "error": "Judul animasi tidak boleh kosong." })),
        ));
    }

    let clean_category = if payload.category.trim().is_empty() {
        "Components".to_string()
    } else {
        payload.category.trim().to_string()
    };

    let row = sqlx::query_as::<_, AnimationRow>(
        r#"
        UPDATE animations
        SET title = $2,
            category = $3,
            is_new = $4,
            dependencies = $5,
            description = $6,
            usage_code = $7,
            props_table = $8,
            component_code = $9,
            css_code = $10,
            preview_html = $11,
            updated_at = NOW()
        WHERE id = $1
        RETURNING id, title, category, is_new, dependencies, description, usage_code, props_table, component_code, css_code, preview_html, created_at, updated_at
        "#,
    )
    .bind(&id)
    .bind(clean_title)
    .bind(&clean_category)
    .bind(payload.is_new)
    .bind(payload.dependencies.trim())
    .bind(payload.description.trim())
    .bind(payload.usage_code.trim())
    .bind(payload.props_table.trim())
    .bind(&payload.component_code)
    .bind(&payload.css_code)
    .bind(&payload.preview_html)
    .fetch_optional(&state.db)
    .await
    .map_err(db_err)?;

    match row {
        Some(updated) => Ok(Json(AnimationItem::from(updated))),
        None => Err((
            StatusCode::NOT_FOUND,
            Json(json!({ "error": "Komponen tidak ditemukan di database." })),
        )),
    }
}

pub async fn delete_animation(
    _auth: AdminAuth,
    State(state): State<AppState>,
    Path(id): Path<String>,
) -> Result<Json<Value>, ApiError> {
    sqlx::query("DELETE FROM animations WHERE id = $1")
        .bind(&id)
        .execute(&state.db)
        .await
        .map_err(db_err)?;

    Ok(Json(json!({ "deleted": true, "id": id })))
}

pub async fn import_animations(
    _auth: AdminAuth,
    State(state): State<AppState>,
    Json(payload): Json<BulkItemsRequest>,
) -> Result<Json<Vec<AnimationItem>>, ApiError> {
    let mut tx = state.db.begin().await.map_err(db_err)?;

    for item in payload.items.into_iter().rev() {
        let clean_title = item.title.trim();
        if clean_title.is_empty() {
            continue;
        }
        let clean_category = if item.category.trim().is_empty() {
            "Components"
        } else {
            item.category.trim()
        };

        sqlx::query(
            r#"
            INSERT INTO animations (
              id, title, category, is_new, dependencies, description, usage_code, props_table, component_code, css_code, preview_html
            )
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
            ON CONFLICT (id) DO UPDATE SET
              title = EXCLUDED.title,
              category = EXCLUDED.category,
              is_new = EXCLUDED.is_new,
              dependencies = EXCLUDED.dependencies,
              description = EXCLUDED.description,
              usage_code = EXCLUDED.usage_code,
              props_table = EXCLUDED.props_table,
              component_code = EXCLUDED.component_code,
              css_code = EXCLUDED.css_code,
              preview_html = EXCLUDED.preview_html,
              updated_at = NOW()
            "#,
        )
        .bind(&item.id)
        .bind(clean_title)
        .bind(clean_category)
        .bind(item.is_new)
        .bind(item.dependencies.trim())
        .bind(item.description.trim())
        .bind(item.usage_code.trim())
        .bind(item.props_table.trim())
        .bind(&item.component_code)
        .bind(&item.css_code)
        .bind(&item.preview_html)
        .execute(&mut *tx)
        .await
        .map_err(db_err)?;
    }

    tx.commit().await.map_err(db_err)?;

    let rows = sqlx::query_as::<_, AnimationRow>(
        r#"
        SELECT id, title, category, is_new, dependencies, description, usage_code, props_table, component_code, css_code, preview_html, created_at, updated_at
        FROM animations
        ORDER BY created_at DESC
        "#,
    )
    .fetch_all(&state.db)
    .await
    .map_err(db_err)?;

    Ok(Json(rows.into_iter().map(AnimationItem::from).collect()))
}

pub async fn seed_animations(
    auth: AdminAuth,
    State(state): State<AppState>,
    Json(payload): Json<BulkItemsRequest>,
) -> Result<Json<Vec<AnimationItem>>, ApiError> {
    let existing_count: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM animations")
        .fetch_one(&state.db)
        .await
        .map_err(db_err)?;

    if existing_count > 0 {
        return list_animations(auth, State(state)).await;
    }

    import_animations(auth, State(state), Json(payload)).await
}