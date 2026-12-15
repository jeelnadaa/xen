use super::*;
use axum::{
    body::Body,
    extract::{DefaultBodyLimit, Path, State},
    http::{Request, StatusCode},
    response::{IntoResponse, Response},
    routing::{get, post},
    Json, Router,
};
use axum_server::tls_rustls::RustlsConfig;
use base64::{engine::general_purpose::URL_SAFE_NO_PAD as B64, Engine};
use serde::{Deserialize, Serialize};
use std::{
    net::{SocketAddr, TcpListener, UdpSocket},
    time::{Duration, Instant},
};

#[derive(Clone, Default, Serialize, Deserialize)]
struct Track {
    id: String,
    title: String,
    duration: f64,
    audio: bool,
}
#[derive(Clone, Default, Serialize, Deserialize)]
struct Clock {
    item: Option<Track>,
    time: f64,
    speed: f64,
    playing: bool,
}
#[derive(Default, Deserialize, Serialize)]
#[serde(default)]
pub struct Packet {
    clock: Option<Clock>,
    queue: Option<Vec<Track>>,
    chat: String,
    control: Option<Clock>,
    locked: bool,
}
#[derive(Serialize, Deserialize)]
struct GuestRequest {
    id: String,
    nick: String,
    packet: Packet,
}
#[derive(Clone, Default, Serialize, Deserialize)]
pub struct Snapshot {
    name: String,
    streaming: bool,
    locked: bool,
    clock: Clock,
    queue: Vec<Track>,
    chat: Vec<String>,
    people: Vec<String>,
    control: Option<Clock>,
    src: Option<String>,
}
struct Room {
    key: String,
    host: String,
    snapshot: Snapshot,
    updated: Instant,
    guests: HashMap<String, (String, Instant)>,
    file: Option<PathBuf>,
    control: Option<Clock>,
}
type Shared = Arc<Mutex<Room>>;
#[derive(Clone)]
struct Peer {
    client: reqwest::Client,
    endpoint: String,
    id: String,
    nick: String,
}
enum Role {
    Host(Shared, axum_server::Handle<SocketAddr>),
    Guest(Peer),
}
pub struct Session {
    role: Role,
}
impl Drop for Session {
    fn drop(&mut self) {
        if let Role::Host(_, handle) = &self.role {
            handle.shutdown()
        }
    }
}
fn name(s: &str) -> String {
    s.trim()
        .chars()
        .filter(|c| !c.is_control())
        .take(24)
        .collect()
}
impl Room {
    fn sync(
        &mut self,
        id: Option<&str>,
        nick: &str,
        p: Packet,
    ) -> std::result::Result<Snapshot, StatusCode> {
        self.guests
            .retain(|_, (_, last)| last.elapsed() < Duration::from_secs(6));
        let now = Instant::now();
        let state = &mut self.snapshot;
        if let Some(id) = id {
            if id.len() != 32 || nick.is_empty() {
                return Err(StatusCode::BAD_REQUEST);
            }
            if !self.guests.contains_key(id) && self.guests.len() >= 19 {
                return Err(StatusCode::TOO_MANY_REQUESTS);
            }
            self.guests.insert(id.to_owned(), (nick.into(), now));
            if let Some(mut action) = p.control.filter(|_| !state.locked) {
                if action.item.as_ref().map(|m| &m.id) == state.clock.item.as_ref().map(|m| &m.id)
                    && action.time.is_finite()
                    && action.speed.is_finite()
                {
                    action.item = state.clock.item.clone();
                    action.time = action.time.clamp(0., 604800.);
                    action.speed = action.speed.clamp(0.25, 8.);
                    self.control = Some(action);
                }
            }
        } else {
            state.locked = p.locked;
            if let Some(queue) = p.queue {
                state.queue = queue
            }
            if let Some(clock) = p.clock {
                state.clock = clock;
                self.updated = now;
            }
            state.people = vec![self.host.clone()];
            let mut users = self
                .guests
                .values()
                .map(|(n, _)| n.clone())
                .collect::<Vec<_>>();
            users.sort();
            state.people.extend(users);
        }
        if !p.chat.trim().is_empty() {
            state.chat.push(format!(
                "{nick}  ·  {}",
                p.chat.trim().chars().take(500).collect::<String>()
            ));
            if state.chat.len() > 150 {
                state.chat.remove(0);
            }
        }
        let mut snap = state.clone();
        if id.is_none() {
            snap.control = self.control.take();
        }
        if snap.clock.playing {
            snap.clock.time += self.updated.elapsed().as_secs_f64() * snap.clock.speed
        }
        Ok(snap)
    }
}
async fn poll(
    State(room): State<Shared>,
    Path(key): Path<String>,
    Json(req): Json<GuestRequest>,
) -> std::result::Result<Json<Snapshot>, StatusCode> {
    let mut r = room.lock().unwrap();
    if key != r.key {
        return Err(StatusCode::FORBIDDEN);
    }
    r.sync(Some(&req.id), &name(&req.nick), req.packet)
        .map(Json)
}
async fn stream(
    State(room): State<Shared>,
    Path((key, id)): Path<(String, String)>,
    req: Request<Body>,
) -> Response {
    let path = {
        let r = room.lock().unwrap();
        if key != r.key
            || !r.snapshot.streaming
            || !r.snapshot.clock.item.as_ref().is_some_and(|m| m.id == id)
        {
            return StatusCode::FORBIDDEN.into_response();
        }
        r.file.clone()
    };
    match path {
        Some(p) => media::serve(p, req).await,
        None => StatusCode::NOT_FOUND.into_response(),
    }
}
pub fn remote(c: &Core, id: &str) -> Option<media::Source> {
    let hash = id.strip_prefix("party-")?;
    if hash.len() != 64 || !hash.bytes().all(|b| b.is_ascii_hexdigit()) {
        return None;
    }
    let guard = c.session.lock().unwrap();
    if let Role::Guest(peer) = &guard.as_ref()?.role {
        Some(media::Source::Http(
            peer.client.clone(),
            format!("{}/video/{hash}", peer.endpoint),
        ))
    } else {
        None
    }
}
fn address() -> String {
    let get = || -> Option<String> {
        let s = UdpSocket::bind("0.0.0.0:0").ok()?;
        s.connect("192.0.2.1:80").ok()?;
        Some(s.local_addr().ok()?.ip().to_string())
    };
    get().unwrap_or_else(|| "127.0.0.1".into())
}
async fn create(c: &Core, title: String, nick: String, streaming: bool) -> Result<String> {
    let _ = rustls::crypto::ring::default_provider().install_default();
    let keys = rcgen::generate_simple_self_signed(vec!["xen.invalid".into()]).map_err(err)?;
    let cert = keys.cert.der().to_vec();
    let tls = RustlsConfig::from_der(vec![cert.clone()], keys.key_pair.serialize_der())
        .await
        .map_err(err)?;
    let socket = TcpListener::bind("0.0.0.0:0").map_err(err)?;
    socket.set_nonblocking(true).map_err(err)?;
    let port = socket.local_addr().map_err(err)?.port();
    let key = token();
    let room = Arc::new(Mutex::new(Room {
        key: key.clone(),
        host: name(&nick),
        snapshot: Snapshot {
            name: title,
            streaming,
            ..Default::default()
        },
        updated: Instant::now(),
        guests: Default::default(),
        file: None,
        control: None,
    }));
    let app = Router::new()
        .route("/{key}/sync", post(poll))
        .route("/{key}/video/{id}", get(stream))
        .layer(DefaultBodyLimit::max(8192))
        .with_state(room.clone());
    let handle = axum_server::Handle::new();
    let server = axum_server::from_tcp_rustls(socket, tls)
        .map_err(err)?
        .handle(handle.clone());
    tokio::spawn(async move {
        let _ = server.serve(app.into_make_service()).await;
    });
    *c.session.lock().unwrap() = Some(Session {
        role: Role::Host(room, handle),
    });
    Ok(format!(
        "xen://{}:{port}/{key}/{}",
        address(),
        B64.encode(cert)
    ))
}
#[tauri::command]
pub async fn host(
    c: tauri::State<'_, Core>,
    title: String,
    nick: String,
    streaming: bool,
) -> Result<String> {
    create(&c, title, nick, streaming).await
}
async fn connect(c: &Core, code: &str, nick: String) -> Result<Snapshot> {
    let mut parts = code
        .trim()
        .strip_prefix("xen://")
        .ok_or("Paste the complete Xen invitation.")?
        .split('/');
    let addr: SocketAddr = parts
        .next()
        .unwrap_or("")
        .parse()
        .map_err(|_| "Invalid host address.")?;
    let key = parts.next().unwrap_or("");
    if key.len() != 32 || !key.bytes().all(|b| b.is_ascii_hexdigit()) {
        return Err("Invalid invitation.".into());
    }
    let cert = B64.decode(parts.next().unwrap_or("")).map_err(err)?;
    let client = reqwest::Client::builder()
        .no_proxy()
        .redirect(reqwest::redirect::Policy::none())
        .tls_built_in_root_certs(false)
        .add_root_certificate(reqwest::Certificate::from_der(&cert).map_err(err)?)
        .resolve("xen.invalid", addr)
        .connect_timeout(Duration::from_secs(6))
        .read_timeout(Duration::from_secs(12))
        .build()
        .map_err(err)?;
    let peer = Peer {
        client,
        endpoint: format!("https://xen.invalid:{}/{key}", addr.port()),
        id: token(),
        nick,
    };
    let snap = send(c, &peer, Packet::default()).await?;
    *c.session.lock().unwrap() = Some(Session {
        role: Role::Guest(peer),
    });
    Ok(snap)
}
#[tauri::command]
pub async fn join(c: tauri::State<'_, Core>, code: String, nick: String) -> Result<Snapshot> {
    connect(&c, &code, nick).await
}
async fn send(c: &Core, p: &Peer, packet: Packet) -> Result<Snapshot> {
    let req = GuestRequest {
        id: p.id.clone(),
        nick: p.nick.clone(),
        packet,
    };
    let mut resp = p
        .client
        .post(format!("{}/sync", p.endpoint))
        .json(&req)
        .send()
        .await
        .map_err(|_| "Cannot reach host. Check the invitation and network.")?
        .error_for_status()
        .map_err(|_| "Party full or invitation expired.")?;
    let mut bytes = Vec::new();
    while let Some(chunk) = resp.chunk().await.map_err(|_| "Connection interrupted.")? {
        if bytes.len() + chunk.len() > 2_000_000 {
            return Err("Party too large.".into());
        }
        bytes.extend_from_slice(&chunk);
    }
    let mut snap: Snapshot =
        serde_json::from_slice(&bytes).map_err(|_| "Invalid party response.")?;
    snap.control = None;
    snap.src = None;
    if let Some(m) = &snap.clock.item {
        if snap.streaming && m.id.len() == 64 && m.id.bytes().all(|b| b.is_ascii_hexdigit()) {
            snap.src = Some(format!("{}/party-{}", c.base, m.id));
        }
    }
    Ok(snap)
}
async fn tick(c: &Core, packet: Packet) -> Result<Snapshot> {
    let peer = {
        let session = c.session.lock().unwrap();
        match &session.as_ref().ok_or("Party has ended.")?.role {
            Role::Guest(p) => p.clone(),
            Role::Host(shared, _) => {
                let mut room = shared.lock().unwrap();
                if let Some(clock) = &packet.clock {
                    room.file = clock.item.as_ref().and_then(|m| {
                        match c.files.lock().unwrap().get(&m.id) {
                            Some(media::Source::Local(p)) => Some(p.clone()),
                            _ => None,
                        }
                    });
                }
                let nick = room.host.clone();
                return room.sync(None, &nick, packet).map_err(err);
            }
        }
    };
    send(c, &peer, packet).await
}
#[tauri::command]
pub async fn exchange(c: tauri::State<'_, Core>, packet: Packet) -> Result<Snapshot> {
    tick(&c, packet).await
}
#[tauri::command]
pub fn leave(c: tauri::State<'_, Core>) {
    c.session.lock().unwrap().take();
}

#[cfg(test)]
mod tests {
    use super::*;
    #[tokio::test]
    async fn encrypted_party() {
        let a = Core::init(Default::default(), std::env::temp_dir())
            .await
            .unwrap();
        let b = Core::init(Default::default(), std::env::temp_dir())
            .await
            .unwrap();
        let path = a.cache.join(format!("{}.mp4", token()));
        std::fs::write(&path, b"party video").unwrap();
        let id = "a".repeat(64);
        a.files
            .lock()
            .unwrap()
            .insert(id.clone(), media::Source::Local(path.clone()));
        for streaming in [false, true] {
            let code = create(&a, "Film".into(), "Host".into(), streaming)
                .await
                .unwrap()
                .replace(&address(), "127.0.0.1");
            let track = Track {
                id: id.clone(),
                title: "Movie".into(),
                ..Default::default()
            };
            let clock = Clock {
                item: Some(track.clone()),
                time: 5.,
                speed: 1.,
                playing: false,
            };
            tick(
                &a,
                Packet {
                    clock: Some(clock.clone()),
                    queue: Some(vec![track]),
                    ..Default::default()
                },
            )
            .await
            .unwrap();
            let guest = connect(&b, &code, "Alex".into()).await.unwrap();
            assert_eq!(guest.clock.time, 5.);
            assert_eq!(guest.src.is_some(), streaming);
            let res = reqwest::Client::new()
                .get(format!("{}/party-{id}", b.base))
                .header("range", "bytes=0-4")
                .send()
                .await
                .unwrap();
            if streaming {
                assert_eq!(res.text().await.unwrap(), "party")
            } else {
                assert_eq!(res.status(), 403)
            }
            let guest = tick(
                &b,
                Packet {
                    queue: Some(vec![]),
                    chat: "hello".into(),
                    control: Some(clock.clone()),
                    ..Default::default()
                },
            )
            .await
            .unwrap();
            assert_eq!(guest.queue.len(), 1);
            let host = tick(
                &a,
                Packet {
                    locked: true,
                    ..Default::default()
                },
            )
            .await
            .unwrap();
            assert!(host.control.is_some());
            assert_eq!(host.people.len(), 2);
            assert_eq!(host.chat, vec!["Alex  ·  hello"]);
            tick(
                &b,
                Packet {
                    control: Some(clock),
                    ..Default::default()
                },
            )
            .await
            .unwrap();
            assert!(tick(&a, Packet::default()).await.unwrap().control.is_none());
        }
        std::fs::remove_file(path).unwrap();
    }
}
