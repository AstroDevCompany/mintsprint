use std::{env, fs, path::Path, path::PathBuf};

use anyhow::{anyhow, Result};
use winreg::{enums::*, types::FromRegValue, RegKey};

use crate::models::StartupEntry;

pub fn run_key_entries() -> Vec<StartupEntry> {
    let hkcu = RegKey::predef(HKEY_CURRENT_USER);
    let run_key = hkcu
        .open_subkey("SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Run")
        .ok();
    let mut entries = Vec::new();
    if let Some(key) = run_key {
        for item in key.enum_values().flatten() {
            let name = item.0;
            if let Ok(val) = String::from_reg_value(&item.1) {
                entries.push(StartupEntry {
                    name: name.clone(),
                    path: val,
                    enabled: true,
                    kind: "RunKey".into(),
                    notes: None,
                });
            }
        }
    }
    entries
}

pub fn set_run_key(name: &str, value: &str) -> Result<()> {
    let hkcu = RegKey::predef(HKEY_CURRENT_USER);
    let (key, _) = hkcu.create_subkey("SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Run")?;
    key.set_value(name, &value)?;
    Ok(())
}

pub fn remove_run_key(name: &str) -> Result<()> {
    let hkcu = RegKey::predef(HKEY_CURRENT_USER);
    let (key, _) = hkcu.create_subkey("SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Run")?;
    key.delete_value(name).or_else(|e| {
        if e.kind() == std::io::ErrorKind::NotFound {
            Ok(())
        } else {
            Err(e)
        }
    })?;
    Ok(())
}

pub fn startup_folder_entries() -> Vec<StartupEntry> {
    let mut entries = Vec::new();
    if let Ok(app_data) = env::var("APPDATA") {
        let folder = PathBuf::from(app_data)
            .join("Microsoft")
            .join("Windows")
            .join("Start Menu")
            .join("Programs")
            .join("Startup");
        if let Ok(read_dir) = fs::read_dir(&folder) {
            for item in read_dir.flatten() {
                let path = item.path();
                let name = path
                    .file_stem()
                    .and_then(|s| s.to_str())
                    .unwrap_or("startup")
                    .to_string();
                let enabled = path.extension().and_then(|s| s.to_str()) != Some("disabled");
                entries.push(StartupEntry {
                    name,
                    path: path.to_string_lossy().to_string(),
                    enabled,
                    kind: "StartupFolder".into(),
                    notes: None,
                });
            }
        }
    }
    entries
}

pub fn toggle_startup_shortcut(path: &Path, enable: bool) -> Result<StartupEntry> {
    let canonical = path
        .canonicalize()
        .map_err(|e| anyhow!("Invalid path {:?}: {}", path, e))?;
    let file_name = canonical
        .file_name()
        .ok_or_else(|| anyhow!("Missing filename"))?
        .to_os_string();
    let parent = canonical
        .parent()
        .ok_or_else(|| anyhow!("Missing parent folder"))?;
    let dest = if enable {
        let clean_name = file_name
            .to_string_lossy()
            .replace(".disabled", "")
            .to_string();
        parent.join(clean_name)
    } else {
        let mut new_name = file_name.to_string_lossy().to_string();
        if !new_name.ends_with(".disabled") {
            new_name.push_str(".disabled");
        }
        parent.join(new_name)
    };
    fs::rename(&canonical, &dest)?;
    Ok(StartupEntry {
        name: dest
            .file_stem()
            .and_then(|s| s.to_str())
            .unwrap_or_default()
            .to_string(),
        path: dest.to_string_lossy().to_string(),
        enabled: enable,
        kind: "StartupFolder".into(),
        notes: None,
    })
}
