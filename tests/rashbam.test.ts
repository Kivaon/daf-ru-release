import test from "node:test";
import assert from "node:assert/strict";
import { sourceComments, authorOfRef, slotHeading } from "../app/sefariaLinks.ts";
import { commentSnapshotFromLinks, linksFromCommentSnapshot } from "../app/sefariaSnapshot.ts";

const link = (title: string, ref: string, he: string) => ({ collectiveTitle: { en: title }, ref, anchorRef: "Bava Batra 29b:1", he });

test("Рашбам занимает место Раши, но подпись остаётся его", () => {
  const snapshot = commentSnapshotFromLinks([link("Rashbam", "Rashbam on Bava Batra 29b:1:1", "דיבור - פירוש"), link("Tosafot", "Tosafot on Bava Batra 29b:1:1", "דיבור - תוס"), link("Rif", "Rif 1", "x")]);
  assert.deepEqual(snapshot.recs.map((rec) => rec.c), ["B", "T"]);
  const found = sourceComments(linksFromCommentSnapshot(snapshot), "Bava Batra", ["29b:1"]);
  assert.deepEqual(found.map((item) => [item.commentator, item.author]), [["Rashi", "Rashbam"], ["Tosafot", "Tosafot"]]);
  assert.equal(authorOfRef("Rashbam on Pesachim 100a:2:1"), "Rashbam");
  assert.equal(authorOfRef("Rashi on Pesachim 100a:2:1"), "Rashi");
  assert.equal(slotHeading(["Rashbam on Pesachim 100a:2:1", "Rashi on Pesachim 100a:2:2"]), "Раши и Рашбам");
});
