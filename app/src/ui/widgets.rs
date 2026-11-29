//! Small reusable widgets in the Nightswim style.

use super::theme::{self, Palette};
use egui::{vec2, Align, Color32, Layout, RichText, Sense, Stroke, Ui};

pub fn heading(ui: &mut Ui, text: &str, size: f32) {
    ui.label(RichText::new(text).family(theme::display()).size(size));
}

pub fn muted(ui: &mut Ui, p: &Palette, text: &str) {
    ui.label(RichText::new(text).color(p.muted).size(12.5));
}

pub fn mono(text: impl Into<String>) -> RichText {
    RichText::new(text.into()).monospace()
}

/// A settings row: label + optional help on the left, control on the right.
pub fn row(ui: &mut Ui, p: &Palette, label: &str, help: &str, add: impl FnOnce(&mut Ui)) {
    let total = ui.available_width();
    let control_w = (total * 0.42).clamp(160.0, 320.0);
    ui.horizontal_top(|ui| {
        ui.set_min_height(40.0);
        ui.allocate_ui_with_layout(vec2(total - control_w - 12.0, 0.0), Layout::top_down(Align::Min), |ui| {
            ui.set_width(total - control_w - 12.0);
            ui.add(egui::Label::new(RichText::new(label).family(theme::bold())).wrap());
            if !help.is_empty() {
                ui.add(egui::Label::new(RichText::new(help).color(p.muted).size(12.0)).wrap());
            }
        });
        ui.allocate_ui_with_layout(vec2(control_w, 36.0), Layout::right_to_left(Align::Center), add);
    });
    ui.add(egui::Separator::default().spacing(4.0));
}

/// Segmented control (radio group). Returns true when changed.
pub fn segmented(ui: &mut Ui, p: &Palette, value: &mut String, options: &[(&str, &str)]) -> bool {
    let mut changed = false;
    egui::Frame::new().fill(p.bg).corner_radius(10).inner_margin(3).stroke(Stroke::new(1.0, p.border)).show(ui, |ui| {
        // Inside right-aligned rows the horizontal layout runs right to left: feed it reversed
        // so the options still read left to right.
        let rtl = ui.layout().prefer_right_to_left();
        ui.horizontal(|ui| {
            ui.spacing_mut().item_spacing.x = 2.0;
            let ordered: Vec<&(&str, &str)> = if rtl { options.iter().rev().collect() } else { options.iter().collect() };
            for (id, label) in ordered {
                let sel = value == id;
                let text = RichText::new(*label).color(if sel { p.on_accent } else { p.text });
                let b = egui::Button::new(text).fill(if sel { p.accent } else { Color32::TRANSPARENT }).stroke(Stroke::NONE).corner_radius(8).min_size(vec2(0.0, 30.0));
                if ui.add(b).clicked() && !sel {
                    *value = id.to_string();
                    changed = true;
                }
            }
        });
    });
    changed
}

/// An on/off switch with an accessible label.
pub fn switch(ui: &mut Ui, p: &Palette, on: &mut bool, label: &str) -> bool {
    let (rect, mut resp) = ui.allocate_exact_size(vec2(44.0, 26.0), Sense::click());
    resp.widget_info(|| egui::WidgetInfo::selected(egui::WidgetType::CheckBox, true, *on, label));
    if resp.clicked() {
        *on = !*on;
        resp.mark_changed();
    }
    let t = ui.ctx().animate_bool_responsive(resp.id, *on);
    let bg = if *on { p.accent } else { p.raised };
    ui.painter().rect(rect, 13.0, bg, Stroke::new(1.0, if *on { p.accent } else { p.border_strong }), egui::StrokeKind::Inside);
    let x = egui::lerp(rect.left() + 13.0..=rect.right() - 13.0, t);
    ui.painter().circle_filled(egui::pos2(x, rect.center().y), 9.0, if *on { p.on_accent } else { p.text });
    if resp.has_focus() {
        ui.painter().rect_stroke(rect.expand(2.0), 15.0, Stroke::new(2.0, p.accent), egui::StrokeKind::Outside);
    }
    resp.changed()
}

pub fn primary(ui: &mut Ui, p: &Palette, text: &str) -> egui::Response {
    ui.add(egui::Button::new(RichText::new(text).color(p.on_accent).family(theme::bold())).fill(p.accent).stroke(Stroke::NONE).corner_radius(10).min_size(vec2(0.0, 36.0)))
}

pub fn ghost(ui: &mut Ui, p: &Palette, text: &str) -> egui::Response {
    ui.add(egui::Button::new(RichText::new(text).color(p.text)).fill(Color32::TRANSPARENT).stroke(Stroke::new(1.0, p.border_strong)).corner_radius(10).min_size(vec2(0.0, 36.0)))
}

pub fn chip(ui: &mut Ui, p: &Palette, text: &str, color: Color32) {
    egui::Frame::new().corner_radius(6).inner_margin(egui::Margin::symmetric(6, 2)).stroke(Stroke::new(1.0, color.gamma_multiply(0.7))).show(ui, |ui| {
        ui.label(RichText::new(text).size(11.0).color(color));
    });
    let _ = p;
}

pub fn combo(ui: &mut Ui, id: &str, value: &mut String, options: &[(&str, &str)]) -> bool {
    let mut changed = false;
    let current = options.iter().find(|(k, _)| *k == value.as_str()).map(|(_, v)| v.to_string()).unwrap_or_else(|| value.clone());
    egui::ComboBox::from_id_salt(id).selected_text(current).width(220.0).show_ui(ui, |ui| {
        for (k, v) in options {
            if ui.selectable_label(value == k, *v).clicked() {
                *value = k.to_string();
                changed = true;
            }
        }
    });
    changed
}

/// Status dot whose *shape* also carries meaning (DESIGN §2: never colour alone).
pub fn status_dot(ui: &mut Ui, p: &Palette, offset_ms: i32) {
    let (rect, _) = ui.allocate_exact_size(vec2(12.0, 12.0), Sense::hover());
    let c = rect.center();
    let a = offset_ms.unsigned_abs();
    if a < 100 {
        ui.painter().circle_filled(c, 5.0, p.ok);
    } else if a < 1000 {
        let pts = vec![c + vec2(0.0, -5.5), c + vec2(5.5, 0.0), c + vec2(0.0, 5.5), c + vec2(-5.5, 0.0)];
        ui.painter().add(egui::Shape::convex_polygon(pts, p.warn, Stroke::NONE));
    } else {
        ui.painter().rect_filled(egui::Rect::from_center_size(c, vec2(9.0, 9.0)), 1.0, p.bad);
    }
}

pub fn avatar(ui: &mut Ui, name: &str, color: Color32, size: f32) {
    let (rect, _) = ui.allocate_exact_size(vec2(size, size), Sense::hover());
    ui.painter().circle_filled(rect.center(), size / 2.0, color);
    let initial: String = name.chars().next().map(|c| c.to_uppercase().collect()).unwrap_or_default();
    ui.painter().text(rect.center(), egui::Align2::CENTER_CENTER, initial, egui::FontId::new(size * 0.5, theme::bold()), Color32::from_rgb(0x11, 0x16, 0x19));
}

pub fn parse_color(s: &str) -> Color32 {
    let h = s.trim_start_matches('#');
    if h.len() >= 6 {
        if let Ok(v) = u32::from_str_radix(&h[..6], 16) {
            return Color32::from_rgb((v >> 16) as u8, (v >> 8) as u8, v as u8);
        }
    }
    Color32::from_rgb(0xED, 0x80, 0x63)
}
