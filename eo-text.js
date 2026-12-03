// Read-only access to the seven collated texts, for the assistant's site actions.
//
// The data is the site's own CC0 dataset in data/*.json, the same text the page shows.
// The matching rules (norm, findQuote, search, relevant) are the page's own functions in
// index.html, moved here unchanged so the page, its actions and the action bridge share
// one copy. tests/parity.test.mjs checks that both give the same answers.

const BOOK_IDS = ["ddj", "sunzi", "shj", "nj", "zz", "yi", "sj"];
const SITE = new URL("./", import.meta.url);

const normCh = (ch) => /[㐀-鿿\u{20000}-\u{3ffff}A-Za-z0-9□]/u.test(ch);
const STOP = "的了吗呢我你他是不在有怎么什样该会要和与就都很还能可以为这那个一上下";

/**
 * The texts, the page's matching rules over them, and deep links into the page.
 */
export class EOText {
  static BOOK_IDS = BOOK_IDS;
  static #books = new Map();
  static #index = new Map();
  static #loader = async (b) => {
    const r = await fetch(new URL(`data/${b}.json`, SITE));
    if (!r.ok) throw new Error(`The text of ${b} could not be read (HTTP ${r.status}).`);
    return r.json();
  };

  /** Replace how a book's JSON is read (tests read from disk). */
  static setLoader(fn) {
    EOText.#loader = fn;
    EOText.#books.clear();
    EOText.#index.clear();
  }

  static async book(b) {
    if (!BOOK_IDS.includes(b)) throw new Error(`Unknown book "${b}".`);
    if (!EOText.#books.has(b)) EOText.#books.set(b, await EOText.#loader(b));
    return EOText.#books.get(b);
  }

  /** The page's norm(): keep CJK, Latin letters, digits and the lacuna mark. */
  static norm(s) {
    let o = "";
    for (const ch of s) if (normCh(ch)) o += ch;
    return o;
  }

  static async idx(b) {
    if (EOText.#index.has(b)) return EOText.#index.get(b);
    const data = await EOText.book(b);
    const paras = [];
    data.sections.forEach((c, ci) => c.zh.forEach((p, pi) => paras.push({ ci, pi, n: EOText.norm(p) })));
    const chap = data.sections.map((c) => EOText.norm(c.zh.join("")));
    const I = { paras, chap };
    EOText.#index.set(b, I);
    return I;
  }

  /** The page's findQuote(): a quote may span punctuation or elide with an ellipsis. */
  static async findQuote(b, q) {
    const I = await EOText.idx(b);
    const parts = q.split(/…+|\.{3,}|⋯+/).map(EOText.norm).filter((s) => s.length >= 2);
    if (!parts.length || parts.join("").length < 4) return null;
    for (let ci = 0; ci < I.chap.length; ci++) {
      let pos = 0;
      let ok = true;
      for (const s of parts) {
        const k = I.chap[ci].indexOf(s, pos);
        if (k < 0) { ok = false; break; }
        pos = k + s.length;
      }
      if (ok) {
        const hit = I.paras.find((p) => p.ci == ci && p.n.includes(parts[0]))
          || I.paras.find((p) => p.ci == ci && p.n.includes(parts[0].slice(0, 4)));
        return { ci, pi: hit ? hit.pi : 0, part: parts[0] };
      }
    }
    return null;
  }

  // Verification must retain one-character fragments that the legacy locator drops.
  static async findVerifiedQuote(b, q) {
    // An ellipsis at the start or end ("上善若水……") leaves an empty part; drop only
    // those. One-character parts stay, so "上善若水……龘" is still checked in full.
    const parts = q.split(/…+|\.{3,}|⋯+/).map(EOText.norm).filter((p) => p.length);
    if (!parts.length || parts.join("").length < 4) return null;
    const I = await EOText.idx(b);
    for (let ci = 0; ci < I.chap.length; ci++) {
      let pos = 0, ok = true;
      for (const part of parts) {
        const k = I.chap[ci].indexOf(part, pos);
        if (k < 0) { ok = false; break; }
        pos = k + part.length;
      }
      if (ok) return {ci, pi: I.paras.find(p => p.ci === ci && p.n.includes(parts[0]))?.pi || 0, start: 0};
    }
    return null;
  }

  /** The page's search(): paragraphs that contain the normalised query. */
  static async search(b, q, max) {
    const I = await EOText.idx(b);
    const nq = EOText.norm(q);
    if (nq.length < 1) return [];
    const out = [];
    for (const p of I.paras) {
      if (p.n.includes(nq)) { out.push(p); if (out.length >= (max || 60)) break; }
    }
    return out;
  }

  /** The page's relevant(): bigram overlap, with the score kept for ranking across books. */
  static async relevant(b, q, max) {
    const I = await EOText.idx(b);
    const nq = EOText.norm(q);
    const grams = new Set();
    for (let i = 0; i < nq.length - 1; i++) grams.add(nq.slice(i, i + 2));
    for (const ch of nq) if (!STOP.includes(ch)) grams.add(ch);
    return I.paras
      .map((p) => {
        let s = 0;
        for (const g of grams) if (p.n.includes(g)) s += g.length == 2 ? 3 : 1;
        return { p, s: s / Math.sqrt(40 + p.n.length) };
      })
      .filter((x) => x.s > 0)
      .sort((a, z) => z.s - a.s)
      .slice(0, max || 8);
  }

  /** The page's own address for a chapter: #/b/<book>/<number>. */
  static link(b, ci) {
    return new URL(`#/b/${b}/${ci + 1}`, SITE).href;
  }

  static chapterLabel(data, ci) {
    const c = data.sections[ci];
    return [c.group, c.title, c.subtitle].filter(Boolean).join(" · ");
  }
}
