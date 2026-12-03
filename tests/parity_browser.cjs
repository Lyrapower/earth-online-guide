// The actions' copy of the page's matching rules (eo-text.js) must give exactly the page's
// answers, on the same text. Compares, in the live page: the data, search(), relevant()
// and findQuote() for many queries across all seven books.
// Run: node tests/parity_browser.cjs <base-url>
const { chromium } = require("playwright");
const BASE = process.argv[2] || "http://127.0.0.1:8093/";
(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
  const page = await browser.newPage();
  await page.goto(BASE, { waitUntil: "load" });
  await page.waitForTimeout(800);
  const res = await page.evaluate(async () => {
    const { EOText } = await import("./eo-text.js");
    const out = { dataMismatch: [], search: 0, relevant: 0, quote: 0, diffs: [] };
    const queries = ["上善若水", "道", "知己知彼", "逍遥", "天", "同事总抢功怎么办", "失眠", "君子", "北冥有鱼，其名为鲲", "不战而屈人之兵", "黄帝", "乾", "水", "无为", "学而"];
    for (const b of EOText.BOOK_IDS) {
      const d = await EOText.book(b);
      DATA[b].forEach((c, ci) => { if (JSON.stringify(c.zh) !== JSON.stringify(d.sections[ci].zh) || JSON.stringify(c.en || []) !== JSON.stringify(d.sections[ci].en || []) || c.t !== d.sections[ci].title) out.dataMismatch.push(`${b}:${ci}`); });
      if (DATA[b].length !== d.sections.length) out.dataMismatch.push(`${b}:length`);
      for (const q of queries) {
        const a = search(b, q, 60).map((p) => `${p.ci}.${p.pi}`).join(",");
        const z = (await EOText.search(b, q, 60)).map((p) => `${p.ci}.${p.pi}`).join(",");
        out.search++; if (a !== z) out.diffs.push(`search ${b} ${q}`);
        const ra = relevant(b, q, 8).map((p) => `${p.ci}.${p.pi}`).join(",");
        const rz = (await EOText.relevant(b, q, 8)).map((x) => `${x.p.ci}.${x.p.pi}`).join(",");
        out.relevant++; if (ra !== rz) out.diffs.push(`relevant ${b} ${q}`);
      }
      // quotes: real paragraph slices, elided spans, and a fake
      const cand = [];
      for (let ci = 0; ci < Math.min(5, DATA[b].length); ci++) {
        const p = DATA[b][ci].zh[0] || "";
        cand.push(p.slice(0, 12), p.slice(2, 10) + "……" + p.slice(14, 22), "这句话根本不在书里面啊");
      }
      for (const q of cand) {
        const qa = findQuote(b, q), qz = await EOText.findQuote(b, q);
        out.quote++; if (JSON.stringify(qa) !== JSON.stringify(qz)) out.diffs.push(`quote ${b} ${q}`);
      }
    }
    return out;
  });
  console.log(`data mismatches: ${res.dataMismatch.length}; compared search ${res.search}, relevant ${res.relevant}, findQuote ${res.quote}; differences: ${res.diffs.length}`);
  if (res.diffs.length || res.dataMismatch.length) console.log(res.diffs.slice(0, 10), res.dataMismatch.slice(0, 10));
  await browser.close();
  process.exit(res.diffs.length || res.dataMismatch.length ? 1 : 0);
})();
