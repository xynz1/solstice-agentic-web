import { ClinicData } from "./clinic-data.js";
import { ClinicRules } from "./clinic-rules.js";

/**
 * Stores clinic appointments in browser localStorage (falling back to in-memory storage
 * when localStorage is unavailable, such as in Node or bridge contexts).
 * Never exposes other patients' records except via exact confirmation code + last name match.
 */
export class AppointmentBook {
  static STORAGE_KEY = "solstice_clinic_appointments_v1";

  constructor(useStorage = true) {
    this.useStorage = useStorage && AppointmentBook.hasStorage();
    this.records = this.load();
  }

  static hasStorage() {
    try {
      return typeof localStorage !== "undefined" && localStorage !== null;
    } catch {
      return false;
    }
  }

  static seededRecords(todayIso = ClinicData.todayIso()) {
    // Two seeded demo bookings for testing Lookup & Cancel, plus a few occupied slots.
    const freeCancelDate = AppointmentBook.shiftToOpenDay(todayIso, 10);
    const lateCancelDate = AppointmentBook.shiftToOpenDay(todayIso, 1);
    const busyDate = AppointmentBook.shiftToOpenDay(todayIso, 3);
    return [
      {
        code: "SC-482M",
        clinicianId: "dr-maya-chen",
        date: freeCancelDate,
        time: "10:00",
        billingMode: "insured",
        addons: ["preventive-lab-panel"],
        totalCents: 4000,
        firstName: "Claire",
        lastName: "Nolan",
        email: "claire.nolan@example.invalid",
        phone: "555-0142",
        reasonForVisit: "Annual wellness check and blood panel",
        status: "confirmed",
        cancelledAt: null,
        cancellationFeeCents: null,
      },
      {
        code: "SC-917R",
        clinicianId: "dr-amara-okafor",
        date: lateCancelDate,
        time: "13:30",
        billingMode: "self-pay",
        addons: [],
        totalCents: 12500,
        firstName: "Devon",
        lastName: "Patel",
        email: "devon.patel@example.invalid",
        phone: "555-0198",
        reasonForVisit: "Runner knee mobility evaluation",
        status: "confirmed",
        cancelledAt: null,
        cancellationFeeCents: null,
      },
      {
        code: "SC-205K",
        clinicianId: "dr-tomas-rivera",
        date: busyDate,
        time: "08:30",
        billingMode: "insured",
        addons: [],
        totalCents: 2000,
        firstName: "Mateo",
        lastName: "Vega",
        email: "mateo.vega@example.invalid",
        phone: "555-0115",
        reasonForVisit: "School physical",
        status: "confirmed",
        cancelledAt: null,
        cancellationFeeCents: null,
      },
      {
        code: "SC-631D",
        clinicianId: "pa-hannah-lind",
        date: busyDate,
        time: "11:30",
        billingMode: "self-pay",
        addons: ["rapid-respiratory-swab"],
        totalCents: 10000,
        firstName: "Sora",
        lastName: "Kato",
        email: "sora.kato@example.invalid",
        phone: "555-0174",
        reasonForVisit: "Rapid flu test and preventive consult",
        status: "confirmed",
        cancelledAt: null,
        cancellationFeeCents: null,
      },
    ];
  }

  static shiftToOpenDay(todayIso, offsetDays) {
    let candidate = ClinicData.addDays(todayIso, offsetDays);
    if (ClinicData.weekdayIndex(candidate) === 0) {
      candidate = ClinicData.addDays(candidate, 1);
    }
    return candidate;
  }

  load() {
    if (this.useStorage) {
      try {
        const raw = localStorage.getItem(AppointmentBook.STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed) && parsed.length) {
            return parsed;
          }
        }
      } catch {
        // Fall back to fresh seeded records if storage is corrupted.
      }
    }
    const seeded = AppointmentBook.seededRecords();
    this.save(seeded);
    return seeded;
  }

  save(records = this.records) {
    if (!this.useStorage) {
      return;
    }
    try {
      localStorage.setItem(AppointmentBook.STORAGE_KEY, JSON.stringify(records));
    } catch {
      // Ignore quota errors in restricted browsing modes.
    }
  }

  isSlotTaken(clinicianId, dateIso, time) {
    return this.records.some(
      (r) => r.status === "confirmed" && r.clinicianId === clinicianId && r.date === dateIso && r.time === time
    );
  }

  availableSlots(dateIso, specialtyFilter = null, languageFilter = null, clinicianIdFilter = null) {
    const todayIso = ClinicData.todayIso();
    const dateCheck = ClinicRules.validateDate(dateIso, todayIso);
    if (!dateCheck.ok) {
      return dateCheck;
    }
    const specQuery = ClinicData.plain(specialtyFilter).toLowerCase();
    const langQuery = ClinicData.plain(languageFilter).toLowerCase();
    const clinicians = ClinicData.CLINICIANS.filter((c) => {
      if (clinicianIdFilter && c.id !== clinicianIdFilter) {
        return false;
      }
      if (specQuery && !c.specialty.toLowerCase().includes(specQuery)) {
        return false;
      }
      if (langQuery && !c.languages.some((l) => l.toLowerCase().includes(langQuery))) {
        return false;
      }
      return true;
    });

    const results = clinicians.map((c) => {
      const openTimes = ClinicData.TIME_SLOTS.filter((t) => !this.isSlotTaken(c.id, dateIso, t));
      return {
        clinicianId: c.id,
        clinicianName: c.name,
        specialty: c.specialty,
        suite: c.suite,
        stepFree: c.stepFree,
        languages: c.languages.slice(),
        insuredCopay: ClinicData.formatMoney(c.copayCents),
        selfPayRate: ClinicData.formatMoney(c.selfPayCents),
        openTimes,
      };
    });

    return {
      ok: true,
      date: dateIso,
      formattedDate: dateCheck.formattedDate,
      clinicians: results,
      totalOpenSlots: results.reduce((sum, item) => sum + item.openTimes.length, 0),
    };
  }

  quoteVisit(args) {
    const todayIso = ClinicData.todayIso();
    const dateCheck = ClinicRules.validateDate(args.date, todayIso);
    if (!dateCheck.ok) {
      return dateCheck;
    }
    if (!ClinicData.TIME_SLOTS.includes(args.time)) {
      return {
        ok: false,
        field: "time",
        reason: `Choose an open clinic slot: ${ClinicData.TIME_SLOTS.join(", ")}.`,
      };
    }
    const pricing = ClinicRules.priceVisit(args.clinicianId, args.billingMode, args.addons || []);
    if (!pricing.ok) {
      return pricing;
    }
    if (this.isSlotTaken(args.clinicianId, args.date, args.time)) {
      return {
        ok: false,
        field: "time",
        reason: `${pricing.clinician.name} is already booked at ${args.time} on ${dateCheck.formattedDate}. Please pick another time.`,
      };
    }
    const cancellation = ClinicRules.cancellationFee(args.date, todayIso);
    return {
      ok: true,
      date: args.date,
      formattedDate: dateCheck.formattedDate,
      time: args.time,
      ...pricing,
      cancellation,
    };
  }

  checkBooking(args) {
    const quote = this.quoteVisit(args);
    if (!quote.ok) {
      return quote;
    }
    const patientCheck = ClinicRules.validatePatient(args);
    if (!patientCheck.ok) {
      return patientCheck;
    }
    return {
      ok: true,
      visit: quote,
      patient: patientCheck.patient,
    };
  }

  generateCode() {
    const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    for (let tries = 0; tries < 50; tries += 1) {
      let suffix = "";
      for (let i = 0; i < 4; i += 1) {
        suffix += alphabet[Math.floor(Math.random() * alphabet.length)];
      }
      const code = `SC-${suffix}`;
      if (!this.records.some((r) => r.code === code)) {
        return code;
      }
    }
    return `SC-${Date.now().toString(36).slice(-4).toUpperCase()}`;
  }

  book(args) {
    const check = this.checkBooking(args);
    if (!check.ok) {
      return check;
    }
    const code = this.generateCode();
    const record = {
      code,
      clinicianId: check.visit.clinician.id,
      date: check.visit.date,
      time: check.visit.time,
      billingMode: check.visit.billingMode,
      addons: check.visit.addons.map((a) => a.id),
      totalCents: check.visit.totalCents,
      firstName: check.patient.firstName,
      lastName: check.patient.lastName,
      email: check.patient.email,
      phone: check.patient.phone,
      reasonForVisit: check.patient.reasonForVisit,
      status: "confirmed",
      cancelledAt: null,
      cancellationFeeCents: null,
    };
    this.records.push(record);
    this.save();
    return {
      ok: true,
      appointment: this.formatPublicRecord(record),
      cancellation: check.visit.cancellation,
    };
  }

  findExact(code, lastName) {
    const cleanCode = ClinicData.plain(code).toUpperCase();
    const cleanLast = ClinicData.plain(lastName).toLowerCase();
    if (!cleanCode || !cleanLast) {
      return null;
    }
    return this.records.find(
      (r) => r.code.toUpperCase() === cleanCode && r.lastName.toLowerCase() === cleanLast
    ) || null;
  }

  lookUp(code, lastName) {
    const cleanCode = ClinicData.plain(code);
    const cleanLast = ClinicData.plain(lastName);
    if (!cleanCode) {
      return { ok: false, field: "code", reason: "Enter your appointment confirmation code (for example, SC-482M)." };
    }
    if (!cleanLast) {
      return { ok: false, field: "lastName", reason: "Enter the patient's last name on the appointment." };
    }
    const record = this.findExact(cleanCode, cleanLast);
    if (!record) {
      return {
        ok: false,
        field: "code",
        reason: "No appointment matched that confirmation code and last name. Check both values and try again.",
      };
    }
    const todayIso = ClinicData.todayIso();
    const cancellation = record.status === "cancelled"
      ? {
          feeCents: record.cancellationFeeCents || 0,
          fee: ClinicData.formatMoney(record.cancellationFeeCents || 0),
          rule: "This appointment is already cancelled.",
        }
      : ClinicRules.cancellationFee(record.date, todayIso);
    return {
      ok: true,
      appointment: this.formatPublicRecord(record),
      cancellation,
    };
  }

  checkCancel(code, lastName, expectedFeeCents) {
    const found = this.lookUp(code, lastName);
    if (!found.ok) {
      return found;
    }
    if (found.appointment.status === "cancelled") {
      return {
        ok: false,
        field: "code",
        reason: `Appointment ${found.appointment.code} is already cancelled.`,
      };
    }
    if (expectedFeeCents !== undefined && expectedFeeCents !== found.cancellation.feeCents) {
      return {
        ok: false,
        field: "expectedFeeCents",
        reason: `Today's cancellation fee is ${found.cancellation.fee} (${found.cancellation.feeCents} cents), which differs from the expected fee provided. Please look up the appointment again.`,
      };
    }
    return found;
  }

  cancel(code, lastName, expectedFeeCents) {
    const check = this.checkCancel(code, lastName, expectedFeeCents);
    if (!check.ok) {
      return check;
    }
    const record = this.findExact(code, lastName);
    record.status = "cancelled";
    record.cancelledAt = ClinicData.todayIso();
    record.cancellationFeeCents = check.cancellation.feeCents;
    this.save();
    return {
      ok: true,
      appointment: this.formatPublicRecord(record),
      cancellation: check.cancellation,
      note: check.cancellation.feeCents > 0
        ? `Appointment ${record.code} cancelled. A ${check.cancellation.fee} late cancellation desk fee applies.`
        : `Appointment ${record.code} cancelled with no fee.`,
    };
  }

  formatPublicRecord(record) {
    const clinician = ClinicData.clinicianById(record.clinicianId);
    const addonNames = (record.addons || [])
      .map((id) => ClinicData.addonById(id)?.name || id);
    return {
      code: record.code,
      status: record.status,
      clinicianId: record.clinicianId,
      clinicianName: clinician ? clinician.name : record.clinicianId,
      specialty: clinician ? clinician.specialty : "",
      suite: clinician ? clinician.suite : "",
      date: record.date,
      formattedDate: ClinicData.formatDate(record.date),
      time: record.time,
      billingMode: record.billingMode,
      addons: addonNames,
      totalCents: record.totalCents,
      total: ClinicData.formatMoney(record.totalCents),
      patientName: `${record.firstName} ${record.lastName}`,
      email: record.email,
      phone: record.phone,
      reasonForVisit: record.reasonForVisit,
      cancelledAt: record.cancelledAt,
      cancellationFee: record.cancellationFeeCents !== null
        ? ClinicData.formatMoney(record.cancellationFeeCents)
        : null,
    };
  }
}
