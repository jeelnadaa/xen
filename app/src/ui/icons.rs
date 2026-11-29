//! Original line icons drawn with the painter on a 24-unit grid, 1.75 stroke, round caps
//! (matching design/claude-goat's icon language). Filled glyphs only for play/pause.

use egui::{pos2, vec2, Color32, Painter, Pos2, Rect, Shape, Stroke};

#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Icon {
    Play,
    Pause,
    Prev,
    Next,
    Volume,
    Mute,
    Captions,
    Audio,
    Sparkle,
    List,
    Party,
    Pip,
    More,
    Fullscreen,
    Gear,
    Command,
    Close,
    File,
    Link,
    Folder,
    Search,
    Check,
    Up,
    Down,
    Plus,
    History,
    Warning,
    Send,
    Copy,
}

pub fn paint(p: &Painter, rect: Rect, icon: Icon, color: Color32) {
    let s = rect.width().min(rect.height()) / 24.0;
    let o = rect.center() - vec2(12.0 * s, 12.0 * s);
    let pt = |x: f32, y: f32| -> Pos2 { o + vec2(x * s, y * s) };
    let st = Stroke::new(1.75 * s.max(0.75), color);
    let line = |pts: &[(f32, f32)]| {
        p.add(Shape::line(pts.iter().map(|(x, y)| pt(*x, *y)).collect(), st));
    };
    let circle = |x: f32, y: f32, r: f32| {
        p.circle_stroke(pt(x, y), r * s, st);
    };
    match icon {
        Icon::Play => {
            p.add(Shape::convex_polygon(vec![pt(7.0, 4.5), pt(19.5, 12.0), pt(7.0, 19.5)], color, Stroke::NONE));
        }
        Icon::Pause => {
            p.rect_filled(Rect::from_min_max(pt(6.0, 4.5), pt(10.0, 19.5)), 1.5 * s, color);
            p.rect_filled(Rect::from_min_max(pt(14.0, 4.5), pt(18.0, 19.5)), 1.5 * s, color);
        }
        Icon::Prev => {
            line(&[(6.0, 5.0), (6.0, 19.0)]);
            p.add(Shape::convex_polygon(vec![pt(19.0, 5.0), pt(19.0, 19.0), pt(9.0, 12.0)], color, Stroke::NONE));
        }
        Icon::Next => {
            line(&[(18.0, 5.0), (18.0, 19.0)]);
            p.add(Shape::convex_polygon(vec![pt(5.0, 5.0), pt(15.0, 12.0), pt(5.0, 19.0)], color, Stroke::NONE));
        }
        Icon::Volume | Icon::Mute => {
            line(&[(4.0, 9.5), (8.0, 9.5), (13.0, 5.0), (13.0, 19.0), (8.0, 14.5), (4.0, 14.5), (4.0, 9.5)]);
            if icon == Icon::Mute {
                line(&[(16.5, 9.5), (21.0, 14.5)]);
                line(&[(21.0, 9.5), (16.5, 14.5)]);
            } else {
                line(&[(16.5, 9.0), (17.5, 10.5), (17.5, 13.5), (16.5, 15.0)]);
                line(&[(19.0, 6.5), (20.8, 9.5), (20.8, 14.5), (19.0, 17.5)]);
            }
        }
        Icon::Captions => {
            p.rect_stroke(Rect::from_min_max(pt(3.0, 6.0), pt(21.0, 18.0)), 2.5 * s, st, egui::StrokeKind::Middle);
            line(&[(10.5, 10.0), (8.0, 10.0), (7.0, 11.0), (7.0, 13.0), (8.0, 14.0), (10.5, 14.0)]);
            line(&[(17.0, 10.0), (14.5, 10.0), (13.5, 11.0), (13.5, 13.0), (14.5, 14.0), (17.0, 14.0)]);
        }
        Icon::Audio => {
            for (x, h) in [(5.0, 3.0), (9.0, 7.0), (13.0, 10.0), (17.0, 6.0), (20.0, 3.0)] {
                line(&[(x, 12.0 - h / 2.0 * 1.4), (x, 12.0 + h / 2.0 * 1.4)]);
            }
        }
        Icon::Sparkle => {
            line(&[(11.0, 3.0), (12.6, 9.4), (19.0, 11.0), (12.6, 12.6), (11.0, 19.0), (9.4, 12.6), (3.0, 11.0), (9.4, 9.4), (11.0, 3.0)]);
            line(&[(19.0, 16.0), (19.0, 21.0)]);
            line(&[(16.5, 18.5), (21.5, 18.5)]);
        }
        Icon::List => {
            for y in [7.0, 12.0, 17.0] {
                line(&[(9.0, y), (20.0, y)]);
                p.circle_filled(pt(5.0, y), 1.2 * s, color);
            }
        }
        Icon::Party => {
            circle(9.0, 12.0, 5.5);
            circle(15.0, 12.0, 5.5);
        }
        Icon::Pip => {
            p.rect_stroke(Rect::from_min_max(pt(3.0, 5.0), pt(21.0, 19.0)), 2.5 * s, st, egui::StrokeKind::Middle);
            p.rect_filled(Rect::from_min_max(pt(12.0, 11.5), pt(19.0, 17.0)), 1.5 * s, color);
        }
        Icon::More => {
            for x in [6.0, 12.0, 18.0] {
                p.circle_filled(pt(x, 12.0), 1.6 * s, color);
            }
        }
        Icon::Fullscreen => {
            line(&[(4.0, 9.0), (4.0, 4.0), (9.0, 4.0)]);
            line(&[(15.0, 4.0), (20.0, 4.0), (20.0, 9.0)]);
            line(&[(20.0, 15.0), (20.0, 20.0), (15.0, 20.0)]);
            line(&[(9.0, 20.0), (4.0, 20.0), (4.0, 15.0)]);
        }
        Icon::Gear => {
            circle(12.0, 12.0, 3.0);
            for i in 0..8 {
                let a = i as f32 * std::f32::consts::TAU / 8.0;
                let (c, sn) = (a.cos(), a.sin());
                line(&[(12.0 + c * 6.0, 12.0 + sn * 6.0), (12.0 + c * 8.5, 12.0 + sn * 8.5)]);
            }
            circle(12.0, 12.0, 6.0);
        }
        Icon::Command => {
            for (x, y) in [(7.0, 7.0), (17.0, 7.0), (7.0, 17.0), (17.0, 17.0)] {
                circle(x, y, 2.5);
            }
            line(&[(9.5, 9.5), (14.5, 9.5), (14.5, 14.5), (9.5, 14.5), (9.5, 9.5)]);
        }
        Icon::Close => {
            line(&[(6.0, 6.0), (18.0, 18.0)]);
            line(&[(18.0, 6.0), (6.0, 18.0)]);
        }
        Icon::File => {
            line(&[(6.0, 3.0), (14.0, 3.0), (19.0, 8.0), (19.0, 21.0), (6.0, 21.0), (6.0, 3.0)]);
            line(&[(14.0, 3.0), (14.0, 8.0), (19.0, 8.0)]);
        }
        Icon::Link => {
            circle(12.0, 12.0, 8.5);
            line(&[(3.5, 12.0), (20.5, 12.0)]);
            line(&[(12.0, 3.5), (9.0, 8.0), (9.0, 16.0), (12.0, 20.5)]);
            line(&[(12.0, 3.5), (15.0, 8.0), (15.0, 16.0), (12.0, 20.5)]);
        }
        Icon::Folder => line(&[(3.0, 6.0), (9.0, 6.0), (11.0, 8.0), (21.0, 8.0), (21.0, 19.0), (3.0, 19.0), (3.0, 6.0)]),
        Icon::Search => {
            circle(10.5, 10.5, 6.0);
            line(&[(15.0, 15.0), (20.0, 20.0)]);
        }
        Icon::Check => line(&[(5.0, 12.5), (10.0, 17.5), (19.0, 7.0)]),
        Icon::Up => line(&[(6.0, 15.0), (12.0, 9.0), (18.0, 15.0)]),
        Icon::Down => line(&[(6.0, 9.0), (12.0, 15.0), (18.0, 9.0)]),
        Icon::Plus => {
            line(&[(12.0, 5.0), (12.0, 19.0)]);
            line(&[(5.0, 12.0), (19.0, 12.0)]);
        }
        Icon::History => {
            circle(12.0, 12.0, 8.0);
            line(&[(12.0, 7.5), (12.0, 12.0), (15.0, 14.0)]);
        }
        Icon::Warning => {
            line(&[(12.0, 3.5), (21.5, 20.0), (2.5, 20.0), (12.0, 3.5)]);
            line(&[(12.0, 9.5), (12.0, 14.0)]);
            p.circle_filled(pt(12.0, 17.0), 1.1 * s, color);
        }
        Icon::Send => line(&[(3.0, 11.0), (21.0, 3.0), (14.0, 21.0), (11.0, 13.0), (3.0, 11.0)]),
        Icon::Copy => {
            p.rect_stroke(Rect::from_min_max(pt(8.0, 8.0), pt(20.0, 20.0)), 2.0 * s, st, egui::StrokeKind::Middle);
            line(&[(16.0, 8.0), (16.0, 4.0), (4.0, 4.0), (4.0, 16.0), (8.0, 16.0)]);
        }
    }
    let _ = pos2;
}

/// A square icon button with hover tint and an accessible name.
pub fn button(ui: &mut egui::Ui, icon: Icon, label: &str, active: bool, color: Color32) -> egui::Response {
    let size = ui.spacing().interact_size.y.max(36.0);
    let (rect, resp) = ui.allocate_exact_size(vec2(size, size), egui::Sense::click());
    let resp = resp.on_hover_text(label);
    resp.widget_info(|| egui::WidgetInfo::labeled(egui::WidgetType::Button, true, label));
    if ui.is_rect_visible(rect) {
        let bg = if active {
            Some(color.linear_multiply(0.22))
        } else if resp.hovered() {
            Some(Color32::from_white_alpha(22))
        } else {
            None
        };
        if let Some(bg) = bg {
            ui.painter().rect_filled(rect, 10.0, bg);
        }
        if resp.has_focus() {
            ui.painter().rect_stroke(rect.shrink(1.0), 10.0, Stroke::new(2.0, color), egui::StrokeKind::Inside);
        }
        paint(ui.painter(), rect.shrink(size * 0.24), icon, if active { color } else { ui.visuals().text_color() });
    }
    resp
}
