import { AppointmentBook } from "../js/appointment-book.js";
import { ClinicData } from "../js/clinic-data.js";
import { ClinicPage } from "../js/clinic-page.js";
import { ClinicPolicies } from "../js/clinic-policies.js";
import { trustedHtml } from "../runtime/trusted-types.js";

/**
 * Public read-only actions shared by Solstice Field Clinic over its cross-origin action bridge.
 * Never exposes patient records or booking state; shares only public clinicians, policies,
 * open slot availability, and visit cost estimates.
 */
class BridgeActions {
  static CALLERS = ["*"];
  static PAGE = new URL("../index.html", import.meta.url).href;
  static POLICIES = new URL("../policies.html", import.meta.url).href;

  static registerActions(actions) {
    actions.register(BridgeActions.readStateAction());
    actions.register(BridgeActions.readPoliciesAction());
    actions.register(BridgeActions.searchSlotsAction());
    actions.register(BridgeActions.quoteVisitAction());
  }

  static clinicianIds() {
    return ClinicData.CLINICIANS.map((c) => c.id);
  }

  static addonIds() {
    return ClinicData.VISIT_ADDONS.map((a) => a.id);
  }

  static readStateAction() {
    return {
      name: "get_clinic_state",
      description: "Read Solstice Field Clinic's public clinicians, specialties, languages, step-free suites, copay/self-pay rates, add-ons, hours, today's date, and page facts. No patient data.",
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
    return Object.assign(ClinicPage.siteState(), {
      pageFacts: ClinicPage.factsIn(page),
    });
  }

  static readPoliciesAction() {
    return {
      name: "get_clinic_policies",
      description: "Read Solstice Field Clinic's public policies page: emergency triage, cancellation fees, billing transparency, step-free access, and privacy rules.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.CALLERS,
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      execute: () => ClinicPolicies.read(BridgeActions.POLICIES),
    };
  }

  static searchSlotsAction() {
    return {
      name: "search_slots",
      description: "Find open clinic appointment slots on a Mon–Sat date, optionally filtered by specialty, language, or clinicianId.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.CALLERS,
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["date"],
        properties: {
          date: {
            type: "string",
            format: "date",
            description: "Visit date as YYYY-MM-DD.",
          },
          specialty: {
            type: "string",
            maxLength: 60,
            description: "Optional specialty filter.",
          },
          language: {
            type: "string",
            maxLength: 40,
            description: "Optional spoken language filter.",
          },
          clinicianId: {
            type: "string",
            enum: BridgeActions.clinicianIds(),
            description: "Optional clinician id.",
          },
        },
      },
      execute: (args) => {
        const book = new AppointmentBook(false);
        return book.availableSlots(args.date, args.specialty || null, args.language || null, args.clinicianId || null);
      },
    };
  }

  static quoteVisitAction() {
    return {
      name: "quote_visit",
      description: "Price a clinic visit (insured copay or self-pay) for a clinician, date, time, and optional add-ons.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.CALLERS,
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["clinicianId", "date", "time", "billingMode"],
        properties: {
          clinicianId: {
            type: "string",
            enum: BridgeActions.clinicianIds(),
            description: "Clinician id from website_get_clinic_state.",
          },
          date: {
            type: "string",
            format: "date",
            description: "Visit date as YYYY-MM-DD.",
          },
          time: {
            type: "string",
            enum: ClinicData.TIME_SLOTS.slice(),
            description: "Time slot HH:MM.",
          },
          billingMode: {
            type: "string",
            enum: ClinicData.BILLING_MODES.slice(),
            description: 'Billing mode: "insured" or "self-pay".',
          },
          addons: {
            type: "array",
            maxItems: 5,
            items: {
              type: "string",
              enum: BridgeActions.addonIds(),
            },
            description: "Optional add-on ids.",
          },
        },
      },
      execute: (args) => {
        const book = new AppointmentBook(false);
        return book.quoteVisit(args);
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
