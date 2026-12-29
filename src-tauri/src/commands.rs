use crate::storage::WorkspaceDocument;
use crate::{domain::*, storage::Repository};
use std::{
    path::{Path, PathBuf},
    sync::{Arc, Mutex},
};
use tauri::Manager;
use tauri::State;

#[tauri::command]
pub async fn load_workspace(
    app: tauri::AppHandle,
) -> std::result::Result<WorkspaceDocument, String> {
    // Android can load the WebView while setup is still opening the Keystore
    // and migrating SQLite. Do not expose a missing-state error on first launch.
    let started = std::time::Instant::now();
    loop {
        if let Some(database) = app.try_state::<Database>() {
            // The retry button calls this again after a failed start.
            database.reopen(&app).await;
            let document = database
                .run(|repository| repository.load_workspace())
                .await?;
            let root = database.0.backups.clone();
            let data = document.data.clone();
            std::thread::spawn(move || crate::files::tidy(&data, &root));
            return Ok(document);
        }
        if started.elapsed() >= std::time::Duration::from_secs(120) {
            return Err(
                "Хранилище ещё не готово. Подождите и повторите открытие; данные не удалены."
                    .into(),
            );
        }
        tokio::time::sleep(std::time::Duration::from_millis(25)).await;
    }
}

#[tauri::command]
pub async fn save_workspace(
    app: tauri::AppHandle,
    database: State<'_, Database>,
    document: WorkspaceDocument,
    covers_unchanged: Option<bool>,
) -> std::result::Result<u64, String> {
    let revision = database
        .run(move |repository| {
            if covers_unchanged == Some(true) {
                repository.save_workspace_records(&document)
            } else {
                repository.save_workspace(&document)
            }
        })
        .await?;
    mirror_backup(&app, &database).await;
    Ok(revision)
}

struct Storage {
    state: Mutex<std::result::Result<Repository, String>>,
    backups: PathBuf,
}
impl Storage {
    /// Tries again only after a failure: a busy file may be free by now.
    fn open(
        &self,
        state: &mut std::result::Result<Repository, String>,
        locate: impl FnOnce() -> std::result::Result<PathBuf, String>,
    ) {
        if state.is_err() {
            *state = locate().and_then(|path| {
                Repository::open_with_backups(&path, &self.backups).map_err(|e| e.to_string())
            });
        }
    }
}
/// Looks the file up every time: a recovery replaces the old name.
fn locate(app: &tauri::AppHandle) -> std::result::Result<PathBuf, String> {
    if !crate::encryption::active() {
        crate::encryption::initialize(app)?;
    }
    let directory = app
        .path()
        .app_local_data_dir()
        .map_err(|error| format!("Could not locate the application data directory: {error}"))?;
    let legacy = directory.join("life-os.sqlite3");
    Ok(if legacy.exists() {
        legacy
    } else {
        directory.join("orvim.sqlite3")
    })
}
/// Retains unreadable data for manual recovery; never discards it.
fn replace_database(root: &Path, temporary: &Path) -> std::io::Result<PathBuf> {
    let retained = root.join(format!("before-recovery-{}", uuid::Uuid::new_v4()));
    std::fs::create_dir_all(&retained)?;
    let path = root.join("orvim.sqlite3");
    let mut moved = vec![];
    let result = (|| {
        for name in [
            "orvim.sqlite3",
            "orvim.sqlite3-wal",
            "orvim.sqlite3-shm",
            "life-os.sqlite3",
            "life-os.sqlite3-wal",
            "life-os.sqlite3-shm",
            "local-sync",
        ] {
            let source = root.join(name);
            if source.exists() {
                std::fs::rename(source, retained.join(name))?;
                moved.push(name);
            }
        }
        std::fs::rename(temporary, &path)
    })();
    if result.is_err() {
        // Without the old files a retry would start an empty database.
        for name in moved {
            let _ = std::fs::rename(retained.join(name), root.join(name));
        }
        let _ = std::fs::remove_dir(&retained);
    }
    result.map(|()| path)
}
/// Deletes data set aside by earlier recoveries, by exact names only.
fn clear_recovery(root: &Path) -> std::io::Result<()> {
    let ours = |id: &str| id.len() == 36 && uuid::Uuid::parse_str(id).is_ok();
    for entry in std::fs::read_dir(root)? {
        let entry = entry?;
        let name = entry.file_name().to_string_lossy().to_string();
        let kind = entry.file_type()?;
        if kind.is_dir() && name.strip_prefix("before-recovery-").is_some_and(ours) {
            std::fs::remove_dir_all(entry.path())?;
        } else if kind.is_file()
            && [".sqlite3", ".sqlite3-wal", ".sqlite3-shm", ".app-version"]
                .iter()
                .filter_map(|end| name.strip_prefix("recovery-")?.strip_suffix(end))
                .any(ours)
        {
            std::fs::remove_file(entry.path())?;
        }
    }
    Ok(())
}
pub struct Database(Arc<Storage>);
impl Database {
    pub fn open_with_backups(app: &tauri::AppHandle, backups: PathBuf) -> Self {
        let storage = Storage {
            state: Mutex::new(Err(String::new())),
            backups,
        };
        if let Ok(mut state) = storage.state.lock() {
            storage.open(&mut state, || locate(app));
        }
        Self(Arc::new(storage))
    }
    async fn reopen(&self, app: &tauri::AppHandle) {
        let (database, app) = (Arc::clone(&self.0), app.clone());
        let _ = tauri::async_runtime::spawn_blocking(move || {
            if let Ok(mut state) = database.state.lock() {
                database.open(&mut state, || locate(&app));
            };
        })
        .await;
    }
    pub(crate) async fn run<T, F>(&self, operation: F) -> std::result::Result<T, String>
    where
        T: Send + 'static,
        F: FnOnce(&mut Repository) -> Result<T> + Send + 'static,
    {
        let database = Arc::clone(&self.0);
        tauri::async_runtime::spawn_blocking(move || {
            let mut state = database
                .state
                .lock()
                .map_err(|_| "Local storage is unavailable. Restart Orvim.".to_string())?;
            let repo = state.as_mut().map_err(|e| e.clone())?;
            operation(repo).map_err(|error| error.to_string())
        })
        .await
        .map_err(|e| format!("Local storage operation failed: {e}"))?
    }
}

#[tauri::command]
pub async fn backup_action(
    app: tauri::AppHandle,
    database: State<'_, Database>,
    operation: String,
    name: Option<String>,
    password: Option<String>,
    content: Option<String>,
) -> std::result::Result<serde_json::Value, String> {
    let password = zeroize::Zeroizing::new(password.unwrap_or_default());
    if operation == "recoverEncrypted" {
        let database = Arc::clone(&database.0);
        return tauri::async_runtime::spawn_blocking(move || {
            let (document, files) = crate::backups::decode_portable(
                content.as_deref().ok_or("Выберите копию.")?,
                &password,
            )?;
            let mut state = database.state.lock().map_err(|_| "Хранилище занято.")?;
            // The failure may have passed; readable data is not replaced.
            database.open(&mut state, || locate(&app));
            let failure = match state.as_mut() {
                Ok(repo) => repo.load_workspace().err().map(|e| e.to_string()),
                Err(error) => Some(error.clone()),
            };
            let Some(failure) = failure else {
                return Err("База доступна. Используйте восстановление в настройках.".into());
            };
            // Close a damaged database before its files are moved.
            *state = Err(failure);
            crate::encryption::initialize_recovery(&app)?;
            let root = app.path().app_local_data_dir().map_err(|e| e.to_string())?;
            crate::files::initialize(root.join("files"));
            crate::files::take_opened(&app, &files)?;
            let temporary = root.join(format!("recovery-{}.sqlite3", uuid::Uuid::new_v4()));
            let mut repo = Repository::open_with_backups(&temporary, &database.backups)
                .map_err(|e| e.to_string())?;
            let mut current = repo.load_workspace().map_err(|e| e.to_string())?;
            current.data = document.data;
            current.covers = document.covers;
            repo.save_workspace(&current).map_err(|e| e.to_string())?;
            drop(repo);
            // The exchange journal is set aside too. A paired phone would take
            // an empty one for the deletion of every record: pair again.
            crate::connections::secure(&app, "delete", "lan-host", None)?;
            let path = replace_database(&root, &temporary).map_err(|e| e.to_string())?;
            *state =
                Repository::open_with_backups(&path, &database.backups).map_err(|e| e.to_string());
            state.as_ref().map_err(|e| e.clone())?;
            Ok(serde_json::json!({"restored":true}))
        })
        .await
        .map_err(|e| e.to_string())?;
    }
    if operation == "wipe" {
        if !matches!(name.as_deref(), Some("Orvim" | "Life OS")) {
            return Err("Подтвердите полное удаление личных данных.".into());
        }
        app.state::<crate::lan::Lan>().wipe(&app)?;
        #[cfg(target_os = "android")]
        crate::platform::call(&app, "widgetReset", serde_json::json!({}))?;
        for provider in [
            "openai",
            "deepseek",
            "gemini",
            "notion",
            "json",
            "google",
            "google-refresh",
            "google-client",
            "lan-peer",
            "lan-host",
            "webdav",
        ] {
            crate::connections::secure(&app, "delete", provider, None)?;
        }
        crate::platform::call(
            &app,
            "reminders",
            serde_json::json!({"enabled":false,"items":[]}),
        )?;
        let root = app.path().app_local_data_dir().map_err(|e| e.to_string())?;
        return database
            .run(move |repo| {
                let fail = crate::domain::Error::Validation;
                clear_recovery(&root)?;
                crate::connections::forget_replaced_keys(&app).map_err(fail)?;
                crate::backups::clear(&root.join("automatic-backups")).map_err(fail)?;
                repo.wipe_personal_data()?;
                if let Ok(files) = crate::files::store() {
                    files.clear().map_err(fail)?;
                }
                Ok(serde_json::json!({"deleted":true}))
            })
            .await;
    }
    let handle = app.clone();
    let result=database.run(move |repo| {
        let fail = crate::domain::Error::Validation;
        match operation.as_str() {
            "list" => Ok(serde_json::json!({"folder":repo.backup_root.to_string_lossy(),"copies":crate::backups::list(&repo.backup_root).map_err(fail)?,"error":repo.backup_error,"keep":crate::backups::KEEP,"keepDays":crate::backups::KEEP_DAYS,"keepWeeks":crate::backups::KEEP_WEEKS,"intervalHours":1,"encrypted":crate::encryption::active()})),
            "exportEncrypted" => {
                let document=crate::backups::sanitized(&repo.load_workspace()?);
                let names=crate::files::named(&document.data);
                let files=if names.is_empty() {None} else {crate::files::contents(crate::files::store().map_err(fail)?,&names).map_err(fail)?};
                let missing=names.len()-files.as_ref().map_or(0,|files|files.count());
                let mut copy=serde_json::json!({"format":"life-os-backup","schemaVersion":1,"data":document.data,"covers":document.covers});
                if let Some(files)=&files {copy["files"]=serde_json::to_value(files).map_err(|e|fail(e.to_string()))?;}
                let bytes=serde_json::to_vec(&copy).map_err(|e|fail(e.to_string()))?;
                // `name` carries the optional password hint for this operation.
                let hint=crate::encryption::check_hint(name.as_deref(),&password).map_err(fail)?;
                let protected=crate::encryption::seal_with_hint(&bytes,Some(&password),hint.as_deref()).map_err(fail)?;
                let token=files.map(|files|crate::files::prepare_export(protected.clone(),files)).transpose().map_err(fail)?;
                Ok(serde_json::json!({"content":String::from_utf8(protected).map_err(|e|fail(e.to_string()))?,"token":token,"missing":missing}))
            },
            "exportAi" => {
                use base64::Engine;
                let options:serde_json::Value=serde_json::from_str(content.as_deref().unwrap_or("{}")).map_err(|_|fail("Некорректные параметры выгрузки.".into()))?;
                let period=|key:&str|options[key].as_str().filter(|s|s.len()==10&&chrono::NaiveDate::parse_from_str(s,"%Y-%m-%d").is_ok()).map(str::to_string);
                let (from,to)=(period("from"),period("to"));
                let language=if options["language"]=="en" {crate::ai_export::Language::English} else {crate::ai_export::Language::Russian};
                let hint=crate::encryption::check_hint(name.as_deref(),&password).map_err(fail)?;
                let document=crate::backups::sanitized(&repo.load_workspace()?);
                let created=chrono::Local::now().format("%Y-%m-%d %H:%M").to_string();
                let (text,records)=crate::ai_export::markdown(&document.data,from.as_deref(),to.as_deref(),&created,language);
                let bytes=crate::ai_export::archive(&text,&password,hint.as_deref(),language).map_err(fail)?;
                Ok(serde_json::json!({"content":base64::engine::general_purpose::STANDARD.encode(bytes),"records":records}))
            },
            "importEncrypted" => {
                let (restored,files)=crate::backups::decode_portable(content.as_deref().ok_or_else(||fail("Выберите копию.".into()))?,&password).map_err(fail)?;
                crate::files::take_opened(&handle,&files).map_err(fail)?;
                repo.backup_now("before-protected-restore")?;
                Ok(serde_json::to_value(restored).map_err(|e|fail(e.to_string()))?)
            },
            "decodeLocal" => {
                let bytes=crate::encryption::unseal(content.as_deref().ok_or_else(||fail("Выберите копию.".into()))?.as_bytes(),None).map_err(fail)?;
                Ok(serde_json::json!({"content":String::from_utf8(bytes.to_vec()).map_err(|e|fail(e.to_string()))?}))
            },
            "create" => { repo.backup_now(name.as_deref().unwrap_or("manual"))?; Ok(serde_json::json!({"created":true})) },
            "prepareRestore" => {
                let document = crate::backups::read_snapshot(&repo.backup_root,name.as_deref().ok_or_else(||fail("Выберите копию.".into()))?).map_err(fail)?;
                repo.backup_now("before-restore")?;
                Ok(serde_json::to_value(document).map_err(|e|fail(e.to_string()))?)
            },
            "delete" => {
                let path = crate::backups::selected(&repo.backup_root,name.as_deref().ok_or_else(||fail("Выберите копию.".into()))?).map_err(fail)?;
                std::fs::remove_file(path)?; Ok(serde_json::json!({"deleted":true}))
            },
            _ => Err(fail("Неизвестное действие с резервными копиями.".into()))
        }
    }).await;
    if result.is_ok() {
        mirror_backup(&app, &database).await;
    }
    result
}
pub(crate) async fn mirror_backup(app: &tauri::AppHandle, database: &Database) {
    // Device-bound snapshots are not recovery copies after reinstall. Do not
    // silently mirror them to external storage; use password export instead.
    if crate::encryption::active() {
        return;
    }
    #[cfg(target_os = "android")]
    {
        let mobile = app.clone();
        let _ = database
            .run(move |repo| {
                if let Some(copy) = crate::backups::list(&repo.backup_root)
                    .map_err(crate::domain::Error::Validation)?
                    .into_iter()
                    .find(|v| v["kind"] == "json")
                {
                    let status =
                        crate::platform::call(&mobile, "backupFolderStatus", serde_json::json!({}))
                            .map_err(crate::domain::Error::Validation)?;
                    if status["configured"] != true || status["lastMirrored"] == copy["name"] {
                        return Ok(());
                    }
                    let name = copy["name"].as_str().unwrap();
                    let path = crate::backups::selected(&repo.backup_root, name)
                        .map_err(crate::domain::Error::Validation)?;
                    let payload =
                        serde_json::json!({"name":name,"content":std::fs::read_to_string(path)?});
                    if let Err(error) = crate::platform::call(&mobile, "backupMirror", payload) {
                        repo.backup_error = Some(format!(
                            "Внутренняя копия сохранена; внешняя копия не записана: {error}"
                        ));
                    }
                }
                Ok(())
            })
            .await;
    }
    let _ = (app, database);
}
#[tauri::command]
pub async fn validate_assistant_actions(
    database: State<'_, Database>,
    changes: serde_json::Value,
) -> std::result::Result<serde_json::Value, String> {
    database
        .run(move |repo| {
            let document = repo.load_workspace()?;
            crate::assistant::validate(&changes, Some(&document))
                .map_err(crate::domain::Error::Validation)?;
            Ok(serde_json::json!({"valid":true}))
        })
        .await
}

#[cfg(test)]
mod tests {
    use super::*;

    fn folder() -> PathBuf {
        let root = std::env::temp_dir().join(format!("orvim-commands-{}", uuid::Uuid::new_v4()));
        std::fs::create_dir(&root).unwrap();
        root
    }
    #[test]
    fn retry_opens_the_database_after_a_temporary_failure() {
        let root = folder();
        let path = root.join("orvim.sqlite3");
        let storage = Storage {
            state: Mutex::new(Err(String::new())),
            backups: root.join("copies"),
        };
        let mut state = storage.state.lock().unwrap();
        // A folder in place of the file cannot be opened.
        std::fs::create_dir(&path).unwrap();
        storage.open(&mut state, || Ok(path.clone()));
        assert!(state.is_err());
        std::fs::remove_dir(&path).unwrap();
        storage.open(&mut state, || Ok(path.clone()));
        assert!(state.as_mut().unwrap().load_workspace().is_ok());
        storage.open(&mut state, || panic!("an open database is left alone"));
        *state = Err(String::new());
        drop(state);
        std::fs::remove_dir_all(root).unwrap();
    }
    #[test]
    fn failed_recovery_returns_the_old_files_and_wipe_removes_retained_ones() {
        let root = folder();
        let id = uuid::Uuid::new_v4();
        let temporary = root.join(format!("recovery-{id}.sqlite3"));
        let database = root.join("orvim.sqlite3");
        std::fs::write(&database, "old").unwrap();
        std::fs::create_dir(root.join("local-sync")).unwrap();
        // The new database is missing, so nothing may be replaced.
        assert!(replace_database(&root, &temporary).is_err());
        assert_eq!(std::fs::read_to_string(&database).unwrap(), "old");
        assert!(root.join("local-sync").is_dir());
        std::fs::write(&temporary, "new").unwrap();
        assert_eq!(replace_database(&root, &temporary).unwrap(), database);
        assert_eq!(std::fs::read_to_string(&database).unwrap(), "new");
        assert!(!root.join("local-sync").exists());

        std::fs::write(root.join(format!("recovery-{id}.app-version")), "1").unwrap();
        std::fs::write(root.join("recovery-notes.sqlite3"), "mine").unwrap();
        std::fs::create_dir(root.join("before-recovery-mine")).unwrap();
        clear_recovery(&root).unwrap();
        let mut names: Vec<_> = std::fs::read_dir(&root)
            .unwrap()
            .flatten()
            .map(|entry| entry.file_name().to_string_lossy().to_string())
            .collect();
        names.sort();
        assert_eq!(
            names,
            [
                "before-recovery-mine",
                "orvim.sqlite3",
                "recovery-notes.sqlite3"
            ]
        );
        std::fs::remove_dir_all(root).unwrap();
    }
}
