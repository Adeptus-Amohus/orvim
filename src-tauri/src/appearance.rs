//! Windows paints the window before the encrypted workspace is open. The look it had
//! last time is kept beside it, so that a dark workspace does not start with a white flash.
use serde_json::{json, Value};
use std::path::Path;
use tauri::{utils::config::Color, Manager};

const FILE: &str = "desktop-appearance.json";
const DARK: Color = Color(16, 19, 23, 255);
const LIGHT: Color = Color(243, 245, 247, 255);

fn color(rendered: &str) -> Option<Color> {
    match rendered {
        "dark" => Some(DARK),
        "light" => Some(LIGHT),
        _ => None,
    }
}

fn read(dir: &Path) -> Option<Color> {
    let saved: Value = serde_json::from_slice(&std::fs::read(dir.join(FILE)).ok()?).ok()?;
    color(saved["rendered"].as_str()?)
}

fn save(dir: &Path, rendered: &str) -> Result<Color, String> {
    let chosen = color(rendered).ok_or("Некорректная тема.")?;
    if read(dir) != Some(chosen) {
        std::fs::create_dir_all(dir).map_err(|e| e.to_string())?;
        std::fs::write(dir.join(FILE), json!({"rendered":rendered}).to_string())
            .map_err(|_| "Не удалось сохранить тему окна.")?;
    }
    Ok(chosen)
}

/// Runs before there is a window or an application to ask for its folder.
pub fn prepare(config: &mut tauri::Config) {
    let Some(local) = std::env::var_os("LOCALAPPDATA") else {
        return;
    };
    let Some(last) = read(&Path::new(&local).join(&config.identifier)) else {
        return;
    };
    for window in &mut config.app.windows {
        window.background_color = Some(last);
    }
}

pub fn remember(app: &tauri::AppHandle, args: Value) -> Result<Value, String> {
    let dir = app.path().app_local_data_dir().map_err(|e| e.to_string())?;
    let chosen = save(&dir, args["rendered"].as_str().unwrap_or_default())?;
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.set_background_color(Some(chosen));
    }
    Ok(json!({}))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_last_look_is_known_before_the_window_exists() {
        let dir = std::env::temp_dir().join(format!("orvim-look-{}", uuid::Uuid::new_v4()));
        assert_eq!(read(&dir), None);
        assert_eq!(save(&dir, "dark"), Ok(DARK));
        assert_eq!(read(&dir), Some(DARK));
        assert_eq!(save(&dir, "light"), Ok(LIGHT));
        assert!(save(&dir, "purple").is_err());
        assert_eq!(read(&dir), Some(LIGHT));
        std::fs::write(dir.join(FILE), "broken").unwrap();
        assert_eq!(read(&dir), None);
        std::fs::remove_dir_all(dir).unwrap();
    }
}
