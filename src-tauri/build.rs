//! Build script, run by Cargo before compiling the app.
//!
//! Tauri requires it: it reads tauri.conf.json and the capabilities/ folder,
//! checks them, and generates the code that embeds them (and the web build in
//! dist/) into the app.
//!
//! Depends on: tauri-build.

fn main() {
    tauri_build::build();
}
