import assert from "node:assert/strict";
import test from "node:test";
import { linkGroups } from "../app/robotPlan.ts";
import type { Unit } from "../app/batchModel.ts";

const unit = (...refs: string[]): Unit => ({ id: refs.join("+"), boundary: refs.length > 1, parts: refs.map((ref) => ({ ref, original: "", rashi: [], tosafot: [] })) });

test("сцепленные реплики: только статьи из нескольких частей, каждая группа один раз", () => {
  const groups = linkGroups([unit("9a:5"), unit("9a:6", "9b:1"), unit("9a:6", "9b:1"), unit("9b:2"), unit("12b:11", "13a:1")]);
  assert.deepEqual(groups, [["9a:6", "9b:1"], ["12b:11", "13a:1"]]);
  assert.deepEqual(linkGroups([]), []);
});

import { mergeLinkGroups, savedLinkGroups } from "../app/robotPlan.ts";
test("сцепки из сохранённых статей и из источников объединяются без повторов", () => {
  const saved = savedLinkGroups([{ unit_ref: "A 2a:17-2b:1", ref: "2b:1" }, { unit_ref: "A 2a:17-2b:1", ref: "2a:17" }, { unit_ref: null, ref: "2a:1" }, { unit_ref: "A 5a:1-5a:1", ref: "5a:1" }]);
  assert.deepEqual(saved, [["2a:17", "2b:1"]]);
  assert.deepEqual(mergeLinkGroups(saved, [["2a:17", "2b:1"], ["3b:17", "4a:1"]]), [["2a:17", "2b:1"], ["3b:17", "4a:1"]]);
});
