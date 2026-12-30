/**
 * Static formulary catalog and date/money helpers for Solstice Apothecary.
 * Contains 10 common OTC and generic prescription medications with live stock baselines.
 */
export class ApothecaryData {
  static MEDICATIONS = [
    {
      id: "amoxicillin-500",
      name: "Amoxicillin 500 mg",
      packSize: "21 capsules",
      category: "Antibiotic",
      requiresRx: true,
      brandName: "Amoxil",
      genericCents: 1200,
      brandCents: 3800,
      baseStock: 24,
      notes: "Common beta-lactam antibiotic; valid clinician prescription required at pickup.",
    },
    {
      id: "azithromycin-250",
      name: "Azithromycin 250 mg (Z-Pak)",
      packSize: "6 tablets",
      category: "Antibiotic",
      requiresRx: true,
      brandName: "Zithromax",
      genericCents: 1400,
      brandCents: 4600,
      baseStock: 16,
      notes: "5-day macrolide course; valid clinician prescription required at pickup.",
    },
    {
      id: "albuterol-hfa",
      name: "Albuterol HFA Inhaler 90 mcg",
      packSize: "200 actuations",
      category: "Respiratory",
      requiresRx: true,
      brandName: "ProAir HFA",
      genericCents: 3400,
      brandCents: 7800,
      baseStock: 9,
      notes: "Quick-relief bronchodilator; valid clinician prescription required at pickup.",
    },
    {
      id: "metformin-500",
      name: "Metformin ER 500 mg",
      packSize: "60 extended-release tabs",
      category: "Metabolic",
      requiresRx: true,
      brandName: "Glucophage XR",
      genericCents: 1000,
      brandCents: 4400,
      baseStock: 27,
      notes: "Maintenance metabolic therapy; valid clinician prescription required at pickup.",
    },
    {
      id: "ibuprofen-400",
      name: "Ibuprofen 400 mg",
      packSize: "30 tablets",
      category: "Pain & Fever",
      requiresRx: false,
      brandName: "Advil",
      genericCents: 750,
      brandCents: 1450,
      baseStock: 42,
      notes: "OTC anti-inflammatory and pain reliever; take with food.",
    },
    {
      id: "acetaminophen-500",
      name: "Acetaminophen 500 mg",
      packSize: "50 caplets",
      category: "Pain & Fever",
      requiresRx: false,
      brandName: "Tylenol",
      genericCents: 650,
      brandCents: 1300,
      baseStock: 38,
      notes: "OTC extra-strength fever reducer and analgesic; aspirin-free.",
    },
    {
      id: "cetirizine-10",
      name: "Cetirizine 10 mg",
      packSize: "30 tablets",
      category: "Allergy",
      requiresRx: false,
      brandName: "Zyrtec",
      genericCents: 900,
      brandCents: 2400,
      baseStock: 31,
      notes: "OTC 24-hour non-drowsy antihistamine for seasonal allergy relief.",
    },
    {
      id: "fluticasone-spray",
      name: "Fluticasone Nasal Spray 50 mcg",
      packSize: "120 metered sprays",
      category: "Allergy",
      requiresRx: false,
      brandName: "Flonase",
      genericCents: 1600,
      brandCents: 2900,
      baseStock: 18,
      notes: "OTC daily corticosteroid nasal spray for congestion and sinus allergy.",
    },
    {
      id: "omeprazole-20",
      name: "Omeprazole 20 mg DR",
      packSize: "28 delayed-release caps",
      category: "Digestive",
      requiresRx: false,
      brandName: "Prilosec OTC",
      genericCents: 1350,
      brandCents: 2600,
      baseStock: 22,
      notes: "OTC 14-day proton pump inhibitor course for frequent heartburn.",
    },
    {
      id: "vitamin-d3-2000",
      name: "Vitamin D3 2000 IU",
      packSize: "90 softgels",
      category: "Preventive Wellness",
      requiresRx: false,
      brandName: "Nature Made D3",
      genericCents: 1100,
      brandCents: 1850,
      baseStock: 35,
      notes: "OTC daily vitamin D3 supplement for bone and immune support.",
    },
  ];

  static FORMULATIONS = ["generic", "brand"];

  static PICKUP_WINDOWS = ["09:00-11:00", "11:00-13:00", "14:00-16:00", "16:00-18:00"];

  static MAX_DAYS_AHEAD = 90;

  static MAX_QTY_PER_HOLD = 3;

  static medById(id) {
    return ApothecaryData.MEDICATIONS.find((m) => m.id === id) || null;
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
    const date = ApothecaryData.parseIso(iso);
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
    const a = ApothecaryData.parseIso(fromIso);
    const b = ApothecaryData.parseIso(toIso);
    if (!a || !b) {
      return null;
    }
    return Math.round((b.getTime() - a.getTime()) / 86400000);
  }

  static formatDate(iso) {
    const date = ApothecaryData.parseIso(iso);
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
    const date = ApothecaryData.parseIso(iso);
    return date ? date.getUTCDay() : -1;
  }

  static nextOpenDate(fromIso) {
    for (let offset = 1; offset <= 7; offset += 1) {
      const candidate = ApothecaryData.addDays(fromIso, offset);
      if (ApothecaryData.weekdayIndex(candidate) !== 0) {
        return candidate;
      }
    }
    return ApothecaryData.addDays(fromIso, 1);
  }

  static plain(text) {
    return String(text || "").replace(/\s+/g, " ").trim();
  }
}
