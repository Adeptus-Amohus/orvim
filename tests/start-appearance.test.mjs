import assert from "node:assert/strict";
const values = new Map();
let restricted = false,
  systemDark = false;
Object.defineProperty(globalThis, "localStorage", {
  configurable: true,
  value: {
    getItem(key) {
      if (restricted) throw Error("Restricted");
      return values.get(key) ?? null;
    },
    setItem(key, value) {
      if (restricted) throw Error("Restricted");
      values.set(key, value);
    },
  },
});
globalThis.window = { matchMedia: () => ({ matches: systemDark }) };
const { rememberAppearance, startAppearance } =
  await import("../src/features/workspace/start-appearance.js");
assert.equal(startAppearance(), "light");
systemDark = true;
assert.equal(startAppearance(), "dark", "nothing chosen yet: as the system");
rememberAppearance("light");
assert.equal(startAppearance(), "light", "the choice is above the system");
rememberAppearance("dark");
systemDark = false;
assert.equal(startAppearance(), "dark");
rememberAppearance("system");
assert.equal(startAppearance(), "light");
restricted = true;
rememberAppearance("dark");
assert.equal(startAppearance(), "light", "without storage: as the system");
console.log(
  "Start screen: chosen look, system look, restricted storage passed",
);
