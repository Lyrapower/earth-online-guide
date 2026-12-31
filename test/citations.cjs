// UI regressions against the actual shipped reader. A fake sample backend returns
// fixed quotes; no model/provider call, and no assertion about semantic interpretation.
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const { chromium, devices } = require(process.env.EOG_PLAYWRIGHT_MODULE || 'playwright');
const html = fs.readFileSync(process.env.EOG_TEST_HTML || path.join(__dirname, '..', 'index.html'));
const server = http.createServer((req, res) => {
  if (req.url.split('?')[0] === '/') { res.writeHead(200, {'content-type': 'text/html; charset=utf-8'}); res.end(html); }
  else { res.writeHead(404); res.end(); }
});
let failures = 0;
function check(ok, title, detail) {
  console.log((ok ? 'PASS ' : 'FAIL ') + title + (ok ? '' : ' ' + JSON.stringify(detail)));
  if (!ok) failures++;
}
(async () => {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const base = 'http://127.0.0.1:' + server.address().port + '/';
  const launch = {args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'], ...(process.env.CHROMIUM_PATH ? {executablePath: process.env.CHROMIUM_PATH} : {})};
  const browser = await chromium.launch(launch);
  try {
    console.log('Chromium ' + browser.version());
    for (const locale of ['zh-CN', 'en-US']) {
      const ctx = await browser.newContext({...devices['iPhone 13'], locale, serviceWorkers:'block'});
      await ctx.route('**/*', route => route.request().url().startsWith(base) ? route.continue() : route.abort());
      await ctx.addInitScript(() => {
        const sample = async (prompt, options) => {
          window.__supplied = prompt.split('===== 原文（节选的若干篇） =====')[1]?.split('===== 原文结束 =====')[0] || '';
          const text = '「南郭子綦隐几而坐」（齐物论第二）\n「北冥有鱼」（逍遥游第一）';
          options?.onText?.({text});
          return {text};
        };
        sample.json = async () => [1];
        window.claude = {use: async () => sample};
      });
      const p = await ctx.newPage();
      const errors = []; p.on('pageerror', err => errors.push(err.message));
      await p.goto(base + '#/b/ddj/ask');
      await p.waitForFunction(() => !!window.__EOG);
      const cases = [
        ['correct chapter', '「上善若水」（第八章）', 1, 0, '7'],
        ['wrong chapter', '「上善若水」（第一章）', 0, 1, null],
        ['fabricated one-character suffix', '「上善若水…龘」（第八章）', 0, 1, null],
        ['legitimate single-character suffix', '「上善若水…道」（第八章）', 1, 0, '7'],
        ['reordered elision', '「故无尤…上善若水」（第八章）', 0, 1, null],
        ['missing citation', '「上善若水」', 0, 1, null],
        ['ASCII parentheses', '「上善若水」(第八章)', 1, 0, '7'],
        ['escaped fake content', '「上善若水<script>」（第八章）', 0, 1, null]
      ];
      for (const [name, quote, ok, bad, ci] of cases) {
        const v = await p.evaluate(q => {
          const e = window.__EOG, v = e.verifyQuotes('ddj', e.mdLite(q)), d = document.createElement('div');
          d.innerHTML = v.html; return {ok:v.ok,bad:v.bad,ci:d.querySelector('a.qt')?.dataset.ci ?? null};
        }, quote);
        check(v.ok===ok && v.bad===bad && v.ci===ci, locale+' '+name, v);
      }
      const limited = await p.evaluate(() => {
        const e=window.__EOG;
        return e.verifyQuotes('ddj', e.mdLite('「水善利万物而不争」（第八章）'), [{ci:7,limit:4}]);
      });
      check(limited.ok===0 && limited.bad===1, locale+' rejects unsupplied chapter tail', limited);
      await p.goto(base + '#/b/zz/ask');
      await p.fill('#aq','zzzzzz');
      await p.click('#asend');
      await p.waitForFunction(() => document.querySelector('.qa')?.dataset.done === 'claude');
      const observed=await p.evaluate(() => ({
        scope:window.__supplied,
        links:[...document.querySelectorAll('.qa a.qt')].map(x=>x.dataset.ci),
        bad:[...document.querySelectorAll('.qa span.qt.bad')].map(x=>x.textContent),
        saved:JSON.parse(localStorage.getItem('eog.chat.zz'))
      }));
      check(observed.scope.includes('齐物论第二') && !observed.scope.includes('逍遥游第一'), locale+' mock received only selected chapter', observed.scope.slice(0,100));
      check(JSON.stringify(observed.links)==='["1"]' && observed.bad.includes('「北冥有鱼」'),locale+' rejects real quote outside supplied scope',observed.links);
      check(observed.saved[0].quoteScope?.length===1 && observed.saved[0].quoteScope[0].ci===1,locale+' persists bounded citation scope', observed.saved);
      await p.reload(); await p.waitForSelector('.qa');
      check(await p.locator('.qa a.qt').count()===1 && await p.locator('.qa span.qt.bad').count()===1,locale+' replay keeps rejection after reload');
      await p.locator('.qa a.qt').first().click();
      await p.waitForURL('**/#/b/zz/2');
      await p.waitForSelector('#rd mark');
      check((await p.locator('#rd mark').first().textContent()).includes('南郭子綦隐几而坐'), locale+' click highlights exact passage');
      await p.evaluate(() => localStorage.setItem('eog.chat.zz', JSON.stringify([{q:'legacy',a:'「北冥有鱼」（逍遥游第一）'}])));
      await p.goto(base+'#/b/zz/ask'); await p.reload(); await p.waitForSelector('.qa');
      check(await p.locator('.qa a.qt').count()===0 && await p.locator('.qa span.qt.bad').count()===1,locale+' legacy selected-book response does not claim supplied context');
      check(errors.length===0,locale+' no page errors',errors);
      await ctx.close();
      // Independent offline fallback: no synthetic sample backend.
      const off=await browser.newContext({...devices['iPhone 13'],locale,serviceWorkers:'block'});
      await off.route('**/*',r=>r.request().url().startsWith(base)?r.continue():r.abort());
      const op=await off.newPage(); await op.goto(base+'#/b/ddj/ask');
      await op.fill('#aq','上善若水'); await op.click('#asend');
      await op.waitForFunction(()=>document.querySelector('.qa')?.dataset.done==='local');
      check(await op.locator('.qa a.qt').count()>0 && await op.locator('.qa span.qt.bad').count()===0, locale+' local fallback still verifies actual quotes');
      await off.close();
    }
  } finally { await browser.close(); await new Promise(r=>server.close(r)); }
  process.exitCode=failures?1:0;
})().catch(e=>{console.error(e);server.close();process.exit(1);});
