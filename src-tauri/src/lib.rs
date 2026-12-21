//! Point d'entrée de l'application et commandes appelées par l'interface.
//!
//! (English) The React interface calls these functions with `invoke("name", {...})`.
//! Rust only stores the encrypted data file, writes PDFs to disk and opens
//! files/folders. All business logic (bills, stock…) lives in TypeScript.

mod shop;
mod store;

use serde::Serialize;
use std::path::PathBuf;
use std::sync::Mutex;
use store::Vault;
use tauri::{AppHandle, Manager, State};
use tauri_plugin_opener::OpenerExt;

/// Number of automatic backups kept in the `sauvegardes` folder.
const BACKUPS_KEPT: usize = 15;

/// In-memory state: the unlocked vault (None while locked) and whether the
/// start-up backup has been made yet.
#[derive(Default)]
struct AppState {
    vault: Mutex<Option<Vault>>,
    backed_up: Mutex<bool>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct AppInfo {
    shop_name: String,
    version: String,
    data_exists: bool,
    auth_enabled: bool,
    unlocked: bool,
    data_dir: String,
}

fn data_file(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
    Ok(dir.join("garage.dat"))
}

fn backup_dir(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
    Ok(dir.join("sauvegardes"))
}

/// `Documents\<nom du garage>\Factures`
fn pdf_dir(app: &AppHandle) -> Result<PathBuf, String> {
    let docs = app
        .path()
        .document_dir()
        .or_else(|_| app.path().home_dir())
        .map_err(|e| e.to_string())?;
    Ok(docs.join(shop::folder_name()).join("Factures"))
}

/// Information shown before login: shop name and whether a login is needed.
#[tauri::command]
fn app_info(app: AppHandle, state: State<AppState>) -> Result<AppInfo, String> {
    let path = data_file(&app)?;
    let exists = path.exists();
    let auth_enabled = if exists { store::read_header(&path)?.auth_enabled } else { false };
    Ok(AppInfo {
        shop_name: shop::SHOP_NAME.to_string(),
        version: app.package_info().version.to_string(),
        data_exists: exists,
        auth_enabled,
        unlocked: state.vault.lock().unwrap().is_some(),
        data_dir: path.parent().map(|p| p.display().to_string()).unwrap_or_default(),
    })
}

/// Unlocks the data file and returns its JSON. Creates an empty file on first
/// start (returns "null" so the interface fills in defaults).
#[tauri::command]
fn unlock(app: AppHandle, state: State<AppState>, username: String, password: String) -> Result<String, String> {
    let path = data_file(&app)?;
    if !path.exists() {
        let vault = Vault::create()?;
        vault.save(&path, "null")?;
        *state.vault.lock().unwrap() = Some(vault);
        return Ok("null".into());
    }
    let header = store::read_header(&path)?;
    let vault = Vault::unlock(header, &username, &password)?;
    let json = vault.load(&path)?;
    *state.vault.lock().unwrap() = Some(vault);

    // One automatic backup per launch, after a successful unlock.
    let mut done = state.backed_up.lock().unwrap();
    if !*done {
        let _ = store::backup(&path, &backup_dir(&app)?, BACKUPS_KEPT);
        *done = true;
    }
    Ok(json)
}

/// Saves the whole data document (JSON text), encrypted.
#[tauri::command]
fn save(app: AppHandle, state: State<AppState>, data: String) -> Result<(), String> {
    let guard = state.vault.lock().unwrap();
    let vault = guard.as_ref().ok_or("Session verrouillée.")?;
    vault.save(&data_file(&app)?, &data)
}

/// Forgets the key in memory. The interface returns to the login screen.
#[tauri::command]
fn lock(state: State<AppState>) {
    *state.vault.lock().unwrap() = None;
}

/// Turns login on/off or changes the password.
/// `current_password` is required whenever login is currently on.
#[tauri::command]
fn set_auth(
    app: AppHandle,
    state: State<AppState>,
    enabled: bool,
    username: String,
    password: String,
    current_password: String,
) -> Result<(), String> {
    let path = data_file(&app)?;
    let mut guard = state.vault.lock().unwrap();
    let vault = guard.as_mut().ok_or("Session verrouillée.")?;
    if vault.header.auth_enabled && !vault.check_password(&current_password) {
        return Err("Mot de passe actuel incorrect.".into());
    }
    if enabled {
        if username.trim().is_empty() {
            return Err("Le nom d'utilisateur est obligatoire.".into());
        }
        if password.chars().count() < 6 {
            return Err("Le mot de passe doit contenir au moins 6 caractères.".into());
        }
    }
    let json = vault.load(&path)?;
    let mut updated = vault.clone();
    updated.rewrap(enabled, &username, &password)?;
    updated.save(&path, &json)?;
    *vault = updated;
    Ok(())
}

/// Makes a backup copy now and returns its path.
#[tauri::command]
fn backup_now(app: AppHandle) -> Result<String, String> {
    let path = data_file(&app)?;
    let target = store::backup(&path, &backup_dir(&app)?, BACKUPS_KEPT)?;
    Ok(target.display().to_string())
}

/// Opens the backups folder in Windows Explorer.
#[tauri::command]
fn open_backups_folder(app: AppHandle) -> Result<(), String> {
    let dir = backup_dir(&app)?;
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    app.opener().open_path(dir.display().to_string(), None::<&str>).map_err(|e| e.to_string())
}

/// Writes a PDF made by the interface into `Documents\<garage>\Factures`
/// and opens it in the default PDF viewer. Returns the file path.
#[tauri::command]
fn save_pdf(app: AppHandle, file_name: String, bytes: Vec<u8>) -> Result<String, String> {
    let safe: String = file_name
        .chars()
        .map(|c| if c.is_ascii_alphanumeric() || c == '-' || c == '_' || c == '.' { c } else { '_' })
        .collect();
    if !safe.ends_with(".pdf") {
        return Err("Nom de fichier invalide.".into());
    }
    let dir = pdf_dir(&app)?;
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let path = dir.join(safe);
    std::fs::write(&path, bytes).map_err(|e| format!("Écriture du PDF impossible : {e}"))?;
    app.opener()
        .open_path(path.display().to_string(), None::<&str>)
        .map_err(|e| format!("PDF enregistré mais impossible de l'ouvrir : {e}"))?;
    Ok(path.display().to_string())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .manage(AppState::default())
        .setup(|app| {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.set_title(&format!("{} — Gestion", shop::SHOP_NAME));
            }
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            app_info,
            unlock,
            save,
            lock,
            set_auth,
            backup_now,
            open_backups_folder,
            save_pdf
        ])
        .run(tauri::generate_context!())
        .expect("erreur au démarrage de l'application");
}
