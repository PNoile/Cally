//! Keeps the pages in one file in the person's app data folder.

use std::{
    fs,
    io::{self, Write},
    path::{Path, PathBuf},
};
use tauri::{AppHandle, Manager};

/// Tests set this to a folder of their own, so they never touch real pages.
pub fn test_folder() -> Option<PathBuf> {
    std::env::var_os("CALLY_DATA_DIR").map(PathBuf::from)
}

pub fn folder(app: &AppHandle) -> Result<PathBuf, String> {
    if let Some(folder) = test_folder() {
        return Ok(folder);
    }
    app.path().app_data_dir().map_err(|e| e.to_string())
}

/// The page may only touch its own save file, and copies of ones it could not read.
fn file(folder: &Path, name: &str) -> Result<PathBuf, String> {
    let is_copy = |n: &str| !n.is_empty() && n.chars().all(|c| c.is_ascii_digit());
    let safe = name == "cally" || name.strip_prefix("cally-unreadable-").is_some_and(is_copy);
    if safe { Ok(folder.join(format!("{name}.json"))) } else { Err("Bad file name".into()) }
}

pub fn read(path: &Path) -> io::Result<Option<String>> {
    match fs::read(path) {
        // Damaged text is passed on, so the page can set a copy aside.
        Ok(bytes) => Ok(Some(String::from_utf8_lossy(&bytes).into_owned())),
        Err(e) if e.kind() == io::ErrorKind::NotFound => Ok(None),
        Err(e) => Err(e),
    }
}

/// Writes beside the old file and then swaps, so a crash leaves the old or the new one, never half.
pub fn write(path: &Path, text: &str) -> io::Result<()> {
    fs::create_dir_all(path.parent().expect("always inside a folder"))?;
    let draft = draft_of(path);
    let result = fs::File::create(&draft)
        .and_then(|mut file| file.write_all(text.as_bytes()).and_then(|()| file.sync_all()))
        .and_then(|()| fs::rename(&draft, path));
    if result.is_err() {
        let _ = fs::remove_file(&draft);
    }
    result
}

/// Has a name nobody else uses, because a page can be saved beside the person's other files.
fn draft_of(path: &Path) -> PathBuf {
    let mut name = path.file_name().unwrap_or_default().to_os_string();
    name.push(".cally-draft");
    path.with_file_name(name)
}

#[tauri::command(async)]
pub fn load(app: AppHandle, name: String) -> Result<Option<String>, String> {
    read(&file(&folder(&app)?, &name)?).map_err(|e| e.to_string())
}

/// The page sends one save at a time, so two never race for the same file.
#[tauri::command(async)]
pub fn save(app: AppHandle, name: String, text: String) -> Result<(), String> {
    write(&file(&folder(&app)?, &name)?, &text).map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn writes_replaces_and_reads_back() {
        let folder = std::env::temp_dir().join(format!("cally-test-{}", std::process::id()));
        let path = file(&folder, "cally").unwrap();
        assert_eq!(read(&path).unwrap(), None);
        let neighbour = folder.join("cally.tmp");
        write(&neighbour, "someone else's").unwrap();
        write(&path, "√16").unwrap();
        write(&path, "3²").unwrap();
        assert_eq!(read(&path).unwrap().as_deref(), Some("3²"));
        assert_eq!(read(&neighbour).unwrap().as_deref(), Some("someone else's"));
        assert!(!draft_of(&path).exists());
        fs::remove_dir_all(folder).unwrap();
    }

    #[test]
    fn refuses_names_that_are_not_its_own() {
        assert!(file(Path::new("x"), "cally-unreadable-123").is_ok());
        for name in ["", "../x", "a/b", "a\\b", "C:x", "a.b", "files", "cally-unreadable-", "cally-unreadable-../1"] {
            assert!(file(Path::new("x"), name).is_err());
        }
    }
}
