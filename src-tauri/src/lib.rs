mod fs_ops;
mod models;
mod monitor;
mod platform;
mod profile;
mod security;
mod startup;
mod state;
mod suggestions;
mod utils;

use std::{sync::Arc, time::Duration};
use tokio::time::sleep;

use fs_ops::{
    clean_dev_artifacts, collect_temp_candidates, delete_temp_items, scan_big_files,
    scan_dev_artifacts,
};
use monitor::{snapshot_from_state, start_monitor};
use models::{
    BigFileInfo, BigFileScanConfig, CleanRequest, CleanResult, DevArtifact, HealthReport,
    ResourceSnapshot, SecurityPosture, SettingsProfile, Suggestion, TempSummary,
};
use profile::{export_profile, import_profile, update_profile};
use security::evaluate_security;
use startup::{list_startup_items, toggle_startup};
use state::{now_ts, AppState, SharedState};
use suggestions::build_suggestions;
use tauri::{Manager, State};

type ManagedState = Arc<SharedState>;

#[tauri::command]
async fn list_temp(state: State<'_, ManagedState>) -> Result<TempSummary, String> {
    let inner = state.inner().clone();
    tauri::async_runtime::spawn_blocking(move || {
        let summary = collect_temp_candidates()?;
        inner.write().last_temp = summary.clone();
        Ok::<TempSummary, anyhow::Error>(summary)
    })
    .await
    .map_err(|e| e.to_string())?
    .map_err(|e| e.to_string())
}

#[tauri::command]
async fn clean_temp(req: CleanRequest, _state: State<'_, ManagedState>) -> Result<CleanResult, String> {
    tauri::async_runtime::spawn_blocking(move || delete_temp_items(req))
        .await
        .map_err(|e| e.to_string())?
        .map_err(|e| e.to_string())
}

#[tauri::command]
async fn big_file_scan(
    cfg: BigFileScanConfig,
    state: State<'_, ManagedState>,
) -> Result<Vec<BigFileInfo>, String> {
    let inner = state.inner().clone();
    tauri::async_runtime::spawn_blocking(move || {
        let results = scan_big_files(cfg)?;
        inner.write().last_big_files = results.clone();
        Ok::<Vec<BigFileInfo>, anyhow::Error>(results)
    })
    .await
    .map_err(|e| e.to_string())?
    .map_err(|e| e.to_string())
}

#[tauri::command]
async fn dev_artifacts() -> Result<Vec<DevArtifact>, String> {
    tauri::async_runtime::spawn_blocking(move || scan_dev_artifacts())
        .await
        .map_err(|e| e.to_string())?
        .map_err(|e| e.to_string())
}

#[tauri::command]
async fn clean_dev(req: CleanRequest) -> Result<CleanResult, String> {
    tauri::async_runtime::spawn_blocking(move || clean_dev_artifacts(req))
        .await
        .map_err(|e| e.to_string())?
        .map_err(|e| e.to_string())
}

#[tauri::command]
async fn resource_snapshot(state: State<'_, ManagedState>) -> Result<ResourceSnapshot, String> {
    let snapshot = snapshot_from_state(state.inner().clone());
    Ok(snapshot)
}

#[tauri::command]
async fn security_posture(state: State<'_, ManagedState>) -> Result<SecurityPosture, String> {
    Ok(evaluate_security(state.inner().clone()))
}

#[tauri::command]
async fn startup_items(state: State<'_, ManagedState>) -> Result<Vec<models::StartupEntry>, String> {
    Ok(list_startup_items(state.inner().clone()))
}

#[tauri::command]
async fn toggle_startup_entry(
    req: models::StartupToggleRequest,
    state: State<'_, ManagedState>,
) -> Result<models::StartupEntry, String> {
    toggle_startup(req, state.inner().clone()).map_err(|e| e.to_string())
}

#[tauri::command]
async fn optimizations(state: State<'_, ManagedState>) -> Result<Vec<Suggestion>, String> {
    Ok(build_suggestions(state.inner().clone()))
}

#[tauri::command]
async fn export_settings(state: State<'_, ManagedState>) -> Result<String, String> {
    export_profile(state.inner().clone()).map_err(|e| e.to_string())
}

#[tauri::command]
async fn import_settings(path: String, state: State<'_, ManagedState>) -> Result<SettingsProfile, String> {
    import_profile(path, state.inner().clone()).map_err(|e| e.to_string())
}

#[tauri::command]
async fn update_settings(profile: SettingsProfile, state: State<'_, ManagedState>) -> Result<SettingsProfile, String> {
    update_profile(profile, state.inner().clone()).map_err(|e| e.to_string())
}

#[tauri::command]
async fn set_background_scans(enable: bool, state: State<'_, ManagedState>) -> Result<SettingsProfile, String> {
    let mut guard = state.inner().write();
    guard.profile.background_scans = enable;
    guard.save_profile().map_err(|e| e.to_string())?;
    Ok(guard.profile.clone())
}

#[tauri::command]
async fn set_tray_enabled(enable: bool, state: State<'_, ManagedState>) -> Result<SettingsProfile, String> {
    let mut guard = state.inner().write();
    guard.profile.tray_enabled = enable;
    guard.save_profile().map_err(|e| e.to_string())?;
    Ok(guard.profile.clone())
}

#[tauri::command]
async fn make_health_report(state: State<'_, ManagedState>) -> Result<HealthReport, String> {
    let posture = evaluate_security(state.inner().clone());
    let suggestions = build_suggestions(state.inner().clone());
    let spikes = state.read().spikes.clone();
    let temp = state.read().last_temp.clone();
    let big_files = state.read().last_big_files.clone();
    let report = HealthReport {
        generated_at: now_ts(),
        spikes,
        big_files,
        temp_summary: temp,
        security: posture,
        suggestions,
    };
    Ok(report)
}

#[tauri::command]
async fn current_settings(state: State<'_, ManagedState>) -> Result<SettingsProfile, String> {
    Ok(state.read().profile.clone())
}

fn init_state() -> ManagedState {
    Arc::new(SharedState::new(AppState::new()))
}

fn start_background(state: ManagedState) {
    start_monitor(state.clone());
    let background_state = state.clone();
    tauri::async_runtime::spawn(async move {
        loop {
            {
                if !background_state.read().profile.background_scans {
                    sleep(Duration::from_secs(600)).await;
                    continue;
                }
            }
            let cfg = BigFileScanConfig {
                roots: vec![crate::utils::home_dir().to_string_lossy().to_string()],
                min_size: 300 * 1024 * 1024,
                min_age_days: Some(30),
            };
            if let Ok(files) = scan_big_files(cfg) {
                background_state.write().last_big_files = files;
            }
            let security = evaluate_security(background_state.clone());
            background_state.write().set_security(security);
            sleep(Duration::from_secs(1800)).await;
        }
    });
}

fn setup_tray(app: &tauri::AppHandle, state: ManagedState) -> tauri::Result<()> {
    if !state.read().profile.tray_enabled {
        return Ok(());
    }
    let mut builder = tauri::tray::TrayIconBuilder::new()
        .tooltip("MintSprint running in background")
        .on_tray_icon_event(|tray, event| {
            if let tauri::tray::TrayIconEvent::Click { button, .. } = event {
                if let tauri::tray::MouseButton::Left = button {
                    if let Some(main) = tray.app_handle().get_webview_window("main") {
                        let _ = main.show();
                        let _ = main.set_focus();
                    }
                }
            }
        });
    if let Some(icon) = app.default_window_icon().cloned() {
        builder = builder.icon(icon);
    }
    let _ = builder.build(app)?;
    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let managed_state = init_state();
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .manage(managed_state.clone())
        .on_window_event({
            let state = managed_state.clone();
            move |window, event| {
                if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                    let profile = state.read().profile.clone();
                    if profile.background_scans && profile.tray_enabled {
                        api.prevent_close();
                        let _ = window.hide();
                    }
                }
            }
        })
        .setup(|app| {
            let state = app.state::<ManagedState>().inner().clone();
            start_background(state.clone());
            let handle = app.handle();
            let _ = setup_tray(&handle, state);
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            list_temp,
            clean_temp,
            big_file_scan,
            resource_snapshot,
            security_posture,
            startup_items,
            toggle_startup_entry,
            optimizations,
            dev_artifacts,
            clean_dev,
            export_settings,
            import_settings,
            update_settings,
            current_settings,
            set_background_scans,
            set_tray_enabled,
            make_health_report
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
