//! Password-protected export of personal records for review by an external AI.
//!
//! The owner decides when to share: the archive is a standard AES-256 ZIP that
//! 7-Zip, WinRAR and most archivers open with the password. Inside is one
//! Markdown file without images, identifiers or connection secrets.

use chrono::{Local, TimeZone};
use serde_json::Value;
use std::io::{Cursor, Write};
use zip::{write::SimpleFileOptions, AesMode, CompressionMethod, ZipWriter};

pub const FILE_NAME: &str = "orvim-export.md";
const TEXT_LIMIT: usize = 2000;

/// Headings, labels and the request to the AI follow the interface language.
#[derive(Clone, Copy, PartialEq, Eq)]
pub enum Language {
    Russian,
    English,
}

impl Language {
    fn pick<'a>(self, russian: &'a str, english: &'a str) -> &'a str {
        match self {
            Language::Russian => russian,
            Language::English => english,
        }
    }
}

/// The project of tasks that belong to no project; its name is stored in Russian.
const NO_PROJECT: &str = "Задачи без проекта";

const SECTIONS: [(&str, &str, &str); 18] = [
    ("tasks", "Задачи", "Tasks"),
    ("events", "События расписания", "Schedule events"),
    ("projects", "Проекты", "Projects"),
    ("thoughts", "Мысли и заметки", "Thoughts and notes"),
    (
        "checkins",
        "Самочувствие (оценки 1–5)",
        "Wellbeing (ratings 1–5)",
    ),
    ("sleepLogs", "Сон", "Sleep"),
    ("foodLogs", "Питание", "Nutrition"),
    ("nutrientLogs", "Нутриенты", "Nutrients"),
    ("waterLogs", "Вода", "Water"),
    ("stepLogs", "Шаги", "Steps"),
    ("weightLogs", "Вес", "Weight"),
    ("workouts", "Тренировки", "Workouts"),
    ("exercises", "Упражнения", "Exercises"),
    ("trainingGoals", "Цели тренировок", "Training goals"),
    ("recoveryLogs", "Восстановление", "Recovery"),
    ("illnessLogs", "Болезни", "Illness"),
    ("financeLogs", "Финансы", "Finances"),
    (
        "archiveItems",
        "Коллекция: книги, фильмы и другое",
        "Collection: books, films and more",
    ),
];

const SKIPPED: [&str; 28] = [
    "workflowStatus",
    "previousWorkflowStatus",
    "system",
    "nutritionBase",
    "nutritionBasis",
    "nutritionSource",
    "id",
    "date",
    "at",
    "occurredAt",
    "updatedAt",
    "createdAt",
    "createdDate",
    "personalDate",
    "tone",
    "color",
    "coverUrl",
    "coverQuery",
    "coverId",
    "cover",
    "image",
    "photo",
    "accountKey",
    "toAccountKey",
    "order",
    "position",
    "sort",
    "projectId",
];

/// Readable field order; remaining fields follow alphabetically.
const ORDER: [&str; 19] = [
    "title",
    "name",
    "body",
    "description",
    "context",
    "time",
    "start",
    "end",
    "duration",
    "done",
    "status",
    "mood",
    "energy",
    "stress",
    "calories",
    "protein",
    "fat",
    "carbs",
    "note",
];

fn label(key: &str, language: Language) -> &str {
    let (russian, english) = match key {
        "title" | "name" => ("Название", "Name"),
        "description" => ("Описание", "Description"),
        "body" => ("Текст", "Text"),
        "context" => ("Проект", "Project"),
        "topic" => ("Тема", "Topic"),
        "time" => ("Время", "Time"),
        "start" => ("Начало", "Start"),
        "end" => ("Конец", "End"),
        "duration" => ("Длительность, мин", "Duration, min"),
        "done" => ("Выполнено", "Completed"),
        "status" => ("Статус", "Status"),
        "pinned" => ("Закреплено", "Pinned"),
        "mood" => ("Настроение", "Mood"),
        "energy" => ("Энергия", "Energy"),
        "stress" => ("Стресс", "Stress"),
        "note" => ("Заметка", "Note"),
        "tags" => ("Метки", "Tags"),
        "hours" => ("Часы", "Hours"),
        "quality" => ("Качество", "Quality"),
        "calories" => ("Ккал", "Calories"),
        "protein" => ("Белки, г", "Protein, g"),
        "fat" => ("Жиры, г", "Fat, g"),
        "carbs" => ("Углеводы, г", "Carbs, g"),
        "ml" => ("Мл", "Ml"),
        "count" => ("Шагов", "Steps"),
        "amount" => ("Сумма", "Amount"),
        "currency" => ("Валюта", "Currency"),
        "category" => ("Категория", "Category"),
        "type" => ("Тип", "Type"),
        "rating" => ("Оценка", "Rating"),
        "ratingMax" => ("Из", "Out of"),
        "review" => ("Отзыв", "Review"),
        "genre" => ("Жанр", "Genre"),
        "kind" => ("Вид", "Kind"),
        "unit" => ("Единица", "Unit"),
        "focus" => ("Фокус", "Focus"),
        "baseline" => ("Начало", "Start"),
        "current" => ("Сейчас", "Now"),
        "target" => ("Цель", "Goal"),
        "weight" => ("Вес", "Weight"),
        "kg" => ("Вес, кг", "Weight, kg"),
        "steps" => ("Шагов", "Steps"),
        "until" => ("Выздоровление", "Recovered on"),
        "url" => ("Ссылка", "Link"),
        other => return other,
    };
    language.pick(russian, english)
}

fn status(value: &str, language: Language) -> &str {
    match value {
        "planned" => language.pick("план", "planned"),
        "active" => language.pick("в работе", "in progress"),
        "done" => language.pick("готово", "done"),
        other => other,
    }
}

fn clean(text: &str) -> String {
    let flat = text.split_whitespace().collect::<Vec<_>>().join(" ");
    if flat.chars().count() > TEXT_LIMIT {
        flat.chars().take(TEXT_LIMIT).collect::<String>() + "…"
    } else {
        flat
    }
}

fn value_text(value: &Value, language: Language) -> Option<String> {
    match value {
        Value::Null => None,
        Value::Bool(true) => Some(language.pick("да", "yes").into()),
        Value::Bool(false) => Some(language.pick("нет", "no").into()),
        Value::Number(n) => Some(n.to_string()),
        Value::String(s) if s.trim().is_empty() || s.starts_with("data:") => None,
        Value::String(s) => Some(clean(s)),
        Value::Array(items) if items.is_empty() => None,
        Value::Array(items) if items.iter().all(Value::is_string) => Some(clean(
            &items
                .iter()
                .filter_map(Value::as_str)
                .collect::<Vec<_>>()
                .join(", "),
        )),
        Value::Object(map) if map.is_empty() => None,
        other => {
            let json = other.to_string();
            (!json.contains("data:")).then(|| clean(&json).chars().take(500).collect())
        }
    }
}

/// Calendar day of a record: its `date`, or the local day of its `at` timestamp.
fn day(item: &Value) -> Option<String> {
    if let Some(date) = item["date"].as_str().filter(|s| s.len() == 10) {
        return Some(date.to_string());
    }
    let at = item["at"].as_i64()?;
    Local
        .timestamp_millis_opt(at)
        .single()
        .map(|t| t.format("%Y-%m-%d").to_string())
}

fn moment(item: &Value) -> String {
    let at = item["at"].as_i64().and_then(|at| {
        Local
            .timestamp_millis_opt(at)
            .single()
            .map(|t| t.format("%H:%M").to_string())
    });
    at.or_else(|| item["time"].as_str().map(str::to_string))
        .or_else(|| item["start"].as_str().map(str::to_string))
        .unwrap_or_default()
}

fn in_period(day: &Option<String>, from: Option<&str>, to: Option<&str>) -> bool {
    match day {
        // Undated records (projects, goals, tasks without a date) are context.
        None => true,
        Some(day) => {
            from.is_none_or(|from| day.as_str() >= from) && to.is_none_or(|to| day.as_str() <= to)
        }
    }
}

fn line(item: &Value, day: &Option<String>, language: Language) -> Option<String> {
    let mut entries = item.as_object()?.iter().collect::<Vec<_>>();
    entries.sort_by_key(|(key, _)| ORDER.iter().position(|k| k == key).unwrap_or(ORDER.len()));
    if item.get("system").is_some_and(|v| !v.is_null()) {
        return None;
    }
    let fields = entries
        .into_iter()
        .filter(|(key, value)| {
            !SKIPPED.contains(&key.as_str()) && !key.starts_with('_') && !value.is_object()
        })
        .filter_map(|(key, value)| {
            let text = match value.as_str() {
                Some(value) if key == "status" => Some(status(value, language).to_string()),
                Some(NO_PROJECT) if key == "context" => Some(
                    language
                        .pick(NO_PROJECT, "Tasks without a project")
                        .to_string(),
                ),
                _ => value_text(value, language),
            };
            text.map(|text| format!("{}: {text}", label(key, language)))
        })
        .collect::<Vec<_>>();
    if fields.is_empty() {
        return None;
    }
    let mut head = day
        .clone()
        .unwrap_or_else(|| language.pick("без даты", "no date").into());
    if item.get("at").is_some() {
        head = format!("{head} {}", moment(item));
    }
    Some(format!("- {head} · {}", fields.join("; ")))
}

pub fn markdown(
    data: &Value,
    from: Option<&str>,
    to: Option<&str>,
    created: &str,
    language: Language,
) -> (String, usize) {
    let period = match (from, to) {
        (None, None) => language.pick("всё время", "all time").to_string(),
        (Some(from), None) => match language {
            Language::Russian => format!("с {from}, включая запланированное"),
            Language::English => format!("from {from}, including planned records"),
        },
        (from, to) => format!(
            "{} — {}",
            from.unwrap_or(language.pick("начало записей", "first record")),
            to.unwrap_or(language.pick("запланированное", "planned records"))
        ),
    };
    let mut sections = Vec::new();
    let mut summary = Vec::new();
    let mut total = 0;
    for (collection, russian, english) in SECTIONS {
        let title = language.pick(russian, english);
        let Some(items) = data[collection].as_array() else {
            continue;
        };
        let mut rows = items
            .iter()
            .map(|item| (day(item), item))
            .filter(|(day, _)| in_period(day, from, to))
            .filter_map(|(day, item)| {
                let sort = (day.clone().unwrap_or_default(), moment(item));
                line(item, &day, language).map(|text| (sort, text))
            })
            .collect::<Vec<_>>();
        if rows.is_empty() {
            continue;
        }
        rows.sort();
        total += rows.len();
        summary.push(format!("- {title}: {}", rows.len()));
        sections.push(format!(
            "## {title}\n\n{}\n",
            rows.into_iter()
                .map(|(_, text)| text)
                .collect::<Vec<_>>()
                .join("\n")
        ));
    }
    let summary = if summary.is_empty() {
        language
            .pick("- Записей за период нет", "- No records in this period")
            .to_string()
    } else {
        summary.join("\n")
    };
    let sections = sections.join("\n");
    let text = match language {
        Language::Russian => format!(
            "# Выгрузка Orvim\n\nПериод: {period}. Создано: {created}. Записей: {total}.\n\n\
             Это личные записи владельца из приложения Orvim: планы, расписание, мысли, здоровье, \
             питание, тренировки и финансы. Даты в формате ГГГГ-ММ-ДД, время местное.\n\n\
             Просьба к ИИ: оцени этот период целиком. Найди закономерности и связи между сном, \
             самочувствием, питанием, нагрузкой и выполнением задач. Отметь, что улучшилось, что \
             ухудшилось и что повторяется. Дай короткий итог и 3–5 конкретных рекомендаций. Опирайся \
             только на эти данные и прямо пиши, где данных мало.\n\n## Сводка\n\n{summary}\n\n{sections}"
        ),
        Language::English => format!(
            "# Orvim export\n\nPeriod: {period}. Created: {created}. Records: {total}.\n\n\
             These are the owner’s personal records from the Orvim app: plans, schedule, thoughts, \
             health, nutrition, workouts and finances. Dates are YYYY-MM-DD, times are local, \
             weights are in kilograms.\n\n\
             Request to the AI: assess this period as a whole. Find patterns and links between \
             sleep, wellbeing, nutrition, training load and completed tasks. Note what improved, \
             what got worse and what keeps repeating. Give a short summary and 3–5 specific \
             recommendations. Rely only on this data and say plainly where there is too little \
             of it.\n\n## Summary\n\n{summary}\n\n{sections}"
        ),
    };
    (text, total)
}

pub fn archive(
    text: &str,
    password: &str,
    hint: Option<&str>,
    language: Language,
) -> Result<Vec<u8>, String> {
    if password.chars().count() < 12 || password.len() > 1024 {
        return Err("Пароль выгрузки: от 12 символов.".into());
    }
    let mut writer = ZipWriter::new(Cursor::new(Vec::new()));
    if let Some(hint) = hint {
        writer
            .set_comment(format!(
                "Orvim. {}: {hint}",
                language.pick("Подсказка к паролю", "Password hint")
            ))
            .map_err(|e| e.to_string())?;
    }
    let options = SimpleFileOptions::default()
        .compression_method(CompressionMethod::Deflated)
        .with_aes_encryption(AesMode::Aes256, password);
    writer
        .start_file(FILE_NAME, options)
        .map_err(|e| e.to_string())?;
    writer
        .write_all(text.as_bytes())
        .map_err(|e| e.to_string())?;
    Ok(writer.finish().map_err(|e| e.to_string())?.into_inner())
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;
    use std::io::Read;
    use zip::ZipArchive;

    fn sample() -> Value {
        json!({
            "version": 32,
            "tasks": [
                {"id": 1, "title": "Позвонить маме", "context": "Задачи без проекта", "date": "", "done": false},
                {"id": 2, "title": "Сдать отчёт", "context": "Работа", "date": "2026-11-02", "done": true, "tone": "pine"},
                {"id": 3, "title": "Старое", "context": "Работа", "date": "2025-01-01", "done": true},
                {"id": 8, "title": "Купить плитку", "context": "Ремонт", "date": "", "status": "active", "workflowStatus": "active", "_syncId": "x"}
            ],
            "foodLogs": [{"id": 4, "date": "2026-11-03", "time": "13:00", "name": "Гречка", "calories": 220, "protein": 8, "nutritionBase": {"calories": 220}, "nutritionSource": "estimate"}],
            "checkins": [{"at": 1_793_000_000_000_i64, "mood": 4, "energy": 3, "stress": 2, "note": "  спокойно\nработал  "}],
            "archiveItems": [{"id": 5, "name": "Книга", "coverUrl": "data:image/png;base64,AAAA", "date": "2026-11-05"}],
            "projects": [{"id": 6, "name": "Ремонт", "tone": "sun"}, {"id": 9, "name": "Задачи без проекта", "system": "unassigned"}],
            "taskTemplates": [{"id": 7, "title": "Шаблон"}]
        })
    }

    #[test]
    fn markdown_keeps_period_drops_noise_and_internal_fields() {
        let (text, total) = markdown(
            &sample(),
            Some("2026-10-01"),
            Some("2026-12-31"),
            "2026-12-10",
            Language::Russian,
        );
        assert!(text.contains("Период: 2026-10-01 — 2026-12-31"));
        assert!(text.contains("- без даты · Название: Позвонить маме"));
        assert!(
            text.contains("- 2026-11-02 · Название: Сдать отчёт; Проект: Работа; Выполнено: да")
        );
        assert!(text.contains("Название: Гречка") && text.contains("Ккал: 220"));
        assert!(text.contains("Заметка: спокойно работал"));
        assert!(text.contains("## Проекты") && text.contains("Название: Ремонт"));
        assert!(
            !text.contains("Старое"),
            "records outside the period are excluded"
        );
        assert!(!text.contains("data:image") && !text.contains("pine") && !text.contains("Шаблон"));
        assert!(!text.contains("\"id\"") && !text.contains("id:"));
        assert!(text.contains("Название: Купить плитку; Проект: Ремонт; Статус: в работе"));
        assert!(text.contains("Ккал: 220; Белки, г: 8"));
        for noise in [
            "workflowStatus",
            "_syncId",
            "nutrition",
            "unassigned",
            "estimate",
        ] {
            assert!(
                !text.contains(noise),
                "{noise} must not leak into the export"
            );
        }
        let (open_end, _) = markdown(
            &sample(),
            Some("2026-10-01"),
            None,
            "2026-12-10",
            Language::Russian,
        );
        assert!(open_end.contains("Период: с 2026-10-01, включая запланированное"));
        assert_eq!(total, 7);
    }

    #[test]
    fn english_export_keeps_only_the_words_of_the_owner_in_russian() {
        let own = [
            "Позвонить маме",
            "Сдать отчёт",
            "Старое",
            "Купить плитку",
            "Работа",
            "Ремонт",
            "Гречка",
            "спокойно работал",
            "Книга",
        ];
        for (from, to) in [
            (None, None),
            (Some("2026-10-01"), None),
            (None, Some("2026-12-31")),
        ] {
            let (mut text, total) = markdown(&sample(), from, to, "2026-12-10", Language::English);
            assert!(text.contains(
                "- no date · Name: Позвонить маме; Project: Tasks without a project; Completed: no"
            ));
            assert!(text.contains("Status: in progress") && text.contains("Calories: 220"));
            assert_eq!(total, if from.is_some() { 7 } else { 8 });
            for word in own {
                text = text.replace(word, "");
            }
            let left = text
                .lines()
                .find(|line| line.chars().any(|c| ('А'..='я').contains(&c)));
            assert_eq!(left, None, "Russian words in the English export");
        }
        let (empty, _) = markdown(&json!({}), None, None, "x", Language::English);
        assert!(empty.contains("No records in this period"));
    }

    #[test]
    fn archive_is_aes_encrypted_and_opens_only_with_password() {
        let (text, _) = markdown(&sample(), None, None, "2026-12-10", Language::Russian);
        assert!(archive(&text, "short", None, Language::Russian).is_err());
        let bytes = archive(
            &text,
            "correct horse battery",
            Some("лошадь"),
            Language::Russian,
        )
        .unwrap();
        let raw = String::from_utf8_lossy(&bytes);
        assert!(
            !raw.contains("Позвонить") && !raw.contains("Гречка"),
            "no plaintext in the archive"
        );
        let mut zip = ZipArchive::new(Cursor::new(bytes)).unwrap();
        assert!(String::from_utf8_lossy(zip.comment()).contains("лошадь"));
        assert!(zip.by_name_decrypt(FILE_NAME, b"wrong password!!").is_err());
        let mut out = String::new();
        zip.by_name_decrypt(FILE_NAME, b"correct horse battery")
            .unwrap()
            .read_to_string(&mut out)
            .unwrap();
        assert_eq!(out, text);
    }
}
