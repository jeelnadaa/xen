//! Only the two fixed, digest-pinned model graphs can reach the native worker.
use super::{err, token, Core, Result};
use sha2::{Digest, Sha256};
use std::{
    path::{Path, PathBuf},
    process::Stdio,
    time::Duration,
};
use tauri::{
    ipc::{InvokeBody, Request, Response},
    State,
};
use tokio::{
    io::{AsyncReadExt, AsyncWriteExt},
    process::{Child, Command},
    sync::Mutex,
    time::timeout,
};

struct Model {
    id: &'static str,
    flag: u8,
    files: [(&'static str, usize, &'static str); 2],
}
const MODELS: [Model; 2] = [
    Model {
        id: "rife",
        flag: 1,
        files: [
            (
                "flownet.param",
                16532,
                "724569596bcd1e7b9fa50455c604777ebed99746d2ef40aa86e31b5725f1053c",
            ),
            (
                "flownet.bin",
                10614320,
                "f334ed2260149ce0188a6dcf049844e8b0cdd912e01cbcfb63553157d2508958",
            ),
        ],
    },
    Model {
        id: "realesrgan",
        flag: 2,
        files: [
            (
                "realesr-animevideov3-x2.param",
                3173,
                "b88ff4f00ebf019a7fdac17fdd45a7fd3665d37509efc5baf2e4da2e24420a04",
            ),
            (
                "realesr-animevideov3-x2.bin",
                1247368,
                "548a36f9c3f4ab8da56cd3b13badf23968bee207b396dad14d04b830e5f2ab2d",
            ),
        ],
    },
];
fn lookup(id: &str) -> Result<&'static Model> {
    MODELS
        .iter()
        .find(|m| m.id == id)
        .ok_or_else(|| "Unsupported model".into())
}
fn valid(data: &[u8], size: usize, digest: &str) -> bool {
    data.len() == size && format!("{:x}", Sha256::digest(data)) == digest
}
impl Model {
    async fn ready(&self, root: &Path) -> bool {
        for (name, size, sha) in self.files {
            let Ok(data) = tokio::fs::read(root.join(name)).await else {
                return false;
            };
            if !valid(&data, size, sha) {
                return false;
            }
        }
        true
    }
}
struct Worker {
    mode: u8,
    cpu: bool,
    child: Child,
}
pub struct Engine {
    root: PathBuf,
    worker: Mutex<Option<Worker>>,
    downloads: Mutex<()>,
}
impl Engine {
    pub fn new(root: PathBuf) -> Self {
        Self {
            root,
            worker: Mutex::new(None),
            downloads: Mutex::new(()),
        }
    }
}

#[tauri::command]
pub async fn neural_installed(engine: State<'_, Engine>) -> Result<Vec<String>> {
    let mut names = vec![];
    for model in &MODELS {
        if model.ready(&engine.root).await {
            names.push(model.id.to_owned())
        }
    }
    Ok(names)
}
#[tauri::command]
pub async fn neural_install(id: String, engine: State<'_, Engine>) -> Result<()> {
    let model = lookup(&id)?;
    let _guard = engine.downloads.lock().await;
    if model.ready(&engine.root).await {
        return Ok(());
    }
    tokio::fs::create_dir_all(&engine.root).await.map_err(err)?;
    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(180))
        .build()
        .map_err(err)?;
    for (name, size, sha) in model.files {
        let url =
            format!("https://raw.githubusercontent.com/jeelnadaa/xen/main/neural/weights/{name}");
        let mut response = client
            .get(url)
            .send()
            .await
            .map_err(err)?
            .error_for_status()
            .map_err(err)?;
        let mut data = Vec::with_capacity(size);
        while let Some(chunk) = response.chunk().await.map_err(err)? {
            if data.len() + chunk.len() > size {
                return Err("Unexpected download size".into());
            }
            data.extend_from_slice(&chunk);
        }
        if !valid(&data, size, sha) {
            return Err("Model checksum mismatch. Retry the download.".into());
        }
        let tmp = engine.root.join(token());
        tokio::fs::write(&tmp, &data).await.map_err(err)?;
        tokio::fs::rename(tmp, engine.root.join(name))
            .await
            .map_err(err)?;
    }
    Ok(())
}
#[tauri::command]
pub async fn neural_remove(id: String, engine: State<'_, Engine>) -> Result<()> {
    let model = lookup(&id)?;
    let _guard = engine.downloads.lock().await;
    let mut worker = engine.worker.lock().await;
    if worker.as_ref().is_some_and(|w| w.mode & model.flag != 0) {
        *worker = None;
    }
    for (file, _, _) in model.files {
        match tokio::fs::remove_file(engine.root.join(file)).await {
            Err(e) if e.kind() != std::io::ErrorKind::NotFound => return Err(err(e)),
            _ => (),
        }
    }
    Ok(())
}
#[tauri::command]
pub async fn neural_stop(engine: State<'_, Engine>) -> Result<()> {
    *engine.worker.lock().await = None;
    Ok(())
}

struct Frame<'a> {
    mode: u8,
    dims: &'a [u8],
    pixels: &'a [u8],
    output: usize,
}
impl<'a> Frame<'a> {
    fn parse(bytes: &'a [u8]) -> Result<Self> {
        if bytes.len() < 9 {
            return Err("Missing neural frame header".into());
        }
        let w = u32::from_le_bytes(bytes[..4].try_into().unwrap()) as usize;
        let h = u32::from_le_bytes(bytes[4..8].try_into().unwrap()) as usize;
        let mode = bytes[8];
        let flags = mode & 3;
        if !(1..=1280).contains(&w)
            || !(1..=1280).contains(&h)
            || w * h > 1280 * 736
            || flags == 0
            || mode > 15
            || mode & 8 != 0 && flags & 1 == 0
            || flags & 1 != 0 && (w % 32 != 0 || h % 32 != 0)
        {
            return Err("Unsupported inference dimensions or model".into());
        }
        let size = w * h * 4;
        if bytes.len() != 9 + size * (1 + (flags & 1) as usize) {
            return Err("Invalid neural frame size".into());
        }
        Ok(Self {
            mode,
            dims: &bytes[..8],
            pixels: &bytes[9..],
            output: 1
                + (if mode & 8 != 0 { w * h * 9 } else { 0 })
                + size
                    * match flags {
                        1 => 1,
                        2 => 4,
                        _ => 8,
                    },
        })
    }
}
impl Worker {
    fn start(exe: &Path, root: &Path, _resources: &Path, mode: u8, cpu: bool) -> Result<Self> {
        let mut cmd = Command::new(exe);
        cmd.current_dir(root)
            .arg((mode & 11).to_string())
            .arg(if cpu { "cpu" } else { "gpu" });
        #[cfg(target_os = "macos")]
        if !cpu {
            cmd.arg(_resources.join("libMoltenVK.dylib"));
        }
        #[cfg(windows)]
        {
            cmd.creation_flags(0x08000000);
            let old = std::env::var_os("PATH").unwrap_or_default();
            cmd.env(
                "PATH",
                std::env::join_paths(
                    std::iter::once(_resources.to_owned()).chain(std::env::split_paths(&old)),
                )
                .map_err(err)?,
            );
        }
        let child = cmd
            .kill_on_drop(true)
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .spawn()
            .map_err(err)?;
        Ok(Self { child, mode, cpu })
    }
    async fn infer(&mut self, frame: &Frame<'_>) -> Result<Vec<u8>> {
        let stdin = self
            .child
            .stdin
            .as_mut()
            .ok_or("Inference process closed its input")?;
        stdin.write_all(frame.dims).await.map_err(err)?;
        stdin.write_all(frame.pixels).await.map_err(err)?;
        let mut result = vec![0; frame.output];
        self.child
            .stdout
            .as_mut()
            .ok_or("Inference process closed its output")?
            .read_exact(&mut result)
            .await
            .map_err(err)?;
        if result[0] != u8::from(!self.cpu) {
            return Err("Unexpected neural device response".into());
        }
        Ok(result)
    }
}
impl Engine {
    async fn process(&self, frame: Frame<'_>, exe: &Path, resources: &Path) -> Result<Vec<u8>> {
        let mut slot = self.worker.lock().await;
        if slot.as_ref().is_none_or(|w| w.mode != frame.mode) {
            *slot = None;
            for model in &MODELS {
                if frame.mode & model.flag != 0 && !model.ready(&self.root).await {
                    return Err(format!("Install {} in Settings → Models", model.id));
                }
            }
        }
        let mut cpu = frame.mode & 4 != 0 || slot.as_ref().is_some_and(|w| w.cpu);
        loop {
            if slot.is_none() {
                *slot = Some(Worker::start(exe, &self.root, resources, frame.mode, cpu)?)
            }
            let worker = slot.as_mut().unwrap();
            let response = timeout(Duration::from_secs(25), worker.infer(&frame)).await;
            if let Ok(Ok(pixels)) = response {
                return Ok(pixels);
            }
            *slot = None;
            if cpu {
                return Err("CPU inference failed. Try a smaller processing size.".into());
            }
            // A driver failure, including a crash in the Vulkan process, cannot take down the player.
            cpu = true;
        }
    }
}
#[tauri::command]
pub async fn neural_frame(
    request: Request<'_>,
    engine: State<'_, Engine>,
    c: State<'_, Core>,
) -> Result<Response> {
    let InvokeBody::Raw(data) = request.body() else {
        return Err("Expected a binary frame".into());
    };
    let frame = Frame::parse(data)?;
    let exe = std::env::current_exe()
        .map_err(err)?
        .with_file_name(format!("xen-infer{}", std::env::consts::EXE_SUFFIX));
    Ok(Response::new(engine.process(frame, &exe, &c.tools).await?))
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn malformed() {
        assert!(Frame::parse(&[]).is_err());
        assert!(Frame::parse(&[255; 9]).is_err());
        assert!(Frame::parse(&[32, 0, 0, 0, 32, 0, 0, 0, 3]).is_err());
        assert!(lookup("../flownet").is_err());
        assert!(!valid(&[1; 4], 4, "bad"));
    }
    #[tokio::test]
    async fn worker_round_trip() {
        let project = Path::new(env!("CARGO_MANIFEST_DIR"));
        let root = project.join("../neural/weights");
        let engine = Engine::new(root);
        let exe = std::env::current_exe()
            .unwrap()
            .ancestors()
            .find(|p| p.ends_with("debug"))
            .unwrap()
            .join(format!("xen-infer{}", std::env::consts::EXE_SUFFIX));
        let mut packet = vec![64, 0, 0, 0, 64, 0, 0, 0, 7];
        for mode in [3, 7, 7, 5, 6, 13, 15] {
            packet.resize(9 + 64 * 64 * if mode & 1 == 1 { 8 } else { 4 }, 128);
            packet[8] = mode;
            let f = Frame::parse(&packet).unwrap();
            let expected = f.output;
            let output = engine
                .process(f, &exe, &project.join("resources"))
                .await
                .unwrap();
            assert_eq!(output.len(), expected);
            if mode & 4 != 0 {
                assert_eq!(output[0], 0);
            }
            assert_eq!(output[4], 255);
        }
        // Simulate a driver crash after startup. The exact same packet must be retried on CPU.
        let mut dead =
            Worker::start(&exe, &engine.root, &project.join("resources"), 1, true).unwrap();
        dead.child.kill().await.unwrap();
        dead.cpu = false;
        *engine.worker.lock().await = Some(dead);
        packet[8] = 1;
        let output = engine
            .process(
                Frame::parse(&packet).unwrap(),
                &exe,
                &project.join("resources"),
            )
            .await
            .unwrap();
        assert_eq!(output[0], 0);
    }
}
