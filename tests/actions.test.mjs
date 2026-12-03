// Node tests for the site's actions. Run: node --test "tests/*.test.mjs"
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const ROOT = new URL("../", import.meta.url);
const { EOText } = await import(new URL("eo-text.js", ROOT));
const { EOReads } = await import(new URL("eo-reads.js", ROOT));
EOText.setLoader(async (b) => JSON.parse(await readFile(fileURLToPath(new URL(`data/${b}.json`, ROOT)), "utf8")));

test("list_books lists the seven books with real chapter counts", async () => {
  const r = await EOReads.listBooks();
  assert.equal(r.books.length, 7);
  const ddj = r.books.find((b) => b.book === "ddj");
  assert.equal(ddj.chapters, 81);
  assert.equal(ddj.english_translation, "James Legge (1891)");
  assert.equal(r.books.find((b) => b.book === "nj").english_translation, null);
});

test("find_passages returns the exact paragraph first, with a chapter link", async () => {
  const r = await EOReads.findPassages({ query: "上善若水" });
  assert.equal(r.results[0].book, "ddj");
  assert.equal(r.results[0].chapter, 8);
  assert.equal(r.results[0].match, "exact");
  assert.match(r.results[0].link, /#\/b\/ddj\/8$/);
  assert.ok(r.results.length <= 6);
});

test("find_passages with no match says so instead of inventing", async () => {
  const r = await EOReads.findPassages({ query: "zzzz", book: "ddj" });
  assert.equal(r.results.length, 0);
  assert.match(r.note, /No paragraph matched/);
});

test("verify_quote: real quote with ellipsis found, invented quote not found, too short refused", async () => {
  const yes = await EOReads.verifyQuote({ quote: "上善若水……夫唯不争，故无尤" });
  assert.equal(yes.found, true);
  assert.equal(yes.chapter, 8);
  const no = await EOReads.verifyQuote({ quote: "上善若火，火善利万物" });
  assert.equal(no.found, false);
  const short = await EOReads.verifyQuote({ quote: "上善" });
  assert.equal(short.ok, false);
});

test("get_chapter returns text and the translator; refuses a chapter that does not exist", async () => {
  const c = await EOReads.getChapter({ book: "ddj", chapter: 8 });
  assert.equal(c.ok, true);
  assert.match(c.text_zh[0], /^上善若水/);
  assert.equal(c.english_translation, "James Legge (1891)");
  assert.ok(c.text_en.length > 0);
  const none = await EOReads.getChapter({ book: "nj", chapter: 1 });
  assert.deepEqual(none.text_en, [], "no English is shown where the site has no translation");
  const bad = await EOReads.getChapter({ book: "ddj", chapter: 82 });
  assert.equal(bad.ok, false);
  assert.equal(bad.field, "chapter");
});

test("long chapters are cut and marked truncated", async () => {
  let longest = null;
  const d = await EOText.book("nj");
  d.sections.forEach((s, i) => { const n = s.zh.join("").length; if (!longest || n > longest.n) longest = { i, n }; });
  const c = await EOReads.getChapter({ book: "nj", chapter: longest.i + 1 });
  assert.ok(c.text_zh.join("").length <= 6000);
  if (longest.n > 6000) assert.equal(c.truncated, true);
});

test("bridge shares only the four reads, to every site, and no write", async () => {
  const registered = [];
  const { registerActions } = await import(new URL("bridge/bridge-actions.js", ROOT));
  registerActions({ register: (d) => registered.push(d) });
  assert.deepEqual(registered.map((d) => d.name).sort(), ["find_passages", "get_chapter", "list_books", "verify_quote"]);
  for (const d of registered) {
    assert.equal(d.effect, "read");
    assert.equal(d.availability, "bridge");
    assert.deepEqual(d.callerOrigins, ["*"]);
  }
});

test("manifest agentTools match the page's registered actions; no irreversible action", async () => {
  const manifest = JSON.parse(await readFile(fileURLToPath(new URL("agent-manifest.json", ROOT)), "utf8"));
  globalThis.location = { hash: "" };
  const registered = [];
  const { registerActions } = await import(new URL("site-actions.js", ROOT));
  registerActions({ register: (d) => registered.push(d) });
  assert.deepEqual(registered.map((d) => d.name).sort(), [...manifest.actions.agentTools].sort());
  assert.ok(registered.every((d) => d.effect !== "irreversible"));
  const open = registered.find((d) => d.name === "open_chapter");
  const r = await open.execute({ book: "zz", chapter: 1 });
  assert.equal(r.ok, true);
  assert.equal(globalThis.location.hash, "#/b/zz/1");
  const bad = await open.execute({ book: "sj", chapter: 99 });
  assert.equal(bad.ok, false);
});

test("network: one front agent, grounding and quote rules present, no TODO left", async () => {
  const net = JSON.parse(await readFile(fileURLToPath(new URL("earth_online_guide.network.json", ROOT)), "utf8"));
  const text = JSON.stringify(net);
  assert.ok(!text.includes("TODO"));
  assert.match(text, /website_verify_quote/);
  assert.match(text, /cannot give medical diagnoses/);
});
