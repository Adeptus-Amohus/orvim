// @ts-check
import { currentRegion, weekOffset } from "./regional-format.js";
/** @typedef {{from: string, until: string}} StatsRange */
// Every form of a month in a question: "декабрь", "в декабре", "5 дек.", "Dec 5".
const monthNames = [
  "январ(?:[ьяюе]|[её]м)|янв|january|jan",
  "феврал(?:[ьяюе]|[её]м)|февр?|february|feb",
  "март(?:[аеу]|ом)?|мар|march|mar",
  "апрел(?:[ьяюе]|[её]м)|апр|april|apr",
  "ма(?:[йяюе]|ем)|may",
  "июн(?:[ьяюе]|[её]м)?|june|jun",
  "июл(?:[ьяюе]|[её]м)?|july|jul",
  "август(?:[аеу]|ом)?|авг|august|aug",
  "сентябр(?:[ьяюе]|[её]м)|сент?|september|sept?",
  "октябр(?:[ьяюе]|[её]м)|окт|october|oct",
  "ноябр(?:[ьяюе]|[её]м)|нояб?|november|nov",
  "декабр(?:[ьяюе]|[её]м)|дек|december|dec",
];
/** @type {[number, string][]} */
const countWords = [
  [1, "один|одну|одного|одной|one"],
  [2, "два|две|двух|пару|two|(?:a\\s+)?couple(?:\\s+of)?"],
  [3, "три|тр[её]х|three"],
  [4, "четыре|четыр[её]х|four"],
  [5, "пять|пяти|five"],
  [6, "шесть|шести|six"],
  [7, "семь|семи|seven"],
  [8, "восемь|восьми|eight"],
  [9, "девять|девяти|nine"],
  [10, "десять|десяти|ten"],
  [12, "двенадцать|двенадцати|twelve"],
  [14, "четырнадцать|четырнадцати|fourteen"],
  [20, "двадцать|двадцати|twenty"],
  [30, "тридцать|тридцати|thirty"],
];
const throughWords = "-|по|до|to|through|thru|until|till",
  countPattern =
    "(\\d{1,3}|" + countWords.map(([, words]) => words).join("|") + ")",
  // Days, weeks, months and years, each in a group of its own.
  unitPattern =
    "(?:(дн(?:я|ей|и)|день|сут(?:ки|ок)|days?)|(недел(?!ьн)\\p{L}*|weeks?)|(месяц\\p{L}*|months?)|(год(?:а|у|ы|ов)?|лет|years?))(?!\\p{L})",
  // "в декабре 2000 ккал" and "5 декабря 2000 тенге" name an amount, not a year.
  amountAfter =
    "\\s*(?:ккал|кал|k?cal|мл|ml|шаг|step|тенге|тг|руб|kzt|rub|usd|eur|[₸₽$€£])";
const datePatterns = (() => {
  const names = monthNames.map((name) => "(?:" + name + ")").join("|"),
    month = "(" + names + ")(?![\\p{L}\\d])\\.?",
    suffix = "(?:st|nd|rd|th|-?(?:го|ое|е))?",
    day = "(3[01]|[12]?\\d)" + suffix,
    // Before a month any number is a day: "32 февраля" has to be corrected.
    written = "(\\d{1,2})" + suffix,
    year =
      "(?:,?\\s+((?:19|20|21)\\d\\d(?!\\d|" +
      amountAfter +
      ")|\\d{4,}(?=\\s*(?:$|[,.?!]|год|г\\.))))?",
    free = "(?<![\\p{L}\\d.,/:-])",
    word = "(?<![\\p{L}\\d])",
    more = "((?:\\s*,\\s*\\d{1,2}" + suffix + "(?!\\d))+)",
    make = (/** @type {string} */ source) => new RegExp(source, "gu");
  return {
    // "24, 25 и 26 декабря"
    listOfMonth: make(
      `${free}(\\d{1,2}${suffix}${more}(?:\\s*,?\\s*(?:и|and|&)\\s*\\d{1,2}${suffix})?)\\s+(?:of\\s+)?${month}${year}`,
    ),
    // "December 24, 25 and 26", but not "December 5, 10 and 15 reps"
    monthList: make(
      `${word}${month}\\s+(\\d{1,2}${suffix}${more}\\s*,?\\s*(?:и|and|&)\\s*\\d{1,2}${suffix})(?=\\s*(?:$|[,.?!]))${year}`,
    ),
    // "с 12 по 18 октября", "12–18 October", "5 и 6 декабря"
    daysOfMonth: make(
      `${free}${written}\\s*(?:${throughWords}|и|and|&)\\s*${written}\\s+(?:of\\s+)?${month}${year}`,
    ),
    // "December 1–20", "Dec 5 and 6", but not "Dec 1 to 5 January"
    monthDays: make(
      `${word}${month}\\s+${day}\\s*(?:(?:${throughWords})|(?:and|&)(?=\\s*\\d+\\p{L}{0,2}\\s*(?:$|[,.?!])))\\s*(?:the\\s+)?${day}(?![\\d:/%]|\\.\\d|\\s*(?:am|pm)(?!\\p{L})|\\s+(?:of\\s+)?(?:${names})(?!\\p{L}))${year}`,
    ),
    // "5 декабря", "5th of December"
    dayOfMonth: make(`${free}${written}\\s+(?:of\\s+)?${month}${year}`),
    // "December 5", but not "in December 5 workouts"
    monthDay: make(
      `${word}${month}\\s+(?:the\\s+)?${day}(?![\\d:/%]|\\.\\d|\\s*(?:(?:am|pm|days?|weeks?|months?|hours?|times?|kg|lbs?|workouts?)(?!\\p{L})|км|кг|дн|раз|час|трениров))${year}`,
    ),
    monthOfYears: make(
      `${word}${month}\\s+(20\\d\\d)\\s*(?:,|и|and|vs|с|with|to)\\s*(20\\d\\d)(?!\\d|${amountAfter})`,
    ),
    month: make(`${word}${month}${year}`),
  };
})();
const mayPatterns = {
  lead: new RegExp(
    "(?:(?<!\\p{L})(?:(?:in|of|for|since|from|to|until|till|through|during|by|last|next|early|late|mid|vs|versus|with)|" +
      monthNames.map((name) => "(?:" + name + ")").join("|") +
      ")(?:\\s*(?:[,&/-]|and|or))*\\s*|\\d(?:st|nd|rd|th)?\\s+(?:of\\s+)?)$",
    "iu",
  ),
  follow: new RegExp(
    "^\\s*(?:\\d|(?:-|and|or|vs|versus|to|through)\\s*(?:" +
      monthNames.map((name) => "(?:" + name + ")").join("|") +
      ")(?!\\p{L}))",
    "iu",
  ),
};
const periodPatterns = (() => {
  const make = (/** @type {string} */ source, flags = "gu") =>
      new RegExp(source, flags),
    count = "(?:" + countPattern + "\\s*)?",
    earlier =
      "(?:поза)?прошл\\p{L}*|предыдущ\\p{L}*|эт(?:а|у|и|от|ой|ого|ом|им)|текущ\\p{L}*|last|previous|this|current|өткен",
    later = "следующ\\p{L}*|будущ\\p{L}*|ближайш\\p{L}*|предстоящ\\p{L}*|next";
  return {
    through: make("^[\\s,]*(?:" + throughWords + ")\\s*$", "u"),
    lastYear: /прошл\p{L}*\s+год|(?:last|previous)\s+year/u,
    lastYearBeside:
      /^[\s,]*(?:of\s+|in\s+|в\s+)?(?:(?:поза)?прошл\p{L}*\s+год|(?:last|previous)\s+year|the\s+year\s+before\s+last)/u,
    before: /(?<!\p{L})(?:до|к|before|until|till|by)\s+$/u,
    // "план на январь", "remind me on January 5"
    planning:
      /(?<!\p{L})(?:(?:за)?план\p{L}*|программ\p{L}*|расписани\p{L}*|напомн\p{L}*|plan(?:s|ning)?|schedule|program|routine|remind\p{L}*)(?!\p{L})/u,
    review:
      /(?<!\p{L})(?:сколько|выполн|итог|свод|отч[её]т|статистик|сравн|how\s+(?:did|was|were|many|much)|what\s+(?:did|was|were)|compar|summar|report|review|stat)/u,
    monthAhead: /(?<!\p{L})на\s+$/u,
    born: /(?<!\p{L})(?:родил\p{L}*|рожд\p{L}*|born|birth\p{L}*)[^.?!]{0,12}$/u,
    weekOf: /(?<!\p{L})week\s+of\s+(?:the\s+)?$/u,
    weekFrom:
      /(?<!\p{L})(?:недел\p{L}*\s+(?:со?|от)|week\s+(?:starting|beginning)(?:\s+(?:on|from))?)\s+$/u,
    since:
      /(?<!\p{L})(?:со?|после|since|after|starting(?:\s+(?:from|on))?)\s+$/u,
    untilNow:
      /^\s*(?:-|по|до|to|until|till|through)\s*(сегодня|вчера|today|now|yesterday)/u,
    halfYear:
      /(?<!\p{L})(?<!(?:через|на)\s)полгода(?!\s+назад)|(?<!in\s)half\s+(?:a\s+)?year(?!\s+ago)/u,
    ago: make(
      "(?<!\\p{L})(?:" +
        countPattern +
        "\\s+|an?\\s+)?" +
        unitPattern +
        "\\s+(?:назад|ago)(?!\\p{L})",
      "u",
    ),
    elsewhere: [
      make(
        "(?<!\\p{L})(?:" +
          countPattern +
          "\\s+|an?\\s+)?" +
          unitPattern +
          "\\s+(?:назад|ago)(?!\\p{L})",
      ),
      // "3 раза в неделю", "every 2 weeks", "по месяцам", "какой день недели"
      make(
        "(?<!\\p{L})(?:в|каждую|кажд\\p{L}+|(?<!(?:for|over|within|during)\\s)a|per|each|every)\\s+" +
          count +
          unitPattern,
      ),
      /(?<!\p{L})(?:по\s+(?:дням|неделям|месяцам|годам)|by\s+(?:day|week|month|year)|д(?:ень|ня|ни|ней|ням)\s+недели|days?\s+of\s+(?:the\s+)?week)(?!\p{L})/gu,
      /(?<!\p{L})(?:(?:happy\s+)?new\s+year|нов\p{L}+\s+год\p{L}*|years?\s+old)(?!\p{L})/gu,
      // "через 3 дня", "in two weeks", "на следующую неделю", "план на месяц"
      make("(?<!\\p{L})через\\s+" + count + unitPattern),
      make(
        "(?<!\\p{L})in\\s+(?:an?\\s+|" + countPattern + "\\s*)" + unitPattern,
      ),
      make(
        "(?<!\\p{L})(?:" +
          later +
          ")\\s+" +
          count +
          "(?:" +
          unitPattern +
          "|выходны\\p{L}*|weekends?|квартал\\p{L}*|quarters?)",
      ),
      make(
        "(?<!\\p{L})на\\s+(?:(?:" +
          countPattern +
          "\\s*)(?:дн\\p{L}*|недел\\p{L}*|месяц\\p{L}*|год\\p{L}*|лет)|неделю|месяц|год|день|квартал|выходные)(?!\\p{L})",
      ),
    ],
    rolling: make(
      "(?<!\\p{L})(последн\\p{L}+|last|past|previous|за|for|over|during)\\s+" +
        count +
        unitPattern,
    ),
    vague:
      /(?:последни[ех]|(?:last|past)\s+(?:few|several|some))\s+(?:\p{L}+\s+)?(?:дн|недел|месяц|лет|год|day|week|month|year)|полтор|полутор|and\s+a\s+half/u,
    amount: make("(?<![\\p{L}\\d.,])" + countPattern + "\\s*" + unitPattern),
    years:
      /(?<![\d.,])(\d{3,}(?:\s*(?:,|и|and|с|or|или|-|по|to|vs)\s*\d{3,})*)\s*(?:-?(?:й|го|м|ом))?\s*(?:год|гг?\.)/u,
    bareYear: make(
      "(?<![\\d.,/:-])(20[1-9]\\d)(?!\\d|[.,/:-]\\d|" + amountAfter + ")",
    ),
    quarter:
      /(?<![\p{L}\d])(?:q([1-4])|([1-4])\s*(?:-?(?:й|ый|ий|ой|м|ом|ем)|st|nd|rd|th)?\s*(?:квартал\p{L}*|quarter))(?:\s+(?:of\s+)?(20\d\d))?(?![\p{L}\d])/gu,
    lastWeekend:
      /(?:прошл\p{L}*|предыдущ\p{L}*|last|previous)\s+(?:выходн|weekend)/u,
    units: /** @type {["week" | "month" | "quarter" | "year", RegExp][]} */ ([
      ["week", /(?<!\p{L})(?:недел(?!ьн)\p{L}*|weeks?|апта\p{L}*)(?!\p{L})/gu],
      ["month", /(?<!\p{L})(?:месяц\p{L}*|months?|айдың|айға)(?!\p{L})/gu],
      ["quarter", /(?<!\p{L})(?:квартал\p{L}*|quarters?)(?!\p{L})/gu],
      [
        "year",
        /(?<!\p{L})(?:год(?:а|у|ы|е|ом|ов)?|years?|жыл\p{L}*)(?!\p{L})/gu,
      ],
    ]),
    // The words right before the unit: "прошлую и эту", "last full".
    qualified: make(
      "(?<!\\p{L})((?:(?:" +
        earlier +
        ")(?:\\s*(?:,|&|и|или|and|or))?(?:\\s+(?:на|в|за|со?|the|in))?\\s*)+)(?:\\p{L}+\\s+)?$",
      "u",
    ),
    offsets: /** @type {[number, RegExp][]} */ ([
      [-2, /позапрошл|before\s+last/u],
      [-1, /(?<!поза)прошл|предыдущ|(?<!before\s)last|previous|өткен/u],
      [0, /(?<!\p{L})эт(?:а|у|и|от|ой|ого|ом|им)(?!\p{L})|текущ|this|current/u],
    ]),
  };
})();
/** @param {Date} date */
export function statsDay(date) {
  return (
    date.getFullYear() +
    "-" +
    String(date.getMonth() + 1).padStart(2, "0") +
    "-" +
    String(date.getDate()).padStart(2, "0")
  );
}
/** @param {string} day @param {number} offset */
export function statsShift(day, offset) {
  const date = new Date(day + "T12:00:00");
  date.setDate(date.getDate() + offset);
  return statsDay(date);
}
/** @param {number} year @param {number} month @param {number} day */
function validDay(year, month, day) {
  const date = new Date(year, month - 1, day, 12);
  return year >= 1900 &&
    year <= 2200 &&
    date.getFullYear() === year &&
    date.getMonth() + 1 === month &&
    date.getDate() === day
    ? statsDay(date)
    : null;
}
/** @param {string} from @param {string} until */
export function validStatsRange(from, until) {
  const valid = (/** @type {string} */ day) =>
    /^\d{4}-\d{2}-\d{2}$/.test(day) &&
    validDay(
      Number(day.slice(0, 4)),
      Number(day.slice(5, 7)),
      Number(day.slice(8)),
    ) === day;
  return valid(from) && valid(until) && from <= until;
}
/** @param {string} mode @param {string} value @returns {StatsRange | null} */
export function statsPeriod(mode, value) {
  if (
    typeof value !== "string" ||
    !(mode === "year" ? /^\d{4}$/ : /^\d{4}-\d{2}$/).test(value)
  )
    return null;
  const year = Number(value.slice(0, 4)),
    month = mode === "year" ? 1 : Number(value.slice(5, 7));
  if (year < 1900 || year > 2200 || month < 1 || month > 12) return null;
  return {
    from: statsDay(new Date(year, month - 1, 1, 12)),
    until: statsDay(new Date(year, mode === "year" ? 12 : month, 0, 12)),
  };
}
/** @param {string} word */
const writtenCount = (word) =>
  Number(word) ||
  countWords.find(([, words]) =>
    new RegExp("^(?:" + words + ")$", "u").test(word),
  )?.[0] ||
  0;
/** The same day some months ago, or the last day of a shorter month.
 * @param {string} day @param {number} count */
function monthsBack(day, count) {
  const [year, month, date] = day.split("-").map(Number),
    last = new Date(year, month - count, 0, 12);
  return statsDay(
    new Date(
      last.getFullYear(),
      last.getMonth(),
      Math.min(date, last.getDate()),
      12,
    ),
  );
}
/** A week, month, quarter or year counted from the current one.
 * @param {"week" | "month" | "quarter" | "year"} unit
 * @param {number} offset @param {Date} now @returns {StatsRange} */
function calendarSpan(unit, offset, now) {
  if (unit === "week") {
    const from = statsShift(statsDay(now), 7 * offset - weekOffset(now));
    return { from, until: statsShift(from, 6) };
  }
  const months = { month: 1, quarter: 3, year: 12 }[unit],
    first = now.getMonth() - (now.getMonth() % months) + months * offset;
  return {
    from: statsDay(new Date(now.getFullYear(), first, 1, 12)),
    until: statsDay(new Date(now.getFullYear(), first + months, 0, 12)),
  };
}
/** "in May", "May 5" and "Show May steps" name the month, "How may I…" does not.
 * @param {string} before @param {string} word @param {string} after */
const namesMay = (before, word, after) =>
  mayPatterns.lead.test(before) ||
  mayPatterns.follow.test(after) ||
  (/^\s*(?:$|[,.?!])/u.test(after) &&
    !/(?<!\p{L})(?:i|we|you|they)\s+$/iu.test(before)) ||
  (word === "May" &&
    (/[\p{L}\d]\s+$/u.test(before) ||
      !/^\s+(?:i|we|you|he|she|it|they|the|my|this|that|there|be|not)(?!\p{L})/iu.test(
        after,
      )));
/**
 * A date or a month named in the text; days are empty for a whole month.
 * @typedef {{start: number, end: number, month: number, year: number | null, days: number[]}} DateMark
 * @param {string} text @param {Date} now @returns {DateMark[]}
 */
function dateMarks(text, now) {
  /** @type {DateMark[]} */
  const marks = [];
  let rest = text;
  /** @param {RegExp} pattern @param {(match: RegExpMatchArray) => (Omit<DateMark, "start" | "end"> & {at?: number, size?: number})[]} read */
  const take = (pattern, read) => {
    for (const match of [...rest.matchAll(pattern)]) {
      const index = match.index ?? 0,
        found = read(match);
      if (!found.length) continue;
      for (const { at = 0, size = match[0].length, ...mark } of found)
        marks.push({ ...mark, start: index + at, end: index + at + size });
      rest =
        rest.slice(0, index) +
        " ".repeat(match[0].length) +
        rest.slice(index + match[0].length);
    }
  };
  // 12/25 is always December 25, and it settles 12/1 beside it. Otherwise the
  // month goes first where the week starts on Sunday.
  const slashes = [
      ...text.matchAll(/(?<![\d./-])(\d{1,2})\/(\d{1,2})(?!\d)/gu),
    ].map((match) => [Number(match[1]), Number(match[2])]),
    monthFirst =
      slashes.some(([a, b]) => a <= 12 && b > 12 && b <= 31) ||
      (currentRegion().sundayFirst &&
        !/[а-яё]/u.test(text) &&
        !slashes.some(([a, b]) => b <= 12 && a > 12 && a <= 31)),
    ordered = (
      /** @type {string} */ a,
      /** @type {string} */ sign,
      /** @type {string} */ b,
    ) =>
      sign === "/" && monthFirst && Number(a) <= 12
        ? { month: Number(a), days: [Number(b)] }
        : { month: Number(b), days: [Number(a)] },
    fullYear = (/** @type {string | undefined} */ value) =>
      value ? Number(value) + (value.length === 2 ? 2000 : 0) : null,
    real = (/** @type {{month: number, days: number[]}} */ mark) =>
      Boolean(validDay(2024, mark.month, mark.days[0]));
  take(/(?<!\d)(\d{4})-(\d{1,2})-(\d{1,2})(?!\d)/gu, (m) => [
    { year: Number(m[1]), month: Number(m[2]), days: [Number(m[3])] },
  ]);
  take(
    /(?<!\p{L})(?:со?|from|between|между)\s+(\d{1,2})([./])(\d{1,2})(?:\2(\d{4,}|\d{2}))?(\s*(?:-|по|до|to|through|and|и)\s*)(\d{1,2})([./])(\d{1,2})(?:\7(\d{4,}|\d{2}))?(?!\d)/gu,
    (m) => {
      const first = { ...ordered(m[1], m[2], m[3]), year: fullYear(m[4]) },
        second = { ...ordered(m[6], m[7], m[8]), year: fullYear(m[9]) },
        start = m[0].search(/\d/u),
        joint = m[0].lastIndexOf(m[5]),
        end = joint + m[5].length;
      // Without a year "с 10.30 до 11.45" is the time of a meeting.
      return m[4] || m[9] || (real(first) && real(second))
        ? [
            { ...first, at: start, size: joint - start },
            { ...second, at: end, size: m[0].length - end },
          ]
        : [];
    },
  );
  take(
    /(?<![\d.,/-])(\d{1,2})([./-])(\d{1,2})\2(\d{4,}|\d{2})(?!\d|[./-]\d)/gu,
    (m) => {
      const mark = { ...ordered(m[1], m[2], m[3]), year: fullYear(m[4]) },
        distance = Number(mark.year) - now.getFullYear();
      // Two digits are a year only near this one: "0.4.65" is a version,
      // "10-12-15" are repetitions.
      return m[4].length > 2 ||
        (m[2] !== "-" && distance > -10 && distance < 2 && real(mark))
        ? [mark]
        : [];
    },
  );
  // "on 12/25", but not "based on 8/10"
  take(
    /(?<!\p{L})(?<!based\s)(?:on|since)\s+(\d{1,2})(\/)(\d{1,2})(?![\d/])/gu,
    (m) => {
      const mark = { ...ordered(m[1], m[2], m[3]), year: null },
        at = m[0].search(/\d/u);
      return real(mark) ? [{ ...mark, at, size: m[0].length - at }] : [];
    },
  );
  const named = (
    /** @type {string} */ name,
    /** @type {string | undefined} */ year,
    /** @type {(string | undefined)[]} */ ...days
  ) => ({
    month:
      monthNames.findIndex((pattern) =>
        new RegExp("^(?:" + pattern + ")$", "u").test(name),
      ) + 1,
    year: year ? Number(year) : null,
    days: days.map(Number),
  });
  // A list goes from the earlier day to the later one: "10, 5 декабря" is not one.
  const listed = (
    /** @type {string} */ name,
    /** @type {string | undefined} */ year,
    /** @type {string} */ list,
  ) => {
    const days = (list.match(/\d+/gu) || []).map(Number);
    return days.every((day, index) => !index || day > days[index - 1])
      ? [{ ...named(name, year), days: [days[0], days[days.length - 1]] }]
      : [];
  };
  take(datePatterns.listOfMonth, (m) => listed(m[3], m[4], m[1]));
  take(datePatterns.monthList, (m) => listed(m[1], m[4], m[2]));
  take(datePatterns.daysOfMonth, (m) => [named(m[3], m[4], m[1], m[2])]);
  take(datePatterns.monthDays, (m) => [named(m[1], m[4], m[2], m[3])]);
  take(datePatterns.dayOfMonth, (m) => [named(m[2], m[3], m[1])]);
  take(datePatterns.monthDay, (m) => [named(m[1], m[3], m[2])]);
  // "декабрь 2025 и 2026" is the same month twice.
  take(datePatterns.monthOfYears, (m) => {
    const at = m[0].length - m[3].length;
    return [
      { ...named(m[1], m[2]), size: at },
      { ...named(m[1], m[3]), at, size: m[3].length },
    ];
  });
  take(datePatterns.month, (m) => [named(m[1], m[2])]);
  return marks.sort((a, b) => a.start - b.start);
}
/** Periods of the dates written in the text; null when one does not exist.
 * @param {string} text @param {DateMark[]} marks @param {Date} now
 * @param {boolean} comparing @returns {StatsRange[] | null} */
function markedSpans(text, marks, now, comparing) {
  const today = statsDay(now),
    before = (/** @type {number} */ index) => text.slice(0, marks[index].start),
    after = (/** @type {number} */ index) => text.slice(marks[index].end),
    // Dates joined as the two ends of one period, not listed.
    through = (/** @type {number} */ index) => {
      if (!marks[index + 1]) return false;
      const joint = text.slice(marks[index].end, marks[index + 1].start);
      return (
        periodPatterns.through.test(joint) ||
        (/^\s*(?:and|и)\s*$/u.test(joint) &&
          /(?<!\p{L})(?:between|между)\s+$/u.test(before(index)))
      );
    };
  // "декабрь прошлого года" is about its own month, "в прошлом году" about all.
  const yearsAgo = /позапрошл\p{L}*\s+год|year\s+before\s+last/u.test(text)
      ? 2
      : periodPatterns.lastYear.test(text)
        ? 1
        : 0,
    beside = marks.map((_, index) =>
      periodPatterns.lastYearBeside.test(after(index)),
    );
  const years = marks.map((mark, index) => {
    if (mark.year !== null) return mark.year;
    // A year written once belongs to the other date as well.
    const next = marks.slice(index + 1).find((row) => row.year !== null),
      previous = marks
        .slice(0, index)
        .reverse()
        .find((row) => row.year !== null);
    if (next) return Number(next.year) - (mark.month > next.month ? 1 : 0);
    if (previous)
      return (
        Number(previous.year) +
        (through(index - 1) && mark.month < previous.month ? 1 : 0)
      );
    if (
      yearsAgo &&
      (!beside.includes(true) ||
        beside[index] ||
        (through(index) && beside[index + 1]))
    )
      return now.getFullYear() - yearsAgo;
    // Records are in the past: in January "за декабрь" is the last December.
    const current = now.getMonth() + 1,
      last = /(?:прошл\p{L}*|last|previous)\s+$/u.test(before(index));
    return (
      now.getFullYear() -
      (mark.month > current || (last && mark.month === current) ? 1 : 0)
    );
  });
  const span = (/** @type {DateMark} */ mark, /** @type {number} */ year) => {
    if (!mark.days.length)
      return statsPeriod(
        "month",
        year + "-" + String(mark.month).padStart(2, "0"),
      );
    const from = validDay(year, mark.month, mark.days[0]),
      until = validDay(year, mark.month, mark.days[mark.days.length - 1]);
    return from && until && from <= until ? { from, until } : null;
  };
  const planning =
      periodPatterns.planning.test(text) && !periodPatterns.review.test(text),
    // Not a day of records: a date of birth or a month still ahead.
    outside = (/** @type {number} */ index) => {
      const { month, year, days } = marks[index],
        ahead = (month - 1 - now.getMonth() + 12) % 12;
      return (
        periodPatterns.born.test(before(index)) ||
        (year === null &&
          !yearsAgo &&
          ((!days.length && periodPatterns.monthAhead.test(before(index))) ||
            (planning && ahead > 0 && ahead < 7)))
      );
    };
  /** @type {StatsRange[]} */
  const spans = [];
  for (let index = 0; index < marks.length; index++) {
    if (outside(index)) {
      while (through(index)) index++;
      continue;
    }
    let part = span(marks[index], years[index]);
    const lead = before(index),
      { days } = marks[index],
      single = days.length < 2 && !through(index),
      alone = !comparing && single;
    for (; through(index); index++) {
      const following = marks[index + 1];
      let end = span(following, years[index + 1]);
      // "с 28 декабря по 3 января" ends in the next year.
      if (
        part &&
        end &&
        end.until < part.from &&
        marks[index].year === null &&
        following.year === null &&
        following.month < marks[index].month
      )
        end = span(following, years[index + 1] + 1);
      part =
        part && end && part.from <= end.until
          ? { from: part.from, until: end.until }
          : null;
    }
    if (!part) return null;
    // "the week of Dec 14", "за неделю с 14 декабря"
    if (single && days.length && periodPatterns.weekOf.test(lead)) {
      spans.push(calendarSpan("week", 0, new Date(part.from + "T12:00:00")));
      continue;
    }
    if (single && days.length && periodPatterns.weekFrom.test(lead)) {
      spans.push({ from: part.from, until: statsShift(part.from, 6) });
      continue;
    }
    // "до 5 декабря" has no beginning: nothing limits the records.
    if (alone && periodPatterns.before.test(lead)) continue;
    // "с 5 декабря", "from December 5 to yesterday"
    const until = periodPatterns.untilNow.exec(after(index));
    if (
      until ||
      (alone &&
        (periodPatterns.since.test(lead) ||
          (days.length && /(?<!\p{L})from\s+$/u.test(lead))))
    ) {
      const last = /вчера|yesterday/u.test(until?.[1] || "")
        ? statsShift(today, -1)
        : today;
      if (part.from <= last) part = { from: part.from, until: last };
    }
    spans.push(part);
  }
  return spans;
}
/** Resolve a range locally; malformed dates must be corrected before sharing data.
 * @param {string} prompt @param {Date} [now]
 * @returns {{period: StatsRange | null, issue: string | null, comparisons?: StatsRange[]}}
 */
export function analyzeLifePeriod(prompt, now = new Date()) {
  const today = statsDay(now),
    nothing = { period: null, issue: null };
  let text = String(prompt || "")
    .replace(/[\u00a0\u202f]/gu, " ")
    .replace(/[–—−]/gu, "-")
    .replace(/(?<!\p{L})may(?!\p{L})/giu, (word, at, all) =>
      namesMay(all.slice(0, at), word, all.slice(at + 3)) ? word : " ",
    )
    .toLowerCase();
  const invalid = () => ({
    period: null,
    issue: "Проверьте период: укажите существующие даты от начала к концу.",
  });
  const comparing = /сравн|compar|(?<!\p{L})(?:vs|versus)(?!\p{L})/u.test(text);
  const combine = (/** @type {StatsRange[]} */ periods) => {
    if (!periods.length) return nothing;
    const from = periods.map((part) => part.from).sort()[0],
      until = periods.map((part) => part.until).sort()[periods.length - 1];
    if (!validStatsRange(from, until)) return invalid();
    // No records there: a plan for later or a date older than any record.
    if (from > today || until < monthsBack(today, 240)) return nothing;
    return {
      period: { from, until },
      issue: null,
      ...(comparing && periods.length > 1 ? { comparisons: periods } : {}),
    };
  };
  const dayBefore = /позавчера|day before yesterday/gu;
  /** @type {StatsRange[]} */
  const relatives = [
    [dayBefore.test(text), -2],
    [/вчера|yesterday|кеше/u.test(text.replace(dayBefore, "")), -1],
    // Sleep is recorded on the day of waking up.
    [/сегодня|today|бүгін|last night|(?:этой|прошлой) ночью/u.test(text), 0],
  ]
    .filter(([named]) => named)
    .concat(
      /последни[ех]\s+(?:сут(?:ки|ок)|24\s*ч)|(?:last|past)\s+24\s*h/u.test(
        text,
      )
        ? [
            [true, -1],
            [true, 0],
          ]
        : [],
    )
    .map(([, offset]) => {
      const day = statsShift(today, Number(offset));
      return { from: day, until: day };
    });

  // "Как прошёл день?", "итоги дня", "How was my day?"
  if (
    !relatives.length &&
    /(?<!\p{L})(?:как\s+прош[её]л\s+(?:мой\s+)?день(?!\s+рожд)|итоги?\s+дня|how\s+(?:was|is|did)\s+(?:my|the)\s+day|summar\p{L}*\s+(?:of\s+)?(?:my|the)\s+day)(?!\p{L})/u.test(
      text,
    )
  )
    relatives.push({ from: today, until: today });

  const marks = dateMarks(text, now);
  if (marks.length) {
    const spans = markedSpans(text, marks, now, comparing);
    return spans
      ? combine(comparing ? [...relatives, ...spans] : spans)
      : invalid();
  }

  const ago = periodPatterns.ago.exec(text);
  if (ago?.[2]) {
    const day = statsShift(today, -(ago[1] ? writtenCount(ago[1]) : 1));
    return combine([{ from: day, until: day }]);
  }
  const recent = (
    /** @type {number} */ count,
    /** @type {"day" | "week" | "month"} */ unit,
  ) => {
    if (!count) return invalid();
    const start = (/** @type {number} */ amount) =>
      unit === "month"
        ? statsShift(monthsBack(today, amount), 1)
        : statsShift(today, 1 - amount * (unit === "week" ? 7 : 1));
    // Older than any record: nothing to limit.
    if (count * { day: 1, week: 7, month: 31 }[unit] > 366 * 20) return nothing;
    const current = { from: start(count), until: today };
    // "Сравни последние 30 дней с предыдущими"
    return combine(
      comparing && /предыдущ|previous|prior|before/u.test(text)
        ? [
            { from: start(count * 2), until: statsShift(current.from, -1) },
            current,
          ]
        : [current],
    );
  };
  if (periodPatterns.halfYear.test(text)) return recent(6, "month");
  // How often, how long ago and how soon are not periods of records.
  for (const pattern of periodPatterns.elsewhere)
    text = text.replace(pattern, " ");
  for (const match of text.matchAll(periodPatterns.rolling)) {
    const [, word, written, , week, month, year] = match;
    // "за неделю" and "last week" are calendar weeks, see below.
    if (!written && !/^(?:последн(?:юю|ий|яя|его|ей|ем|ее)|past)$/u.test(word))
      continue;
    const count = written ? writtenCount(written) : 1;
    return recent(
      year ? count * 12 : count,
      month || year ? "month" : week ? "week" : "day",
    );
  }
  // "за последние дни", "last few weeks": no dates to hold on to.
  if (periodPatterns.vague.test(text)) return nothing;
  // "I have been running for months: 3 months" and other bare amounts.
  text = text.replace(periodPatterns.amount, " ");

  /** @type {StatsRange[]} */
  const parts = [...relatives];
  // "за 4 квартал", "Q3 last year", "Compare Q3 and Q4"
  const quarters = [...text.matchAll(periodPatterns.quarter)],
    quarter = Math.floor(now.getMonth() / 3) + 1;
  if (quarters.length) {
    for (const match of quarters) {
      const number = Number(match[1] || match[2]),
        years = match[3]
          ? Number(match[3]) - now.getFullYear()
          : number > quarter || periodPatterns.lastYear.test(text)
            ? -1
            : 0;
      parts.push(calendarSpan("quarter", years * 4 + number - quarter, now));
    }
    return combine(parts.slice(comparing ? 0 : relatives.length));
  }
  // "за 2025 год", "2025 и 2026 годы"
  const written = periodPatterns.years.exec(text);
  if (written) {
    for (const match of written[1].matchAll(/\d+/gu)) {
      const year = statsPeriod("year", match[0]);
      if (!year) return invalid();
      parts.push(year);
    }
    return combine(parts.slice(relatives.length));
  }
  // "in 2025", "Compare 2025 and this year", but not "за год 2000 ккал"
  const bare = [...text.matchAll(periodPatterns.bareYear)].filter(
    (match) => Number(match[1]) <= now.getFullYear() + 1,
  );
  if (
    bare.length &&
    (comparing ||
      /(?<!\p{L})(?:за|в|с|in|for|from|during|of|since|year|год|итог\p{L}*|статистик\p{L}*|summar\p{L}*|review|recap)\s+$/u.test(
        text.slice(0, bare[0].index),
      ))
  ) {
    const spans = bare.map((match) => ({
      from: match[1] + "-01-01",
      until: match[1] + "-12-31",
    }));
    if (!comparing) {
      if (
        spans.length === 1 &&
        spans[0].from <= today &&
        /(?<!\p{L})(?:с|since)\s+$/u.test(text.slice(0, bare[0].index))
      )
        spans[0].until = today;
      return combine(spans);
    }
    parts.push(...spans);
  }
  if (/выходны[ехм]|weekend/u.test(text)) {
    // On weekdays it is the one just past, on the weekend itself the current.
    const weekday = (now.getDay() + 6) % 7,
      earlier = weekday < 5 || periodPatterns.lastWeekend.test(text),
      from = statsShift(today, 5 - weekday - (earlier ? 7 : 0));
    parts.push({ from, until: statsShift(from, 1) });
  }
  const units = periodPatterns.units
      .map(([unit, pattern]) => ({ unit, words: [...text.matchAll(pattern)] }))
      .filter(({ words }) => words.length),
    // "Сравни эту неделю с прошлой": the second word stands alone.
    whole = comparing && units.length === 1;
  for (const { unit, words } of units) {
    const near = whole
      ? text
      : words
          .map(
            ({ index = 0, 0: word }) =>
              (periodPatterns.qualified.exec(text.slice(0, index))?.[1] || "") +
              (/^\s+before\s+last/u.exec(text.slice(index + word.length)) ||
                ""),
          )
          .join(" ");
    let offsets = periodPatterns.offsets
      .filter(([, pattern]) => pattern.test(near))
      .map(([offset]) => offset);
    if (whole && /(?:прошл|last).*(?:предыдущ|previous)/u.test(text))
      offsets = [-2, -1];
    // "Сравни с прошлой неделей" means the current one beside it.
    if (whole && !parts.length && offsets.length === 1 && offsets[0] < 0)
      offsets.push(0);
    parts.push(
      ...(offsets.length ? offsets : [0]).map((offset) =>
        calendarSpan(unit, offset, now),
      ),
    );
  }
  return combine(parts.sort((a, b) => a.from.localeCompare(b.from)));
}
/** @param {string} prompt @param {Date} [now] */
export function requestLifePeriod(prompt, now = new Date()) {
  return analyzeLifePeriod(prompt, now).period;
}
