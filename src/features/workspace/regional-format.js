// @ts-check
// How a person reads the clock, the week and weights. Records never change:
// time is stored as "HH:MM" and weight in kilograms, so copies, exports and
// other devices read them whatever this device shows.
const KG_IN_POUND = 0.45359237,
  CLOCK_SPACE = "\u00a0";
let region = { twelveHour: false, sundayFirst: false, pounds: false };

/**
 * The language decides unless the person has chosen in the settings.
 * @param {string} language
 * @param {Record<string, any>} [preferences]
 */
export function regionFor(language, preferences = {}) {
  const english = language === "en",
    { clockFormat, weekStart, weightUnit } = preferences || {};
  return {
    twelveHour: ["12", "24"].includes(clockFormat)
      ? clockFormat === "12"
      : english,
    sundayFirst: ["sunday", "monday"].includes(weekStart)
      ? weekStart === "sunday"
      : english,
    pounds: ["lb", "kg"].includes(weightUnit) ? weightUnit === "lb" : english,
  };
}
/** @param {Partial<typeof region>} next */
export function setRegion(next) {
  region = { ...region, ...next };
}
export const currentRegion = () => region;
/** Part of a key for screens that skip an unchanged repaint. */
export const regionKey = () =>
  [region.twelveHour, region.sundayFirst, region.pounds].join();

/** @param {number} hour */
const twelve = (hour) => hour % 12 || 12;
/** @param {number} hour */
const half = (hour) => (hour % 24 < 12 ? "AM" : "PM");
/** @param {any} value */
function clockParts(value) {
  const match = /^(\d{1,2}):(\d{2})(?::\d{2})?$/.exec(value || "");
  return match && Number(match[1]) <= 24
    ? { hour: Number(match[1]), minute: match[2] }
    : null;
}
/**
 * "13:05" as "1:05 PM". Anything that is not a time stays as it is.
 * @param {any} value
 */
export function clockText(value) {
  const parts = region.twelveHour && clockParts(value);
  return parts
    ? twelve(parts.hour) + ":" + parts.minute + CLOCK_SPACE + half(parts.hour)
    : value;
}
/**
 * A mark on the hour scale: "09:00" or "9 AM".
 * @param {number} hour
 */
export const hourText = (hour) =>
  region.twelveHour
    ? twelve(hour) + CLOCK_SPACE + half(hour)
    : String(hour).padStart(2, "0") + ":00";
/**
 * "10:00–11:30" as "10–11:30 AM": the shared half is written once.
 * @param {string} start
 * @param {string} end
 */
export function clockRange(start, end) {
  const from = region.twelveHour && clockParts(start),
    to = region.twelveHour && clockParts(end);
  if (!from || !to) return clockText(start) + "–" + clockText(end);
  /** @param {{hour: number, minute: string}} parts */
  const short = ({ hour, minute }) =>
    twelve(hour) + (minute === "00" ? "" : ":" + minute);
  return (
    short(from) +
    (to.hour < 24 && half(from.hour) === half(to.hour) && from.hour <= to.hour
      ? ""
      : CLOCK_SPACE + half(from.hour)) +
    "–" +
    short(to) +
    CLOCK_SPACE +
    half(to.hour)
  );
}
/**
 * The local clock time of a moment.
 * @param {number | string} at
 */
export function localClock(at) {
  const date = new Date(at);
  return clockText(
    String(date.getHours()).padStart(2, "0") +
      ":" +
      String(date.getMinutes()).padStart(2, "0"),
  );
}
/**
 * Date and time of a moment, to the minute.
 * @param {number | string} at
 * @param {string} [locale]
 */
export const momentText = (at, locale) =>
  new Date(at).toLocaleString(locale, {
    dateStyle: "medium",
    timeStyle: "short",
    hourCycle: region.twelveHour ? "h12" : "h23",
  });

/**
 * Days between the first day of the week and the given date.
 * @param {Date} date
 */
export const weekOffset = (date) =>
  region.sundayFirst ? date.getDay() : (date.getDay() + 6) % 7;
/** Seven dates in the order of the week, for column headings. */
export const weekDates = () =>
  Array.from(
    { length: 7 },
    (_, index) => new Date(2024, 0, (region.sundayFirst ? 0 : 1) + index),
  );

/** @param {number} value @param {number} digits */
const rounded = (value, digits) => Number(value.toFixed(digits));
/** @param {string | undefined} unit */
const converts = (unit) => region.pounds && unit === "кг";
/**
 * Unit as shown: only kilograms ever become pounds.
 * @param {any} unit
 */
export const shownUnit = (unit) => (converts(unit) ? "lb" : unit);
/**
 * Stored amount as shown in its unit.
 * @param {any} value
 * @param {string} [unit]
 */
export function shownAmount(value, unit = "кг") {
  if (unit !== "кг" || typeof value !== "number" || !Number.isFinite(value))
    return value;
  if (region.pounds) return rounded(value / KG_IN_POUND, 1);
  // 155 lb is kept as 70.30682 kg. What was entered in kilograms has at most
  // two decimals and stays exactly as entered.
  return rounded(value, 2) === value ? value : rounded(value, 1);
}
/**
 * Entered amount as stored, null for an empty field. `previous` is the stored value the field was filled
 * from: an untouched field must not shift it by rounding.
 * @param {any} value
 * @param {string} [unit]
 * @param {any} [previous]
 */
export function storedAmount(value, unit = "кг", previous = null) {
  if (value === "" || value == null) return null;
  const amount = Number(value);
  if (typeof previous === "number" && amount === shownAmount(previous, unit))
    return previous;
  return converts(unit) ? rounded(amount * KG_IN_POUND, 5) : amount;
}
