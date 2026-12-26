export function regionFor(
  language: string,
  preferences?: Record<string, unknown>,
): { twelveHour: boolean; sundayFirst: boolean; pounds: boolean };
export function currentRegion(): {
  twelveHour: boolean;
  sundayFirst: boolean;
  pounds: boolean;
};
export function weekOffset(date: Date): number;
