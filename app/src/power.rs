//! Battery state, used to pause frame generation on battery (SPEC §9.2) and by profiles.

use std::sync::Mutex;
use std::time::Instant;

static CACHE: Mutex<Option<(Instant, bool)>> = Mutex::new(None);

pub fn on_battery() -> bool {
    let mut c = CACHE.lock().unwrap();
    if let Some((t, v)) = *c {
        if t.elapsed().as_secs() < 30 {
            return v;
        }
    }
    let v = query();
    *c = Some((Instant::now(), v));
    v
}

#[cfg(windows)]
fn query() -> bool {
    use windows_sys::Win32::System::Power::{GetSystemPowerStatus, SYSTEM_POWER_STATUS};
    let mut s: SYSTEM_POWER_STATUS = unsafe { std::mem::zeroed() };
    // ACLineStatus: 0 = offline (battery), 1 = online, 255 = unknown.
    unsafe { GetSystemPowerStatus(&mut s) != 0 && s.ACLineStatus == 0 }
}

#[cfg(target_os = "macos")]
fn query() -> bool {
    std::process::Command::new("pmset")
        .args(["-g", "batt"])
        .output()
        .map(|o| String::from_utf8_lossy(&o.stdout).contains("Battery Power"))
        .unwrap_or(false)
}

#[cfg(all(unix, not(target_os = "macos")))]
fn query() -> bool {
    let Ok(rd) = std::fs::read_dir("/sys/class/power_supply") else { return false };
    let mut has_battery = false;
    for e in rd.flatten() {
        let p = e.path();
        let kind = std::fs::read_to_string(p.join("type")).unwrap_or_default();
        if kind.trim() == "Mains" && std::fs::read_to_string(p.join("online")).map(|s| s.trim() == "1").unwrap_or(false) {
            return false;
        }
        if kind.trim() == "Battery" {
            has_battery = true;
        }
    }
    has_battery
}
