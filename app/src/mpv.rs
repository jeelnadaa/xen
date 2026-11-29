//! Minimal libmpv binding, loaded at runtime.
//!
//! libmpv is opened with `libloading` instead of being linked, so:
//! * the app builds on any machine without mpv headers or import libraries,
//! * a missing or broken libmpv becomes a clear message in the UI instead of a crash at startup.
//!
//! Only the client API and the OpenGL render API are used. Struct layouts follow
//! `mpv/client.h` and `mpv/render_gl.h` and are compatible with libmpv 1.x and 2.x.

use libloading::Library;
use std::ffi::{c_char, c_int, c_void, CStr, CString};
use std::path::PathBuf;
use std::sync::Arc;

pub const FORMAT_NONE: c_int = 0;
pub const FORMAT_STRING: c_int = 1;
pub const FORMAT_FLAG: c_int = 3;
pub const FORMAT_INT64: c_int = 4;
pub const FORMAT_DOUBLE: c_int = 5;

pub const EVENT_NONE: c_int = 0;
pub const EVENT_SHUTDOWN: c_int = 1;
pub const EVENT_LOG_MESSAGE: c_int = 2;
pub const EVENT_START_FILE: c_int = 6;
pub const EVENT_END_FILE: c_int = 7;
pub const EVENT_FILE_LOADED: c_int = 8;
pub const EVENT_VIDEO_RECONFIG: c_int = 17;
pub const EVENT_SEEK: c_int = 20;
pub const EVENT_PLAYBACK_RESTART: c_int = 21;
pub const EVENT_PROPERTY_CHANGE: c_int = 22;

pub const END_FILE_EOF: c_int = 0;
pub const END_FILE_ERROR: c_int = 4;

const RENDER_PARAM_INVALID: c_int = 0;
const RENDER_PARAM_API_TYPE: c_int = 1;
const RENDER_PARAM_OPENGL_INIT_PARAMS: c_int = 2;
const RENDER_PARAM_OPENGL_FBO: c_int = 3;
const RENDER_PARAM_FLIP_Y: c_int = 4;
const RENDER_PARAM_ADVANCED_CONTROL: c_int = 10;
const RENDER_PARAM_BLOCK_FOR_TARGET_TIME: c_int = 12;
pub const RENDER_UPDATE_FRAME: u64 = 1;

#[repr(C)]
struct RawEvent {
    event_id: c_int,
    error: c_int,
    reply_userdata: u64,
    data: *mut c_void,
}

#[repr(C)]
struct RawEventProperty {
    name: *const c_char,
    format: c_int,
    data: *mut c_void,
}

#[repr(C)]
struct RawLogMessage {
    prefix: *const c_char,
    level: *const c_char,
    text: *const c_char,
    log_level: c_int,
}

#[repr(C)]
struct RawEndFile {
    reason: c_int,
    error: c_int,
}

#[repr(C)]
struct RenderParam {
    kind: c_int,
    data: *mut c_void,
}

/// `mpv_opengl_init_params`. libmpv 1.x had a third `extra_exts` field; passing it as null
/// keeps both ABI generations happy (2.x simply never reads it).
#[repr(C)]
struct OpenGlInitParams {
    get_proc_address: unsafe extern "C" fn(*mut c_void, *const c_char) -> *mut c_void,
    get_proc_address_ctx: *mut c_void,
    extra_exts: *const c_char,
}

#[repr(C)]
struct OpenGlFbo {
    fbo: c_int,
    w: c_int,
    h: c_int,
    internal_format: c_int,
}

type Handle = *mut c_void;

struct Api {
    _lib: Library,
    create: unsafe extern "C" fn() -> Handle,
    initialize: unsafe extern "C" fn(Handle) -> c_int,
    terminate_destroy: unsafe extern "C" fn(Handle),
    set_option_string: unsafe extern "C" fn(Handle, *const c_char, *const c_char) -> c_int,
    command: unsafe extern "C" fn(Handle, *mut *const c_char) -> c_int,
    command_async: unsafe extern "C" fn(Handle, u64, *mut *const c_char) -> c_int,
    set_property_string: unsafe extern "C" fn(Handle, *const c_char, *const c_char) -> c_int,
    set_property: unsafe extern "C" fn(Handle, *const c_char, c_int, *mut c_void) -> c_int,
    get_property: unsafe extern "C" fn(Handle, *const c_char, c_int, *mut c_void) -> c_int,
    get_property_string: unsafe extern "C" fn(Handle, *const c_char) -> *mut c_char,
    free: unsafe extern "C" fn(*mut c_void),
    observe_property: unsafe extern "C" fn(Handle, u64, *const c_char, c_int) -> c_int,
    wait_event: unsafe extern "C" fn(Handle, f64) -> *mut RawEvent,
    set_wakeup_callback: unsafe extern "C" fn(Handle, Option<unsafe extern "C" fn(*mut c_void)>, *mut c_void),
    error_string: unsafe extern "C" fn(c_int) -> *const c_char,
    request_log_messages: unsafe extern "C" fn(Handle, *const c_char) -> c_int,
    client_api_version: unsafe extern "C" fn() -> u64,
    rc_create: unsafe extern "C" fn(*mut Handle, Handle, *mut RenderParam) -> c_int,
    rc_set_update_callback: unsafe extern "C" fn(Handle, Option<unsafe extern "C" fn(*mut c_void)>, *mut c_void),
    rc_update: unsafe extern "C" fn(Handle) -> u64,
    rc_render: unsafe extern "C" fn(Handle, *mut RenderParam) -> c_int,
    rc_report_swap: unsafe extern "C" fn(Handle),
    rc_free: unsafe extern "C" fn(Handle),
}

fn candidate_names() -> Vec<PathBuf> {
    let mut names: Vec<PathBuf> = Vec::new();
    let exe_dir = std::env::current_exe().ok().and_then(|p| p.parent().map(|d| d.to_path_buf()));
    #[cfg(windows)]
    let files = ["libmpv-2.dll", "mpv-2.dll", "mpv-1.dll"];
    #[cfg(target_os = "macos")]
    let files = ["libmpv.2.dylib", "libmpv.dylib", "libmpv.1.dylib"];
    #[cfg(all(unix, not(target_os = "macos")))]
    let files = ["libmpv.so.2", "libmpv.so.1", "libmpv.so"];
    if let Ok(p) = std::env::var("XEN_LIBMPV") {
        names.push(PathBuf::from(p));
    }
    if let Some(dir) = &exe_dir {
        for f in files {
            names.push(dir.join(f));
            names.push(dir.join("lib").join(f));
            names.push(dir.join("../lib").join(f));
            #[cfg(target_os = "macos")]
            names.push(dir.join("../Frameworks").join(f));
        }
    }
    #[cfg(target_os = "macos")]
    for prefix in ["/opt/homebrew/lib", "/usr/local/lib"] {
        for f in files {
            names.push(PathBuf::from(prefix).join(f));
        }
    }
    for f in files {
        names.push(PathBuf::from(f));
    }
    names
}

macro_rules! sym {
    ($lib:expr, $name:literal) => {
        *unsafe { $lib.get(concat!($name, "\0").as_bytes()) }.map_err(|e| format!("libmpv is missing {}: {e}", $name))?
    };
}

impl Api {
    fn load() -> Result<Api, String> {
        let mut last_err = String::from("libmpv was not found");
        for name in candidate_names() {
            let lib = match unsafe { Library::new(&name) } {
                Ok(l) => l,
                Err(e) => {
                    last_err = format!("{}: {e}", name.display());
                    continue;
                }
            };
            log::info!("loaded libmpv from {}", name.display());
            return Ok(Api {
                create: sym!(lib, "mpv_create"),
                initialize: sym!(lib, "mpv_initialize"),
                terminate_destroy: sym!(lib, "mpv_terminate_destroy"),
                set_option_string: sym!(lib, "mpv_set_option_string"),
                command: sym!(lib, "mpv_command"),
                command_async: sym!(lib, "mpv_command_async"),
                set_property_string: sym!(lib, "mpv_set_property_string"),
                set_property: sym!(lib, "mpv_set_property"),
                get_property: sym!(lib, "mpv_get_property"),
                get_property_string: sym!(lib, "mpv_get_property_string"),
                free: sym!(lib, "mpv_free"),
                observe_property: sym!(lib, "mpv_observe_property"),
                wait_event: sym!(lib, "mpv_wait_event"),
                set_wakeup_callback: sym!(lib, "mpv_set_wakeup_callback"),
                error_string: sym!(lib, "mpv_error_string"),
                request_log_messages: sym!(lib, "mpv_request_log_messages"),
                client_api_version: sym!(lib, "mpv_client_api_version"),
                rc_create: sym!(lib, "mpv_render_context_create"),
                rc_set_update_callback: sym!(lib, "mpv_render_context_set_update_callback"),
                rc_update: sym!(lib, "mpv_render_context_update"),
                rc_render: sym!(lib, "mpv_render_context_render"),
                rc_report_swap: sym!(lib, "mpv_render_context_report_swap"),
                rc_free: sym!(lib, "mpv_render_context_free"),
                _lib: lib,
            });
        }
        Err(last_err)
    }
}

#[derive(Debug, Clone)]
pub enum PropValue {
    None,
    Flag(bool),
    Int(i64),
    Double(f64),
    Str(String),
}

impl PropValue {
    pub fn as_f64(&self) -> Option<f64> {
        match self {
            PropValue::Double(v) => Some(*v),
            PropValue::Int(v) => Some(*v as f64),
            _ => None,
        }
    }
    pub fn as_bool(&self) -> Option<bool> {
        match self {
            PropValue::Flag(v) => Some(*v),
            _ => None,
        }
    }
    pub fn as_str(&self) -> Option<&str> {
        match self {
            PropValue::Str(s) => Some(s),
            _ => None,
        }
    }
}

#[derive(Debug, Clone)]
pub enum Event {
    Shutdown,
    Log { level: String, prefix: String, text: String },
    StartFile,
    EndFile { reason: c_int, error: Option<String> },
    FileLoaded,
    VideoReconfig,
    Seek,
    PlaybackRestart,
    Property { name: String, value: PropValue },
    CommandReply { userdata: u64, error: Option<String> },
}

/// One libmpv player instance. Not `Sync`: use it from the UI thread.
pub struct Mpv {
    api: Arc<Api>,
    handle: Handle,
}

unsafe impl Send for Mpv {}

fn cstr(s: &str) -> CString {
    CString::new(s.replace('\0', "")).unwrap_or_default()
}

impl Mpv {
    /// Create an uninitialised instance so options can be set before `initialize`.
    pub fn create() -> Result<Mpv, String> {
        let api = Arc::new(Api::load()?);
        let version = unsafe { (api.client_api_version)() };
        log::info!("libmpv client API {}.{}", version >> 16, version & 0xffff);
        let handle = unsafe { (api.create)() };
        if handle.is_null() {
            return Err("mpv_create failed (out of memory?)".into());
        }
        Ok(Mpv { api, handle })
    }

    pub fn api_version(&self) -> (u64, u64) {
        let v = unsafe { (self.api.client_api_version)() };
        (v >> 16, v & 0xffff)
    }

    fn err(&self, code: c_int) -> String {
        unsafe { CStr::from_ptr((self.api.error_string)(code)) }.to_string_lossy().into_owned()
    }

    fn check(&self, code: c_int) -> Result<(), String> {
        if code < 0 {
            Err(self.err(code))
        } else {
            Ok(())
        }
    }

    pub fn set_option(&self, name: &str, value: &str) -> Result<(), String> {
        let (n, v) = (cstr(name), cstr(value));
        self.check(unsafe { (self.api.set_option_string)(self.handle, n.as_ptr(), v.as_ptr()) })
            .map_err(|e| format!("option {name}={value}: {e}"))
    }

    pub fn initialize(&self) -> Result<(), String> {
        self.check(unsafe { (self.api.initialize)(self.handle) })
    }

    pub fn set_wakeup(&self, cb: unsafe extern "C" fn(*mut c_void), data: *mut c_void) {
        unsafe { (self.api.set_wakeup_callback)(self.handle, Some(cb), data) }
    }

    pub fn request_log(&self, level: &str) {
        let l = cstr(level);
        unsafe { (self.api.request_log_messages)(self.handle, l.as_ptr()) };
    }

    pub fn command(&self, args: &[&str]) -> Result<(), String> {
        let owned: Vec<CString> = args.iter().map(|a| cstr(a)).collect();
        let mut ptrs: Vec<*const c_char> = owned.iter().map(|c| c.as_ptr()).collect();
        ptrs.push(std::ptr::null());
        self.check(unsafe { (self.api.command)(self.handle, ptrs.as_mut_ptr()) })
            .map_err(|e| format!("{}: {e}", args.join(" ")))
    }

    pub fn command_async(&self, userdata: u64, args: &[&str]) -> Result<(), String> {
        let owned: Vec<CString> = args.iter().map(|a| cstr(a)).collect();
        let mut ptrs: Vec<*const c_char> = owned.iter().map(|c| c.as_ptr()).collect();
        ptrs.push(std::ptr::null());
        self.check(unsafe { (self.api.command_async)(self.handle, userdata, ptrs.as_mut_ptr()) })
    }

    pub fn set_str(&self, name: &str, value: &str) -> Result<(), String> {
        let (n, v) = (cstr(name), cstr(value));
        self.check(unsafe { (self.api.set_property_string)(self.handle, n.as_ptr(), v.as_ptr()) })
            .map_err(|e| format!("{name}={value}: {e}"))
    }

    pub fn set_f64(&self, name: &str, mut value: f64) -> Result<(), String> {
        let n = cstr(name);
        self.check(unsafe {
            (self.api.set_property)(self.handle, n.as_ptr(), FORMAT_DOUBLE, &mut value as *mut f64 as *mut c_void)
        })
        .map_err(|e| format!("{name}: {e}"))
    }

    pub fn set_flag(&self, name: &str, value: bool) -> Result<(), String> {
        let n = cstr(name);
        let mut v: c_int = value as c_int;
        self.check(unsafe {
            (self.api.set_property)(self.handle, n.as_ptr(), FORMAT_FLAG, &mut v as *mut c_int as *mut c_void)
        })
        .map_err(|e| format!("{name}: {e}"))
    }

    pub fn get_f64(&self, name: &str) -> Option<f64> {
        let n = cstr(name);
        let mut v: f64 = 0.0;
        let r = unsafe { (self.api.get_property)(self.handle, n.as_ptr(), FORMAT_DOUBLE, &mut v as *mut f64 as *mut c_void) };
        (r >= 0).then_some(v)
    }

    pub fn get_i64(&self, name: &str) -> Option<i64> {
        let n = cstr(name);
        let mut v: i64 = 0;
        let r = unsafe { (self.api.get_property)(self.handle, n.as_ptr(), FORMAT_INT64, &mut v as *mut i64 as *mut c_void) };
        (r >= 0).then_some(v)
    }

    pub fn get_bool(&self, name: &str) -> Option<bool> {
        let n = cstr(name);
        let mut v: c_int = 0;
        let r = unsafe { (self.api.get_property)(self.handle, n.as_ptr(), FORMAT_FLAG, &mut v as *mut c_int as *mut c_void) };
        (r >= 0).then_some(v != 0)
    }

    pub fn get_str(&self, name: &str) -> Option<String> {
        let n = cstr(name);
        let p = unsafe { (self.api.get_property_string)(self.handle, n.as_ptr()) };
        if p.is_null() {
            return None;
        }
        let s = unsafe { CStr::from_ptr(p) }.to_string_lossy().into_owned();
        unsafe { (self.api.free)(p as *mut c_void) };
        Some(s)
    }

    pub fn observe(&self, id: u64, name: &str, format: c_int) {
        let n = cstr(name);
        unsafe { (self.api.observe_property)(self.handle, id, n.as_ptr(), format) };
    }

    /// Non-blocking: returns `None` when the queue is empty.
    pub fn poll_event(&self) -> Option<Event> {
        let raw = unsafe { &*(self.api.wait_event)(self.handle, 0.0) };
        let s = |p: *const c_char| -> String {
            if p.is_null() {
                String::new()
            } else {
                unsafe { CStr::from_ptr(p) }.to_string_lossy().into_owned()
            }
        };
        Some(match raw.event_id {
            EVENT_NONE => return None,
            EVENT_SHUTDOWN => Event::Shutdown,
            EVENT_LOG_MESSAGE => {
                let m = unsafe { &*(raw.data as *const RawLogMessage) };
                Event::Log { level: s(m.level), prefix: s(m.prefix), text: s(m.text).trim_end().to_string() }
            }
            EVENT_START_FILE => Event::StartFile,
            EVENT_END_FILE => {
                let e = unsafe { &*(raw.data as *const RawEndFile) };
                let error = (e.reason == END_FILE_ERROR).then(|| self.err(e.error));
                Event::EndFile { reason: e.reason, error }
            }
            EVENT_FILE_LOADED => Event::FileLoaded,
            EVENT_VIDEO_RECONFIG => Event::VideoReconfig,
            EVENT_SEEK => Event::Seek,
            EVENT_PLAYBACK_RESTART => Event::PlaybackRestart,
            EVENT_PROPERTY_CHANGE => {
                let p = unsafe { &*(raw.data as *const RawEventProperty) };
                let value = unsafe {
                    match p.format {
                        FORMAT_FLAG if !p.data.is_null() => PropValue::Flag(*(p.data as *const c_int) != 0),
                        FORMAT_INT64 if !p.data.is_null() => PropValue::Int(*(p.data as *const i64)),
                        FORMAT_DOUBLE if !p.data.is_null() => PropValue::Double(*(p.data as *const f64)),
                        FORMAT_STRING if !p.data.is_null() => PropValue::Str(s(*(p.data as *const *const c_char))),
                        _ => PropValue::None,
                    }
                };
                Event::Property { name: s(p.name), value }
            }
            5 => Event::CommandReply {
                userdata: raw.reply_userdata,
                error: (raw.error < 0).then(|| self.err(raw.error)),
            },
            // Events we don't use (idle, tick, hooks, ...): skip to the next one.
            _ => return self.poll_event(),
        })
    }

    /// Create the OpenGL render context. Must be called on the thread that owns the GL context.
    pub fn create_render_context(
        &self,
        get_proc: Arc<dyn Fn(&CStr) -> *const c_void + Send + Sync>,
        update_cb: unsafe extern "C" fn(*mut c_void),
        update_data: *mut c_void,
    ) -> Result<RenderContext, String> {
        unsafe extern "C" fn trampoline(ctx: *mut c_void, name: *const c_char) -> *mut c_void {
            let f = &*(ctx as *const Arc<dyn Fn(&CStr) -> *const c_void + Send + Sync>);
            f(CStr::from_ptr(name)) as *mut c_void
        }
        let boxed: Box<Arc<dyn Fn(&CStr) -> *const c_void + Send + Sync>> = Box::new(get_proc);
        let boxed_ptr = Box::into_raw(boxed);
        let mut init = OpenGlInitParams {
            get_proc_address: trampoline,
            get_proc_address_ctx: boxed_ptr as *mut c_void,
            extra_exts: std::ptr::null(),
        };
        let api_type = b"opengl\0";
        let mut advanced: c_int = 1;
        let mut params = [
            RenderParam { kind: RENDER_PARAM_API_TYPE, data: api_type.as_ptr() as *mut c_void },
            RenderParam { kind: RENDER_PARAM_OPENGL_INIT_PARAMS, data: &mut init as *mut _ as *mut c_void },
            RenderParam { kind: RENDER_PARAM_ADVANCED_CONTROL, data: &mut advanced as *mut _ as *mut c_void },
            RenderParam { kind: RENDER_PARAM_INVALID, data: std::ptr::null_mut() },
        ];
        let mut rc: Handle = std::ptr::null_mut();
        let r = unsafe { (self.api.rc_create)(&mut rc, self.handle, params.as_mut_ptr()) };
        if r < 0 {
            unsafe { drop(Box::from_raw(boxed_ptr)) };
            return Err(format!("mpv render context: {}", self.err(r)));
        }
        unsafe { (self.api.rc_set_update_callback)(rc, Some(update_cb), update_data) };
        Ok(RenderContext { api: self.api.clone(), handle: rc, get_proc: boxed_ptr })
    }
}

impl Drop for Mpv {
    fn drop(&mut self) {
        unsafe { (self.api.terminate_destroy)(self.handle) };
    }
}

pub struct RenderContext {
    api: Arc<Api>,
    handle: Handle,
    get_proc: *mut Arc<dyn Fn(&CStr) -> *const c_void + Send + Sync>,
}

impl RenderContext {
    /// Returns true when a new video frame should be rendered.
    pub fn update(&self) -> bool {
        unsafe { (self.api.rc_update)(self.handle) & RENDER_UPDATE_FRAME != 0 }
    }

    /// Render into an OpenGL framebuffer object.
    pub fn render(&self, fbo: i32, w: i32, h: i32, flip_y: bool) {
        let mut target = OpenGlFbo { fbo, w, h, internal_format: 0 };
        let mut flip: c_int = flip_y as c_int;
        // Never let mpv block the UI thread waiting for a frame's display time.
        let mut block: c_int = 0;
        let mut params = [
            RenderParam { kind: RENDER_PARAM_OPENGL_FBO, data: &mut target as *mut _ as *mut c_void },
            RenderParam { kind: RENDER_PARAM_FLIP_Y, data: &mut flip as *mut _ as *mut c_void },
            RenderParam { kind: RENDER_PARAM_BLOCK_FOR_TARGET_TIME, data: &mut block as *mut _ as *mut c_void },
            RenderParam { kind: RENDER_PARAM_INVALID, data: std::ptr::null_mut() },
        ];
        unsafe { (self.api.rc_render)(self.handle, params.as_mut_ptr()) };
    }

    pub fn report_swap(&self) {
        unsafe { (self.api.rc_report_swap)(self.handle) };
    }
}

impl Drop for RenderContext {
    fn drop(&mut self) {
        unsafe {
            (self.api.rc_free)(self.handle);
            drop(Box::from_raw(self.get_proc));
        }
    }
}
