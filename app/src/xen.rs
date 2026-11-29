//! Xen watch parties (SPEC §22): serverless, hosted from the host's own computer.
//!
//! * Transport: TCP, every frame encrypted with Noise `NNpsk0` (X25519, ChaChaPoly, SHA-256). The PSK is
//!   derived from a random party secret carried in the invite code, so only people with the code can connect
//!   and the guest knows it reached the right host (the handshake fails otherwise).
//! * The host is the authority: it keeps the playback state with a version number, validates and applies
//!   control actions, and broadcasts the result. Guests never run anything on the host.
//! * Guests align clocks with NTP-style pings (median of the lowest-RTT samples) and correct drift:
//!   < 40 ms ignore, < 1 s nudge speed by up to 5 %, otherwise seek.
//! * Sync-only mode: everyone plays their own copy; the partial file hash is compared on join.

use crossbeam_channel::{unbounded, Receiver, Sender};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::collections::{HashMap, VecDeque};
use std::io::{Read, Write};
use std::net::{IpAddr, SocketAddr, TcpListener, TcpStream, UdpSocket};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

const NOISE: &str = "Noise_NNpsk0_25519_ChaChaPoly_SHA256";
const MAX_FRAME: usize = 64 * 1024;
const MAX_CHAT: usize = 500;

fn clock() -> f64 {
    static START: std::sync::OnceLock<Instant> = std::sync::OnceLock::new();
    START.get_or_init(Instant::now).elapsed().as_secs_f64()
}

// ------------------------------------------------------------------ invite codes

#[derive(Debug, Clone, PartialEq)]
pub struct Invite {
    pub addrs: Vec<SocketAddr>,
    pub secret: [u8; 16],
}

impl Invite {
    pub fn psk(&self) -> [u8; 32] {
        let mut h = Sha256::new();
        h.update(b"xen-party-v1");
        h.update(self.secret);
        h.finalize().into()
    }
    pub fn fingerprint(&self) -> String {
        let d = Sha256::digest(self.psk());
        format!("{:02X}{:02X}-{:02X}{:02X}", d[0], d[1], d[2], d[3])
    }
    /// `xen1-<base64url>`: version, address count, each address (family, ip, port), secret.
    pub fn encode(&self) -> String {
        use base64::Engine;
        let mut b = vec![1u8, self.addrs.len().min(4) as u8];
        for a in self.addrs.iter().take(4) {
            match a.ip() {
                IpAddr::V4(v4) => {
                    b.push(4);
                    b.extend(v4.octets());
                }
                IpAddr::V6(v6) => {
                    b.push(6);
                    b.extend(v6.octets());
                }
            }
            b.extend(a.port().to_be_bytes());
        }
        b.extend(self.secret);
        format!("xen1-{}", base64::engine::general_purpose::URL_SAFE_NO_PAD.encode(b))
    }
    pub fn decode(s: &str) -> Result<Invite, String> {
        use base64::Engine;
        let s = s.trim().trim_start_matches("xen://join/").trim_start_matches("xen://");
        let body = s.strip_prefix("xen1-").ok_or("That isn't a Xen party code. Codes start with xen1-.")?;
        let b = base64::engine::general_purpose::URL_SAFE_NO_PAD.decode(body).map_err(|_| "The code is incomplete. Copy it again.")?;
        let bad = || "The code is damaged. Ask the host to copy it again.".to_string();
        if b.len() < 2 || b[0] != 1 {
            return Err(bad());
        }
        let n = b[1] as usize;
        let mut i = 2;
        let mut addrs = vec![];
        for _ in 0..n {
            let fam = *b.get(i).ok_or_else(bad)?;
            i += 1;
            let ip: IpAddr = match fam {
                4 => {
                    let o: [u8; 4] = b.get(i..i + 4).ok_or_else(bad)?.try_into().unwrap();
                    i += 4;
                    o.into()
                }
                6 => {
                    let o: [u8; 16] = b.get(i..i + 16).ok_or_else(bad)?.try_into().unwrap();
                    i += 16;
                    o.into()
                }
                _ => return Err(bad()),
            };
            let port = u16::from_be_bytes(b.get(i..i + 2).ok_or_else(bad)?.try_into().unwrap());
            i += 2;
            addrs.push(SocketAddr::new(ip, port));
        }
        let secret: [u8; 16] = b.get(i..i + 16).ok_or_else(bad)?.try_into().unwrap();
        Ok(Invite { addrs, secret })
    }
}

// ------------------------------------------------------------------ framing + encryption

struct Channel {
    stream: TcpStream,
    noise: snow::TransportState,
}

fn write_raw(s: &mut TcpStream, data: &[u8]) -> std::io::Result<()> {
    s.write_all(&(data.len() as u32).to_be_bytes())?;
    s.write_all(data)
}

fn read_raw(s: &mut TcpStream) -> std::io::Result<Vec<u8>> {
    let mut len = [0u8; 4];
    s.read_exact(&mut len)?;
    let n = u32::from_be_bytes(len) as usize;
    if n > MAX_FRAME {
        return Err(std::io::Error::other("frame too large"));
    }
    let mut buf = vec![0u8; n];
    s.read_exact(&mut buf)?;
    Ok(buf)
}

impl Channel {
    fn handshake(mut stream: TcpStream, psk: &[u8; 32], initiator: bool) -> Result<Channel, String> {
        stream.set_read_timeout(Some(Duration::from_secs(8))).ok();
        let b = snow::Builder::new(NOISE.parse().unwrap()).psk(0, psk).map_err(|e| e.to_string())?;
        let mut hs = if initiator { b.build_initiator() } else { b.build_responder() }.map_err(|e| e.to_string())?;
        let mut buf = vec![0u8; 1024];
        let mut payload = vec![0u8; 1024];
        let err = |_| "Couldn't establish an encrypted connection: wrong or expired code.".to_string();
        if initiator {
            let n = hs.write_message(&[], &mut buf).map_err(|e| e.to_string())?;
            write_raw(&mut stream, &buf[..n]).map_err(|e| e.to_string())?;
            let msg = read_raw(&mut stream).map_err(|e| e.to_string())?;
            hs.read_message(&msg, &mut payload).map_err(err)?;
        } else {
            let msg = read_raw(&mut stream).map_err(|e| e.to_string())?;
            hs.read_message(&msg, &mut payload).map_err(err)?;
            let n = hs.write_message(&[], &mut buf).map_err(|e| e.to_string())?;
            write_raw(&mut stream, &buf[..n]).map_err(|e| e.to_string())?;
        }
        stream.set_read_timeout(None).ok();
        stream.set_nodelay(true).ok();
        Ok(Channel { stream, noise: hs.into_transport_mode().map_err(|e| e.to_string())? })
    }
}

/// Split one encrypted channel into a sender and a reader thread.
struct Link {
    writer: Arc<Mutex<(TcpStream, Arc<Mutex<snow::TransportState>>)>>,
}

impl Link {
    fn send(&self, m: &Msg) -> bool {
        let data = serde_json::to_vec(m).unwrap_or_default();
        if data.len() > MAX_FRAME - 64 {
            return false;
        }
        let mut w = self.writer.lock().unwrap();
        let mut out = vec![0u8; data.len() + 64];
        let n = match w.1.lock().unwrap().write_message(&data, &mut out) {
            Ok(n) => n,
            Err(_) => return false,
        };
        write_raw(&mut w.0, &out[..n]).is_ok()
    }
}

fn split(ch: Channel, on_msg: impl Fn(Msg) + Send + 'static, on_close: impl FnOnce() + Send + 'static) -> Result<Link, String> {
    let noise = Arc::new(Mutex::new(ch.noise));
    let mut reader = ch.stream.try_clone().map_err(|e| e.to_string())?;
    let link = Link { writer: Arc::new(Mutex::new((ch.stream, noise.clone()))) };
    std::thread::spawn(move || {
        let mut plain = vec![0u8; MAX_FRAME];
        while let Ok(frame) = read_raw(&mut reader) {
            let n = match noise.lock().unwrap().read_message(&frame, &mut plain) {
                Ok(n) => n,
                Err(_) => break,
            };
            match serde_json::from_slice::<Msg>(&plain[..n]) {
                Ok(m) => on_msg(m),
                Err(_) => continue, // strict parsing: unknown or malformed messages are dropped
            }
        }
        on_close();
    });
    Ok(link)
}

// ------------------------------------------------------------------ protocol

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct PlayState {
    pub version: u64,
    pub item: String,
    pub position: f64,
    pub paused: bool,
    pub speed: f64,
    /// Host clock time when `position` was true.
    pub at: f64,
}

impl PlayState {
    pub fn expected(&self, host_now: f64) -> f64 {
        if self.paused {
            self.position
        } else {
            self.position + (host_now - self.at).max(0.0) * self.speed
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub enum Action {
    Play,
    Pause,
    Seek(f64),
    Speed(f64),
    Item(String),
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct Member {
    pub id: u32,
    pub nick: String,
    pub color: String,
    pub host: bool,
    pub offset_ms: i32,
    pub ping_ms: u32,
    pub buffering: bool,
    pub same_file: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct ChatLine {
    pub ts: i64,
    pub from: String,
    pub color: String,
    pub text: String,
    pub system: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "t")]
enum Msg {
    Hello { nick: String, color: String, file_hash: String, password: String, version: String },
    Welcome { you: u32, party: String, state: PlayState, file_hash: String, history: Vec<ChatLine> },
    Refused { reason: String },
    State { state: PlayState, by: String },
    Control { action: Action },
    Ping { t0: f64 },
    Pong { t0: f64, host: f64 },
    Report { position: f64, buffering: bool, ping_ms: u32, offset_ms: i32 },
    Members { members: Vec<Member> },
    Chat { line: ChatLine },
    Say { text: String },
    React { emoji: String },
    Reaction { from: String, emoji: String },
    Waiting { names: Vec<String> },
    Bye { reason: String },
}

/// Events the UI receives.
#[derive(Debug, Clone)]
pub enum Event {
    Started { code: String, link: String, fingerprint: String, reachability: String },
    Joined { party: String, same_file: bool },
    /// Apply this playback state (guests) or a guest's request was applied (host).
    State { state: PlayState, by: String },
    Correct(Correction),
    Members(Vec<Member>),
    Chat(ChatLine),
    Reaction { from: String, emoji: String },
    Waiting(Vec<String>),
    Ended(String),
    Error(String),
}

#[derive(Debug, Clone, PartialEq)]
pub enum Correction {
    None,
    Speed(f64),
    Seek(f64),
}

/// SPEC §22.4 drift rule.
pub fn correction(local: f64, expected: f64, speed: f64) -> Correction {
    let d = expected - local;
    if d.abs() < 0.04 {
        Correction::None
    } else if d.abs() < 1.0 {
        // Catch up over ~2 s, capped at ±5 %.
        Correction::Speed(speed * (1.0 + (d / 2.0).clamp(-0.05, 0.05)))
    } else {
        Correction::Seek(expected)
    }
}

/// NTP-style clock offset estimate: median offset of the lowest-RTT samples.
#[derive(Debug, Default)]
pub struct ClockSync {
    samples: VecDeque<(f64, f64)>, // (rtt, offset)
}

impl ClockSync {
    pub fn add(&mut self, t0: f64, host: f64, t1: f64) {
        let rtt = (t1 - t0).max(0.0);
        let offset = host - (t0 + rtt / 2.0);
        self.samples.push_back((rtt, offset));
        while self.samples.len() > 12 {
            self.samples.pop_front();
        }
    }
    pub fn offset(&self) -> Option<f64> {
        if self.samples.is_empty() {
            return None;
        }
        let mut best: Vec<_> = self.samples.iter().copied().collect();
        best.sort_by(|a, b| a.0.total_cmp(&b.0));
        let mut offs: Vec<f64> = best.iter().take(5).map(|s| s.1).collect();
        offs.sort_by(|a, b| a.total_cmp(b));
        Some(offs[offs.len() / 2])
    }
    pub fn rtt(&self) -> f64 {
        self.samples.iter().map(|s| s.0).fold(f64::MAX, f64::min).min(10.0)
    }
}

// ------------------------------------------------------------------ host

pub struct HostOptions {
    pub party: String,
    pub password: String,
    pub nick: String,
    pub color: String,
    pub port: u16,
    pub max_guests: u32,
    pub everyone_controls: bool,
    pub wait_for_everyone: bool,
    pub file_hash: String,
    pub upnp: bool,
}

struct Guest {
    link: Link,
    member: Member,
    last_action: f64,
    chat_times: VecDeque<f64>,
}

struct HostShared {
    opts: HostOptions,
    state: PlayState,
    guests: HashMap<u32, Guest>,
    history: Vec<ChatLine>,
    next_id: u32,
    banned: Vec<IpAddr>,
    waiting_since: Option<f64>,
}

/// Handle owned by the UI. Commands go in, events come out.
pub struct Party {
    pub is_host: bool,
    pub events: Receiver<Event>,
    cmd: Sender<Cmd>,
    pub invite: Option<Invite>,
    pub me: String,
}

enum Cmd {
    Local(Action, f64, bool),
    LocalReport { position: f64, buffering: bool },
    Say(String),
    React(String),
    Kick(u32),
    End,
}

fn now_ts() -> i64 {
    crate::db::now()
}

fn local_ips() -> Vec<IpAddr> {
    // The OS picks the outbound interface for a UDP "connect" without sending anything.
    let mut v = vec![];
    if let Ok(s) = UdpSocket::bind("0.0.0.0:0") {
        if s.connect("192.0.2.1:9").is_ok() {
            if let Ok(a) = s.local_addr() {
                v.push(a.ip());
            }
        }
    }
    v
}

impl Party {
    pub fn host(opts: HostOptions, initial: PlayState) -> Result<Party, String> {
        let listener = TcpListener::bind(("0.0.0.0", opts.port))
            .or_else(|_| TcpListener::bind(("0.0.0.0", 0)))
            .map_err(|e| format!("Couldn't open a port for the party: {e}"))?;
        let port = listener.local_addr().map_err(|e| e.to_string())?.port();
        let mut secret = [0u8; 16];
        rand::fill(&mut secret);
        let mut addrs: Vec<SocketAddr> = local_ips().into_iter().map(|ip| SocketAddr::new(ip, port)).collect();
        let mut reach = "Same network only (LAN).".to_string();
        if opts.upnp {
            match upnp::map_port(port, "Xen watch party") {
                Ok(ext) => {
                    addrs.insert(0, SocketAddr::new(ext, port));
                    reach = format!("Reachable from the internet at {ext}:{port} (router port opened with UPnP).");
                }
                Err(e) => reach = format!("Same network only: {e} For friends elsewhere, use Tailscale or ZeroTier and share the code again, or forward TCP port {port}."),
            }
        }
        if addrs.is_empty() {
            addrs.push(SocketAddr::new(IpAddr::from([127, 0, 0, 1]), port));
        }
        let invite = Invite { addrs, secret };
        let (ev_tx, ev_rx) = unbounded();
        let (cmd_tx, cmd_rx) = unbounded::<Cmd>();
        let _ = ev_tx.send(Event::Started {
            code: invite.encode(),
            link: format!("xen://join/{}", invite.encode()),
            fingerprint: invite.fingerprint(),
            reachability: reach,
        });
        let me = opts.nick.clone();
        let shared = Arc::new(Mutex::new(HostShared {
            history: vec![ChatLine { ts: now_ts(), from: String::new(), color: String::new(), text: format!("{} started the party", opts.nick), system: true }],
            opts,
            state: initial,
            guests: HashMap::new(),
            next_id: 1,
            banned: vec![],
            waiting_since: None,
        }));
        let psk = invite.psk();
        // Accept loop
        {
            let shared = shared.clone();
            let ev_tx = ev_tx.clone();
            std::thread::spawn(move || {
                for stream in listener.incoming().flatten() {
                    let peer = stream.peer_addr().map(|a| a.ip()).ok();
                    if peer.map(|p| shared.lock().unwrap().banned.contains(&p)).unwrap_or(false) {
                        continue;
                    }
                    let shared = shared.clone();
                    let ev_tx = ev_tx.clone();
                    std::thread::spawn(move || {
                        if let Ok(ch) = Channel::handshake(stream, &psk, false) {
                            host_accept(ch, shared, ev_tx, peer);
                        }
                    });
                }
            });
        }
        // Command + housekeeping loop
        {
            let shared = shared.clone();
            let ev_tx = ev_tx.clone();
            std::thread::spawn(move || host_loop(shared, cmd_rx, ev_tx, port));
        }
        Ok(Party { is_host: true, events: ev_rx, cmd: cmd_tx, invite: Some(invite), me })
    }

    pub fn join(code: &str, nick: String, color: String, password: String, file_hash: String) -> Result<Party, String> {
        let invite = Invite::decode(code)?;
        let mut last_err = String::from("The host can't be reached.");
        let mut channel = None;
        for a in &invite.addrs {
            match TcpStream::connect_timeout(a, Duration::from_secs(4)) {
                Ok(s) => match Channel::handshake(s, &invite.psk(), true) {
                    Ok(c) => {
                        channel = Some(c);
                        break;
                    }
                    Err(e) => last_err = e,
                },
                Err(e) => last_err = format!("Couldn't reach {a}: {e}"),
            }
        }
        let ch = channel.ok_or_else(|| {
            format!("{last_err} If you're on different networks, the host may need a tunnel (Tailscale, ZeroTier) or a forwarded port.")
        })?;
        let (ev_tx, ev_rx) = unbounded();
        let (cmd_tx, cmd_rx) = unbounded::<Cmd>();
        let sync = Arc::new(Mutex::new(ClockSync::default()));
        let state: Arc<Mutex<Option<PlayState>>> = Arc::new(Mutex::new(None));
        let my_hash = file_hash.clone();
        let link = {
            let ev_tx = ev_tx.clone();
            let ev_close = ev_tx.clone();
            let sync = sync.clone();
            let state = state.clone();
            split(
                ch,
                move |m| match m {
                    Msg::Welcome { party, state: s, file_hash, history, .. } => {
                        *state.lock().unwrap() = Some(s.clone());
                        let _ = ev_tx.send(Event::Joined { party, same_file: file_hash.is_empty() || my_hash.is_empty() || file_hash == my_hash });
                        for h in history {
                            let _ = ev_tx.send(Event::Chat(h));
                        }
                        let _ = ev_tx.send(Event::State { state: s, by: String::new() });
                    }
                    Msg::Refused { reason } => {
                        let _ = ev_tx.send(Event::Ended(reason));
                    }
                    Msg::State { state: s, by } => {
                        *state.lock().unwrap() = Some(s.clone());
                        let _ = ev_tx.send(Event::State { state: s, by });
                    }
                    Msg::Pong { t0, host } => sync.lock().unwrap().add(t0, host, clock()),
                    Msg::Members { members } => {
                        let _ = ev_tx.send(Event::Members(members));
                    }
                    Msg::Chat { line } => {
                        let _ = ev_tx.send(Event::Chat(line));
                    }
                    Msg::Reaction { from, emoji } => {
                        let _ = ev_tx.send(Event::Reaction { from, emoji });
                    }
                    Msg::Waiting { names } => {
                        let _ = ev_tx.send(Event::Waiting(names));
                    }
                    Msg::Bye { reason } => {
                        let _ = ev_tx.send(Event::Ended(reason));
                    }
                    _ => {}
                },
                move || {
                    let _ = ev_close.send(Event::Ended("Disconnected from the host.".into()));
                },
            )?
        };
        link.send(&Msg::Hello { nick: nick.clone(), color, file_hash, password, version: env!("CARGO_PKG_VERSION").into() });
        let me = nick.clone();
        std::thread::spawn(move || guest_loop(link, cmd_rx, ev_tx, sync, state));
        Ok(Party { is_host: false, events: ev_rx, cmd: cmd_tx, invite: Some(invite), me })
    }

    /// The local user pressed play/pause/seek/... `position` is the current local media time.
    pub fn action(&self, a: Action, position: f64, paused: bool) {
        let _ = self.cmd.send(Cmd::Local(a, position, paused));
    }
    /// Report local position once a second (drives drift correction and the people list).
    pub fn report(&self, position: f64, buffering: bool) {
        let _ = self.cmd.send(Cmd::LocalReport { position, buffering });
    }
    pub fn say(&self, text: &str) {
        let _ = self.cmd.send(Cmd::Say(text.chars().take(MAX_CHAT).collect()));
    }
    pub fn react(&self, emoji: &str) {
        let _ = self.cmd.send(Cmd::React(emoji.chars().take(8).collect()));
    }
    pub fn kick(&self, id: u32) {
        let _ = self.cmd.send(Cmd::Kick(id));
    }
    pub fn end(&self) {
        let _ = self.cmd.send(Cmd::End);
    }
}

fn host_accept(ch: Channel, shared: Arc<Mutex<HostShared>>, ev_tx: Sender<Event>, peer: Option<IpAddr>) {
    let id = {
        let mut s = shared.lock().unwrap();
        s.next_id += 1;
        s.next_id
    };
    let sh2 = shared.clone();
    let ev2 = ev_tx.clone();
    let sh_close = shared.clone();
    let ev_close = ev_tx.clone();
    let link = match split(
        ch,
        move |m| host_on_msg(&sh2, &ev2, id, m),
        move || {
            let mut s = sh_close.lock().unwrap();
            if let Some(g) = s.guests.remove(&id) {
                let line = ChatLine { ts: now_ts(), from: String::new(), color: String::new(), text: format!("{} left", g.member.nick), system: true };
                s.history.push(line.clone());
                broadcast(&s, &Msg::Chat { line: line.clone() });
                let _ = ev_close.send(Event::Chat(line));
                send_members(&s, &ev_close);
            }
        },
    ) {
        Ok(l) => l,
        Err(_) => return,
    };
    let _ = peer;
    shared.lock().unwrap().guests.insert(
        id,
        Guest {
            link,
            member: Member { id, nick: String::new(), color: String::new(), host: false, offset_ms: 0, ping_ms: 0, buffering: false, same_file: true },
            last_action: f64::NEG_INFINITY,
            chat_times: VecDeque::new(),
        },
    );
}

fn broadcast(s: &HostShared, m: &Msg) {
    for g in s.guests.values().filter(|g| !g.member.nick.is_empty()) {
        g.link.send(m);
    }
}

fn members(s: &HostShared) -> Vec<Member> {
    let mut v = vec![Member { id: 0, nick: s.opts.nick.clone(), color: s.opts.color.clone(), host: true, offset_ms: 0, ping_ms: 0, buffering: false, same_file: true }];
    v.extend(s.guests.values().filter(|g| !g.member.nick.is_empty()).map(|g| g.member.clone()));
    v
}

fn send_members(s: &HostShared, ev: &Sender<Event>) {
    let m = members(s);
    broadcast(s, &Msg::Members { members: m.clone() });
    let _ = ev.send(Event::Members(m));
}

fn apply_action(state: &mut PlayState, a: &Action, now: f64) {
    let pos = state.expected(now);
    state.version += 1;
    match a {
        Action::Play => {
            state.position = pos;
            state.paused = false;
            // Start slightly in the future so everyone begins at the same real moment.
            state.at = now + 0.15;
        }
        Action::Pause => {
            state.position = pos;
            state.paused = true;
            state.at = now;
        }
        Action::Seek(t) => {
            state.position = t.max(0.0);
            state.at = now + 0.1;
        }
        Action::Speed(x) => {
            state.position = pos;
            state.speed = x.clamp(0.1, 8.0);
            state.at = now;
        }
        Action::Item(item) => {
            state.item = item.clone();
            state.position = 0.0;
            state.at = now + 0.5;
        }
    }
}

pub fn describe(a: &Action, who: &str) -> String {
    match a {
        Action::Play => format!("{who} pressed play"),
        Action::Pause => format!("{who} paused"),
        Action::Seek(t) => format!("{who} jumped to {}", crate::util::fmt_time(*t)),
        Action::Speed(x) => format!("{who} set speed to {x}×"),
        Action::Item(i) => format!("{who} switched to {}", std::path::Path::new(i).file_name().map(|s| s.to_string_lossy().into_owned()).unwrap_or_default()),
    }
}

fn host_on_msg(shared: &Arc<Mutex<HostShared>>, ev: &Sender<Event>, id: u32, m: Msg) {
    let mut s = shared.lock().unwrap();
    let now = clock();
    match m {
        Msg::Hello { nick, color, file_hash, password, .. } => {
            let refuse = if !s.opts.password.is_empty() && password != s.opts.password {
                Some("Wrong party password.")
            } else if s.guests.values().filter(|g| !g.member.nick.is_empty()).count() as u32 >= s.opts.max_guests {
                Some("The party is full.")
            } else {
                None
            };
            if let Some(r) = refuse {
                if let Some(g) = s.guests.remove(&id) {
                    g.link.send(&Msg::Refused { reason: r.into() });
                }
                return;
            }
            let nick: String = nick.trim().chars().take(24).collect();
            let nick = if nick.is_empty() { format!("Guest {id}") } else { nick };
            let same = s.opts.file_hash.is_empty() || file_hash.is_empty() || file_hash == s.opts.file_hash;
            let (state, history, party, host_hash) = (s.state.clone(), s.history.iter().rev().take(50).rev().cloned().collect(), s.opts.party.clone(), s.opts.file_hash.clone());
            if let Some(g) = s.guests.get_mut(&id) {
                g.member.nick = nick.clone();
                g.member.color = color.chars().take(9).collect();
                g.member.same_file = same;
                g.link.send(&Msg::Welcome { you: id, party, state, file_hash: host_hash, history });
            }
            let text = if same { format!("{nick} joined") } else { format!("{nick} joined with a different file; sync may be off") };
            let line = ChatLine { ts: now_ts(), from: String::new(), color: String::new(), text, system: true };
            s.history.push(line.clone());
            broadcast(&s, &Msg::Chat { line: line.clone() });
            let _ = ev.send(Event::Chat(line));
            send_members(&s, ev);
        }
        Msg::Ping { t0 } => {
            if let Some(g) = s.guests.get(&id) {
                g.link.send(&Msg::Pong { t0, host: now });
            }
        }
        Msg::Report { buffering, ping_ms, offset_ms, .. } => {
            if let Some(g) = s.guests.get_mut(&id) {
                g.member.buffering = buffering;
                g.member.ping_ms = ping_ms;
                g.member.offset_ms = offset_ms;
            }
        }
        Msg::Control { action } => {
            let Some(g) = s.guests.get_mut(&id) else { return };
            // Anti-chaos: 400 ms cooldown per person.
            if now - g.last_action < 0.4 {
                return;
            }
            g.last_action = now;
            let who = g.member.nick.clone();
            if !s.opts.everyone_controls {
                return;
            }
            let mut st = s.state.clone();
            apply_action(&mut st, &action, now);
            s.state = st.clone();
            broadcast(&s, &Msg::State { state: st.clone(), by: who.clone() });
            let _ = ev.send(Event::State { state: st, by: who.clone() });
            let line = ChatLine { ts: now_ts(), from: String::new(), color: String::new(), text: describe(&action, &who), system: true };
            s.history.push(line.clone());
            broadcast(&s, &Msg::Chat { line: line.clone() });
            let _ = ev.send(Event::Chat(line));
        }
        Msg::Say { text } => {
            let Some(g) = s.guests.get_mut(&id) else { return };
            g.chat_times.push_back(now);
            while g.chat_times.front().map(|t| now - t > 4.0).unwrap_or(false) {
                g.chat_times.pop_front();
            }
            if g.chat_times.len() > 6 {
                return; // rate limit
            }
            let line = ChatLine { ts: now_ts(), from: g.member.nick.clone(), color: g.member.color.clone(), text: text.chars().take(MAX_CHAT).collect(), system: false };
            s.history.push(line.clone());
            broadcast(&s, &Msg::Chat { line: line.clone() });
            let _ = ev.send(Event::Chat(line));
        }
        Msg::React { emoji } => {
            let Some(g) = s.guests.get(&id) else { return };
            let from = g.member.nick.clone();
            let emoji: String = emoji.chars().take(8).collect();
            broadcast(&s, &Msg::Reaction { from: from.clone(), emoji: emoji.clone() });
            let _ = ev.send(Event::Reaction { from, emoji });
        }
        _ => {}
    }
}

fn host_loop(shared: Arc<Mutex<HostShared>>, cmd: Receiver<Cmd>, ev: Sender<Event>, port: u16) {
    let mut last_members = 0.0;
    loop {
        match cmd.recv_timeout(Duration::from_millis(250)) {
            Ok(Cmd::Local(a, _pos, _paused)) => {
                let mut s = shared.lock().unwrap();
                let mut st = s.state.clone();
                apply_action(&mut st, &a, clock());
                s.state = st.clone();
                let by = s.opts.nick.clone();
                broadcast(&s, &Msg::State { state: st.clone(), by: by.clone() });
                let line = ChatLine { ts: now_ts(), from: String::new(), color: String::new(), text: describe(&a, &by), system: true };
                s.history.push(line.clone());
                broadcast(&s, &Msg::Chat { line });
            }
            Ok(Cmd::LocalReport { position, buffering: _ }) => {
                // Host is the reference: resync the canonical position to real playback, without a version bump.
                let mut s = shared.lock().unwrap();
                let now = clock();
                if !s.state.paused && (s.state.expected(now) - position).abs() > 0.25 {
                    s.state.position = position;
                    s.state.at = now;
                    let st = s.state.clone();
                    broadcast(&s, &Msg::State { state: st, by: String::new() });
                }
            }
            Ok(Cmd::Say(text)) => {
                let mut s = shared.lock().unwrap();
                let line = ChatLine { ts: now_ts(), from: s.opts.nick.clone(), color: s.opts.color.clone(), text, system: false };
                s.history.push(line.clone());
                broadcast(&s, &Msg::Chat { line: line.clone() });
                let _ = ev.send(Event::Chat(line));
            }
            Ok(Cmd::React(emoji)) => {
                let s = shared.lock().unwrap();
                broadcast(&s, &Msg::Reaction { from: s.opts.nick.clone(), emoji: emoji.clone() });
                let _ = ev.send(Event::Reaction { from: s.opts.nick.clone(), emoji });
            }
            Ok(Cmd::Kick(id)) => {
                let mut s = shared.lock().unwrap();
                if let Some(g) = s.guests.remove(&id) {
                    g.link.send(&Msg::Bye { reason: "The host removed you from the party.".into() });
                    let _ = g.link.writer.lock().unwrap().0.shutdown(std::net::Shutdown::Both);
                    if let Ok(addr) = g.link.writer.lock().unwrap().0.peer_addr() {
                        s.banned.push(addr.ip());
                    }
                }
                send_members(&s, &ev);
            }
            Ok(Cmd::End) | Err(crossbeam_channel::RecvTimeoutError::Disconnected) => {
                let s = shared.lock().unwrap();
                broadcast(&s, &Msg::Bye { reason: "The host ended the party.".into() });
                for g in s.guests.values() {
                    let _ = g.link.writer.lock().unwrap().0.shutdown(std::net::Shutdown::Both);
                }
                if s.opts.upnp {
                    let _ = upnp::unmap_port(port);
                }
                let _ = ev.send(Event::Ended("Party ended.".into()));
                return;
            }
            Err(_) => {}
        }
        let now = clock();
        let mut s = shared.lock().unwrap();
        // Wait for everyone (SPEC §22.4), with a 20 s timeout so one stuck guest can't block the party.
        if s.opts.wait_for_everyone && !s.state.paused {
            let waiting: Vec<String> = s.guests.values().filter(|g| g.member.buffering && !g.member.nick.is_empty()).map(|g| g.member.nick.clone()).collect();
            if !waiting.is_empty() {
                let since = *s.waiting_since.get_or_insert(now);
                if now - since < 20.0 {
                    broadcast(&s, &Msg::Waiting { names: waiting.clone() });
                    let _ = ev.send(Event::Waiting(waiting));
                }
            } else if s.waiting_since.take().is_some() {
                broadcast(&s, &Msg::Waiting { names: vec![] });
                let _ = ev.send(Event::Waiting(vec![]));
            }
        }
        if now - last_members > 2.0 {
            last_members = now;
            send_members(&s, &ev);
        }
    }
}

fn guest_loop(link: Link, cmd: Receiver<Cmd>, ev: Sender<Event>, sync: Arc<Mutex<ClockSync>>, state: Arc<Mutex<Option<PlayState>>>) {
    let mut last_ping = 0.0;
    loop {
        match cmd.recv_timeout(Duration::from_millis(200)) {
            Ok(Cmd::Local(a, _, _)) => {
                link.send(&Msg::Control { action: a });
            }
            Ok(Cmd::LocalReport { position, buffering }) => {
                let off = sync.lock().unwrap().offset();
                let st = state.lock().unwrap().clone();
                let mut offset_ms = 0;
                if let (Some(off), Some(st)) = (off, st) {
                    let host_now = clock() + off;
                    let expected = st.expected(host_now);
                    offset_ms = ((position - expected) * 1000.0) as i32;
                    if !st.paused && !buffering {
                        let c = correction(position, expected, st.speed);
                        if c != Correction::None {
                            let _ = ev.send(Event::Correct(c));
                        }
                    } else if st.paused && (position - st.position).abs() > 0.25 {
                        let _ = ev.send(Event::Correct(Correction::Seek(st.position)));
                    }
                }
                let ping_ms = (sync.lock().unwrap().rtt() * 1000.0) as u32;
                link.send(&Msg::Report { position, buffering, ping_ms, offset_ms });
            }
            Ok(Cmd::Say(text)) => {
                link.send(&Msg::Say { text });
            }
            Ok(Cmd::React(emoji)) => {
                link.send(&Msg::React { emoji });
            }
            Ok(Cmd::Kick(_)) => {}
            Ok(Cmd::End) | Err(crossbeam_channel::RecvTimeoutError::Disconnected) => {
                let _ = link.writer.lock().unwrap().0.shutdown(std::net::Shutdown::Both);
                return;
            }
            Err(_) => {}
        }
        let now = clock();
        if now - last_ping > 1.0 {
            last_ping = now;
            if !link.send(&Msg::Ping { t0: now }) {
                let _ = ev.send(Event::Ended("Lost connection to the host.".into()));
                return;
            }
        }
    }
}

/// Map host clock state to local time: what position should the local player be at right now?
pub fn host_now(offset: f64) -> f64 {
    clock() + offset
}

// ------------------------------------------------------------------ UPnP IGD (port opening)

pub mod upnp {
    use std::net::{IpAddr, UdpSocket};
    use std::time::Duration;

    fn discover() -> Result<(String, String), String> {
        let s = UdpSocket::bind("0.0.0.0:0").map_err(|e| e.to_string())?;
        s.set_read_timeout(Some(Duration::from_millis(1500))).ok();
        let req = "M-SEARCH * HTTP/1.1\r\nHOST: 239.255.255.250:1900\r\nMAN: \"ssdp:discover\"\r\nMX: 1\r\nST: urn:schemas-upnp-org:device:InternetGatewayDevice:1\r\n\r\n";
        s.send_to(req.as_bytes(), "239.255.255.250:1900").map_err(|e| e.to_string())?;
        let mut buf = [0u8; 2048];
        let (n, _) = s.recv_from(&mut buf).map_err(|_| "No UPnP router answered.".to_string())?;
        let text = String::from_utf8_lossy(&buf[..n]);
        let location = text
            .lines()
            .find_map(|l| l.split_once(':').filter(|(k, _)| k.eq_ignore_ascii_case("location")).map(|(_, v)| v.trim().to_string()))
            .ok_or("The router's UPnP answer had no location.")?;
        let desc = crate::net::get_text(&location)?;
        let service = ["WANIPConnection:2", "WANIPConnection:1", "WANPPPConnection:1"]
            .iter()
            .find_map(|svc| {
                let i = desc.find(&format!("urn:schemas-upnp-org:service:{svc}"))?;
                let rest = &desc[i..];
                let c = rest.find("<controlURL>")? + "<controlURL>".len();
                let e = rest[c..].find("</controlURL>")?;
                Some((format!("urn:schemas-upnp-org:service:{svc}"), rest[c..c + e].trim().to_string()))
            })
            .ok_or("The router doesn't offer port mapping.")?;
        let base = location.split('/').take(3).collect::<Vec<_>>().join("/");
        let control = if service.1.starts_with("http") { service.1 } else { format!("{base}{}{}", if service.1.starts_with('/') { "" } else { "/" }, service.1) };
        Ok((service.0, control))
    }

    fn soap(control: &str, service: &str, action: &str, args: &str) -> Result<String, String> {
        let body = format!(
            "<?xml version=\"1.0\"?><s:Envelope xmlns:s=\"http://schemas.xmlsoap.org/soap/envelope/\" s:encodingStyle=\"http://schemas.xmlsoap.org/soap/encoding/\"><s:Body><u:{action} xmlns:u=\"{service}\">{args}</u:{action}></s:Body></s:Envelope>"
        );
        let mut res = crate::net::agent()
            .post(control)
            .header("Content-Type", "text/xml; charset=\"utf-8\"")
            .header("SOAPAction", format!("\"{service}#{action}\""))
            .send(body)
            .map_err(|e| e.to_string())?;
        let ok = res.status().is_success();
        let text = res.body_mut().read_to_string().unwrap_or_default();
        if ok {
            Ok(text)
        } else {
            Err("The router refused to open a port.".into())
        }
    }

    pub fn map_port(port: u16, name: &str) -> Result<IpAddr, String> {
        let (service, control) = discover()?;
        let local = super::local_ips().into_iter().next().ok_or("No local network address.")?;
        let args = format!(
            "<NewRemoteHost></NewRemoteHost><NewExternalPort>{port}</NewExternalPort><NewProtocol>TCP</NewProtocol><NewInternalPort>{port}</NewInternalPort><NewInternalClient>{local}</NewInternalClient><NewEnabled>1</NewEnabled><NewPortMappingDescription>{name}</NewPortMappingDescription><NewLeaseDuration>14400</NewLeaseDuration>"
        );
        soap(&control, &service, "AddPortMapping", &args)?;
        let r = soap(&control, &service, "GetExternalIPAddress", "")?;
        let s = r.find("<NewExternalIPAddress>").ok_or("Router didn't report its address.")? + "<NewExternalIPAddress>".len();
        let e = r[s..].find('<').ok_or("Router didn't report its address.")?;
        let ip: IpAddr = r[s..s + e].trim().parse().map_err(|_| "Router reported an invalid address.".to_string())?;
        if let IpAddr::V4(v4) = ip {
            let o = v4.octets();
            // 100.64.0.0/10 is carrier-grade NAT: the port is open on the router but not reachable from outside.
            if o[0] == 100 && (64..128).contains(&o[1]) || v4.is_private() {
                return Err("Your internet provider uses carrier-grade NAT, so friends can't connect in directly.".into());
            }
        }
        Ok(ip)
    }

    pub fn unmap_port(port: u16) -> Result<(), String> {
        let (service, control) = discover()?;
        soap(&control, &service, "DeletePortMapping", &format!("<NewRemoteHost></NewRemoteHost><NewExternalPort>{port}</NewExternalPort><NewProtocol>TCP</NewProtocol>")).map(|_| ())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn invite_roundtrip() {
        let i = Invite { addrs: vec!["192.168.1.20:47410".parse().unwrap(), "[2001:db8::1]:47410".parse().unwrap()], secret: [7; 16] };
        let code = i.encode();
        assert!(code.starts_with("xen1-"));
        assert_eq!(Invite::decode(&code).unwrap(), i);
        assert_eq!(Invite::decode(&format!("xen://join/{code}")).unwrap(), i);
        assert!(Invite::decode("hello").is_err());
        assert!(Invite::decode("xen1-AAAA").is_err());
    }

    #[test]
    fn drift_rules() {
        assert_eq!(correction(10.0, 10.03, 1.0), Correction::None);
        match correction(10.0, 10.5, 1.0) {
            Correction::Speed(s) => assert!(s > 1.0 && s <= 1.05),
            c => panic!("{c:?}"),
        }
        assert_eq!(correction(10.0, 14.0, 1.0), Correction::Seek(14.0));
    }

    #[test]
    fn clock_sync_uses_low_rtt_samples() {
        let mut c = ClockSync::default();
        // True offset 5.0; one slow sample skews naive averaging.
        c.add(0.0, 5.01, 0.02);
        c.add(1.0, 6.01, 1.02);
        c.add(2.0, 7.4, 2.9);
        c.add(3.0, 8.01, 3.02);
        assert!((c.offset().unwrap() - 5.0).abs() < 0.02);
    }

    #[test]
    fn host_and_guest_over_loopback() {
        let opts = HostOptions {
            party: "Test".into(),
            password: String::new(),
            nick: "Host".into(),
            color: "#4FD1C5".into(),
            port: 0,
            max_guests: 4,
            everyone_controls: true,
            wait_for_everyone: false,
            file_hash: "abc".into(),
            upnp: false,
        };
        let st = PlayState { version: 0, item: "ep1".into(), position: 0.0, paused: true, speed: 1.0, at: 0.0 };
        let host = Party::host(opts, st).unwrap();
        let code = match host.events.recv_timeout(Duration::from_secs(2)).unwrap() {
            Event::Started { code, .. } => code,
            e => panic!("{e:?}"),
        };
        // Point the code at loopback for the test.
        let mut inv = Invite::decode(&code).unwrap();
        let port = inv.addrs[0].port();
        inv.addrs = vec![SocketAddr::new(IpAddr::from([127, 0, 0, 1]), port)];
        let guest = Party::join(&inv.encode(), "Ria".into(), "#ED8063".into(), String::new(), "abc".into()).unwrap();
        let mut joined = false;
        for _ in 0..20 {
            if let Ok(Event::Joined { same_file, .. }) = guest.events.recv_timeout(Duration::from_millis(200)) {
                assert!(same_file);
                joined = true;
                break;
            }
        }
        assert!(joined);
        guest.action(Action::Seek(42.0), 0.0, true);
        let mut seen = false;
        for _ in 0..30 {
            if let Ok(Event::State { state, by }) = host.events.recv_timeout(Duration::from_millis(200)) {
                if by == "Ria" {
                    assert_eq!(state.position, 42.0);
                    seen = true;
                    break;
                }
            }
        }
        assert!(seen, "host applied the guest's seek");
        // Wrong code is refused by the handshake.
        let mut wrong = inv.clone();
        wrong.secret[0] ^= 1;
        assert!(Party::join(&wrong.encode(), "X".into(), String::new(), String::new(), String::new()).is_err());
        host.end();
    }
}
