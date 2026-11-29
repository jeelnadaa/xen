//! Auto-updater (SPEC §21): GitHub Releases of jeelnadaa/xen.
//!
//! * Checks at most once a day (and on demand), stable or beta channel, no identifying data.
//! * Picks the asset for this OS, architecture and install type.
//! * Downloads in the background with resume, verifies SHA-256 from `SHA256SUMS.txt`.
//! * Installs after Xen exits, through a copy of itself running in helper mode, and keeps the
//!   previous version for one-click rollback. `.deb`/`.rpm` installs only get a notice.

use crate::net::{self, Progress};
use serde::Deserialize;
use std::path::{Path, PathBuf};
use std::sync::Arc;

pub const REPO: &str = "jeelnadaa/xen";
pub const CURRENT: &str = env!("CARGO_PKG_VERSION");

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum InstallKind {
    WindowsInstaller,
    WindowsPortable,
    MacApp,
    AppImage,
    LinuxTarball,
    /// deb / rpm / distro package: the package manager updates it.
    SystemPackage,
    /// Running from `cargo run` or an unknown layout.
    Dev,
}

impl InstallKind {
    pub fn detect() -> InstallKind {
        let exe = std::env::current_exe().unwrap_or_default();
        let dir = exe.parent().map(Path::to_path_buf).unwrap_or_default();
        let s = exe.to_string_lossy().to_lowercase();
        if s.contains(&format!("target{}", std::path::MAIN_SEPARATOR)) {
            return InstallKind::Dev;
        }
        if cfg!(windows) {
            if dir.join("unins000.exe").exists() {
                InstallKind::WindowsInstaller
            } else {
                InstallKind::WindowsPortable
            }
        } else if cfg!(target_os = "macos") {
            if s.contains(".app/contents/macos") {
                InstallKind::MacApp
            } else {
                InstallKind::Dev
            }
        } else if std::env::var_os("APPIMAGE").is_some() {
            InstallKind::AppImage
        } else if s.starts_with("/usr/") || s.starts_with("/opt/xen/") {
            InstallKind::SystemPackage
        } else {
            InstallKind::LinuxTarball
        }
    }

    pub fn self_updates(self) -> bool {
        !matches!(self, InstallKind::SystemPackage | InstallKind::Dev)
    }

    /// File-name suffix of the release asset for this install (must match `.github/workflows/release.yml`).
    pub fn asset_suffix(self) -> Option<String> {
        let arch = if cfg!(target_arch = "aarch64") { "arm64" } else { "x64" };
        Some(match self {
            InstallKind::WindowsInstaller => format!("windows-{arch}-setup.exe"),
            InstallKind::WindowsPortable => format!("windows-{arch}-portable.zip"),
            InstallKind::MacApp => format!("macos-{arch}.app.zip"),
            InstallKind::AppImage => format!("linux-{}.AppImage", if arch == "arm64" { "aarch64" } else { "x86_64" }),
            InstallKind::LinuxTarball => format!("linux-{}.tar.gz", if arch == "arm64" { "aarch64" } else { "x86_64" }),
            InstallKind::SystemPackage | InstallKind::Dev => return None,
        })
    }
}

#[derive(Debug, Clone, Deserialize)]
pub struct GhAsset {
    pub name: String,
    pub size: u64,
    pub browser_download_url: String,
}

#[derive(Debug, Clone, Deserialize)]
pub struct GhRelease {
    pub tag_name: String,
    #[serde(default)]
    pub name: Option<String>,
    #[serde(default)]
    pub body: Option<String>,
    pub html_url: String,
    #[serde(default)]
    pub prerelease: bool,
    #[serde(default)]
    pub draft: bool,
    #[serde(default)]
    pub assets: Vec<GhAsset>,
}

#[derive(Debug, Clone)]
pub struct Update {
    pub version: semver::Version,
    pub tag: String,
    pub title: String,
    pub notes: String,
    pub page: String,
    pub asset: Option<GhAsset>,
    pub sums: Option<GhAsset>,
    pub prerelease: bool,
}

pub fn parse_version(tag: &str) -> Option<semver::Version> {
    semver::Version::parse(tag.trim_start_matches(['v', 'V'])).ok()
}

/// Pick the newest release newer than `current` from a release list.
pub fn pick(releases: &[GhRelease], current: &str, beta: bool, kind: InstallKind) -> Option<Update> {
    let cur = parse_version(current)?;
    let best = releases
        .iter()
        .filter(|r| !r.draft && (beta || !r.prerelease))
        .filter_map(|r| parse_version(&r.tag_name).map(|v| (v, r)))
        .filter(|(v, _)| *v > cur)
        .max_by(|a, b| a.0.cmp(&b.0))?;
    let (version, r) = best;
    let suffix = kind.asset_suffix();
    Some(Update {
        version,
        tag: r.tag_name.clone(),
        title: r.name.clone().filter(|s| !s.is_empty()).unwrap_or_else(|| format!("Xen {}", r.tag_name)),
        notes: r.body.clone().unwrap_or_default(),
        page: r.html_url.clone(),
        asset: suffix.and_then(|s| r.assets.iter().find(|a| a.name.ends_with(&s)).cloned()),
        sums: r.assets.iter().find(|a| a.name == "SHA256SUMS.txt").cloned(),
        prerelease: r.prerelease,
    })
}

pub fn check(beta: bool) -> Result<Option<Update>, String> {
    let releases: Vec<GhRelease> = net::get_json(&format!("https://api.github.com/repos/{REPO}/releases?per_page=20"))?;
    Ok(pick(&releases, CURRENT, beta, InstallKind::detect()))
}

/// Download and verify. Returns the path of the verified file.
pub fn download(u: &Update, updates_dir: &Path, progress: &Arc<Progress>) -> Result<PathBuf, String> {
    let asset = u.asset.as_ref().ok_or("This release has no build for your system yet.")?;
    let sums = u.sums.as_ref().ok_or("This release has no SHA256SUMS.txt, so it can't be verified. Not installing it.")?;
    let dest = updates_dir.join(&asset.name);
    let got = net::download(&asset.browser_download_url, &dest, progress)?;
    let list = net::get_text(&sums.browser_download_url)?;
    let want = net::checksum_for(&list, &asset.name).ok_or("SHA256SUMS.txt doesn't list this file. Not installing it.")?;
    if want != got {
        let _ = std::fs::remove_file(&dest);
        return Err("The download didn't match its SHA-256 checksum and was deleted. Try again later.".into());
    }
    std::fs::write(updates_dir.join("pending.json"), serde_json::json!({ "file": dest, "version": u.version.to_string() }).to_string())
        .map_err(|e| e.to_string())?;
    Ok(dest)
}

/// A verified update waiting to be installed on exit.
pub fn pending(updates_dir: &Path) -> Option<(PathBuf, String)> {
    let v: serde_json::Value = serde_json::from_str(&std::fs::read_to_string(updates_dir.join("pending.json")).ok()?).ok()?;
    let file = PathBuf::from(v["file"].as_str()?);
    file.exists().then(|| (file, v["version"].as_str().unwrap_or("").to_string()))
}

/// Where the running installation lives (the folder, bundle or AppImage that gets replaced).
pub fn install_target(kind: InstallKind) -> Option<PathBuf> {
    let exe = std::env::current_exe().ok()?;
    match kind {
        InstallKind::MacApp => exe.ancestors().find(|p| p.extension().map(|e| e == "app").unwrap_or(false)).map(Path::to_path_buf),
        InstallKind::AppImage => std::env::var_os("APPIMAGE").map(PathBuf::from),
        _ => exe.parent().map(Path::to_path_buf),
    }
}

/// Launch the helper (a copy of this executable) that installs after we exit.
pub fn spawn_installer(updates_dir: &Path, file: &Path, relaunch: bool) -> Result<(), String> {
    let kind = InstallKind::detect();
    if !kind.self_updates() {
        return Err("This copy of Xen is updated by your package manager.".into());
    }
    let target = install_target(kind).ok_or("Can't find where Xen is installed.")?;
    let exe = std::env::current_exe().map_err(|e| e.to_string())?;
    let helper = updates_dir.join(if cfg!(windows) { "xen-update-helper.exe" } else { "xen-update-helper" });
    std::fs::copy(&exe, &helper).map_err(|e| format!("Can't prepare the updater: {e}"))?;
    std::process::Command::new(&helper)
        .arg("--apply-update")
        .arg(format!("{kind:?}"))
        .arg(file)
        .arg(&target)
        .arg(std::process::id().to_string())
        .arg(if relaunch { "relaunch" } else { "quiet" })
        .spawn()
        .map_err(|e| format!("Can't start the updater: {e}"))?;
    Ok(())
}

fn wait_for_exit(pid: u32) {
    #[cfg(windows)]
    unsafe {
        use windows_sys::Win32::Foundation::CloseHandle;
        use windows_sys::Win32::System::Threading::{OpenProcess, WaitForSingleObject, PROCESS_SYNCHRONIZE};
        let h = OpenProcess(PROCESS_SYNCHRONIZE, 0, pid);
        if !h.is_null() {
            WaitForSingleObject(h, 60_000);
            CloseHandle(h);
        }
    }
    #[cfg(unix)]
    {
        for _ in 0..120 {
            let alive = std::process::Command::new("kill").arg("-0").arg(pid.to_string()).stderr(std::process::Stdio::null()).status().map(|s| s.success()).unwrap_or(false);
            if !alive {
                break;
            }
            std::thread::sleep(std::time::Duration::from_millis(500));
        }
    }
    std::thread::sleep(std::time::Duration::from_millis(400));
}

fn copy_dir(from: &Path, to: &Path, skip: &[&str]) -> std::io::Result<()> {
    std::fs::create_dir_all(to)?;
    for e in std::fs::read_dir(from)? {
        let e = e?;
        let name = e.file_name();
        if skip.iter().any(|s| name.to_string_lossy() == *s) {
            continue;
        }
        let (src, dst) = (e.path(), to.join(&name));
        if src.is_dir() {
            copy_dir(&src, &dst, &[])?;
        } else {
            std::fs::copy(&src, &dst)?;
        }
    }
    Ok(())
}

/// Things in an install folder that belong to the user, never replaced or rolled back.
const KEEP: &[&str] = &["xen-data", "portable", ".xen-previous"];

fn unpack(file: &Path, into: &Path) -> Result<(), String> {
    let _ = std::fs::remove_dir_all(into);
    std::fs::create_dir_all(into).map_err(|e| e.to_string())?;
    let name = file.to_string_lossy().to_lowercase();
    if name.ends_with(".zip") {
        let f = std::fs::File::open(file).map_err(|e| e.to_string())?;
        let mut z = zip::ZipArchive::new(f).map_err(|e| e.to_string())?;
        z.extract(into).map_err(|e| e.to_string())?;
    } else if name.ends_with(".tar.gz") {
        let f = std::fs::File::open(file).map_err(|e| e.to_string())?;
        tar::Archive::new(flate2::read::GzDecoder::new(f)).unpack(into).map_err(|e| e.to_string())?;
    } else {
        return Err("Unknown update format".into());
    }
    Ok(())
}

/// If an archive has a single top-level folder, return it.
fn single_root(dir: &Path) -> PathBuf {
    let entries: Vec<_> = std::fs::read_dir(dir).map(|r| r.flatten().map(|e| e.path()).collect()).unwrap_or_default();
    if entries.len() == 1 && entries[0].is_dir() && entries[0].extension().map(|e| e != "app").unwrap_or(true) {
        entries[0].clone()
    } else {
        dir.to_path_buf()
    }
}

/// Helper mode: `xen --apply-update <Kind> <file> <target> <pid> <relaunch|quiet>`.
pub fn apply(args: &[String]) -> Result<(), String> {
    let [kind, file, target, pid, relaunch] = args else { return Err("bad updater arguments".into()) };
    let (file, target) = (PathBuf::from(file), PathBuf::from(target));
    wait_for_exit(pid.parse().unwrap_or(0));
    let updates_dir = file.parent().map(Path::to_path_buf).unwrap_or_default();
    let staged = updates_dir.join("staged");
    let log = |m: &str| {
        let _ = std::fs::OpenOptions::new()
            .create(true)
            .append(true)
            .open(updates_dir.join("update.log"))
            .and_then(|mut f| std::io::Write::write_all(&mut f, format!("{}: {m}\n", crate::db::now()).as_bytes()));
    };
    log(&format!("applying {} as {kind} to {}", file.display(), target.display()));
    let mut relaunch_path = std::env::current_exe().ok();
    let result: Result<(), String> = match kind.as_str() {
        "WindowsInstaller" => {
            let status = std::process::Command::new(&file)
                .args(["/VERYSILENT", "/SUPPRESSMSGBOXES", "/NORESTART", "/CLOSEAPPLICATIONS"])
                .status()
                .map_err(|e| e.to_string())?;
            relaunch_path = Some(target.join("xen.exe"));
            if status.success() { Ok(()) } else { Err(format!("installer exited with {status}")) }
        }
        "WindowsPortable" | "LinuxTarball" => {
            unpack(&file, &staged)?;
            let root = single_root(&staged);
            let backup = target.join(".xen-previous");
            let _ = std::fs::remove_dir_all(&backup);
            copy_dir(&target, &backup, KEEP).map_err(|e| format!("backup failed: {e}"))?;
            copy_dir(&root, &target, KEEP).map_err(|e| format!("copy failed: {e}"))?;
            relaunch_path = Some(target.join(if cfg!(windows) { "xen.exe" } else { "xen" }));
            Ok(())
        }
        "MacApp" => {
            unpack(&file, &staged)?;
            let new_app = std::fs::read_dir(&staged)
                .map_err(|e| e.to_string())?
                .flatten()
                .map(|e| e.path())
                .find(|p| p.extension().map(|e| e == "app").unwrap_or(false))
                .ok_or("No .app in the update")?;
            let backup = updates_dir.join("Xen.app.previous");
            let _ = std::fs::remove_dir_all(&backup);
            std::fs::rename(&target, &backup).map_err(|e| format!("Can't move the old app aside: {e}"))?;
            if let Err(e) = std::fs::rename(&new_app, &target) {
                let _ = std::fs::rename(&backup, &target);
                return Err(format!("Can't put the new app in place: {e}"));
            }
            let _ = std::process::Command::new("xattr").args(["-dr", "com.apple.quarantine"]).arg(&target).status();
            relaunch_path = Some(target.join("Contents/MacOS/xen"));
            Ok(())
        }
        "AppImage" => {
            let backup = target.with_extension("AppImage.previous");
            std::fs::copy(&target, &backup).map_err(|e| e.to_string())?;
            let tmp = target.with_extension("AppImage.new");
            std::fs::copy(&file, &tmp).map_err(|e| e.to_string())?;
            #[cfg(unix)]
            {
                use std::os::unix::fs::PermissionsExt;
                std::fs::set_permissions(&tmp, std::fs::Permissions::from_mode(0o755)).map_err(|e| e.to_string())?;
            }
            std::fs::rename(&tmp, &target).map_err(|e| e.to_string())?;
            relaunch_path = Some(target.clone());
            Ok(())
        }
        other => Err(format!("unknown install kind {other}")),
    };
    let _ = std::fs::remove_dir_all(&staged);
    match &result {
        Ok(()) => {
            log("done");
            let _ = std::fs::remove_file(updates_dir.join("pending.json"));
            let _ = std::fs::remove_file(&file);
        }
        Err(e) => log(&format!("failed: {e}")),
    }
    if relaunch == "relaunch" {
        if let Some(p) = relaunch_path {
            if cfg!(target_os = "macos") && kind == "MacApp" {
                let _ = std::process::Command::new("open").arg(&target).spawn();
            } else {
                let _ = std::process::Command::new(p).spawn();
            }
        }
    }
    result
}

/// Is there a previous version to roll back to?
pub fn rollback_available(updates_dir: &Path) -> bool {
    let kind = InstallKind::detect();
    match (kind, install_target(kind)) {
        (InstallKind::WindowsPortable | InstallKind::LinuxTarball, Some(t)) => t.join(".xen-previous").exists(),
        (InstallKind::MacApp, _) => updates_dir.join("Xen.app.previous").exists(),
        (InstallKind::AppImage, Some(t)) => t.with_extension("AppImage.previous").exists(),
        _ => false,
    }
}

/// Roll back on next exit by "updating" to the saved previous version.
pub fn spawn_rollback(updates_dir: &Path) -> Result<(), String> {
    let kind = InstallKind::detect();
    let target = install_target(kind).ok_or("Can't find the installation")?;
    let exe = std::env::current_exe().map_err(|e| e.to_string())?;
    let helper = updates_dir.join(if cfg!(windows) { "xen-update-helper.exe" } else { "xen-update-helper" });
    std::fs::copy(&exe, &helper).map_err(|e| e.to_string())?;
    let arg = match kind {
        InstallKind::WindowsPortable | InstallKind::LinuxTarball => target.join(".xen-previous"),
        InstallKind::MacApp => updates_dir.join("Xen.app.previous"),
        InstallKind::AppImage => target.with_extension("AppImage.previous"),
        _ => return Err("Rollback isn't available for this install. Reinstall the previous release instead.".into()),
    };
    std::process::Command::new(helper)
        .arg("--rollback")
        .arg(format!("{kind:?}"))
        .arg(arg)
        .arg(&target)
        .arg(std::process::id().to_string())
        .spawn()
        .map_err(|e| e.to_string())?;
    Ok(())
}

/// Helper mode: `xen --rollback <Kind> <previous> <target> <pid>`.
pub fn rollback(args: &[String]) -> Result<(), String> {
    let [kind, prev, target, pid] = args else { return Err("bad rollback arguments".into()) };
    let (prev, target) = (PathBuf::from(prev), PathBuf::from(target));
    wait_for_exit(pid.parse().unwrap_or(0));
    match kind.as_str() {
        "WindowsPortable" | "LinuxTarball" => {
            copy_dir(&prev, &target, KEEP).map_err(|e| e.to_string())?;
            let _ = std::process::Command::new(target.join(if cfg!(windows) { "xen.exe" } else { "xen" })).spawn();
        }
        "MacApp" => {
            let _ = std::fs::remove_dir_all(&target);
            std::fs::rename(&prev, &target).map_err(|e| e.to_string())?;
            let _ = std::process::Command::new("open").arg(&target).spawn();
        }
        "AppImage" => {
            std::fs::copy(&prev, &target).map_err(|e| e.to_string())?;
            let _ = std::process::Command::new(&target).spawn();
        }
        _ => return Err("unsupported".into()),
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn rel(tag: &str, pre: bool, assets: &[&str]) -> GhRelease {
        GhRelease {
            tag_name: tag.into(),
            name: None,
            body: Some("notes".into()),
            html_url: format!("https://github.com/{REPO}/releases/tag/{tag}"),
            prerelease: pre,
            draft: false,
            assets: assets.iter().map(|n| GhAsset { name: n.to_string(), size: 1, browser_download_url: format!("https://x/{n}") }).collect(),
        }
    }

    #[test]
    fn picks_newest_matching_asset() {
        let list = vec![
            rel("v0.9.0", false, &[]),
            rel("v1.2.0", false, &["Xen-1.2.0-windows-x64-setup.exe", "Xen-1.2.0-windows-x64-portable.zip", "SHA256SUMS.txt"]),
            rel("v1.3.0-beta.1", true, &["Xen-1.3.0-beta.1-windows-x64-setup.exe"]),
        ];
        let u = pick(&list, "1.0.0", false, InstallKind::WindowsPortable).unwrap();
        assert_eq!(u.version.to_string(), "1.2.0");
        assert_eq!(u.asset.unwrap().name, "Xen-1.2.0-windows-x64-portable.zip");
        assert!(u.sums.is_some());
        let b = pick(&list, "1.0.0", true, InstallKind::WindowsInstaller).unwrap();
        assert_eq!(b.version.to_string(), "1.3.0-beta.1");
        assert!(pick(&list, "1.2.0", false, InstallKind::WindowsInstaller).is_none());
    }

    #[test]
    fn packages_do_not_self_update() {
        assert!(!InstallKind::SystemPackage.self_updates());
        assert!(InstallKind::SystemPackage.asset_suffix().is_none());
        assert!(InstallKind::AppImage.self_updates());
    }
}
