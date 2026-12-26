export {
  interfaceLanguage,
  rememberInterfaceLanguage,
  systemLanguage,
} from "./interface-language.js";
export function interfaceMessage(value: string, language?: string): string;
export function errorText(error: unknown): string;
