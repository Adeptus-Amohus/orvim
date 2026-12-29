//! Attached files. Each one is kept once, encrypted, outside the records: a
//! record holds only its name, size and SHA-256. Files of any size are read
//! and written in parts and never pass through the WebView as a whole.
use base64::{engine::general_purpose::STANDARD as B64, Engine};
use chacha20poly1305::{
    aead::{rand_core::RngCore, Aead, OsRng, Payload},
    KeyInit, XChaCha20Poly1305,
};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::{
    collections::{BTreeMap, BTreeSet},
    fs,
    io::{BufRead, BufReader, Read, Write},
    path::{Path, PathBuf},
    sync::{Mutex, OnceLock},
};

type Result<T> = std::result::Result<T, String>;
const MAGIC: &[u8; 8] = b"ORVFILE1";
pub const PART: usize = 1024 * 1024;
const TAG: usize = 16;
const HEAD: u64 = 24;
/// One file. Everything a person keeps next to a project fits; a film does not.
pub const LIMIT: u64 = 2 * 1024 * 1024 * 1024;
/// The assistant reads a file in memory.
const READ_LIMIT: u64 = 60 * 1024 * 1024;
const KEEP_UNUSED: i64 = 30 * 24 * 3600;
/// Separates the protected records of a copy from the files that follow.
const MARKER: &[u8] = b"\nORVIM-FILES-1\n";

fn hex(bytes: &[u8]) -> String {
    bytes.iter().map(|b| format!("{b:02x}")).collect()
}
pub fn valid_hash(hash: &str) -> bool {
    hash.len() == 64
        && hash
            .bytes()
            .all(|b| b.is_ascii_digit() || (b'a'..=b'f').contains(&b))
}
fn failed(error: std::io::Error) -> String {
    match error.kind() {
        std::io::ErrorKind::StorageFull => {
            "На устройстве не хватает места для файла. Освободите место и повторите.".into()
        }
        _ => format!("Не удалось записать или прочитать файл: {error}"),
    }
}
fn nonce(salt: &[u8; 16], index: u64) -> [u8; 24] {
    let mut nonce = [0; 24];
    nonce[..16].copy_from_slice(salt);
    nonce[16..].copy_from_slice(&index.to_le_bytes());
    nonce
}
fn seal(key: &[u8; 32], salt: &[u8; 16], index: u64, last: bool, part: &[u8]) -> Result<Vec<u8>> {
    XChaCha20Poly1305::new(key.into())
        .encrypt(
            &nonce(salt, index).into(),
            Payload {
                msg: part,
                aad: &[last as u8],
            },
        )
        .map_err(|_| "Не удалось зашифровать файл.".into())
}
fn open(key: &[u8; 32], salt: &[u8; 16], index: u64, last: bool, part: &[u8]) -> Result<Vec<u8>> {
    XChaCha20Poly1305::new(key.into())
        .decrypt(
            &nonce(salt, index).into(),
            Payload {
                msg: part,
                aad: &[last as u8],
            },
        )
        .map_err(|_| "Файл повреждён или записан другим устройством.".into())
}
/// Fills the buffer as far as the source goes.
fn fill(source: &mut impl Read, buffer: &mut [u8]) -> std::io::Result<usize> {
    let mut at = 0;
    while at < buffer.len() {
        match source.read(&mut buffer[at..]) {
            Ok(0) => break,
            Ok(read) => at += read,
            Err(error) if error.kind() == std::io::ErrorKind::Interrupted => {}
            Err(error) => return Err(error),
        }
    }
    Ok(at)
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
pub struct Item {
    pub hash: String,
    pub size: u64,
}
pub struct Store {
    root: PathBuf,
    key: [u8; 32],
    writing: Mutex<()>,
}
/// A file being written; without `finish` nothing of it stays.
pub struct Writer<'a> {
    store: &'a Store,
    path: PathBuf,
    file: Option<fs::File>,
    salt: [u8; 16],
    index: u64,
    size: u64,
    digest: Sha256,
    held: Vec<u8>,
}
impl Writer<'_> {
    fn flush(&mut self, last: bool) -> Result<()> {
        let rest = if last {
            vec![]
        } else {
            self.held.split_off(PART)
        };
        let sealed = seal(&self.store.key, &self.salt, self.index, last, &self.held)?;
        self.file
            .as_mut()
            .ok_or("Файл уже закрыт.")?
            .write_all(&sealed)
            .map_err(failed)?;
        self.index += 1;
        self.held = rest;
        Ok(())
    }
    pub fn write(&mut self, bytes: &[u8]) -> Result<()> {
        self.size += bytes.len() as u64;
        if self.size > LIMIT {
            return Err("Файл больше 2 ГБ. Сохраните ссылку на него.".into());
        }
        self.digest.update(bytes);
        self.held.extend_from_slice(bytes);
        // The last part is marked, so one is always held back until the end.
        while self.held.len() > PART {
            self.flush(false)?;
        }
        Ok(())
    }
    /// Returns the file and whether it was not here before.
    pub fn finish(mut self, expected: Option<&str>) -> Result<(Item, bool)> {
        if self.size == 0 {
            return Err("Файл пустой.".into());
        }
        self.flush(true)?;
        let file = self.file.take().ok_or("Файл уже закрыт.")?;
        file.sync_all().map_err(failed)?;
        drop(file);
        let hash = hex(&self.digest.clone().finalize());
        if expected.is_some_and(|expected| expected != hash) {
            return Err("Файл повреждён при передаче. Повторите.".into());
        }
        let _guard = self.store.writing.lock().map_err(|_| "Хранилище занято.")?;
        let path = self.store.path(&hash);
        let new = !path.exists();
        if new {
            fs::rename(&self.path, &path).map_err(failed)?;
        }
        Ok((
            Item {
                hash,
                size: self.size,
            },
            new,
        ))
    }
}
impl Drop for Writer<'_> {
    fn drop(&mut self) {
        self.file = None;
        let _ = fs::remove_file(&self.path);
    }
}
pub struct Reader {
    file: fs::File,
    key: [u8; 32],
    salt: [u8; 16],
    parts: u64,
    index: u64,
}
impl Reader {
    /// The next part, or nothing after the last one.
    pub fn next(&mut self) -> Result<Option<Vec<u8>>> {
        if self.index >= self.parts {
            return Ok(None);
        }
        let mut buffer = vec![0; PART + TAG];
        let read = fill(&mut self.file, &mut buffer).map_err(failed)?;
        let last = self.index + 1 == self.parts;
        let part = open(&self.key, &self.salt, self.index, last, &buffer[..read])?;
        self.index += 1;
        Ok(Some(part))
    }
}
impl Store {
    pub fn new(root: PathBuf, key: [u8; 32]) -> Self {
        Self {
            root,
            key,
            writing: Mutex::new(()),
        }
    }
    /// The name on the disk does not tell which file it is without the key.
    fn name(&self, hash: &str) -> String {
        let mut digest = Sha256::new();
        digest.update(b"orvim-file-name-v1");
        digest.update(self.key);
        digest.update(hash.as_bytes());
        hex(&digest.finalize())
    }
    fn path(&self, hash: &str) -> PathBuf {
        self.root.join(self.name(hash))
    }
    pub fn has(&self, hash: &str) -> bool {
        valid_hash(hash) && self.path(hash).is_file()
    }
    pub fn writer(&self) -> Result<Writer<'_>> {
        fs::create_dir_all(&self.root).map_err(failed)?;
        let path = self.root.join(format!("{}.partial", uuid::Uuid::new_v4()));
        let mut file = fs::OpenOptions::new()
            .write(true)
            .create_new(true)
            .open(&path)
            .map_err(failed)?;
        let mut salt = [0; 16];
        OsRng.fill_bytes(&mut salt);
        file.write_all(MAGIC)
            .and_then(|()| file.write_all(&salt))
            .map_err(failed)?;
        Ok(Writer {
            store: self,
            path,
            file: Some(file),
            salt,
            index: 0,
            size: 0,
            digest: Sha256::new(),
            held: vec![],
        })
    }
    pub fn add(&self, source: &mut impl Read) -> Result<(Item, bool)> {
        let mut writer = self.writer()?;
        let mut buffer = vec![0; PART];
        loop {
            let read = fill(source, &mut buffer).map_err(failed)?;
            if read == 0 {
                return writer.finish(None);
            }
            writer.write(&buffer[..read])?;
        }
    }
    pub fn reader(&self, hash: &str) -> Result<Reader> {
        if !self.has(hash) {
            return Err("Файла ещё нет на этом устройстве. Откройте Orvim на том, где его добавили, и выполните обмен.".into());
        }
        let mut file = fs::File::open(self.path(hash)).map_err(failed)?;
        let mut head = [0; HEAD as usize];
        file.read_exact(&mut head).map_err(failed)?;
        if &head[..8] != MAGIC {
            return Err("Файл повреждён или записан другим устройством.".into());
        }
        let body = file.metadata().map_err(failed)?.len() - HEAD;
        Ok(Reader {
            file,
            key: self.key,
            salt: head[8..].try_into().unwrap(),
            parts: body.div_ceil((PART + TAG) as u64),
            index: 0,
        })
    }
    /// Copies a file out and checks that it is the same one.
    pub fn copy(&self, hash: &str, target: &mut impl Write) -> Result<u64> {
        let mut reader = self.reader(hash)?;
        let mut digest = Sha256::new();
        let mut size = 0;
        while let Some(part) = reader.next()? {
            digest.update(&part);
            size += part.len() as u64;
            target.write_all(&part).map_err(failed)?;
        }
        if hex(&digest.finalize()) != hash {
            return Err("Файл повреждён.".into());
        }
        Ok(size)
    }
    pub fn remove(&self, hash: &str) -> Result<()> {
        if self.has(hash) {
            fs::remove_file(self.path(hash)).map_err(failed)?;
        }
        Ok(())
    }
    pub fn clear(&self) -> Result<()> {
        if self.root.exists() {
            fs::remove_dir_all(&self.root).map_err(failed)?;
        }
        Ok(())
    }
    /// Removes files that neither the records nor any kept copy need. A copy
    /// made after a file went out of use does not hold it, so the file waits
    /// until every copy is younger than that moment, and at least a month.
    pub fn collect(&self, used: &BTreeSet<String>, oldest_copy: Option<i64>, now: i64) {
        let Ok(entries) = fs::read_dir(&self.root) else {
            return;
        };
        let Ok(_guard) = self.writing.lock() else {
            return;
        };
        let journal = self.root.join("unused.json");
        let before: BTreeMap<String, i64> = fs::read(&journal)
            .ok()
            .and_then(|bytes| serde_json::from_slice(&bytes).ok())
            .unwrap_or_default();
        let used: BTreeSet<String> = used.iter().map(|hash| self.name(hash)).collect();
        let limit = oldest_copy.unwrap_or(i64::MAX).min(now - KEEP_UNUSED);
        let mut unused = BTreeMap::new();
        for entry in entries.flatten() {
            let name = entry.file_name().to_string_lossy().to_string();
            if let Some(stem) = name.strip_suffix(".partial") {
                let old = entry
                    .metadata()
                    .and_then(|data| data.modified())
                    .ok()
                    .and_then(|at| at.elapsed().ok())
                    .is_some_and(|age| age.as_secs() > 24 * 3600);
                if old && uuid::Uuid::parse_str(stem).is_ok() {
                    let _ = fs::remove_file(entry.path());
                }
                continue;
            }
            if !valid_hash(&name) || used.contains(&name) {
                continue;
            }
            let since = before.get(&name).copied().unwrap_or(now);
            if since < limit && fs::remove_file(entry.path()).is_ok() {
                continue;
            }
            unused.insert(name, since);
        }
        if unused != before {
            if let Ok(bytes) = serde_json::to_vec(&unused) {
                let _ = fs::write(journal, bytes);
            }
        }
    }
}

/// Files named by one value: the attachments of an entry or of a draft.
fn attached(value: &Value, found: &mut BTreeSet<String>) {
    for file in value.as_array().into_iter().flatten() {
        if let Some(hash) = file["hash"].as_str().filter(|hash| valid_hash(hash)) {
            found.insert(hash.to_string());
        }
    }
}
pub fn named(data: &Value) -> BTreeSet<String> {
    let mut found = BTreeSet::new();
    for item in data["archiveItems"].as_array().into_iter().flatten() {
        attached(&item["attachments"], &mut found);
    }
    for draft in data["uiPreferences"]["databaseDrafts"]
        .as_object()
        .into_iter()
        .flat_map(|drafts| drafts.values())
    {
        attached(&draft["attachments"], &mut found);
    }
    found
}
/// Files named by a value of the exchange journal.
pub fn named_in_field(field: &str, value: Option<&Value>, found: &mut BTreeSet<String>) {
    if field == "attachments" {
        if let Some(value) = value {
            attached(value, found);
        }
    }
}

static STORE: OnceLock<Store> = OnceLock::new();
pub fn initialize(root: PathBuf) {
    if let Some(key) = crate::encryption::file_key() {
        let _ = STORE.set(Store::new(root, key));
    }
}
pub fn store() -> Result<&'static Store> {
    STORE
        .get()
        .ok_or_else(|| "Хранилище файлов недоступно. Перезапустите Orvim.".into())
}

/// What a copy for another device says about the files behind its records.
#[derive(Clone, Serialize, Deserialize)]
pub struct Contents {
    key: String,
    items: Vec<Item>,
}
impl Contents {
    pub fn count(&self) -> usize {
        self.items.len()
    }
}
fn contents_key(contents: &Contents) -> Result<[u8; 32]> {
    B64.decode(&contents.key)
        .ok()
        .and_then(|key| key.try_into().ok())
        .ok_or_else(|| "Повреждена копия.".into())
}
fn contents_salt(index: usize) -> [u8; 16] {
    let mut salt = [0; 16];
    salt[..8].copy_from_slice(&(index as u64).to_le_bytes());
    salt
}
/// Nothing for records without files: such a copy stays as it always was.
/// A file that never reached this device cannot be copied and is left out.
pub fn contents(store: &Store, hashes: &BTreeSet<String>) -> Result<Option<Contents>> {
    let mut items = vec![];
    for hash in hashes.iter().filter(|hash| store.has(hash)) {
        let body = fs::metadata(store.path(hash)).map_err(failed)?.len() - HEAD;
        items.push(Item {
            hash: hash.clone(),
            size: body - body.div_ceil((PART + TAG) as u64) * TAG as u64,
        });
    }
    if items.is_empty() {
        return Ok(None);
    }
    let mut key = [0; 32];
    OsRng.fill_bytes(&mut key);
    Ok(Some(Contents {
        key: B64.encode(key),
        items,
    }))
}
pub fn write_container(
    store: &Store,
    head: &[u8],
    contents: &Contents,
    target: &mut impl Write,
) -> Result<()> {
    let key = contents_key(contents)?;
    target
        .write_all(head)
        .and_then(|()| target.write_all(MARKER))
        .map_err(failed)?;
    for (place, item) in contents.items.iter().enumerate() {
        let salt = contents_salt(place);
        let mut reader = store.reader(&item.hash)?;
        while let Some(part) = reader.next()? {
            let index = reader.index - 1;
            let sealed = seal(&key, &salt, index, reader.index == reader.parts, &part)?;
            target.write_all(&sealed).map_err(failed)?;
        }
    }
    target.flush().map_err(failed)
}
/// The records of a copy with files behind them; nothing for any other file.
pub fn container_head(source: impl Read) -> Result<Option<Vec<u8>>> {
    let mut source = BufReader::new(source);
    let mut head = vec![];
    source
        .by_ref()
        .take(crate::encryption::LIMIT as u64)
        .read_until(b'\n', &mut head)
        .map_err(failed)?;
    let mut rest = vec![0; MARKER.len() - 1];
    let read = fill(&mut source, &mut rest).map_err(failed)?;
    if head.last() != Some(&b'\n') || rest[..read] != MARKER[1..] {
        return Ok(None);
    }
    head.pop();
    Ok(Some(head))
}
/// Takes the files of a copy into the store. Records are not changed here.
pub fn read_container(store: &Store, source: impl Read, contents: &Contents) -> Result<()> {
    let key = contents_key(contents)?;
    let mut source = BufReader::new(source);
    let mut head = vec![];
    source.read_until(b'\n', &mut head).map_err(failed)?;
    let mut rest = vec![0; MARKER.len() - 1];
    source.read_exact(&mut rest).map_err(failed)?;
    if rest != MARKER[1..] {
        return Err("В копии не хватает файлов. Выберите её заново.".into());
    }
    for (place, item) in contents.items.iter().enumerate() {
        if !valid_hash(&item.hash) || item.size == 0 || item.size > LIMIT {
            return Err("Повреждена копия.".into());
        }
        let salt = contents_salt(place);
        let parts = item.size.div_ceil(PART as u64);
        let known = store.has(&item.hash);
        let mut writer = if known { None } else { Some(store.writer()?) };
        for index in 0..parts {
            let last = index + 1 == parts;
            let length = if last {
                item.size - index * PART as u64
            } else {
                PART as u64
            };
            let mut buffer = vec![0; length as usize + TAG];
            source
                .read_exact(&mut buffer)
                .map_err(|_| "Копия скачана или передана не целиком.")?;
            if let Some(writer) = &mut writer {
                writer.write(&open(&key, &salt, index, last, &buffer)?)?;
            }
        }
        if let Some(writer) = writer {
            writer.finish(Some(&item.hash))?;
        }
    }
    Ok(())
}

/// A copy prepared for writing and the one that was opened last.
#[derive(Default)]
struct Desk {
    export: Option<(String, Vec<u8>, Contents)>,
    opened: Option<String>,
}
static DESK: Mutex<Desk> = Mutex::new(Desk {
    export: None,
    opened: None,
});
/// Keeps a sealed copy until the person has chosen where to write it.
pub fn prepare_export(head: Vec<u8>, contents: Contents) -> Result<String> {
    let token = uuid::Uuid::new_v4().to_string();
    DESK.lock().map_err(|_| "Хранилище занято.")?.export = Some((token.clone(), head, contents));
    Ok(token)
}
/// Files of the copy that has just been decrypted.
pub fn take_opened(app: &tauri::AppHandle, contents: &Value) -> Result<()> {
    if contents.is_null() {
        return Ok(());
    }
    let contents: Contents =
        serde_json::from_value(contents.clone()).map_err(|_| "Повреждена копия.")?;
    let path = DESK
        .lock()
        .map_err(|_| "Хранилище занято.")?
        .opened
        .clone()
        .ok_or("В копии не хватает файлов. Выберите её заново.")?;
    read_container(store()?, source(app, &path)?, &contents)
}
fn chosen(app: &tauri::AppHandle, path: &str) -> Result<tauri_plugin_fs::FilePath> {
    use tauri_plugin_fs::{FilePath, FsExt};
    let path: FilePath = path.parse().map_err(|_| "Файл не выбран.")?;
    // Only what the person picked in the system window.
    let allowed = match &path {
        FilePath::Path(path) => app.fs_scope().is_allowed(path),
        FilePath::Url(url) => cfg!(target_os = "android") && url.scheme() == "content",
    };
    if allowed {
        Ok(path)
    } else {
        Err("Файл не выбран.".into())
    }
}
fn source(app: &tauri::AppHandle, path: &str) -> Result<fs::File> {
    use tauri_plugin_fs::{FsExt, OpenOptions};
    let mut options = OpenOptions::new();
    options.read(true);
    let path = chosen(app, path)?;
    if path.as_path().is_some_and(Path::is_dir) {
        return Err("Папку прикрепить нельзя. Выберите файлы внутри неё.".into());
    }
    app.fs().open(path, options).map_err(|_| {
        "Не удалось открыть файл. Если он в облаке, сначала скачайте его на устройство.".into()
    })
}
fn target(app: &tauri::AppHandle, path: &str) -> Result<fs::File> {
    use tauri_plugin_fs::{FsExt, OpenOptions};
    let mut options = OpenOptions::new();
    // Opened for reading too, a file in a cloud folder may be refused.
    options.read(false).write(true).create(true).truncate(true);
    app.fs()
        .open(chosen(app, path)?, options)
        .map_err(|_| "Не удалось записать файл.".into())
}
fn action(app: &tauri::AppHandle, operation: &str, args: &Value) -> Result<Value> {
    let path = args["path"].as_str().unwrap_or("");
    let hash = args["hash"].as_str().unwrap_or("");
    match operation {
        "add" => {
            let (item, new) = store()?.add(&mut source(app, path)?)?;
            Ok(json!({"hash":item.hash,"size":item.size,"new":new}))
        }
        "save" => {
            let store = store()?;
            // Refused before the chosen place is emptied.
            store.reader(hash)?;
            let mut file = target(app, path)?;
            store.copy(hash, &mut file)?;
            Ok(json!({"saved":true}))
        }
        "openCopy" => {
            let head = container_head(source(app, path)?)?;
            DESK.lock().map_err(|_| "Хранилище занято.")?.opened =
                head.as_ref().map(|_| path.to_string());
            Ok(json!({"content":head
                .map(|head| String::from_utf8(head).map_err(|_| "Повреждена копия."))
                .transpose()?}))
        }
        "writeCopy" => {
            let (token, head, contents) = DESK
                .lock()
                .map_err(|_| "Хранилище занято.")?
                .export
                .take()
                .ok_or("Подготовьте копию заново.")?;
            if args["token"] != token.as_str() {
                return Err("Подготовьте копию заново.".into());
            }
            write_container(store()?, &head, &contents, &mut target(app, path)?)?;
            Ok(json!({"saved":true}))
        }
        _ => Err("Неизвестное действие с файлами.".into()),
    }
}
#[tauri::command]
pub async fn file_action(app: tauri::AppHandle, operation: String, args: Value) -> Result<Value> {
    if operation == "discard" {
        // A file added to a message and never kept in a record.
        let hash = args["hash"].as_str().unwrap_or("").to_string();
        use tauri::Manager;
        return app
            .state::<crate::commands::Database>()
            .run(move |repo| {
                if !named(&repo.load_workspace()?.data).contains(&hash) {
                    store()
                        .and_then(|store| store.remove(&hash))
                        .map_err(crate::domain::Error::Validation)?;
                }
                Ok(json!({"removed":true}))
            })
            .await;
    }
    tauri::async_runtime::spawn_blocking(move || action(&app, &operation, &args))
        .await
        .map_err(|_| "Действие с файлом прервано.".to_string())?
}
/// A file that has no place on the disk, such as a pasted screenshot.
#[tauri::command]
pub async fn file_put(request: tauri::ipc::Request<'_>) -> Result<Value> {
    let bytes = match request.body() {
        tauri::ipc::InvokeBody::Raw(bytes) => bytes.clone(),
        tauri::ipc::InvokeBody::Json(value) => {
            serde_json::from_value(value.clone()).map_err(|_| "Некорректный файл.")?
        }
    };
    tauri::async_runtime::spawn_blocking(move || {
        let (item, new) = store()?.add(&mut bytes.as_slice())?;
        Ok(json!({"hash":item.hash,"size":item.size,"new":new}))
    })
    .await
    .map_err(|_| "Действие с файлом прервано.".to_string())?
}
#[tauri::command]
pub async fn file_read(hash: String) -> Result<tauri::ipc::Response> {
    tauri::async_runtime::spawn_blocking(move || {
        let store = store()?;
        let mut reader = store.reader(&hash)?;
        if reader.parts * PART as u64 > READ_LIMIT {
            return Err("Файл слишком большой для ИИ: можно до 60 МБ.".to_string());
        }
        let mut bytes = vec![];
        while let Some(part) = reader.next()? {
            bytes.extend(part);
        }
        Ok(tauri::ipc::Response::new(bytes))
    })
    .await
    .map_err(|_| "Действие с файлом прервано.".to_string())?
}
/// Once per start: frees the place of files that nothing needs any more.
pub fn tidy(data: &Value, backups: &Path) {
    let Ok(store) = store() else { return };
    let oldest = crate::backups::list(backups)
        .unwrap_or_default()
        .iter()
        .filter_map(|copy| chrono::DateTime::parse_from_rfc3339(copy["at"].as_str()?).ok())
        .map(|at| at.timestamp())
        .min();
    store.collect(&named(data), oldest, chrono::Utc::now().timestamp());
}

#[cfg(test)]
pub(crate) mod tests {
    use super::*;
    pub(crate) fn folder() -> PathBuf {
        std::env::temp_dir().join(format!("orvim-files-{}", uuid::Uuid::new_v4()))
    }
    pub(crate) fn bytes(size: usize) -> Vec<u8> {
        (0..size).map(|i| (i * 31 % 251) as u8).collect()
    }
    #[test]
    fn files_of_any_length_come_back_and_are_kept_once() {
        let root = folder();
        let store = Store::new(root.clone(), [7; 32]);
        for size in [1, 100, PART - 1, PART, PART + 1, 3 * PART] {
            let source = bytes(size);
            let (item, new) = store.add(&mut &source[..]).unwrap();
            assert!(new);
            assert_eq!(item.size, size as u64);
            assert!(!store.add(&mut &source[..]).unwrap().1);
            let mut back = vec![];
            assert_eq!(store.copy(&item.hash, &mut back).unwrap(), size as u64);
            assert!(back == source);
            let raw = fs::read(store.path(&item.hash)).unwrap();
            assert!(size < 100 || !raw.windows(50).any(|w| w == &source[..50]));
            assert!(!store
                .path(&item.hash)
                .to_string_lossy()
                .contains(&item.hash));
        }
        assert_eq!(fs::read_dir(&root).unwrap().count(), 6);
        assert!(store.add(&mut &[][..]).is_err());
        // A cut, changed or foreign file is refused.
        let (item, _) = store.add(&mut &bytes(2 * PART + 5)[..]).unwrap();
        let path = store.path(&item.hash);
        let whole = fs::read(&path).unwrap();
        fs::write(&path, &whole[..HEAD as usize + PART + TAG]).unwrap();
        assert!(store.copy(&item.hash, &mut vec![]).is_err());
        let mut changed = whole.clone();
        changed[HEAD as usize + 9] ^= 1;
        fs::write(&path, changed).unwrap();
        assert!(store.copy(&item.hash, &mut vec![]).is_err());
        assert!(!Store::new(root.clone(), [8; 32]).has(&item.hash));
        assert!(!store.has("../orvim.sqlite3"));
        fs::remove_dir_all(root).unwrap();
    }
    #[test]
    fn unused_files_wait_for_the_copies_that_may_need_them() {
        let root = folder();
        let store = Store::new(root.clone(), [7; 32]);
        let (kept, _) = store.add(&mut &bytes(10)[..]).unwrap();
        let (dropped, _) = store.add(&mut &bytes(20)[..]).unwrap();
        let used = BTreeSet::from([kept.hash.clone()]);
        let (now, day) = (2_000_000_000, 24 * 3600);
        store.collect(&used, Some(now - 5 * day), now);
        store.collect(&used, Some(now - 5 * day), now + 40 * day);
        assert!(store.has(&dropped.hash), "an older copy still names it");
        store.collect(&used, Some(now + day), now + 20 * day);
        assert!(store.has(&dropped.hash), "a month has not passed");
        store.collect(&used, Some(now + day), now + 40 * day);
        assert!(!store.has(&dropped.hash));
        assert!(store.has(&kept.hash));
        // Taken back into use, a file starts its wait anew.
        store.collect(&BTreeSet::new(), None, now + 41 * day);
        store.collect(&used, None, now + 42 * day);
        store.collect(&BTreeSet::new(), None, now + 90 * day);
        assert!(store.has(&kept.hash));
        fs::remove_dir_all(root).unwrap();
    }
    #[test]
    fn a_copy_carries_its_files_to_a_device_with_another_key() {
        let (from, to) = (folder(), folder());
        let source = Store::new(from.clone(), [1; 32]);
        let target = Store::new(to.clone(), [2; 32]);
        let (a, _) = source.add(&mut &bytes(PART * 2)[..]).unwrap();
        let (b, _) = source.add(&mut &bytes(33)[..]).unwrap();
        let data = json!({"archiveItems":[{"attachments":[{"name":"a.pdf","size":a.size,"hash":a.hash},{"name":"old.txt","size":1,"data":"data:;base64,YQ=="}]}],"uiPreferences":{"databaseDrafts":{"new":{"attachments":[{"name":"b","size":33,"hash":b.hash}]}}}});
        let names = named(&data);
        assert_eq!(names.len(), 2);
        let listed = contents(&source, &names).unwrap().unwrap();
        assert!(contents(&source, &BTreeSet::new()).unwrap().is_none());
        let mut copy = vec![];
        write_container(&source, br#"{"format":"x"}"#, &listed, &mut copy).unwrap();
        assert_eq!(
            container_head(&copy[..]).unwrap().unwrap(),
            br#"{"format":"x"}"#
        );
        assert!(container_head(&b"{\n  \"format\": 1\n}"[..])
            .unwrap()
            .is_none());
        assert!(container_head(&b"{}"[..]).unwrap().is_none());
        assert!(read_container(&target, &copy[..copy.len() - 1], &listed).is_err());
        read_container(&target, &copy[..], &listed).unwrap();
        for item in [&a, &b] {
            let (mut left, mut right) = (vec![], vec![]);
            source.copy(&item.hash, &mut left).unwrap();
            target.copy(&item.hash, &mut right).unwrap();
            assert!(left == right);
        }
        fs::remove_dir_all(from).unwrap();
        fs::remove_dir_all(to).unwrap();
    }
}
