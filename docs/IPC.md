# JSON IPC

When `advanced.ipc` is on, Xen listens on a local socket named `xen-player-ipc.sock` (a named pipe on Windows, an abstract/namespaced Unix socket elsewhere). Send one JSON object per line; each gets one JSON reply.

```json
{"command": ["seek", "10"]}
{"command": ["set", "speed", "1.5"]}
{"command": ["get_property", "time-pos"]}          → {"data": 12.3, "error": "success"}
{"command": ["get_property", "xen-stats"]}         → source/output fps, drops, frame-generation status
{"command": ["get_property", "xen-party"]}         → party members and offsets
{"command": ["set_property", "volume", "70"]}
{"open": ["/path/a.mkv"], "mode": "append"}         → used by single-instance hand-off
```

Any Xen command (see `app/src/commands.rs`) or mpv command works in `command`. Version 1 of this interface; additions will be backwards compatible.
