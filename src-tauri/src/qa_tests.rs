//! Extra edge-case tests for backups, encryption, the AI export and the
//! assistant validator (deep QA, December 2026).

use crate::{ai_export, ai_export::Language, assistant, backups, encryption};
use serde_json::{json, Value};
use std::io::{Cursor, Read};

const PW: &str = "Пароль-для-теста 42";

fn envelope(bytes: &[u8]) -> Value {
    serde_json::from_slice(bytes).unwrap()
}

#[test]
fn unicode_password_round_trips_and_tampering_is_rejected() {
    let secret = "мысли, задачи, сон 😴".as_bytes();
    let sealed = encryption::seal_with_hint(secret, Some(PW), Some("кот")).unwrap();
    assert!(encryption::is_encrypted(&sealed));
    assert_eq!(&*encryption::unseal(&sealed, Some(PW)).unwrap(), secret);
    // Wrong password, missing password, wrong case.
    assert!(encryption::unseal(&sealed, Some("Пароль-для-теста 43")).is_err());
    assert!(encryption::unseal(&sealed, None).is_err());
    assert!(encryption::unseal(&sealed, Some(&PW.to_uppercase())).is_err());
    let original = envelope(&sealed);
    // Every field of the envelope is bound: changing any one breaks the copy.
    for (field, value) in [
        ("hint", json!(null)),
        ("hint", json!("")),
        ("hint", json!("кот ")),
        ("mode", json!("device")),
        ("mode", json!("plain")),
        ("version", json!(2)),
        ("format", json!("other")),
        ("salt", json!("AAAAAAAAAAAAAAAAAAAAAA==")),
        ("nonce", json!("AAAA")),
        ("ciphertext", json!("AAAA")),
    ] {
        let mut changed = original.clone();
        changed[field] = value.clone();
        if value.is_null() {
            changed.as_object_mut().unwrap().remove(field);
        }
        assert!(
            encryption::unseal(&serde_json::to_vec(&changed).unwrap(), Some(PW)).is_err(),
            "{field} = {value} must not open"
        );
    }
    // A flipped ciphertext byte is detected.
    let mut flipped = original.clone();
    let mut text = flipped["ciphertext"].as_str().unwrap().to_string();
    let last = text.pop().unwrap();
    text.push(if last == 'A' { 'B' } else { 'A' });
    flipped["ciphertext"] = json!(text);
    assert!(encryption::unseal(&serde_json::to_vec(&flipped).unwrap(), Some(PW)).is_err());
    // Adding a hint to a copy made without one does not open either.
    let plain = encryption::seal(secret, Some(PW)).unwrap();
    let mut with_hint = envelope(&plain);
    with_hint["hint"] = json!("подсказка");
    assert!(encryption::unseal(&serde_json::to_vec(&with_hint).unwrap(), Some(PW)).is_err());
    // Garbage, empty and truncated input fail cleanly.
    for bad in [&b""[..], b"{}", b"not json", &sealed[..sealed.len() / 2]] {
        assert!(encryption::unseal(bad, Some(PW)).is_err());
    }
}

#[test]
fn each_copy_uses_fresh_salt_and_nonce() {
    let a = envelope(&encryption::seal(b"same", Some(PW)).unwrap());
    let b = envelope(&encryption::seal(b"same", Some(PW)).unwrap());
    assert_ne!(a["salt"], b["salt"]);
    assert_ne!(a["nonce"], b["nonce"]);
    assert_ne!(a["ciphertext"], b["ciphertext"]);
    // The salt doubles as the fingerprint id on Android: 16..128 chars of base64.
    let salt = a["salt"].as_str().unwrap();
    assert!((16..=128).contains(&salt.len()));
    assert!(salt
        .chars()
        .all(|c| c.is_ascii_alphanumeric() || "+/=_-".contains(c)));
}

#[test]
fn password_length_limits() {
    assert!(encryption::seal(b"x", Some("12345678901")).is_err());
    assert!(encryption::seal(b"x", Some("123456789012")).is_ok());
    assert!(encryption::seal(b"x", Some(&"x".repeat(1025))).is_err());
    // AI export counts characters: 11 Cyrillic letters (22 bytes) are too short.
    assert!(ai_export::archive("t", "абвгдежзийк", None, Language::Russian).is_err());
    assert!(ai_export::archive("t", "абвгдежзийкл", None, Language::Russian).is_ok());
}

#[test]
fn hint_rules() {
    let limit = encryption::HINT_LIMIT;
    assert!(encryption::check_hint(Some(&"ё".repeat(limit)), PW).is_ok());
    assert!(encryption::check_hint(Some(&"ё".repeat(limit + 1)), PW).is_err());
    assert!(encryption::check_hint(Some(&format!("начало {PW} конец")), PW).is_err());
    assert!(encryption::check_hint(Some(&PW.to_uppercase()), PW).is_err());
    assert!(encryption::check_hint(Some("\n\t "), PW).unwrap().is_none());
    assert!(encryption::check_hint(None, PW).unwrap().is_none());
    // Part of the password is allowed: only the whole password is refused.
    assert!(encryption::check_hint(Some("Пароль"), PW)
        .unwrap()
        .is_some());
}

#[test]
fn portable_backup_rejects_foreign_or_broken_content() {
    let wrap = |value: Value| {
        String::from_utf8(encryption::seal(&serde_json::to_vec(&value).unwrap(), Some(PW)).unwrap())
            .unwrap()
    };
    for value in [
        json!({"format":"other","schemaVersion":1,"data":{},"covers":{}}),
        json!({"format":"life-os-backup","schemaVersion":2,"data":{},"covers":{}}),
        json!({"format":"life-os-backup","schemaVersion":1,"data":{},"covers":"x"}),
        json!([1, 2, 3]),
    ] {
        assert!(
            backups::decode_portable(&wrap(value.clone()), PW).is_err(),
            "{value}"
        );
    }
    assert!(backups::decode_portable("{}", PW).is_err());
    assert!(backups::decode_portable("", PW).is_err());
}

#[test]
fn snapshot_names_cannot_escape_the_backup_folder() {
    let root = std::env::temp_dir().join(format!("orvim-qa-names-{}", uuid::Uuid::new_v4()));
    std::fs::create_dir(&root).unwrap();
    for name in [
        "",
        "..",
        "orvim-..",
        "orvim-../x.json",
        "orvim-a/b.json",
        "orvim-a\\b.json",
        "../orvim-a.json",
        "C:\\orvim-a.json",
        "/orvim-a.json",
        "orvim-a.json\0",
        "other.json",
        &format!("orvim-{}.json", "a".repeat(200)),
    ] {
        assert!(
            !backups::valid_name(name) || backups::selected(&root, name).is_err(),
            "{name:?} must be rejected"
        );
    }
    // Listing ignores foreign files and missing folders do not fail.
    std::fs::write(root.join("notes.txt"), "x").unwrap();
    std::fs::create_dir(root.join("orvim-dir.json")).unwrap();
    assert!(backups::list(&root).unwrap().is_empty());
    assert!(backups::list(&root.join("missing")).unwrap().is_empty());
    std::fs::remove_dir_all(root).unwrap();
}

fn export_sample() -> Value {
    json!({
        "tasks": [
            {"id":1,"title":"В периоде","context":"Работа","date":"2026-11-10","done":false},
            {"id":2,"title":"До периода","context":"Работа","date":"2026-10-31","done":false},
            {"id":3,"title":"После периода","context":"Работа","date":"2026-12-01","done":false},
            {"id":4,"title":"Без даты","context":"Работа","date":"","done":false},
            {"id":5,"title":"Системная","system":"x","date":"2026-11-10"},
            {"id":6,"title":"Длинная","body":"слово ".repeat(1000),"date":"2026-11-11"}
        ],
        "financeLogs": [{"id":7,"date":"2026-11-12","amount":500,"currency":"KZT","accountKey":"kaspi-secret","toAccountKey":"other","note":"обед"}],
        "thoughts": [{"id":8,"title":"Фото","body":"data:image/png;base64,AAAA","image":"data:image/jpeg;base64,BBBB","date":"2026-11-13","nested":{"photo":"data:image/png;base64,CCCC"},"list":[{"src":"data:image/png;base64,DDDD"}]}],
        "settings": {"apiKey":"sk-secret"},
        "connections": [{"token":"secret-token"}]
    })
}

#[test]
fn ai_export_respects_period_and_leaks_nothing_private() {
    let (text, total) = ai_export::markdown(
        &export_sample(),
        Some("2026-11-01"),
        Some("2026-11-30"),
        "2026-12-17 10:00",
        Language::Russian,
    );
    assert!(text.contains("В периоде") && text.contains("Без даты"));
    assert!(!text.contains("До периода") && !text.contains("После периода"));
    assert!(!text.contains("Системная"), "system rows are skipped");
    for secret in [
        "data:",
        "kaspi-secret",
        "sk-secret",
        "secret-token",
        "AAAA",
        "BBBB",
        "CCCC",
        "DDDD",
    ] {
        assert!(!text.contains(secret), "{secret} leaked");
    }
    // Long text is cut to the limit, and the count matches the rows.
    let long = text.lines().find(|l| l.contains("Длинная")).unwrap();
    assert!(long.chars().count() < 2200 && long.ends_with('…'));
    let rows = text
        .lines()
        .filter(|l| l.starts_with("- 20") || l.starts_with("- без даты"))
        .count();
    assert_eq!(rows, total);
    // Inclusive bounds on both ends.
    let (edge, _) = ai_export::markdown(
        &export_sample(),
        Some("2026-11-10"),
        Some("2026-11-10"),
        "x",
        Language::Russian,
    );
    assert!(edge.contains("В периоде") && !edge.contains("Длинная"));
    // Empty data still gives a valid document.
    let (empty, none) = ai_export::markdown(&json!({}), None, None, "x", Language::Russian);
    assert_eq!(none, 0);
    assert!(empty.contains("Записей за период нет"));
    // Odd shapes do not panic.
    for data in [
        json!(null),
        json!([]),
        json!({"tasks":"x"}),
        json!({"tasks":[1,null,"x",[]]}),
    ] {
        let _ = ai_export::markdown(&data, None, None, "x", Language::Russian);
    }
}

#[test]
fn ai_export_archive_round_trips_unicode_and_large_text() {
    let text = "Запись 😴\n".repeat(50_000);
    let bytes = ai_export::archive(&text, PW, Some("подсказка"), Language::Russian).unwrap();
    let mut zip = zip::ZipArchive::new(Cursor::new(bytes)).unwrap();
    assert_eq!(zip.len(), 1);
    let mut out = String::new();
    zip.by_name_decrypt(ai_export::FILE_NAME, PW.as_bytes())
        .unwrap()
        .read_to_string(&mut out)
        .unwrap();
    assert_eq!(out, text);
}

/// Tiny deterministic generator, so the fuzz loop needs no extra crates.
struct Rng(u64);
impl Rng {
    fn next(&mut self) -> u64 {
        self.0 ^= self.0 << 13;
        self.0 ^= self.0 >> 7;
        self.0 ^= self.0 << 17;
        self.0
    }
    fn pick<'a>(&mut self, items: &[&'a str]) -> &'a str {
        items[(self.next() % items.len() as u64) as usize]
    }
    fn value(&mut self, depth: u32) -> Value {
        match self.next() % if depth > 2 { 6 } else { 8 } {
            0 => json!(null),
            1 => json!(self.next().is_multiple_of(2)),
            2 => json!((self.next() % 100_000) as i64 - 50_000),
            3 => json!(self.pick(&[
                "",
                "2026-11-10",
                "2026-02-30",
                "25:00",
                "10:00",
                "sun",
                "ok",
                "📅",
                "x".repeat(300).as_str()
            ])),
            4 => json!(f64::from((self.next() % 1000) as u32) / 7.0),
            5 => json!(self.pick(&[
                "tasks",
                "events",
                "foodLogs",
                "sleepLogs",
                "upsert",
                "delete"
            ])),
            6 => Value::Array(
                (0..self.next() % 4)
                    .map(|_| self.value(depth + 1))
                    .collect(),
            ),
            _ => {
                let mut map = serde_json::Map::new();
                for _ in 0..self.next() % 6 {
                    let key = self.pick(&[
                        "operation",
                        "collection",
                        "id",
                        "data",
                        "title",
                        "date",
                        "start",
                        "end",
                        "done",
                        "calories",
                        "ml",
                        "hours",
                        "context",
                        "tone",
                        "x",
                    ]);
                    map.insert(key.into(), self.value(depth + 1));
                }
                Value::Object(map)
            }
        }
    }
}

#[test]
fn assistant_validator_never_panics_on_random_input() {
    let root = std::env::temp_dir().join(format!("orvim-qa-fuzz-{}", uuid::Uuid::new_v4()));
    std::fs::create_dir(&root).unwrap();
    let mut repo =
        crate::storage::Repository::open_with_backups(&root.join("w.sqlite3"), &root.join("c"))
            .unwrap();
    let document = repo.load_workspace().unwrap();
    let mut rng = Rng(0x9E37_79B9_7F4A_7C15);
    let (mut accepted, mut deletes) = (0, 0);
    for _ in 0..20_000 {
        let mut change = rng.value(0);
        // Bias half of the cases toward a well-formed envelope with random data.
        if rng.next().is_multiple_of(2) {
            let data = rng.value(1);
            change = json!([{
                "operation": rng.pick(&["upsert", "delete", "drop"]),
                "collection": rng.pick(&["tasks", "events", "foodLogs", "sleepLogs", "waterLogs", "projects", "settings"]),
                "id": rng.value(2),
                "data": if rng.next().is_multiple_of(2) { json!(data.to_string()) } else { data },
            }]);
        }
        // The app always validates against the live document, as commands.rs does.
        let without = assistant::validate(&change, None).is_ok();
        let with = assistant::validate(&change, Some(&document)).is_ok();
        let has_delete = change
            .as_array()
            .is_some_and(|items| items.iter().any(|c| c["operation"] == "delete"));
        if with && has_delete {
            deletes += 1;
        }
        if with && !without {
            panic!("the document must never widen what is accepted: {change}");
        }
        if with && change.as_array().is_some_and(|a| !a.is_empty()) {
            accepted += 1;
        }
        let _ = assistant::parse_answer(&change.to_string());
    }
    // The fresh document has no records, so no random delete may pass.
    assert_eq!(deletes, 0);
    // Random data almost never forms a complete, valid record.
    assert!(accepted < 200, "accepted {accepted}");
    for text in [
        "",
        "{",
        "```json\n{}\n```",
        "null",
        "[]",
        "{\"message\":1}",
        &"{".repeat(10_000),
    ] {
        let _ = assistant::parse_answer(text);
    }
    drop(repo);
    std::fs::remove_dir_all(root).unwrap();
}

#[test]
fn assistant_rejects_unknown_collections_and_operations() {
    let change = |operation: &str, collection: &str, data: Value| json!([{"operation":operation,"collection":collection,"id":null,"data":data.to_string()}]);
    let task = json!({"title":"x","context":"Задачи без проекта","date":"","done":false});
    assert!(assistant::validate(&change("upsert", "tasks", task.clone()), None).is_ok());
    for (operation, collection) in [
        ("upsert", "settings"),
        ("upsert", "uiPreferences"),
        ("upsert", "connections"),
        ("drop", "tasks"),
        ("UPSERT", "tasks"),
    ] {
        assert!(
            assistant::validate(&change(operation, collection, task.clone()), None).is_err(),
            "{operation} {collection}"
        );
    }
    // Extra unknown fields and wrong types are refused.
    let mut extra = task.clone();
    extra["apiKey"] = json!("sk");
    assert!(assistant::validate(&change("upsert", "tasks", extra), None).is_err());
    let mut wrong = task;
    wrong["done"] = json!("yes");
    assert!(assistant::validate(&change("upsert", "tasks", wrong), None).is_err());
    // Impossible dates and times.
    for date in ["2026-02-30", "2026-13-01", "26-11-10", "2026-11-10T00:00"] {
        let data = json!({"title":"x","context":"Задачи без проекта","date":date,"done":false});
        assert!(
            assistant::validate(&change("upsert", "tasks", data), None).is_err(),
            "{date}"
        );
    }
}
