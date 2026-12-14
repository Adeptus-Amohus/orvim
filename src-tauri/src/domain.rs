use chrono::{NaiveDate, SecondsFormat, Utc};
use serde::{Deserialize, Serialize};

#[derive(Debug, thiserror::Error)]
pub enum Error {
    #[error("Local database error: {0}")]
    Sql(#[from] rusqlite::Error),
    #[error("Could not access local storage: {0}")]
    Io(#[from] std::io::Error),
    #[error("{0}")]
    Validation(String),
}
pub type Result<T> = std::result::Result<T, Error>;

pub fn now() -> String {
    Utc::now().to_rfc3339_opts(SecondsFormat::Millis, true)
}
pub fn date(value: &str) -> Result<NaiveDate> {
    let parsed = NaiveDate::parse_from_str(value, "%Y-%m-%d")
        .map_err(|_| Error::Validation("Use a valid date in YYYY-MM-DD format.".into()))?;
    if parsed.to_string() != value {
        return Err(Error::Validation("Use a date in YYYY-MM-DD format.".into()));
    }
    Ok(parsed)
}
macro_rules! text_enum {
    ($name:ident { $($variant:ident => $value:literal),+ $(,)? }) => {
        #[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
        pub enum $name { $(#[serde(rename = $value)] $variant),+ }
        impl rusqlite::types::FromSql for $name {
            fn column_result(value: rusqlite::types::ValueRef<'_>) -> rusqlite::types::FromSqlResult<Self> {
                match value.as_str()? {
                    $($value => Ok(Self::$variant),)+
                    _ => Err(rusqlite::types::FromSqlError::InvalidType),
                }
            }
        }
    }
}
text_enum!(ProjectStatus { Active => "active", Paused => "paused", Completed => "completed", Archived => "archived" });
text_enum!(TaskStatus { Open => "open", Completed => "completed", Cancelled => "cancelled" });
text_enum!(WinSource { Manual => "manual", TaskCompletion => "task_completion", ProjectCompletion => "project_completion", Streak => "streak", AiSuggestion => "ai_suggestion" });

#[derive(Debug, Serialize)]
pub struct Area {
    pub id: String,
    pub name: String,
    pub icon: String,
    pub accent: String,
    pub position: i64,
    pub is_archived: bool,
    pub created_at: String,
    pub updated_at: String,
}
#[derive(Debug, Serialize)]
pub struct Project {
    pub id: String,
    pub title: String,
    pub description: String,
    pub area_id: Option<String>,
    pub status: ProjectStatus,
    pub next_action: Option<String>,
    pub target_date: Option<String>,
    pub review_date: Option<String>,
    pub created_at: String,
    pub updated_at: String,
    pub archived_at: Option<String>,
}
#[derive(Debug, Serialize)]
pub struct InboxItem {
    pub id: String,
    pub content: String,
    pub created_at: String,
    pub processed_at: Option<String>,
}
#[derive(Debug, Serialize)]
pub struct Task {
    pub id: String,
    pub title: String,
    pub notes: Option<String>,
    pub project_id: Option<String>,
    pub area_id: Option<String>,
    pub status: TaskStatus,
    pub scheduled_date: Option<String>,
    pub due_date: Option<String>,
    pub completed_at: Option<String>,
    pub created_at: String,
    pub updated_at: String,
}
#[derive(Debug, Serialize)]
pub struct Win {
    pub id: String,
    pub title: String,
    pub note: Option<String>,
    pub area_id: Option<String>,
    pub project_id: Option<String>,
    pub task_id: Option<String>,
    pub source: WinSource,
    pub occurred_at: String,
    pub created_at: String,
}
#[derive(Debug, Serialize)]
pub struct DailyCheckin {
    pub id: String,
    pub date: String,
    pub mood: Option<i32>,
    pub energy: Option<i32>,
    pub stress: Option<i32>,
    pub sleep_minutes: Option<i32>,
    pub note: Option<String>,
    pub created_at: String,
    pub updated_at: String,
}
#[derive(Debug, Serialize)]
pub struct Review {
    pub id: String,
    pub r#type: String,
    pub period_start: String,
    pub period_end: String,
    pub status: String,
    pub current_step: i32,
    pub created_at: String,
    pub completed_at: Option<String>,
}
#[derive(Debug, Serialize)]
pub struct ReviewEntry {
    pub id: String,
    pub review_id: String,
    pub section: String,
    pub content: String,
    pub created_at: String,
    pub updated_at: String,
}
#[derive(Debug, Serialize)]
pub struct Snapshot {
    pub areas: Vec<Area>,
    pub projects: Vec<Project>,
    pub inbox_items: Vec<InboxItem>,
    pub tasks: Vec<Task>,
    pub wins: Vec<Win>,
    pub checkins: Vec<DailyCheckin>,
    pub reviews: Vec<Review>,
    pub review_entries: Vec<ReviewEntry>,
}
