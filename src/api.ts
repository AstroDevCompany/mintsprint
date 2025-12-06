import { invoke } from "@tauri-apps/api/core";
import type {
  BigFileInfo,
  BigFileScanConfig,
  CleanResult,
  DevArtifact,
  HealthReport,
  ResourceSnapshot,
  SecurityPosture,
  SettingsProfile,
  StartupEntry,
  StartupToggleRequest,
  Suggestion,
  TempSummary,
} from "./types";

export const api = {
  listTemp: () => invoke<TempSummary>("list_temp"),
  cleanTemp: (paths: string[]) => invoke<CleanResult>("clean_temp", { req: { paths } }),
  scanBigFiles: (cfg: BigFileScanConfig) => invoke<BigFileInfo[]>("big_file_scan", { cfg }),
  snapshot: () => invoke<ResourceSnapshot>("resource_snapshot"),
  optimizations: () => invoke<Suggestion[]>("optimizations"),
  startupItems: () => invoke<StartupEntry[]>("startup_items"),
  toggleStartup: (req: StartupToggleRequest) =>
    invoke<StartupEntry>("toggle_startup_entry", { req }),
  securityPosture: () => invoke<SecurityPosture>("security_posture"),
  devArtifacts: () => invoke<DevArtifact[]>("dev_artifacts"),
  cleanDev: (paths: string[]) => invoke<CleanResult>("clean_dev", { req: { paths } }),
  exportSettings: () => invoke<string>("export_settings"),
  currentSettings: () => invoke<SettingsProfile>("current_settings"),
  importSettings: (path: string) => invoke<SettingsProfile>("import_settings", { path }),
  updateSettings: (profile: SettingsProfile) =>
    invoke<SettingsProfile>("update_settings", { profile }),
  setBackgroundScans: (enable: boolean) =>
    invoke<SettingsProfile>("set_background_scans", { enable }),
  setTrayEnabled: (enable: boolean) => invoke<SettingsProfile>("set_tray_enabled", { enable }),
  healthReport: () => invoke<HealthReport>("make_health_report"),
};
