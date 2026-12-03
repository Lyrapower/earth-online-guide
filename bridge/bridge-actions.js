// The actions this site shares with other agent sites, through its action bridge.
// The build names this file in bridge/agent-manifest.json. When another site's assistant
// calls this site, the bridge loads it in a hidden frame on this site's origin, which has
// no page. Only the names in the manifest's "actions.agentTools" reach a partner's agents.
//
// All four reads return only the public, CC0 text the page itself shows, so every site may
// call them. The site shares no write: opening a chapter stays on this page.
import { EOReads } from "../eo-reads.js";

class BridgeActions {
  /** Every site on the web: these reads return only what the public page shows. */
  static EVERY_SITE = ["*"];

  static registerActions(actions) {
    for (const def of EOReads.definitions()) {
      actions.register({ ...def, availability: "bridge", callerOrigins: BridgeActions.EVERY_SITE });
    }
  }
}

export const registerActions = BridgeActions.registerActions;
