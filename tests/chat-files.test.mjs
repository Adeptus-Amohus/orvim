import test from "node:test";
import assert from "node:assert/strict";
import {
  decodeText,
  fileKind,
  filesForAssistant,
  maskNumbers,
  pageLines,
  readDocx,
  readRtf,
  readXlsx,
  unseenAmounts,
  withFileIds,
} from "../src/features/workspace/chat-files.js";
import { docx, xlsx, zip } from "./zip-fixture.mjs";

test("personal numbers are hidden and sums are not", () => {
  for (const [text, shown] of [
    ["Карта 4400 4301 2345 6789 KZT", "Карта •6789 KZT"],
    ["4400430123456789", "•6789"],
    ["ИИН 900101300123, Асель", "ИИН •0123, Асель"],
    ["KZ75125KZT1001300335 счёт", "•0335 счёт"],
    ["KZ75 125K ZT10 0130 0335", "•0335"],
    ["+77011234567", "+•4567"],
  ])
    assert.equal(maskNumbers(text), shown);
  for (const text of [
    "- 1 234 567,00 ₸ 12 345,50",
    "01.12.2026 14:05 250 000 000",
    "4 990 | 12 500 | 1 000 000",
    "1500 2500 3500 4500.50",
    "0.33333333333333331",
    "+ 120 000,00 ₸",
  ])
    assert.equal(maskNumbers(text), text);
});
test("old Russian exports are read as well as new ones", () => {
  assert.equal(decodeText(new TextEncoder().encode("Счёт")), "Счёт");
  assert.equal(decodeText(new Uint8Array([0xd1, 0xf7, 0xb8, 0xf2])), "Счёт");
});
test("Word and Excel files give their text", async () => {
  assert.equal(
    (await readDocx(docx(["Договор &lt;1&gt;", "Срок: март"]))).trim(),
    "Договор <1>\nСрок: март",
  );
  assert.equal(
    await readXlsx(xlsx()),
    "# Смета & план\nПлитка | 2026-12-01 | 12500.5\nКлей |  | 0.3",
  );
  await assert.rejects(readXlsx(Buffer.from("not a book at all, only words")));
  const bomb = zip({ "word/document.xml": "a".repeat(90 * 1024 * 1024) });
  await assert.rejects(readDocx(bomb), /too large/);
});
test("an empty cell keeps its column, a moved sheet keeps its name", async () => {
  const cell = (at, value) => `<x:c r="${at}"><x:v>${value}</x:v></x:c>`,
    sheet = (rows) =>
      `<x:worksheet><x:sheetData>${rows.map((row) => `<x:row>${row}</x:row>`).join("")}</x:sheetData></x:worksheet>`;
  assert.equal(
    await readXlsx(
      zip({
        "xl/workbook.xml":
          '<x:workbook><x:sheets><x:sheet name="Итог" sheetId="2" r:id="rId2"/><x:sheet name="Траты" sheetId="1" r:id="rId1"/></x:sheets></x:workbook>',
        "xl/_rels/workbook.xml.rels":
          '<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Target="/xl/worksheets/sheet2.xml"/></Relationships>',
        "xl/worksheets/sheet1.xml": sheet([
          cell("A1", 1) + cell("B1", 500),
          cell("A2", 2) + cell("C2", 900),
        ]),
        "xl/worksheets/sheet2.xml": sheet([cell("A1", 7)]),
      }),
    ),
    "# Итог\n7\n\n# Траты\n1 | 500\n2 |  | 900",
  );
});
test("Word gives the text as it is now, without what was removed", async () => {
  assert.equal(
    (
      await readDocx(
        zip({
          "word/document.xml":
            "<w:p><w:t>Сумма </w:t><w:del><w:delText>100</w:delText></w:del><w:ins><w:t>250</w:t></w:ins></w:p>",
        }),
      )
    ).trim(),
    "Сумма 250",
  );
});
test("RTF gives words, not codes", () => {
  assert.equal(
    readRtf(
      "{\\rtf1\\ansi{\\fonttbl{\\f0 Arial;}}{\\*\\generator Word;}\\f0\\fs24 \\'d1\\'f7\\'b8\\'f2 \\u1085?\\u1072? 5\\{a\\}\\par end}",
    ),
    "Счёт на 5{a}\nend",
  );
});
test("a file is known by its contents, not by its name", async () => {
  const bytes = (text) => new Uint8Array(Buffer.from(text, "latin1"));
  for (const [name, content, kind] of [
    ["выписка", "%PDF-1.4", "pdf"],
    ["выписка.xls", "<html><table>", "text"],
    ["старая.xls", "\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1\0", "old"],
    ["IMG_1.HEIC", "\0\0\0\x18ftypheic", "heic"],
    ["IMG_2", "\xff\xd8\xff\xe0", "picture"],
    ["чертёж.dwg", "AC1027\0\0\x01", ""],
  ])
    assert.equal(await fileKind(name, bytes(content)), kind, name);
  assert.equal(await fileKind("a.docm", new Uint8Array(docx(["a"]))), "docx");
  assert.equal(
    await fileKind("архив.zip", new Uint8Array(zip({ a: "b" }))),
    "",
  );
});
test("a page of a statement keeps its columns", () => {
  const piece = (str, x, y, width) => ({
    str,
    width,
    transform: [9, 0, 0, 9, x, y],
  });
  assert.equal(
    pageLines([
      piece("Покупка", 200, 700, 40),
      piece("- 500 ₸", 120, 700.5, 30),
      piece("01.12.26", 40, 700, 36),
      piece("Magnum", 243, 700, 30),
      piece("02.12.26", 40, 680, 36),
    ]),
    "01.12.26 | - 500 ₸ | Покупка Magnum\n02.12.26",
  );
});
test("an unreadable file still goes by its name, a long one is cut", async () => {
  const files = [
      { id: "f1", name: "чертёж.dwg", size: 10 },
      { id: "f2", name: "сломан.docx", size: 10 },
      { id: "f3", name: "журнал.txt", size: 500_000 },
      { id: "f4", name: "огромный.txt", size: 80 * 1024 * 1024 },
    ],
    result = await filesForAssistant(files, async ({ size }) =>
      Buffer.alloc(size, size === 10 ? "PK\x03\x04\x00" : "a "),
    );
  assert.deepEqual(result.unread, [
    "чертёж.dwg",
    "сломан.docx",
    "огромный.txt",
  ]);
  assert.deepEqual(result.why, { "огромный.txt": "large" });
  assert.deepEqual(result.cut, ["журнал.txt"]);
  assert.equal(result.files[2].text.length, 400_000);
  assert.equal(result.files.length, 4);
});

test("a file is found by any number or name the model gives it", () => {
  const files = [
      { id: "f1", name: "Договор.docx" },
      { id: "f12", name: "2.jpg" },
    ],
    put = (collection, data) =>
      JSON.parse(
        withFileIds(
          [
            {
              collection,
              operation: "upsert",
              id: 1,
              data: JSON.stringify(data),
            },
          ],
          files,
        )[0].data,
      );
  for (const said of ["f1", "F1", "1", 1, "f01", " договор.docx "])
    assert.equal(put("projectFiles", { file: said }).file, "f1", String(said));
  assert.equal(put("archiveItems", { coverFile: "12" }).coverFile, "f12");
  assert.equal(put("archiveItems", { coverFile: "2.jpg" }).coverFile, "f12");
  assert.equal(put("archiveItems", { coverFile: "f7" }).coverFile, "f7");
  assert.deepEqual(put("archiveItems", { name: "1" }), { name: "1" });
  assert.deepEqual(put("tasks", { file: "1" }), { file: "1" });
});
test("a misread sum is noticed in every way banks write them", () => {
  const wrong = (text, ...sums) => [
    ...unseenAmounts(
      sums.map((amount) => ({
        collection: "financeLogs",
        operation: "upsert",
        data: JSON.stringify({ amount }),
      })),
      text,
    ),
  ];
  const text =
    "11.10.26 - 7 417,00 ₸\n12.10.26 - 1 234 567,50 ₸\n$3,200.00 1'250.75 900 12.5 6.700,10";
  assert.deepEqual(
    wrong(text, 7417, 1234567.5, 3200, 1250.75, 900, 12.5, 6700.1),
    [],
  );
  assert.deepEqual(
    wrong(text, 7414, 417.5, 90, 1234567, 320, 12),
    [0, 1, 2, 3, 4, 5],
  );
  assert.deepEqual(wrong("", 5), []);
});
