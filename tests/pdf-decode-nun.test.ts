import assert from "node:assert/strict";
import test from "node:test";
import { decodeWord } from "../app/pdfCommentary.ts";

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
