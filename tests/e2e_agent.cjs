// End-to-end in a real browser: the page boots the official runtime, the assistant calls
// this site's actions, and the LLM provider is replaced by a scripted stand-in (no key,
// no network). Checks: tool calls run on real data, quotes verified, key only to router,
// page still works, reader unaffected.
// Run: node tests/e2e_agent.cjs <base-url>
const { chromium } = require("playwright");
const BASE = process.argv[2] || "http://[::1]:8093/";
const ROUTER = "https://api.otari.ai/api/v1/chat/completions";
const FAKE_KEY = "otk_test_FAKE_KEY_DO_NOT_USE_0000";

function sse(chunks) {
  return chunks.map((c) => `data: ${JSON.stringify(c)}\n\n`).join("") + "data: [DONE]\n\n";
}
const toolCall = (id, name, args) => sse([
  { model: "scripted", choices: [{ delta: { tool_calls: [{ index: 0, id, type: "function", function: { name, arguments: JSON.stringify(args) } }] } }] },
  { model: "scripted", choices: [{ delta: {}, finish_reason: "tool_calls" }] },
]);
const text = (t) => sse([{ model: "scripted", choices: [{ delta: { content: t } }] }, { model: "scripted", choices: [{ delta: {}, finish_reason: "stop" }] }]);

(async () => {
  const fails = [];
  const ok = (cond, msg) => { console.log((cond ? "PASS " : "FAIL ") + msg); if (!cond) fails.push(msg); };
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  const keySeenAt = new Set();
  page.on("request", (r) => {
    const h = r.headers();
    const blob = (r.url() + JSON.stringify(h) + (r.postData() || ""));
    if (blob.includes(FAKE_KEY)) keySeenAt.add(new URL(r.url()).origin + new URL(r.url()).pathname);
  });
  await page.addInitScript(([key]) => {
    localStorage.setItem("nsweb-byok-profiles-v1", JSON.stringify({ version: 1, selectedId: "t", updatedAt: new Date().toISOString(),
      profiles: [{ id: "t", name: "test", key, router: "https://api.otari.ai/api/v1", model: "alibaba/qwen3.8-flash" }] }));
  }, [FAKE_KEY]);
  const bodies = [];
  const script = [
    () => toolCall("c1", "website_find_passages", { query: "上善若水", book: "ddj", max: 3 }),
    () => toolCall("c2", "website_verify_quote", { quote: "上善若水。水善利万物而不争", book: "ddj" }),
    () => toolCall("c3", "website_get_chapter", { book: "ddj", chapter: 8 }),
    () => toolCall("c4", "website_open_chapter", { book: "ddj", chapter: 8 }),
    () => text("上善若水。水善利万物而不争——《道德经》第八章。[打开](#/b/ddj/8)"),
    () => toolCall("c6", "website_open_chapter", { book: "ddj", chapter: 1 }),
    () => text("Navigation cancelled."),
  ];
  await page.route(ROUTER, async (route) => {
    const body = JSON.parse(route.request().postData());
    bodies.push(body);
    const step = script[bodies.length - 1] || (() => text("done"));
    await route.fulfill({ status: 200, headers: { "Content-Type": "text/event-stream", "Access-Control-Allow-Origin": "*" }, body: step() });
  });

  await page.route("https://api.otari.ai/api/v1/models", (route) => route.fulfill({ status: 200, headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" }, body: JSON.stringify({ data: [{ id: "alibaba/qwen3.8-flash" }] }) }));
  await page.goto(BASE + "#/b/zz/1", { waitUntil: "load" });
  await page.waitForTimeout(1500);
  ok(/逍遥游/.test(await page.textContent("#view")), "reader still renders a chapter (庄子 · 逍遥游)");
  await page.click("#ask-fab");
  await page.waitForSelector("#ns-input", { timeout: 15000 });
  const status = await page.textContent("#assistant-status");
  ok(/connected/i.test(status), "assistant boots with the saved profile: " + status.trim());
  await page.fill("#ns-input", "上善若水后面是什么？");
  await page.click("#ns-send");
  await page.getByRole('button', {name: 'Confirm actions', exact: true}).waitFor({timeout: 30000});
  ok(/#\/b\/zz\/1$/.test(page.url()), 'model cannot navigate before user confirmation');
  await page.getByRole('button', {name: 'Confirm actions', exact: true}).click();
  await page.waitForFunction(() => /第八章/.test(document.querySelector("#ns-msgs")?.innerText || ""), null, { timeout: 30000 }).catch(() => {});
  await page.waitForTimeout(800);

  ok(bodies.length >= 5, `router called ${bodies.length} times (expected 5)`);
  const names = (bodies[0]?.tools || []).map((t) => t.function?.name).sort();
  ok(["website_find_passages", "website_get_chapter", "website_list_books", "website_open_chapter", "website_verify_quote"].every((n) => names.includes(n)), "model sees the five website_* tools: " + names.filter((n) => n.startsWith("website_")).join(","));
  const toolMsg = (i) => (bodies[i]?.messages || []).filter((m) => m.role === "tool").map((m) => m.content).join("\n");
  ok(/第八章/.test(toolMsg(1)) && /上善若水/.test(toolMsg(1)), "find_passages returned 道德经 第八章 with the real text");
  ok(/"found":\s*true/.test(toolMsg(2)), "verify_quote found the quotation");
  ok(/Legge/.test(toolMsg(3)) && /highest excellence/.test(toolMsg(3)), "get_chapter returned Legge's English for chapter 8");
  ok(/"ok":\s*true/.test(toolMsg(4)) && /#\/b\/ddj\/8/.test(toolMsg(4)), "open_chapter returned ok with the chapter link");
  ok(/#\/b\/ddj\/8$/.test(page.url()), "page navigated to 道德经 第八章: " + page.url());
  ok(/上善若水/.test(await page.textContent("#view")), "reader shows the opened chapter");
  ok(/第八章/.test(await page.textContent("#ns-msgs")), "final answer shown in the chat");
  ok(keySeenAt.size >= 1 && [...keySeenAt].every((u) => u.startsWith("https://api.otari.ai/")), "key sent only to the chosen router's origin: " + [...keySeenAt].join(" "));
  await page.fill("#ns-input", "继续说说");
  await page.click("#ns-send");
  await page.getByRole('button', {name:'Cancel', exact:true}).waitFor({timeout:15000});
  await page.getByRole('button', {name:'Cancel', exact:true}).click();
  await page.waitForFunction(()=>document.querySelector('#ns-msgs')?.innerText.includes('Navigation cancelled.'),null,{timeout:15000});
  ok(/#\/b\/ddj\/8$/.test(page.url()), 'declining unsolicited model navigation leaves chapter unchanged');
  ok(/cancelled/.test(toolMsg(6)), 'cancelled receipt is returned to the model');
  ok(errors.length === 0, "no page errors" + (errors.length ? ": " + errors.join(" | ").slice(0, 300) : ""));
  await page.screenshot({ path: process.env.SHOT || "/tmp/eo_agent.png", fullPage: false });
  await browser.close();
  console.log(fails.length ? `FAILS ${fails.length}` : "ALL PASS");
  process.exit(fails.length ? 1 : 0);
})();
