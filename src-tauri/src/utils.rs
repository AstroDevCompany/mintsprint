use std::path::{Path, PathBuf};

use directories::BaseDirs;
use walkdir::WalkDir;

pub fn within_roots(path: &Path, roots: &[PathBuf]) -> bool {
    if let Ok(real) = path.canonicalize() {
        for root in roots {
            if let Ok(real_root) = root.canonicalize() {
                if real.starts_with(&real_root) {
                    return true;
                }
            }
        }
    }
    false
}

pub fn calculate_size(path: &Path) -> u64 {
    WalkDir::new(path)
        .follow_links(false)
        .into_iter()
        .filter_map(|e| e.ok())
        .filter_map(|e| e.metadata().ok())
        .map(|m| m.len())
        .sum()
}

pub fn home_dir() -> PathBuf {
    BaseDirs::new()
        .map(|b| b.home_dir().to_path_buf())
        .unwrap_or_else(|| PathBuf::from("."))
}

pub fn default_temp_roots() -> Vec<PathBuf> {
    #[cfg(target_os = "macos")]
    {
        vec![
            std::env::temp_dir(),
            home_dir().join("Library/Caches"),
            PathBuf::from("/tmp"),
        ]
    }
    #[cfg(target_os = "windows")]
    {
        use std::env;
        let mut roots = vec![std::env::temp_dir()];
        if let Ok(local) = env::var("LOCALAPPDATA") {
            roots.push(PathBuf::from(format!("{local}\\Temp")));
        }
        if let Ok(app_data) = env::var("APPDATA") {
            roots.push(PathBuf::from(format!(
                "{app_data}\\Microsoft\\Windows\\Recent"
            )));
        }
        roots
    }
    #[cfg(not(any(target_os = "macos", target_os = "windows")))]
    {
        vec![std::env::temp_dir()]
    }
}

pub fn is_protected_path(path: &Path) -> bool {
    let canonical = path.canonicalize().unwrap_or_else(|_| path.to_path_buf());
    #[cfg(target_os = "macos")]
    {
        if canonical == PathBuf::from("/") {
            return true;
        }
        if canonical.starts_with("/System") || canonical.starts_with("/Library") {
            return true;
        }
    }
    #[cfg(target_os = "windows")]
    {
        let root = PathBuf::from("C:\\");
        if canonical == root {
            return true;
        }
        let sensitive = [
            PathBuf::from("C:\\Windows"),
            PathBuf::from("C:\\Program Files"),
            PathBuf::from("C:\\Program Files (x86)"),
        ];
        if sensitive.iter().any(|p| canonical.starts_with(p)) {
            return true;
        }
    }
    false
}
