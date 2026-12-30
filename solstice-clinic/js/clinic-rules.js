import { ClinicData } from "./clinic-data.js";

/**
 * Pure clinic scheduling, pricing, cancellation, and patient-input validation rules.
 * Every check returns {ok: true, ...} or {ok: false, reason, field, errors} without throwing.
 */
export class ClinicRules {
  static validateDate(dateIso, todayIso = ClinicData.todayIso()) {
    const parsed = ClinicData.parseIso(dateIso);
    if (!parsed) {
      return { ok: false, field: "date", reason: "Enter a valid appointment date in YYYY-MM-DD format." };
    }
    const diff = ClinicData.daysBetween(todayIso, dateIso);
    if (diff < 0) {
      return { ok: false, field: "date", reason: `Appointments cannot be scheduled in the past (today is ${todayIso}).` };
    }
    if (diff > ClinicData.MAX_DAYS_AHEAD) {
      const last = ClinicData.addDays(todayIso, ClinicData.MAX_DAYS_AHEAD);
      return { ok: false, field: "date", reason: `Appointments can be booked up to ${ClinicData.MAX_DAYS_AHEAD} days ahead (through ${last}).` };
    }
    if (ClinicData.weekdayIndex(dateIso) === 0) {
      return { ok: false, field: "date", reason: "Solstice Field Clinic is closed on Sundays. Please choose Monday through Saturday." };
    }
    return { ok: true, date: dateIso, formattedDate: ClinicData.formatDate(dateIso) };
  }

  static validateAddons(addons) {
    if (addons === undefined || addons === null) {
      return { ok: true, items: [] };
    }
    if (!Array.isArray(addons)) {
      return { ok: false, field: "addons", reason: "Visit add-ons must be a list of add-on IDs." };
    }
    const seen = new Set();
    const items = [];
    for (const id of addons) {
      const addon = ClinicData.addonById(id);
      if (!addon) {
        return { ok: false, field: "addons", reason: `Unknown visit add-on "${id}".` };
      }
      if (seen.has(id)) {
        return { ok: false, field: "addons", reason: `Add-on "${addon.name}" was listed more than once.` };
      }
      seen.add(id);
      items.push(addon);
    }
    return { ok: true, items };
  }

  static priceVisit(clinicianId, billingMode, addons = []) {
    const clinician = ClinicData.clinicianById(clinicianId);
    if (!clinician) {
      return { ok: false, field: "clinicianId", reason: `Unknown clinician "${clinicianId}".` };
    }
    if (!ClinicData.BILLING_MODES.includes(billingMode)) {
      return { ok: false, field: "billingMode", reason: 'Billing mode must be "insured" or "self-pay".' };
    }
    const addonCheck = ClinicRules.validateAddons(addons);
    if (!addonCheck.ok) {
      return addonCheck;
    }
    const isInsured = billingMode === "insured";
    const baseCents = isInsured ? clinician.copayCents : clinician.selfPayCents;
    const lines = [
      {
        label: `${clinician.name} (${clinician.specialty}, ${isInsured ? "Insured copay" : "Self-pay"})`,
        amountCents: baseCents,
        amount: ClinicData.formatMoney(baseCents),
      },
    ];
    let totalCents = baseCents;
    for (const addon of addonCheck.items) {
      const cents = isInsured ? addon.copayCents : addon.selfPayCents;
      totalCents += cents;
      lines.push({
        label: addon.name,
        amountCents: cents,
        amount: ClinicData.formatMoney(cents),
      });
    }
    return {
      ok: true,
      clinician: {
        id: clinician.id,
        name: clinician.name,
        specialty: clinician.specialty,
        suite: clinician.suite,
      },
      billingMode,
      addons: addonCheck.items.map((a) => ({ id: a.id, name: a.name })),
      lines,
      totalCents,
      total: ClinicData.formatMoney(totalCents),
      paymentNote: "Paid at the clinic check-in desk; no online payment is collected.",
    };
  }

  static cancellationFee(appointmentDate, todayIso = ClinicData.todayIso()) {
    const daysNotice = ClinicData.daysBetween(todayIso, appointmentDate);
    if (daysNotice === null || daysNotice >= 2) {
      return {
        feeCents: 0,
        fee: ClinicData.formatMoney(0),
        rule: "Free cancellation when cancelled 24+ hours (2+ calendar days) before the visit date.",
      };
    }
    return {
      feeCents: ClinicData.LATE_CANCEL_FEE_CENTS,
      fee: ClinicData.formatMoney(ClinicData.LATE_CANCEL_FEE_CENTS),
      rule: "Late cancellation within 24 hours of the visit date carries a $25.00 desk fee.",
    };
  }

  static validatePatient(input) {
    const errors = {};
    const firstName = ClinicData.plain(input.firstName);
    const lastName = ClinicData.plain(input.lastName);
    const email = ClinicData.plain(input.email);
    const phone = ClinicData.plain(input.phone);
    const reasonForVisit = ClinicData.plain(input.reasonForVisit);

    if (!firstName) {
      errors.firstName = "First name is required.";
    } else if (firstName.length > 60) {
      errors.firstName = "First name must be 60 characters or fewer.";
    }
    if (!lastName) {
      errors.lastName = "Last name is required.";
    } else if (lastName.length > 60) {
      errors.lastName = "Last name must be 60 characters or fewer.";
    }
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      errors.email = "Enter a valid email address (for clinic check-in records).";
    } else if (email.length > 120) {
      errors.email = "Email must be 120 characters or fewer.";
    }
    if (phone) {
      const digits = phone.replace(/\D/g, "");
      if (!/^[0-9+\-().\s]+$/.test(phone) || digits.length < 7 || digits.length > 15) {
        errors.phone = "Phone number must contain 7 to 15 digits and standard punctuation only.";
      }
    }
    if (reasonForVisit.length > 400) {
      errors.reasonForVisit = "Visit note must be 400 characters or fewer.";
    }

    const keys = Object.keys(errors);
    if (keys.length) {
      return {
        ok: false,
        field: keys[0],
        reason: keys.map((k) => errors[k]).join(" "),
        errors,
      };
    }
    return {
      ok: true,
      patient: {
        firstName,
        lastName,
        name: `${firstName} ${lastName}`,
        email,
        phone: phone || "Not provided",
        reasonForVisit: reasonForVisit || "None",
      },
    };
  }
}
