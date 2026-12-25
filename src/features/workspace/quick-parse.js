// Conservative parsing of a quick task: unknown phrases stay in the title.
/**
 * «5.01» written in December is the January ahead. A day of the last two months
 * stays in this year: it is something that was not written down in time.
 */
function writtenDay(day, month, year, today) {
  const on = (year) => {
    const date = new Date(year, month - 1, day);
    return date.getFullYear() === year &&
      date.getMonth() === month - 1 &&
      date.getDate() === Number(day)
      ? date
      : null;
  };
  if (year) return on(Number(year));
  const date = on(today.getFullYear());
  return date && Math.round((today - date) / 864e5) <= 60
    ? date
    : on(today.getFullYear() + 1);
}
/** «11 ночи» is 23:00, «12 ночи» and 12 am are midnight, «12 дня» is noon. */
function hourOf(hour, part) {
  if (hour === 12) return ["ночи", "вечера", "a"].includes(part) ? 0 : 12;
  const later = {
    ночи: hour > 8,
    дня: hour < 8,
    вечера: true,
    p: true,
  }[part];
  return later && hour < 12 ? hour + 12 : hour;
}
const words = (text) => text.split(" ");
const weekdays = words(
    "понедельник вторник среду четверг пятницу субботу воскресенье monday tuesday wednesday thursday friday saturday sunday",
  ),
  months = words(
    "января февраля марта апреля мая июня июля августа сентября октября ноября декабря january february march april may june july august september october november december jan feb mar apr may jun jul aug sep oct nov dec",
  );
/** A phrase between spaces; a punctuation mark may follow it. */
const phrase = (body) =>
  new RegExp(`(?:^|\\s)${body}(?=\\s|$|[,.;!?](?:\\s|$))`, "iu");
const due = "(?:(?:на|до|к|on|by|for|until)\\s+)?",
  month = `(${months.join("|")})`,
  relativeDay = phrase(`${due}(послезавтра|завтра|сегодня|tomorrow|today)`),
  // The month has two digits, so «1.5 л» is not a date. After «в» it is time.
  numericDay = phrase(
    `${due}(?<!(?:^|\\s)(?:в|at)\\s+)(\\d{1,2})[./](\\d{2})(?:[./](\\d{4}))?`,
  ),
  namedDay = phrase(`${due}(\\d{1,2})\\s+${month}(?:\\s+(\\d{4}))?`),
  englishDay = phrase(
    `${due}${month}\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:,?\\s+(\\d{4}))?`,
  ),
  weekday = phrase(`(?:во?|на|on)\\s+(${weekdays.join("|")})`),
  // «через день» is every other day, not tomorrow.
  daysAhead = phrase(
    "(?:через|in)\\s+(?:(\\d{1,2})\\s+(день|дня|дней|недел[юиь]|days?|weeks?)|(?:a\\s+)?(неделю|week))",
  ),
  // «с 28.12 по 08.01» is a period: it stays in the title as it is.
  period = new RegExp(
    `(?:\\d[./]\\d{2}(?:[./]\\d{4})?|\\d(?:\\s+${month})?)\\s*(?:по|до|to|[-–—])\\s*\\d{1,2}(?:[./]\\d{2}(?!\\d)|\\s+${month})`,
    "iu",
  ),
  // A day is meant, but not one of those above: no hour without it.
  otherDay =
    /(?:^|\s)(?:понедельник|вторник|сред[аеуы]|четверг|пятниц|суббот|воскресень|выходны|недел|месяц|(?:mon|tues|wednes|thurs|fri|satur|sun)day|weekend|week|month|январ|феврал|март[ае]?(?=\s|$)|апрел|июн|июл|август|сентябр|октябр|ноябр|декабр|числа(?=\s|$))/iu,
  hourPhrase = phrase(
    "(?:(утром|дн[её]м|вечером|ночью)\\s+)?(?:в|at)\\s+([01]?\\d|2[0-3])(?:[:.]([0-5]\\d))?(\\s*ч(?:ас(?:а|ов)?|\\.)?)?(?:\\s+(утра|дня|вечера|ночи)|\\s*([ap])(?:m|\\.m\\.?))?",
  ),
  // «19:00» on its own; «за 3:20» and «с 10:00 до 11:00» stay in the title.
  bareTime = phrase(
    "(?<!(?:^|\\s)\\p{L}{1,2}\\s+)(?<!(?:^|\\s)(?:после|перед|около|from|until|after|before)\\s+)([01]?\\d|2[0-3]):([0-5]\\d)",
  );
function dayAhead(title, today) {
  const named = weekday.exec(title),
    later = named ? null : daysAhead.exec(title);
  if (!named && !later) return null;
  const day = new Date(today);
  if (named) {
    const ahead =
      (weekdays.indexOf(named[1].toLowerCase()) % 7) -
      ((today.getDay() + 6) % 7);
    day.setDate(day.getDate() + (ahead > 0 ? ahead : ahead + 7));
  } else
    day.setDate(
      day.getDate() +
        Number(later[1] || 1) *
          (/^(?:нед|week)/iu.test(later[2] || later[3]) ? 7 : 1),
    );
  return [named || later, day];
}
/** The phrase that names a day and the day itself. */
function dayIn(title, today) {
  const relative = relativeDay.exec(title);
  if (relative) {
    const day = new Date(today),
      word = relative[1].toLowerCase();
    day.setDate(
      day.getDate() +
        (word === "послезавтра"
          ? 2
          : ["завтра", "tomorrow"].includes(word)
            ? 1
            : 0),
    );
    return [relative, day];
  }
  if (period.test(title)) return null;
  const monthOf = (name) => (months.indexOf(name.toLowerCase()) % 12) + 1;
  for (const [pattern, read] of [
    [numericDay, ([, day, month, year]) => [day, month, year]],
    [namedDay, ([, day, name, year]) => [day, monthOf(name), year]],
    [englishDay, ([, name, day, year]) => [day, monthOf(name), year]],
  ]) {
    const found = pattern.exec(title),
      // «I may 5 times» is not the fifth of May.
      day = found && found[1] !== "may" && writtenDay(...read(found), today);
    if (day) return [found, day];
  }
  return dayAhead(title, today);
}
export function parseTaskInput(value, now, dateKey) {
  let title = value,
    date = null,
    time = null;
  const take = (found) => {
    title =
      title.slice(0, found.index) +
      " " +
      title.slice(found.index + found[0].length);
  };
  const day = dayIn(
    title,
    new Date(now.getFullYear(), now.getMonth(), now.getDate()),
  );
  if (day) {
    date = dateKey(day[1]);
    take(day[0]);
  }
  const clock =
      (date || !otherDay.test(title)) && !period.test(title)
        ? hourPhrase.exec(title)
        : null,
    bare = clock ? null : bareTime.exec(title);
  if (clock) {
    const [found, early, hour, minutes, word, late, half] = clock,
      // «вечером в 7» is «в 7 вечера».
      part =
        late ||
        { у: "утра", д: "дня", в: "вечера", н: "ночи" }[
          early?.[0].toLowerCase()
        ],
      rest = title.slice(clock.index + found.length),
      // «в 3 магазинах», «в 2 раза»: a number of things, not an hour.
      counted = /^\s+(?:\p{L}{2,}[ая]х|раза?)(?=\s|$|[,.;])/iu.test(rest);
    if (
      minutes ||
      word ||
      part ||
      half ||
      /^\s*(?:[,.;!?]|$)/.test(rest) ||
      (date && !counted)
    ) {
      time =
        String(
          hourOf(Number(hour), (part || half || "").toLowerCase()),
        ).padStart(2, "0") +
        ":" +
        (minutes || "00");
      take(clock);
    }
  } else if (
    bare &&
    (date ||
      (!otherDay.test(title) &&
        !title.slice(bare.index + bare[0].length).trim()))
  ) {
    time = bare[1].padStart(2, "0") + ":" + bare[2];
    take(bare);
  }
  title = title
    .replace(/\s+(?=[,.;!?]|$)/g, "")
    .replace(/[,;](?=[,.;!?])/g, "")
    .replace(/^[\s,.;]+|[\s,;]+$/g, "")
    .replace(/\s+/g, " ");
  return (date || time) && /[\p{L}\d]/u.test(title)
    ? { title, date, time }
    : null;
}
