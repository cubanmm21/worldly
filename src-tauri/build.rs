//! Build script, run by Cargo before compiling the app.
//!
//! Tauri requires it: it reads tauri.conf.json and the capabilities/ folder,
//! checks them, and generates the code that embeds them (and the web build in
//! dist/) into the app.
//!
//! It also lists the app's own commands (src/saves.rs). Tauri then generates
//! an `allow-<command>` permission for each one and blocks every command that
//! a capability does not grant. Without this list, Tauri 2 would let the page
//! call all of the app's commands.
//!
//! Depends on: tauri-build.

fn main() {
    let commands = &["list_saves", "read_save", "write_save", "delete_save"];
    tauri_build::try_build(
        tauri_build::Attributes::new()
            .app_manifest(tauri_build::AppManifest::new().commands(commands)),
    )
    .expect("tauri-build failed: check tauri.conf.json and capabilities/");
}
