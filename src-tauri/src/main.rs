#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
mod media;
mod neural;
mod party;
use std::{
    collections::HashMap,
    path::PathBuf,
    sync::{Arc, Mutex},
};
use tauri::Manager;

type Result<T> = std::result::Result<T, String>;
fn err(e: impl std::fmt::Display) -> String {
    e.to_string()
}
fn token() -> String {
    uuid::Uuid::new_v4().simple().to_string()
}
#[derive(Clone)]
struct Core {
    base: String,
    files: Arc<Mutex<HashMap<String, media::Source>>>,
    session: Arc<Mutex<Option<party::Session>>>,
    tools: PathBuf,
    cache: PathBuf,
}
impl Core {
    async fn init(tools: PathBuf, cache: PathBuf) -> Result<Self> {
        let sock = tokio::net::TcpListener::bind("127.0.0.1:0")
            .await
            .map_err(err)?;
        let base = format!("http://{}/{}", sock.local_addr().map_err(err)?, token());
        let core = Self {
            base,
            files: Default::default(),
            session: Default::default(),
            tools,
            cache,
        };
        let router = media::router(core.clone());
        tokio::spawn(async move {
            let _ = axum::serve(sock, router).await;
        });
        Ok(core)
    }
}
#[tauri::command]
fn system_install() -> bool {
    cfg!(target_os = "linux") && std::env::var_os("APPIMAGE").is_none()
}
fn main() {
    let _ = rustls::crypto::ring::default_provider().install_default();
    let app = tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .setup(|app| {
            let root = app.path().app_cache_dir()?.join("playback").join(token());
            std::fs::create_dir_all(&root)?;
            let core = tauri::async_runtime::block_on(Core::init(
                app.path().resource_dir()?.join("resources"),
                root,
            ))?;
            app.manage(core);
            app.manage(neural::Engine::new(
                app.path().app_data_dir()?.join("neural-v1"),
            ));
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            system_install,
            neural::neural_installed,
            neural::neural_install,
            neural::neural_remove,
            neural::neural_frame,
            neural::neural_stop,
            media::pick,
            media::local,
            media::discover,
            media::resolve,
            media::convert,
            media::export_media,
            media::subtitles,
            media::launch_files,
            party::host,
            party::join,
            party::exchange,
            party::leave
        ])
        .build(tauri::generate_context!())
        .expect("Xen startup failed");
    app.run(|app, event| {
        if matches!(event, tauri::RunEvent::Exit) {
            let _ = std::fs::remove_dir_all(&app.state::<Core>().cache);
        }
        #[cfg(target_os = "macos")]
        if let tauri::RunEvent::Opened { urls, .. } = event {
            use tauri::Emitter;
            let _ = app.emit(
                "open-files",
                urls.into_iter()
                    .filter_map(|url| url.to_file_path().ok())
                    .collect::<Vec<_>>(),
            );
        }
    });
}
