import assert from "node:assert/strict";
import test from "node:test";
import { EDITORIAL_STANDARD } from "../app/editorialStandard.ts";

test("редакционный стандарт: ключевые правила на месте и не короче порога кэша", () => {
  assert.ok(EDITORIAL_STANDARD.length > 20000);
  for (const text of ["Редакционный стандарт", "Млахим", "Санхедрин", "Йермиягу", "Шмуэль 1, 9:17", "Машиах бен Давид", "Шэоль", "Зхария"]) assert.ok(EDITORIAL_STANDARD.includes(text), text);
  assert.ok(!EDITORIAL_STANDARD.includes("Ирмиягу"));
});
