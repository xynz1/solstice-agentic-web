import { ApothecaryData } from "../js/apothecary-data.js";
import { ApothecaryPage } from "../js/apothecary-page.js";
import { HoldBook } from "../js/hold-book.js";
import { PharmacyPolicies } from "../js/pharmacy-policies.js";
import { trustedHtml } from "../runtime/trusted-types.js";

/**
 * Public read-only actions shared by Solstice Apothecary over its cross-origin action bridge.
 * Partner clinics (such as Solstice Field Clinic) can query live public formulary stock,
 * generic vs. brand quotes, pickup hours, and pharmacy policies with zero patient PII.
 */
class BridgeActions {
  static CALLERS = ["*"];
  static PAGE = new URL("../index.html", import.meta.url).href;
  static POLICIES = new URL("../policies.html", import.meta.url).href;

  static registerActions(actions) {
    actions.register(BridgeActions.readStateAction());
    actions.register(BridgeActions.readPoliciesAction());
    actions.register(BridgeActions.searchMedicationsAction());
    actions.register(BridgeActions.quoteMedicationAction());
  }

  static medIds() {
    return ApothecaryData.MEDICATIONS.map((m) => m.id);
  }

  static readStateAction() {
    return {
      name: "get_apothecary_state",
      description: "Read Solstice Apothecary's public 10-item formulary, live in-stock counts, generic and brand counter prices, pickup hours, today's date, and page facts. No customer data.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.CALLERS,
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      execute: BridgeActions.readState,
    };
  }

  static async readState() {
    const page = await BridgeActions.readPage(BridgeActions.PAGE);
    const book = new HoldBook(false);
    return Object.assign(ApothecaryPage.siteState(book), {
      pageFacts: ApothecaryPage.factsIn(page),
    });
  }

  static readPoliciesAction() {
    return {
      name: "get_pharmacy_policies",
      description: "Read Solstice Apothecary's public policies page: prescription rules, 48-hour hold policy, generic pricing, and privacy rules.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.CALLERS,
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      execute: () => PharmacyPolicies.read(BridgeActions.POLICIES),
    };
  }

  static searchMedicationsAction() {
    return {
      name: "search_medications",
      description: "Search Solstice Apothecary's public formulary by keyword, category, or Rx/OTC filter for live stock and generic vs. brand pricing.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.CALLERS,
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          query: {
            type: "string",
            maxLength: 80,
            description: "Optional medication or brand keyword.",
          },
          category: {
            type: "string",
            maxLength: 60,
            description: "Optional category name.",
          },
          rxFilter: {
            type: "string",
            enum: ["all", "rx", "otc"],
            description: 'Optional filter: "all", "rx", or "otc".',
          },
        },
      },
      execute: (args) => {
        const book = new HoldBook(false);
        return book.searchMedications(args || {});
      },
    };
  }

  static quoteMedicationAction() {
    return {
      name: "quote_medication",
      description: "Price a medication pickup hold (generic or brand, 1 to 3 packs) and check live stock.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.CALLERS,
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["medicationId", "formulation", "quantity"],
        properties: {
          medicationId: {
            type: "string",
            enum: BridgeActions.medIds(),
            description: "Medication id from website_get_apothecary_state.",
          },
          formulation: {
            type: "string",
            enum: ApothecaryData.FORMULATIONS.slice(),
            description: 'Formulation: "generic" or "brand".',
          },
          quantity: {
            type: "integer",
            minimum: 1,
            maximum: 10,
            description: "Number of packs (1 to 3).",
          },
        },
      },
      execute: (args) => {
        const book = new HoldBook(false);
        return book.quoteMedication(args);
      },
    };
  }

  static async readPage(url) {
    if (typeof DOMParser === "undefined") {
      throw new Error("Reading the site's page needs a browser.");
    }
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`The site's page answered ${response.status}.`);
    }
    const page = new DOMParser().parseFromString(trustedHtml(await response.text()), "text/html");
    const base = page.createElement("base");
    base.href = url;
    page.head.prepend(base);
    return page;
  }
}

export const registerActions = BridgeActions.registerActions;
