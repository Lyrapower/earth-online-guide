# Earth Online Guide — reviewed v0.2

This distribution repairs missing data and hardens local action execution. Read `REVIEW_V2.md` for scope, findings and remaining acceptance gates. Upstream documentation is retained in `AGENTIC.md` as historical material, not current verification evidence.

## Run

Requires Python 3 and Node.js >=22 for checks. The website itself needs only a static HTTP host.

```sh
python3 scripts/build-data.py
python3 -m http.server 8080 --bind 127.0.0.1
```

Open http://127.0.0.1:8080/ . Reading and local text search require no key. Use the Ask drawer and explicitly configure a provider to use AI. Navigation proposed by an agent requires confirmation. The old artifact-provider fallback is disabled.

## Verify

```sh
npm ci --ignore-scripts
npx playwright install chromium
python3 scripts/verify.py
```

An installed compatible Chromium can be selected with `CHROMIUM_PATH=/absolute/path/to/chromium`. The verifier launches its own temporary HTTP server, runs unit/adversarial checks and real-browser tests, and writes logs to `evidence/`. The E2E provider is scripted and intercepted; it does not call a real model or use a real key. Browser binaries are not included.

## Data and credentials

Seven JSON datasets are derived exclusively from the embedded reader data. Rebuilding does not download texts. Attribution and licensing metadata originate in the supplied reader and have not been independently authenticated.

Saved provider profiles remain in origin-scoped localStorage; applied credentials remain in sessionStorage. This is not encrypted credential storage. Keys are no longer put in cookies. Legacy cookie mirrors are expired when the runtime loads; if an earlier version was used, clear that site's old cookies before first loading the update (the first request precedes JavaScript cleanup).

Do not regenerate the patched runtime from the original upstream source without porting the listed fixes. No live provider, public deployment or competition acceptance is certified by this review.
