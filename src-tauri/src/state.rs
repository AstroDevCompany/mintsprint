use std::{
    collections::{HashMap, VecDeque},
    path::PathBuf,
};

use anyhow::Result;
use chrono::Utc;
use directories::ProjectDirs;
use parking_lot::RwLock;

use crate::models::{
    BigFileInfo, ProcessUsage, ResourcePoint, SecurityPosture, SettingsProfile, SpikeInfo,
    StartupEntry, TempSummary,
};

pub type SharedState = RwLock<AppState>;

#[derive(Debug)]
pub struct AppState {
    pub profile: SettingsProfile,
    pub history: VecDeque<ResourcePoint>,
    pub spikes: Vec<SpikeInfo>,
    pub last_hog: Option<ProcessUsage>,
    pub last_temp: TempSummary,
    pub last_big_files: Vec<BigFileInfo>,
    pub last_processes: Vec<ProcessUsage>,
    pub total_memory: u64,
    #[cfg_attr(not(target_os = "windows"), allow(dead_code))]
    pub disabled_startup: HashMap<String, StartupEntry>,
    pub profile_path: PathBuf,
    pub last_security: Option<SecurityPosture>,
}

impl AppState {
    pub fn new() -> Self {
        let dirs = ProjectDirs::from("com", "MintFlow", "MintSprint")
            .map(|d| d.config_dir().to_path_buf())
            .unwrap_or_else(|| PathBuf::from("."));
        let profile_path = dirs.join("profile.json");
        let profile = load_profile(&profile_path).unwrap_or_default();

        Self {
            profile,
            history: VecDeque::with_capacity(720), // up to 60m @5s
            spikes: Vec::new(),
            last_hog: None,
            last_temp: TempSummary::default(),
            last_big_files: Vec::new(),
            last_processes: Vec::new(),
            total_memory: 0,
            disabled_startup: HashMap::new(),
            profile_path,
            last_security: None,
        }
    }

    pub fn save_profile(&self) -> Result<()> {
        if let Some(parent) = self.profile_path.parent() {
            std::fs::create_dir_all(parent)?;
        }
        let payload = serde_json::to_vec_pretty(&self.profile)?;
        std::fs::write(&self.profile_path, payload)?;
        Ok(())
    }

    pub fn record_history(&mut self, point: ResourcePoint, window: usize) {
        if self.history.len() >= window {
            self.history.pop_front();
        }
        self.history.push_back(point);
    }

    pub fn remember_spike(&mut self, spike: SpikeInfo, max: usize) {
        self.spikes.push(spike);
        if self.spikes.len() > max {
            self.spikes.remove(0);
        }
    }

    pub fn update_last_hog(&mut self, hog: ProcessUsage) {
        self.last_hog = Some(hog);
    }

    pub fn set_processes(&mut self, processes: Vec<ProcessUsage>) {
        self.last_processes = processes;
    }

    pub fn set_total_memory(&mut self, total: u64) {
        self.total_memory = total;
    }

    pub fn set_security(&mut self, posture: SecurityPosture) {
        self.last_security = Some(posture);
    }
}

fn load_profile(path: &PathBuf) -> Result<SettingsProfile> {
    if path.exists() {
        let data = std::fs::read(path)?;
        let profile: SettingsProfile = serde_json::from_slice(&data)?;
        Ok(profile)
    } else {
        Ok(SettingsProfile::default())
    }
}

pub fn now_ts() -> i64 {
    Utc::now().timestamp()
}
