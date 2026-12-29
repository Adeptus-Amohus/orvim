import test from "node:test";
import assert from "node:assert/strict";
import {
  balanceOn,
  lossOf,
  proposedSnapshot,
  repeatedOperations,
} from "../src/features/workspace/changes.js";
import {
  backdateAccounts,
  openingAmount,
} from "../src/features/workspace/finance-ledger.js";

const names =
  "tasks events projects sleepLogs foodLogs workouts recoveryLogs waterLogs trainingGoals archiveItems savedMeals taskTemplates thoughts financeLogs exercises stepLogs weightLogs illnessLogs checkins".split(
    " ",
  );
const empty = (extra = {}) => ({
  covers: [],
  data: {
    ...Object.fromEntries(names.map((name) => [name, []])),
    archiveCategories: ["Фильмы"],
    financeCategories: [],
    nextId: 100,
    uiPreferences: {},
    ...extra,
  },
});
const upsert = (collection, data) => ({
  operation: "upsert",
  collection,
  id: null,
  data: JSON.stringify(data),
});
const spent = (date, amount, type = "expense", accountKey = "new-1") =>
  upsert("financeLogs", {
    date,
    type,
    amount,
    currency: "KZT",
    category: "Еда",
    note: "",
    accountKey,
  });
const statement = [
  upsert("financeAccounts", {
    key: "new-1",
    name: "Kaspi *1234",
    currency: "KZT",
    from: "2026-11-01",
    opening: 1000,
    closing: 1700,
  }),
  // The bank lists the purchase above the money it was made with.
  spent("2026-11-05", 1500),
  spent("2026-11-05", 2500, "income"),
  spent("2026-11-07", 150),
  spent("2026-11-07", 150),
];
test("a statement of the last month makes an account with its balance", () => {
  const { data } = proposedSnapshot(empty(), statement),
    [account] = data.uiPreferences.financeAccounts;
  assert.equal(account.from, "2026-11-01");
  assert.equal(openingAmount(data.financeLogs, account), 1000);
  assert.equal(balanceOn(data, account, "2026-11-07"), 1700);
  assert.equal(data.financeLogs.length, 5);
});
test("the same statement again adds nothing", () => {
  const first = proposedSnapshot(empty(), statement);
  assert.deepEqual(
    [...repeatedOperations(first.data, statement)],
    [1, 2, 3, 4],
  );
  const longer = [...statement, spent("2026-11-07", 150)],
    skipped = repeatedOperations(first.data, longer);
  assert.equal(skipped.has(5), false, "a third equal purchase is a new one");
  const second = proposedSnapshot(first, longer, new Map(), { skipped });
  assert.equal(second.data.uiPreferences.financeAccounts.length, 1);
  assert.equal(second.data.financeLogs.length, 6);
});
test("older entries move the first day and keep the balance of today", () => {
  const accounts = [
      {
        key: "a",
        name: "Kaspi",
        currency: "KZT",
        opening: 0,
        from: "2026-12-29",
      },
    ],
    row = (id, date, type, amount) => ({
      id,
      date,
      type,
      amount,
      currency: "KZT",
      accountKey: "a",
      toAccountKey: "",
      legacyFinance: false,
    }),
    rows = [
      row(1, "2026-12-29", "income", 500),
      row(2, "2026-11-10", "expense", 300),
    ];
  let id = 10;
  const [moved] = backdateAccounts(accounts, rows, () => id++);
  assert.equal(accounts[0].from, "2026-11-10");
  assert.equal(moved.opening, 300);
  assert.equal(
    balanceOn({ financeLogs: rows }, accounts[0], "2026-12-29"),
    500,
  );
  assert.deepEqual(
    backdateAccounts(accounts, rows, () => id++),
    [],
  );
});
test("files go to projects, and pictures become covers", () => {
  const before = empty({
      projects: [
        { id: 5, name: "Ремонт", focus: "", description: "", target: 0 },
      ],
      archiveItems: [
        {
          id: 7,
          name: "Дюна",
          category: "Фильмы",
          date: "2026-12-01",
          rating: null,
          review: "",
        },
      ],
    }),
    hash = "ab".repeat(32),
    files = new Map([["f1", { name: "Смета.pdf", size: 5, hash }]]),
    changes = [
      upsert("projectFiles", {
        file: "f1",
        project: "ремонт",
        title: "",
        note: "",
      }),
      {
        ...upsert("archiveItems", { coverFile: "f2" }),
        id: 7,
      },
    ],
    covers = new Map([[1, { image: "data:image/jpeg;base64,AAAA" }]]),
    result = proposedSnapshot(before, changes, covers, { files }),
    added = result.data.archiveItems.find((item) => item.attachments);
  assert.deepEqual(added.attachments, [{ name: "Смета.pdf", size: 5, hash }]);
  assert.deepEqual(result.data.projects[0].materialIds, [added.id]);
  assert.deepEqual(result.covers, [[7, "data:image/jpeg;base64,AAAA"]]);
  assert.equal("coverFile" in result.data.archiveItems[0], false);
  const again = proposedSnapshot(result, changes, covers, { files });
  assert.equal(again.data.archiveItems.length, 2);
  assert.throws(
    () =>
      proposedSnapshot(before, [
        upsert("projectFiles", { file: "f9", project: "Ремонт" }),
      ]),
    /которого нет в сообщении/,
  );
});

test("taking away many records needs a second answer", () => {
  const { data } = empty({
      thoughts: [1, 2, 3].map((id) => ({ id, title: "t" + id, body: "b" })),
      projects: [{ id: 9, name: "P" }],
      tasks: Array.from({ length: 12 }, (_, i) => ({ id: 20 + i, title: "x" })),
    }),
    remove = (collection, id) => ({ operation: "delete", collection, id }),
    edit = (collection, id, values) => ({
      operation: "upsert",
      collection,
      id,
      data: JSON.stringify(values),
    }),
    all = [1, 2, 3].map((id) => remove("thoughts", id));
  assert.deepEqual(lossOf(data, all), {
    deleted: 3,
    emptied: 0,
    edited: 0,
    ask: true,
  });
  assert.equal(lossOf(data, all, new Set([0, 1])).ask, false);
  assert.equal(lossOf(data, [remove("projects", 9)]).ask, true);
  assert.equal(
    lossOf(
      data,
      [1, 2].map((id) => edit("thoughts", id, { body: " " })),
    ).emptied,
    2,
  );
  const renamed = data.tasks.map(({ id }) => edit("tasks", id, { title: "a" }));
  assert.equal(lossOf(data, renamed).ask, true);
  assert.equal(lossOf(data, renamed.slice(0, 9)).ask, false);
  assert.equal(lossOf(data, statement).ask, false);
});
