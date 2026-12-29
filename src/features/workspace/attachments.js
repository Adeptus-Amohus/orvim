/** Files kept next to records. A record holds the name, the size and the
    SHA-256 of a file; the contents lie encrypted outside the records. Files
    attached by earlier versions, and by the browser preview, hold `data`. */
export const MOST_FILES = 100;
const MOST_FILE_BYTES = 2 * 1024 * 1024 * 1024;
// Kept for the person, such a file would be run by a double click one day.
const programs =
  /\.(?:exe|msi|msix|appx|com|scr|pif|bat|cmd|ps1|psm1|vbs|vbe|js|jse|wsf|wsh|hta|cpl|jar|lnk|reg|apk|aab|dll|sys|scf|url|inf)$/i;
export const fileAllowed = (name) => !programs.test(String(name).trim());
export const PROGRAM_FILE =
  "Программы и скрипты прикреплять нельзя. Подойдут документы, картинки, таблицы и архивы.";

/** A long name is cut before its extension: a file without one does not open. */
export function attachmentName(name) {
  if (name.length <= 180) return name;
  const extension = /\.\w{1,12}$/.exec(name)?.[0] || "";
  return (
    name.slice(0, 180 - extension.length).replace(/[\ud800-\udbff]$/, "") +
    extension
  );
}
export function fileSizeText(size, english = false) {
  const large = size >= 1024 * 1024,
    value = large ? size / 1024 / 1024 : Math.ceil(size / 1024),
    text = large && value < 10 ? value.toFixed(1) : String(Math.round(value));
  return (
    (english ? text : text.replace(".", ",")) +
    "\u00a0" +
    (large ? (english ? "MB" : "МБ") : english ? "KB" : "КБ")
  );
}
export const sameFile = (left, right) =>
  left.hash || right.hash
    ? left.hash === right.hash
    : left.data
      ? left.data === right.data
      : left.name === right.name && left.size === right.size;
/** Backups and other devices may bring anything: only sound files pass. */
export function validAttachment(file) {
  if (
    !file ||
    typeof file.name !== "string" ||
    !file.name.trim() ||
    file.name.length > 180 ||
    !fileAllowed(file.name) ||
    !Number.isSafeInteger(file.size) ||
    file.size < 1
  )
    return false;
  if (file.hash !== undefined)
    return (
      file.data === undefined &&
      file.size <= MOST_FILE_BYTES &&
      /^[0-9a-f]{64}$/.test(file.hash)
    );
  if (typeof file.data !== "string" || file.size > 60 * 1024 * 1024)
    return false;
  const comma = file.data.indexOf(","),
    payload = file.data.slice(comma + 1);
  return (
    /^data:[\w.+/-]*;base64$/.test(file.data.slice(0, comma)) &&
    payload.length % 4 === 0 &&
    /^[A-Za-z0-9+/]+={0,2}$/.test(payload) &&
    (payload.length / 4) * 3 -
      (payload.endsWith("==") ? 2 : payload.endsWith("=") ? 1 : 0) ===
      file.size
  );
}
/** What a record keeps of a chosen file. */
export const storedFile = ({ name, size, hash, data }) => ({
  name: attachmentName(name),
  size,
  ...(hash ? { hash } : { data }),
});
