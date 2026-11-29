//! Upscaling (SPEC §8) and frame generation (SPEC §9), expressed as mpv configuration.
//!
//! Everything here is pure: it turns settings + detected capabilities into a `Plan`
//! that `player.rs` applies. That keeps the decisions testable and explainable in the UI.

use crate::config::{FrameGen, Upscaling};
use std::path::{Path, PathBuf};

#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord)]
pub enum GpuTier {
    /// Software renderer (llvmpipe, Microsoft Basic Render): shaders disabled.
    Unsupported,
    Low,
    Mid,
    High,
}

impl GpuTier {
    pub fn from_renderer(renderer: &str, vendor: &str) -> GpuTier {
        let r = format!("{renderer} {vendor}").to_lowercase();
        if r.contains("llvmpipe") || r.contains("softpipe") || r.contains("swiftshader") || r.contains("basic render") || r.contains("software") {
            GpuTier::Unsupported
        } else if ["rtx", "rx 6", "rx 7", "rx 9", "radeon pro", "apple m2", "apple m3", "apple m4", "apple m5", "arc a7", "arc b", "quadro rtx", "titan"].iter().any(|k| r.contains(k)) {
            GpuTier::High
        } else if ["gtx", "rx 5", "apple m1", "arc", "radeon rx", "iris xe", "radeon 7", "radeon 8", "radeon 6"].iter().any(|k| r.contains(k)) {
            GpuTier::Mid
        } else {
            GpuTier::Low
        }
    }
    pub fn label(self) -> &'static str {
        match self {
            GpuTier::Unsupported => "No GPU acceleration",
            GpuTier::Low => "Low",
            GpuTier::Mid => "Mid",
            GpuTier::High => "High",
        }
    }
}

/// What the machine can do, discovered at runtime.
#[derive(Debug, Clone)]
pub struct Caps {
    pub gpu: GpuTier,
    pub gpu_name: String,
    /// mpv was built with VapourSynth and the Python bridge loads.
    pub vapoursynth: bool,
    pub shader_dir: PathBuf,
}

impl Caps {
    pub fn shader(&self, name: &str) -> Option<PathBuf> {
        let p = self.shader_dir.join(name);
        p.exists().then_some(p)
    }
}

// ---------------------------------------------------------------- Upscaling

#[derive(Debug, Clone, Copy)]
pub struct UpscalePreset {
    pub id: &'static str,
    pub name: &'static str,
    pub summary: &'static str,
    pub load: &'static str,
    pub min_tier: GpuTier,
}

pub const UPSCALE_PRESETS: &[UpscalePreset] = &[
    UpscalePreset { id: "off", name: "Off", summary: "Bilinear. Lowest cost.", load: "None", min_tier: GpuTier::Unsupported },
    UpscalePreset { id: "light", name: "Light", summary: "AMD FSR 1.0 (EASU + RCAS), or Spline36 without the shader pack.", load: "Low", min_tier: GpuTier::Low },
    UpscalePreset { id: "balanced", name: "Balanced", summary: "FSRCNNX 8-layer neural scaler for luma, EWA Lanczos for chroma.", load: "Medium", min_tier: GpuTier::Mid },
    UpscalePreset { id: "anime", name: "Anime", summary: "Anime4K Mode A: restore, then upscale line art.", load: "Medium to high", min_tier: GpuTier::Mid },
    UpscalePreset { id: "quality", name: "High quality", summary: "RAVU zoom (r3) with SSimSuperRes, SSIM downscaling.", load: "High", min_tier: GpuTier::Mid },
    UpscalePreset { id: "nnedi3", name: "NNEDI3", summary: "NNEDI3 64 neurons. Very clean edges, heavy.", load: "Very high", min_tier: GpuTier::High },
    UpscalePreset { id: "sharp", name: "Sharpen only", summary: "Lanczos with AMD CAS sharpening.", load: "Low", min_tier: GpuTier::Low },
    UpscalePreset { id: "nvidia", name: "NVIDIA Image Scaling", summary: "NIS-style scaler and sharpener as a shader (any GPU).", load: "Low", min_tier: GpuTier::Low },
    UpscalePreset { id: "pixel", name: "Pixel art", summary: "Nearest neighbour, so pixels stay square.", load: "None", min_tier: GpuTier::Unsupported },
    UpscalePreset { id: "custom", name: "Custom", summary: "Only the scaler and shaders you choose.", load: "Depends", min_tier: GpuTier::Unsupported },
];

pub fn upscale_preset(id: &str) -> &'static UpscalePreset {
    UPSCALE_PRESETS.iter().find(|p| p.id == id).unwrap_or(&UPSCALE_PRESETS[2])
}

/// Built-in mpv scalers selectable in Custom.
pub const SCALERS: &[(&str, &str)] = &[
    ("bilinear", "Bilinear"),
    ("bicubic", "Bicubic"),
    ("spline36", "Spline36"),
    ("lanczos", "Lanczos"),
    ("ewa_lanczos", "EWA Lanczos (Jinc)"),
    ("ewa_lanczossharp", "EWA Lanczos sharp"),
    ("mitchell", "Mitchell"),
    ("catmull_rom", "Catmull-Rom"),
    ("nearest", "Nearest (pixel art)"),
];

#[derive(Debug, Clone, Default, PartialEq)]
pub struct UpscalePlan {
    pub scale: String,
    pub cscale: String,
    pub dscale: String,
    pub shaders: Vec<PathBuf>,
    pub correct_downscaling: bool,
    pub sigmoid: bool,
    /// What actually runs, in words (for the stats overlay and the quick panel).
    pub summary: String,
    /// Why something was replaced, if it was.
    pub note: Option<String>,
}

pub fn plan_upscale(u: &Upscaling, caps: &Caps, src_h: u32, out_h: u32) -> UpscalePlan {
    let preset = upscale_preset(&u.preset);
    let mut plan = UpscalePlan {
        scale: "ewa_lanczossharp".into(),
        cscale: "ewa_lanczossharp".into(),
        dscale: "mitchell".into(),
        correct_downscaling: true,
        sigmoid: true,
        summary: preset.name.to_string(),
        ..Default::default()
    };
    if caps.gpu == GpuTier::Unsupported {
        plan.scale = "lanczos".into();
        plan.cscale = "bilinear".into();
        plan.dscale = "bilinear".into();
        plan.sigmoid = false;
        plan.summary = "Lanczos (software renderer)".into();
        if preset.id != "off" && preset.id != "pixel" {
            plan.note = Some("No GPU acceleration found, so shader presets are off. Lanczos is used instead.".into());
        }
        return plan;
    }
    if caps.gpu < preset.min_tier {
        plan.note = Some(format!("{} may be too heavy for this GPU ({}). Try Light if frames drop.", preset.name, caps.gpu.label()));
    }
    // Skip upscaling shaders when the video is already at least as tall as the output.
    let upscaling = src_h == 0 || out_h == 0 || src_h < out_h;
    let mut missing = Vec::new();
    let mut add = |plan: &mut UpscalePlan, name: &str| match caps.shader(name) {
        Some(p) => plan.shaders.push(p),
        None => missing.push(name.to_string()),
    };
    match preset.id {
        "off" => {
            plan.scale = "bilinear".into();
            plan.cscale = "bilinear".into();
            plan.dscale = "bilinear".into();
            plan.sigmoid = false;
            plan.correct_downscaling = false;
        }
        "pixel" => {
            plan.scale = "nearest".into();
            plan.cscale = "nearest".into();
            plan.dscale = "nearest".into();
            plan.sigmoid = false;
        }
        "light" => {
            plan.scale = "spline36".into();
            plan.cscale = "spline36".into();
            if upscaling {
                add(&mut plan, "FSR.glsl");
            }
        }
        "balanced" => {
            if upscaling {
                add(&mut plan, "FSRCNNX_x2_8-0-4-1.glsl");
            }
        }
        "anime" => {
            if upscaling {
                for s in [
                    "Anime4K_Clamp_Highlights.glsl",
                    "Anime4K_Restore_CNN_M.glsl",
                    "Anime4K_Upscale_CNN_x2_M.glsl",
                    "Anime4K_AutoDownscalePre_x2.glsl",
                    "Anime4K_AutoDownscalePre_x4.glsl",
                    "Anime4K_Upscale_CNN_x2_S.glsl",
                ] {
                    add(&mut plan, s);
                }
            }
        }
        "quality" => {
            if upscaling {
                add(&mut plan, "ravu-zoom-ar-r3.hook");
                add(&mut plan, "SSimSuperRes.glsl");
            } else {
                add(&mut plan, "SSimDownscaler.glsl");
                plan.dscale = "mitchell".into();
                plan.correct_downscaling = true;
            }
        }
        "nnedi3" => {
            if upscaling {
                add(&mut plan, "nnedi3-nns64-win8x6.hook");
            }
        }
        "sharp" => {
            plan.scale = "lanczos".into();
            add(&mut plan, "CAS.glsl");
        }
        "nvidia" => {
            if upscaling {
                add(&mut plan, "NVScaler.glsl");
            } else {
                add(&mut plan, "NVSharpen.glsl");
            }
        }
        _ => {}
    }
    for c in u.custom_shaders.iter().filter(|c| c.enabled) {
        let p = PathBuf::from(&c.path);
        if p.exists() {
            plan.shaders.push(p);
        } else {
            missing.push(c.path.clone());
        }
    }
    if !missing.is_empty() {
        plan.note = Some(format!(
            "{} isn't installed yet, so {} uses EWA Lanczos for now. Install the shader pack in Settings › Modules.",
            missing.join(", "),
            preset.name
        ));
        if plan.shaders.is_empty() && preset.id != "custom" {
            plan.summary = format!("{} (fallback: EWA Lanczos)", preset.name);
        }
    }
    if !upscaling && plan.shaders.is_empty() && !matches!(preset.id, "off" | "pixel") {
        plan.summary = format!("{} (source already at display size)", preset.name);
    }
    plan
}

/// Presets ordered from heaviest to lightest, for automatic step-down.
pub fn lighter_upscale(id: &str) -> Option<&'static str> {
    match id {
        "nnedi3" => Some("quality"),
        "quality" | "anime" => Some("balanced"),
        "balanced" => Some("light"),
        "light" | "nvidia" | "sharp" => Some("off"),
        _ => None,
    }
}

// ---------------------------------------------------------------- Frame generation

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Tier {
    Off,
    Blend,
    Flow,
    Rife,
    Cpu,
}

impl Tier {
    pub fn parse(s: &str) -> Option<Tier> {
        Some(match s {
            "blend" | "t0" => Tier::Blend,
            "flow" | "t1" => Tier::Flow,
            "rife" | "t2" => Tier::Rife,
            "cpu" | "t3" => Tier::Cpu,
            "off" => Tier::Off,
            _ => return None,
        })
    }
    pub fn id(self) -> &'static str {
        match self {
            Tier::Off => "off",
            Tier::Blend => "blend",
            Tier::Flow => "flow",
            Tier::Rife => "rife",
            Tier::Cpu => "cpu",
        }
    }
    pub fn label(self) -> &'static str {
        match self {
            Tier::Off => "Off",
            Tier::Blend => "T0 Blend",
            Tier::Flow => "T1 Motion flow",
            Tier::Rife => "T2 RIFE AI",
            Tier::Cpu => "T3 CPU",
        }
    }
    /// Next lighter tier for automatic step-down (SPEC §9.2).
    pub fn lighter(self) -> Tier {
        match self {
            Tier::Rife => Tier::Flow,
            Tier::Flow => Tier::Blend,
            Tier::Cpu => Tier::Blend,
            Tier::Blend | Tier::Off => Tier::Off,
        }
    }
}

pub const TIERS: &[(Tier, &str, &str)] = &[
    (Tier::Blend, "Blends neighbouring frames in step with the display. Any GPU.", "Cheapest; a little soft on fast motion."),
    (Tier::Flow, "Motion-compensated in-between frames (MVTools via VapourSynth).", "Best balance. Needs VapourSynth with MVTools."),
    (Tier::Rife, "RIFE neural interpolation on the GPU through Vulkan (VapourSynth plugin).", "Highest quality and cost. Needs the RIFE plugin."),
    (Tier::Cpu, "FFmpeg motion interpolation on the CPU.", "Works anywhere; practical for SD/720p at 2×."),
];

#[derive(Debug, Clone, PartialEq)]
pub struct FgPlan {
    pub tier: Tier,
    pub interpolation: bool,
    pub tscale: String,
    pub video_sync: String,
    /// mpv `vf` value to set (empty = clear).
    pub vf: String,
    /// The filter needs frames in system memory (hwdec copy-back).
    pub needs_copy: bool,
    pub target_fps: f64,
    pub multiplier: f64,
    pub status: String,
    pub reason: Option<String>,
    /// VapourSynth script to write before applying `vf`.
    pub script: Option<String>,
}

pub struct FgInputs<'a> {
    pub fg: &'a FrameGen,
    pub caps: &'a Caps,
    pub source_fps: f64,
    pub display_fps: f64,
    pub height: u32,
    pub on_battery: bool,
    pub script_path: &'a Path,
    pub status_path: &'a Path,
}

fn off(reason: Option<String>) -> FgPlan {
    FgPlan {
        tier: Tier::Off,
        interpolation: false,
        tscale: "oversample".into(),
        video_sync: "audio".into(),
        vf: String::new(),
        needs_copy: false,
        target_fps: 0.0,
        multiplier: 1.0,
        status: "FG off".into(),
        reason,
        script: None,
    }
}

pub fn resolve_auto(caps: &Caps) -> Tier {
    match caps.gpu {
        GpuTier::Unsupported => Tier::Cpu,
        GpuTier::High if caps.vapoursynth => Tier::Flow,
        GpuTier::Mid if caps.vapoursynth => Tier::Flow,
        _ => Tier::Blend,
    }
}

pub fn quality_params(q: &str, performance: bool) -> (u32, u32, u32) {
    // (block size, search param, pel)
    let q = if performance { "fast" } else { q };
    match q {
        "fast" => (32, 1, 1),
        "quality" => (8, 2, 2),
        "ultra" => (8, 3, 4),
        _ => (16, 2, 2),
    }
}

pub fn plan_framegen(i: &FgInputs) -> FgPlan {
    let fg = i.fg;
    if !fg.enabled {
        return off(None);
    }
    if fg.pause_on_battery && i.on_battery {
        return FgPlan { status: "FG paused".into(), ..off(Some("On battery power".into())) };
    }
    if i.source_fps > 0.0 && i.source_fps > fg.max_source_fps {
        return FgPlan { status: "FG paused".into(), ..off(Some(format!("Source is already {:.0} fps", i.source_fps))) };
    }
    if i.source_fps > 0.0 && i.source_fps < fg.min_source_fps {
        return FgPlan { status: "FG paused".into(), ..off(Some(format!("Source is only {:.1} fps; too few frames to interpolate well", i.source_fps))) };
    }
    let display = if i.display_fps > 1.0 { i.display_fps } else { 60.0 };
    let src = if i.source_fps > 1.0 { i.source_fps } else { 23.976 };
    let mut tier = Tier::parse(&fg.tier).unwrap_or_else(|| resolve_auto(i.caps));
    let mut reason = None;
    if matches!(tier, Tier::Flow | Tier::Rife) && !i.caps.vapoursynth {
        reason = Some(format!("{} needs VapourSynth, which wasn't found. Using T0 Blend.", tier.label()));
        tier = Tier::Blend;
    }
    if tier == Tier::Blend && i.caps.gpu == GpuTier::Unsupported {
        reason = Some("No GPU acceleration: using T3 CPU instead of Blend.".into());
        tier = Tier::Cpu;
    }
    if tier == Tier::Cpu && i.height > 720 && fg.mode == "adaptive" {
        reason.get_or_insert_with(|| format!("CPU interpolation at {}p is slow; expect dropped frames. Try offline mode for a smooth file.", i.height));
    }
    let mut target = if fg.mode == "fixed" {
        src * fg.multiplier.clamp(2, 8) as f64
    } else if fg.target_fps > 1.0 {
        fg.target_fps
    } else {
        display
    };
    if tier == Tier::Cpu && target > 60.0 {
        // CPU motion interpolation can't sustain high refresh rates; 60 fps is the practical ceiling.
        target = 60.0_f64.max(src);
        reason.get_or_insert_with(|| "T3 CPU is capped at 60 fps; use T0-T2 for higher refresh rates.".into());
    }
    let multiplier = target / src;
    let scd = (fg.scene_change.clamp(0.0, 1.0) * 400.0 + 100.0).round() as u32; // MVTools thSCD1 range
    let (blk, search, pel) = quality_params(&fg.quality, fg.performance_mode);
    let blk = if fg.content == "animation" { blk.max(16) } else { blk };
    let blk = match fg.flow_scale {
        0..=45 => blk.max(32),
        46..=65 => blk.max(16),
        _ => blk,
    };
    let animation = fg.content == "animation";
    let screen = fg.content == "screen";
    let mut plan = FgPlan {
        tier,
        interpolation: false,
        tscale: fg.blend_kernel.clone(),
        video_sync: "display-resample".into(),
        vf: String::new(),
        needs_copy: false,
        target_fps: target,
        multiplier,
        status: format!("{:.3} → {:.0} fps ({:.2}×, {})", src, target, multiplier, tier.label()),
        reason,
        script: None,
    };
    match tier {
        Tier::Off => return off(None),
        Tier::Blend => {
            plan.interpolation = true;
            plan.target_fps = display;
            plan.multiplier = display / src;
            plan.status = format!("{:.3} → {:.0} fps ({:.2}×, T0 Blend · {})", src, display, display / src, fg.blend_kernel);
        }
        Tier::Cpu => {
            let mode = if fg.performance_mode || i.height > 1080 { "blend" } else { "mci" };
            let scd_threshold = 5.0 + fg.scene_change.clamp(0.0, 1.0) * 15.0;
            plan.vf = format!(
                "lavfi=[minterpolate=fps={:.3}:mi_mode={mode}:mc_mode=aobmc:me_mode=bidir:vsbmc=1:scd=fdiff:scd_threshold={scd_threshold:.1}]",
                target
            );
            plan.needs_copy = true;
            plan.video_sync = "audio".into();
        }
        Tier::Flow | Tier::Rife => {
            plan.script = Some(vapoursynth_script(VsParams {
                rife: tier == Tier::Rife,
                target,
                blk,
                search,
                pel,
                thscd1: scd,
                animation,
                screen,
                model: &fg.rife_model,
                status_path: i.status_path,
            }));
            plan.vf = format!("vapoursynth=file={}:buffered-frames=4:concurrent-frames=auto", mpv_escape_path(i.script_path));
            plan.needs_copy = true;
            plan.video_sync = "audio".into();
        }
    }
    plan
}

/// Paths inside `vf` strings must not contain unescaped `:` or `,`; mpv's `%len%` quoting handles anything.
pub fn mpv_escape_path(p: &Path) -> String {
    let s = p.to_string_lossy().replace('\\', "/");
    format!("%{}%{}", s.len(), s)
}

struct VsParams<'a> {
    rife: bool,
    target: f64,
    blk: u32,
    search: u32,
    pel: u32,
    thscd1: u32,
    animation: bool,
    screen: bool,
    model: &'a str,
    status_path: &'a Path,
}

/// The script never breaks playback: RIFE falls back to MVTools, MVTools falls back to the plain clip,
/// and the path actually taken is written to a status file that the stats overlay shows.
fn vapoursynth_script(p: VsParams) -> String {
    let status = p.status_path.to_string_lossy().replace('\\', "/");
    let num = (p.target * 1000.0).round() as u64;
    format!(
        r#"# Generated by Xen. Edits are overwritten when frame generation settings change.
import json
import vapoursynth as vs
core = vs.core
STATUS = r"{status}"
TARGET_NUM, TARGET_DEN = {num}, 1000
src = video_in
used, note = "passthrough", ""

def report():
    try:
        with open(STATUS, "w", encoding="utf-8") as f:
            json.dump({{"used": used, "note": note, "src_fps": float(container_fps or 0), "target": TARGET_NUM / TARGET_DEN}}, f)
    except Exception:
        pass

def mvtools(clip):
    fmt = clip.format
    if fmt.bits_per_sample > 16 or fmt.sample_type != vs.INTEGER:
        clip = core.resize.Point(clip, format=vs.YUV420P10)
    sup = core.mv.Super(clip, pel={pel}, hpad=16, vpad=16)
    bv = core.mv.Analyse(sup, blksize={blk}, isb=True, chroma=True, search=3, searchparam={search}, overlap={ov})
    fv = core.mv.Analyse(sup, blksize={blk}, isb=False, chroma=True, search=3, searchparam={search}, overlap={ov})
    return core.mv.BlockFPS(clip, sup, bv, fv, num=TARGET_NUM, den=TARGET_DEN, mode={mode}, thscd1={thscd1}, thscd2=130)

def rife(clip):
    fmt = clip.format
    rgb = core.resize.Bicubic(clip, format=vs.RGBS, matrix_in_s="709" if clip.height >= 600 else "170m")
    kw = dict(fps_num=TARGET_NUM, fps_den=TARGET_DEN, sc=True)
    if {animation} and hasattr(core, "vmaf"):
        # Animation drawn on twos: don't interpolate between identical held drawings.
        kw["skip"] = True
    model = r"{model}"
    try:
        out = core.rife.RIFE(rgb, model_path=model, **kw) if ("/" in model or "\\" in model) else core.rife.RIFE(rgb, **kw)
    except vs.Error:
        out = core.rife.RIFE(rgb, factor_num=max(2, round(TARGET_NUM / TARGET_DEN / float(container_fps or 24))), factor_den=1)
    return core.resize.Bicubic(out, format=fmt.id if fmt.bits_per_sample <= 16 else vs.YUV420P10, matrix_s="709" if clip.height >= 600 else "170m")

clip = src
try:
    if {use_rife}:
        clip = rife(src)
        used = "rife"
    else:
        raise RuntimeError("flow")
except Exception as e:
    if {use_rife}:
        note = "RIFE unavailable ({{}}), used MVTools".format(str(e)[:120])
    try:
        clip = mvtools(src)
        used = "flow"
    except Exception as e2:
        clip = src
        used = "passthrough"
        note = (note + "; " if note else "") + "MVTools unavailable ({{}})".format(str(e2)[:120])
report()
clip.set_output()
"#,
        pel = p.pel,
        blk = p.blk,
        search = p.search,
        ov = p.blk / 2,
        mode = if p.screen { 0 } else { 3 },
        thscd1 = p.thscd1,
        model = p.model.replace('"', ""),
        animation = if p.animation { "True" } else { "False" },
        use_rife = if p.rife { "True" } else { "False" },
    )
}

/// Status written by the VapourSynth script: which path really ran.
pub fn read_vs_status(path: &Path) -> Option<(String, String)> {
    let v: serde_json::Value = serde_json::from_str(&std::fs::read_to_string(path).ok()?).ok()?;
    Some((v["used"].as_str()?.to_string(), v["note"].as_str().unwrap_or("").to_string()))
}

// ---------------------------------------------------------------- Step-down

/// Watches drop counters and decides when to step down (SPEC §9.2 automatic safeguards).
#[derive(Debug, Default)]
pub struct StepDown {
    last_drops: i64,
    bad_seconds: u32,
    cooldown: u32,
}

#[derive(Debug, PartialEq)]
pub enum StepAction {
    None,
    LowerFlowScale,
    PerformanceMode,
    LowerTier,
    LowerUpscale,
}

impl StepDown {
    pub fn reset(&mut self, drops: i64) {
        self.last_drops = drops;
        self.bad_seconds = 0;
        self.cooldown = 5;
    }
    /// Call once per second with the total dropped frames so far.
    pub fn tick(&mut self, total_drops: i64, fps: f64, fg: &FrameGen, fg_active: bool, upscale_active: bool) -> StepAction {
        let per_sec = (total_drops - self.last_drops).max(0);
        self.last_drops = total_drops;
        if self.cooldown > 0 {
            self.cooldown -= 1;
            return StepAction::None;
        }
        let limit = ((fps / 20.0).ceil() as i64).max(2);
        if per_sec >= limit {
            self.bad_seconds += 1;
        } else {
            self.bad_seconds = self.bad_seconds.saturating_sub(1);
        }
        if self.bad_seconds < 4 {
            return StepAction::None;
        }
        self.bad_seconds = 0;
        self.cooldown = 6;
        if fg_active && fg.auto_step_down {
            if fg.flow_scale > 50 && matches!(Tier::parse(&fg.tier), Some(Tier::Flow) | Some(Tier::Rife) | None) {
                return StepAction::LowerFlowScale;
            }
            if !fg.performance_mode {
                return StepAction::PerformanceMode;
            }
            return StepAction::LowerTier;
        }
        if upscale_active {
            return StepAction::LowerUpscale;
        }
        StepAction::None
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn caps(gpu: GpuTier, vs: bool) -> Caps {
        Caps { gpu, gpu_name: String::new(), vapoursynth: vs, shader_dir: std::env::temp_dir().join("xen-no-shaders") }
    }

    fn inputs<'a>(fg: &'a FrameGen, caps: &'a Caps, src: f64) -> FgInputs<'a> {
        FgInputs {
            fg,
            caps,
            source_fps: src,
            display_fps: 60.0,
            height: 1080,
            on_battery: false,
            script_path: Path::new("/tmp/xen fg.vpy"),
            status_path: Path::new("/tmp/xen-fg.json"),
        }
    }

    #[test]
    fn gpu_tiers() {
        assert_eq!(GpuTier::from_renderer("NVIDIA GeForce RTX 4070/PCIe/SSE2", "NVIDIA Corporation"), GpuTier::High);
        assert_eq!(GpuTier::from_renderer("Intel(R) UHD Graphics 620", "Intel"), GpuTier::Low);
        assert_eq!(GpuTier::from_renderer("llvmpipe (LLVM 15.0.7, 256 bits)", "Mesa"), GpuTier::Unsupported);
        assert_eq!(GpuTier::from_renderer("Apple M1", "Apple"), GpuTier::Mid);
    }

    #[test]
    fn blend_targets_display() {
        let fg = FrameGen { enabled: true, tier: "blend".into(), ..FrameGen::default() };
        let c = caps(GpuTier::Mid, false);
        let p = plan_framegen(&inputs(&fg, &c, 23.976));
        assert_eq!(p.tier, Tier::Blend);
        assert!(p.interpolation);
        assert_eq!(p.video_sync, "display-resample");
        assert!((p.multiplier - 60.0 / 23.976).abs() < 1e-6);
    }

    #[test]
    fn flow_without_vapoursynth_falls_back() {
        let fg = FrameGen { enabled: true, tier: "flow".into(), ..FrameGen::default() };
        let c = caps(GpuTier::High, false);
        let p = plan_framegen(&inputs(&fg, &c, 24.0));
        assert_eq!(p.tier, Tier::Blend);
        assert!(p.reason.unwrap().contains("VapourSynth"));
    }

    #[test]
    fn flow_script_and_vf() {
        let fg = FrameGen { enabled: true, tier: "flow".into(), mode: "fixed".into(), multiplier: 2, ..FrameGen::default() };
        let c = caps(GpuTier::High, true);
        let p = plan_framegen(&inputs(&fg, &c, 24.0));
        assert_eq!(p.tier, Tier::Flow);
        assert!(p.vf.starts_with("vapoursynth=file=%"));
        assert!(p.needs_copy);
        assert_eq!(p.target_fps, 48.0);
        let s = p.script.unwrap();
        assert!(s.contains("TARGET_NUM, TARGET_DEN = 48000, 1000"));
        assert!(s.contains("core.mv.BlockFPS"));
    }

    #[test]
    fn cpu_tier_uses_minterpolate() {
        let fg = FrameGen { enabled: true, tier: "cpu".into(), ..FrameGen::default() };
        let c = caps(GpuTier::Unsupported, false);
        let p = plan_framegen(&inputs(&fg, &c, 25.0));
        assert!(p.vf.contains("minterpolate=fps=60.000"));
    }

    #[test]
    fn source_limits() {
        let fg = FrameGen { enabled: true, ..FrameGen::default() };
        let c = caps(GpuTier::High, true);
        assert_eq!(plan_framegen(&inputs(&fg, &c, 59.94)).tier, Tier::Off);
        assert_eq!(plan_framegen(&inputs(&fg, &c, 8.0)).tier, Tier::Off);
    }

    #[test]
    fn upscale_fallbacks_are_explained() {
        let u = Upscaling { preset: "anime".into(), ..Upscaling::default() };
        let p = plan_upscale(&u, &caps(GpuTier::High, false), 720, 1440);
        assert!(p.shaders.is_empty());
        assert!(p.note.unwrap().contains("isn't installed"));
        let p = plan_upscale(&u, &caps(GpuTier::Unsupported, false), 720, 1440);
        assert_eq!(p.scale, "lanczos");
    }

    #[test]
    fn step_down_sequence() {
        let fg = FrameGen { enabled: true, tier: "flow".into(), flow_scale: 75, ..FrameGen::default() };
        let mut s = StepDown::default();
        s.reset(0);
        let mut drops = 0;
        let mut actions = vec![];
        for _ in 0..15 {
            drops += 10;
            let a = s.tick(drops, 60.0, &fg, true, true);
            if a != StepAction::None {
                actions.push(a);
            }
        }
        assert_eq!(actions.first(), Some(&StepAction::LowerFlowScale));
    }
}

#[cfg(test)]
mod cpu_cap_tests {
    use super::*;

    #[test]
    fn cpu_tier_is_capped_at_60() {
        let fg = FrameGen { enabled: true, tier: "cpu".into(), ..FrameGen::default() };
        let caps = Caps { gpu: GpuTier::Mid, gpu_name: String::new(), vapoursynth: false, shader_dir: std::env::temp_dir() };
        let p = plan_framegen(&FgInputs { fg: &fg, caps: &caps, source_fps: 24.0, display_fps: 165.0, height: 720, on_battery: false, script_path: Path::new("x.vpy"), status_path: Path::new("x.json") });
        assert_eq!(p.target_fps, 60.0);
        assert!(p.vf.contains("fps=60.000"));
    }
}
