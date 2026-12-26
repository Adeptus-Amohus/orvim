// The chosen interface language. A file of its own, without the dictionaries:
// the loading screen reads it before the workspace has been parsed.
const languageKey = "orvim-interface-language";
let rememberedLanguage;
// Where Russian is widely read it stays the first choice.
const readsRussian = /^(?:ru|be|kk|ky|tg|tt|uz)\b/i;
/**
 * The first language of the system that Orvim speaks, or English.
 * @returns {"ru" | "en"}
 */
export function systemLanguage() {
  for (const locale of [navigator.language, ...(navigator.languages || [])]) {
    if (/^en\b/i.test(locale)) return "en";
    if (readsRussian.test(locale)) return "ru";
  }
  return "en";
}
/** @param {string} mode */
export function rememberInterfaceLanguage(mode) {
  if (!["ru", "en", "system"].includes(mode) || rememberedLanguage === mode)
    return;
  rememberedLanguage = mode;
  try {
    localStorage.setItem(languageKey, mode);
  } catch {
    /* Restricted storage. */
  }
}
/** @returns {"ru" | "en"} */
export function interfaceLanguage() {
  let mode = rememberedLanguage;
  if (!mode)
    try {
      mode = localStorage.getItem(languageKey) || undefined;
    } catch {
      /* Use system. */
    }
  return mode === "en" || mode === "ru" ? mode : systemLanguage();
}
