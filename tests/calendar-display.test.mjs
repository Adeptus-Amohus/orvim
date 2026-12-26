import assert from "node:assert/strict";
import { test } from "node:test";
import { calendarEventBox } from "../src/features/workspace/calendar-display.js";

test("short appointments retain a visible hit area without changing their times", () => {
  for (const duration of [5, 10, 15]) {
    const start = 840,
      end = start + duration;
    const box = calendarEventBox(start, end);
    assert.equal(box.height, 44);
    assert.equal(box.top, 505);
    assert.equal(end - start, duration);
  }
});
test("late short appointments keep their exact time anchor", () => {
  for (const day of [0, 1, 2]) {
    const box = calendarEventBox(day * 1440 + 1435, (day + 1) * 1440);
    assert.equal(box.height, 44);
    assert.equal(box.top, Math.round((day * 1440 + 1435) * 0.6) + 1);
    assert.ok(box.bottom <= (day + 1) * 864 + 44);
  }
});
test("long appointments preserve the time-grid scale", () => {
  assert.deepEqual(calendarEventBox(600, 780), {
    top: 361,
    height: 106,
    bottom: 467,
  });
});
