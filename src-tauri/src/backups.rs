//! Independent, bounded snapshots. Credentials never enter the snapshot.
use crate::storage::{validate_workspace, WorkspaceDocument};
use serde_json::{json, Value};
use std::{
    fs,
    path::{Path, PathBuf},
};

pub const KEEP: usize = 24;
/// Beyond the latest snapshots, the newest one of each recent day and week
/// is kept, so a mistake noticed days later can still be undone.
pub const KEEP_DAYS: usize = 7;
pub const KEEP_WEEKS: usize = 4;
pub fn sanitized(document: &WorkspaceDocument) -> WorkspaceDocument {
    let mut copy = document.clone();
    if let Some(data) = copy.data.as_object_mut() {
        for key in [
            "connectionSettings",
            "lanSettings",
            "webdavSettings",
            "updateSettings",
        ] {
            data.remove(key);
        }
    }
    copy
}
pub fn write_snapshot(
    root: &Path,
    document: &WorkspaceDocument,
    reason: &str,
) -> Result<PathBuf, String> {
    validate_workspace(document).map_err(|e| e.to_string())?;
    fs::create_dir_all(root).map_err(|e| e.to_string())?;
    let safe_reason: String = reason
        .chars()
        .filter(|c| c.is_ascii_alphanumeric() || *c == '-')
        .take(32)
        .collect();
    let name = format!(
        "orvim-{}-{}-{}.json",
        chrono::Utc::now().format("%Y%m%dT%H%M%S%3f"),
        safe_reason,
        uuid::Uuid::new_v4()
    );
    let path = root.join(name);
    let temporary = path.with_extension("partial");
    let copy = sanitized(document);
    let bytes = serde_json::to_vec(&json!({"format":"life-os-backup","schemaVersion":1,"createdAt":chrono::Utc::now().to_rfc3339(),"reason":reason,"appVersion":env!("CARGO_PKG_VERSION"),"data":copy.data,"covers":copy.covers})).map_err(|e|e.to_string())?;
    let bytes = if crate::encryption::active() {
        crate::encryption::seal(&bytes, None)?
    } else {
        bytes
    };
    let written = crate::encryption::write_new(&temporary, &bytes)
        .and_then(|()| fs::rename(&temporary, &path).map_err(|e| e.to_string()));
    if let Err(error) = written {
        let _ = fs::remove_file(&temporary);
        return Err(error);
    }
    // The new copy is already saved; a busy old one is removed next time.
    let _ = prune(root);
    Ok(path)
}
/// Removes what an interrupted copy leaves behind, by our own names only.
fn clear_unfinished(root: &Path) -> Result<(), String> {
    if !root.exists() {
        return Ok(());
    }
    for entry in fs::read_dir(root).map_err(|e| e.to_string())? {
        let entry = entry.map_err(|e| e.to_string())?;
        let name = entry.file_name().to_string_lossy().to_string();
        let unfinished = [".partial", ".partial-journal", ".protected-partial"]
            .iter()
            .filter_map(|end| name.strip_suffix(end))
            .any(|stem| valid_name(&format!("{stem}.json")));
        if unfinished && entry.file_type().map_err(|e| e.to_string())?.is_file() {
            fs::remove_file(entry.path()).map_err(|e| e.to_string())?;
        }
    }
    Ok(())
}
/// Removes every managed copy when personal data is deleted.
pub fn clear(root: &Path) -> Result<(), String> {
    for entry in list(root)? {
        fs::remove_file(selected(root, entry["name"].as_str().unwrap())?)
            .map_err(|e| e.to_string())?;
    }
    clear_unfinished(root)
}
pub fn list(root: &Path) -> Result<Vec<Value>, String> {
    if !root.exists() {
        return Ok(vec![]);
    }
    let mut entries = vec![];
    for entry in fs::read_dir(root).map_err(|e| e.to_string())? {
        let entry = entry.map_err(|e| e.to_string())?;
        let name = entry.file_name().to_string_lossy().to_string();
        if !valid_name(&name) || entry.file_type().map_err(|e| e.to_string())?.is_symlink() {
            continue;
        }
        let metadata = entry.metadata().map_err(|e| e.to_string())?;
        if !metadata.is_file() {
            continue;
        }
        let at: chrono::DateTime<chrono::Utc> =
            metadata.modified().map_err(|e| e.to_string())?.into();
        entries.push(json!({"name":name,"at":at.to_rfc3339(),"bytes":metadata.len(),"kind":if name.ends_with(".sqlite3"){"sqlite"}else{"json"}}));
    }
    entries.sort_by(|a, b| b["at"].as_str().cmp(&a["at"].as_str()));
    Ok(entries)
}
pub fn valid_name(name: &str) -> bool {
    (name.starts_with("orvim-") || name.starts_with("lifeos-"))
        && name.len() < 180
        && name
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || b"-._".contains(&b))
        && (name.ends_with(".json") || name.ends_with(".sqlite3"))
}
pub fn selected(root: &Path, name: &str) -> Result<PathBuf, String> {
    if !valid_name(name) {
        return Err("Некорректное имя копии.".into());
    }
    let path = root.join(name);
    let meta = fs::symlink_metadata(&path).map_err(|_| "Копия не найдена.")?;
    if !meta.is_file() || meta.file_type().is_symlink() {
        return Err("Некорректная копия.".into());
    }
    Ok(path)
}
/// Indexes (newest first) to keep: the latest KEEP, plus the newest snapshot
/// of each of the KEEP_DAYS most recent days and KEEP_WEEKS most recent weeks.
fn retained(times: &[chrono::DateTime<chrono::Local>]) -> Vec<bool> {
    use chrono::Datelike;
    let mut keep: Vec<bool> = (0..times.len()).map(|i| i < KEEP).collect();
    let (mut days, mut weeks) = (vec![], vec![]);
    for (i, at) in times.iter().enumerate() {
        let day = at.date_naive();
        if !days.contains(&day) && days.len() < KEEP_DAYS {
            days.push(day);
            keep[i] = true;
        }
        let week = at.iso_week();
        if !weeks.contains(&week) && weeks.len() < KEEP_WEEKS {
            weeks.push(week);
            keep[i] = true;
        }
    }
    keep
}
pub fn prune(root: &Path) -> Result<(), String> {
    let _ = clear_unfinished(root);
    let entries = list(root)?;
    let times: Vec<chrono::DateTime<chrono::Local>> = entries
        .iter()
        .map(|e| {
            chrono::DateTime::parse_from_rfc3339(e["at"].as_str().unwrap_or_default())
                .map(|t| t.with_timezone(&chrono::Local))
                .unwrap_or_default()
        })
        .collect();
    for (entry, keep) in entries.iter().zip(retained(&times)) {
        if !keep {
            let _ = selected(root, entry["name"].as_str().unwrap()).map(fs::remove_file);
        }
    }
    Ok(())
}
pub fn read_snapshot(root: &Path, name: &str) -> Result<WorkspaceDocument, String> {
    let path = selected(root, name)?;
    if fs::metadata(&path).map_err(|e| e.to_string())?.len() > crate::encryption::LIMIT as u64 {
        return Err("Копия превышает допустимый размер.".into());
    }
    if name.ends_with(".sqlite3") {
        // A pre-migration snapshot is read through a private working copy; the
        // user's retained snapshot is never migrated or overwritten in place.
        let temporary =
            std::env::temp_dir().join(format!("lifeos-restore-{}", uuid::Uuid::new_v4()));
        fs::create_dir_all(&temporary).map_err(|e| e.to_string())?;
        let copy = temporary.join("workspace.sqlite3");
        let result = (|| {
            fs::copy(&path, &copy).map_err(|e| e.to_string())?;
            let mut repo = crate::storage::Repository::open(&copy).map_err(|e| e.to_string())?;
            repo.load_workspace().map_err(|e| e.to_string())
        })();
        if let Ok(resolved) = fs::canonicalize(&temporary) {
            if resolved.parent() == fs::canonicalize(std::env::temp_dir()).ok().as_deref()
                && resolved
                    .file_name()
                    .is_some_and(|name| name.to_string_lossy().starts_with("lifeos-restore-"))
            {
                let _ = fs::remove_dir_all(resolved);
            }
        }
        return result;
    }
    let bytes = fs::read(path).map_err(|e| e.to_string())?;
    let decoded;
    let bytes = if crate::encryption::is_encrypted(&bytes) {
        decoded = crate::encryption::unseal(&bytes, None)?;
        &decoded[..]
    } else {
        &bytes[..]
    };
    let value: Value = serde_json::from_slice(bytes).map_err(|_| "Повреждён файл копии.")?;
    if value["format"] != "life-os-backup" || value["schemaVersion"] != 1 {
        return Err("Неподдерживаемая копия.".into());
    }
    let document = WorkspaceDocument {
        revision: 0,
        data: value["data"].clone(),
        covers: serde_json::from_value(value["covers"].clone())
            .map_err(|_| "Повреждены изображения копии.")?,
    };
    validate_workspace(&document).map_err(|e| e.to_string())?;
    Ok(document)
}

// Upgrade retained snapshots too; never leave new automatic plaintext backups.
pub fn protect_existing(root: &Path) -> Result<(), String> {
    if !crate::encryption::active() {
        return Ok(());
    }
    // One unreadable copy is reported; the others are still protected.
    let mut result = Ok(());
    for item in list(root)? {
        let name = item["name"].as_str().ok_or("Некорректная копия.")?;
        let checked = selected(root, name).and_then(|path| protect(&path));
        if let (Ok(()), Err(error)) = (&result, checked) {
            result = Err(format!("Не удалось проверить копию «{name}»: {error}"));
        }
    }
    result
}
fn protect(path: &Path) -> Result<(), String> {
    if path.extension().is_some_and(|e| e == "sqlite3") {
        if crate::encryption::plain(path) {
            drop(crate::encryption::open(path)?);
        }
        return Ok(());
    }
    // Do not read every protected copy in full at each start.
    if crate::encryption::sealed(path) {
        return Ok(());
    }
    let bytes = fs::read(path).map_err(|e| e.to_string())?;
    if crate::encryption::is_encrypted(&bytes) {
        return Ok(());
    }
    let sealed = crate::encryption::seal(&bytes, None)?;
    if *crate::encryption::unseal(&sealed, None)? != bytes {
        return Err("Копия не прошла проверку шифрования.".into());
    }
    let temp = path.with_extension("protected-partial");
    if temp.exists() {
        fs::remove_file(&temp).map_err(|e| e.to_string())?;
    }
    let written = crate::encryption::write_new(&temp, &sealed)
        .and_then(|()| fs::rename(&temp, path).map_err(|e| e.to_string()));
    if written.is_err() {
        let _ = fs::remove_file(&temp);
    }
    written
}

/// The records and what the copy says about its files.
pub fn decode_portable(
    content: &str,
    password: &str,
) -> Result<(WorkspaceDocument, Value), String> {
    let bytes = crate::encryption::unseal(content.as_bytes(), Some(password))?;
    let value: Value = serde_json::from_slice(&bytes).map_err(|_| "Повреждена копия.")?;
    if value["format"] != "life-os-backup" || value["schemaVersion"] != 1 {
        return Err("Неподдерживаемая копия.".into());
    }
    let document = WorkspaceDocument {
        revision: 0,
        data: value["data"].clone(),
        covers: serde_json::from_value(value["covers"].clone())
            .map_err(|_| "Повреждены обложки.")?,
    };
    validate_workspace(&document).map_err(|e| e.to_string())?;
    Ok((sanitized(&document), value["files"].clone()))
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn before_version_copy_restores_without_mutating_snapshot_and_strips_secrets() {
        let root = std::env::temp_dir().join(format!(
            "lifeos-before-version-test-{}",
            uuid::Uuid::new_v4()
        ));
        fs::create_dir(&root).unwrap();
        let database = root.join("workspace.sqlite3");
        let copies = root.join("copies");
        let mut repo = crate::storage::Repository::open_with_backups(&database, &copies).unwrap();
        let mut document = repo.load_workspace().unwrap();
        document.data["thoughts"] = json!([{"id":1,"title":"Before update","body":"Preserved","date":"2026-10-08","context":"Личное"}]);
        document.data["nextId"] = json!(2);
        document.data["connectionSettings"] = json!({"apiKey":"synthetic-upgrade-secret"});
        repo.save_workspace(&document).unwrap();
        drop(repo);
        fs::write(database.with_extension("app-version"), "0.3.6").unwrap();
        let repo = crate::storage::Repository::open_with_backups(&database, &copies).unwrap();
        let copy = list(&copies)
            .unwrap()
            .into_iter()
            .find(|v| v["kind"] == "sqlite")
            .unwrap();
        let name = copy["name"].as_str().unwrap();
        let path = selected(&copies, name).unwrap();
        let before = fs::read(&path).unwrap();
        assert!(!String::from_utf8_lossy(&before).contains("synthetic-upgrade-secret"));
        assert_eq!(
            read_snapshot(&copies, name).unwrap().data["thoughts"],
            document.data["thoughts"]
        );
        assert_eq!(before, fs::read(&path).unwrap());
        drop(repo);
        fs::remove_dir_all(root).unwrap();
    }
    #[test]
    fn backups_restore_retain_and_exclude_credentials() {
        let root =
            std::env::temp_dir().join(format!("lifeos-backup-test-{}", uuid::Uuid::new_v4()));
        fs::create_dir(&root).unwrap();
        let copies = root.join("copies");
        let mut repo =
            crate::storage::Repository::open_with_backups(&root.join("workspace.sqlite3"), &copies)
                .unwrap();
        let mut document = repo.load_workspace().unwrap();
        document.data["projects"] = json!([{"id":1,"name":"Сохранить","description":""}]);
        document.data["nextId"] = json!(2);
        document.data["connectionSettings"] = json!({"apiKey":"synthetic-test-secret"});
        repo.save_workspace(&document).unwrap();
        let copy = write_snapshot(&copies, &document, "test").unwrap();
        assert!(!fs::read_to_string(&copy)
            .unwrap()
            .contains("synthetic-test-secret"));
        let restored = read_snapshot(&copies, copy.file_name().unwrap().to_str().unwrap()).unwrap();
        assert_eq!(restored.data["projects"], document.data["projects"]);
        let mut current = repo.load_workspace().unwrap();
        current.data = restored.data;
        current.covers = restored.covers;
        repo.save_workspace(&current).unwrap();
        assert_eq!(
            repo.load_workspace().unwrap().data["projects"],
            document.data["projects"]
        );
        for _ in 0..30 {
            write_snapshot(&copies, &document, "retention").unwrap();
        }
        assert_eq!(list(&copies).unwrap().len(), KEEP);
        assert!(selected(&copies, "../workspace.sqlite3").is_err());
        drop(repo);
        fs::remove_dir_all(root).unwrap();
    }
    #[test]
    fn unavailable_backup_folder_does_not_block_a_healthy_database() {
        let root =
            std::env::temp_dir().join(format!("orvim-no-backups-test-{}", uuid::Uuid::new_v4()));
        fs::create_dir(&root).unwrap();
        let (database, copies) = (root.join("workspace.sqlite3"), root.join("copies"));
        let mut repo = crate::storage::Repository::open_with_backups(&database, &copies).unwrap();
        let mut document = repo.load_workspace().unwrap();
        document.data["thoughts"] = json!([{"id":1,"title":"Before update","body":"Preserved","date":"2026-10-08","context":"Личное"}]);
        document.data["nextId"] = json!(2);
        repo.save_workspace(&document).unwrap();
        drop(repo);
        let version = database.with_extension("app-version");
        fs::write(&version, "0.3.6").unwrap();
        // A file in place of the folder: no copy can be made.
        let blocked = root.join("blocked");
        fs::write(&blocked, "").unwrap();
        let mut repo = crate::storage::Repository::open_with_backups(&database, &blocked).unwrap();
        assert!(repo.backup_error.is_some());
        assert_eq!(
            repo.load_workspace().unwrap().data["thoughts"],
            document.data["thoughts"]
        );
        drop(repo);
        // The copy is still due, so the next start tries again.
        assert_eq!(fs::read_to_string(&version).unwrap(), "0.3.6");
        let repo = crate::storage::Repository::open_with_backups(&database, &copies).unwrap();
        assert!(repo.backup_error.is_none());
        assert!(list(&copies).unwrap().iter().any(|v| v["kind"] == "sqlite"));
        assert_eq!(
            fs::read_to_string(&version).unwrap(),
            env!("CARGO_PKG_VERSION")
        );
        drop(repo);

        // An old schema is never changed without a copy.
        let old = root.join("old.sqlite3");
        let connection = rusqlite::Connection::open(&old).unwrap();
        connection
            .execute_batch(concat!(
                include_str!("../migrations/0001_initial.sql"),
                include_str!("../migrations/0002_workspace.sql"),
                "CREATE TABLE schema_migrations(version INTEGER PRIMARY KEY, name TEXT NOT NULL, applied_at TEXT NOT NULL);
                 INSERT INTO schema_migrations VALUES(1,'initial',''),(2,'workspace','');"
            ))
            .unwrap();
        let schema = |connection: &rusqlite::Connection| -> i64 {
            connection
                .query_row("SELECT MAX(version) FROM schema_migrations", [], |r| {
                    r.get(0)
                })
                .unwrap()
        };
        let error = crate::storage::Repository::open_with_backups(&old, &blocked)
            .err()
            .unwrap()
            .to_string();
        assert!(error.contains("записи не изменены"), "{error}");
        assert_eq!(schema(&connection), 2);
        drop(crate::storage::Repository::open_with_backups(&old, &copies).unwrap());
        assert_eq!(schema(&connection), 3);
        drop(connection);
        fs::remove_dir_all(root).unwrap();
    }
    #[test]
    fn unfinished_copies_are_cleared_and_other_files_stay() {
        let root =
            std::env::temp_dir().join(format!("orvim-unfinished-test-{}", uuid::Uuid::new_v4()));
        fs::create_dir(&root).unwrap();
        let base = format!("orvim-20261201T000000000-hourly-{}", uuid::Uuid::new_v4());
        let ours = ["partial", "partial-journal", "protected-partial"]
            .map(|end| root.join(format!("{base}.{end}")));
        let others = ["report.partial", "orvim notes.partial", "orvim-letter.txt"]
            .map(|name| root.join(name));
        let copy = root.join(format!("{base}.json"));
        for path in ours.iter().chain(&others).chain([&copy]) {
            fs::write(path, "x").unwrap();
        }
        prune(&root).unwrap();
        assert!(ours.iter().all(|path| !path.exists()) && copy.exists());
        fs::write(&ours[0], "x").unwrap();
        clear(&root).unwrap();
        assert!(!ours[0].exists() && !copy.exists());
        assert!(others.iter().all(|path| path.exists()));
        fs::remove_dir_all(root).unwrap();
    }
    #[cfg(windows)]
    #[test]
    fn busy_old_copy_does_not_fail_the_new_one() {
        use std::os::windows::fs::OpenOptionsExt;
        let root = std::env::temp_dir().join(format!("orvim-busy-test-{}", uuid::Uuid::new_v4()));
        fs::create_dir(&root).unwrap();
        let copies = root.join("copies");
        let mut repo =
            crate::storage::Repository::open_with_backups(&root.join("workspace.sqlite3"), &copies)
                .unwrap();
        let document = repo.load_workspace().unwrap();
        let oldest = write_snapshot(&copies, &document, "oldest").unwrap();
        let lock = fs::OpenOptions::new()
            .read(true)
            .share_mode(0)
            .open(&oldest)
            .unwrap();
        for _ in 0..KEEP + 2 {
            write_snapshot(&copies, &document, "next").unwrap();
        }
        assert!(oldest.exists());
        drop(lock);
        write_snapshot(&copies, &document, "next").unwrap();
        assert!(!oldest.exists());
        drop(repo);
        fs::remove_dir_all(root).unwrap();
    }
    #[test]
    fn protected_copies_are_readable_up_to_their_own_limit() {
        let root = std::env::temp_dir().join(format!("orvim-size-test-{}", uuid::Uuid::new_v4()));
        fs::create_dir(&root).unwrap();
        for (megabytes, message) in [
            (120, "Повреждён файл копии."),
            (161, "Копия превышает допустимый размер."),
        ] {
            let name = format!("orvim-20261201T000000000-size-{megabytes}.json");
            fs::File::create(root.join(&name))
                .unwrap()
                .set_len(megabytes * 1024 * 1024)
                .unwrap();
            assert_eq!(read_snapshot(&root, &name).err().as_deref(), Some(message));
        }
        fs::remove_dir_all(root).unwrap();
    }
    #[test]
    fn retention_keeps_recent_days_and_weeks() {
        use chrono::TimeZone;
        // Monday 14 Dec: 20 snapshots today, then one per day for 40 days before.
        let now = chrono::Local
            .with_ymd_and_hms(2026, 12, 14, 23, 0, 0)
            .unwrap();
        let mut times: Vec<_> = (0..20)
            .map(|h| now - chrono::Duration::minutes(h * 50))
            .collect();
        times.extend((1..=40).map(|d| now - chrono::Duration::days(d)));
        let keep = retained(&times);
        let kept: Vec<_> = times
            .iter()
            .zip(&keep)
            .filter(|(_, k)| **k)
            .map(|(t, _)| *t)
            .collect();
        let day = |d| now - chrono::Duration::days(d);
        // 24 latest (today + 4 days), each day of the last week, then the newest
        // snapshot of each earlier week (Sundays 6 Dec and 29 Nov).
        assert!(keep[..24].iter().all(|k| *k));
        for d in [5, 6, 8, 15] {
            assert!(kept.contains(&day(d)), "day {d}");
        }
        for d in [7, 9, 14, 16, 40] {
            assert!(!kept.contains(&day(d)), "day {d}");
        }
        assert!(kept.len() <= KEEP + KEEP_DAYS + KEEP_WEEKS);
        let mut many: Vec<_> = (0..100)
            .map(|m| now - chrono::Duration::minutes(m))
            .collect();
        many.sort_by(|a, b| b.cmp(a));
        assert_eq!(retained(&many).iter().filter(|k| **k).count(), KEEP);
    }
}
