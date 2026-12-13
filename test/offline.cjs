// Offline test: a server that answers like GitHub Pages (real MIME types, byte ranges), a phone-sized Chromium,
// then the network is cut.
//   npm i playwright && npx playwright install chromium && node test/offline.cjs
// 1. First visit online: the service worker takes control and keeps the page.
// 2. Chapter 8 of the Tao Te Ching is played once; its narration file is kept whole.
// 3. Offline: the page reloads, chapter 8 shows, its narration plays again, and a byte range cut from the cache
//    matches the same bytes read from disk.
// 4. A chapter never played has no narration offline (nothing is downloaded behind your back).
// 5. Control: with service workers blocked the offline reload fails, so step 3 is the worker's doing.
// Served at both paths it really lives at on one origin (its own repo and the profile copy): each copy gets its own
// caches, a version bump in one cannot clear the other, and both open offline.
const { chromium, devices } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const ROOT = path.resolve(__dirname, '..');
let fail = 0; const ok = (c, m, x) => { console.log((c ? 'ok   ' : 'FAIL ') + m + (x !== undefined ? '  ' + JSON.stringify(x) : '')); if (!c) fail++; };
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mp3': 'audio/mpeg', '.json': 'application/json' };
const A = '/earth-online-guide/', B = '/Lyrapower/earth-online-guide/';
let disconnected = false;
const srv = http.createServer((q, r) => {
  // BrowserContext offline emulation need not cover a worker's own requests.
  if (disconnected) return q.socket.destroy();
  const u = decodeURIComponent(q.url.split('?')[0].split('#')[0]); const pre = [B, A].find((x) => u.startsWith(x));
  if (!pre) { r.writeHead(404); return r.end(); }
  const f = path.join(ROOT, ('/' + u.slice(pre.length)).replace(/\/$/, '/index.html'));
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  const size = fs.statSync(f).size, type = TYPES[path.extname(f)] || 'application/octet-stream';
  const m = /bytes=(\d*)-(\d*)/.exec(q.headers.range || '');
  if (m) {
    const s = m[1] ? +m[1] : size - +m[2], e = m[1] && m[2] ? Math.min(+m[2], size - 1) : size - 1;
    r.writeHead(206, { 'content-type': type, 'content-range': `bytes ${s}-${e}/${size}`, 'content-length': e - s + 1, 'accept-ranges': 'bytes' });
    return fs.createReadStream(f, { start: s, end: e }).pipe(r);
  }
  r.writeHead(200, { 'content-type': type, 'content-length': size, 'accept-ranges': 'bytes' }); fs.createReadStream(f).pipe(r);
});
const launch = { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'], ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}) };
const RECORD_AUDIO = () => { const A = window.Audio; window.__audios = []; window.Audio = function (...a) { const x = new A(...a); window.__audios.push(x); return x; }; window.Audio.prototype = A.prototype; };
// Runs sw.js's own activate handler (in a VM, with a fake cache list) and returns what it deleted.
const bumpClears = async (have) => {
  const vm = require('vm'), h = {}, gone = [];
  const self = { registration: { scope: 'https://x.test/Lyrapower/earth-online-guide/' }, addEventListener: (n, f) => { h[n] = f; }, clients: { claim: async () => {} }, skipWaiting: () => {} };
  const caches = { keys: async () => have, delete: async (k) => { gone.push(k); return true; }, open: async () => ({}) };
  vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8'), { self, caches, URL, Request: class {}, fetch: () => {} });
  let w; h.activate({ waitUntil: (x) => { w = x; } }); await w; return gone.sort();
};
const text = async (p) => (await p.innerText('#view')).replace(/\s+/g, ' ');
const play = async (p) => { await p.click('#listen'); await p.waitForTimeout(400); await p.click('#pl-play'); };
const playing = (p) => p.waitForFunction(() => (window.__audios || []).some((a) => a.currentTime > 0.3 && !a.error), null, { timeout: 15000 }).then(() => true, () => false);

(async () => {
  await new Promise((r) => srv.listen(0, '127.0.0.1', r)); const origin = `http://127.0.0.1:${srv.address().port}`, base = origin + A;
  const b = await chromium.launch(launch);
  try {
    const ctx = await b.newContext({ ...devices['iPhone 13'], deviceScaleFactor:1, reducedMotion:'reduce' });
    await ctx.addInitScript(RECORD_AUDIO);
    const p = await ctx.newPage();
    const mp3 = []; p.on('response', (r) => { if (r.url().endsWith('.mp3')) mp3.push({ u: r.url().replace(base, ''), s: r.status(), sw: r.fromServiceWorker() }); });
    await p.goto(base); await p.waitForTimeout(1500);
    ok(await p.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 20000 }).then(() => true, () => false), 'service worker takes control');
    await p.goto(base + '#/b/ddj/8'); await p.waitForTimeout(1200);
    await play(p);
    ok(await playing(p), 'online: chapter 8 narration plays');
    await p.click('#pl-play'); // prevent auto-advance to chapter 9 on slow runners
    const file = (mp3.find((x) => /audio\/ddj\/(zh|en)\/008\.mp3$/.test(x.u)) || {}).u;
    ok(!!file, 'chapter 8 requested its own narration file', file);
    const kept = await p.waitForFunction(async (u) => !!(await (await caches.open('eog-audio-v1 /earth-online-guide/')).match(u)), base + file, { timeout: 30000, polling: 500 }).then(() => true, () => false);
    ok(kept, 'the whole chapter 8 file is kept after one play');

    // The profile copy on the same origin: its own worker, its own caches.
    const q = await ctx.newPage();
    await q.goto(origin + B); await q.waitForTimeout(1500);
    ok(await q.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 20000 }).then(() => true, () => false), 'profile copy: its own worker takes control');
    const names = (await q.evaluate(() => caches.keys())).sort();
    ok(JSON.stringify(names) === JSON.stringify(['eog-audio-v1 /earth-online-guide/', 'eog-page-v1 /Lyrapower/earth-online-guide/', 'eog-page-v1 /earth-online-guide/']), 'each copy has its own caches', names);
    const left = await bumpClears(['eog-page-v1 /earth-online-guide/', 'eog-audio-v1 /earth-online-guide/', 'eog-page-v0 /Lyrapower/earth-online-guide/', 'eog-page-v1 /Lyrapower/earth-online-guide/', 'relae-v3']);
    ok(JSON.stringify(left) === JSON.stringify(['eog-page-v0 /Lyrapower/earth-online-guide/']), 'sw.js activate in the profile copy clears only that copy\'s old caches', left);

    const nonReader = await ctx.newPage();
    await nonReader.goto(base + 'data/ddj.json');
    await nonReader.close();
    const untouched = await p.evaluate(async () => {
      const keys = await (await caches.open('eog-audio-v1 /earth-online-guide/')).keys();
      return !keys.some(r => r.url.endsWith('/009.mp3'));
    });
    ok(untouched, 'unplayed chapter absent from the audio cache before disconnection');
    disconnected = true;
    await ctx.setOffline(true);
    ok(await p.evaluate(() => fetch('/outside-guide-probe').then(() => 'reached', () => 'blocked')) === 'blocked', 'network is really cut');
    mp3.length = 0;
    await p.reload(); await p.waitForTimeout(1500);
    ok((await text(p)).includes('上善若水'), 'offline: the page reloads on chapter 8');
    await q.reload(); await q.waitForTimeout(1500);
    ok((await q.$$('.zone')).length === 7, 'offline: the profile copy also opens', (await q.$$('.zone')).length);
    await q.close();
    await play(p);
    ok(await playing(p), 'offline: chapter 8 narration plays again');
    await p.click('#pl-play');
    ok(mp3.some((x) => x.sw && (x.s === 206 || x.s === 200)), 'offline: the audio came from the worker', mp3.slice(0, 3));
    const disk = fs.readFileSync(path.join(ROOT, file));
    const got = await p.evaluate(async (f) => { const r = await fetch(f, { headers: { Range: 'bytes=1000-4999' } }); const b = new Uint8Array(await r.arrayBuffer()); return { s: r.status, cr: r.headers.get('content-range'), b: Array.from(b) }; }, file);
    const want = crypto.createHash('sha256').update(disk.subarray(1000, 5000)).digest('hex');
    const have = crypto.createHash('sha256').update(Buffer.from(got.b)).digest('hex');
    ok(got.s === 206 && got.cr === `bytes 1000-4999/${disk.length}` && have === want, 'offline: a byte range from the cache equals the same bytes on disk', { status: got.s, range: got.cr });
    const tail = await p.evaluate(async (f) => { const r = await fetch(f, { headers: { Range: 'bytes=-10' } }); return { s: r.status, n: (await r.arrayBuffer()).byteLength }; }, file);
    ok(tail.s === 206 && tail.n === 10, 'offline: a suffix range (last 10 bytes) is answered', tail);
    for (const range of ['bytes=0-4,10-14', 'bytes=-', 'otherbytes=0-4']) {
      const result = await p.evaluate(async ([f, range]) => {
        const response = await fetch(f, { headers: { Range: range } });
        return [response.status, (await response.arrayBuffer()).byteLength];
      }, [file, range]);
      ok(result[0] === 200 && result[1] === disk.length, 'unsupported range returns full file: ' + range, result);
    }
    const past = await p.evaluate(async (f) => (await fetch(f, { headers: { Range: 'bytes=999999999-' } })).status, file);
    ok(past === 416, 'offline: a range past the end is refused with 416', past);

    await p.goto(base + '#/b/ddj/9'); await p.reload(); await p.waitForTimeout(1500);
    ok((await text(p)).length > 50, 'offline: another chapter\'s text still shows');
    await p.evaluate(() => { window.__audios = []; });
    mp3.length = 0;
    await play(p);
    ok(!(await playing(p)), 'offline: a chapter never played has no narration (nothing was downloaded unasked)');
    ok(mp3.some((x) => /009\.mp3$/.test(x.u)) || (await p.evaluate(() => (window.__audios || []).some((a) => /009\.mp3$/.test(a.src)))), 'offline: chapter 9 did try to load its narration', mp3.slice(0, 2));
    await ctx.close();

    disconnected = false;
    const ctl = await b.newContext({ ...devices['iPhone 13'], deviceScaleFactor:1, reducedMotion:'reduce', serviceWorkers: 'block' });
    const c = await ctl.newPage();
    await c.goto(base); await c.waitForTimeout(1500);
    disconnected = true;
    await ctl.setOffline(true);
    const reloaded = await c.reload().then(() => true, () => false);
    const shown = reloaded && (await c.$$('.zone')).length === 7;
    ok(!shown, 'control: without the worker the offline reload does not open the page', reloaded ? 'reloaded but no books' : 'navigation failed');
    await ctl.close();
  } finally { await b.close(); srv.close(); }
  console.log(fail ? `${fail} check(s) failed` : 'all passed'); process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
