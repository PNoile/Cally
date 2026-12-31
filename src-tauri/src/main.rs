// Keeps a console window from opening beside the app.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod files;
mod storage;

use tauri::{
    menu::{Menu, MenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    AppHandle, Emitter, Manager, State, WebviewWindow, WindowEvent,
};
use tauri_plugin_autostart::ManagerExt;
use tauri_plugin_global_shortcut::{GlobalShortcutExt, ShortcutState};
use tauri_plugin_window_state::{AppHandleExt, StateFlags};

const SHORTCUT: &str = "Ctrl+Alt+C";
/// Used while testing, so a test never presses the shortcut of a Cally that is in use.
const TEST_SHORTCUT: &str = "Ctrl+Alt+Shift+F12";
/// Passed by Windows when Cally starts with the computer, so no window pops up.
const HIDDEN: &str = "--hidden";

struct ShortcutWorks(bool);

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
/// Returns whether the global shortcut could be claimed.
#[tauri::command]
fn ready(app: AppHandle, works: State<ShortcutWorks>) -> bool {
    if !std::env::args().any(|a| a == HIDDEN) {
        show(&app);
    }
    works.0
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
    let testing = storage::test_folder().is_some();
    if testing {
        // A separate identity: its own single instance, window place and title.
        let config = context.config_mut();
        config.identifier = "app.cally.test".into();
        config.app.windows[0].title = "Cally test".into();
    }
    let shortcut = if testing { TEST_SHORTCUT } else { SHORTCUT };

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
        .invoke_handler(tauri::generate_handler![
            storage::load,
            storage::save,
            files::save_file,
            files::open_file,
            ready,
            quit,
            starts_with_windows,
            set_starts_with_windows,
            paint_title_bar
        ])
        .setup(move |app| {
            // Another program may already own the shortcut. Cally still works without it.
            let works = app.global_shortcut().register(shortcut).is_ok();
            app.manage(ShortcutWorks(works));

            let open = MenuItem::with_id(app, "open", "Open Cally", true, None::<&str>)?;
            let quit = MenuItem::with_id(app, "quit", "Quit", true, None::<&str>)?;
            TrayIconBuilder::new()
                .icon(app.default_window_icon().expect("the icon is built in").clone())
                .tooltip(if works { "Cally (Ctrl+Alt+C)" } else { "Cally" })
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
