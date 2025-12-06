export type TempCandidate = {
  path: string;
  size: number;
  last_modified?: number;
};

export type TempSummary = {
  total_size: number;
  items: TempCandidate[];
};

export type CleanResult = {
  removed: string[];
  skipped: string[];
  freed_bytes: number;
};

export type BigFileScanConfig = {
  roots: string[];
  min_size: number;
  min_age_days?: number;
};

export type BigFileInfo = {
  path: string;
  size: number;
  last_modified?: number;
  last_accessed?: number;
};

export type ProcessUsage = {
  pid: number;
  name: string;
  cpu: number;
  memory: number;
  read_bytes: number;
  write_bytes: number;
  timestamp: number;
};

export type ResourcePoint = {
  timestamp: number;
  cpu: number;
  memory: number;
};

export type SpikeInfo = {
  kind: string;
  value: number;
  process?: ProcessUsage;
  timestamp: number;
};

export type ThermalStatus = {
  hot: boolean;
  reason: string;
};

export type ResourceSnapshot = {
  overall_cpu: number;
  overall_memory: number;
  total_memory: number;
  processes: ProcessUsage[];
  history: ResourcePoint[];
  last_hog?: ProcessUsage;
  spikes: SpikeInfo[];
  thermal?: ThermalStatus;
};

export type Suggestion = {
  id: string;
  title: string;
  detail: string;
  severity: "low" | "medium" | "high";
  target: string;
};

export type StartupEntry = {
  name: string;
  path: string;
  enabled: boolean;
  kind: string;
  notes?: string;
};

export type StartupToggleRequest = {
  name: string;
  path: string;
  enable: boolean;
};

export type SecurityFinding = {
  level: string;
  message: string;
  path?: string;
};

export type SecurityPosture = {
  score: number;
  defender_enabled?: boolean;
  gatekeeper_enabled?: boolean;
  firewall_enabled?: boolean;
  suspicious: SecurityFinding[];
  startup_flags: StartupEntry[];
  checked_at?: number;
};

export type DevArtifact = {
  project_root: string;
  path: string;
  size: number;
};

export type SettingsProfile = {
  temp_max_gb: number;
  big_file_min_size_mb: number;
  big_file_min_age_days: number;
  monitor_interval_secs: number;
  spike_cpu_percent: number;
  spike_memory_gb: number;
  background_scans: boolean;
  tray_enabled: boolean;
  check_updates_on_launch: boolean;
};

export type HealthReport = {
  generated_at: number;
  spikes: SpikeInfo[];
  big_files: BigFileInfo[];
  temp_summary: TempSummary;
  security: SecurityPosture;
  suggestions: Suggestion[];
};
