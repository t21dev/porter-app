mod commands;
mod updater;

use commands::AppState;
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use tauri::menu::{Menu, MenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Manager};

/// Settings › Appearance › Close to tray. The frontend owns the saved value
/// and sends it here on launch and on every change.
static CLOSE_TO_TRAY: AtomicBool = AtomicBool::new(false);

/// `show` and `quit` are the tray menu's labels in the app's language; the
/// frontend sends them again whenever the language changes.
#[tauri::command]
fn set_close_to_tray(app: AppHandle, on: bool, show: Option<String>, quit: Option<String>) {
    CLOSE_TO_TRAY.store(on, Ordering::Relaxed);
    if let Some(tray) = app.tray_by_id("porter") {
        if let (Some(show), Some(quit)) = (show, quit) {
            if let Ok(menu) = tray_menu(&app, &show, &quit) {
                let _ = tray.set_menu(Some(menu));
            }
        }
        let _ = tray.set_visible(on);
    }
}

/// Show and Quit. The ids, not the labels, are what `build_tray` matches on.
fn tray_menu(app: &AppHandle, show: &str, quit: &str) -> tauri::Result<Menu<tauri::Wry>> {
    let show_item = MenuItem::with_id(app, "show", show, true, None::<&str>)?;
    let quit_item = MenuItem::with_id(app, "quit", quit, true, None::<&str>)?;
    Menu::with_items(app, &[&show_item, &quit_item])
}

/// The tray icon behind Close to tray: hidden until the setting is on.
/// Left-click shows the window; the menu has Show and Quit, in English until
/// the frontend sends the translated labels.
fn build_tray(app: &AppHandle) -> tauri::Result<()> {
    let menu = tray_menu(app, "Show Porter", "Quit")?;
    let mut builder = TrayIconBuilder::with_id("porter")
        .tooltip("Porter")
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| match event.id.as_ref() {
            "show" => show_main(app),
            "quit" => app.exit(0),
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                show_main(tray.app_handle());
            }
        });
    if let Some(icon) = app.default_window_icon() {
        builder = builder.icon(icon.clone());
    }
    builder.build(app)?.set_visible(false)
}

/// Bring the main window back from the tray.
fn show_main(app: &AppHandle) {
    if let Some(w) = app.get_webview_window("main") {
        let _ = w.show();
        let _ = w.unminimize();
        let _ = w.set_focus();
    }
}

/// Portable mode: a file named `portable` next to the executable keeps the
/// app's data (settings, pinned ports) in a `data` folder beside it instead of
/// the user profile, so the folder can live on a USB stick or be deleted whole.
pub fn portable_data_dir() -> Option<PathBuf> {
    let dir = std::env::current_exe().ok()?.parent()?.to_path_buf();
    dir.join("portable").is_file().then(|| dir.join("data"))
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_shell::init())
        .manage(AppState::new())
        .setup(|app| {
            // Ask Docker and Podman now, while the webview loads, so the
            // first port list usually has its containers already.
            porter_core::containers::published_ports_nowait();

            // The window is built here rather than from the config file, so
            // portable mode can point its webview profile at the data folder.
            // Every platform config must keep `"create": false` on it: a
            // platform file (tauri.macos.conf.json) replaces the whole
            // `windows` array, and without that flag Tauri builds `main`
            // first and the build below fails, aborting launch on macOS.
            // If that happens anyway, use the window Tauri made.
            let window = match app.get_webview_window("main") {
                Some(window) => window,
                None => {
                    let config = app
                        .config()
                        .app
                        .windows
                        .iter()
                        .find(|w| w.label == "main")
                        .cloned()
                        .expect("main window in tauri.conf.json");
                    let mut builder =
                        tauri::WebviewWindowBuilder::from_config(app.handle(), &config)?;
                    if let Some(dir) = portable_data_dir() {
                        std::fs::create_dir_all(&dir)?;
                        builder = builder.data_directory(dir);
                    }
                    builder.build()?
                }
            };

            // With Close to tray on, closing the window hides it to the tray;
            // Quit in the tray menu exits. Minimising first pauses polling
            // (usePorts.ts) while hidden. Without a tray icon (it failed to
            // build) the window closes as normal, so it can't get lost.
            {
                let w = window.clone();
                window.on_window_event(move |event| {
                    if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                        if !CLOSE_TO_TRAY.load(Ordering::Relaxed)
                            || w.app_handle().tray_by_id("porter").is_none()
                        {
                            return;
                        }
                        api.prevent_close();
                        let _ = w.minimize();
                        let _ = w.hide();
                    }
                });
            }
            // A missing tray (no appindicator on Linux, say) must not stop
            // Porter from starting: the setting just has no effect then.
            if let Err(e) = build_tray(app.handle()) {
                eprintln!("porter: no tray icon: {e}");
            }

            // The window starts hidden (see tauri.conf.json) and the frontend
            // shows it once React has painted, so launch never flashes an empty
            // frame. If the frontend never gets that far, show it anyway.
            std::thread::spawn(move || {
                std::thread::sleep(std::time::Duration::from_secs(3));
                if !window.is_visible().unwrap_or(true) {
                    let _ = window.show();
                    let _ = window.set_focus();
                }
            });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::get_active_ports,
            commands::get_common_ports,
            commands::get_port_details,
            commands::kill_process,
            commands::kill_process_by_port,
            commands::get_system_info,
            commands::is_elevated,
            commands::request_elevation,
            commands::is_store_package,
            commands::get_cli_status,
            commands::set_cli_on_path,
            set_close_to_tray,
            updater::check_latest,
            updater::update_method,
            updater::download_update,
            updater::restart_to_update,
        ])
        .build(tauri::generate_context!())
        .expect("error while running tauri application")
        .run(|_, event| {
            // A downloaded update goes in once Porter has gone (updater.rs).
            if let tauri::RunEvent::Exit = event {
                updater::install_staged();
            }
        });
}

#[cfg(test)]
mod tests {
    /// The setup hook builds `main` itself, so every config that declares it
    /// (the base file and each platform file, which replaces the whole
    /// `windows` array) must stop Tauri from building it first. Issue #8.
    #[test]
    fn every_config_leaves_the_main_window_to_setup() {
        for (name, text) in [
            ("tauri.conf.json", include_str!("../tauri.conf.json")),
            ("tauri.macos.conf.json", include_str!("../tauri.macos.conf.json")),
        ] {
            let config: serde_json::Value = serde_json::from_str(text).unwrap();
            let Some(windows) = config["app"]["windows"].as_array() else { continue };
            for w in windows {
                let label = w["label"].as_str().unwrap_or("main");
                assert_eq!(label, "main", "{name}: unexpected window {label}");
                assert_eq!(w["create"], false, "{name}: `main` needs \"create\": false");
                assert_eq!(w["visible"], false, "{name}: `main` should start hidden");
            }
        }
    }
}
