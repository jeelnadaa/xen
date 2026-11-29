//! Nightswim design tokens (design/claude-goat/DESIGN.md §2–§5) mapped onto egui.

use egui::{Color32, CornerRadius, FontData, FontDefinitions, FontFamily, FontId, Stroke, TextStyle};
use std::sync::Arc;

#[derive(Clone, Copy, Debug)]
pub struct Palette {
    pub bg: Color32,
    pub surface: Color32,
    pub raised: Color32,
    pub border: Color32,
    pub border_strong: Color32,
    pub text: Color32,
    pub muted: Color32,
    pub accent: Color32,
    pub on_accent: Color32,
    pub people: Color32,
    pub ok: Color32,
    pub warn: Color32,
    pub bad: Color32,
    pub dark: bool,
}

const fn hex(c: u32) -> Color32 {
    Color32::from_rgb((c >> 16) as u8, (c >> 8) as u8, c as u8)
}

pub fn palette(theme: &str, scheme: &str, accent: &str) -> Palette {
    let light = scheme == "light";
    let mut p = match (theme, light) {
        ("cutting-room", false) => Palette {
            bg: hex(0x151515),
            surface: hex(0x1E1E1E),
            raised: hex(0x2E2E2E),
            border: hex(0x353535),
            border_strong: hex(0x6E6E6E),
            text: hex(0xF9F9F9),
            muted: hex(0xA4A4A4),
            accent: hex(0x44E07A),
            on_accent: hex(0x151515),
            people: hex(0xF5C542),
            ok: hex(0x6EDC9A),
            warn: hex(0xF3C969),
            bad: hex(0xFF8A80),
            dark: true,
        },
        ("cutting-room", true) => Palette {
            bg: hex(0xF9F9F9),
            surface: hex(0xFFFFFF),
            raised: hex(0xF1F1F1),
            border: hex(0xE3E3E3),
            border_strong: hex(0x858585),
            text: hex(0x151515),
            muted: hex(0x5B5B5B),
            accent: hex(0x117036),
            on_accent: hex(0xFFFFFF),
            people: hex(0x8A6A00),
            ok: hex(0x1E7A45),
            warn: hex(0x8A5A00),
            bad: hex(0xB3261E),
            dark: false,
        },
        (_, true) => Palette {
            bg: hex(0xF6FAFC),
            surface: hex(0xFCFEFF),
            raised: hex(0xEDF2F5),
            border: hex(0xDEE4E8),
            border_strong: hex(0x76828A),
            text: hex(0x111619),
            muted: hex(0x555C61),
            accent: hex(0x136C65),
            on_accent: hex(0xFCFEFF),
            people: hex(0xB4482D),
            ok: hex(0x1E7A45),
            warn: hex(0x8A5A00),
            bad: hex(0xB3261E),
            dark: false,
        },
        _ => Palette {
            bg: hex(0x0B1A1D),
            surface: hex(0x10252A),
            raised: hex(0x153036),
            border: hex(0x1A3A41),
            border_strong: hex(0x4F7B85),
            text: hex(0xF6FAFC),
            muted: hex(0xA2B6BA),
            accent: hex(0x4FD1C5),
            on_accent: hex(0x111619),
            people: hex(0xED8063),
            ok: hex(0x6EDC9A),
            warn: hex(0xF3C969),
            bad: hex(0xFF8A80),
            dark: true,
        },
    };
    match theme {
        "oled" => {
            p.bg = Color32::BLACK;
            p.surface = hex(0x07090A);
            p.raised = hex(0x10161A);
        }
        "high-contrast" => {
            p.bg = Color32::BLACK;
            p.surface = Color32::BLACK;
            p.raised = hex(0x0A0A0A);
            p.border = Color32::WHITE;
            p.border_strong = Color32::WHITE;
            p.text = Color32::WHITE;
            p.muted = hex(0xE8F0F5);
            p.accent = hex(0x5EF2E4);
        }
        _ => {}
    }
    if p.dark {
        match accent {
            "coral" => p.accent = hex(0xED8063),
            "lilac" => p.accent = hex(0xC3A6FF),
            "sand" => p.accent = hex(0xE8C987),
            "sky" => p.accent = hex(0x7CC4FF),
            _ => {}
        }
    }
    p
}

/// Controls over video stay dark in every theme (DESIGN §2).
pub const OVER_VIDEO: Color32 = Color32::from_rgba_premultiplied(9, 21, 24, 214);
pub const OVER_VIDEO_TEXT: Color32 = Color32::from_rgb(0xF6, 0xFA, 0xFC);

pub fn display() -> FontFamily {
    FontFamily::Name("display".into())
}
pub fn bold() -> FontFamily {
    FontFamily::Name("bold".into())
}

pub fn fonts() -> FontDefinitions {
    let mut f = FontDefinitions::default();
    f.font_data.insert("text".into(), Arc::new(FontData::from_static(include_bytes!("../../assets/fonts/MozillaText-Medium.ttf"))));
    f.font_data.insert("text-bold".into(), Arc::new(FontData::from_static(include_bytes!("../../assets/fonts/MozillaText-Bold.ttf"))));
    f.font_data.insert("display".into(), Arc::new(FontData::from_static(include_bytes!("../../assets/fonts/MozillaHeadline-Condensed-Bold.ttf"))));
    f.font_data.insert("mono".into(), Arc::new(FontData::from_static(include_bytes!("../../assets/fonts/SplineSansMono-Medium.ttf"))));
    let fallback: Vec<String> = f.families.get(&FontFamily::Proportional).cloned().unwrap_or_default();
    let mut prop = vec!["text".to_string()];
    prop.extend(fallback.iter().cloned());
    f.families.insert(FontFamily::Proportional, prop);
    let mut mono = vec!["mono".to_string()];
    mono.extend(f.families.get(&FontFamily::Monospace).cloned().unwrap_or_default());
    f.families.insert(FontFamily::Monospace, mono);
    let mut b = vec!["text-bold".to_string()];
    b.extend(fallback.iter().cloned());
    f.families.insert(bold(), b);
    let mut d = vec!["display".to_string(), "text-bold".to_string()];
    d.extend(fallback);
    f.families.insert(display(), d);
    f
}

pub fn apply(ctx: &egui::Context, p: &Palette, scale: f32, reduce_motion: bool) {
    ctx.set_pixels_per_point(ctx.native_pixels_per_point().unwrap_or(1.0) * scale);
    ctx.all_styles_mut(|s| {
        s.text_styles = [
            (TextStyle::Small, FontId::new(11.5, FontFamily::Proportional)),
            (TextStyle::Body, FontId::new(13.5, FontFamily::Proportional)),
            (TextStyle::Button, FontId::new(13.5, FontFamily::Proportional)),
            (TextStyle::Heading, FontId::new(24.0, display())),
            (TextStyle::Monospace, FontId::new(12.5, FontFamily::Monospace)),
        ]
        .into();
        s.spacing.item_spacing = egui::vec2(8.0, 8.0);
        s.spacing.button_padding = egui::vec2(12.0, 7.0);
        s.spacing.interact_size = egui::vec2(32.0, 22.0);
        s.spacing.slider_width = 180.0;
        s.spacing.combo_width = 220.0;
        s.animation_time = if reduce_motion { 0.0 } else { 0.16 };
        let v = &mut s.visuals;
        *v = if p.dark { egui::Visuals::dark() } else { egui::Visuals::light() };
        v.panel_fill = p.bg;
        v.window_fill = p.surface;
        v.extreme_bg_color = p.bg;
        v.faint_bg_color = p.raised;
        v.code_bg_color = p.raised;
        v.override_text_color = Some(p.text);
        v.hyperlink_color = p.accent;
        v.selection.bg_fill = p.accent.linear_multiply(0.35);
        v.selection.stroke = Stroke::new(1.0, p.accent);
        v.window_stroke = Stroke::new(1.0, p.border);
        v.window_corner_radius = CornerRadius::same(20);
        v.menu_corner_radius = CornerRadius::same(12);
        v.window_shadow = egui::epaint::Shadow { offset: [0, 18], blur: 48, spread: 0, color: Color32::from_black_alpha(97) };
        v.popup_shadow = egui::epaint::Shadow { offset: [0, 6], blur: 18, spread: 0, color: Color32::from_black_alpha(80) };
        v.warn_fg_color = p.warn;
        v.error_fg_color = p.bad;
        v.text_cursor.stroke = Stroke::new(2.0, p.accent);
        let r = CornerRadius::same(10);
        for (w, fill, stroke) in [
            (&mut v.widgets.noninteractive, p.surface, p.border),
            (&mut v.widgets.inactive, p.raised, p.border_strong),
            (&mut v.widgets.hovered, p.raised.gamma_multiply(1.25), p.accent),
            (&mut v.widgets.active, p.accent.linear_multiply(0.3), p.accent),
            (&mut v.widgets.open, p.raised, p.accent),
        ] {
            w.bg_fill = fill;
            w.weak_bg_fill = fill;
            w.bg_stroke = Stroke::new(1.0, stroke);
            w.corner_radius = r;
            w.fg_stroke = Stroke::new(1.5, p.text);
        }
        v.widgets.noninteractive.fg_stroke = Stroke::new(1.0, p.muted);
        v.widgets.noninteractive.bg_stroke = Stroke::new(1.0, p.border);
        v.slider_trailing_fill = true;
        v.handle_shape = egui::style::HandleShape::Circle;
    });
}
