import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";
import {
  comparisonWords,
  englishLabels,
  translateAdditionalLabel,
} from "../src/features/workspace/english-labels.js";
const t = (s) => englishLabels[s] || translateAdditionalLabel(s, t);
assert.equal(t("Мой день"), "My day");
assert.equal(t("Б 12 · Ж 5 · У 40 г"), "P 12 · F 5 · C 40 g");
assert.equal(t("2026-11-03: 3,101 шагов"), "2026-11-03: 3,101 steps");
assert.equal(
  t("Начало дня в 22:00 · питание, сон, шаги и тренировки"),
  "Day starts at 22:00 · nutrition, sleep, steps and workouts",
);
assert.equal(t("Изменить задачу: Купить хлеб"), "Edit task: Купить хлеб");
assert.equal(t("Действия с записью: Мой обед"), "Entry actions: Мой обед");
assert.equal(t("Дней с данными: 3 / 30"), "Days with data: 3 / 30");
assert.equal(t("Произвольная личная заметка"), null);
for (const [source, expected] of [
  // An American reads "calories", and one of them is "1 calorie".
  ["858 ккал", "858 calories"],
  ["1 234,5 ккал", "1 234,5 calories"],
  ["1 ккал", "1 calorie"],
  ["2600 ккал в день", "2600 calories per day"],
  ["2000 мл в день", "2000 ml per day"],
  ["75,5 кг", "75,5 kg"],
  ["100 г", "100 g"],
  ["8.5 ч", "8.5 h"],
  ["10 км", "10 km"],
  ["12 раз", "12 reps"],
  ["3 подхода", "3 sets"],
  ["3,100 шагов", "3,100 steps"],
  ["90 с", "90 s"],
  ["Копий: 24 · последняя 11/7/2026", "Backups: 24 · latest 11/7/2026"],
  ["Nov 7 · 8 h · изменить", "Nov 7 · 8 h · edit"],
  ["БЖУ", "P/F/C"],
  ["Статус:", "Status:"],
  ["Error: Некорректный период данных.", "Error: Invalid data period."],
  ["Доступно: шаги, сон, тренировки.", "Available: steps, sleep, workouts."],
  ["Изменить задачу: 858 ккал", "Edit task: 858 ккал"],
])
  assert.equal(t(source), expected, source);
// Composed captions: numbers and names stay, only the words of the app change.
for (const [source, expected] of [
  ["1 подход", "1 set"],
  ["1 месяц", "1 month"],
  ["10 дней", "10 days"],
  ["1 выполнено ›", "1 completed ›"],
  ["Показано 200 из 650", "Showing 200 of 650"],
  ["Найдено: 5 · Выбрано: 1", "Found: 5 · Selected: 1"],
  ["Доступно: 12 · Выбрано: 3", "Available: 12 · Selected: 3"],
  ["Образец: Сон · Упражнений: 4", "Source session: Сон · Exercises: 4"],
  ["Убрать из контекста: Сон + задачи", "Remove from context: Сон + tasks"],
  ["Сохранено в проекте «Сон: режим»", "Saved to project “Сон: режим”"],
  ["Сохранено из шаблона · 1 задача", "Added from template · 1 task"],
  ["Dec 25 — ещё болею", "Dec 25 — still ill"],
  ["0 / 3 · болезнь: 1", "0 / 3 · ill: 1"],
  [
    "Дней с данными: 23 / 31 · болезнь: 1. Пропуски в эти дни не оцениваются.",
    "Days with data: 23 / 31 · ill: 1. Missed goals on those days are not counted.",
  ],
  ["240 ккал · Б 24 · Ж 7 · У 19", "240 calories · P 24 · F 7 · C 19"],
  [
    "150 г · 240 ккал · Б 24 · Ж 7 · У 19",
    "150 g · 240 calories · P 24 · F 7 · C 19",
  ],
  [
    "Недостаточно средств на счёте «Карта» на 05.02.2026. Изменение не сохранено.",
    "Not enough money in “Карта” on Feb 5, 2026. The change was not saved.",
  ],
  [
    "Изменение веса: Feb 2 — 80 кг, Feb 9 — 78.5 кг",
    "Weight over time: Feb 2 — 80 kg, Feb 9 — 78.5 kg",
  ],
  [
    "На счёте «Карта» не хватает 200.00 KZT для операции от 02.10.2026 на 1200.00 KZT. Добавьте доход или исправьте эту операцию.",
    "“Карта” is 200.00 KZT short for the Oct 2, 2026 transaction of 1200.00 KZT. Add income or correct that transaction.",
  ],
  ["Сон: 52%. Открыть цель", "Сон: 52%. Open goal"],
  ["К цели: +5 раз", "To goal: +5 reps"],
  ["Удалить категорию: Сон", "Delete category: Сон"],
  // The name of a field and of a record come in the words of the interface.
  ["Различается: Hours of sleep", "Differs: Hours of sleep"],
  ["Новая запись · Счета · Сон", "New entry · Accounts · Сон"],
  ["Версия 0.4.60 · установлена", "Version 0.4.60 · installed"],
  [
    "Доступна версия 0.4.65. Откройте страницу выпуска для ручной установки. Автоматический канал ещё не подключён.",
    "Version 0.4.65 is available. Open the release page to install it yourself. Automatic installation is not set up yet.",
  ],
  [
    "Новых записей: 0. Обновлено: 1. Нет доступа: сон. Нет доступа: тренировки",
    "New records: 0. Updated: 1. No access: sleep. No access: workouts",
  ],
  [
    "Установлена версия 0.4.60. Подлинность манифеста подтверждена.",
    "Installed version 0.4.60. The manifest signature is verified.",
  ],
  [
    "Новых записей: 3. Обновлено: 2. Ручные записи сохранены: 1. Шаги не обновились. Проверьте доступ и повторите позже. Тренировка длиннее суток пропущена",
    "New records: 3. Updated: 2. Manual entries kept: 1. Steps were not updated. Check access and try again later. A workout longer than a day was skipped",
  ],
  [
    "Сохранено событий: 2. Не отправлено: 1. Не удалось отправить событие.",
    "Events saved: 2. Not sent: 1. Could not send the event.",
  ],
])
  assert.equal(t(source), expected, source);
// What a person writes is never a caption, even with a unit or a familiar word.
for (const text of [
  "Пробежать 5 км",
  "Купить 2 кг муки и 3 л молока",
  "К цели: шаг за шагом",
  "Изменение веса: минус 2 кг за месяц",
  "Изменение веса: было 80, стало 78 кг",
  "Итоги: доходы выросли, расходы упали",
  "Собрать вещи",
  "Проверить документы",
  "Витамины",
  "Вес",
  ...Object.keys(comparisonWords),
])
  assert.equal(t(text), null, text);
for (const [source, translated] of Object.entries(englishLabels)) {
  assert.ok(translated.trim(), `Empty translation: ${source}`);
  assert.ok(
    !/[А-Яа-яЁё]/.test(translated),
    `Russian translation value: ${source}`,
  );
}
for (const translated of [
  ...Object.values(englishLabels),
  ...Object.values(comparisonWords),
])
  assert.doesNotMatch(translated, /\bkcal\b|cancelled/i, translated);
// A repeated key silently replaces the first translation: read the sources.
const places = new Map();
for (const name of ["english-extra-labels.js", "english-labels.js"]) {
  const file = new URL("../src/features/workspace/" + name, import.meta.url);
  const source = ts.createSourceFile(
    name,
    readFileSync(file, "utf8"),
    ts.ScriptTarget.Latest,
    true,
  );
  const visit = (node) => {
    if (ts.isFunctionDeclaration(node)) return;
    if (
      ts.isPropertyAssignment(node) &&
      ts.isStringLiteralLike(node.initializer)
    ) {
      const phrase = node.name.text;
      assert.ok(
        !places.has(phrase),
        `Repeated phrase: ${phrase} (${places.get(phrase)}, ${name})`,
      );
      assert.ok(node.initializer.text.trim(), `Empty translation: ${phrase}`);
      places.set(phrase, name);
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
}
assert.ok(places.size >= Object.keys(englishLabels).length);
console.log(
  "English labels, status messages, units and preserved user titles passed",
);
