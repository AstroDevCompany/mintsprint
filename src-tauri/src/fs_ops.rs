use std::{
    fs,
    path::PathBuf,
    time::{Duration, SystemTime},
};

use anyhow::Result;
use rayon::{iter::ParallelBridge, prelude::*};
use walkdir::WalkDir;

use crate::{
    models::{
        BigFileInfo, BigFileScanConfig, CleanRequest, CleanResult, DevArtifact, TempCandidate,
        TempSummary,
    },
    utils::{calculate_size, default_temp_roots, home_dir, is_protected_path, within_roots},
};

const DEV_PATTERNS: &[&str] = &[
    "node_modules",
    ".next",
    ".turbo",
    ".parcel-cache",
    "target",
    ".venv",
    "venv",
    "__pycache__",
    "dist",
    "build",
];

pub fn collect_temp_candidates() -> Result<TempSummary> {
    let roots = default_temp_roots();
    let mut candidates = Vec::new();
    for root in roots.iter().filter(|r| r.exists()) {
        if let Ok(entries) = fs::read_dir(root) {
            let items: Vec<_> = entries.flatten().collect();
            let mut root_items: Vec<TempCandidate> = items
                .par_iter()
                .filter_map(|entry| {
                    let meta = entry.metadata().ok()?;
                    let path = entry.path();
                    if !(path.is_file() || path.is_dir()) {
                        return None;
                    }
                    let size = if meta.is_dir() {
                        calculate_size(&path)
                    } else {
                        meta.len()
                    };
                    let last_modified = meta
                        .modified()
                        .ok()
                        .and_then(|t| t.duration_since(SystemTime::UNIX_EPOCH).ok())
                        .map(|d| d.as_secs() as i64);
                    Some(TempCandidate {
                        path: path.to_string_lossy().to_string(),
                        size,
                        last_modified,
                    })
                })
                .collect();
            candidates.append(&mut root_items);
        }
    }
    let total_size = candidates.iter().map(|c| c.size).sum();
    Ok(TempSummary {
        total_size,
        items: candidates,
    })
}

pub fn delete_temp_items(req: CleanRequest) -> Result<CleanResult> {
    let roots = default_temp_roots();
    let mut freed = 0u64;
    let mut removed = Vec::new();
    let mut skipped = Vec::new();
    for raw in req.paths {
        let path = PathBuf::from(&raw);
        if !within_roots(&path, &roots) || is_protected_path(&path) {
            skipped.push(raw);
            continue;
        }
        let size = calculate_size(&path);
        if path.is_file() {
            fs::remove_file(&path)?;
        } else if path.is_dir() {
            fs::remove_dir_all(&path)?;
        } else {
            skipped.push(raw);
            continue;
        }
        freed += size;
        removed.push(path.to_string_lossy().to_string());
    }
    Ok(CleanResult {
        removed,
        freed_bytes: freed,
        skipped,
    })
}

pub fn scan_big_files(cfg: BigFileScanConfig) -> Result<Vec<BigFileInfo>> {
    let min_size = cfg.min_size;
    let threshold_age = cfg
        .min_age_days
        .map(|d| Duration::from_secs(d * 24 * 3600));
    let now = SystemTime::now();
    let mut all = Vec::new();
    for root in cfg.roots.iter() {
        let root_path = PathBuf::from(root);
        if !root_path.exists() || is_protected_path(&root_path) {
            continue;
        }
        let walker = WalkDir::new(&root_path).follow_links(false).into_iter();
        let collected: Vec<BigFileInfo> = walker
            .filter_map(|e| e.ok())
            .filter(|e| e.file_type().is_file())
            .par_bridge()
            .filter_map(|entry| {
                let path = entry.path().to_path_buf();
                let meta = entry.metadata().ok()?;
                let size = meta.len();
                if size < min_size {
                    return None;
                }
                if let Some(threshold) = threshold_age {
                    if let Ok(modified) = meta.modified() {
                        if let Ok(age) = now.duration_since(modified) {
                            if age < threshold {
                                return None;
                            }
                        }
                    }
                }
                let last_modified = meta
                    .modified()
                    .ok()
                    .and_then(|t| t.duration_since(SystemTime::UNIX_EPOCH).ok())
                    .map(|d| d.as_secs() as i64);
                let last_accessed = meta
                    .accessed()
                    .ok()
                    .and_then(|t| t.duration_since(SystemTime::UNIX_EPOCH).ok())
                    .map(|d| d.as_secs() as i64);
                Some(BigFileInfo {
                    path: path.to_string_lossy().to_string(),
                    size,
                    last_modified,
                    last_accessed,
                })
            })
            .collect();
        all.extend(collected);
    }
    all.sort_by(|a, b| b.size.cmp(&a.size));
    Ok(all)
}

pub fn scan_dev_artifacts() -> Result<Vec<DevArtifact>> {
    let root = home_dir();
    let walker = WalkDir::new(&root).max_depth(4).into_iter();
    let mut artifacts = Vec::new();
    for entry in walker.filter_map(|e| e.ok()) {
        if entry.file_type().is_dir() {
            if let Some(name) = entry.file_name().to_str() {
                if DEV_PATTERNS.contains(&name) {
                    let path = entry.path().to_path_buf();
                    let size = calculate_size(&path);
                    let project_root = entry
                        .path()
                        .parent()
                        .map(|p| p.to_string_lossy().to_string())
                        .unwrap_or_else(|| path.to_string_lossy().to_string());
                    artifacts.push(DevArtifact {
                        project_root,
                        path: path.to_string_lossy().to_string(),
                        size,
                    });
                }
            }
        }
    }
    artifacts.sort_by(|a, b| b.size.cmp(&a.size));
    Ok(artifacts)
}

pub fn clean_dev_artifacts(req: CleanRequest) -> Result<CleanResult> {
    let mut freed = 0u64;
    let mut removed = Vec::new();
    let mut skipped = Vec::new();
    for raw in req.paths {
        let path = PathBuf::from(&raw);
        let basename = path
            .file_name()
            .and_then(|s| s.to_str())
            .unwrap_or("")
            .to_string();
        if !DEV_PATTERNS.contains(&basename.as_str()) {
            skipped.push(raw);
            continue;
        }
        let size = calculate_size(&path);
        if path.is_dir() {
            fs::remove_dir_all(&path)?;
            freed += size;
            removed.push(path.to_string_lossy().to_string());
        } else {
            skipped.push(raw);
        }
    }
    Ok(CleanResult {
        freed_bytes: freed,
        removed,
        skipped,
    })
}
