use std::{sync::Arc, time::Duration};

use sysinfo::{CpuRefreshKind, MemoryRefreshKind, ProcessRefreshKind, RefreshKind, System};
use tokio::time::sleep;
use tauri::async_runtime;

use crate::{
    models::{ProcessUsage, ResourcePoint, ResourceSnapshot, SpikeInfo, ThermalStatus},
    state::{now_ts, SharedState},
};

pub fn start_monitor(state: Arc<SharedState>) {
    async_runtime::spawn(async move {
        let mut sys = System::new_with_specifics(
            RefreshKind::new()
                .with_cpu(CpuRefreshKind::everything())
                .with_memory(MemoryRefreshKind::everything())
                .with_processes(ProcessRefreshKind::everything()),
        );

        loop {
            sys.refresh_cpu_specifics(CpuRefreshKind::everything());
            sys.refresh_memory();
            sys.refresh_processes_specifics(ProcessRefreshKind::everything());
            let total_memory = sys.total_memory();
            let used_memory = sys.used_memory();
            let overall_cpu = sys.global_cpu_info().cpu_usage();
            let timestamp = now_ts();

            let mut processes: Vec<ProcessUsage> = sys
                .processes()
                .values()
                .map(|p| ProcessUsage {
                    pid: p.pid().as_u32() as i32,
                    name: p.name().to_string(),
                    cpu: p.cpu_usage(),
                    memory: p.memory(),
                    read_bytes: p.disk_usage().total_read_bytes,
                    write_bytes: p.disk_usage().total_written_bytes,
                    timestamp,
                })
                .collect();
            processes.sort_by(|a, b| b.cpu.partial_cmp(&a.cpu).unwrap_or(std::cmp::Ordering::Equal));
            processes.truncate(8);

            let interval = {
                let mut guard = state.write();
                let interval = guard.profile.monitor_interval_secs.max(2);

                let point = ResourcePoint {
                    timestamp,
                    cpu: overall_cpu,
                    memory: used_memory,
                };
                guard.record_history(point, 720);
                guard.set_total_memory(total_memory);

                if let Some(hog) = processes.first().cloned() {
                    if hog.cpu > guard.profile.spike_cpu_percent
                        || (hog.memory as f32 / 1024.0 / 1024.0 / 1024.0)
                            > guard.profile.spike_memory_gb
                    {
                        guard.remember_spike(
                            SpikeInfo {
                                kind: "process".into(),
                                value: hog.cpu,
                                process: Some(hog.clone()),
                                timestamp,
                            },
                            50,
                        );
                    }
                    guard.update_last_hog(hog);
                }
                guard.set_processes(processes);
                interval
            };
            sleep(Duration::from_secs(interval)).await;
        }
    });
}

pub fn snapshot_from_state(state: Arc<SharedState>) -> ResourceSnapshot {
    let guard = state.read();
    let history: Vec<ResourcePoint> = guard.history.iter().cloned().collect();
    let processes = guard.last_processes.clone();
    let last_hog = guard.last_hog.clone();
    let spikes = guard.spikes.clone();
    let total_memory = guard.total_memory;

    let latest = history.last();
    let (overall_cpu, overall_memory) = latest
        .map(|p| (p.cpu, p.memory))
        .unwrap_or((0.0, 0));

    let thermal = detect_thermal(&history);

    ResourceSnapshot {
        overall_cpu,
        overall_memory,
        total_memory,
        processes,
        history,
        last_hog,
        spikes,
        thermal,
    }
}

fn detect_thermal(history: &[ResourcePoint]) -> Option<ThermalStatus> {
    if history.len() < 6 {
        return None;
    }
    let recent = history.iter().rev().take(12);
    let high_load = recent.clone().filter(|p| p.cpu > 85.0).count() > 4;
    let sustained = recent.clone().filter(|p| p.cpu > 65.0).count() > 8;
    if high_load || sustained {
        Some(ThermalStatus {
            hot: true,
            reason: "Sustained CPU pressure detected".into(),
        })
    } else {
        None
    }
}
