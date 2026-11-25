import assert from "node:assert/strict";
import { test } from "node:test";
import { groupOf, themeOf } from "../app/lexiconThemes.ts";

test("группа определяется по части речи, виду статьи и имени", () => {
  assert.equal(groupOf({ pos: "глагол" }), "Глаголы");
  assert.equal(groupOf({ pos: "союз + глагол" }), "Глаголы");
  assert.equal(groupOf({ pos: "прич. мн." }), "Причастия");
  assert.equal(groupOf({ pos: "сущ. + суффикс" }), "Существительные");
  assert.equal(groupOf({ pos: "предлог + сущ." }), "Существительные");
  assert.equal(groupOf({ pos: "предлог + суффикс" }), "Служебные слова");
  assert.equal(groupOf({ pos: "предлог" }), "Служебные слова");
  assert.equal(groupOf({ pos: "имя" }), "Имена");
  assert.equal(groupOf({ pos: "сокращение" }), "Сокращения");
  assert.equal(groupOf({ kind: "abbr", pos: "" }), "Сокращения");
  assert.equal(groupOf({ kind: "term" }), "Термины и формулы");
  assert.equal(groupOf({}), "Другое");
});

test("тематика берётся из перевода и примечания", () => {
  assert.equal(themeOf({ pos: "сущ.", ru: ["жертва; приношение"] }), "Храм и жертвы");
  assert.equal(themeOf({ pos: "сущ.", ru: ["развод"], note: "муж даёт жене письмо" }), "Брак и семья");
  assert.equal(themeOf({ pos: "глагол", ru: ["судить; выносить приговор"] }), "Суд и право");
  assert.equal(themeOf({ pos: "сущ.", ru: ["суббота"] }), "Суббота и праздники");
  assert.equal(themeOf({ pos: "имя", ru: ["Рабби Йоси"] }), "Имена и места");
  assert.equal(themeOf({ pos: "предлог", ru: ["вместо"] }), "Служебные слова");
  assert.equal(themeOf({ pos: "сущ.", ru: ["нечто неопределённое"] }), "Прочее");
});

test("корень ищется с начала слова, а не внутри", () => {
  // «вес» не должен срабатывать на «навес» или «завесa»
  assert.notEqual(themeOf({ pos: "сущ.", ru: ["занавес"] }), "Деньги и торговля");
});
