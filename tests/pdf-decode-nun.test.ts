import assert from "node:assert/strict";
import test from "node:test";
import { decodeWord, restoreDroppedNuns } from "../app/pdfCommentary.ts";

// Слова идут в PDF справа налево (decodeWord разворачивает строку). «נ» — управляющий символ, номер разный.
test("любой управляющий символ шрифта читается как נ", () => {
  // «מניה»: в PDF порядок обратный — ה י נ מ
  for (const code of [0x04, 0x05, 0x08, 0x0e, 0x10, 0x11, 0x12, 0x14, 0x17, 0x1b]) {
    const raw = ["\u00e4", "\u00e9", String.fromCharCode(code), "\u00ee"].join("");
    assert.equal(decodeWord(raw), "מניה", `код 0x${code.toString(16)}`);
  }
});

test("обычные буквы и пробелы не затронуты", () => {
  assert.equal(decodeWord("\u00e0\u00e1"), "בא");
});

test("«נ» с кодом 10, потерянная текстовым слоем, возвращается по потоку команд", () => {
  const items = [{ str: "\u00cc\u00c8\u02d8\u0011", fontName: "f1" }, { str: "\u00cc\u00c8\u02d8", fontName: "f3" }, { str: "\u00cc\u00c8\u02d8", fontName: "f3" }];
  restoreDroppedNuns(items, [{ font: "f3", text: "\u00cc\u00c8\u02d8\n" }]);
  assert.equal(items[0].str, "\u00cc\u00c8\u02d8\u0011");
  assert.equal(decodeWord(items[1].str), "נשים");
  assert.equal(items[2].str, "\u00cc\u00c8\u02d8");
});
