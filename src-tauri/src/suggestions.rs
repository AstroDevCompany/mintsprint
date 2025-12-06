use std::sync::Arc;

use crate::{
    models::Suggestion,
    security::evaluate_security,
    state::SharedState,
};

pub fn build_suggestions(state: Arc<SharedState>) -> Vec<Suggestion> {
    let guard = state.read();
    let mut suggestions = Vec::new();

    if guard.last_temp.total_size > (guard.profile.temp_max_gb * 1024.0 * 1024.0 * 1024.0) as u64 {
        suggestions.push(Suggestion {
            id: "temp-clean".into(),
            title: "Cache buildup".into(),
            detail: "Caches exceed your comfort threshold. Run a targeted clean.".into(),
            severity: "medium".into(),
            target: "cleanup".into(),
        });
    }

    if !guard.last_big_files.is_empty() {
        suggestions.push(Suggestion {
            id: "big-files".into(),
            title: "Large dormant files detected".into(),
            detail: "Review and archive/delete multi-GB files you rarely touch.".into(),
            severity: "low".into(),
            target: "storage".into(),
        });
    }

    if let Some(hog) = &guard.last_hog {
        if hog.cpu > guard.profile.spike_cpu_percent {
            suggestions.push(Suggestion {
                id: "hog-process".into(),
                title: "Background process spiking CPU".into(),
                detail: format!("{} recently spiked to {:.0}% CPU.", hog.name, hog.cpu),
                severity: "high".into(),
                target: "processes".into(),
            });
        }
    }

    // quick security suggestion
    let security = evaluate_security(state.clone());
    if security.score < 80 {
        suggestions.push(Suggestion {
            id: "security".into(),
            title: "Tighten security posture".into(),
            detail: "Firewall or real-time protection may be relaxed.".into(),
            severity: "high".into(),
            target: "startup-security".into(),
        });
    }

    suggestions
}
