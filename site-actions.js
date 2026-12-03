import { validateData } from "./runtime/actions.js";
// Registers this website's operations with the agent runtime.
// agent-manifest.json loads this module through "actions.module". Only the names in
// "actions.agentTools" become model tools, called website_<name>.
//
// The site is a reader: every operation reads the public text, and one opens a chapter
// on the page, which the visitor can leave with the back button.
import { EOReads } from "./eo-reads.js";
import { EOText } from "./eo-text.js";

/**
 * Describes the site's operations as actions the agents can call.
 */
class SiteActions {
  static registerActions(actions) {
    for (const def of EOReads.definitions()) actions.register(def);
    actions.register(SiteActions.openChapterAction());
  }

  static openChapterAction() {
    return {
      name: "open_chapter",
      description: "Open a chapter in the reader on this page, so the visitor can read it in full with its illustration, translation and narration. Call it only when the visitor asks to open, read or go to a chapter. The visitor can go back with the browser's back button.",
      // A page change the visitor undoes with the back button.
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["book", "chapter"],
        properties: {
          book: { type: "string", enum: EOText.BOOK_IDS, description: "Book id from website_list_books." },
          chapter: { type: "integer", minimum: 1, maximum: 200, description: "Chapter number, as in find_passages results." },
        },
      },
      execute: SiteActions.openChapter,
    };
  }

  static async openChapter(args) {
    validateData(SiteActions.openChapterAction().inputSchema, args);
    const d = await EOText.book(args.book);
    if (args.chapter > d.sections.length) {
      return { ok: false, reason: `${d.book} has ${d.sections.length} chapters on this site.`, field: "chapter" };
    }
    location.hash = `#/b/${args.book}/${args.chapter}`;
    return { ok: true, opened: EOText.chapterLabel(d, args.chapter - 1), link: EOText.link(args.book, args.chapter - 1) };
  }
}

export const registerActions = SiteActions.registerActions;
