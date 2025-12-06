use std::collections::HashSet;
#[cfg(target_os = "windows")]
use std::process::Command;

use crate::{
    models::{SecurityFinding, SecurityPosture, StartupEntry},
    startup::list_startup_items,
    state::now_ts,
    utils::default_temp_roots,
};

pub fn evaluate_security(state: std::sync::Arc<crate::state::SharedState>) -> SecurityPosture {
    let mut posture = SecurityPosture::default();
    let mut score: i32 = 100;
    posture.startup_flags = suspicious_startup_entries(state.clone());
    if !posture.startup_flags.is_empty() {
        score -= 10;
    }

    #[cfg(target_os = "macos")]
    {
        posture.gatekeeper_enabled = crate::platform::macos::gatekeeper_enabled();
        posture.firewall_enabled = crate::platform::macos::firewall_enabled();
    }

    posture.defender_enabled = check_defender();
    if posture.firewall_enabled.is_none() {
        posture.firewall_enabled = check_windows_firewall();
    }

    if posture.gatekeeper_enabled == Some(false) || posture.defender_enabled == Some(false) {
        score -= 25;
        posture.suspicious.push(SecurityFinding {
            level: "high".into(),
            message: "Real-time protection appears disabled".into(),
            path: None,
        });
    }
    if posture.firewall_enabled == Some(false) {
        score -= 15;
        posture.suspicious.push(SecurityFinding {
            level: "medium".into(),
            message: "Firewall is turned off".into(),
            path: None,
        });
    }

    let temp_execs = find_temp_executables();
    if !temp_execs.is_empty() {
        score -= 10;
        posture
            .suspicious
            .extend(temp_execs.into_iter().map(|p| SecurityFinding {
                level: "medium".into(),
                message: "Executable found in temp/cache area".into(),
                path: Some(p),
            }));
    }

    posture.score = score.max(0) as u8;
    posture.checked_at = Some(now_ts());
    state.write().set_security(posture.clone());
    posture
}

fn suspicious_startup_entries(state: std::sync::Arc<crate::state::SharedState>) -> Vec<StartupEntry> {
    let suspicious_keywords: HashSet<&str> =
        ["update", "patch", "helper", "agent", "temp"].into_iter().collect();
    let mut flagged = Vec::new();
    for entry in list_startup_items(state.clone()) {
        let name_lower = entry.name.to_lowercase();
        if suspicious_keywords
            .iter()
            .any(|k| name_lower.contains(k) && name_lower.len() < 30)
        {
            flagged.push(entry);
        }
    }
    flagged
}

fn find_temp_executables() -> Vec<String> {
    let mut suspicious = Vec::new();
    let exts = ["exe", "bat", "cmd", "sh", "dmg", "pkg"];
    for root in default_temp_roots().iter().filter(|p| p.exists()) {
        if let Ok(entries) = std::fs::read_dir(root) {
            for entry in entries.flatten() {
                let path = entry.path();
                if path.is_file() {
                    if let Some(ext) = path.extension().and_then(|s| s.to_str()) {
                        if exts.contains(&ext.to_lowercase().as_str()) {
                            suspicious.push(path.to_string_lossy().to_string());
                        }
                    }
                }
            }
        }
    }
    suspicious
}

#[cfg(target_os = "windows")]
fn check_defender() -> Option<bool> {
    Command::new("powershell")
        .args([
            "-Command",
            "(Get-MpComputerStatus).RealTimeProtectionEnabled",
        ])
        .output()
        .ok()
        .and_then(|o| String::from_utf8(o.stdout).ok())
        .map(|s| s.trim() == "True")
}

#[cfg(target_os = "windows")]
fn check_windows_firewall() -> Option<bool> {
    Command::new("powershell")
        .args([
            "-Command",
            "(Get-NetFirewallProfile -PolicyStore ActiveStore | Where {$_.Enabled -eq 1}).Count -gt 0",
        ])
        .output()
        .ok()
        .and_then(|o| String::from_utf8(o.stdout).ok())
        .map(|s| s.trim() == "True")
}

#[cfg(not(target_os = "windows"))]
fn check_defender() -> Option<bool> {
    None
}

#[cfg(not(target_os = "windows"))]
fn check_windows_firewall() -> Option<bool> {
    None
}
