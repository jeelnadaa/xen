# xen.toml

Xen keeps every setting in one TOML file and reloads it when you save it. Errors are reported with a line number and the previous settings stay in effect.

**Where:** Windows `%APPDATA%\solarquack\Xen\data\xen.toml`, macOS `~/Library/Application Support/in.solarquack.Xen/xen.toml`, Linux `~/.local/share/xen/xen.toml`. In portable mode (an empty file named `portable` next to the executable) everything lives in `xen-data/` beside Xen.

Every key is optional; missing keys use defaults. Sections: `[general]`, `[playback]`, `[video]`, `[upscaling]`, `[framegen]`, `[audio]`, `[subtitles]`, `[interface]`, `[streaming]`, `[xen]`, `[advanced]`, `[keys]`, `[[profiles]]`. The Settings window writes the full file, so the easiest reference is your own copy after first launch.

## Examples

```toml
[framegen]
enabled = true
tier = "flow"          # auto | blend | flow | rife | cpu
mode = "adaptive"      # adaptive (match display) | fixed
multiplier = 2         # fixed mode
flow_scale = 75        # 30–100
content = "animation"  # live | animation | screen

[upscaling]
preset = "anime"       # off | light | balanced | anime | quality | nnedi3 | sharp | nvidia | pixel | custom

[keys]
"Ctrl+Shift+F" = "framegen toggle"
"K" = ""                # empty unbinds

[[profiles]]
name = "Old anime"
when_path_contains = "anime"
when_height_below = 720
set = { "upscaling.preset" = "\"anime\"", "framegen.tier" = "\"flow\"" }

[advanced]
mpv_options = ["deband-iterations=2"]   # any mpv option, applied last
```

Commands usable in `[keys]`, the palette, the CLI and IPC are listed in `app/src/commands.rs`. Anything Xen doesn't know is passed to mpv as an mpv command.
