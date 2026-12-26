import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import {
  setCompletionIcon,
  setScheduleCompletionIcon,
} from "../src/features/workspace/completion-icon.js";

const dom = new JSDOM(
  '<button aria-pressed="true">✓<i data-lucide="check"></i></button>',
);
const button = dom.window.document.querySelector("button");
setCompletionIcon(button, true);
assert.equal(button.childNodes.length, 1, "No duplicate text or icon");
assert.equal(button.textContent, "");
assert.equal(
  button.firstElementChild.namespaceURI,
  "http://www.w3.org/2000/svg",
);
assert.equal(button.querySelectorAll("path").length, 1);
const first = button.firstElementChild;
setCompletionIcon(button, true);
assert.equal(
  button.firstElementChild,
  first,
  "Refreshing preserves a single mark",
);
for (let i = 0; i < 100; i++) {
  setCompletionIcon(button, false);
  assert.equal(button.childNodes.length, 0);
  assert.equal(button.getAttribute("aria-pressed"), "false");
  setCompletionIcon(button, true);
  assert.equal(button.childNodes.length, 1);
}
assert.equal(button.querySelector("svg").getAttribute("aria-hidden"), "true");
setScheduleCompletionIcon(button, false);
assert.ok(button.querySelector("rect"), "Empty schedule square stays visible");
assert.equal(button.querySelector("path"), null);
setScheduleCompletionIcon(button, true);
assert.equal(button.querySelectorAll("rect").length, 1);
assert.equal(button.querySelectorAll("path").length, 1);
assert.equal(
  button.querySelector("path").getAttribute("d"),
  "M8 8 16 16 M16 8 8 16",
);
setScheduleCompletionIcon(button, false);
assert.equal(button.querySelector("path"), null);
assert.ok(button.querySelector("rect"));
dom.window.close();
console.log(
  "Completion icon: one vector mark, no duplicate text, 100 repeated toggles passed.",
);
