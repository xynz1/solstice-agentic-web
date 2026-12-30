import { ApothecaryData } from "./apothecary-data.js";
import { ApothecaryRules } from "./apothecary-rules.js";

/**
 * Manages medication pickup holds in localStorage (with in-memory fallback for bridges/Node).
 * Holds reserve stock until cancelled; private records are never listed without exact code + lastName.
 */
export class HoldBook {
  static STORAGE_KEY = "solstice_apothecary_holds_v1";

  constructor(useStorage = true) {
    this.useStorage = useStorage && HoldBook.hasStorage();
    this.records = this.load();
  }

  static hasStorage() {
    try {
      return typeof localStorage !== "undefined" && localStorage !== null;
    } catch {
      return false;
    }
  }

  static seededRecords(todayIso = ApothecaryData.todayIso()) {
    let pickupDate = ApothecaryData.addDays(todayIso, 5);
    if (ApothecaryData.weekdayIndex(pickupDate) === 0) {
      pickupDate = ApothecaryData.addDays(pickupDate, 1);
    }
    return [
      {
        code: "RX-504K",
        medicationId: "ibuprofen-400",
        formulation: "generic",
        quantity: 1,
        totalCents: 750,
        pickupDate,
        pickupWindow: "11:00-13:00",
        firstName: "Claire",
        lastName: "Nolan",
        phone: "555-0142",
        note: "Paper bag preferred",
        status: "held",
        cancelledAt: null,
      },
      {
        code: "RX-819T",
        medicationId: "amoxicillin-500",
        formulation: "generic",
        quantity: 1,
        totalCents: 1200,
        pickupDate,
        pickupWindow: "14:00-16:00",
        firstName: "Samir",
        lastName: "Haddad",
        phone: "555-0188",
        note: "Clinic e-Rx sent",
        status: "held",
        cancelledAt: null,
      },
    ];
  }

  load() {
    if (this.useStorage) {
      try {
        const raw = localStorage.getItem(HoldBook.STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed) && parsed.length) {
            return parsed;
          }
        }
      } catch {
        // Fall back to fresh seeded holds.
      }
    }
    const seeded = HoldBook.seededRecords();
    this.save(seeded);
    return seeded;
  }

  save(records = this.records) {
    if (!this.useStorage) {
      return;
    }
    try {
      localStorage.setItem(HoldBook.STORAGE_KEY, JSON.stringify(records));
    } catch {
      // Ignore storage quota errors.
    }
  }

  currentStock(medicationId) {
    const med = ApothecaryData.medById(medicationId);
    if (!med) {
      return 0;
    }
    const reserved = this.records
      .filter((r) => r.status === "held" && r.medicationId === medicationId)
      .reduce((sum, r) => sum + (Number(r.quantity) || 0), 0);
    return Math.max(0, med.baseStock - reserved);
  }

  formularyWithStock() {
    return ApothecaryData.MEDICATIONS.map((m) => ({
      id: m.id,
      name: m.name,
      packSize: m.packSize,
      category: m.category,
      requiresRx: m.requiresRx,
      brandName: m.brandName,
      genericCents: m.genericCents,
      brandCents: m.brandCents,
      genericPrice: ApothecaryData.formatMoney(m.genericCents),
      brandPrice: ApothecaryData.formatMoney(m.brandCents),
      inStock: this.currentStock(m.id),
      notes: m.notes,
    }));
  }

  searchMedications(args = {}) {
    const query = ApothecaryData.plain(args.query).toLowerCase();
    const category = ApothecaryData.plain(args.category).toLowerCase();
    const rxFilter = args.rxFilter || "all";
    const items = this.formularyWithStock().filter((m) => {
      if (rxFilter === "otc" && m.requiresRx) {
        return false;
      }
      if (rxFilter === "rx" && !m.requiresRx) {
        return false;
      }
      if (category && !m.category.toLowerCase().includes(category)) {
        return false;
      }
      if (query) {
        const hay = `${m.name} ${m.brandName} ${m.category} ${m.notes}`.toLowerCase();
        if (!hay.includes(query)) {
          return false;
        }
      }
      return true;
    });
    return {
      ok: true,
      count: items.length,
      medications: items,
    };
  }

  quoteMedication(args) {
    const stock = this.currentStock(args.medicationId);
    return ApothecaryRules.validateQuote(args.medicationId, args.formulation, args.quantity, stock);
  }

  checkHold(args) {
    const quote = this.quoteMedication(args);
    if (!quote.ok) {
      return quote;
    }
    const dateCheck = ApothecaryRules.validatePickupDate(args.pickupDate);
    if (!dateCheck.ok) {
      return dateCheck;
    }
    if (!ApothecaryData.PICKUP_WINDOWS.includes(args.pickupWindow)) {
      return {
        ok: false,
        field: "pickupWindow",
        reason: `Choose a valid pickup window: ${ApothecaryData.PICKUP_WINDOWS.join(", ")}.`,
      };
    }
    const customerCheck = ApothecaryRules.validateCustomer(args);
    if (!customerCheck.ok) {
      return customerCheck;
    }
    return {
      ok: true,
      quote,
      pickupDate: dateCheck.pickupDate,
      formattedDate: dateCheck.formattedDate,
      pickupWindow: args.pickupWindow,
      customer: customerCheck.customer,
    };
  }

  generateCode() {
    const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    for (let tries = 0; tries < 50; tries += 1) {
      let suffix = "";
      for (let i = 0; i < 4; i += 1) {
        suffix += alphabet[Math.floor(Math.random() * alphabet.length)];
      }
      const code = `RX-${suffix}`;
      if (!this.records.some((r) => r.code === code)) {
        return code;
      }
    }
    return `RX-${Date.now().toString(36).slice(-4).toUpperCase()}`;
  }

  placeHold(args) {
    const check = this.checkHold(args);
    if (!check.ok) {
      return check;
    }
    const code = this.generateCode();
    const record = {
      code,
      medicationId: check.quote.medication.id,
      formulation: check.quote.formulation,
      quantity: check.quote.quantity,
      totalCents: check.quote.totalCents,
      pickupDate: check.pickupDate,
      pickupWindow: check.pickupWindow,
      firstName: check.customer.firstName,
      lastName: check.customer.lastName,
      phone: check.customer.phone,
      note: check.customer.note,
      status: "held",
      cancelledAt: null,
    };
    this.records.push(record);
    this.save();
    return {
      ok: true,
      hold: this.formatPublicRecord(record),
      sly_data: {
        rx_hold_code: code,
      },
    };
  }

  findExact(code, lastName) {
    const cleanCode = ApothecaryData.plain(code).toUpperCase();
    const cleanLast = ApothecaryData.plain(lastName).toLowerCase();
    if (!cleanCode || !cleanLast) {
      return null;
    }
    return this.records.find(
      (r) => r.code.toUpperCase() === cleanCode && r.lastName.toLowerCase() === cleanLast
    ) || null;
  }

  lookUpHold(code, lastName) {
    const cleanCode = ApothecaryData.plain(code);
    const cleanLast = ApothecaryData.plain(lastName);
    if (!cleanCode) {
      return { ok: false, field: "code", reason: "Enter your pickup hold code (for example, RX-504K)." };
    }
    if (!cleanLast) {
      return { ok: false, field: "lastName", reason: "Enter the last name on the pickup hold." };
    }
    const record = this.findExact(cleanCode, cleanLast);
    if (!record) {
      return {
        ok: false,
        field: "code",
        reason: "No pickup hold matched that code and last name. Check both values and try again.",
      };
    }
    return {
      ok: true,
      hold: this.formatPublicRecord(record),
    };
  }

  checkCancelHold(code, lastName) {
    const found = this.lookUpHold(code, lastName);
    if (!found.ok) {
      return found;
    }
    if (found.hold.status === "cancelled") {
      return {
        ok: false,
        field: "code",
        reason: `Pickup hold ${found.hold.code} is already cancelled.`,
      };
    }
    return found;
  }

  cancelHold(code, lastName) {
    const check = this.checkCancelHold(code, lastName);
    if (!check.ok) {
      return check;
    }
    const record = this.findExact(code, lastName);
    record.status = "cancelled";
    record.cancelledAt = ApothecaryData.todayIso();
    this.save();
    return {
      ok: true,
      hold: this.formatPublicRecord(record),
      note: `Pickup hold ${record.code} cancelled with no fee and stock released.`,
    };
  }

  formatPublicRecord(record) {
    const med = ApothecaryData.medById(record.medicationId);
    return {
      code: record.code,
      status: record.status,
      medicationId: record.medicationId,
      medicationName: med ? med.name : record.medicationId,
      brandName: med ? med.brandName : "",
      packSize: med ? med.packSize : "",
      requiresRx: med ? med.requiresRx : false,
      formulation: record.formulation,
      quantity: record.quantity,
      totalCents: record.totalCents,
      total: ApothecaryData.formatMoney(record.totalCents),
      pickupDate: record.pickupDate,
      formattedDate: ApothecaryData.formatDate(record.pickupDate),
      pickupWindow: record.pickupWindow,
      customerName: `${record.firstName} ${record.lastName}`,
      phone: record.phone,
      note: record.note,
      cancelledAt: record.cancelledAt,
    };
  }
}
