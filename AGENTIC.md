> Historical upstream notes. The supplied archive failed 7 of its 9 tests because data files were absent. Current changes and independent evidence are in REVIEW_V2.md. The runtime is now patched; original “copied unchanged” and test claims below describe the upstream account, not this review.

# Earth Online · Player's Guide as an open agentic website

This is the entry for the [Open Agentic Web Challenge](https://cognizant-agenticweb.devpost.com/). It was built after the submission period opened on 2026-11-11. Everything in this document is new work added to an existing reader.

## What changed

The reader already had an "ask this book" view. It worked only inside Claude's artifact runtime, and on any other host it fell back to a keyword list.

It is now an open agentic website. It conforms to the [Worldwide Agentic Web MVP spec](https://github.com/cognizant-ai-labs/agentic-web/blob/main/docs/worldwide_agentic_web_mvp_spec.md) and runs on any static host:

- **Network.** `earth_online_guide.hocon` is the source, built into `earth_online_guide.network.json`. It has one front agent, `earth_online_guide_assistant`.
- **Runtime.** `runtime/` is the agentify-website skill's browser runtime, copied unchanged.
- **Interface.** The 问书 · Ask button opens a drawer with the chat and the AI model settings (BYOK). The visitor uses their own key, and the site pays for no LLM calls.
- **Actions.** `site-actions.js` registers the site's own operations as `website_*` tools:

| Action | Effect | What it does |
| --- | --- | --- |
| `list_books` | read | The seven books, chapter counts, and which public-domain English translation sits beside the original |
| `find_passages` | read | The paragraphs most related to a question, from one book or all seven, with a chapter link for each |
| `get_chapter` | read | A chapter's original text and its English translation (Legge or Giles, where the site has one), with a link |
| `verify_quote` | read | Checks that a quotation appears in the original character for character, and says where |
| `open_chapter` | write | Opens a chapter in the reader. The back button undoes it |

- **Callable by other agent sites.** `bridge/bridge-actions.js` shares the four reads with every site (`callerOrigins: ["*"]`). The texts are public and CC0, and the site shares no write. Another site adds `https://<host>/earth_online_guide` to its agent's tools to ask the seven books.

## The rules the assistant follows (in the network)

- Facts about the books come only from tool results.
- A quotation is shown only if a tool returned it word for word, or if `verify_quote` found it. Every quotation carries its book, chapter and link.
- English is shown only from `get_chapter`, with the translator named. For books with no translation on the site, the assistant may explain a passage, but it labels that as its own explanation.
- It declines medical diagnoses or prescriptions from the Huangdi Neijing and fortune-telling from the I Ching. It offers what the text says instead.

## Shared code

`eo-text.js` holds the page's own matching functions from `index.html` (`norm`, `findQuote`, `search` and `relevant`), unchanged, over the site's CC0 dataset in `data/`. `tests/parity_browser.cjs` checks in the live page that both copies give the same answers.

## Checks (all run in a sandbox on 2026-12-03)

| Command | Result |
| --- | --- |
| `node SKILL_DIR/scripts/build_network.mjs earth_online_guide.hocon --manifest agent-manifest.json --check` | OK, files up to date, no warnings |
| `node --test "tests/*.test.mjs"` | 9 pass |
| `node tests/parity_browser.cjs <url>` | 0 differences over 105 searches, 105 rankings and 105 quote checks; data identical to the page |
| `node tests/e2e_agent.cjs <url>` | 13 pass. In a real browser with the real runtime, a scripted stand-in for the LLM provider calls find_passages → verify_quote → get_chapter → open_chapter. The page opens 道德经 第八章, the key goes only to the chosen router's origin, and there are no page errors |
| `node SKILL_DIR/scripts/check_partner.mjs <url>/earth_online_guide` | OK, can be called from other sites |
| `node test/smoke.cjs` (the existing reader test) | all passed: the reader is unchanged without the assistant |

The tests were checked by breaking the code on purpose, three ways. Each break turned tests red, and everything was green again after restoring:

- The ranking differs from the page: 14 parity differences.
- The bridge shares a write: 1 unit test fails.
- `verify_quote` never says "not found": 1 unit test fails.

**Not yet done:**

- A live run with a real model. The sandbox cannot reach any LLM provider.
- Hosting at an https URL.
- The demo video.
- A link to another agentic site.
