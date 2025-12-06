use std::sync::Arc;

#[allow(unused_imports)]
use anyhow::{anyhow, Result};

use crate::{
    models::{StartupEntry, StartupToggleRequest},
    platform,
    state::SharedState,
};

pub fn list_startup_items(state: Arc<SharedState>) -> Vec<StartupEntry> {
    let _ = &state;
    let mut items = Vec::new();
    #[cfg(target_os = "macos")]
    {
        items.extend(platform::macos::list_startup_entries());
    }
    #[cfg(target_os = "windows")]
    {
        items.extend(platform::windows::run_key_entries());
        items.extend(platform::windows::startup_folder_entries());
        let disabled = state.read();
        for entry in disabled.disabled_startup.values() {
            let mut clone = entry.clone();
            clone.enabled = false;
            items.push(clone);
        }
    }
    items
}

pub fn toggle_startup(req: StartupToggleRequest, state: Arc<SharedState>) -> Result<StartupEntry> {
    let _ = &state;
    #[cfg(target_os = "macos")]
    {
        let path = std::path::PathBuf::from(&req.path);
        return platform::macos::toggle_launch_agent(&path, req.enable);
    }

    #[cfg(target_os = "windows")]
    {
        let mut guard = state.write();
        // Prefer RunKey first
        if req.path.is_empty() && req.name.is_empty() {
            return Err(anyhow!("Missing startup identifier"));
        }
        if req.enable {
            if let Some(entry) = guard.disabled_startup.remove(&req.name) {
                if entry.kind == "RunKey" {
                    platform::windows::set_run_key(&entry.name, &entry.path)?;
                    return Ok(StartupEntry { enabled: true, ..entry });
                }
            }
            if req.path.ends_with(".disabled") {
                let result = platform::windows::toggle_startup_shortcut(
                    std::path::Path::new(&req.path),
                    true,
                )?;
                return Ok(result);
            }
            // fallback: set run key using provided path
            platform::windows::set_run_key(&req.name, &req.path)?;
            return Ok(StartupEntry {
                name: req.name,
                path: req.path,
                enabled: true,
                kind: "RunKey".into(),
                notes: None,
            });
        } else {
            if req.path.ends_with(".lnk") || req.path.ends_with(".disabled") {
                let result = platform::windows::toggle_startup_shortcut(
                    std::path::Path::new(&req.path),
                    false,
                )?;
                guard
                    .disabled_startup
                    .insert(result.name.clone(), result.clone());
                return Ok(result);
            }
            platform::windows::remove_run_key(&req.name)?;
            guard.disabled_startup.insert(
                req.name.clone(),
                StartupEntry {
                    name: req.name.clone(),
                    path: req.path.clone(),
                    enabled: false,
                    kind: "RunKey".into(),
                    notes: Some("Temporarily disabled via MintSprint".into()),
                },
            );
            return Ok(StartupEntry {
                name: req.name,
                path: req.path,
                enabled: false,
                kind: "RunKey".into(),
                notes: Some("Temporarily disabled via MintSprint".into()),
            });
        }
    }

    #[cfg(not(any(target_os = "macos", target_os = "windows")))]
    {
        let _ = req;
        Err(anyhow!("Startup management not supported on this platform"))
    }
}
