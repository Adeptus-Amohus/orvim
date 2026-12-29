use super::*;
use model::numeric_id;
use std::net::TcpStream;

#[test]
fn rejected_remote_record_and_edit_are_durable_and_not_sent_back() {
    let (mut a, mut b, mut hub) = (Client::default(), Client::default(), Hub::default());
    let original = roundtrip(&mut a, &mut hub, &document("Маршрут"));
    let local = roundtrip(&mut b, &mut hub, &original);
    let mut changed = original.clone();
    changed.data["tasks"][0]["title"] = json!("Изменено на ПК");
    changed.data["thoughts"] = json!([{"id":4,"title":"Новая мысль","body":"Содержание","context":"Личное","date":"2026-10-07"}]);
    roundtrip(&mut a, &mut hub, &changed);
    let (_, token) = b.stage(hub.clone(), &local).unwrap();
    let keys = hub
        .entities
        .values()
        .filter(|e| e.collection == "tasks" || e.collection == "thoughts")
        .map(|e| format!("{}/{}", e.collection, e.uid))
        .collect::<Vec<_>>();
    let (retained, token) = b.review(&token, &keys, &local).unwrap();
    b.acknowledge(&token).unwrap();
    assert_eq!(retained.data["tasks"][0]["title"], "Маршрут");
    assert!(retained.data["thoughts"].as_array().unwrap().is_empty());
    let bytes = serde_json::to_vec(&b).unwrap();
    let mut b: Client = serde_json::from_slice(&bytes).unwrap();
    assert!(
        b.export(&retained).unwrap().is_empty(),
        "rejection must not be an outgoing operation"
    );
    let repeated = roundtrip(&mut b, &mut hub, &retained);
    assert_eq!(repeated.data["tasks"], retained.data["tasks"]);
    assert!(repeated.data["thoughts"].as_array().unwrap().is_empty());
    assert_eq!(
        hub.document(&local).unwrap().data["tasks"][0]["title"],
        "Изменено на ПК"
    );
}

pub(super) fn document(title: &str) -> WorkspaceDocument {
    let mut doc = seed();
    doc.data["tasks"] = json!([{ "id":1,"title":title,"description":"","context":"Поездка","date":"2026-10-07","done":false }]);
    doc.data["projects"] = json!([{ "id":2,"name":"Поездка","description":"","tone":"sun" }]);
    doc.data["archiveCategories"] = json!(["Книги"]);
    doc.data["connectionSettings"] = json!({"aiProvider":"openai","aiModel":"local-only"});
    doc.data["palette"] = json!("sun");
    doc
}
#[test]
fn duplicate_names_and_repeat_markers_keep_records_links_and_stable_identities() {
    let (mut client, mut hub) = (Client::default(), Hub::default());
    let mut original = document("Первая задача");
    original.data["projects"]
        .as_array_mut()
        .unwrap()
        .push(json!({
            "id":3,"name":"Поездка","description":"Второй проект","tone":"sun"
        }));
    original.data["tasks"][0]["projectId"] = json!(2);
    original.data["tasks"][0]["repeatInstanceKey"] = json!("repeat:2026-10-07");
    original.data["tasks"].as_array_mut().unwrap().push(json!({
        "id":4,"title":"Вторая задача","context":"Поездка","projectId":3,
        "date":"2026-10-07","done":false,"repeatInstanceKey":"repeat:2026-10-07"
    }));
    let patches = client.export(&original).unwrap();
    let bytes = serde_json::to_vec(&client).unwrap();
    let mut client: Client = serde_json::from_slice(&bytes).unwrap();
    assert_eq!(
        serde_json::to_value(client.export(&original).unwrap()).unwrap(),
        serde_json::to_value(patches).unwrap()
    );
    let merged = roundtrip(&mut client, &mut hub, &original);
    for collection in ["tasks", "projects"] {
        let rows = merged.data[collection].as_array().unwrap();
        assert_eq!(rows.len(), 2);
        assert_ne!(rows[0]["_syncId"], rows[1]["_syncId"]);
        assert_ne!(rows[0]["id"], rows[1]["id"]);
    }
    let tasks = merged.data["tasks"].as_array().unwrap();
    assert_ne!(tasks[0]["projectId"], tasks[1]["projectId"]);
    for task in tasks {
        assert!(merged.data["projects"]
            .as_array()
            .unwrap()
            .iter()
            .any(|p| p["id"] == task["projectId"]));
    }
    let repeated = roundtrip(&mut client, &mut hub, &merged);
    assert_eq!(repeated.data["tasks"], merged.data["tasks"]);
    assert!(client.export(&repeated).unwrap().is_empty());
}
#[test]
fn stale_alias_cannot_replace_canonical_identity_even_when_it_comes_first() {
    let (mut client, mut hub) = (Client::default(), Hub::default());
    let original = roundtrip(&mut client, &mut hub, &document("Оригинал"));
    let uid = original.data["tasks"][0]["_syncId"]
        .as_str()
        .unwrap()
        .to_owned();
    let mut changed = original.clone();
    changed.data["tasks"].as_array_mut().unwrap().insert(
        0,
        json!({
            "id":8,"title":"Отдельная задача","context":"Поездка","date":"2026-10-07","done":false
        }),
    );
    client.aliases.insert("tasks/8".into(), uid.clone());
    let merged = roundtrip(&mut client, &mut hub, &changed);
    let rows = merged.data["tasks"].as_array().unwrap();
    assert_eq!(rows.len(), 2);
    assert_eq!(
        rows.iter().find(|t| t["title"] == "Оригинал").unwrap()["_syncId"],
        uid
    );
    assert_ne!(
        rows.iter()
            .find(|t| t["title"] == "Отдельная задача")
            .unwrap()["_syncId"],
        uid
    );
    assert!(client.export(&merged).unwrap().is_empty());
}
#[test]
fn editing_context_moves_imported_task_even_with_stale_project_id() {
    let (mut client, mut hub) = (Client::default(), Hub::default());
    let mut original = document("Перенос");
    original.data["projects"]
        .as_array_mut()
        .unwrap()
        .push(json!({
            "id":3,"name":"Новый проект","description":"","tone":"sun"
        }));
    original.data["tasks"][0]["projectId"] = json!(2);
    let mut local = roundtrip(&mut client, &mut hub, &original);
    local.data["tasks"][0]["context"] = json!("Новый проект");
    let merged = roundtrip(&mut client, &mut hub, &local);
    assert_eq!(merged.data["tasks"][0]["context"], "Новый проект");
}
#[test]
fn review_both_creates_one_stable_copy_then_repeats_without_duplicates() {
    let (mut a, mut b, mut hub) = (Client::default(), Client::default(), Hub::default());
    let original = roundtrip(&mut a, &mut hub, &document("Локальная версия"));
    let local = roundtrip(&mut b, &mut hub, &original);
    let mut remote = original;
    remote.data["tasks"][0]["title"] = json!("Другая версия");
    roundtrip(&mut a, &mut hub, &remote);
    let (_, receipt) = b.stage(hub.clone(), &local).unwrap();
    let key = format!(
        "tasks/{}",
        local.data["tasks"][0]["_syncId"].as_str().unwrap()
    );
    assert!(b
        .review_with_both(
            &receipt,
            std::slice::from_ref(&key),
            std::slice::from_ref(&key),
            &local
        )
        .is_err());
    let (both, token) = b.review_with_both(&receipt, &[], &[key], &local).unwrap();
    assert_eq!(both.data["tasks"].as_array().unwrap().len(), 2);
    let rows = both.data["tasks"].as_array().unwrap();
    assert_ne!(rows[0]["id"], rows[1]["id"]);
    assert_ne!(rows[0]["_syncId"], rows[1]["_syncId"]);
    assert!(rows.iter().any(|r| r["title"] == "Локальная версия"));
    assert!(rows.iter().any(|r| r["title"] == "Другая версия"));
    b.acknowledge(&token).unwrap();
    let again = roundtrip(&mut b, &mut hub, &both);
    assert_eq!(again.data["tasks"].as_array().unwrap().len(), 2);
    let repeated = roundtrip(&mut b, &mut hub, &again);
    assert_eq!(again.data["tasks"], repeated.data["tasks"]);
    assert!(b.export(&repeated).unwrap().is_empty());
}
#[test]
fn local_assistant_selection_follows_records_when_numeric_ids_are_canonicalized() {
    let (mut client, mut hub) = (Client::default(), Hub::default());
    let mut original = document("Для контекста");
    original.data["uiPreferences"] = json!({"aiSelection":{"tasks":[1],"projectTasks":[2]},"aiContextPresets":[{"id":"test","name":"Набор","selection":{"tasks":[1]}}]});
    let changed = roundtrip(&mut client, &mut hub, &original);
    assert_eq!(
        changed.data["uiPreferences"]["aiSelection"]["tasks"][0],
        changed.data["tasks"][0]["_syncId"]
    );
    assert_eq!(
        changed.data["uiPreferences"]["aiSelection"]["projectTasks"][0],
        changed.data["projects"][0]["_syncId"]
    );
    assert_eq!(
        changed.data["uiPreferences"]["aiContextPresets"][0]["selection"]["tasks"][0],
        changed.data["tasks"][0]["_syncId"]
    );
    assert!(!serde_json::to_string(&hub)
        .unwrap()
        .contains("aiContextPresets"));
}
fn roundtrip(client: &mut Client, hub: &mut Hub, doc: &WorkspaceDocument) -> WorkspaceDocument {
    hub.merge(&client.export(doc).unwrap(), &client.device)
        .unwrap();
    let (merged, receipt) = client.stage(hub.clone(), doc).unwrap();
    client.acknowledge(&receipt).unwrap();
    merged
}
#[test]
fn union_preserves_ids_links_settings_and_cover() {
    let (mut a, mut b, mut hub) = (Client::default(), Client::default(), Hub::default());
    let mut da = document("Маршрут");
    da.data["archiveItems"] = json!([{"id":3,"name":"Книга","category":"Книги","date":"2026-10-07","rating":4.5,"review":""}]);
    da.covers
        .push((3, "data:image/png;base64,iVBORw0KGgo=".into()));
    da.data["tasks"][0]["materialIds"] = json!([3]);
    roundtrip(&mut a, &mut hub, &da);
    let mut db = document("Билеты");
    db.data["palette"] = json!("winter");
    let merged = roundtrip(&mut b, &mut hub, &db);
    assert_eq!(merged.data["tasks"].as_array().unwrap().len(), 2);
    assert_eq!(merged.data["projects"].as_array().unwrap().len(), 1);
    assert_ne!(merged.data["tasks"][0]["id"], merged.data["tasks"][1]["id"]);
    let linked = merged.data["tasks"]
        .as_array()
        .unwrap()
        .iter()
        .find(|t| t["title"] == "Маршрут")
        .unwrap();
    assert_eq!(
        linked["materialIds"][0],
        merged.data["archiveItems"][0]["id"]
    );
    assert_eq!(
        merged.covers[0].0,
        merged.data["archiveItems"][0]["id"].as_i64().unwrap()
    );
    assert_eq!(merged.data["palette"], "winter");
    assert!(!serde_json::to_string(&hub).unwrap().contains("local-only"));
}
#[test]
fn identical_backup_deduplicates_and_retries_are_idempotent() {
    let (mut a, mut b, mut hub) = (Client::default(), Client::default(), Hub::default());
    let da = document("Маршрут");
    let patches = a.export(&da).unwrap();
    assert_eq!(
        serde_json::to_value(&patches).unwrap(),
        serde_json::to_value(a.export(&da).unwrap()).unwrap()
    );
    hub.merge(&patches, &a.device).unwrap();
    let generation = hub.generation;
    assert!(!hub.merge(&patches, &a.device).unwrap());
    assert_eq!(hub.generation, generation);
    let db = roundtrip(&mut b, &mut hub, &da);
    assert_eq!(db.data["tasks"].as_array().unwrap().len(), 1);
}
#[test]
fn independent_fields_merge_same_field_conflicts_keep_both() {
    let (mut a, mut b, mut hub) = (Client::default(), Client::default(), Hub::default());
    let da = roundtrip(&mut a, &mut hub, &document("Маршрут"));
    let db = roundtrip(&mut b, &mut hub, &da);
    let mut da = roundtrip(&mut a, &mut hub, &da);
    let mut db = db;
    da.data["tasks"][0]["title"] = json!("Новый маршрут");
    db.data["tasks"][0]["description"] = json!("Телефон: подробности");
    roundtrip(&mut a, &mut hub, &da);
    let db = roundtrip(&mut b, &mut hub, &db);
    assert_eq!(db.data["tasks"][0]["title"], "Новый маршрут");
    assert_eq!(db.data["tasks"][0]["description"], "Телефон: подробности");
    assert!(hub.conflicts.is_empty());
    let mut da = roundtrip(&mut a, &mut hub, &da);
    let mut db = db;
    da.data["tasks"][0]["title"] = json!("ПК");
    db.data["tasks"][0]["title"] = json!("Телефон");
    roundtrip(&mut a, &mut hub, &da);
    roundtrip(&mut b, &mut hub, &db);
    let conflict = hub.conflicts.iter().find(|c| c.field == "title").unwrap();
    assert!([conflict.kept.clone(), conflict.alternative.clone()].contains(&Some(json!("ПК"))));
    assert!([conflict.kept.clone(), conflict.alternative.clone()].contains(&Some(json!("Телефон"))));
}
#[test]
fn one_answer_keeps_every_shown_value_but_not_a_removal() {
    let (mut a, mut b, mut hub) = (Client::default(), Client::default(), Hub::default());
    let mut first = document("Первая");
    for (id, title) in [(9001, "Вторая"), (9002, "Третья")] {
        let mut task = first.data["tasks"][0].clone();
        task["id"] = json!(id);
        task["title"] = json!(title);
        first.data["tasks"].as_array_mut().unwrap().push(task);
    }
    let mut da = roundtrip(&mut a, &mut hub, &first);
    let mut db = roundtrip(&mut b, &mut hub, &da);
    da.data["tasks"][0]["title"] = json!("ПК 1");
    da.data["tasks"][1]["title"] = json!("ПК 2");
    da.data["tasks"].as_array_mut().unwrap().remove(2);
    for n in 0..3 {
        db.data["tasks"][n]["title"] = json!(format!("Телефон {n}"));
    }
    roundtrip(&mut a, &mut hub, &da);
    roundtrip(&mut b, &mut hub, &db);
    let titles = |hub: &Hub| {
        hub.document(&seed()).unwrap().data["tasks"]
            .as_array()
            .unwrap()
            .iter()
            .map(|t| t["title"].clone())
            .collect::<Vec<_>>()
    };
    let shown = titles(&hub);
    let open = |hub: &Hub| {
        hub.conflicts
            .iter()
            .filter(|c| !c.resolved)
            .map(|c| c.field.clone())
            .collect::<Vec<_>>()
    };
    assert!(open(&hub).iter().filter(|f| *f == "title").count() >= 2);
    assert!(open(&hub).contains(&"_deleted".to_owned()));
    let folder = std::env::temp_dir().join(format!("life-lan-{}", Uuid::new_v4()));
    std::fs::create_dir_all(&folder).unwrap();
    let path = folder.join("hub.json");
    apply_hub(&path, &mut hub, &[], &a.device, Some(("*".into(), false))).unwrap();
    assert_eq!(titles(&hub), shown);
    assert_eq!(open(&hub), ["_deleted"]);
    // Nothing is left for one answer, and "take every other one" is not a thing.
    assert!(apply_hub(&path, &mut hub, &[], &a.device, Some(("*".into(), false))).is_err());
    assert!(apply_hub(&path, &mut hub, &[], &a.device, Some(("*".into(), true))).is_err());
    std::fs::remove_dir_all(folder).unwrap();
}
#[test]
fn delete_edit_conflict_restores_preserved_contents_in_both_orders() {
    for deleting_first in [true, false] {
        let (mut a, mut b, mut hub) = (Client::default(), Client::default(), Hub::default());
        let mut da = roundtrip(&mut a, &mut hub, &document("Маршрут"));
        let mut db = roundtrip(&mut b, &mut hub, &da);
        da.data["tasks"] = json!([]);
        db.data["tasks"][0]["title"] = json!("Изменено без сети");
        if deleting_first {
            roundtrip(&mut a, &mut hub, &da);
            roundtrip(&mut b, &mut hub, &db);
        } else {
            roundtrip(&mut b, &mut hub, &db);
            roundtrip(&mut a, &mut hub, &da);
        }
        assert!(hub.document(&da).unwrap().data["tasks"]
            .as_array()
            .unwrap()
            .is_empty());
        let conflict = hub
            .conflicts
            .iter()
            .find(|c| c.field == "_deleted")
            .unwrap()
            .clone();
        let folder = std::env::temp_dir().join(format!("life-lan-{}", Uuid::new_v4()));
        std::fs::create_dir_all(&folder).unwrap();
        apply_hub(
            &folder.join("hub.sqlite3"),
            &mut hub,
            &[],
            &a.device,
            Some((conflict.id, true)),
        )
        .unwrap();
        assert_eq!(
            hub.document(&da).unwrap().data["tasks"][0]["title"],
            "Изменено без сети"
        );
        std::fs::remove_dir_all(folder).unwrap();
    }
}
#[test]
fn deletion_without_edit_propagates_without_resurrection() {
    let (mut a, mut b, mut hub) = (Client::default(), Client::default(), Hub::default());
    let mut da = roundtrip(&mut a, &mut hub, &document("Маршрут"));
    let db = roundtrip(&mut b, &mut hub, &da);
    da.data["tasks"] = json!([]);
    roundtrip(&mut a, &mut hub, &da);
    let db = roundtrip(&mut b, &mut hub, &db);
    assert!(db.data["tasks"].as_array().unwrap().is_empty());
    assert!(hub.conflicts.is_empty());
    roundtrip(&mut b, &mut hub, &db);
    assert!(hub.document(&db).unwrap().data["tasks"]
        .as_array()
        .unwrap()
        .is_empty());
}
#[test]
fn unsent_creation_can_be_deleted_and_user_revert_survives_failed_ack() {
    let (mut a, mut hub) = (Client::default(), Hub::default());
    let mut doc = document("Маршрут");
    a.export(&doc).unwrap();
    doc.data["tasks"] = json!([]);
    let doc = roundtrip(&mut a, &mut hub, &doc);
    assert!(doc.data["tasks"].as_array().unwrap().is_empty());
    let mut doc = document("Исходное");
    let mut a = Client::default();
    let mut hub = Hub::default();
    doc = roundtrip(&mut a, &mut hub, &doc);
    doc.data["tasks"][0]["title"] = json!("Изменено");
    hub.merge(&a.export(&doc).unwrap(), &a.device).unwrap();
    a.stage(hub.clone(), &doc).unwrap();
    doc.data["tasks"][0]["title"] = json!("Исходное");
    let doc = roundtrip(&mut a, &mut hub, &doc);
    assert_eq!(doc.data["tasks"][0]["title"], "Исходное");
}
#[test]
fn stale_receipt_rejected_and_clone_gets_distinct_identity() {
    let (mut a, mut hub) = (Client::default(), Hub::default());
    let doc = document("Маршрут");
    hub.merge(&a.export(&doc).unwrap(), &a.device).unwrap();
    let (_, receipt) = a.stage(hub.clone(), &doc).unwrap();
    assert!(a.acknowledge("wrong").is_err());
    a.acknowledge(&receipt).unwrap();
    let mut doc = hub.document(&doc).unwrap();
    let mut copy = doc.data["tasks"][0].clone();
    copy["id"] = json!(copy["id"].as_i64().unwrap() + 1);
    doc.data["tasks"].as_array_mut().unwrap().push(copy);
    let doc = roundtrip(&mut a, &mut hub, &doc);
    assert_eq!(doc.data["tasks"].as_array().unwrap().len(), 2);
}
#[test]
fn ten_thousand_tasks_incremental_change_and_restart() {
    let (mut a, mut hub) = (Client::default(), Hub::default());
    let mut doc = document("Маршрут");
    doc.data["tasks"]=json!((1..=10000).map(|i|json!({"id":i,"title":format!("Task {i}"),"context":"Поездка","date":"2026-10-07","done":false})).collect::<Vec<_>>());
    let mut doc = roundtrip(&mut a, &mut hub, &doc);
    assert!(a.export(&doc).unwrap().is_empty());
    doc.data["tasks"][9999]["done"] = json!(true);
    let changes = a.export(&doc).unwrap();
    assert_eq!(changes.len(), 1);
    let saved = serde_json::to_string(&a).unwrap();
    let mut a: Client = serde_json::from_str(&saved).unwrap();
    roundtrip(&mut a, &mut hub, &doc);
    assert!(a.export(&hub.document(&doc).unwrap()).unwrap().is_empty());
    assert!(numeric_id("test") < (1i64 << 53));
}
#[test]
fn reject_public_addresses_and_invalid_patches() {
    for raw in [
        "8.8.8.8",
        "example.com",
        "https://192.168.1.1",
        "192.168.1.2:0",
        "[::1]:123",
    ] {
        assert!(wire::address(raw).is_err());
    }
    assert!(wire::address("192.168.1.12").is_ok());
    let (mut a, mut hub) = (Client::default(), Hub::default());
    let mut changes = a.export(&document("Маршрут")).unwrap();
    changes[0].field = "__proto__".into();
    assert!(hub.merge(&changes, &a.device).is_err());
}
#[test]
fn encrypted_payload_detects_tampering_and_wrong_direction() {
    let key = B64.encode(XChaCha20Poly1305::generate_key(&mut OsRng));
    let value = json!({"private":"data"});
    let envelope = wire::seal(&key, "request", &value).unwrap();
    let second = wire::seal(&key, "request", &value).unwrap();
    assert_ne!(envelope["nonce"], second["nonce"]);
    let wrong_key = B64.encode(XChaCha20Poly1305::generate_key(&mut OsRng));
    assert!(wire::unseal::<Value>(&wrong_key, "request", envelope.clone()).is_err());
    let encoded = serde_json::to_vec(&envelope).unwrap();
    assert!(!String::from_utf8_lossy(&encoded).contains("private"));
    assert_eq!(
        wire::unseal::<Value>(&key, "request", envelope.clone()).unwrap(),
        value
    );
    assert!(wire::unseal::<Value>(&key, "response", envelope.clone()).is_err());
    let mut altered = envelope;
    altered["ciphertext"] = json!("AAAA");
    assert!(wire::unseal::<Value>(&key, "request", altered).is_err());
}
#[test]
fn actual_tcp_pair_sync_revoke_and_single_use_code() {
    let listener = TcpListener::bind("127.0.0.1:0").unwrap();
    let address = listener.local_addr().unwrap();
    listener.set_nonblocking(true).unwrap();
    let profile = HostProfile::default();
    let stop = Arc::new(AtomicBool::new(false));
    let data = Arc::new(Mutex::new(HostData {
        profile,
        code: Some("12345678".into()),
        expires: now() + 300000,
        attempts: 0,
        hub: Hub::default(),
    }));
    let folder = std::env::temp_dir().join(format!("life-lan-tcp-{}", Uuid::new_v4()));
    std::fs::create_dir_all(&folder).unwrap();
    spawn_server(
        listener,
        data.clone(),
        stop.clone(),
        folder.join("hub.sqlite3"),
        Arc::new(|_| Ok(())),
        test_files,
    );
    assert!(wire::pair_client(address, "87654321", "Bad").is_err());
    let peer = wire::pair_client(address, "12345678", "Phone").unwrap();
    assert!(wire::pair_client(address, "12345678", "Second").is_err());
    let mut client = Client {
        device: peer.peer.id.clone(),
        ..Client::default()
    };
    let doc = document("Телефон");
    let patches = client.export(&doc).unwrap();
    let result = wire::exchange(&peer, &client.device, 0, patches, None).unwrap();
    let received = result.hub.unwrap();
    assert_eq!(
        received.document(&doc).unwrap().data["tasks"][0]["title"],
        "Телефон"
    );
    let restored: Hub = store(&folder.join("hub.sqlite3"), "hub").unwrap();
    assert_eq!(restored.generation, received.generation);
    let (doc, receipt) = client.stage(received, &doc).unwrap();
    client.acknowledge(&receipt).unwrap();
    let patches = client.export(&doc).unwrap();
    let result = wire::exchange(&peer, &client.device, client.generation, patches, None).unwrap();
    assert!(result.hub.is_none());
    // Even a previously valid encrypted request cannot be replayed on a new socket.
    let hello = json!({"protocol":PROTOCOL,"operation":"sync","peer":peer.peer.id});
    let mut first = wire::connect(address).unwrap();
    wire::write(&mut first, &hello).unwrap();
    let challenge = wire::read_small(&mut first).unwrap()["challenge"]
        .as_str()
        .unwrap()
        .to_owned();
    let request = wire::Request {
        challenge: challenge.clone(),
        device: client.device.clone(),
        generation: client.generation,
        patches: vec![],
        resolve: None,
    };
    let encrypted = wire::seal(
        &peer.peer.key,
        &format!("LifeOS LAN request v1 {}", peer.peer.id),
        &request,
    )
    .unwrap();
    wire::write(&mut first, &encrypted).unwrap();
    wire::read(&mut first).unwrap();
    let generation = data.lock().unwrap().hub.generation;
    let mut second = wire::connect(address).unwrap();
    wire::write(&mut second, &hello).unwrap();
    let next = wire::read_small(&mut second).unwrap();
    assert_ne!(next["challenge"], challenge);
    wire::write(&mut second, &encrypted).unwrap();
    assert!(wire::read(&mut second).is_err());
    assert_eq!(data.lock().unwrap().hub.generation, generation);
    data.lock().unwrap().profile.peers.clear();
    assert!(wire::exchange(&peer, &client.device, client.generation, vec![], None).is_err());
    stop.store(true, Ordering::SeqCst);
    thread::sleep(Duration::from_millis(150));
    std::fs::remove_dir_all(folder).unwrap();
}
#[test]
fn unauthenticated_frame_is_bounded() {
    use std::io::Write;
    let listener = TcpListener::bind("127.0.0.1:0").unwrap();
    let addr = listener.local_addr().unwrap();
    let handle = thread::spawn(move || {
        let (mut stream, _) = listener.accept().unwrap();
        wire::timeouts(&stream).unwrap();
        assert!(wire::read_small(&mut stream).is_err());
    });
    let mut stream = TcpStream::connect(addr).unwrap();
    stream.write_all(&100000u32.to_be_bytes()).unwrap();
    handle.join().unwrap();
}
/// What migrateFinance in finance-ledger.js does with one account.
fn post_again(document: &mut WorkspaceDocument) {
    let rows = document.data["financeLogs"].as_array_mut().unwrap();
    let mut order: Vec<_> = rows.iter_mut().collect();
    order.sort_by_key(|row| {
        (
            row["date"].as_str().unwrap().to_owned(),
            row["postedAt"].as_i64(),
            row["id"].as_i64(),
        )
    });
    let mut balance = 0;
    for row in order {
        let amount = row["amount"].as_i64().unwrap();
        if row["type"] == "income" {
            balance += amount;
        } else if balance < amount {
            row["legacyFinance"] = json!(true);
        } else {
            balance -= amount;
        }
    }
    document.data["uiPreferences"]["financeLedgerVersion"] = json!(1);
}
#[test]
fn the_same_money_spent_on_two_devices_does_not_stop_the_exchange() {
    let (mut a, mut b, mut hub) = (Client::default(), Client::default(), Hub::default());
    let mut start = document("Учёт");
    start.data["uiPreferences"] = json!({"financeLedgerVersion":1,"financeAccounts":[
        {"key":"cash","name":"Наличные","currency":"KZT","from":"2026-10-01","opening":0}
    ]});
    start.data["financeLogs"] = json!([{
        "id":3,"date":"2026-10-01","type":"income","amount":1000,"currency":"KZT",
        "category":"Зарплата","note":"","accountKey":"cash","postedAt":1
    }]);
    let spend = |document: &mut WorkspaceDocument, amount: i64, posted: i64| {
        let id = document.data["nextId"].as_i64().unwrap();
        document.data["nextId"] = json!(id + 1);
        document.data["financeLogs"]
            .as_array_mut()
            .unwrap()
            .push(json!({
                "id":id,"date":"2026-10-02","type":"expense","amount":amount,"currency":"KZT",
                "category":"Питание","note":"","accountKey":"cash","postedAt":posted
            }));
    };
    let mut pc = roundtrip(&mut a, &mut hub, &start);
    let mut phone = roundtrip(&mut b, &mut hub, &pc);
    spend(&mut pc, 500, 20);
    spend(&mut phone, 800, 10);
    validate_workspace(&pc).unwrap();
    validate_workspace(&phone).unwrap();
    let pc = roundtrip(&mut a, &mut hub, &pc);
    assert_eq!(pc.data["uiPreferences"]["financeLedgerVersion"], 1);
    let mut phone = roundtrip(&mut b, &mut hub, &phone);
    let mut pc = roundtrip(&mut a, &mut hub, &pc);
    for document in [&mut phone, &mut pc] {
        assert_eq!(document.data["financeLogs"].as_array().unwrap().len(), 3);
        assert_eq!(document.data["uiPreferences"]["financeLedgerVersion"], 0);
        validate_workspace(document).unwrap();
        post_again(document);
        validate_workspace(document).unwrap();
    }
    assert_eq!(phone.data["financeLogs"], pc.data["financeLogs"]);
    // Both mark the same transaction, so nothing is left to choose.
    let pc = roundtrip(&mut a, &mut hub, &pc);
    let phone = roundtrip(&mut b, &mut hub, &phone);
    let pc = roundtrip(&mut a, &mut hub, &pc);
    assert!(hub.conflicts.is_empty());
    assert_eq!(phone.data["financeLogs"], pc.data["financeLogs"]);
    assert_eq!(phone.data["uiPreferences"]["financeLedgerVersion"], 1);
    assert_eq!(pc.data["uiPreferences"]["financeLedgerVersion"], 1);
    let outside: Vec<_> = pc.data["financeLogs"]
        .as_array()
        .unwrap()
        .iter()
        .filter(|row| row["legacyFinance"] == true)
        .map(|row| row["amount"].as_i64())
        .collect();
    assert_eq!(outside, [Some(500)]);

    // An ordinary save still explains what is missing.
    let mut short = start.clone();
    short.data["nextId"] = json!(4);
    spend(&mut short, 1200, 2);
    assert_eq!(
        validate_workspace(&short).unwrap_err().to_string(),
        "На счёте «Наличные» не хватает 200.00 KZT для операции от 02.10.2026 на 1200.00 KZT. Добавьте доход или исправьте эту операцию."
    );
}
#[test]
fn thought_order_and_drafts_follow_records_when_ids_are_canonicalized() {
    let (mut client, mut hub) = (Client::default(), Hub::default());
    let mut original = document("Порядок");
    original.data["thoughts"] = json!([
        {"id":3,"title":"Первая","body":"Текст","context":"Личное","date":"2026-10-07"},
        {"id":4,"title":"Вторая","body":"Текст","context":"Личное","date":"2026-10-07"}
    ]);
    original.data["archiveItems"] = json!([{"id":5,"name":"Книга","category":"Книги","date":"2026-10-07","rating":4.5,"review":""}]);
    original.data["uiPreferences"] = json!({"thoughtOrder":[4,3],"databaseDrafts":{
        "new":{"name":"Новая"},"5":{"name":"Правка"},"project-2":{"name":"Материал","originProjectId":2}
    }});
    let merged = roundtrip(&mut client, &mut hub, &original);
    let id = |collection: &str, name: &str| {
        merged.data[collection]
            .as_array()
            .unwrap()
            .iter()
            .find(|row| row["title"] == name || row["name"] == name)
            .unwrap()["id"]
            .clone()
    };
    let (project, book) = (id("projects", "Поездка"), id("archiveItems", "Книга"));
    let expected = json!([id("thoughts", "Вторая"), id("thoughts", "Первая")]);
    let drafts = &merged.data["uiPreferences"]["databaseDrafts"];
    assert_eq!(merged.data["uiPreferences"]["thoughtOrder"], expected);
    assert_eq!(drafts.as_object().unwrap().len(), 3);
    assert_eq!(drafts["new"]["name"], "Новая");
    assert_eq!(drafts[book.to_string()]["name"], "Правка");
    assert_eq!(
        drafts[format!("project-{project}")],
        json!({"name":"Материал","originProjectId":project})
    );
    let again = roundtrip(&mut client, &mut hub, &merged);
    assert_eq!(again.data["uiPreferences"], merged.data["uiPreferences"]);
}
#[test]
fn many_different_fields_of_few_records_do_not_stop_the_exchange() {
    let (mut a, mut b, mut hub) = (Client::default(), Client::default(), Hub::default());
    let fill = |document: &mut WorkspaceDocument, value: &str| {
        for row in document.data["tasks"].as_array_mut().unwrap() {
            for field in 0..600 {
                row[format!("field{field}")] = json!(value);
            }
        }
    };
    let mut start = document("Первая");
    start.data["tasks"].as_array_mut().unwrap().push(
        json!({"id":3,"title":"Вторая","context":"Поездка","date":"2026-10-07","done":false}),
    );
    fill(&mut start, "общее");
    let mut pc = roundtrip(&mut a, &mut hub, &start);
    let mut phone = roundtrip(&mut b, &mut hub, &pc);
    fill(&mut pc, "ПК");
    fill(&mut phone, "телефон");
    roundtrip(&mut a, &mut hub, &pc);
    let phone = roundtrip(&mut b, &mut hub, &phone);
    assert_eq!(phone.data["tasks"].as_array().unwrap().len(), 2);
    assert_eq!(hub.conflicts.iter().filter(|c| !c.resolved).count(), 1200);
}
#[test]
fn paired_pc_is_looked_for_only_at_another_address() {
    let found = json!({"devices":[
        {"id":"other","address":"192.168.1.20:42673"},
        {"id":"pc","address":"8.8.8.8:42673"},
        {"id":"pc","address":"192.168.1.30:42673"}
    ]});
    assert_eq!(
        other_address(&found, "pc", "192.168.1.12:42673"),
        Some("192.168.1.30:42673".parse().unwrap())
    );
    assert_eq!(other_address(&found, "pc", "192.168.1.30:42673"), None);
    assert_eq!(other_address(&found, "lost", "192.168.1.12:42673"), None);
    assert_eq!(other_address(&json!({}), "pc", "192.168.1.12:42673"), None);
}
#[test]
fn device_that_does_not_read_the_answer_does_not_block_the_others() {
    use std::io::Read;
    let listener = TcpListener::bind("127.0.0.1:0").unwrap();
    let address = listener.local_addr().unwrap();
    listener.set_nonblocking(true).unwrap();
    let mut profile = HostProfile::default();
    let peer = Peer {
        id: Uuid::new_v4().to_string(),
        ..profile.local.clone()
    };
    profile.peers.push(peer.clone());
    // A deleted record: large on the wire, absent from the document.
    let stamp = json!({"clock":1,"device":"pc"});
    let hub = json!({"generation":1,"clock":1,"conflicts":[],"entities":{"thoughts/large":{
        "collection":"thoughts","uid":"large","fields":{
            "_deleted":{"stamp":stamp,"value":true},
            "_padding":{"stamp":stamp,"value":"x".repeat(12 * 1024 * 1024)}
        }
    }}});
    let data = Arc::new(Mutex::new(HostData {
        profile,
        code: None,
        expires: 0,
        attempts: 0,
        hub: serde_json::from_value(hub).unwrap(),
    }));
    let stop = Arc::new(AtomicBool::new(false));
    spawn_server(
        listener,
        data.clone(),
        stop.clone(),
        std::env::temp_dir().join(format!("orvim-unread-{}.sqlite3", Uuid::new_v4())),
        Arc::new(|_| Ok(())),
        test_files,
    );
    let mut stream = wire::connect(address).unwrap();
    let hello = json!({"protocol":PROTOCOL,"operation":"sync","peer":peer.id});
    wire::write(&mut stream, &hello).unwrap();
    let request = wire::Request {
        challenge: wire::read_small(&mut stream).unwrap()["challenge"]
            .as_str()
            .unwrap()
            .to_owned(),
        device: peer.id.clone(),
        generation: 0,
        patches: vec![],
        resolve: None,
    };
    let context = format!("LifeOS LAN request v1 {}", peer.id);
    let request = wire::seal(&peer.key, &context, &request).unwrap();
    wire::write(&mut stream, &request).unwrap();
    let mut length = [0; 4];
    stream.read_exact(&mut length).unwrap();
    assert!(u32::from_be_bytes(length) > 12 * 1024 * 1024);
    assert!(data.try_lock().is_ok());
    stop.store(true, Ordering::SeqCst);
}

static TEST_FILES: std::sync::OnceLock<crate::files::Store> = std::sync::OnceLock::new();
fn test_files() -> Result<&'static crate::files::Store> {
    Ok(TEST_FILES.get_or_init(|| crate::files::Store::new(crate::files::tests::folder(), [3; 32])))
}
#[test]
fn files_travel_both_ways_and_an_older_app_is_told_to_update() {
    let listener = TcpListener::bind("127.0.0.1:0").unwrap();
    let address = listener.local_addr().unwrap();
    listener.set_nonblocking(true).unwrap();
    let stop = Arc::new(AtomicBool::new(false));
    let data = Arc::new(Mutex::new(HostData {
        profile: HostProfile::default(),
        code: Some("12345678".into()),
        expires: now() + 300000,
        attempts: 0,
        hub: Hub::default(),
    }));
    let folder = std::env::temp_dir().join(format!("orvim-lan-files-{}", Uuid::new_v4()));
    std::fs::create_dir_all(&folder).unwrap();
    spawn_server(
        listener,
        data.clone(),
        stop.clone(),
        folder.join("hub.sqlite3"),
        Arc::new(|_| Ok(())),
        test_files,
    );
    let peer = wire::pair_client(address, "12345678", "Phone").unwrap();
    let phone = crate::files::Store::new(folder.join("files"), [4; 32]);
    let pc = test_files().unwrap();
    let large = crate::files::tests::bytes(3 * crate::files::PART + 17);
    let (mine, _) = phone.add(&mut &large[..]).unwrap();
    let (theirs, _) = pc.add(&mut &crate::files::tests::bytes(500)[..]).unwrap();
    let absent = "ab".repeat(32);
    let mut client = Client {
        device: peer.peer.id.clone(),
        ..Client::default()
    };
    let mut doc = document("Телефон");
    // Records without files are still read by the previous version.
    let hello = |files: Option<bool>| {
        let mut stream = wire::connect(address).unwrap();
        wire::write(
            &mut stream,
            &json!({"protocol":4,"files":files,"operation":"sync","peer":peer.peer.id}),
        )
        .unwrap();
        wire::read_small(&mut stream)
    };
    assert!(hello(None).is_ok());
    let row = |id: i64, hash: &str| json!({"id":id,"name":"Документ","category":"Книги","date":"2026-10-29","rating":null,"review":"","attachments":[{"name":"a.pdf","size":500,"hash":hash}]});
    doc.data["archiveItems"] =
        json!([row(80, &mine.hash), row(81, &theirs.hash), row(82, &absent)]);
    let patches = client.export(&doc).unwrap();
    assert!(names_files(&patches));
    let received = wire::exchange(&peer, &client.device, 0, patches, None)
        .unwrap()
        .hub
        .unwrap();
    assert!(hello(None).unwrap_err().contains("одинаковая версия"));
    assert!(hello(Some(true)).is_ok());
    let names = named_files(&received);
    assert_eq!(names.len(), 3);
    let time = Duration::from_secs(20);
    let result = wire::exchange_files(&peer, &phone, &names, time).unwrap();
    assert_eq!(result, json!({"left":0,"moved":2,"absent":1}));
    let mut copy = vec![];
    pc.copy(&mine.hash, &mut copy).unwrap();
    assert!(copy == large);
    assert!(phone.has(&theirs.hash) && !phone.has(&absent));
    let again = wire::exchange_files(&peer, &phone, &names, time).unwrap();
    assert_eq!(again["moved"], 0);
    // A file that no record names is neither given nor taken.
    let (secret, _) = pc.add(&mut &b"not shared"[..]).unwrap();
    let asked = std::collections::BTreeSet::from([secret.hash.clone()]);
    let refused = wire::exchange_files(&peer, &phone, &asked, time).unwrap();
    assert_eq!(refused["absent"], 1);
    stop.store(true, Ordering::SeqCst);
    let _ = std::fs::remove_dir_all(folder);
    pc.clear().unwrap();
}
