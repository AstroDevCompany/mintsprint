use std::{fs, path::PathBuf, sync::Arc};

use anyhow::{anyhow, Result};

use crate::{
    models::SettingsProfile,
    state::SharedState,
};

pub fn export_profile(state: Arc<SharedState>) -> Result<String> {
    let guard = state.read();
    let profile = guard.profile.clone();
    let path = guard.profile_path.clone();
    drop(guard);
    persist_profile(&path, &profile)?;
    Ok(path.to_string_lossy().to_string())
}

pub fn import_profile(path: String, state: Arc<SharedState>) -> Result<SettingsProfile> {
    let path_buf = PathBuf::from(path);
    let bytes = fs::read(&path_buf)?;
    let profile: SettingsProfile = serde_json::from_slice(&bytes)?;
    validate_profile(&profile)?;
    let mut guard = state.write();
    guard.profile = profile.clone();
    guard.save_profile()?;
    Ok(profile)
}

pub fn update_profile(profile: SettingsProfile, state: Arc<SharedState>) -> Result<SettingsProfile> {
    validate_profile(&profile)?;
    {
        let mut guard = state.write();
        guard.profile = profile.clone();
        guard.save_profile()?;
    }
    Ok(profile)
}

fn persist_profile(path: &PathBuf, profile: &SettingsProfile) -> Result<()> {
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent)?;
    }
    let payload = serde_json::to_vec_pretty(profile)?;
    fs::write(path, payload)?;
    Ok(())
}

fn validate_profile(profile: &SettingsProfile) -> Result<()> {
    if profile.monitor_interval_secs < 2 || profile.monitor_interval_secs > 120 {
        return Err(anyhow!("monitor_interval_secs must be between 2 and 120"));
    }
    if profile.spike_cpu_percent < 10.0 || profile.spike_cpu_percent > 100.0 {
        return Err(anyhow!("spike_cpu_percent must be between 10 and 100"));
    }
    Ok(())
}
