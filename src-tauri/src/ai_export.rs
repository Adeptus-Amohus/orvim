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

/// What the export tells about a record, in this order. The rest stays inside:
/// identifiers, colours, files, sources and marks the app keeps for itself.
const FIELDS: [(&str, &str, &str); 49] = [
    ("title", "Название", "Name"),
    ("name", "Название", "Name"),
    ("creator", "Автор", "Creator"),
    ("kind", "Вид", "Kind"),
    ("type", "Тип", "Type"),
    ("body", "Текст", "Text"),
    ("description", "Описание", "Description"),
    ("context", "Проект", "Project"),
    ("topic", "Тема", "Topic"),
    ("time", "Время", "Time"),
    ("start", "Начало", "Start"),
    ("end", "Конец", "End"),
    ("duration", "Длительность, мин", "Duration, min"),
    ("done", "Выполнено", "Completed"),
    ("status", "Статус", "Status"),
    ("priority", "Приоритет", "Priority"),
    ("pinned", "Закреплено", "Pinned"),
    ("mood", "Настроение", "Mood"),
    ("energy", "Энергия", "Energy"),
    ("stress", "Стресс", "Stress"),
    ("tags", "Метки", "Tags"),
    ("hours", "Часы", "Hours"),
    ("quality", "Качество", "Quality"),
    ("grams", "Порция, г", "Portion, g"),
    ("calories", "Ккал", "Calories"),
    ("protein", "Белки, г", "Protein, g"),
    ("fat", "Жиры, г", "Fat, g"),
    ("carbs", "Углеводы, г", "Carbs, g"),
    ("ml", "Объём, мл", "Amount, ml"),
    ("count", "Шагов", "Steps"),
    ("steps", "Шагов", "Steps"),
    ("kg", "Вес, кг", "Weight, kg"),
    ("focus", "Фокус", "Focus"),
    ("entries", "Упражнения", "Exercises"),
    ("effort", "Сложность", "Effort"),
    ("baseline", "Начальное значение", "Starting value"),
    ("current", "Сейчас", "Now"),
    ("target", "Цель", "Goal"),
    ("amount", "Количество", "Amount"),
    ("unit", "Единица", "Unit"),
    ("currency", "Валюта", "Currency"),
    ("category", "Категория", "Category"),
    ("genre", "Жанр", "Genre"),
    ("genres", "Жанры", "Genres"),
    ("progress", "Прогресс", "Progress"),
    ("rating", "Оценка", "Rating"),
    ("review", "Отзыв", "Review"),
    ("url", "Ссылка", "Link"),
    ("note", "Заметка", "Note"),
];

/// The app stores its own words in one language; the owner's words stay as written.
fn stored<'a>(key: &str, value: &'a str, language: Language) -> &'a str {
    let (russian, english) = match (key, value) {
        ("status", "planned") => ("план", "planned"),
        ("status", "active") => ("в работе", "in progress"),
        ("status", "done") => ("готово", "done"),
        ("type", "expense") => ("расход", "expense"),
        ("type", "income") => ("доход", "income"),
        ("type", "transfer") => ("перевод", "transfer"),
        ("priority", "high") => ("высокий", "high"),
        ("priority", "medium") => ("средний", "medium"),
        ("priority", "low") => ("низкий", "low"),
        ("kind", "book") => ("книга", "book"),
        ("kind", "film") => ("фильм", "film"),
        ("kind", "anime") => ("аниме", "anime"),
        ("kind", "game") => ("игра", "game"),
        ("kind", "material") => ("материал", "material"),
        ("context", NO_PROJECT) => (NO_PROJECT, "Tasks without a project"),
        ("category", "Еда") => (value, "Food"),
        ("category", "Транспорт") => (value, "Transport"),
        ("category", "Дом") => (value, "Home"),
        ("category", "Здоровье") => (value, "Health"),
        ("category", "Покупки") => (value, "Shopping"),
        ("category", "Подарки") => (value, "Gifts"),
        ("category", "Другое") => (value, "Other"),
        ("category", "Зарплата") => (value, "Salary"),
        ("category", "Начальный остаток") => (value, "Opening balance"),
        ("category", "Фильмы") => (value, "Films"),
        ("category", "Книги") => (value, "Books"),
        ("category", "Аниме") => (value, "Anime"),
        ("category", "Импорт") => (value, "Imported"),
        ("tags", "Работа") => (value, "Work"),
        ("tags", "Общение") => (value, "Social time"),
        ("tags", "Боль") => (value, "Pain"),
        ("tags", "Отдых") => (value, "Rest"),
        ("unit", "раз") => (value, "reps"),
        ("unit", "кг") => (value, "kg"),
        ("unit", "км") => (value, "km"),
        ("unit", "мин") => (value, "min"),
        ("unit", "тренировок") => (value, "workouts"),
        ("unit", "мг") => (value, "mg"),
        ("unit", "мкг") => (value, "mcg"),
        ("unit", "МЕ") => (value, "IU"),
        ("unit", "г") => (value, "g"),
        ("focus", "Тренировки") => (value, "Workouts"),
        _ => return value,
    };
    language.pick(russian, english)
}

fn clean(text: &str) -> String {
    let flat = text.split_whitespace().collect::<Vec<_>>().join(" ");
    if flat.chars().count() > TEXT_LIMIT {
        flat.chars().take(TEXT_LIMIT).collect::<String>() + "…"
    } else {
        flat
    }
}

fn value_text(key: &str, value: &Value, language: Language) -> Option<String> {
    match value {
        Value::Bool(true) => Some(language.pick("да", "yes").into()),
        Value::Bool(false) => Some(language.pick("нет", "no").into()),
        Value::Number(n) => Some(n.to_string()),
        Value::String(s) if s.trim().is_empty() || s.starts_with("data:") => None,
        Value::String(s) => Some(clean(stored(key, s, language))),
        Value::Array(items) => {
            let words = items
                .iter()
                .filter_map(Value::as_str)
                .map(|item| stored(key, item, language))
                .collect::<Vec<_>>();
            (!words.is_empty()).then(|| clean(&words.join(", ")))
        }
        _ => None,
    }
}

/// "Жим лёжа (план 60 кг, подходов 3, факт 60 кг × 8, 62.5 кг × 6)"
fn exercise(entry: &Value, language: Language) -> Option<String> {
    let name = clean(entry["name"].as_str()?);
    let unit = stored("unit", entry["unit"].as_str().unwrap_or_default(), language);
    let measure = |value: &Value| value.is_number().then(|| format!("{value} {unit}"));
    let mut parts = Vec::new();
    if let Some(plan) = measure(&entry["plannedValue"]) {
        parts.push(format!("{} {plan}", language.pick("план", "planned")));
    }
    if let Some(sets) = entry["sets"].as_u64().filter(|sets| *sets > 1) {
        parts.push(format!("{} {sets}", language.pick("подходов", "sets")));
    }
    let results = match entry["setResults"].as_array() {
        Some(sets) => sets
            .iter()
            .filter(|set| set["done"] == true)
            .filter_map(|set| {
                let value = measure(&set["value"])?;
                Some(match set["reps"].as_u64() {
                    Some(reps) => format!("{value} × {reps}"),
                    None => value,
                })
            })
            .collect::<Vec<_>>(),
        None => measure(&entry["value"]).into_iter().collect(),
    };
    if !results.is_empty() {
        let results = results.join(", ");
        parts.push(format!("{} {results}", language.pick("факт", "result")));
    } else if entry["done"] == false {
        parts.push(language.pick("не выполнено", "not done").into());
    }
    if let Some(effort) = entry["effort"].as_u64() {
        let of = language.pick("из", "of");
        parts.push(format!(
            "{} {effort} {of} 5",
            language.pick("сложность", "effort")
        ));
    }
    Some(if parts.is_empty() {
        name
    } else {
        format!("{name} ({})", parts.join(", "))
    })
}

/// "4.5 из 5", "120 из 340"
fn share(value: &Value, whole: &Value, language: Language) -> Option<String> {
    value.is_number().then(|| {
        if whole.is_number() {
            format!("{value} {} {whole}", language.pick("из", "of"))
        } else {
            value.to_string()
        }
    })
}

/// A field of a record in words, or nothing when it says nothing.
fn field(collection: &str, key: &str, item: &Value, language: Language) -> Option<String> {
    let value = &item[key];
    match (collection, key) {
        // Thoughts belong to no project; the stored word says nothing.
        ("thoughts", "context") => None,
        ("trainingGoals", "title" | "kind") => None,
        (_, "priority") if value == "none" => None,
        (_, "pinned") if value == false => None,
        (_, "rating") => share(
            value,
            item.get("ratingMax").unwrap_or(&Value::from(5)),
            language,
        ),
        (_, "effort") => share(value, &Value::from(5), language),
        (_, "progress") if value["current"].as_u64().is_none_or(|n| n == 0) => None,
        (_, "progress") => share(&value["current"], &value["total"], language),
        // A stage named by the owner; the built-in ones read as for tasks.
        ("archiveItems", "status")
            if value
                .as_str()
                .is_some_and(|status| status.starts_with("status-")) =>
        {
            value_text(key, &item["statusPhase"], language)
        }
        ("workouts", "entries") => {
            let rows = value
                .as_array()?
                .iter()
                .filter_map(|entry| exercise(entry, language))
                .collect::<Vec<_>>();
            (!rows.is_empty()).then(|| rows.join(", "))
        }
        _ => value_text(key, value, language),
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

fn in_period(
    collection: &str,
    item: &Value,
    day: &Option<String>,
    from: Option<&str>,
    to: Option<&str>,
) -> bool {
    // Undated records (projects, goals, tasks without a date) are context.
    let Some(day) = day.as_deref() else {
        return true;
    };
    // An illness belongs to every day it lasted, not only to the first one.
    let last = match collection {
        "illnessLogs" => item["until"].as_str(),
        _ => Some(day),
    };
    from.is_none_or(|from| last.is_none_or(|last| last >= from)) && to.is_none_or(|to| day <= to)
}

fn line(
    collection: &str,
    item: &Value,
    day: &Option<String>,
    language: Language,
) -> Option<String> {
    if item.get("system").is_some_and(|v| !v.is_null()) {
        return None;
    }
    let mut fields = FIELDS
        .iter()
        .filter_map(|(key, russian, english)| {
            let text = field(collection, key, item, language)?;
            let label = match (collection, *key) {
                ("financeLogs", "amount") => language.pick("Сумма", "Amount"),
                _ => language.pick(russian, english),
            };
            Some(format!("{label}: {text}"))
        })
        .collect::<Vec<_>>();
    if fields.is_empty() && collection != "illnessLogs" {
        return None;
    }
    // The days a record lasts: a goal has a deadline, an illness its last day.
    let last = match collection {
        "trainingGoals" => Some(language.pick("Срок", "Deadline")),
        "illnessLogs" => Some(language.pick("Последний день", "Last day")),
        _ => None,
    };
    if let (Some(label), Some(until)) = (last, item["until"].as_str().filter(|s| !s.is_empty())) {
        fields.push(format!("{label}: {until}"));
    } else if collection == "illnessLogs" {
        fields.push(
            language
                .pick("Последний день: не указан", "Last day: not set")
                .into(),
        );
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
            .filter(|(day, item)| in_period(collection, item, day, from, to))
            .filter_map(|(day, item)| {
                let sort = (day.clone().unwrap_or_default(), moment(item));
                line(collection, item, &day, language).map(|text| (sort, text))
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

    /// Records with the words and marks the app keeps for itself.
    fn detailed() -> Value {
        json!({
            "tasks": [{"id": 1, "title": "Отчёт", "context": "Работа", "date": "2026-11-02", "priority": "high"}],
            "thoughts": [{"id": 2, "title": "Идея", "body": "Идея", "context": "Личное", "date": "2026-11-02", "titleAuto": true, "pinned": false}],
            "checkins": [{"at": 1_793_600_000_000_i64, "mood": 4, "energy": 3, "stress": 2, "note": "", "tags": ["Работа", "Боль", "Дача"]}],
            "stepLogs": [{"date": "2026-11-02", "count": 8000, "source": "health-connect", "origins": ["com.example.steps"], "dayStartMinutes": 0}],
            "workouts": [{
                "id": 3, "name": "Ноги", "date": "2026-11-02", "time": "18:00", "duration": 50, "done": true, "effort": 4,
                "trainingKey": "secret-key", "goalKeys": ["secret-goal"],
                "entries": [
                    {"exerciseKey": "a", "name": "Приседания", "unit": "раз", "plannedValue": 12, "value": 12, "done": true},
                    {"exerciseKey": "b", "name": "Жим", "unit": "кг", "plannedValue": 60, "sets": 3, "value": 62.5, "done": false, "setResults": [
                        {"value": 60, "reps": 8, "done": true}, {"value": 62.5, "reps": 6, "done": true}, {"value": null, "done": false}
                    ]},
                    {"exerciseKey": "c", "name": "Бег", "unit": "км", "plannedValue": 5, "value": null, "done": false}
                ]
            }],
            "trainingGoals": [{"id": 4, "name": "Приседать 20 раз", "title": "Приседать 20 раз", "kind": "result", "calculation": "latest", "focus": "Тренировки", "unit": "тренировок", "baseline": 8, "current": 14, "target": 20, "from": "2026-10-01", "until": "2026-12-31", "goalKey": "secret-goal", "history": []}],
            "illnessLogs": [
                {"id": 5, "date": "2026-10-29", "until": "2026-11-01", "note": ""},
                {"id": 6, "date": "2026-10-01", "until": "2026-10-03", "note": ""},
                {"id": 7, "date": "2026-10-30", "until": null, "note": ""}
            ],
            "financeLogs": [
                {"id": 8, "date": "2026-11-02", "type": "expense", "amount": 900, "currency": "KZT", "category": "Еда", "note": "", "accountKey": "secret-account"},
                {"id": 9, "date": "2026-11-02", "type": "income", "amount": 5000, "currency": "KZT", "category": "Начальный остаток", "note": "", "openingCredit": true},
                {"id": 10, "date": "2026-11-02", "type": "expense", "amount": 100, "currency": "KZT", "category": "Дача", "note": ""}
            ],
            "archiveItems": [
                {"id": 11, "name": "Маяк", "category": "Книги", "kind": "book", "date": "2026-11-02", "status": "status-3", "statusPhase": "active", "rating": 4.5, "ratingMax": 5, "genres": ["Роман"], "progress": {"current": 120, "total": 340}},
                {"id": 12, "name": "Путь", "category": "Импорт", "date": "2026-11-02", "rating": null, "ratingMax": 5, "progress": {"current": 0, "total": null}}
            ]
        })
    }

    #[test]
    fn records_read_as_sentences_without_the_marks_of_the_app() {
        let export = |language| {
            markdown(
                &detailed(),
                Some("2026-11-01"),
                Some("2026-11-30"),
                "x",
                language,
            )
            .0
        };
        let russian = export(Language::Russian);
        for expected in [
            "Название: Отчёт; Проект: Работа; Приоритет: высокий",
            "Название: Идея; Текст: Идея\n",
            "Метки: Работа, Боль, Дача",
            "Сложность: 4 из 5",
            "Упражнения: Приседания (план 12 раз, факт 12 раз), Жим (план 60 кг, подходов 3, факт 60 кг × 8, 62.5 кг × 6), Бег (план 5 км, не выполнено)",
            "Начальное значение: 8; Сейчас: 14; Цель: 20; Единица: тренировок; Срок: 2026-12-31",
            "- 2026-10-29 · Последний день: 2026-11-01",
            "- 2026-10-30 · Последний день: не указан",
            "Тип: расход; Сумма: 900; Валюта: KZT; Категория: Еда",
            "Название: Маяк; Вид: книга; Статус: в работе; Категория: Книги; Жанры: Роман; Прогресс: 120 из 340; Оценка: 4.5 из 5",
            "Название: Путь; Категория: Импорт\n",
        ] {
            assert!(russian.contains(expected), "{expected}\n{russian}");
        }
        assert!(!russian.contains("2026-10-01"), "the illness ended before");
        let mut english = export(Language::English);
        for expected in [
            "Priority: high",
            "Tags: Work, Pain, Дача",
            "Effort: 4 of 5",
            "Exercises: Приседания (planned 12 reps, result 12 reps), Жим (planned 60 kg, sets 3, result 60 kg × 8, 62.5 kg × 6), Бег (planned 5 km, not done)",
            "Focus: Workouts; Starting value: 8; Now: 14; Goal: 20; Unit: workouts; Deadline: 2026-12-31",
            "Last day: 2026-11-01",
            "Last day: not set",
            "Type: expense; Amount: 900; Currency: KZT; Category: Food",
            "Category: Opening balance",
            "Kind: book; Status: in progress; Category: Books",
            "Progress: 120 of 340; Rating: 4.5 of 5",
            "Category: Imported",
        ] {
            assert!(english.contains(expected), "{expected}\n{english}");
        }
        for text in [&russian, &english] {
            for inner in [
                "secret",
                "Key",
                "health-connect",
                "com.example",
                "{",
                "[",
                "null",
            ] {
                assert!(!text.contains(inner), "{inner} must stay inside\n{text}");
            }
        }
        for own in [
            "Отчёт",
            "Работа",
            "Идея",
            "Дача",
            "Ноги",
            "Приседания",
            "Приседать 20 раз",
            "Жим",
            "Бег",
            "Маяк",
            "Роман",
            "Путь",
        ] {
            english = english.replace(own, "");
        }
        assert!(
            !english.chars().any(|c| ('А'..='я').contains(&c)),
            "Russian words in the English export\n{english}"
        );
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
