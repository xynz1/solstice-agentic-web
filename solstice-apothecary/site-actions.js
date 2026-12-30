import { App } from "./js/app.js";
import { ApothecaryData } from "./js/apothecary-data.js";
import { PharmacyPolicies } from "./js/pharmacy-policies.js";

/**
 * Registers Solstice Apothecary's site actions with the Open Agentic Web runtime.
 * place_hold writes the private rx_hold_code into sly_data so it stays private.
 */
class SiteActions {
  static registerActions(actions) {
    actions.register(SiteActions.readStateAction());
    actions.register(SiteActions.readPoliciesAction());
    actions.register(SiteActions.searchMedicationsAction());
    actions.register(SiteActions.quoteMedicationAction());
    actions.register(SiteActions.lookUpHoldAction());
    actions.register(SiteActions.placeHoldAction());
    actions.register(SiteActions.cancelHoldAction());
  }

  static medIds() {
    return ApothecaryData.MEDICATIONS.map((m) => m.id);
  }

  static readStateAction() {
    return {
      name: "get_apothecary_state",
      description: "Read Solstice Apothecary's full 10-item formulary (names, pack sizes, Rx vs OTC status, live in-stock quantities, generic and brand counter prices), pickup hours and windows, today's date, and page facts (safety disclaimer, address, phone, partner clinic link). Does not expose other customers' holds. Call again in each turn that needs current dates or stock.",
      effect: "read",
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      execute: () => App.page.readState(),
    };
  }

  static readPoliciesAction() {
    return {
      name: "get_pharmacy_policies",
      description: "Read the pharmacy policies page: prescription verification rules, 48-hour hold expiration, 3-pack quantity limit, generic substitution savings, counter-only payment, and privacy/sly_data rules. Changes nothing.",
      effect: "read",
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      execute: () => PharmacyPolicies.read(),
    };
  }

  static searchMedicationsAction() {
    return {
      name: "search_medications",
      description: "Search the pharmacy formulary by keyword (generic or brand name), category (e.g. Antibiotic, Allergy, Pain & Fever), or Rx/OTC filter. Returns matching items with live stock and generic vs brand prices. Changes nothing.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          query: {
            type: "string",
            maxLength: 80,
            description: "Optional medication, brand, or symptom keyword.",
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
      execute: (args) => App.page.searchMedications(args),
    };
  }

  static quoteMedicationAction() {
    return {
      name: "quote_medication",
      description: "Calculate the counter pickup total for a medication, formulation (generic or brand), and quantity (1 to 3), checking live stock and generic savings. Changes nothing.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["medicationId", "formulation", "quantity"],
        properties: {
          medicationId: {
            type: "string",
            enum: SiteActions.medIds(),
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
            description: "Number of packs (1 to 3 allowed per hold).",
          },
        },
      },
      execute: (args) => App.page.quoteMedication(args),
    };
  }

  static lookUpHoldAction() {
    return {
      name: "look_up_hold",
      description: "Look up an existing medication pickup hold by its hold code (such as RX-504K) and matching customer last name. Changes nothing on the page.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["code", "lastName"],
        properties: {
          code: {
            type: "string",
            maxLength: 12,
            description: "Pickup hold code, such as RX-504K.",
          },
          lastName: {
            type: "string",
            maxLength: 60,
            description: "Customer last name on the hold.",
          },
        },
      },
      execute: (args) => App.page.lookUpHold(args.code, args.lastName),
    };
  }

  static placeHoldAction() {
    return {
      name: "place_hold",
      description: "Reserve a free medication pickup hold at Solstice Apothecary. First ask for any missing medication, formulation, quantity, pickup date (Mon–Sat), pickup window, first name, and last name. The browser asks the visitor to confirm before placing the hold. Writes the generated hold code privately into sly_data as rx_hold_code.",
      effect: "irreversible",
      slyData: {
        writes: ["rx_hold_code"],
      },
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["medicationId", "formulation", "quantity", "pickupDate", "pickupWindow", "firstName", "lastName"],
        properties: {
          medicationId: {
            type: "string",
            enum: SiteActions.medIds(),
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
          pickupDate: {
            type: "string",
            format: "date",
            description: "Pickup date YYYY-MM-DD (Mon–Sat).",
          },
          pickupWindow: {
            type: "string",
            enum: ApothecaryData.PICKUP_WINDOWS.slice(),
            description: "Pickup time window.",
          },
          firstName: {
            type: "string",
            minLength: 1,
            maxLength: 60,
            description: "Customer first name.",
          },
          lastName: {
            type: "string",
            minLength: 1,
            maxLength: 60,
            description: "Customer last name.",
          },
          phone: {
            type: "string",
            maxLength: 20,
            description: "Optional phone number.",
          },
          note: {
            type: "string",
            maxLength: 300,
            description: "Optional counter note.",
          },
        },
      },
      execute: (args) => App.page.placeHold(args),
    };
  }

  static cancelHoldAction() {
    return {
      name: "cancel_hold",
      description: "Cancel a medication pickup hold with no fee and release stock back to the shelf. The browser asks the visitor to confirm before cancelling.",
      effect: "irreversible",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["code", "lastName"],
        properties: {
          code: {
            type: "string",
            minLength: 1,
            maxLength: 12,
            description: "Pickup hold code, such as RX-504K.",
          },
          lastName: {
            type: "string",
            minLength: 1,
            maxLength: 60,
            description: "Customer last name on the hold.",
          },
        },
      },
      execute: (args) => App.page.cancelHold(args.code, args.lastName),
    };
  }
}

export const registerActions = SiteActions.registerActions;
