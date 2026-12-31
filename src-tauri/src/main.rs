// Keeps a console window from opening beside the app.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod files;
mod storage;

use tauri::{
    menu::{Menu, MenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    AppHandle, Emitter, Manager, Url, WebviewWindow, WindowEvent,
};
use tauri_plugin_autostart::ManagerExt;
use tauri_plugin_global_shortcut::{GlobalShortcutExt, ShortcutState};
use tauri_plugin_window_state::{AppHandleExt, StateFlags};

const SHORTCUT: &str = "Ctrl+Alt+C";
/// Used while testing, so a test never presses the shortcut of a Cally that is in use.
const TEST_SHORTCUT: &str = "Ctrl+Alt+Shift+F12";
/// Passed by Windows when Cally starts with the computer, so no window pops up.
const HIDDEN: &str = "--hidden";

const TRAY: &str = "tray";

fn show(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.unminimize();
        let _ = window.show();
        let _ = window.set_focus();
        let _ = app.emit("shown", ());
    }
}

fn toggle(app: &AppHandle) {
    let in_front = app.get_webview_window("main").is_some_and(|w| {
        w.is_visible().unwrap_or(false) && w.is_focused().unwrap_or(false)
    });
    if in_front {
        hide(app);
    } else {
        show(app);
    }
}

fn hide(app: &AppHandle) {
    let _ = app.save_window_state(window_flags());
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.hide();
    }
}

/// Size and place are remembered. Whether the window was hidden is not.
fn window_flags() -> StateFlags {
    StateFlags::SIZE | StateFlags::POSITION | StateFlags::MAXIMIZED
}

/// Lets the page finish saving first, but never waits more than two seconds for it.
fn ask_to_quit(app: &AppHandle) {
    let _ = app.emit("quit", ());
    let app = app.clone();
    std::thread::spawn(move || {
        std::thread::sleep(std::time::Duration::from_secs(2));
        app.exit(0);
    });
}

#[tauri::command]
fn quit(app: AppHandle) {
    let _ = app.save_window_state(window_flags());
    app.exit(0);
}

/// Called once the page is drawn, so the window never flashes empty.
/// Returns whether the global shortcut is as asked.
#[tauri::command]
fn ready(app: AppHandle, shortcut: bool) -> bool {
    let works = set_shortcut(app.clone(), shortcut);
    if !std::env::args().any(|a| a == HIDDEN) {
        show(&app);
    }
    works
}

/// Claims or frees the global shortcut. False when another program owns it; Cally still works without it.
/// It can be freed because AltGr counts as Ctrl+Alt, so on some keyboards it types a letter, such as the Polish ć.
#[tauri::command]
fn set_shortcut(app: AppHandle, on: bool) -> bool {
    let shortcut = if storage::test_folder().is_some() { TEST_SHORTCUT } else { SHORTCUT };
    let keys = app.global_shortcut();
    let works = keys.is_registered(shortcut) == on
        || if on { keys.register(shortcut) } else { keys.unregister(shortcut) }.is_ok();
    if let Some(tray) = app.tray_by_id(TRAY) {
        let _ = tray.set_tooltip(Some(if on && works { "Cally (Ctrl+Alt+C)" } else { "Cally" }));
    }
    works
}

/// The window only ever shows Cally's own page, never a website.
fn is_own_page(url: &Url) -> bool {
    match url.host_str() {
        Some("tauri.localhost") => true,
        Some("localhost") => url.scheme() == "tauri" || cfg!(debug_assertions),
        _ => url.as_str() == "about:blank",
    }
}

#[tauri::command]
fn starts_with_windows(app: AppHandle) -> bool {
    app.autolaunch().is_enabled().unwrap_or(false)
}

#[tauri::command]
fn set_starts_with_windows(app: AppHandle, on: bool) -> Result<(), String> {
    let auto = app.autolaunch();
    if on { auto.enable() } else { auto.disable() }.map_err(|e| e.to_string())
}

/// Colours the title bar like the page, so the two read as one surface.
#[tauri::command]
fn paint_title_bar(window: WebviewWindow, background: [u8; 3], text: [u8; 3], dark: bool) {
    let theme = if dark { tauri::Theme::Dark } else { tauri::Theme::Light };
    let _ = window.set_theme(Some(theme));
    #[cfg(windows)]
    if let Ok(handle) = window.hwnd() {
        use windows_sys::Win32::Graphics::Dwm::{DwmSetWindowAttribute, DWMWA_CAPTION_COLOR, DWMWA_TEXT_COLOR};
        for (attribute, [r, g, b]) in [(DWMWA_CAPTION_COLOR, background), (DWMWA_TEXT_COLOR, text)] {
            let color = u32::from_le_bytes([r, g, b, 0]);
            // Windows 10 does not know these attributes and simply keeps its own colours.
            unsafe { DwmSetWindowAttribute(handle.0 as _, attribute as _, (&raw const color).cast(), 4) };
        }
    }
}

fn main() {
    let mut context = tauri::generate_context!();
    if storage::test_folder().is_some() {
        // A separate identity: its own single instance, window place and title.
        let config = context.config_mut();
        config.identifier = "app.cally.test".into();
        config.app.windows[0].title = "Cally test".into();
    }

    tauri::Builder::default()
        // Has to come first: a second launch only brings the first window forward.
        .plugin(tauri_plugin_single_instance::init(|app, _, _| show(app)))
        .plugin(tauri_plugin_window_state::Builder::default().with_state_flags(window_flags()).build())
        .plugin(tauri_plugin_autostart::init(tauri_plugin_autostart::MacosLauncher::LaunchAgent, Some(vec![HIDDEN])))
        .plugin(
            tauri_plugin_global_shortcut::Builder::new()
                .with_handler(|app, _, event| {
                    if event.state() == ShortcutState::Pressed {
                        toggle(app);
                    }
                })
                .build(),
        )
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri::plugin::Builder::<tauri::Wry>::new("own-page").on_navigation(|_, url| is_own_page(url)).build())
        .invoke_handler(tauri::generate_handler![
            storage::load,
            storage::save,
            files::save_file,
            files::open_file,
            ready,
            quit,
            set_shortcut,
            starts_with_windows,
            set_starts_with_windows,
            paint_title_bar
        ])
        .setup(|app| {
            let open = MenuItem::with_id(app, "open", "Open Cally", true, None::<&str>)?;
            let quit = MenuItem::with_id(app, "quit", "Quit", true, None::<&str>)?;
            TrayIconBuilder::with_id(TRAY)
                .icon(app.default_window_icon().expect("the icon is built in").clone())
                .tooltip("Cally")
                .menu(&Menu::with_items(app, &[&open, &quit])?)
                .show_menu_on_left_click(false)
                .on_menu_event(|app, event| match event.id.as_ref() {
                    "quit" => ask_to_quit(app),
                    _ => show(app),
                })
                .on_tray_icon_event(|tray, event| {
                    if let TrayIconEvent::Click { button: MouseButton::Left, button_state: MouseButtonState::Up, .. } = event {
                        show(tray.app_handle());
                    }
                })
                .build(app)?;
            Ok(())
        })
        .on_window_event(|window, event| {
            // Closing only hides the window, so the shortcut can bring it back at once.
            if let WindowEvent::CloseRequested { api, .. } = event {
                api.prevent_close();
                hide(window.app_handle());
            }
        })
        .run(context)
        .expect("Cally could not start");
}
