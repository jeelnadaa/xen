//! Module manager (SPEC §3): optional shader packs and helper programs, downloaded on demand,
//! checksummed, shown with their size, removable, and fully usable offline once installed.

use crate::net::{self, Progress};
use std::io::Read;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Kind {
    /// Files land in the shader folder.
    Shaders,
    /// A helper program in `modules/<id>/`.
    Tool,
}

#[derive(Debug, Clone, Copy)]
pub enum Fetch {
    /// Save as this file name.
    File(&'static str),
    /// Zip: extract entries whose file name matches one of these suffixes (empty = everything).
    Zip(&'static [&'static str]),
    /// tar.gz: extract everything.
    TarGz,
}

#[derive(Debug, Clone, Copy)]
pub struct Source {
    pub url: &'static str,
    pub fetch: Fetch,
    /// URL of a checksum list published by the upstream project, if any.
    pub sums_url: Option<&'static str>,
}

#[derive(Debug, Clone)]
pub struct Module {
    pub id: &'static str,
    pub name: &'static str,
    pub about: &'static str,
    pub licence: &'static str,
    pub kind: Kind,
    pub sources: Vec<Source>,
    /// When there is no download for this platform: how to get it instead.
    pub manual: Option<&'static str>,
    /// Executable to look for (in the module folder, then PATH).
    pub exe: Option<&'static str>,
}

fn src(url: &'static str, fetch: Fetch) -> Source {
    Source { url, fetch, sums_url: None }
}

pub fn catalog() -> Vec<Module> {
    let mut v = vec![
        Module {
            id: "shaders-core",
            name: "Upscaling shaders",
            about: "AMD FSR 1.0, CAS, NVIDIA Image Scaling, FSRCNNX, RAVU, NNEDI3, SSimSuperRes and SSimDownscaler. Needed by the Light, Balanced, High quality, NNEDI3, Sharpen and NVIDIA presets.",
            licence: "MIT / LGPL-3.0 / various (upstream authors)",
            kind: Kind::Shaders,
            sources: vec![
                src("https://gist.githubusercontent.com/agyild/82219c545228d70c5604f865ce0b0ce5/raw/FSR.glsl", Fetch::File("FSR.glsl")),
                src("https://gist.githubusercontent.com/agyild/bbb4e58298b2f86aa24da3032a0d2ee6/raw/CAS.glsl", Fetch::File("CAS.glsl")),
                src("https://gist.githubusercontent.com/agyild/7e8951915b2bf24526a9343d951db214/raw/NVScaler.glsl", Fetch::File("NVScaler.glsl")),
                src("https://gist.githubusercontent.com/agyild/7e8951915b2bf24526a9343d951db214/raw/NVSharpen.glsl", Fetch::File("NVSharpen.glsl")),
                src("https://github.com/igv/FSRCNN-TensorFlow/releases/download/1.1/FSRCNNX_x2_8-0-4-1.glsl", Fetch::File("FSRCNNX_x2_8-0-4-1.glsl")),
                src("https://github.com/igv/FSRCNN-TensorFlow/releases/download/1.1/FSRCNNX_x2_16-0-4-1.glsl", Fetch::File("FSRCNNX_x2_16-0-4-1.glsl")),
                src("https://raw.githubusercontent.com/bjin/mpv-prescalers/master/ravu-zoom-ar-r3.hook", Fetch::File("ravu-zoom-ar-r3.hook")),
                src("https://raw.githubusercontent.com/bjin/mpv-prescalers/master/nnedi3-nns64-win8x6.hook", Fetch::File("nnedi3-nns64-win8x6.hook")),
                src("https://gist.githubusercontent.com/igv/2364ffa6e81540f29cb7ab4c9bc05b6b/raw/SSimSuperRes.glsl", Fetch::File("SSimSuperRes.glsl")),
                src("https://gist.githubusercontent.com/igv/36508af3ffc84410fe39761d6969be10/raw/SSimDownscaler.glsl", Fetch::File("SSimDownscaler.glsl")),
            ],
            manual: None,
            exe: None,
        },
        Module {
            id: "anime4k",
            name: "Anime4K",
            about: "Real-time line-art restoration and upscaling for animation (v4.0.1). Needed by the Anime preset.",
            licence: "MIT (bloc97/Anime4K)",
            kind: Kind::Shaders,
            sources: vec![src("https://github.com/bloc97/Anime4K/releases/download/v4.0.1/Anime4K_v4.0.zip", Fetch::Zip(&[".glsl"]))],
            manual: None,
            exe: None,
        },
    ];

    #[cfg(windows)]
    {
        v.push(Module {
            id: "ffmpeg",
            name: "FFmpeg",
            about: "Needed for subtitle embedding, burn-in, offline frame interpolation and offline upscaling.",
            licence: "GPL-3.0 (BtbN builds)",
            kind: Kind::Tool,
            sources: vec![Source {
                url: "https://github.com/BtbN/FFmpeg-Builds/releases/download/latest/ffmpeg-master-latest-win64-gpl.zip",
                fetch: Fetch::Zip(&["ffmpeg.exe", "ffprobe.exe"]),
                sums_url: Some("https://github.com/BtbN/FFmpeg-Builds/releases/download/latest/checksums.sha256"),
            }],
            manual: None,
            exe: Some("ffmpeg"),
        });
        v.push(Module {
            id: "yt-dlp",
            name: "yt-dlp",
            about: "Plays links from video sites. Update it here when a site stops working.",
            licence: "Unlicense",
            kind: Kind::Tool,
            sources: vec![Source {
                url: "https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp.exe",
                fetch: Fetch::File("yt-dlp.exe"),
                sums_url: Some("https://github.com/yt-dlp/yt-dlp/releases/latest/download/SHA2-256SUMS"),
            }],
            manual: None,
            exe: Some("yt-dlp"),
        });
        v.push(Module {
            id: "rife-ncnn",
            name: "RIFE (offline)",
            about: "Renders a smoothed copy of a video with RIFE on any Vulkan GPU. For live RIFE, install VapourSynth with the rife plugin.",
            licence: "MIT (nihui/rife-ncnn-vulkan)",
            kind: Kind::Tool,
            sources: vec![src("https://github.com/nihui/rife-ncnn-vulkan/releases/download/20221029/rife-ncnn-vulkan-20221029-windows.zip", Fetch::Zip(&[]))],
            manual: None,
            exe: Some("rife-ncnn-vulkan"),
        });
        v.push(Module {
            id: "realesrgan",
            name: "Real-ESRGAN (offline)",
            about: "Upscales a whole video to a new file with Real-ESRGAN on a Vulkan GPU. Slow, very sharp.",
            licence: "BSD-3-Clause (xinntao/Real-ESRGAN)",
            kind: Kind::Tool,
            sources: vec![src("https://github.com/xinntao/Real-ESRGAN/releases/download/v0.2.5.0/realesrgan-ncnn-vulkan-20220424-windows.zip", Fetch::Zip(&[]))],
            manual: None,
            exe: Some("realesrgan-ncnn-vulkan"),
        });
        v.push(Module {
            id: "whisper",
            name: "Whisper speech-to-text",
            about: "Generates subtitles from the audio, locally. Includes the base multilingual model (148 MB).",
            licence: "MIT (ggml-org/whisper.cpp)",
            kind: Kind::Tool,
            sources: vec![
                src("https://github.com/ggml-org/whisper.cpp/releases/download/b5907/whisper-bin-x64.zip", Fetch::Zip(&[])),
                src("https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-base.bin", Fetch::File("ggml-base.bin")),
            ],
            manual: None,
            exe: Some("whisper-cli"),
        });
    }
    #[cfg(target_os = "macos")]
    {
        v.push(tool_manual("ffmpeg", "FFmpeg", "Needed for subtitle embedding, burn-in and offline processing.", "brew install ffmpeg", "ffmpeg"));
        v.push(Module {
            id: "yt-dlp",
            name: "yt-dlp",
            about: "Plays links from video sites.",
            licence: "Unlicense",
            kind: Kind::Tool,
            sources: vec![Source {
                url: "https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp_macos",
                fetch: Fetch::File("yt-dlp"),
                sums_url: Some("https://github.com/yt-dlp/yt-dlp/releases/latest/download/SHA2-256SUMS"),
            }],
            manual: None,
            exe: Some("yt-dlp"),
        });
        v.push(Module {
            id: "rife-ncnn",
            name: "RIFE (offline)",
            about: "Renders a smoothed copy of a video with RIFE.",
            licence: "MIT (nihui/rife-ncnn-vulkan)",
            kind: Kind::Tool,
            sources: vec![src("https://github.com/nihui/rife-ncnn-vulkan/releases/download/20221029/rife-ncnn-vulkan-20221029-macos.zip", Fetch::Zip(&[]))],
            manual: None,
            exe: Some("rife-ncnn-vulkan"),
        });
        v.push(Module {
            id: "realesrgan",
            name: "Real-ESRGAN (offline)",
            about: "Upscales a whole video to a new file.",
            licence: "BSD-3-Clause (xinntao/Real-ESRGAN)",
            kind: Kind::Tool,
            sources: vec![src("https://github.com/xinntao/Real-ESRGAN/releases/download/v0.2.5.0/realesrgan-ncnn-vulkan-20220424-macos.zip", Fetch::Zip(&[]))],
            manual: None,
            exe: Some("realesrgan-ncnn-vulkan"),
        });
        v.push(tool_manual("whisper", "Whisper speech-to-text", "Generates subtitles from the audio, locally.", "brew install whisper-cpp", "whisper-cli"));
    }
    #[cfg(all(unix, not(target_os = "macos")))]
    {
        v.push(tool_manual("ffmpeg", "FFmpeg", "Needed for subtitle embedding, burn-in and offline processing.", "sudo apt install ffmpeg  (or dnf / pacman)", "ffmpeg"));
        v.push(Module {
            id: "yt-dlp",
            name: "yt-dlp",
            about: "Plays links from video sites.",
            licence: "Unlicense",
            kind: Kind::Tool,
            sources: vec![Source {
                url: "https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp_linux",
                fetch: Fetch::File("yt-dlp"),
                sums_url: Some("https://github.com/yt-dlp/yt-dlp/releases/latest/download/SHA2-256SUMS"),
            }],
            manual: None,
            exe: Some("yt-dlp"),
        });
        v.push(Module {
            id: "rife-ncnn",
            name: "RIFE (offline)",
            about: "Renders a smoothed copy of a video with RIFE on a Vulkan GPU.",
            licence: "MIT (nihui/rife-ncnn-vulkan)",
            kind: Kind::Tool,
            sources: vec![src("https://github.com/nihui/rife-ncnn-vulkan/releases/download/20221029/rife-ncnn-vulkan-20221029-ubuntu.zip", Fetch::Zip(&[]))],
            manual: None,
            exe: Some("rife-ncnn-vulkan"),
        });
        v.push(Module {
            id: "realesrgan",
            name: "Real-ESRGAN (offline)",
            about: "Upscales a whole video to a new file.",
            licence: "BSD-3-Clause (xinntao/Real-ESRGAN)",
            kind: Kind::Tool,
            sources: vec![src("https://github.com/xinntao/Real-ESRGAN/releases/download/v0.2.5.0/realesrgan-ncnn-vulkan-20220424-ubuntu.zip", Fetch::Zip(&[]))],
            manual: None,
            exe: Some("realesrgan-ncnn-vulkan"),
        });
        v.push(Module {
            id: "whisper",
            name: "Whisper speech-to-text",
            about: "Generates subtitles from the audio, locally. Includes the base model (148 MB).",
            licence: "MIT (ggml-org/whisper.cpp)",
            kind: Kind::Tool,
            sources: vec![
                src("https://github.com/ggml-org/whisper.cpp/releases/download/b5907/whisper-bin-ubuntu-x64.tar.gz", Fetch::TarGz),
                src("https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-base.bin", Fetch::File("ggml-base.bin")),
            ],
            manual: None,
            exe: Some("whisper-cli"),
        });
    }
    v.push(Module {
        id: "vapoursynth",
        name: "VapourSynth (live T1/T2 frame generation)",
        about: "Motion flow (MVTools) and live RIFE run inside mpv through VapourSynth. Install VapourSynth, then its plugins; Xen detects it on the next start.",
        licence: "LGPL-2.1 (VapourSynth), GPL-2.0 (MVTools), MIT (RIFE plugin)",
        kind: Kind::Tool,
        sources: vec![],
        manual: Some(if cfg!(windows) {
            "Install VapourSynth R82 from github.com/vapoursynth/vapoursynth/releases, then run:  vsrepo install mvtools rife"
        } else if cfg!(target_os = "macos") {
            "brew install vapoursynth vapoursynth-mvtools   (live RIFE: build VapourSynth-RIFE-ncnn-Vulkan)"
        } else {
            "Install vapoursynth and vapoursynth-plugin-mvtools from your distribution (Arch: pacman -S vapoursynth vapoursynth-plugin-mvtools)"
        }),
        exe: Some("vspipe"),
    });
    v
}

#[allow(dead_code)]
fn tool_manual(id: &'static str, name: &'static str, about: &'static str, how: &'static str, exe: &'static str) -> Module {
    Module { id, name, about, licence: "see upstream", kind: Kind::Tool, sources: vec![], manual: Some(how), exe: Some(exe) }
}

#[derive(Debug, Clone, PartialEq)]
pub enum State {
    NotInstalled,
    Installed { bytes: u64, location: String },
    /// Found on the system PATH (not managed by Xen).
    System(PathBuf),
}

pub struct Manager {
    pub modules_dir: PathBuf,
    pub shader_dir: PathBuf,
    pub jobs: Arc<Mutex<Vec<Job>>>,
}

pub struct Job {
    pub id: String,
    pub progress: Arc<Progress>,
    pub status: Arc<Mutex<String>>,
    pub done: Arc<Mutex<Option<Result<(), String>>>>,
}

fn dir_size(p: &Path) -> u64 {
    std::fs::read_dir(p)
        .map(|rd| {
            rd.flatten()
                .map(|e| {
                    let p = e.path();
                    if p.is_dir() {
                        dir_size(&p)
                    } else {
                        e.metadata().map(|m| m.len()).unwrap_or(0)
                    }
                })
                .sum()
        })
        .unwrap_or(0)
}

pub fn find_on_path(exe: &str) -> Option<PathBuf> {
    let names: Vec<String> = if cfg!(windows) { vec![format!("{exe}.exe"), exe.to_string()] } else { vec![exe.to_string()] };
    let path = std::env::var_os("PATH")?;
    for dir in std::env::split_paths(&path) {
        for n in &names {
            let p = dir.join(n);
            if p.is_file() {
                return Some(p);
            }
        }
    }
    #[cfg(target_os = "macos")]
    for dir in ["/opt/homebrew/bin", "/usr/local/bin"] {
        let p = Path::new(dir).join(exe);
        if p.is_file() {
            return Some(p);
        }
    }
    None
}

fn find_in(dir: &Path, exe: &str) -> Option<PathBuf> {
    let want = if cfg!(windows) { format!("{exe}.exe") } else { exe.to_string() };
    let rd = std::fs::read_dir(dir).ok()?;
    for e in rd.flatten() {
        let p = e.path();
        if p.is_dir() {
            if let Some(f) = find_in(&p, exe) {
                return Some(f);
            }
        } else if p.file_name().map(|n| n.to_string_lossy().eq_ignore_ascii_case(&want)).unwrap_or(false) {
            return Some(p);
        }
    }
    None
}

impl Manager {
    pub fn new(modules_dir: PathBuf, shader_dir: PathBuf) -> Manager {
        Manager { modules_dir, shader_dir, jobs: Arc::new(Mutex::new(vec![])) }
    }

    pub fn state(&self, m: &Module) -> State {
        match m.kind {
            Kind::Shaders => {
                let names: Vec<String> = m
                    .sources
                    .iter()
                    .filter_map(|s| match s.fetch {
                        Fetch::File(n) => Some(n.to_string()),
                        _ => None,
                    })
                    .collect();
                let marker = self.shader_dir.join(format!(".{}.installed", m.id));
                let ok = if names.is_empty() { marker.exists() } else { names.iter().all(|n| self.shader_dir.join(n).exists()) };
                if ok {
                    let bytes: u64 = names.iter().filter_map(|n| std::fs::metadata(self.shader_dir.join(n)).ok()).map(|m| m.len()).sum();
                    State::Installed { bytes: if bytes == 0 { dir_size(&self.shader_dir) } else { bytes }, location: self.shader_dir.display().to_string() }
                } else {
                    State::NotInstalled
                }
            }
            Kind::Tool => {
                let dir = self.modules_dir.join(m.id);
                if let Some(exe) = m.exe {
                    if find_in(&dir, exe).is_some() {
                        return State::Installed { bytes: dir_size(&dir), location: dir.display().to_string() };
                    }
                    if let Some(p) = find_on_path(exe) {
                        return State::System(p);
                    }
                }
                State::NotInstalled
            }
        }
    }

    /// Path of a tool's executable, managed copy first, then the system.
    pub fn tool(&self, id: &str, exe: &str) -> Option<PathBuf> {
        find_in(&self.modules_dir.join(id), exe).or_else(|| find_on_path(exe))
    }

    pub fn remove(&self, m: &Module) -> Result<(), String> {
        match m.kind {
            Kind::Shaders => {
                for s in &m.sources {
                    if let Fetch::File(n) = s.fetch {
                        let _ = std::fs::remove_file(self.shader_dir.join(n));
                    }
                }
                if m.id == "anime4k" {
                    if let Ok(rd) = std::fs::read_dir(&self.shader_dir) {
                        for e in rd.flatten() {
                            if e.file_name().to_string_lossy().starts_with("Anime4K_") {
                                let _ = std::fs::remove_file(e.path());
                            }
                        }
                    }
                }
                let _ = std::fs::remove_file(self.shader_dir.join(format!(".{}.installed", m.id)));
                Ok(())
            }
            Kind::Tool => std::fs::remove_dir_all(self.modules_dir.join(m.id)).map_err(|e| e.to_string()),
        }
    }

    /// Start installing in the background. Poll `jobs` for progress.
    pub fn install(&self, m: Module, on_done: impl Fn() + Send + 'static) {
        let job = Job {
            id: m.id.to_string(),
            progress: Arc::new(Progress::default()),
            status: Arc::new(Mutex::new("Starting…".into())),
            done: Arc::new(Mutex::new(None)),
        };
        let (progress, status, done) = (job.progress.clone(), job.status.clone(), job.done.clone());
        self.jobs.lock().unwrap().retain(|j| j.id != m.id);
        self.jobs.lock().unwrap().push(job);
        let (modules_dir, shader_dir) = (self.modules_dir.clone(), self.shader_dir.clone());
        std::thread::spawn(move || {
            let r = install_blocking(&m, &modules_dir, &shader_dir, &progress, &status);
            *done.lock().unwrap() = Some(r);
            on_done();
        });
    }
}

fn install_blocking(m: &Module, modules_dir: &Path, shader_dir: &Path, progress: &Arc<Progress>, status: &Arc<Mutex<String>>) -> Result<(), String> {
    if m.sources.is_empty() {
        return Err(m.manual.unwrap_or("No download for this platform.").to_string());
    }
    let tmp = modules_dir.join(".downloads");
    std::fs::create_dir_all(&tmp).map_err(|e| e.to_string())?;
    let target = match m.kind {
        Kind::Shaders => shader_dir.to_path_buf(),
        Kind::Tool => modules_dir.join(m.id),
    };
    std::fs::create_dir_all(&target).map_err(|e| e.to_string())?;
    let n = m.sources.len();
    for (i, s) in m.sources.iter().enumerate() {
        let file_name = s.url.rsplit('/').next().unwrap_or("download");
        *status.lock().unwrap() = format!("Downloading {file_name} ({}/{n})", i + 1);
        let dl = tmp.join(file_name);
        let sum = net::download(s.url, &dl, progress)?;
        if let Some(sums_url) = s.sums_url {
            *status.lock().unwrap() = "Checking SHA-256…".into();
            let sums = net::get_text(sums_url)?;
            let expected = net::checksum_for(&sums, file_name).ok_or("The checksum list doesn't mention this file; not installing it.")?;
            if expected != sum {
                let _ = std::fs::remove_file(&dl);
                return Err("The download doesn't match its published SHA-256. It was deleted; try again later.".into());
            }
        }
        *status.lock().unwrap() = format!("Installing {file_name}");
        match s.fetch {
            Fetch::File(name) => {
                let dest = target.join(name);
                std::fs::copy(&dl, &dest).map_err(|e| e.to_string())?;
                #[cfg(unix)]
                {
                    use std::os::unix::fs::PermissionsExt;
                    if m.kind == Kind::Tool && !name.ends_with(".bin") {
                        let _ = std::fs::set_permissions(&dest, std::fs::Permissions::from_mode(0o755));
                    }
                }
            }
            Fetch::Zip(suffixes) => extract_zip(&dl, &target, suffixes, m.kind == Kind::Shaders)?,
            Fetch::TarGz => {
                let f = std::fs::File::open(&dl).map_err(|e| e.to_string())?;
                tar::Archive::new(flate2::read::GzDecoder::new(f)).unpack(&target).map_err(|e| format!("Can't unpack: {e}"))?;
            }
        }
        // Record what was installed so it can be shown and re-verified.
        let _ = std::fs::write(target.join(format!(".{}.sha256", file_name)), &sum);
        let _ = std::fs::remove_file(&dl);
    }
    let _ = std::fs::write(shader_dir.join(format!(".{}.installed", m.id)), "ok");
    *status.lock().unwrap() = "Installed".into();
    Ok(())
}

fn extract_zip(zip_path: &Path, target: &Path, suffixes: &[&str], flatten: bool) -> Result<(), String> {
    let f = std::fs::File::open(zip_path).map_err(|e| e.to_string())?;
    let mut z = zip::ZipArchive::new(f).map_err(|e| format!("Damaged archive: {e}"))?;
    for i in 0..z.len() {
        let mut entry = z.by_index(i).map_err(|e| e.to_string())?;
        if entry.is_dir() {
            continue;
        }
        let Some(rel) = entry.enclosed_name() else { continue };
        let name = rel.file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_default();
        if !suffixes.is_empty() && !suffixes.iter().any(|s| name.to_lowercase().ends_with(&s.to_lowercase())) {
            continue;
        }
        let out = if flatten || !suffixes.is_empty() { target.join(&name) } else { target.join(&rel) };
        if let Some(d) = out.parent() {
            std::fs::create_dir_all(d).map_err(|e| e.to_string())?;
        }
        let mut buf = Vec::new();
        entry.read_to_end(&mut buf).map_err(|e| e.to_string())?;
        std::fs::write(&out, buf).map_err(|e| e.to_string())?;
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            if let Some(mode) = entry.unix_mode() {
                let _ = std::fs::set_permissions(&out, std::fs::Permissions::from_mode(mode));
            }
        }
    }
    Ok(())
}

/// Is VapourSynth usable from mpv? We look for its tools; mpv loads the library itself.
pub fn vapoursynth_available() -> bool {
    if find_on_path("vspipe").is_some() {
        return true;
    }
    #[cfg(windows)]
    {
        for base in [std::env::var("ProgramFiles").unwrap_or_default(), std::env::var("LOCALAPPDATA").unwrap_or_default() + "\\Programs"] {
            if Path::new(&base).join("VapourSynth").join("core").exists() || Path::new(&base).join("VapourSynth").join("vapoursynth.dll").exists() {
                return true;
            }
        }
    }
    false
}
