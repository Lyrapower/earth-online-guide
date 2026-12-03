// Regression tests for the review of v2 (2026-12-03). Run: node --test tests/*.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile, mkdtemp, cp, writeFile, rm } from "node:fs/promises";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = new URL("../", import.meta.url);
const { EOText } = await import(new URL("eo-text.js", ROOT));
const { EOReads } = await import(new URL("eo-reads.js", ROOT));
const disk = async (b) => JSON.parse(await readFile(fileURLToPath(new URL(`data/${b}.json`, ROOT)), "utf8"));

test("verify_quote: an ellipsis at the start or end does not hide a real quotation", async () => {
  EOText.setLoader(disk);
  for (const q of ["上善若水……", "……夫唯不争，故无尤", "上善若水，水善利万物而不争……", "上善若水...", "……上善若水……夫唯不争……"]) {
    const r = await EOReads.verifyQuote({ quote: q });
    assert.equal(r.found, true, q);
    assert.equal(r.chapter, 8, q);
  }
});

test("verify_quote: a forged one-character tail is still caught; an ellipsis alone is refused", async () => {
  EOText.setLoader(disk);
  assert.equal((await EOReads.verifyQuote({ quote: "上善若水……龘" })).found, false);
  assert.equal((await EOReads.verifyQuote({ quote: "上善若水……火" })).found, false);
  assert.equal((await EOReads.verifyQuote({ quote: "……" })).ok, false);
});

test("get_chapter keeps the start of an over-long paragraph and never returns an empty one", async () => {
  const long = "道".repeat(7000);
  const fake = { book: "测试", book_en: "Test", english_translation: null,
    sections: [{ title: "长", zh: [long] }, { title: "界", zh: ["甲".repeat(6000), "乙".repeat(10)] }] };
  EOText.setLoader(async () => fake);
  const a = await EOReads.getChapter({ book: "nj", chapter: 1 });
  assert.equal(a.truncated, true);
  assert.equal(a.text_zh.join("").length, 6000);
  const b = await EOReads.getChapter({ book: "nj", chapter: 2 });
  assert.equal(b.truncated, true);
  assert.deepEqual(b.text_zh.map((p) => p.length), [6000], "no empty paragraph at the exact limit");
  EOText.setLoader(disk);
});

test("build-data never overwrites data/, and --check finds a changed character", async () => {
  const py = (dir, ...a) => spawnSync("python3", [join(dir, "scripts/build-data.py"), ...a], { encoding: "utf8" });
  const dir = await mkdtemp(join(tmpdir(), "eo-data-"));
  try {
    for (const p of ["index.html", "scripts", "data"]) await cp(fileURLToPath(new URL(p, ROOT)), join(dir, p), { recursive: true });
    const before = await readFile(join(dir, "data/yi.json"), "utf8");
    assert.equal(py(dir).status, 0);
    assert.equal(await readFile(join(dir, "data/yi.json"), "utf8"), before, "canonical file kept, fields like hexagram lines intact");
    assert.equal(py(dir, "--check").status, 0);
    const d = JSON.parse(before);
    d.sections[0].zh[0] = "坤" + d.sections[0].zh[0].slice(1);
    await writeFile(join(dir, "data/yi.json"), JSON.stringify(d));
    const r = py(dir, "--check");
    assert.equal(r.status, 1);
    assert.match(r.stdout, /yi differs/);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
