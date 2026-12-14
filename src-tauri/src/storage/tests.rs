use super::*;
use rusqlite::Connection;

#[test]
fn migration_is_atomic_and_refuses_newer_databases() {
    let mut connection = Connection::open_in_memory().unwrap();
    connection
        .execute_batch("CREATE TABLE wins (existing TEXT);")
        .unwrap();
    assert!(Repository::migrate(&mut connection).is_err());
    let areas: i64 = connection
        .query_row(
            "SELECT COUNT(*) FROM sqlite_master WHERE name='areas'",
            [],
            |r| r.get(0),
        )
        .unwrap();
    assert_eq!(areas, 0);
    connection.execute_batch("DROP TABLE wins; CREATE TABLE schema_migrations (version INTEGER PRIMARY KEY, name TEXT, applied_at TEXT); INSERT INTO schema_migrations VALUES(99,'future','2026-09-21T00:00:00Z');").unwrap();
    assert!(Repository::migrate(&mut connection).is_err());
    let version: i64 = connection
        .query_row("SELECT MAX(version) FROM schema_migrations", [], |r| {
            r.get(0)
        })
        .unwrap();
    assert_eq!(version, 99);
}
