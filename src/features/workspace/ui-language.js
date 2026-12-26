import { englishLabels, translateAdditionalLabel } from "./english-labels.js";
import { interfaceLanguage } from "./interface-language.js";
export {
  interfaceLanguage,
  rememberInterfaceLanguage,
  systemLanguage,
} from "./interface-language.js";

export function interfaceMessage(value, language = interfaceLanguage()) {
  if (language !== "en") return value;
  const translate = (text) =>
    englishLabels[text] || translateAdditionalLabel(text, translate);
  return translate(String(value)) || String(value);
}
/** What went wrong, in the app's own words: without the technical "Error:". */
export function errorText(error) {
  return String(error?.message || error).replace(/^(?:Error:\s*)+/, "");
}
