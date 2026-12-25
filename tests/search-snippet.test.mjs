import assert from "node:assert/strict";
import { searchSnippet } from "../src/features/workspace/experience-model.js";
import { searchable } from "../src/features/workspace/search-highlight.js";
assert.equal(
  searchSnippet("купить лампочки", "купить лампочки", "лампочки"),
  "",
  "a one-line thought is its own title",
);
assert.equal(
  searchSnippet("Полки", "Полки\nСветлее и дешевле.", "полки"),
  "Светлее и дешевле.",
);
assert.equal(
  searchSnippet("Встреча", "Взять договор", "договор"),
  "Взять договор",
);
assert.equal(searchSnippet("Встреча", undefined, "встреча"), "");
const long = "слово ".repeat(60),
  start = searchSnippet("Другое", long, "нет такого");
assert.ok(
  start.endsWith("…") && start.length < 140,
  "a cut text shows that it is cut",
);
const middle = searchSnippet("Другое", long + "ключ " + long, "ключ");
assert.ok(/^….*ключ.*…$/.test(middle));
console.log("Search results: title is not repeated, cut texts are marked");
assert.equal(searchable("Ёлка и СЧЁТ"), "елка и счет");
assert.equal(searchable(undefined), "");
for (const query of ["счет", "счёт"])
  assert.ok(
    /^….*счёт.*…$/.test(
      searchSnippet("Другое", long + "счёт за свет " + long, query),
    ),
    "«ё» and «е» are one letter for search",
  );
console.log("Search treats «ё» and «е» as one letter");
