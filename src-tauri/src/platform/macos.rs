use std::{
    fs,
    path::{Path, PathBuf},
    process::Command,
};

use anyhow::{anyhow, Result};

use crate::{models::StartupEntry, utils::home_dir};

fn launch_agents_dir() -> PathBuf {
    home_dir().join("Library/LaunchAgents")
}

fn launch_agents_disabled_dir() -> PathBuf {
    home_dir().join("Library/LaunchAgents.disabled")
}

pub fn list_startup_entries() -> Vec<StartupEntry> {
    let mut entries = Vec::new();
    entries.extend(read_launch_agents(&launch_agents_dir(), true));
    entries.extend(read_launch_agents(&launch_agents_disabled_dir(), false));
    entries
}

fn read_launch_agents(dir: &Path, enabled: bool) -> Vec<StartupEntry> {
    let mut items = Vec::new();
    if let Ok(entries) = fs::read_dir(dir) {
        for entry in entries.flatten() {
            let path = entry.path();
            if path.extension().and_then(|s| s.to_str()) == Some("plist") {
                let name = path
                    .file_stem()
                    .and_then(|s| s.to_str())
                    .unwrap_or("agent")
                    .to_string();
                items.push(StartupEntry {
                    name,
                    path: path.to_string_lossy().to_string(),
                    enabled,
                    kind: "LaunchAgent".into(),
                    notes: None,
                });
            }
        }
    }
    items
}

pub fn toggle_launch_agent(path: &Path, enable: bool) -> Result<StartupEntry> {
    let canonical = path
        .canonicalize()
        .map_err(|e| anyhow!("Invalid path {:?}: {}", path, e))?;
    let active_dir = launch_agents_dir();
    let disabled_dir = launch_agents_disabled_dir();
    fs::create_dir_all(&active_dir)?;
    fs::create_dir_all(&disabled_dir)?;

    let file_name = canonical
        .file_name()
        .ok_or_else(|| anyhow!("Missing filename"))?
        .to_os_string();

    let target_dir = if enable { active_dir.clone() } else { disabled_dir.clone() };

    if !canonical.starts_with(&target_dir)
        && !canonical.starts_with(if enable { &disabled_dir } else { &active_dir })
    {
        return Err(anyhow!("Refusing to toggle item outside LaunchAgents"));
    }

    let dest = target_dir.join(file_name);
    fs::rename(&canonical, &dest)?;
    Ok(StartupEntry {
        name: dest
            .file_stem()
            .and_then(|s| s.to_str())
            .unwrap_or_default()
            .to_string(),
        path: dest.to_string_lossy().to_string(),
        enabled: enable,
        kind: "LaunchAgent".into(),
        notes: None,
    })
}

pub fn gatekeeper_enabled() -> Option<bool> {
    Command::new("spctl")
        .arg("--status")
        .output()
        .ok()
        .and_then(|o| String::from_utf8(o.stdout).ok())
        .map(|out| out.contains("assessments enabled"))
}

pub fn firewall_enabled() -> Option<bool> {
    Command::new("/usr/libexec/ApplicationFirewall/socketfilterfw")
        .arg("--getglobalstate")
        .output()
        .ok()
        .and_then(|o| String::from_utf8(o.stdout).ok())
        .map(|out| out.contains("enabled") || out.contains("State = 1"))
}
