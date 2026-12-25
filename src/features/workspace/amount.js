// Sums and numbers typed or pasted in the formats people really copy:
// "1 500,50", "12 000 ₸", "1.234,56", "1,500.50". Anything that is not clearly
// one number gives null, so a wrong sum is never saved without a word.
const numberRun = /^([^\d.,]*)(\d[\d\s.,'’]*)([^\d]*)$/u;
const spaced = /^\d{1,3}(?:[\s'’]\d{3})+$/u;

/** Splits text into a sign, whole digits and a fraction; null when unclear. */
function splitNumber(text, english) {
  const match = numberRun.exec(String(text ?? "").trim());
  if (!match) return null;
  const [, before, run, after] = match;
  // A currency sign or a short unit may stand next to the number, a sentence not.
  if (before.trim().length > 6 || after.trim().length > 6) return null;
  const negative = /[-−–]\s*$/u.test(before) || /^\s*[-−–]/u.test(before);
  let digits = run.trim().replace(/[.,]$/, "");
  const last = Math.max(digits.lastIndexOf("."), digits.lastIndexOf(","));
  let whole = digits,
    fraction = "";
  if (last >= 0) {
    const mark = digits[last],
      other = mark === "." ? "," : ".",
      parts = digits.split(mark);
    if (parts.length > 2) {
      // The same mark several times can only separate thousands.
      if (digits.includes(other)) return null;
      whole = parts.join(" ");
    } else {
      [whole, fraction] = parts;
      const grouped = whole.includes(other);
      if (grouped) whole = whole.split(other).join(" ");
      else if (
        english &&
        mark === "," &&
        fraction.length === 3 &&
        /^[1-9]\d{0,2}$/.test(whole)
      ) {
        whole += " " + fraction;
        fraction = "";
      }
    }
  }
  if (!/^\d+$/.test(whole) && !spaced.test(whole)) return null;
  if (fraction && !/^\d+$/.test(fraction)) return null;
  return { negative, whole: whole.replace(/\D/g, ""), fraction };
}

/** A sum of money, always positive: the type of the operation sets the sign. */
export function parseAmount(text, english = false) {
  const parts = splitNumber(text, english);
  // Three digits after one mark may mean thousands or a slip: do not guess.
  if (!parts || parts.fraction.length > 2) return null;
  const value = Number(parts.whole + "." + (parts.fraction || "0"));
  return Number.isFinite(value) ? value : null;
}

/** Any other measured number: one mark is always the decimal one. */
export function parseNumber(text, signed = false) {
  const parts = splitNumber(text, false);
  if (!parts || (parts.negative && !signed)) return null;
  const value =
    Number(parts.whole + "." + (parts.fraction || "0")) *
    (parts.negative ? -1 : 1);
  return Number.isFinite(value) ? value : null;
}

export const plainAmount = (value, english = false) =>
  english ? String(value) : String(value).replace(".", ",");
