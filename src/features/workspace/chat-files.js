/** Reads files attached to a message on the device itself. The assistant gets
    text and small pictures, never the file. */
export const MOST_CHAT_FILES = 40;
export const HEAVIEST_CHAT_FILE = 60 * 1024 * 1024;
const TEXT_BUDGET = 400_000,
  UNPACKED = 80 * 1024 * 1024,
  SCAN_PAGES = 12,
  MOST_PAGES = 200,
  MOST_IMAGES = 60;
const pictureFiles = /\.(?:jpe?g|jfif|png|webp|avif|gif|bmp)$/i,
  plainFiles = /\.(?:txt|md|csv|tsv|json|xml|html?|log|ofx|qif|ics|srt|rtf)$/i;
export const isPicture = (name) => pictureFiles.test(name);

/** Card, account and personal numbers keep only their last four digits. Sums
    with spaces between thousands are not touched. */
export function maskNumbers(text) {
  const hide = (match) => "•" + match.replace(/[^0-9A-Z]/gi, "").slice(-4);
  return (
    text
      // IBAN, together or in groups of four.
      .replace(
        /\b[A-Z]{2}\d{2}(?:[A-Z0-9]{11,30}|(?: [A-Z0-9]{4}){3,7}(?: [A-Z0-9]{1,4})?)\b/g,
        hide,
      )
      .replace(/(?<![\d.,])\d{4}([ -])\d{4}\1\d{4}\1\d{4}(?![\d.,]?\d)/g, hide)
      .replace(/(?<![\d.,])\d{11,}(?![.,]?\d)/g, hide)
  );
}
export function decodeText(bytes) {
  if (bytes[0] === 0xff && bytes[1] === 0xfe)
    return new TextDecoder("utf-16le").decode(bytes);
  if (bytes[0] === 0xfe && bytes[1] === 0xff)
    return new TextDecoder("utf-16be").decode(bytes);
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1251").decode(bytes);
  }
}
/** Opens the wanted parts of a ZIP (DOCX and XLSX are such archives). */
export async function unzip(bytes, wanted) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength),
    result = new Map();
  let end = bytes.length - 22;
  while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw Error("not an archive");
  let at = view.getUint32(end + 16, true),
    room = UNPACKED;
  for (let left = view.getUint16(end + 10, true); left; left--) {
    if (view.getUint32(at, true) !== 0x02014b50) throw Error("damaged");
    const method = view.getUint16(at + 10, true),
      packed = view.getUint32(at + 20, true),
      nameLength = view.getUint16(at + 28, true),
      start = view.getUint32(at + 42, true),
      name = new TextDecoder().decode(
        bytes.subarray(at + 46, at + 46 + nameLength),
      );
    at +=
      46 +
      nameLength +
      view.getUint16(at + 30, true) +
      view.getUint16(at + 32, true);
    if (!wanted(name)) continue;
    const body =
        start +
        30 +
        view.getUint16(start + 26, true) +
        view.getUint16(start + 28, true),
      source = bytes.subarray(body, body + packed);
    if (method === 0) {
      room -= source.length;
      result.set(name, source);
    } else if (method === 8) {
      // Counted while unpacking: the archive may lie about the sizes.
      const reader = new Blob([source])
          .stream()
          .pipeThrough(new DecompressionStream("deflate-raw"))
          .getReader(),
        parts = [];
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        room -= value.length;
        if (room < 0) {
          await reader.cancel();
          throw Error("too large");
        }
        parts.push(value);
      }
      result.set(name, new Uint8Array(await new Blob(parts).arrayBuffer()));
    }
    if (room < 0) throw Error("too large");
  }
  return result;
}
const xmlText = (xml) =>
  xml.replace(/<[^>]*>/g, "").replace(/&(#x?[\da-f]+|\w+);/gi, (all, code) => {
    if (code[0] === "#")
      return String.fromCodePoint(
        Math.min(
          0x10ffff,
          parseInt(code.replace(/^#x?/i, ""), /^#x/i.test(code) ? 16 : 10) ||
            32,
        ),
      );
    return { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" }[code] || all;
  });
const xmlAttribute = (tag, name) =>
  new RegExp("(?:^|\\s)" + name + '="([^"]*)"').exec(tag)?.[1];
const zipText = (files, name) =>
  files.has(name) ? new TextDecoder().decode(files.get(name)) : "";
export async function readDocx(bytes) {
  const files = await unzip(bytes, (name) => name === "word/document.xml");
  return xmlText(
    zipText(files, "word/document.xml")
      // Removed in review, commands of fields, a second copy of a text box.
      .replace(/<w:(delText|instrText)\b[^>]*>[\s\S]*?<\/w:\1>/g, "")
      .replace(/<mc:Fallback\b[^>]*>[\s\S]*?<\/mc:Fallback>/g, "")
      .replace(/<w:tab\b[^>]*>/g, "\t")
      .replace(/<w:br\b[^>]*>|<\/w:p>/g, "\n")
      // A cell of a table stays in the line of its row.
      .replace(/\n?<\/w:tc>/g, " | ")
      .replace(/<\/w:tr>/g, "\n"),
  );
}
async function readSlides(bytes) {
  const files = await unzip(bytes, (name) =>
    /^ppt\/slides\/slide\d+\.xml$/.test(name),
  );
  return [...files.keys()]
    .sort((a, b) => /\d+/.exec(a)[0] - /\d+/.exec(b)[0])
    .map((name) =>
      xmlText(
        zipText(files, name).replace(/<a:br\b[^>]*>|<\/a:p>/g, "\n"),
      ).trim(),
    )
    .join("\n\n");
}
async function readOdt(bytes) {
  const files = await unzip(bytes, (name) => name === "content.xml");
  return xmlText(
    zipText(files, "content.xml")
      .replace(/<text:tracked-changes\b[\s\S]*?<\/text:tracked-changes>/g, "")
      .replace(/<text:tab\b[^>]*>/g, "\t")
      .replace(/<text:s\b[^>]*>/g, " ")
      .replace(/<text:line-break\b[^>]*>|<\/text:[ph]>/g, "\n"),
  );
}
/** RTF writes Russian letters as codes: without this they are not words. */
export function readRtf(source) {
  const skipped =
    /^\{\\(?:\*|fonttbl|colortbl|stylesheet|info|pict|object|header|footer|themedata|listtable)/;
  let text = "",
    depth = 0;
  for (let at = 0; at < source.length;) {
    const rest = source.slice(at, at + 40);
    if (source[at] === "{") {
      if (depth || skipped.test(rest)) depth++;
      at++;
      continue;
    }
    if (source[at] === "}") {
      if (depth) depth--;
      at++;
      continue;
    }
    const code =
      /^\\(?:'([\da-f]{2})|u(-?\d+) ?(?:\\'[\da-f]{2}|[^\\{}])?|([a-z]+)(-?\d+)? ?|([^a-z]))/i.exec(
        rest,
      );
    if (code) {
      at += code[0].length;
      if (depth) continue;
      if (code[1])
        text += new TextDecoder("windows-1251").decode(
          Uint8Array.of(parseInt(code[1], 16)),
        );
      else if (code[2]) text += String.fromCharCode(Number(code[2]) & 0xffff);
      else if (/^(?:par|line|row|sect|page)$/.test(code[3])) text += "\n";
      else if (code[3] === "tab") text += "\t";
      else if (code[3] === "cell") text += " | ";
      else if (code[5] === "~") text += " ";
      else if (/[\\{}]/.test(code[5] || "")) text += code[5];
      continue;
    }
    if (!depth && !/[\r\n]/.test(source[at])) text += source[at];
    at++;
  }
  return text;
}
const excelDate = (serial, clock) => {
  const text = new Date(Math.round((serial - 25569) * 86400) * 1000)
    .toISOString()
    .replace("T", " ");
  return clock && serial % 1 ? text.slice(0, 16) : text.slice(0, 10);
};
/** "C7" is the third column: 2. A far one is not worth hundreds of blanks. */
const columnOf = (address) => {
  const letters = /^[A-Z]{1,3}/i.exec(address || "")?.[0].toUpperCase() || "",
    place = [...letters].reduce(
      (sum, letter) => sum * 26 + letter.charCodeAt(0) - 64,
      0,
    );
  return place > 200 ? 0 : place - 1;
};
export async function readXlsx(bytes) {
  const files = await unzip(bytes, (name) =>
      /^xl\/(?:workbook\.xml|_rels\/workbook\.xml\.rels|styles\.xml|sharedStrings\.xml|worksheets\/[^/]+\.xml)$/i.test(
        name,
      ),
    ),
    // Some programs write <x:row> where Excel writes <row>.
    part = (name) =>
      zipText(files, name).replace(
        /<(\/?)[A-Za-z][\w.-]*:(?=[A-Za-z])/g,
        "<$1",
      ),
    shared = [
      ...part("xl/sharedStrings.xml").matchAll(/<si\b[^>]*>([\s\S]*?)<\/si>/g),
    ].map((match) => xmlText(match[1].replace(/<rPh[\s\S]*?<\/rPh>/g, ""))),
    styles = part("xl/styles.xml"),
    custom = new Set(
      [...styles.matchAll(/<numFmt\b([^>]*)>/g)]
        .filter((match) =>
          /[dmyhs]/i.test(
            (xmlAttribute(match[1], "formatCode") || "").replace(
              /&quot;[\s\S]*?&quot;|\[[^\]]*\]|\\./g,
              "",
            ),
          ),
        )
        .map((match) => Number(xmlAttribute(match[1], "numFmtId"))),
    ),
    dates = [
      ...(/<cellXfs\b[\s\S]*?<\/cellXfs>/.exec(styles)?.[0] || "").matchAll(
        /<xf\b([^>]*)>/g,
      ),
    ].map((match) => {
      const id = Number(xmlAttribute(match[1], "numFmtId"));
      return (id >= 14 && id <= 22) || (id >= 45 && id <= 47) || custom.has(id);
    }),
    links = new Map(
      [
        ...part("xl/_rels/workbook.xml.rels").matchAll(
          /<Relationship\b([^>]*)>/g,
        ),
      ].map((match) => [
        xmlAttribute(match[1], "Id"),
        "xl/" +
          (xmlAttribute(match[1], "Target") || "").replace(/^\/?(?:xl\/)?/, ""),
      ]),
    ),
    number = (name) => Number(/(\d+)\.xml$/i.exec(name)?.[1] || 0),
    written = [...files.keys()]
      .filter((name) => /worksheets\//i.test(name))
      .sort((a, b) => number(a) - number(b)),
    book = [...part("xl/workbook.xml").matchAll(/<sheet\b([^>]*)>/g)].map(
      (match, place) => ({
        name: xmlText(xmlAttribute(match[1], "name") || ""),
        // A sheet moved in the book keeps its old number in the archive.
        file: links.get(xmlAttribute(match[1], "r:id")) || written[place],
      }),
    ),
    sheets = book.some(({ file }) => files.has(file))
      ? book.filter(({ file }) => files.has(file))
      : written.map((file) => ({ name: "", file }));
  return sheets
    .map((sheet) => {
      const rows = [];
      for (const row of part(sheet.file).matchAll(
        /<row\b[^>]*>([\s\S]*?)<\/row>/g,
      )) {
        const cells = [];
        for (const cell of row[1].matchAll(
          /<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g,
        )) {
          const type = xmlAttribute(cell[1], "t"),
            raw = /<v\b[^>]*>([\s\S]*?)<\/v>/.exec(cell[2] || "")?.[1];
          let value = "";
          if (type === "s") value = shared[Number(raw)] || "";
          else if (type === "inlineStr") value = xmlText(cell[2] || "");
          else if (raw !== undefined) {
            const number = Number(raw);
            value =
              type || !Number.isFinite(number)
                ? xmlText(raw)
                : dates[Number(xmlAttribute(cell[1], "s"))] &&
                    number > 0 &&
                    number < 2958466
                  ? excelDate(number, true)
                  : String(Number(number.toFixed(6)));
          }
          // An empty cell is often not written at all. Without its place an
          // income would move into the column of expenses.
          const place = columnOf(xmlAttribute(cell[1], "r"));
          while (cells.length < place) cells.push("");
          cells.push(value.replace(/\s+/g, " ").trim());
        }
        if (cells.some(Boolean)) rows.push(cells.join(" | "));
      }
      return (sheet.name ? "# " + sheet.name + "\n" : "") + rows.join("\n");
    })
    .join("\n\n");
}
/** The pieces of a page put back into lines, with the columns apart. */
export function pageLines(items) {
  const lines = [];
  for (const { str, transform, width } of items) {
    if (!str?.trim()) continue;
    const [, , , height, x, y] = transform,
      near = Math.max(2, Math.abs(height || transform[0]) * 0.4);
    let line = lines.findLast((row) => Math.abs(row.y - y) <= near);
    if (!line) lines.push((line = { y, parts: [] }));
    line.parts.push({ x, end: x + (width || 0), str, near });
  }
  return lines
    .sort((a, b) => b.y - a.y)
    .map(({ parts }) => {
      let text = "",
        end = null;
      for (const part of parts.sort((a, b) => a.x - b.x)) {
        if (end !== null)
          text +=
            part.x - end > part.near * 4
              ? " | "
              : part.x - end > part.near * 0.3
                ? " "
                : "";
        text += part.str;
        end = part.end;
      }
      return text.replace(/\s+/g, " ").trim();
    })
    .join("\n");
}
let pdfLoading;
/** The PDF engine is heavy: it is loaded with the first PDF. */
const pdfEngine = () =>
  (pdfLoading ||= Promise.all([
    import("pdfjs-dist/legacy/build/pdf.min.mjs"),
    import("pdfjs-dist/legacy/build/pdf.worker.min.mjs?url"),
  ])
    .then(([pdf, worker]) => {
      pdf.GlobalWorkerOptions.workerSrc = worker.default;
      return pdf;
    })
    .catch((error) => {
      pdfLoading = undefined;
      throw error;
    }));
const canvasJpeg = (canvas) => canvas.toDataURL("image/jpeg", 0.8);
async function readPdf(bytes, side) {
  const pdf = await pdfEngine(),
    task = pdf.getDocument({
      data: bytes,
      isEvalSupported: false,
      useWasm: false,
      disableFontFace: true,
    });
  try {
    const document = await task.promise,
      pages = [],
      images = [];
    let skipped = Math.max(0, document.numPages - MOST_PAGES);
    for (
      let number = 1;
      number <= Math.min(document.numPages, MOST_PAGES);
      number++
    ) {
      const page = await document.getPage(number),
        text = pageLines((await page.getTextContent()).items);
      if (text.replace(/\s/g, "").length >= 20) pages.push(text);
      else if (images.length >= SCAN_PAGES) skipped++;
      else {
        // A scan has no text: the page itself becomes a picture.
        const size = page.getViewport({ scale: 1 }),
          viewport = page.getViewport({
            scale: side / Math.max(size.width, size.height),
          }),
          canvas = globalThis.document.createElement("canvas");
        canvas.width = Math.round(viewport.width);
        canvas.height = Math.round(viewport.height);
        await page.render({ canvas, viewport }).promise;
        images.push(canvasJpeg(canvas));
        canvas.width = canvas.height = 0;
      }
      page.cleanup();
    }
    return {
      text: pages.join("\n--- page ---\n"),
      images,
      note: skipped ? skipped + " pages were not read" : "",
    };
  } finally {
    await task.destroy();
  }
}
async function readPicture(bytes, side) {
  // Not an <img> with a blob: address: the policy of the app does not open it.
  const image = await createImageBitmap(new Blob([bytes]));
  try {
    const scale = Math.min(1, side / Math.max(image.width, image.height)),
      canvas = document.createElement("canvas"),
      context = canvas.getContext("2d");
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    context.fillStyle = "#fff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvasJpeg(canvas);
  } finally {
    image.close();
  }
}
/** What the file is by its first bytes: banks give a web page the name .xls,
    and a file from a messenger may come without an extension at all. */
export async function fileKind(name, bytes) {
  const start = String.fromCharCode(...bytes.subarray(0, 1024));
  if (start.includes("%PDF-")) return "pdf";
  if (/^(?:\xff\xd8\xff|\x89PNG|GIF8|RIFF[\s\S]{4}WEBP)/.test(start))
    return "picture";
  if (/^[\s\S]{4}ftyp(?:hei|hev|mif1|msf1)/.test(start)) return "heic";
  if (start.startsWith("\xd0\xcf\x11\xe0")) return "old";
  if (start.startsWith("{\\rtf")) return "rtf";
  if (start.startsWith("PK")) {
    let kind = "";
    await unzip(bytes, (part) => {
      if (part === "word/document.xml") kind = "docx";
      else if (/^xl\/workbook\.xml$/i.test(part)) kind = "xlsx";
      else if (part === "ppt/presentation.xml") kind = "pptx";
      else if (part === "content.xml") kind = "odt";
      return false;
    });
    return kind === "odt" && /\.od[sp]$/i.test(name) ? "" : kind;
  }
  if (pictureFiles.test(name)) return "picture";
  // Any other file is text when it has no bytes that text never has.
  return plainFiles.test(name) || !/[\x00-\x08\x0e-\x1a]/.test(start)
    ? "text"
    : "";
}
async function readOne(name, bytes, side) {
  const kind = await fileKind(name, bytes);
  if (kind === "picture")
    return { text: "", images: [await readPicture(bytes, side)] };
  if (kind === "pdf") return readPdf(bytes, side);
  if (kind === "docx") return { text: await readDocx(bytes) };
  if (kind === "xlsx") return { text: await readXlsx(bytes) };
  if (kind === "pptx") return { text: await readSlides(bytes) };
  if (kind === "odt") return { text: await readOdt(bytes) };
  if (kind === "rtf") return { text: readRtf(decodeText(bytes)) };
  if (kind === "text") return { text: decodeText(bytes) };
  return { text: "", unread: true, why: kind };
}
const unreadNotes = {
  password: "protected with a password, contents not read",
  old: "an old Office format, contents not read: save it as DOCX, XLSX or PDF",
  heic: "a HEIC photo, not read: send it as JPG",
  large: "larger than 60 MB, contents not read",
};
/**
 * Prepares files for one request. `load(file)` gives the bytes of a file.
 * A file that cannot be read still goes by its name: it can be put into a
 * project all the same. `unread` lists such files for the person, `why` holds
 * the known reasons by the name.
 */
export async function filesForAssistant(files, load, stopped = () => false) {
  const count = files.filter(({ name }) => pictureFiles.test(name)).length,
    side = count > 10 ? 512 : count > 3 ? 1024 : 1600,
    result = [],
    unread = [],
    why = {},
    cut = [];
  let room = TEXT_BUDGET,
    pictureRoom = MOST_IMAGES;
  for (const file of files) {
    if (stopped()) break;
    const row = { id: file.id, name: maskNumbers(file.name) };
    let read = { unread: true, why: "large" };
    if (file.size <= HEAVIEST_CHAT_FILE)
      try {
        read = await readOne(file.name, await load(file), side);
      } catch (error) {
        read = {
          unread: true,
          why: error?.name === "PasswordException" ? "password" : "",
        };
      }
    let text = maskNumbers(
      (read.text || "")
        .replace(/[^\S\n\t]+/g, " ")
        .replace(/\n\s*\n\s*\n+/g, "\n\n")
        .trim(),
    );
    const notes = [read.note].filter(Boolean);
    if (text.length > room) {
      text = text.slice(0, room);
      notes.push("the end of the text was cut off");
    }
    const images = (read.images || []).slice(0, pictureRoom);
    if (images.length < (read.images || []).length)
      notes.push("some pictures were left out");
    room -= text.length;
    pictureRoom -= images.length;
    if (notes.length) cut.push(file.name);
    if (read.unread || (!text && !images.length)) {
      unread.push(file.name);
      if (read.why) why[file.name] = read.why;
      notes.push(
        unreadNotes[read.why] ||
          "contents could not be read, only the name is known",
      );
    }
    if (text) row.text = text;
    if (images.length) row.images = images;
    if (notes.length) row.note = notes.join("; ");
    result.push(row);
  }
  return { files: result, unread, why, cut };
}

/** A model writes the same file as f1, F1, 1 or by its name. An unknown one
    stays as it was, so that the reader hears about it. */
export function withFileIds(changes, files) {
  const found = (value) => {
    const said = String(value ?? "")
        .trim()
        .toLowerCase(),
      id = /^(?:f|#|№)?\s*0*(\d+)$/.exec(said)?.[1],
      named = files.filter((file) =>
        [file.name, maskNumbers(file.name)].some(
          (name) => name.toLowerCase() === said,
        ),
      );
    return (
      (named.length === 1 && named[0].id) ||
      files.find((file) => id && file.id === "f" + id)?.id ||
      value
    );
  };
  return changes.map((change) => {
    if (
      !["projectFiles", "archiveItems"].includes(change?.collection) ||
      typeof change.data !== "string"
    )
      return change;
    const values = JSON.parse(change.data),
      key = change.collection === "projectFiles" ? "file" : "coverFile";
    if (values?.[key] == null || values[key] === "") return change;
    return {
      ...change,
      data: JSON.stringify({ ...values, [key]: found(values[key]) }),
    };
  });
}
/** Places of the operations whose sum is nowhere in the text of the files. */
export function unseenAmounts(changes, text) {
  const wrong = new Set();
  if (!text) return wrong;
  const seen = new Map(),
    known = (amount) => {
      const [whole, cents] = Number(amount).toFixed(2).split("."),
        groups = whole.replace(/\B(?=(\d{3})+$)/g, "[\\s.,'’]?"),
        tail =
          cents === "00"
            ? "(?:[.,]00?)?"
            : "[.,]" + (cents[1] === "0" ? cents[0] + "0?" : cents);
      return new RegExp(
        "(?<!\\d)(?<!\\d[.,])" + groups + tail + "(?!\\d|[.,]\\d)",
      ).test(text);
    };
  changes.forEach((change, index) => {
    if (
      change.collection !== "financeLogs" ||
      change.operation !== "upsert" ||
      !change.data
    )
      return;
    const { amount } = JSON.parse(change.data);
    if (!Number.isFinite(Number(amount)) || amount == null) return;
    if (!seen.has(amount)) seen.set(amount, known(amount));
    if (!seen.get(amount)) wrong.add(index);
  });
  return wrong;
}
