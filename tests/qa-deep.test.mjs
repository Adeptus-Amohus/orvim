// Deep QA (December 2026): edge cases of AI change application, task days
// and the personal project, run in plain Node without a browser.
import assert from "node:assert/strict";
import {
  proposedSnapshot,
  taskDay,
  personalProject,
  legacyPersonalProject,
  safeObject,
} from "../src/features/workspace/changes.js";

let count = 0;
const check = (value, message) => {
  assert.ok(value, message);
  count++;
};
const throws = (fn, message) => {
  assert.throws(fn, message);
  count++;
};

function snapshot() {
  return {
    revision: 1,
    covers: [[5, "data:image/png;base64,AAAA"]],
    data: {
      nextId: 100,
      selectedDate: "2026-12-17",
      uiPreferences: { databaseCollections: [] },
      archiveCategories: ["Книги"],
      tasks: [
        {
          id: 1,
          title: "Позвонить",
          context: "Ремонт",
          date: "2026-12-17",
          done: false,
        },
      ],
      events: [
        {
          id: 2,
          title: "Встреча",
          context: "Ремонт",
          date: "2026-12-17",
          start: "10:00",
          end: "11:00",
          tone: "pine",
        },
      ],
      projects: [
        { id: 3, name: personalProject, system: "unassigned", tone: "neutral" },
        { id: 4, name: "Ремонт", description: "", tone: "sun" },
      ],
      thoughts: [],
      archiveItems: [{ id: 5, name: "Книга", category: "Книги", date: "" }],
      sleepLogs: [{ date: "2026-12-16", hours: 7, quality: 3, note: "" }],
      foodLogs: [],
      waterLogs: [],
      workouts: [],
      trainingGoals: [],
      financeLogs: [],
      exercises: [],
      stepLogs: [],
    },
  };
}
const upsert = (collection, data, id = null) => ({
  operation: "upsert",
  collection,
  id,
  data: typeof data === "string" ? data : JSON.stringify(data),
});

// 1. The input snapshot is never mutated, even when a later change fails.
{
  const before = snapshot();
  const frozen = JSON.stringify(before);
  throws(() =>
    proposedSnapshot(before, [
      upsert("tasks", {
        title: "Новая",
        context: personalProject,
        done: false,
      }),
      { operation: "delete", collection: "tasks", id: 999 },
    ]),
  );
  check(JSON.stringify(before) === frozen, "snapshot untouched after failure");
  proposedSnapshot(before, [
    { operation: "delete", collection: "tasks", id: 1 },
  ]);
  check(JSON.stringify(before) === frozen, "snapshot untouched after success");
}

// 2. Structure: limits, unknown keys, unsupported collections and operations.
throws(() => proposedSnapshot(snapshot(), "x"));
throws(() =>
  proposedSnapshot(
    snapshot(),
    Array.from({ length: 101 }, () =>
      upsert("thoughts", {
        title: "x",
        body: "",
        context: "Личное",
        date: "2026-12-17",
      }),
    ),
  ),
);
throws(() => proposedSnapshot(snapshot(), [null]));
throws(() => proposedSnapshot(snapshot(), [[]]));
throws(() =>
  proposedSnapshot(snapshot(), [{ ...upsert("tasks", {}), extra: 1 }]),
);
for (const collection of [
  "uiPreferences",
  "settings",
  "connections",
  "nextId",
  "__proto__",
])
  throws(
    () => proposedSnapshot(snapshot(), [upsert(collection, { title: "x" })]),
    collection,
  );
throws(() =>
  proposedSnapshot(snapshot(), [{ ...upsert("tasks", {}), operation: "drop" }]),
);

// 3. Bad data payloads are refused instead of creating empty records.
for (const data of ["[]", "5", '"x"', "{", "", "true"])
  throws(
    () => proposedSnapshot(snapshot(), [upsert("tasks", data)]),
    "data " + data,
  );
{
  let result = null,
    error = null;
  try {
    result = proposedSnapshot(snapshot(), [upsert("tasks", "null")]);
  } catch (e) {
    error = e;
  }
  // Rust rejects this first; the JS layer must not add a blank task either.
  check(
    error || result.data.tasks.length === 1,
    "data=null must not create a blank task (got " +
      JSON.stringify(result?.data.tasks.at(-1)) +
      ")",
  );
}

// 4. Prototype pollution and forbidden keys.
for (const data of [
  '{"__proto__":{"polluted":1},"title":"x"}',
  '{"constructor":{"prototype":{"polluted":1}}}',
])
  throws(() => proposedSnapshot(snapshot(), [upsert("tasks", data)]), data);
check({}.polluted === undefined, "Object prototype stays clean");
check(!safeObject({ a: [{ b: { constructor: 1 } }] }), "nested forbidden key");
check(safeObject({ a: [1, "x", null] }), "ordinary nested data");

// 5. Identifiers, links and protected records.
throws(() =>
  proposedSnapshot(snapshot(), [upsert("tasks", { title: "x", id: 7 }, 1)]),
);
throws(() =>
  proposedSnapshot(snapshot(), [upsert("tasks", { title: "x" }, 999)]),
);
throws(() =>
  proposedSnapshot(snapshot(), [
    { operation: "delete", collection: "projects", id: 3 },
  ]),
);
throws(() =>
  proposedSnapshot(snapshot(), [upsert("projects", { name: "Другое" }, 3)]),
);
throws(
  () =>
    proposedSnapshot(snapshot(), [
      { operation: "delete", collection: "tasks", id: "1" },
    ]),
  "string id is not a number id",
);

// 6. Field rules: dates, times, numbers.
for (const date of [
  "2026-02-30",
  "2026-13-01",
  "17.12.2026",
  "2026-12-17T10:00",
])
  throws(
    () =>
      proposedSnapshot(snapshot(), [
        upsert("tasks", {
          title: "x",
          context: personalProject,
          date,
          done: false,
        }),
      ]),
    date,
  );
{
  const result = proposedSnapshot(snapshot(), [
    upsert("tasks", {
      title: "Без даты",
      context: personalProject,
      date: "",
      done: false,
    }),
  ]);
  const task = result.data.tasks.at(-1);
  check(
    task.date === "" && task.id === 100 && result.data.nextId === 101,
    "undated task gets the next id",
  );
  check(/^\d{4}-\d{2}-\d{2}$/.test(task.createdDate), "createdDate is stamped");
}
throws(
  () =>
    proposedSnapshot(snapshot(), [
      upsert("events", {
        title: "x",
        context: "Ремонт",
        date: "",
        start: "10:00",
        end: "11:00",
        tone: "sun",
      }),
    ]),
  "events still need a date",
);
for (const start of ["24:00", "9:00", "10:60", "10:00:00"])
  throws(
    () =>
      proposedSnapshot(snapshot(), [
        upsert("events", {
          title: "x",
          context: "Ремонт",
          date: "2026-12-17",
          start,
          end: "11:00",
          tone: "sun",
        }),
      ]),
    start,
  );

// 7. Side effects: deleting a project moves its tasks; renaming follows them.
{
  const result = proposedSnapshot(snapshot(), [
    { operation: "delete", collection: "projects", id: 4 },
  ]);
  check(
    result.data.tasks[0].context === personalProject,
    "orphan task goes to the personal project",
  );
  check(
    result.data.events[0].context === personalProject,
    "orphan event goes to the personal project",
  );
}
{
  const result = proposedSnapshot(snapshot(), [
    upsert("projects", { name: "Кухня" }, 4),
  ]);
  check(result.data.tasks[0].context === "Кухня", "rename follows tasks");
}
{
  const result = proposedSnapshot(snapshot(), [
    { operation: "delete", collection: "archiveItems", id: 5 },
  ]);
  check(result.covers.length === 0, "deleting an item drops its cover");
}
{
  const result = proposedSnapshot(snapshot(), [
    upsert("tasks", { title: "x", context: "Личное", date: "", done: false }),
  ]);
  check(
    result.data.tasks.at(-1).context === personalProject,
    "Личное maps to the personal project",
  );
}
throws(
  () =>
    proposedSnapshot(snapshot(), [
      upsert("sleepLogs", { date: "2026-12-15", hours: 6 }, "2026-12-16"),
    ]),
  "sleep date change needs a new record",
);

// 8. taskDay: legacy and current personal project names.
check(
  taskDay({ date: "2026-12-01", context: "x", createdDate: "2026-11-01" }) ===
    "2026-12-01",
  "dated task",
);
for (const context of ["", "Личное", personalProject, legacyPersonalProject])
  check(
    taskDay({ date: "", context, createdDate: "2026-11-01" }) === "2026-11-01",
    "personal " + context,
  );
check(
  taskDay({ date: "", context: "Ремонт", createdDate: "2026-11-01" }) === "",
  "project task without date",
);

console.log(`Deep QA checks passed: ${count}`);
