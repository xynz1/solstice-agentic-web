/**
 * Static catalog and date/money helpers for Solstice Field Clinic.
 * All business pricing, scheduling windows, and clinician records live here.
 */
export class ClinicData {
  static CLINICIANS = [
    {
      id: "dr-maya-chen",
      name: "Dr. Maya Chen, MD",
      specialty: "Family Medicine",
      suite: "Suite 101",
      stepFree: true,
      languages: ["English", "Mandarin"],
      copayCents: 2500,
      selfPayCents: 11000,
      acceptingNewPatients: true,
      services: ["Primary care", "Same-day sick visits", "Annual wellness", "Rx renewals"],
      summary: "Board-certified family physician focused on longitudinal primary care, chronic condition management, and rapid same-day acute visits.",
    },
    {
      id: "dr-tomas-rivera",
      name: "Dr. Tomas Rivera, MD",
      specialty: "Pediatrics",
      suite: "Suite 104",
      stepFree: true,
      languages: ["English", "Spanish"],
      copayCents: 2000,
      selfPayCents: 9500,
      acceptingNewPatients: true,
      services: ["Well-child exams (ages 0–17)", "School & sports physicals", "Immunizations", "Pediatric acute care"],
      summary: "Community pediatrician providing bilingual family-centered care for infants, children, and adolescents through age 17.",
    },
    {
      id: "dr-amara-okafor",
      name: "Dr. Amara Okafor, DPT",
      specialty: "Sports & Rehab",
      suite: "Suite 108",
      stepFree: true,
      languages: ["English", "French"],
      copayCents: 3000,
      selfPayCents: 12500,
      acceptingNewPatients: true,
      services: ["Injury assessment", "Joint mobility & PT intake", "Post-op rehab planning", "Ergonomic recovery"],
      summary: "Doctor of Physical Therapy with a wide step-free treatment bay and transfer lift for musculoskeletal injury and mobility rehab.",
    },
    {
      id: "pa-hannah-lind",
      name: "Hannah Lind, PA-C",
      specialty: "Preventive Lab",
      suite: "Suite 102",
      stepFree: true,
      languages: ["English", "Swedish"],
      copayCents: 1500,
      selfPayCents: 7500,
      acceptingNewPatients: true,
      services: ["Comprehensive blood panels", "Lipid & A1C screening", "Rapid strep/flu swabs", "Travel vaccines"],
      summary: "Physician assistant leading preventive diagnostics, lab draw consultations, rapid infectious disease swabs, and adult immunizations.",
    },
  ];

  static VISIT_ADDONS = [
    {
      id: "extended-consult",
      name: "Extended 45-min Consultation",
      copayCents: 1000,
      selfPayCents: 3500,
      note: "Adds 20 extra minutes for multi-issue care plans.",
    },
    {
      id: "preventive-lab-panel",
      name: "Preventive Blood Panel (CBC + CMP + Lipid)",
      copayCents: 1500,
      selfPayCents: 4500,
      note: "On-site draw with next-day clinician review.",
    },
    {
      id: "rapid-respiratory-swab",
      name: "Rapid Strep / Flu / COVID Swab",
      copayCents: 1000,
      selfPayCents: 2500,
      note: "15-minute point-of-care result during visit.",
    },
  ];

  static BILLING_MODES = ["insured", "self-pay"];

  static TIME_SLOTS = ["08:30", "10:00", "11:30", "13:30", "15:00", "16:30"];

  static MAX_DAYS_AHEAD = 90;

  static LATE_CANCEL_FEE_CENTS = 2500;

  static clinicianById(id) {
    return ClinicData.CLINICIANS.find((c) => c.id === id) || null;
  }

  static addonById(id) {
    return ClinicData.VISIT_ADDONS.find((a) => a.id === id) || null;
  }

  static formatMoney(cents) {
    return `$${(cents / 100).toFixed(2)}`;
  }

  static todayIso(now = new Date()) {
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, "0");
    const d = String(now.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  static parseIso(iso) {
    if (typeof iso !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) {
      return null;
    }
    const [y, m, d] = iso.split("-").map(Number);
    const date = new Date(Date.UTC(y, m - 1, d));
    if (date.getUTCFullYear() !== y || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) {
      return null;
    }
    return date;
  }

  static addDays(iso, days) {
    const date = ClinicData.parseIso(iso);
    if (!date) {
      return null;
    }
    date.setUTCDate(date.getUTCDate() + days);
    const y = date.getUTCFullYear();
    const m = String(date.getUTCMonth() + 1).padStart(2, "0");
    const d = String(date.getUTCDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  static daysBetween(fromIso, toIso) {
    const a = ClinicData.parseIso(fromIso);
    const b = ClinicData.parseIso(toIso);
    if (!a || !b) {
      return null;
    }
    return Math.round((b.getTime() - a.getTime()) / 86400000);
  }

  static formatDate(iso) {
    const date = ClinicData.parseIso(iso);
    if (!date) {
      return String(iso || "");
    }
    return new Intl.DateTimeFormat("en-US", {
      weekday: "short",
      month: "short",
      day: "numeric",
      year: "numeric",
      timeZone: "UTC",
    }).format(date);
  }

  static weekdayIndex(iso) {
    const date = ClinicData.parseIso(iso);
    return date ? date.getUTCDay() : -1;
  }

  static nextBookableDate(fromIso) {
    for (let offset = 1; offset <= 7; offset += 1) {
      const candidate = ClinicData.addDays(fromIso, offset);
      if (ClinicData.weekdayIndex(candidate) !== 0) {
        return candidate;
      }
    }
    return ClinicData.addDays(fromIso, 1);
  }

  static plain(text) {
    return String(text || "").replace(/\s+/g, " ").trim();
  }
}
