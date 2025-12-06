use serde::{Deserialize, Serialize};

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct TempCandidate {
    pub path: String,
    pub size: u64,
    pub last_modified: Option<i64>,
}

#[derive(Debug, Serialize, Deserialize, Clone, Default)]
pub struct TempSummary {
    pub total_size: u64,
    pub items: Vec<TempCandidate>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct CleanRequest {
    pub paths: Vec<String>,
}

#[derive(Debug, Serialize, Deserialize, Clone, Default)]
pub struct CleanResult {
    pub removed: Vec<String>,
    pub freed_bytes: u64,
    pub skipped: Vec<String>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct BigFileScanConfig {
    pub roots: Vec<String>,
    pub min_size: u64,
    pub min_age_days: Option<u64>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct BigFileInfo {
    pub path: String,
    pub size: u64,
    pub last_modified: Option<i64>,
    pub last_accessed: Option<i64>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct ProcessUsage {
    pub pid: i32,
    pub name: String,
    pub cpu: f32,
    pub memory: u64,
    pub read_bytes: u64,
    pub write_bytes: u64,
    pub timestamp: i64,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct ResourcePoint {
    pub timestamp: i64,
    pub cpu: f32,
    pub memory: u64,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct SpikeInfo {
    pub kind: String,
    pub value: f32,
    pub process: Option<ProcessUsage>,
    pub timestamp: i64,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct ThermalStatus {
    pub hot: bool,
    pub reason: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct ResourceSnapshot {
    pub overall_cpu: f32,
    pub overall_memory: u64,
    pub total_memory: u64,
    pub processes: Vec<ProcessUsage>,
    pub history: Vec<ResourcePoint>,
    pub last_hog: Option<ProcessUsage>,
    pub spikes: Vec<SpikeInfo>,
    pub thermal: Option<ThermalStatus>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct Suggestion {
    pub id: String,
    pub title: String,
    pub detail: String,
    pub severity: String,
    pub target: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct StartupEntry {
    pub name: String,
    pub path: String,
    pub enabled: bool,
    pub kind: String,
    pub notes: Option<String>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct StartupToggleRequest {
    pub name: String,
    pub path: String,
    pub enable: bool,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct SecurityFinding {
    pub level: String,
    pub message: String,
    pub path: Option<String>,
}

#[derive(Debug, Serialize, Deserialize, Clone, Default)]
pub struct SecurityPosture {
    pub score: u8,
    pub defender_enabled: Option<bool>,
    pub gatekeeper_enabled: Option<bool>,
    pub firewall_enabled: Option<bool>,
    pub suspicious: Vec<SecurityFinding>,
    pub startup_flags: Vec<StartupEntry>,
    pub checked_at: Option<i64>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct DevArtifact {
    pub project_root: String,
    pub path: String,
    pub size: u64,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct SettingsProfile {
    pub temp_max_gb: f64,
    pub big_file_min_size_mb: u64,
    pub big_file_min_age_days: u64,
    pub monitor_interval_secs: u64,
    pub spike_cpu_percent: f32,
    pub spike_memory_gb: f32,
    pub background_scans: bool,
    pub tray_enabled: bool,
    pub check_updates_on_launch: bool,
}

impl Default for SettingsProfile {
    fn default() -> Self {
        Self {
            temp_max_gb: 4.0,
            big_file_min_size_mb: 250,
            big_file_min_age_days: 45,
            monitor_interval_secs: 5,
            spike_cpu_percent: 85.0,
            spike_memory_gb: 4.0,
            background_scans: true,
            tray_enabled: true,
            check_updates_on_launch: true,
        }
    }
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct HealthReport {
    pub generated_at: i64,
    pub spikes: Vec<SpikeInfo>,
    pub big_files: Vec<BigFileInfo>,
    pub temp_summary: TempSummary,
    pub security: SecurityPosture,
    pub suggestions: Vec<Suggestion>,
}
