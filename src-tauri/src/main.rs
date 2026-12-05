//! Entry point of the Worldly desktop app.
//!
//! Opens the game window defined in tauri.conf.json and shows the web build
//! from dist/. The only commands the web page can call are the four save
//! commands in saves.rs, and capabilities/main.json grants exactly those.
//!
//! Depends on: tauri; saves.rs; tauri.conf.json and capabilities/ (embedded
//! at compile time by build.rs).

// On Windows, release builds would otherwise open a console window next to the
// game. Debug builds keep it, so log output stays visible during development.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod saves;

fn main() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![
            saves::list_saves,
            saves::read_save,
            saves::write_save,
            saves::delete_save,
        ])
        .run(tauri::generate_context!())
        .expect("the Worldly window could not be started");
}
