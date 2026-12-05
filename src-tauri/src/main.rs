//! Entry point of the Worldly desktop app.
//!
//! Opens the game window defined in tauri.conf.json and shows the web build
//! from dist/. It exposes no commands to the web page, so the game code cannot
//! ask the operating system for anything. Saving (roadmap task M0-05) will add
//! a narrowly scoped permission in capabilities/.
//!
//! Depends on: tauri; tauri.conf.json and capabilities/ (embedded at compile
//! time by build.rs).

// On Windows, release builds would otherwise open a console window next to the
// game. Debug builds keep it, so log output stays visible during development.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    tauri::Builder::default()
        .run(tauri::generate_context!())
        .expect("the Worldly window could not be started");
}
