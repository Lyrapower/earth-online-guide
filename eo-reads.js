import { validateData } from "./runtime/actions.js";
// The read actions over the texts. The page (site-actions.js) and the action bridge
// (bridge/bridge-actions.js) register the same definitions, so the network's
// instructions fit both. Every read returns only what the public page shows.
import { EOText } from "./eo-text.js";

const BOOK = {
  type: "string",
  enum: EOText.BOOK_IDS,
  description: "Book id: ddj 道德经 Tao Te Ching, sunzi 孙子兵法 Art of War, shj 山海经, nj 黄帝内经, zz 庄子 Zhuangzi, yi 周易 I Ching, sj 史记 (seven chapters). From website_list_books.",
};
const MAX_TEXT = 6000;
const MAX_PASSAGE = 600;

/**
 * The read operations and their action definitions.
 */
export class EOReads {
  static definitions() {
    return [EOReads.listBooksAction(), EOReads.findPassagesAction(), EOReads.getChapterAction(), EOReads.verifyQuoteAction()];
  }

  static listBooksAction() {
    return {
      name: "list_books",
      description: "List the seven books on this site with their ids, Chinese and English titles, number of chapters and which public-domain English translation, if any, sits beside the original. Call it first when you need a book id. Changes nothing.",
      effect: "read",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: EOReads.listBooks,
    };
  }

  static async listBooks() {
    const books = [];
    for (const b of EOText.BOOK_IDS) {
      const d = await EOText.book(b);
      const tr = d.english_translation && d.english_translation !== "—" ? d.english_translation : null;
      books.push({ book: b, title_zh: d.book, title_en: d.book_en, chapters: d.sections.length, english_translation: tr, link: EOText.link(b, 0).replace(/\/1$/, "") });
    }
    return { ok: true, books, note: "Text and translator labels are inherited from the supplied reader. Edition, collation and licensing claims have not been independently authenticated in this review." };
  }

  static findPassagesAction() {
    return {
      name: "find_passages",
      description: "Find the paragraphs of the original text most related to a question or phrase, in one book or all seven. Returns each paragraph's exact text, book, chapter, paragraph number and a link that opens that chapter on this site. Use it before answering any question about what a book says; quote only text it returns. Changes nothing.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["query"],
        properties: {
          query: { type: "string", minLength: 1, maxLength: 200, description: "A question or phrase, best in Chinese, such as 上善若水 or 同事抢功怎么办. Key words in Chinese match best." },
          book: { ...BOOK, description: BOOK.description + " Leave out to search all seven." },
          max: { type: "integer", minimum: 1, maximum: 10, description: "How many paragraphs to return. Default 6." },
        },
      },
      execute: EOReads.findPassages,
    };
  }

  static async findPassages(args) {
    validateData(EOReads.findPassagesAction().inputSchema, args);
    const max = args.max || 6;
    const books = args.book ? [args.book] : EOText.BOOK_IDS;
    const hits = [];
    for (const b of books) {
      for (const p of await EOText.search(b, args.query, max)) hits.push({ b, p, s: 1000, match: "exact" });
      for (const { p, s } of await EOText.relevant(b, args.query, max)) hits.push({ b, p, s, match: "related" });
    }
    const seen = new Set();
    const ranked = hits.sort((a, z) => z.s - a.s).filter((h) => {
      const k = `${h.b}:${h.p.ci}:${h.p.pi}`;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    }).slice(0, max);
    const results = [];
    for (const h of ranked) {
      const d = await EOText.book(h.b);
      const text = d.sections[h.p.ci].zh[h.p.pi];
      results.push({
        book: h.b, book_title: d.book, chapter: h.p.ci + 1, chapter_title: EOText.chapterLabel(d, h.p.ci),
        paragraph: h.p.pi + 1, match: h.match,
        truncated: text.length > MAX_PASSAGE,
        text: text.length > MAX_PASSAGE ? text.slice(0, MAX_PASSAGE) + "…" : text,
        link: EOText.link(h.b, h.p.ci),
      });
    }
    return { ok: true, query: args.query, results, note: results.length ? "" : "No paragraph matched. Try other key words, in Chinese." };
  }

  static getChapterAction() {
    return {
      name: "get_chapter",
      description: "Read one chapter: its title, the original text by paragraph and, where the site has one, the public-domain English translation, with a link that opens it on this site. Long chapters are cut and marked truncated. Changes nothing.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["book", "chapter"],
        properties: {
          book: BOOK,
          chapter: { type: "integer", minimum: 1, maximum: 200, description: "Chapter number in the book's order on this site, as in find_passages results and links, starting at 1." },
        },
      },
      execute: EOReads.getChapter,
    };
  }

  static async getChapter(args) {
    validateData(EOReads.getChapterAction().inputSchema, args);
    const d = await EOText.book(args.book);
    const ci = args.chapter - 1;
    if (ci < 0 || ci >= d.sections.length) {
      return { ok: false, reason: `${d.book} has ${d.sections.length} chapters on this site; there is no chapter ${args.chapter}.`, field: "chapter" };
    }
    const c = d.sections[ci];
    let used = 0;
    let truncated = false;
    const zh = [];
    for (const p of c.zh) {
      if (used + p.length > MAX_TEXT) { if (MAX_TEXT > used) zh.push(p.slice(0, MAX_TEXT - used)); used = MAX_TEXT; truncated = true; break; }
      zh.push(p);
      used += p.length;
    }
    const en = [];
    for (const p of c.en || []) {
      if (used + p.length > MAX_TEXT * 2) { if (MAX_TEXT * 2 > used) en.push(p.slice(0, MAX_TEXT * 2 - used)); truncated = true; break; }
      en.push(p);
      used += p.length;
    }
    const tr = d.english_translation && d.english_translation !== "—" ? d.english_translation : null;
    return {
      ok: true, book: args.book, book_title: d.book, chapter: args.chapter,
      title: EOText.chapterLabel(d, ci), title_en: c.title_en || null,
      text_zh: zh, text_en: tr ? en : [], english_translation: tr, truncated,
      link: EOText.link(args.book, ci),
    };
  }

  static verifyQuoteAction() {
    return {
      name: "verify_quote",
      description: "Check that a quotation really appears in the original text, using punctuation-normalized ordered fragments (ellipsis … may separate fragments). Returns where it is, with a link, or found false. Call it for every quotation before you show it; never show a quotation that is not found. Changes nothing.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["quote"],
        properties: {
          quote: { type: "string", minLength: 1, maxLength: 400, description: "The exact Chinese quotation, at least four characters." },
          book: { ...BOOK, description: BOOK.description + " Leave out to check all seven." },
        },
      },
      execute: EOReads.verifyQuote,
    };
  }

  static async verifyQuote(args) {
    validateData(EOReads.verifyQuoteAction().inputSchema, args);
    if (EOText.norm(args.quote).length < 4) {
      return { ok: false, reason: "A quotation needs at least four Chinese characters to check.", field: "quote" };
    }
    for (const b of args.book ? [args.book] : EOText.BOOK_IDS) {
      const hit = await EOText.findVerifiedQuote(b, args.quote);
      if (hit) {
        const d = await EOText.book(b);
        return { ok: true, found: true, match_mode: "normalized_ordered_fragments", source_excerpt: d.sections[hit.ci].zh[hit.pi].slice(0, 6000), excerpt_truncated: d.sections[hit.ci].zh[hit.pi].length > 6000, book: b, book_title: d.book, chapter: hit.ci + 1, chapter_title: EOText.chapterLabel(d, hit.ci), paragraph: hit.pi + 1, link: EOText.link(b, hit.ci) };
      }
    }
    return { ok: true, found: false, note: "Not in the original text on this site. Do not present it as a quotation." };
  }
}
