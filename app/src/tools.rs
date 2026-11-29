//! Offline jobs run as separate processes (SPEC §2 worker isolation): FFmpeg muxing and burn-in,
//! offline frame interpolation (FFmpeg minterpolate or RIFE ncnn), offline upscaling (Real-ESRGAN),
//! and Whisper speech-to-text. Each job reports progress and can be cancelled; a crash never touches playback.

use std::io::{BufRead, BufReader};
use std::path::{Path, PathBuf};
use std::process::{Child, Command, Stdio};
use std::sync::{Arc, Mutex};

#[derive(Debug, Clone, PartialEq)]
pub enum JobState {
    Running,
    Done(PathBuf),
    Failed(String),
    Cancelled,
}

pub struct Job {
    pub title: String,
    pub progress: Arc<Mutex<f32>>,
    pub detail: Arc<Mutex<String>>,
    pub state: Arc<Mutex<JobState>>,
    child: Arc<Mutex<Option<Child>>>,
    cancel: Arc<std::sync::atomic::AtomicBool>,
}

impl Job {
    pub fn cancel(&self) {
        self.cancel.store(true, std::sync::atomic::Ordering::Relaxed);
        if let Some(c) = self.child.lock().unwrap().as_mut() {
            let _ = c.kill();
        }
    }
    pub fn state(&self) -> JobState {
        self.state.lock().unwrap().clone()
    }
}

fn no_window(cmd: &mut Command) -> &mut Command {
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        cmd.creation_flags(0x0800_0000); // CREATE_NO_WINDOW
    }
    cmd
}

/// One step of a job: a program with arguments, and how much of the bar it covers.
struct Step {
    program: PathBuf,
    args: Vec<String>,
    weight: f32,
    /// Duration in seconds for ffmpeg `-progress` parsing (0 = unknown).
    duration: f64,
    label: String,
}

fn run_steps(title: String, steps: Vec<Step>, output: PathBuf, cleanup: Vec<PathBuf>, on_done: impl Fn() + Send + 'static) -> Job {
    let job = Job {
        title,
        progress: Arc::new(Mutex::new(0.0)),
        detail: Arc::new(Mutex::new(String::new())),
        state: Arc::new(Mutex::new(JobState::Running)),
        child: Arc::new(Mutex::new(None)),
        cancel: Arc::new(std::sync::atomic::AtomicBool::new(false)),
    };
    let (progress, detail, state, child, cancel) = (job.progress.clone(), job.detail.clone(), job.state.clone(), job.child.clone(), job.cancel.clone());
    std::thread::spawn(move || {
        let total: f32 = steps.iter().map(|s| s.weight).sum::<f32>().max(0.0001);
        let mut base = 0.0f32;
        let mut result: Result<(), String> = Ok(());
        let started = std::time::Instant::now();
        for s in steps {
            if cancel.load(std::sync::atomic::Ordering::Relaxed) {
                result = Err("cancelled".into());
                break;
            }
            *detail.lock().unwrap() = s.label.clone();
            let mut cmd = Command::new(&s.program);
            cmd.args(&s.args).stdin(Stdio::null()).stdout(Stdio::piped()).stderr(Stdio::piped());
            no_window(&mut cmd);
            let mut c = match cmd.spawn() {
                Ok(c) => c,
                Err(e) => {
                    result = Err(format!("Couldn't start {}: {e}", s.program.display()));
                    break;
                }
            };
            let stdout = c.stdout.take();
            let stderr = c.stderr.take();
            *child.lock().unwrap() = Some(c);
            let tail = Arc::new(Mutex::new(Vec::<String>::new()));
            let tail2 = tail.clone();
            let err_thread = std::thread::spawn(move || {
                if let Some(e) = stderr {
                    for line in BufReader::new(e).lines().map_while(Result::ok) {
                        let mut t = tail2.lock().unwrap();
                        t.push(line);
                        if t.len() > 30 {
                            t.remove(0);
                        }
                    }
                }
            });
            if let Some(o) = stdout {
                for line in BufReader::new(o).lines().map_while(Result::ok) {
                    // ffmpeg -progress pipe:1 → out_time_us=12345678
                    if let Some(us) = line.strip_prefix("out_time_us=").or_else(|| line.strip_prefix("out_time_ms=")) {
                        if let (Ok(us), true) = (us.trim().parse::<f64>(), s.duration > 0.0) {
                            let f = ((us / 1e6) / s.duration).clamp(0.0, 1.0) as f32;
                            *progress.lock().unwrap() = (base + f * s.weight) / total;
                            let elapsed = started.elapsed().as_secs_f32();
                            let p = *progress.lock().unwrap();
                            if p > 0.02 {
                                *detail.lock().unwrap() = format!("{} · about {} left", s.label, crate::util::fmt_time((elapsed / p - elapsed) as f64));
                            }
                        }
                    } else if let Some(pct) = line.trim().strip_suffix('%').and_then(|p| p.trim().parse::<f32>().ok()) {
                        *progress.lock().unwrap() = (base + pct / 100.0 * s.weight) / total;
                    }
                }
            }
            let status = child.lock().unwrap().as_mut().map(|c| c.wait());
            let _ = err_thread.join();
            *child.lock().unwrap() = None;
            match status {
                Some(Ok(st)) if st.success() => {}
                _ if cancel.load(std::sync::atomic::Ordering::Relaxed) => {
                    result = Err("cancelled".into());
                    break;
                }
                _ => {
                    let t = tail.lock().unwrap();
                    let last: Vec<&String> = t.iter().rev().take(3).collect();
                    result = Err(format!("{} failed: {}", s.label, last.into_iter().rev().cloned().collect::<Vec<_>>().join(" | ")));
                    break;
                }
            }
            base += s.weight;
            *progress.lock().unwrap() = base / total;
        }
        for p in cleanup {
            let _ = if p.is_dir() { std::fs::remove_dir_all(&p) } else { std::fs::remove_file(&p) };
        }
        *state.lock().unwrap() = match result {
            Ok(()) => JobState::Done(output),
            Err(e) if e == "cancelled" => {
                let _ = std::fs::remove_file(&output);
                JobState::Cancelled
            }
            Err(e) => JobState::Failed(e),
        };
        on_done();
    });
    job
}

fn ff(ffmpeg: &Path, args: &[&str], duration: f64, weight: f32, label: &str) -> Step {
    let mut a = vec!["-hide_banner".to_string(), "-nostats".into(), "-y".into(), "-progress".into(), "pipe:1".into()];
    a.extend(args.iter().map(|s| s.to_string()));
    Step { program: ffmpeg.to_path_buf(), args: a, weight, duration, label: label.into() }
}

fn sibling(input: &Path, suffix: &str, ext: &str) -> PathBuf {
    let stem = input.file_stem().unwrap_or_default().to_string_lossy();
    input.with_file_name(format!("{stem}.{suffix}.{ext}"))
}

/// Soft-embed subtitles: stream copy, new file, original untouched.
pub fn soft_embed(ffmpeg: &Path, video: &Path, subs: &[(PathBuf, String)], duration: f64, on_done: impl Fn() + Send + 'static) -> Job {
    let mp4 = video.extension().map(|e| e.eq_ignore_ascii_case("mp4") || e.eq_ignore_ascii_case("m4v")).unwrap_or(false);
    let out = sibling(video, "subs", if mp4 { "mp4" } else { "mkv" });
    let mut args: Vec<String> = vec!["-i".into(), video.display().to_string()];
    for (s, _) in subs {
        args.extend(["-i".into(), s.display().to_string()]);
    }
    args.extend(["-map".into(), "0".into()]);
    for i in 0..subs.len() {
        args.extend(["-map".into(), format!("{}", i + 1)]);
    }
    args.extend(["-c".into(), "copy".into()]);
    if mp4 {
        args.extend(["-c:s".into(), "mov_text".into()]);
    }
    let existing = 0; // new subtitle streams are appended after existing ones; flags apply by output index
    for (i, (_, lang)) in subs.iter().enumerate() {
        if !lang.is_empty() {
            args.extend([format!("-metadata:s:s:{}", existing + i), format!("language={lang}")]);
        }
    }
    args.push(out.display().to_string());
    let refs: Vec<&str> = args.iter().map(String::as_str).collect();
    run_steps("Embed subtitles".into(), vec![ff(ffmpeg, &refs, duration, 1.0, "Muxing (no re-encode)")], out.clone(), vec![], on_done)
}

pub fn encoders() -> &'static [(&'static str, &'static str)] {
    &[
        ("libx264", "x264 (CPU, works everywhere)"),
        ("libx265", "x265 (CPU, smaller files)"),
        ("h264_nvenc", "NVIDIA NVENC H.264"),
        ("hevc_nvenc", "NVIDIA NVENC HEVC"),
        ("h264_qsv", "Intel Quick Sync H.264"),
        ("h264_amf", "AMD AMF H.264"),
        ("h264_videotoolbox", "Apple VideoToolbox H.264"),
    ]
}

fn quality_args(encoder: &str, crf: u32) -> Vec<String> {
    match encoder {
        "libx264" | "libx265" => vec!["-preset".into(), "medium".into(), "-crf".into(), crf.to_string()],
        e if e.contains("nvenc") => vec!["-preset".into(), "p5".into(), "-cq".into(), crf.to_string()],
        e if e.contains("qsv") => vec!["-global_quality".into(), crf.to_string()],
        e if e.contains("amf") => vec!["-quality".into(), "quality".into(), "-qp_i".into(), crf.to_string(), "-qp_p".into(), crf.to_string()],
        _ => vec!["-b:v".into(), "8M".into()],
    }
}

fn filter_path(p: &Path) -> String {
    // ffmpeg filter arguments need ':' and '\' escaped.
    p.display().to_string().replace('\\', "/").replace(':', "\\:").replace('\'', "\\'")
}

/// Hard burn-in: re-encode with subtitles drawn into the picture.
pub fn burn_in(ffmpeg: &Path, video: &Path, sub: &Path, encoder: &str, crf: u32, trim: Option<(f64, f64)>, duration: f64, on_done: impl Fn() + Send + 'static) -> Job {
    let out = sibling(video, "burned", "mp4");
    let mut args: Vec<String> = vec![];
    if let Some((a, _)) = trim {
        args.extend(["-ss".into(), format!("{a:.3}")]);
    }
    args.extend(["-i".into(), video.display().to_string()]);
    if let Some((a, b)) = trim {
        args.extend(["-t".into(), format!("{:.3}", b - a)]);
    }
    let filt = if crate::series::has_ext(sub, &["ass", "ssa"]) { format!("ass='{}'", filter_path(sub)) } else { format!("subtitles='{}'", filter_path(sub)) };
    args.extend(["-vf".into(), filt, "-c:v".into(), encoder.into()]);
    args.extend(quality_args(encoder, crf));
    args.extend(["-c:a".into(), "aac".into(), "-b:a".into(), "192k".into(), out.display().to_string()]);
    let refs: Vec<&str> = args.iter().map(String::as_str).collect();
    let d = trim.map(|(a, b)| b - a).unwrap_or(duration);
    run_steps("Burn in subtitles".into(), vec![ff(ffmpeg, &refs, d, 1.0, &format!("Encoding with {encoder}"))], out.clone(), vec![], on_done)
}

/// Offline interpolation with FFmpeg's motion-compensated minterpolate (any machine).
pub fn interpolate_ffmpeg(ffmpeg: &Path, video: &Path, fps: f64, encoder: &str, duration: f64, on_done: impl Fn() + Send + 'static) -> Job {
    let out = sibling(video, &format!("{}fps", fps.round()), "mkv");
    let vf = format!("minterpolate=fps={fps}:mi_mode=mci:mc_mode=aobmc:me_mode=bidir:vsbmc=1:scd=fdiff");
    let mut args: Vec<String> = vec!["-i".into(), video.display().to_string(), "-map".into(), "0:v:0".into(), "-map".into(), "0:a?".into(), "-map".into(), "0:s?".into(), "-vf".into(), vf, "-c:v".into(), encoder.into()];
    args.extend(quality_args(encoder, 18));
    args.extend(["-c:a".into(), "copy".into(), "-c:s".into(), "copy".into(), out.display().to_string()]);
    let refs: Vec<&str> = args.iter().map(String::as_str).collect();
    run_steps("Smooth copy (FFmpeg)".into(), vec![ff(ffmpeg, &refs, duration, 1.0, "Interpolating frames")], out.clone(), vec![], on_done)
}

/// Offline RIFE: extract frames, interpolate with rife-ncnn-vulkan, re-encode with the original audio.
pub fn interpolate_rife(ffmpeg: &Path, rife: &Path, video: &Path, src_fps: f64, factor: u32, encoder: &str, duration: f64, work: &Path, on_done: impl Fn() + Send + 'static) -> Job {
    let out = sibling(video, &format!("rife{factor}x"), "mkv");
    let (fin, fout) = (work.join("in"), work.join("out"));
    let _ = std::fs::create_dir_all(&fin);
    let _ = std::fs::create_dir_all(&fout);
    let frames = (duration * src_fps).round().max(1.0) as u64;
    let extract = ff(ffmpeg, &["-i", &video.display().to_string(), "-map", "0:v:0", "-vsync", "0", &format!("{}/%08d.png", fin.display())], duration, 1.0, "Extracting frames");
    let rife_model = rife.parent().map(|d| d.join("rife-v4.6")).filter(|p| p.exists()).map(|p| p.display().to_string()).unwrap_or_else(|| "rife-v4.6".into());
    let interp = Step {
        program: rife.to_path_buf(),
        args: vec!["-i".into(), fin.display().to_string(), "-o".into(), fout.display().to_string(), "-n".into(), (frames * factor as u64).to_string(), "-m".into(), rife_model],
        weight: 6.0,
        duration: 0.0,
        label: format!("RIFE on the GPU ({frames} → {} frames)", frames * factor as u64),
    };
    let out_fps = format!("{:.6}", src_fps * factor as f64);
    let mut enc: Vec<String> = vec!["-framerate".into(), out_fps, "-i".into(), format!("{}/%08d.png", fout.display()), "-i".into(), video.display().to_string(), "-map".into(), "0:v".into(), "-map".into(), "1:a?".into(), "-map".into(), "1:s?".into(), "-c:v".into(), encoder.into()];
    enc.extend(quality_args(encoder, 18));
    enc.extend(["-pix_fmt".into(), "yuv420p".into(), "-c:a".into(), "copy".into(), "-c:s".into(), "copy".into(), "-shortest".into(), out.display().to_string()]);
    let refs: Vec<&str> = enc.iter().map(String::as_str).collect();
    let encode = ff(ffmpeg, &refs, duration, 2.0, "Encoding");
    run_steps("Smooth copy (RIFE)".into(), vec![extract, interp, encode], out.clone(), vec![work.to_path_buf()], on_done)
}

/// Offline Real-ESRGAN upscale.
pub fn upscale_esrgan(ffmpeg: &Path, esrgan: &Path, video: &Path, src_fps: f64, scale: u32, anime: bool, encoder: &str, duration: f64, work: &Path, on_done: impl Fn() + Send + 'static) -> Job {
    let out = sibling(video, &format!("esrgan{scale}x"), "mkv");
    let (fin, fout) = (work.join("in"), work.join("out"));
    let _ = std::fs::create_dir_all(&fin);
    let _ = std::fs::create_dir_all(&fout);
    let extract = ff(ffmpeg, &["-i", &video.display().to_string(), "-map", "0:v:0", "-vsync", "0", &format!("{}/%08d.png", fin.display())], duration, 1.0, "Extracting frames");
    let model = if anime { "realesr-animevideov3" } else { "realesrgan-x4plus" };
    let up = Step {
        program: esrgan.to_path_buf(),
        args: vec!["-i".into(), fin.display().to_string(), "-o".into(), fout.display().to_string(), "-n".into(), model.into(), "-s".into(), scale.to_string(), "-f".into(), "png".into()],
        weight: 8.0,
        duration: 0.0,
        label: format!("Real-ESRGAN {scale}× ({model})"),
    };
    let mut enc: Vec<String> = vec!["-framerate".into(), format!("{src_fps:.6}"), "-i".into(), format!("{}/%08d.png", fout.display()), "-i".into(), video.display().to_string(), "-map".into(), "0:v".into(), "-map".into(), "1:a?".into(), "-map".into(), "1:s?".into(), "-c:v".into(), encoder.into()];
    enc.extend(quality_args(encoder, 18));
    enc.extend(["-pix_fmt".into(), "yuv420p".into(), "-c:a".into(), "copy".into(), "-c:s".into(), "copy".into(), "-shortest".into(), out.display().to_string()]);
    let refs: Vec<&str> = enc.iter().map(String::as_str).collect();
    let encode = ff(ffmpeg, &refs, duration, 2.0, "Encoding");
    run_steps("Upscale (Real-ESRGAN)".into(), vec![extract, up, encode], out.clone(), vec![work.to_path_buf()], on_done)
}

/// Whisper: 16 kHz mono WAV, then whisper.cpp → SRT next to the video (marked machine-generated).
pub fn whisper(ffmpeg: &Path, whisper_cli: &Path, model: &Path, video: &Path, translate: bool, duration: f64, work: &Path, on_done: impl Fn() + Send + 'static) -> Job {
    let _ = std::fs::create_dir_all(work);
    let wav = work.join("audio.wav");
    let stem = video.file_stem().unwrap_or_default().to_string_lossy().to_string();
    let out_base = video.with_file_name(format!("{stem}.whisper"));
    let out = out_base.with_extension("whisper.srt");
    let audio = ff(ffmpeg, &["-i", &video.display().to_string(), "-vn", "-ac", "1", "-ar", "16000", "-c:a", "pcm_s16le", &wav.display().to_string()], duration, 1.0, "Extracting audio");
    let mut args = vec!["-m".into(), model.display().to_string(), "-f".into(), wav.display().to_string(), "-osrt".into(), "-of".into(), out_base.display().to_string(), "-pp".into(), "-l".into(), "auto".into()];
    if translate {
        args.push("-tr".into());
    }
    let w = Step { program: whisper_cli.to_path_buf(), args, weight: 8.0, duration: 0.0, label: "Transcribing (machine-generated subtitles)".into() };
    run_steps("Speech to text (Whisper)".into(), vec![audio, w], out.with_file_name(format!("{stem}.whisper.srt")), vec![work.to_path_buf()], on_done)
}
