import { crc32, deflateRawSync } from "node:zlib";
/** A small ZIP archive, as Word and Excel write them. */
export function zip(files) {
  const parts = [],
    directory = [];
  let at = 0;
  for (const [name, text] of Object.entries(files)) {
    const title = Buffer.from(name),
      source = Buffer.from(text),
      packed = deflateRawSync(source),
      head = Buffer.alloc(30);
    head.writeUInt32LE(0x04034b50, 0);
    head.writeUInt16LE(20, 4);
    head.writeUInt16LE(8, 8);
    head.writeUInt32LE(crc32(source), 14);
    head.writeUInt32LE(packed.length, 18);
    head.writeUInt32LE(source.length, 22);
    head.writeUInt16LE(title.length, 26);
    const entry = Buffer.alloc(46);
    entry.writeUInt32LE(0x02014b50, 0);
    head.copy(entry, 6, 4, 30);
    entry.writeUInt32LE(at, 42);
    parts.push(head, title, packed);
    directory.push(entry, title);
    at += 30 + title.length + packed.length;
  }
  const list = Buffer.concat(directory),
    end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(Object.keys(files).length, 8);
  end.writeUInt16LE(Object.keys(files).length, 10);
  end.writeUInt32LE(list.length, 12);
  end.writeUInt32LE(at, 16);
  return Buffer.concat([...parts, list, end]);
}
export const docx = (paragraphs) =>
  zip({
    "[Content_Types].xml": "<Types/>",
    "word/document.xml":
      "<w:document><w:body>" +
      paragraphs
        .map((text) => `<w:p><w:r><w:t>${text}</w:t></w:r></w:p>`)
        .join("") +
      "</w:body></w:document>",
  });
export const xlsx = () =>
  zip({
    "xl/workbook.xml":
      '<workbook><sheets><sheet name="Смета &amp; план" sheetId="1"/></sheets></workbook>',
    "xl/styles.xml":
      '<styleSheet><numFmts><numFmt numFmtId="164" formatCode="dd.mm.yyyy"/><numFmt numFmtId="165" formatCode="#,##0.00&quot; д&quot;"/></numFmts><cellXfs><xf numFmtId="0"/><xf numFmtId="164"/><xf numFmtId="165"/></cellXfs></styleSheet>',
    "xl/sharedStrings.xml":
      "<sst><si><t>Плитка</t></si><si><r><t>Кле</t></r><r><t>й</t></r></si></sst>",
    "xl/worksheets/sheet1.xml":
      '<worksheet><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" s="1"><v>46357</v></c><c r="C1" s="2"><v>12500.5</v></c></row><row r="2"><c r="A2" t="s"><v>1</v></c><c r="B2" s="1"/><c r="C2"><v>0.30000000000000004</v></c></row></sheetData></worksheet>',
  });
