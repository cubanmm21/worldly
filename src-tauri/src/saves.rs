//! Save files on the desktop: the four commands the game window may call.
//!
//! Saves are stored as `<app data folder>/saves/<save id>.json`; on Windows
//! that is `%APPDATA%\io.github.cubanmm21.worldly\saves\`. These commands are
//! the app's only file access, and they cannot reach outside that folder:
//!
//! - every save ID is checked against the same rule the TypeScript side uses
//!   (1 to 64 characters from `a-z`, `0-9`, and `-`), so an ID can never
//!   contain a path separator or `..`;
//! - save text is limited to `MAX_SAVE_BYTES`, so a bad request cannot fill
//!   the disk or memory;
//! - writes go to a temporary file that then replaces the save in one step,
//!   so a crash mid-write leaves the previous save intact.
//!
//! The commands only store text. Checking that the text is a valid save is
//! done by the game (src/core/save.ts) when it loads.
//!
//! Depends on: tauri (app data folder, command macros) and the standard
//! library.

use std::fs;
use std::io::{self, Write};
use std::path::{Path, PathBuf};

use tauri::{AppHandle, Manager};

/// The largest save accepted, in bytes (10 MB). Matches the game's own limit
/// (`MAX_SAVE_LENGTH` in src/core/save.ts, counted there in characters; real
/// saves are plain ASCII and far smaller).
const MAX_SAVE_BYTES: usize = 10_000_000;

/// File name extension of save files.
const EXTENSION: &str = "json";

/// True if `id` is a valid save ID: 1 to 64 characters, each a lowercase
/// ASCII letter, an ASCII digit, or `-`.
fn is_valid_id(id: &str) -> bool {
    (1..=64).contains(&id.len())
        && id
            .bytes()
            .all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'-')
}

/// Returns an error unless `id` is a valid save ID.
fn check_id(id: &str) -> Result<(), String> {
    if is_valid_id(id) {
        Ok(())
    } else {
        Err(format!("Invalid save ID {id:?}."))
    }
}

/// The path of the save file for `id` inside `dir`. Only call with a valid ID.
fn save_path(dir: &Path, id: &str) -> PathBuf {
    dir.join(format!("{id}.{EXTENSION}"))
}

/// The IDs of all saves in `dir`, sorted. A missing folder means no saves.
/// Files that do not look like saves are ignored.
fn list_in(dir: &Path) -> io::Result<Vec<String>> {
    let entries = match fs::read_dir(dir) {
        Ok(entries) => entries,
        Err(error) if error.kind() == io::ErrorKind::NotFound => return Ok(Vec::new()),
        Err(error) => return Err(error),
    };
    let mut ids = Vec::new();
    for entry in entries {
        let path = entry?.path();
        if path.extension().and_then(|e| e.to_str()) != Some(EXTENSION) || !path.is_file() {
            continue;
        }
        if let Some(id) = path.file_stem().and_then(|s| s.to_str())
            && is_valid_id(id)
        {
            ids.push(id.to_owned());
        }
    }
    ids.sort();
    Ok(ids)
}

/// The text of save `id` in `dir`, or `None` if it does not exist.
fn read_in(dir: &Path, id: &str) -> io::Result<Option<String>> {
    let path = save_path(dir, id);
    match fs::metadata(&path) {
        Ok(metadata) if metadata.len() > MAX_SAVE_BYTES as u64 => Err(io::Error::new(
            io::ErrorKind::InvalidData,
            "the save file is too large",
        )),
        Ok(_) => fs::read_to_string(&path).map(Some),
        Err(error) if error.kind() == io::ErrorKind::NotFound => Ok(None),
        Err(error) => Err(error),
    }
}

/// Writes save `id` in `dir`, creating the folder if needed and replacing any
/// existing save in one step.
fn write_in(dir: &Path, id: &str, text: &str) -> io::Result<()> {
    if text.len() > MAX_SAVE_BYTES {
        return Err(io::Error::new(
            io::ErrorKind::InvalidInput,
            "the save is too large",
        ));
    }
    fs::create_dir_all(dir)?;
    let final_path = save_path(dir, id);
    let temporary_path = dir.join(format!("{id}.{EXTENSION}.tmp"));
    {
        let mut file = fs::File::create(&temporary_path)?;
        file.write_all(text.as_bytes())?;
        // Make sure the data is on disk before it replaces the old save.
        file.sync_all()?;
    }
    fs::rename(&temporary_path, &final_path)
}

/// Deletes save `id` in `dir`. A save that does not exist is not an error.
fn delete_in(dir: &Path, id: &str) -> io::Result<()> {
    match fs::remove_file(save_path(dir, id)) {
        Err(error) if error.kind() == io::ErrorKind::NotFound => Ok(()),
        result => result,
    }
}

/// The app's save folder.
fn saves_dir(app: &AppHandle) -> Result<PathBuf, String> {
    app.path()
        .app_data_dir()
        .map(|dir| dir.join("saves"))
        .map_err(|error| format!("Could not find the save folder: {error}"))
}

/// Turns a file error into a message for the game.
fn describe(action: &str, error: &io::Error) -> String {
    format!("Could not {action}: {error}")
}

// Tauri passes command arguments by value, so Clippy's pedantic
// `needless_pass_by_value` check does not apply to the commands below.

/// Command: the IDs of all saves, sorted.
#[tauri::command]
#[allow(clippy::needless_pass_by_value)]
pub async fn list_saves(app: AppHandle) -> Result<Vec<String>, String> {
    list_in(&saves_dir(&app)?).map_err(|e| describe("list saves", &e))
}

/// Command: the text of a save, or `null` if it does not exist.
#[tauri::command]
#[allow(clippy::needless_pass_by_value)]
pub async fn read_save(app: AppHandle, id: String) -> Result<Option<String>, String> {
    check_id(&id)?;
    read_in(&saves_dir(&app)?, &id).map_err(|e| describe("read the save", &e))
}

/// Command: store a save, replacing any save with the same ID.
#[tauri::command]
#[allow(clippy::needless_pass_by_value)]
pub async fn write_save(app: AppHandle, id: String, text: String) -> Result<(), String> {
    check_id(&id)?;
    write_in(&saves_dir(&app)?, &id, &text).map_err(|e| describe("write the save", &e))
}

/// Command: delete a save. Deleting a save that does not exist does nothing.
#[tauri::command]
#[allow(clippy::needless_pass_by_value)]
pub async fn delete_save(app: AppHandle, id: String) -> Result<(), String> {
    check_id(&id)?;
    delete_in(&saves_dir(&app)?, &id).map_err(|e| describe("delete the save", &e))
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::atomic::{AtomicUsize, Ordering};

    /// A fresh, empty folder for one test, removed when dropped.
    struct TempDir(PathBuf);

    impl TempDir {
        fn new() -> Self {
            static COUNTER: AtomicUsize = AtomicUsize::new(0);
            let n = COUNTER.fetch_add(1, Ordering::Relaxed);
            let path =
                std::env::temp_dir().join(format!("worldly-saves-test-{}-{n}", std::process::id()));
            let _ = fs::remove_dir_all(&path);
            Self(path)
        }
    }

    impl Drop for TempDir {
        fn drop(&mut self) {
            let _ = fs::remove_dir_all(&self.0);
        }
    }

    #[test]
    fn accepts_valid_ids() {
        assert!(is_valid_id("ada-the-bold-2"));
        assert!(is_valid_id(&"a".repeat(64)));
    }

    #[test]
    fn rejects_ids_that_could_escape_the_folder_or_are_malformed() {
        for id in [
            "",
            "..",
            "../escape",
            "a/b",
            "a\\b",
            "C:",
            "Ada",
            "a b",
            "a.json",
            "é",
            &"a".repeat(65),
        ] {
            assert!(!is_valid_id(id), "{id:?} should be rejected");
            assert!(check_id(id).is_err());
        }
    }

    #[test]
    fn missing_folder_means_no_saves() {
        let dir = TempDir::new();
        assert_eq!(list_in(&dir.0).unwrap(), Vec::<String>::new());
        assert_eq!(read_in(&dir.0, "ada").unwrap(), None);
    }

    #[test]
    fn writes_reads_lists_and_deletes() {
        let dir = TempDir::new();
        write_in(&dir.0, "zed", "zed's save").unwrap();
        write_in(&dir.0, "ada", "ada's save").unwrap();
        assert_eq!(list_in(&dir.0).unwrap(), vec!["ada", "zed"]);
        assert_eq!(
            read_in(&dir.0, "ada").unwrap().as_deref(),
            Some("ada's save")
        );

        delete_in(&dir.0, "ada").unwrap();
        assert_eq!(list_in(&dir.0).unwrap(), vec!["zed"]);
        assert_eq!(read_in(&dir.0, "ada").unwrap(), None);
        delete_in(&dir.0, "ada").unwrap();
    }

    #[test]
    fn replaces_an_existing_save_and_leaves_no_temporary_file() {
        let dir = TempDir::new();
        write_in(&dir.0, "ada", "first").unwrap();
        write_in(&dir.0, "ada", "second").unwrap();
        assert_eq!(read_in(&dir.0, "ada").unwrap().as_deref(), Some("second"));
        let names: Vec<_> = fs::read_dir(&dir.0)
            .unwrap()
            .map(|entry| entry.unwrap().file_name())
            .collect();
        assert_eq!(names, vec!["ada.json"]);
    }

    #[test]
    fn ignores_files_that_are_not_saves() {
        let dir = TempDir::new();
        fs::create_dir_all(&dir.0).unwrap();
        fs::write(dir.0.join("notes.txt"), "x").unwrap();
        fs::write(dir.0.join("Bad Name.json"), "x").unwrap();
        fs::write(dir.0.join("ada.json.tmp"), "x").unwrap();
        write_in(&dir.0, "ada", "save").unwrap();
        assert_eq!(list_in(&dir.0).unwrap(), vec!["ada"]);
    }

    #[test]
    fn rejects_oversized_saves() {
        let dir = TempDir::new();
        let too_big = "x".repeat(MAX_SAVE_BYTES + 1);
        assert!(write_in(&dir.0, "ada", &too_big).is_err());
        assert_eq!(read_in(&dir.0, "ada").unwrap(), None);
    }
}
