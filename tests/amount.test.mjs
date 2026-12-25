import assert from "node:assert/strict";
import {
  parseAmount,
  parseNumber,
  plainAmount,
} from "../src/features/workspace/amount.js";
import { countedWord } from "../src/features/workspace/formatters.js";

for (const [text, value] of [
  ["1500", 1500],
  ["1500,5", 1500.5],
  ["1500.50", 1500.5],
  ["1 500", 1500],
  ["1\u00a0500,50", 1500.5],
  ["1\u202f234\u202f567,89", 1234567.89],
  ["12 000 ₸", 12000],
  ["$1,500.50", 1500.5],
  ["1.234,56", 1234.56],
  ["1,234,567.89", 1234567.89],
  ["1.234.567", 1234567],
  ["1'500.00", 1500],
  ["-1 500 ₸", 1500],
  ["− 990 KZT", 990],
  ["1500 руб.", 1500],
  ["0", 0],
  ["0,05", 0.05],
  // Unclear input is refused, never guessed.
  ["1,500", null],
  ["1.500", null],
  ["12,345", null],
  ["1 50", null],
  ["1 5000", null],
  ["1.2,3.4", null],
  ["Покупка 1 500 ₸, остаток 3 000 ₸", null],
  ["1 500 2 000 ₸ 1", null],
  [".5", null],
  ["сто", null],
  ["", null],
  [null, null],
])
  assert.equal(parseAmount(text), value, `amount «${text}»`);
// English thousands are written with a comma, so there it is not unclear.
assert.equal(parseAmount("1,500", true), 1500);
assert.equal(parseAmount("0,500", true), null);
assert.equal(parseAmount("1.500", true), null);

for (const [text, signed, value] of [
  ["72,5 кг", false, 72.5],
  ["72.500", false, 72.5],
  ["1 500", false, 1500],
  ["-5", false, null],
  ["-5,5", true, -5.5],
  ["5 из 10", false, null],
])
  assert.equal(parseNumber(text, signed), value, `number «${text}»`);

assert.equal(plainAmount(1500.5), "1500,5");
assert.equal(plainAmount(1500.5, true), "1500.5");
assert.deepEqual(
  [0, 1, 2, 5, 11, 12, 21, 22, 25, 101, 111, 114].map((n) =>
    countedWord(n, "запись", "записи", "записей"),
  ),
  [
    "записей",
    "запись",
    "записи",
    "записей",
    "записей",
    "записей",
    "запись",
    "записи",
    "записей",
    "запись",
    "записей",
    "записей",
  ],
);
console.log("amount: ok");
