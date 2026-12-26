import assert from "node:assert/strict";
const values = new Map();
Object.defineProperty(globalThis, "localStorage", {
  configurable: true,
  value: {
    getItem: (key) => values.get(key) || null,
    setItem: (key, value) => values.set(key, value),
  },
});
Object.defineProperty(globalThis, "navigator", {
  configurable: true,
  value: { language: "ru-RU" },
});
const {
  errorText,
  interfaceLanguage,
  rememberInterfaceLanguage,
  interfaceMessage,
} = await import("../src/features/workspace/ui-language.js");
assert.equal(interfaceLanguage(), "ru");
rememberInterfaceLanguage("en");
assert.equal(interfaceLanguage(), "en");
assert.equal(values.get("orvim-interface-language"), "en");
assert.equal(interfaceMessage("858 ккал"), "858 calories");
assert.equal(
  interfaceMessage("Error: Повреждена копия."),
  "Error: The backup is damaged.",
);
assert.equal(
  interfaceMessage("Набор не записан: Повреждена копия."),
  "The set was not saved: The backup is damaged.",
);
assert.equal(
  interfaceMessage("Не удалось связаться с GitHub. Проверьте интернет."),
  "Could not reach GitHub. Check your internet connection.",
);
// People see what went wrong, not the name of a JavaScript class.
assert.equal(errorText(Error("Повреждена копия.")), "Повреждена копия.");
assert.equal(errorText("Error: Повреждена копия."), "Повреждена копия.");
assert.equal(errorText("ПК недоступен."), "ПК недоступен.");
rememberInterfaceLanguage("ru");
assert.equal(interfaceMessage("858 ккал"), "858 ккал");
rememberInterfaceLanguage("system");
assert.equal(interfaceLanguage(), "ru");
navigator.language = "en-US";
assert.equal(interfaceLanguage(), "en");
// The first language of the system that Orvim speaks; English for the rest.
for (const [languages, expected] of [
  [["de-DE", "en-US"], "en"],
  [["de-DE", "ru-RU", "en-US"], "ru"],
  [["kk-KZ", "en-US"], "ru"],
  [["fr-FR"], "en"],
]) {
  navigator.languages = languages;
  navigator.language = languages[0];
  assert.equal(interfaceLanguage(), expected, languages.join());
}
delete navigator.languages;
navigator.language = "ru-RU";
rememberInterfaceLanguage("en");
const restarted =
  await import("../src/features/workspace/ui-language.js?restart");
assert.equal(restarted.interfaceLanguage(), "en");
console.log(
  "Interface language: explicit choice overrides the OS, startup cache and errors passed",
);
