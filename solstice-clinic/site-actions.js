import { App } from "./js/app.js";
import { ClinicData } from "./js/clinic-data.js";
import { ClinicPolicies } from "./js/clinic-policies.js";

/**
 * Registers Solstice Field Clinic's site actions with the Open Agentic Web runtime.
 * Every action delegates directly to App.page so manual UI and agent share identical rules.
 */
class SiteActions {
  static registerActions(actions) {
    actions.register(SiteActions.readStateAction());
    actions.register(SiteActions.readPoliciesAction());
    actions.register(SiteActions.searchSlotsAction());
    actions.register(SiteActions.quoteVisitAction());
    actions.register(SiteActions.fillBookingFormAction());
    actions.register(SiteActions.lookUpAppointmentAction());
    actions.register(SiteActions.bookAppointmentAction());
    actions.register(SiteActions.cancelAppointmentAction());
  }

  static clinicianIds() {
    return ClinicData.CLINICIANS.map((c) => c.id);
  }

  static addonIds() {
    return ClinicData.VISIT_ADDONS.map((a) => a.id);
  }

  static visitProperties() {
    return {
      clinicianId: {
        type: "string",
        enum: SiteActions.clinicianIds(),
        description: "Clinician id from website_get_clinic_state.",
      },
      date: {
        type: "string",
        format: "date",
        description: "Appointment date the visitor wants, YYYY-MM-DD (Mon–Sat).",
      },
      time: {
        type: "string",
        enum: ClinicData.TIME_SLOTS.slice(),
        description: "Appointment time slot, HH:MM.",
      },
      billingMode: {
        type: "string",
        enum: ClinicData.BILLING_MODES.slice(),
        description: 'Billing mode: "insured" for copay or "self-pay".',
      },
      addons: {
        type: "array",
        maxItems: 5,
        items: {
          type: "string",
          enum: SiteActions.addonIds(),
        },
        description: "Optional visit add-on ids from website_get_clinic_state, each once.",
      },
    };
  }

  static readStateAction() {
    return {
      name: "get_clinic_state",
      description: "Read the clinicians (specialties, suites, step-free access, languages, insured copay and self-pay rates), visit add-ons, open hours, today's date, booking window, cancellation rules, page facts (emergency disclaimer, address, phone, partner pharmacy link) and current form draft. Does not expose other patients' records or open slots. Call again in each turn that needs current dates or state.",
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
      name: "get_clinic_policies",
      description: "Read the clinic policies page: emergency triage disclaimer, pediatric age and guardian rules, fasting requirements for lab panels, cancellation and no-show fee schedule, billing transparency, step-free access, and no-PII cross-site privacy rules. Changes nothing.",
      effect: "read",
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      execute: () => ClinicPolicies.read(),
    };
  }

  static searchSlotsAction() {
    return {
      name: "search_slots",
      description: "Find open appointment times on a date (Mon–Sat), optionally filtered by specialty, language, or clinicianId. Changes nothing on the page. Returns ok false with the clinic's reason if the date is invalid or Sunday.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["date"],
        properties: {
          date: {
            type: "string",
            format: "date",
            description: "Visit date as YYYY-MM-DD, worked out from today in website_get_clinic_state.",
          },
          specialty: {
            type: "string",
            maxLength: 60,
            description: "Optional specialty filter (e.g. Pediatrics, Family Medicine).",
          },
          language: {
            type: "string",
            maxLength: 40,
            description: "Optional spoken language filter (e.g. Spanish, Mandarin).",
          },
          clinicianId: {
            type: "string",
            enum: SiteActions.clinicianIds(),
            description: "Optional clinician id from website_get_clinic_state.",
          },
        },
      },
      execute: (args) => App.page.searchSlots(args),
    };
  }

  static quoteVisitAction() {
    return {
      name: "quote_visit",
      description: "Calculate a line-by-line visit cost estimate (insured copay or self-pay) for a clinician, date, time, and optional add-ons, after verifying the slot is open. Changes nothing on the page.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["clinicianId", "date", "time", "billingMode"],
        properties: SiteActions.visitProperties(),
      },
      execute: (args) => App.page.quoteVisit(args),
    };
  }

  static fillBookingFormAction() {
    return {
      name: "fill_booking_form",
      description: "Call it only when the visitor asks to fill the booking form. Pre-fills clinician, date, time, billing mode, and add-ons in the booking form on the page and updates the visible price estimate. Does not book or touch patient contact fields.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["clinicianId", "date", "time", "billingMode"],
        properties: SiteActions.visitProperties(),
      },
      execute: (args) => App.page.fillDraft(args),
    };
  }

  static lookUpAppointmentAction() {
    return {
      name: "look_up_appointment",
      description: "Look up an appointment by its confirmation code (such as SC-482M) and patient last name. Returns appointment details, status, and today's cancellation fee (cancellation.feeCents), or ok false when no record matches. Changes nothing on the page.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["code", "lastName"],
        properties: {
          code: {
            type: "string",
            maxLength: 12,
            description: "Confirmation code the visitor gave, such as SC-482M.",
          },
          lastName: {
            type: "string",
            maxLength: 60,
            description: "Patient last name on the appointment.",
          },
        },
      },
      execute: (args) => App.page.lookUpAppointment(args.code, args.lastName),
    };
  }

  static bookAppointmentAction() {
    const properties = SiteActions.visitProperties();
    properties.firstName = {
      type: "string",
      minLength: 1,
      maxLength: 60,
      description: "Patient first name given by the visitor.",
    };
    properties.lastName = {
      type: "string",
      minLength: 1,
      maxLength: 60,
      description: "Patient last name given by the visitor.",
    };
    properties.email = {
      type: "string",
      minLength: 1,
      maxLength: 120,
      description: "Patient email given by the visitor.",
    };
    properties.phone = {
      type: "string",
      maxLength: 20,
      description: "Optional phone number given by the visitor.",
    };
    properties.reasonForVisit = {
      type: "string",
      maxLength: 400,
      description: "Optional brief reason for visit.",
    };
    return {
      name: "book_appointment",
      description: "Book a clinic appointment. First ask for any missing clinician, date, time, billing mode, first name, last name, or email. In the same turn, call website_get_clinic_policies first if triage or fasting rules may apply. The browser asks the visitor to confirm before booking. No online payment is taken.",
      effect: "irreversible",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["clinicianId", "date", "time", "billingMode", "firstName", "lastName", "email"],
        properties,
      },
      execute: (args) => App.page.bookAppointment(args),
    };
  }

  static cancelAppointmentAction() {
    return {
      name: "cancel_appointment",
      description: "Cancel a clinic appointment under today's cancellation policy. In the turn you call it, call website_look_up_appointment first and pass its cancellation.feeCents as expectedFeeCents. The browser asks the visitor to confirm before cancelling.",
      effect: "irreversible",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["code", "lastName", "expectedFeeCents"],
        properties: {
          code: {
            type: "string",
            minLength: 1,
            maxLength: 12,
            description: "Confirmation code the visitor gave.",
          },
          lastName: {
            type: "string",
            minLength: 1,
            maxLength: 60,
            description: "Patient last name on the appointment.",
          },
          expectedFeeCents: {
            type: "integer",
            minimum: 0,
            maximum: 100000,
            description: "cancellation.feeCents returned by website_look_up_appointment in this turn.",
          },
        },
      },
      execute: (args) => App.page.cancelAppointment(args.code, args.lastName, args.expectedFeeCents),
    };
  }
}

export const registerActions = SiteActions.registerActions;
