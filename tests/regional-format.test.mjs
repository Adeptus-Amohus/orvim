import assert from "node:assert/strict";
import {
  clockRange,
  clockText,
  hourText,
  regionFor,
  setRegion,
  shownAmount,
  shownUnit,
  storedAmount,
  weekDates,
  weekOffset,
} from "../src/features/workspace/regional-format.js";
import { widgetSnapshot } from "../src/features/workspace/widget-model.js";
import { analyzeLifePeriod } from "../src/features/workspace/life-period.js";

const plain = (text) => String(text).replaceAll("\u00a0", " ");
const sunday = new Date(2026, 11, 20, 12),
  wednesday = new Date(2026, 11, 23, 12);

// Russian stays exactly as it was.
setRegion(regionFor("ru"));
assert.equal(clockText("13:05"), "13:05");
assert.equal(clockRange("00:00", "24:00"), "00:00–24:00");
assert.equal(hourText(9), "09:00");
assert.equal(weekOffset(sunday), 6);
assert.equal(weekDates()[0].getDay(), 1);
assert.equal(shownUnit("кг"), "кг");
assert.equal(shownAmount(70.25), 70.25);
assert.equal(storedAmount("70.25"), 70.25);
assert.equal(storedAmount(""), null);
// Entered elsewhere as 155 lb: readable, and not rewritten when untouched.
assert.equal(shownAmount(70.30682), 70.3);
assert.equal(storedAmount("70.3", "кг", 70.30682), 70.30682);
assert.equal(
  analyzeLifePeriod("на этой неделе", wednesday).period.from,
  "2026-12-21",
);

setRegion(regionFor("en"));
for (const [value, text] of [
  ["00:00", "12:00 AM"],
  ["09:12", "9:12 AM"],
  ["12:00", "12:00 PM"],
  ["13:05", "1:05 PM"],
  ["24:00", "12:00 AM"],
  ["—", "—"],
  ["", ""],
  [undefined, undefined],
])
  assert.equal(
    value === undefined ? clockText() : plain(clockText(value)),
    text,
  );
// A time already shown keeps its half of the day.
for (const value of ["00:30", "06:09", "18:20"])
  assert.equal(clockText(clockText(value)), clockText(value));
for (const [start, end, text] of [
  ["10:00", "11:00", "10–11 AM"],
  ["12:00", "13:00", "12–1 PM"],
  ["11:00", "12:00", "11 AM–12 PM"],
  ["08:46", "14:46", "8:46 AM–2:46 PM"],
  ["23:00", "24:00", "11 PM–12 AM"],
  ["00:00", "24:00", "12 AM–12 AM"],
  ["23:00", "05:00", "11 PM–5 AM"],
  ["10:00", "09:00", "10 AM–9 AM"],
])
  assert.equal(plain(clockRange(start, end)), text);
assert.deepEqual([0, 9, 12, 13].map(hourText).map(plain), [
  "12 AM",
  "9 AM",
  "12 PM",
  "1 PM",
]);
assert.equal(weekOffset(sunday), 0);
assert.equal(weekDates()[0].getDay(), 0);
assert.equal(
  analyzeLifePeriod("this week", wednesday).period.from,
  "2026-12-20",
);
assert.equal(shownUnit("кг"), "lb");
assert.equal(shownUnit("км"), "км");
assert.equal(shownAmount(5, "км"), 5);
// Every weight a person can type comes back as typed.
for (let tenths = 1; tenths <= 30000; tenths++)
  assert.equal(shownAmount(storedAmount(String(tenths / 10))), tenths / 10);
assert.equal(storedAmount("154.3", "кг", 70), 70);

// The person's own choice is stronger than the language.
assert.deepEqual(
  regionFor("en", { clockFormat: "24", weekStart: "monday", weightUnit: "kg" }),
  regionFor("ru"),
);
assert.deepEqual(
  regionFor("ru", { clockFormat: "12", weekStart: "sunday", weightUnit: "lb" }),
  regionFor("en"),
);
assert.deepEqual(regionFor("ru", { clockFormat: "x" }), regionFor("ru"));
// Android widgets read the same choice.
const widget = (languageMode, uiPreferences) =>
  widgetSnapshot({ data: { languageMode, uiPreferences } });
assert.equal(widget("en").twelveHour, true);
assert.equal(widget("en", { clockFormat: "24" }).twelveHour, false);
assert.equal(widget("ru").sundayFirst, false);
console.log("regional-format: ok");

// The very first start on an English system: nothing saved, no language chosen.
const { createRequire } = await import("node:module"),
  require = createRequire(import.meta.url),
  { JSDOM, VirtualConsole } = require("jsdom"),
  failures = [],
  quiet = new VirtualConsole();
quiet.on("jsdomError", (error) => {
  if (!error.message.includes("Could not parse CSS stylesheet"))
    failures.push(error.message);
});
const started = new JSDOM(require("./fixture.cjs")(), {
  runScripts: "dangerously",
  pretendToBeVisual: true,
  virtualConsole: quiet,
  beforeParse(window) {
    Object.defineProperty(window.navigator, "language", { value: "en-US" });
    window.matchMedia = () => ({
      matches: false,
      addEventListener() {},
      removeEventListener() {},
    });
    Object.assign(window, { TextEncoder, Blob, Response });
    window.HTMLCanvasElement.prototype.getContext = () =>
      new Proxy({}, { get: () => () => ({ addColorStop() {} }) });
  },
});
assert.deepEqual(failures, []);
assert.match(
  started.window.document.querySelector("#local-time").textContent,
  /^\d{1,2}:\d\d\u00a0[AP]M$/,
);
started.window.close();
