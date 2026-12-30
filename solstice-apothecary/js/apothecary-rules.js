import { ApothecaryData } from "./apothecary-data.js";

/**
 * Pure pharmacy rules for pickup dates, pricing, stock checks, and hold input validation.
 */
export class ApothecaryRules {
  static validatePickupDate(dateIso, todayIso = ApothecaryData.todayIso()) {
    const parsed = ApothecaryData.parseIso(dateIso);
    if (!parsed) {
      return { ok: false, field: "pickupDate", reason: "Enter a valid pickup date in YYYY-MM-DD format." };
    }
    const diff = ApothecaryData.daysBetween(todayIso, dateIso);
    if (diff < 0) {
      return { ok: false, field: "pickupDate", reason: `Pickup date cannot be in the past (today is ${todayIso}).` };
    }
    if (diff > ApothecaryData.MAX_DAYS_AHEAD) {
      const last = ApothecaryData.addDays(todayIso, ApothecaryData.MAX_DAYS_AHEAD);
      return { ok: false, field: "pickupDate", reason: `Pickup holds can be scheduled up to ${ApothecaryData.MAX_DAYS_AHEAD} days ahead (through ${last}).` };
    }
    if (ApothecaryData.weekdayIndex(dateIso) === 0) {
      return { ok: false, field: "pickupDate", reason: "Solstice Apothecary is closed on Sundays. Please pick Monday through Saturday." };
    }
    return { ok: true, pickupDate: dateIso, formattedDate: ApothecaryData.formatDate(dateIso) };
  }

  static validateQuote(medicationId, formulation, quantity, currentStock) {
    const med = ApothecaryData.medById(medicationId);
    if (!med) {
      return { ok: false, field: "medicationId", reason: `Unknown medication "${medicationId}".` };
    }
    if (!ApothecaryData.FORMULATIONS.includes(formulation)) {
      return { ok: false, field: "formulation", reason: 'Formulation must be "generic" or "brand".' };
    }
    const qty = Number(quantity);
    if (!Number.isInteger(qty) || qty < 1 || qty > ApothecaryData.MAX_QTY_PER_HOLD) {
      return {
        ok: false,
        field: "quantity",
        reason: `Quantity must be a whole number from 1 to ${ApothecaryData.MAX_QTY_PER_HOLD} packs per pickup hold.`,
      };
    }
    if (qty > currentStock) {
      return {
        ok: false,
        field: "quantity",
        reason: `Only ${currentStock} pack(s) of ${med.name} are currently in stock.`,
      };
    }
    const unitCents = formulation === "brand" ? med.brandCents : med.genericCents;
    const totalCents = unitCents * qty;
    const genericTotalCents = med.genericCents * qty;
    const savingsCents = formulation === "generic" ? (med.brandCents - med.genericCents) * qty : 0;
    return {
      ok: true,
      medication: {
        id: med.id,
        name: med.name,
        brandName: med.brandName,
        packSize: med.packSize,
        category: med.category,
        requiresRx: med.requiresRx,
        inStock: currentStock,
      },
      formulation,
      quantity: qty,
      unitCents,
      unitPrice: ApothecaryData.formatMoney(unitCents),
      totalCents,
      total: ApothecaryData.formatMoney(totalCents),
      genericComparisonTotal: ApothecaryData.formatMoney(genericTotalCents),
      genericSavings: ApothecaryData.formatMoney(savingsCents),
      rxNotice: med.requiresRx
        ? "Prescription item: bring a valid clinician prescription or e-Rx on file at pickup."
        : "Over-the-counter item: no prescription required.",
      paymentNote: "Free to hold and free to cancel. Pay in person at the pharmacy counter.",
    };
  }

  static validateCustomer(input) {
    const errors = {};
    const firstName = ApothecaryData.plain(input.firstName);
    const lastName = ApothecaryData.plain(input.lastName);
    const phone = ApothecaryData.plain(input.phone);
    const note = ApothecaryData.plain(input.note);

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
    if (phone) {
      const digits = phone.replace(/\D/g, "");
      if (!/^[0-9+\-().\s]+$/.test(phone) || digits.length < 7 || digits.length > 15) {
        errors.phone = "Phone must contain 7 to 15 digits and standard punctuation only.";
      }
    }
    if (note.length > 300) {
      errors.note = "Pickup note must be 300 characters or fewer.";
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
      customer: {
        firstName,
        lastName,
        name: `${firstName} ${lastName}`,
        phone: phone || "Not provided",
        note: note || "None",
      },
    };
  }
}
