//! Saves a page to a Markdown file of the person's choice, and opens one again.

use crate::storage;
use serde_json::{json, Value};
use std::{fs, path::PathBuf};
use tauri::{AppHandle, WebviewWindow};
use tauri_plugin_dialog::{DialogExt, FileDialogBuilder};

/// Far more than any page of calculations, and small enough to never freeze the window.
const MAX_BYTES: u64 = 5_000_000;

fn dialog(app: &AppHandle, window: &WebviewWindow) -> FileDialogBuilder<tauri::Wry> {
    app.dialog().file().set_parent(window)
}

fn is_markdown(path: &std::path::Path) -> bool {
    path.extension().is_some_and(|e| e.eq_ignore_ascii_case("md"))
}

/// Turns a page title into a name Windows accepts.
fn safe_name(title: &str) -> String {
    let name: String = title.chars().map(|c| if c.is_control() || "<>:\"/\\|?*".contains(c) { '-' } else { c }).collect();
    let name = name.trim_matches([' ', '.', '-']);
    format!("{}.md", if name.is_empty() { "Cally" } else { name })
}

/// Async, so waiting for the dialog never blocks the window.
#[tauri::command(async)]
pub fn save_file(app: AppHandle, window: WebviewWindow, text: String, suggested_name: String, path: Option<PathBuf>) -> Result<Option<PathBuf>, String> {
    let path = match path {
        Some(path) => path,
        None => {
            let chosen = dialog(&app, &window).add_filter("Markdown", &["md"]).set_file_name(safe_name(&suggested_name)).blocking_save_file();
            let Some(chosen) = chosen else { return Ok(None) };
            chosen.into_path().map_err(|e| e.to_string())?
        }
    };
    if !is_markdown(&path) {
        return Err("Only .md files can be saved".into());
    }
    storage::write(&path, &text).map_err(|e| e.to_string())?;
    Ok(Some(path))
}

#[tauri::command(async)]
pub fn open_file(app: AppHandle, window: WebviewWindow) -> Result<Option<Value>, String> {
    let chosen = dialog(&app, &window).add_filter("Markdown or text", &["md", "txt"]).blocking_pick_file();
    let Some(chosen) = chosen else { return Ok(None) };
    let path = chosen.into_path().map_err(|e| e.to_string())?;
    if fs::metadata(&path).map_err(|e| e.to_string())?.len() > MAX_BYTES {
        return Err("This file is too large".into());
    }
    let text = fs::read_to_string(&path).map_err(|e| e.to_string())?;
    // Ctrl+S must never write Markdown into a .txt file, so only .md files are remembered.
    let file = is_markdown(&path).then_some(&path);
    Ok(Some(json!({ "file": file, "text": text })))
}

#[cfg(test)]
mod tests {
    use super::safe_name;

    #[test]
    fn makes_names_windows_accepts() {
        assert_eq!(safe_name("Voltage divider"), "Voltage divider.md");
        assert_eq!(safe_name("12 V / 4.7 kΩ"), "12 V - 4.7 kΩ.md");
        assert_eq!(safe_name(" ..."), "Cally.md");
    }
}
