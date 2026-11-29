//! JSON IPC (SPEC §12) over a local socket (named pipe on Windows, Unix socket elsewhere), and
//! single-instance hand-off. Messages are one JSON object per line, in the spirit of mpv's JSON IPC:
//!
//! ```text
//! {"command": ["seek", "10"]}            → {"error": "success"}
//! {"command": ["get_property", "time-pos"]} → {"data": 12.3, "error": "success"}
//! {"open": ["/path/a.mkv"], "mode": "append"}
//! ```
//! Requests are passed to the UI thread through a channel; each carries a one-shot reply sender.

use crossbeam_channel::{bounded, Receiver, Sender};
use interprocess::local_socket::{prelude::*, GenericNamespaced, ListenerOptions, Stream};
use std::io::{BufRead, BufReader, Write};

pub const NAME: &str = "xen-player-ipc.sock";

pub struct Request {
    pub body: serde_json::Value,
    pub reply: Sender<serde_json::Value>,
}

/// Try to hand files to an already running Xen. Returns true if one answered.
pub fn send_to_running(open: &[String], mode: &str) -> bool {
    let Ok(name) = NAME.to_ns_name::<GenericNamespaced>() else { return false };
    let Ok(conn) = Stream::connect(name) else { return false };
    let mut conn = BufReader::new(conn);
    let msg = serde_json::json!({ "open": open, "mode": mode, "focus": true });
    if conn.get_mut().write_all(format!("{msg}\n").as_bytes()).is_err() {
        return false;
    }
    let mut line = String::new();
    conn.read_line(&mut line).is_ok()
}

/// Start the server. Requests arrive on the returned receiver; `wake` is called so the UI polls.
pub fn serve(wake: impl Fn() + Send + Sync + 'static) -> Result<Receiver<Request>, String> {
    let name = NAME.to_ns_name::<GenericNamespaced>().map_err(|e| e.to_string())?;
    let listener = ListenerOptions::new().name(name).try_overwrite(true).create_sync().map_err(|e| format!("IPC unavailable: {e}"))?;
    let (tx, rx) = bounded::<Request>(64);
    let wake = std::sync::Arc::new(wake);
    std::thread::spawn(move || {
        for conn in listener.incoming().flatten() {
            let tx = tx.clone();
            let wake = wake.clone();
            std::thread::spawn(move || {
                let mut conn = BufReader::new(conn);
                let mut line = String::new();
                loop {
                    line.clear();
                    match conn.read_line(&mut line) {
                        Ok(0) | Err(_) => break,
                        Ok(_) => {}
                    }
                    if line.len() > 1 << 20 {
                        break;
                    }
                    let reply = match serde_json::from_str::<serde_json::Value>(line.trim()) {
                        Ok(body) => {
                            let (rtx, rrx) = bounded(1);
                            if tx.send(Request { body, reply: rtx }).is_err() {
                                break;
                            }
                            wake();
                            rrx.recv_timeout(std::time::Duration::from_secs(5)).unwrap_or(serde_json::json!({"error": "timeout"}))
                        }
                        Err(e) => serde_json::json!({ "error": format!("invalid JSON: {e}") }),
                    };
                    if conn.get_mut().write_all(format!("{reply}\n").as_bytes()).is_err() {
                        break;
                    }
                }
            });
        }
    });
    Ok(rx)
}
