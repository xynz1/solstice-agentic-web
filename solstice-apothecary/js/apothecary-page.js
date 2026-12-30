import { ApothecaryData } from "./apothecary-data.js";
import { HoldBook } from "./hold-book.js";

/**
 * Interactive controller for Solstice Apothecary's home page.
 * Both manual UI forms/buttons and registered site actions share these methods.
 */
export class ApothecaryPage {
  constructor(doc = document) {
    this.doc = doc;
    this.book = new HoldBook(true);
    this.latestHold = null;
    this.managedHold = null;
    this.draft = {
      medicationId: ApothecaryData.MEDICATIONS[4].id, // Ibuprofen 400 mg default
      formulation: "generic",
      quantity: 1,
      pickupDate: ApothecaryData.nextOpenDate(ApothecaryData.todayIso()),
      pickupWindow: ApothecaryData.PICKUP_WINDOWS[0],
    };
  }

  static siteState(book = new HoldBook(false)) {
    const today = ApothecaryData.todayIso();
    const lastPickup = ApothecaryData.addDays(today, ApothecaryData.MAX_DAYS_AHEAD);
    return {
      pharmacyName: "Solstice Apothecary",
      today: {
        iso: today,
        formatted: ApothecaryData.formatDate(today),
      },
      pickupSchedule: {
        firstDate: today,
        firstFormatted: ApothecaryData.formatDate(today),
        lastDate: lastPickup,
        lastFormatted: ApothecaryData.formatDate(lastPickup),
        closedDays: ["Sunday"],
        windows: ApothecaryData.PICKUP_WINDOWS.slice(),
        holdDurationHours: 48,
      },
      maxQuantityPerHold: ApothecaryData.MAX_QTY_PER_HOLD,
      formulations: ApothecaryData.FORMULATIONS.slice(),
      formulary: book.formularyWithStock(),
    };
  }

  static factsIn(doc) {
    const readText = (id) => {
      const el = doc.querySelector(`#${id}`);
      return el ? ApothecaryData.plain(el.textContent) : "";
    };
    const clinicLink = doc.querySelector("#partner-clinic-link");
    const policiesLink = doc.querySelector("#policies-nav-link");
    return {
      hours: readText("pharmacy-hours-fact"),
      address: readText("pharmacy-address-fact"),
      phone: readText("pharmacy-phone-fact"),
      safetyNotice: readText("pharmacy-safety-fact"),
      paymentNotice: readText("pharmacy-payment-fact"),
      partnerClinic: {
        name: "Solstice Field Clinic",
        note: readText("partner-clinic-fact"),
        href: clinicLink ? clinicLink.href : "https://solstice-clinic.vipexcel2027.workers.dev/",
      },
      policiesHref: policiesLink ? policiesLink.href : "./policies.html",
    };
  }

  init() {
    this.renderFormulary();
    this.populateControls();
    this.bindEvents();
    this.syncDraftToForm();
    this.updateLiveQuote();
  }

  renderFormulary(query = "", category = "", rxFilter = "all") {
    const tbody = this.doc.querySelector("#formulary-body");
    if (!tbody) {
      return;
    }
    const res = this.book.searchMedications({ query, category, rxFilter });
    tbody.textContent = "";
    if (!res.medications.length) {
      const tr = this.doc.createElement("tr");
      const td = this.doc.createElement("td");
      td.colSpan = 6;
      td.textContent = "No medications match your filter. Clear a filter to see all 10 formulary items.";
      tr.append(td);
      tbody.append(tr);
      return;
    }

    for (const med of res.medications) {
      const tr = this.doc.createElement("tr");

      const tdName = this.doc.createElement("td");
      const strong = this.doc.createElement("strong");
      strong.textContent = med.name;
      const pack = this.doc.createElement("div");
      pack.className = "table-sub";
      pack.textContent = `${med.packSize} · Brand: ${med.brandName}`;
      tdName.append(strong, pack);

      const tdCat = this.doc.createElement("td");
      const catBadge = this.doc.createElement("span");
      catBadge.className = med.requiresRx ? "badge badge-amber" : "badge badge-emerald";
      catBadge.textContent = med.requiresRx ? `Rx · ${med.category}` : `OTC · ${med.category}`;
      tdCat.append(catBadge);

      const tdStock = this.doc.createElement("td");
      tdStock.textContent = `${med.inStock} in stock`;

      const tdGen = this.doc.createElement("td");
      const genStrong = this.doc.createElement("strong");
      genStrong.textContent = med.genericPrice;
      tdGen.append(genStrong);

      const tdBrand = this.doc.createElement("td");
      tdBrand.textContent = med.brandPrice;

      const tdAct = this.doc.createElement("td");
      const btn = this.doc.createElement("button");
      btn.type = "button";
      btn.className = "btn btn-outline btn-sm";
      btn.textContent = "Hold for Pickup";
      btn.addEventListener("click", () => {
        this.draft.medicationId = med.id;
        this.syncDraftToForm();
        this.updateLiveQuote();
        const section = this.doc.querySelector("#hold-section");
        if (section && typeof section.scrollIntoView === "function") {
          section.scrollIntoView({ behavior: "smooth" });
        }
      });
      tdAct.append(btn);

      tr.append(tdName, tdCat, tdStock, tdGen, tdBrand, tdAct);
      tbody.append(tr);
    }
  }

  populateControls() {
    const medSelect = this.doc.querySelector("#hold-medication");
    if (medSelect) {
      medSelect.textContent = "";
      for (const m of ApothecaryData.MEDICATIONS) {
        const opt = this.doc.createElement("option");
        opt.value = m.id;
        opt.textContent = `${m.name} (${m.requiresRx ? "Rx" : "OTC"} · ${ApothecaryData.formatMoney(m.genericCents)} generic / ${ApothecaryData.formatMoney(m.brandCents)} brand)`;
        medSelect.append(opt);
      }
    }

    const windowSelect = this.doc.querySelector("#hold-window");
    if (windowSelect) {
      windowSelect.textContent = "";
      for (const w of ApothecaryData.PICKUP_WINDOWS) {
        const opt = this.doc.createElement("option");
        opt.value = w;
        opt.textContent = w;
        windowSelect.append(opt);
      }
    }

    const dateInput = this.doc.querySelector("#hold-date");
    if (dateInput) {
      const today = ApothecaryData.todayIso();
      dateInput.min = today;
      dateInput.max = ApothecaryData.addDays(today, ApothecaryData.MAX_DAYS_AHEAD);
      dateInput.value = this.draft.pickupDate;
    }
  }

  bindEvents() {
    const qInput = this.doc.querySelector("#formulary-query");
    const catSelect = this.doc.querySelector("#formulary-category");
    const rxSelect = this.doc.querySelector("#formulary-rx");
    const applyFilter = () => {
      this.renderFormulary(
        qInput ? qInput.value : "",
        catSelect ? catSelect.value : "",
        rxSelect ? rxSelect.value : "all"
      );
    };
    qInput?.addEventListener("input", applyFilter);
    catSelect?.addEventListener("change", applyFilter);
    rxSelect?.addEventListener("change", applyFilter);

    for (const sel of ["#hold-medication", "#hold-formulation", "#hold-quantity", "#hold-date", "#hold-window"]) {
      this.doc.querySelector(sel)?.addEventListener("change", () => this.onDraftControlChange());
    }

    const holdForm = this.doc.querySelector("#hold-form");
    holdForm?.addEventListener("submit", (event) => {
      event.preventDefault();
      this.onDraftControlChange();
      const args = {
        ...this.draft,
        firstName: this.doc.querySelector("#customer-first-name")?.value || "",
        lastName: this.doc.querySelector("#customer-last-name")?.value || "",
        phone: this.doc.querySelector("#customer-phone")?.value || "",
        note: this.doc.querySelector("#customer-note")?.value || "",
      };
      const res = this.placeHold(args);
      if (!res.ok) {
        this.showMessage("#hold-error", res.reason);
      } else {
        this.showMessage("#hold-error", "");
        holdForm.reset();
        this.syncDraftToForm();
        this.updateLiveQuote();
      }
    });

    const lookupForm = this.doc.querySelector("#hold-lookup-form");
    lookupForm?.addEventListener("submit", (event) => {
      event.preventDefault();
      const code = this.doc.querySelector("#hold-lookup-code")?.value || "";
      const lastName = this.doc.querySelector("#hold-lookup-last-name")?.value || "";
      const res = this.lookUpHold(code, lastName);
      if (!res.ok) {
        this.showMessage("#hold-lookup-error", res.reason);
        this.renderManagedHold(null);
      } else {
        this.showMessage("#hold-lookup-error", "");
        this.managedHold = res;
        this.renderManagedHold(res);
      }
    });
  }

  onDraftControlChange() {
    this.draft = {
      medicationId: this.doc.querySelector("#hold-medication")?.value || this.draft.medicationId,
      formulation: this.doc.querySelector("#hold-formulation")?.value || this.draft.formulation,
      quantity: Number(this.doc.querySelector("#hold-quantity")?.value || this.draft.quantity),
      pickupDate: this.doc.querySelector("#hold-date")?.value || this.draft.pickupDate,
      pickupWindow: this.doc.querySelector("#hold-window")?.value || this.draft.pickupWindow,
    };
    this.updateLiveQuote();
  }

  syncDraftToForm() {
    const setVal = (sel, val) => {
      const el = this.doc.querySelector(sel);
      if (el) {
        el.value = String(val);
      }
    };
    setVal("#hold-medication", this.draft.medicationId);
    setVal("#hold-formulation", this.draft.formulation);
    setVal("#hold-quantity", this.draft.quantity);
    setVal("#hold-date", this.draft.pickupDate);
    setVal("#hold-window", this.draft.pickupWindow);
  }

  updateLiveQuote() {
    const box = this.doc.querySelector("#hold-quote-summary");
    if (!box) {
      return;
    }
    const quote = this.book.quoteMedication(this.draft);
    box.textContent = "";
    if (!quote.ok) {
      const p = this.doc.createElement("p");
      p.className = "quote-warning";
      p.textContent = quote.reason;
      box.append(p);
      return;
    }
    const h3 = this.doc.createElement("h3");
    h3.textContent = `Counter Pickup Estimate — ${quote.total}`;
    const p1 = this.doc.createElement("p");
    p1.textContent = `${quote.quantity} × ${quote.medication.name} (${quote.formulation === "brand" ? `Brand: ${quote.medication.brandName}` : "Generic"}, ${quote.unitPrice} each). ${quote.medication.inStock} pack(s) currently in stock.`;
    const p2 = this.doc.createElement("p");
    p2.className = "quote-note";
    p2.textContent = `${quote.rxNotice} ${quote.paymentNote}`;
    box.append(h3, p1, p2);
  }

  showMessage(selector, text) {
    const el = this.doc.querySelector(selector);
    if (el) {
      el.textContent = text || "";
      el.hidden = !text;
    }
  }

  renderLatestHold(res) {
    const panel = this.doc.querySelector("#hold-confirmation");
    if (!panel) {
      return;
    }
    if (!res || !res.ok) {
      panel.hidden = true;
      panel.textContent = "";
      return;
    }
    const h = res.hold;
    panel.hidden = false;
    panel.textContent = "";
    const h3 = this.doc.createElement("h3");
    h3.textContent = `Pickup Hold Reserved — ${h.code}`;
    const p1 = this.doc.createElement("p");
    p1.textContent = `${h.quantity} × ${h.medicationName} (${h.formulation}, ${h.total}) held for ${h.formattedDate}, ${h.pickupWindow}.`;
    const p2 = this.doc.createElement("p");
    p2.className = "small-muted";
    p2.textContent = `Customer: ${h.customerName}. Save hold code ${h.code} to look up or cancel anytime with no fee.`;
    panel.append(h3, p1, p2);
  }

  renderManagedHold(res) {
    const panel = this.doc.querySelector("#hold-lookup-result");
    if (!panel) {
      return;
    }
    if (!res || !res.ok) {
      panel.hidden = true;
      panel.textContent = "";
      return;
    }
    const h = res.hold;
    panel.hidden = false;
    panel.textContent = "";
    const h3 = this.doc.createElement("h3");
    h3.textContent = `${h.code} — ${h.status === "cancelled" ? "Cancelled" : "Active Hold"}`;
    const dl = this.doc.createElement("dl");
    dl.className = "manage-details";
    const rows = [
      ["Medication", `${h.medicationName} (${h.packSize})`],
      ["Formulation & Qty", `${h.formulation} × ${h.quantity} (${h.requiresRx ? "Rx required at counter" : "OTC"})`],
      ["Counter Total", `${h.total} (paid at pickup)`],
      ["Pickup Window", `${h.formattedDate}, ${h.pickupWindow}`],
      ["Customer", h.customerName],
    ];
    for (const [k, v] of rows) {
      const dt = this.doc.createElement("dt");
      dt.textContent = k;
      const dd = this.doc.createElement("dd");
      dd.textContent = v;
      dl.append(dt, dd);
    }
    panel.append(h3, dl);

    if (h.status === "held") {
      const btn = this.doc.createElement("button");
      btn.type = "button";
      btn.className = "btn btn-danger";
      btn.textContent = "Cancel Pickup Hold ($0.00 fee)";
      btn.addEventListener("click", () => {
        const lastName = h.customerName.split(" ").slice(-1)[0];
        const out = this.cancelHold(h.code, lastName);
        if (!out.ok) {
          this.showMessage("#hold-lookup-error", out.reason);
        }
      });
      panel.append(btn);
    }
  }

  refreshFormularyFromUi() {
    const q = this.doc.querySelector("#formulary-query")?.value || "";
    const cat = this.doc.querySelector("#formulary-category")?.value || "";
    const rx = this.doc.querySelector("#formulary-rx")?.value || "all";
    this.renderFormulary(q, cat, rx);
  }

  // ---- Shared Site Action Methods ----

  readState() {
    return Object.assign(ApothecaryPage.siteState(this.book), {
      pageFacts: ApothecaryPage.factsIn(this.doc),
      latestHoldInTab: this.latestHold ? { ...this.latestHold.hold } : null,
      managedHoldShown: this.managedHold ? { ...this.managedHold.hold } : null,
    });
  }

  searchMedications(args) {
    return this.book.searchMedications(args || {});
  }

  quoteMedication(args) {
    return this.book.quoteMedication(args);
  }

  lookUpHold(code, lastName) {
    return this.book.lookUpHold(code, lastName);
  }

  checkHold(args) {
    return this.book.checkHold(args);
  }

  placeHold(args) {
    const res = this.book.placeHold(args);
    if (!res.ok) {
      return res;
    }
    this.latestHold = res;
    this.showMessage("#hold-error", "");
    this.renderLatestHold(res);
    this.refreshFormularyFromUi();
    this.updateLiveQuote();
    return res;
  }

  checkCancelHold(code, lastName) {
    return this.book.checkCancelHold(code, lastName);
  }

  cancelHold(code, lastName) {
    const res = this.book.cancelHold(code, lastName);
    if (!res.ok) {
      return res;
    }
    this.managedHold = res;
    this.showMessage("#hold-lookup-error", "");
    this.renderManagedHold(res);
    this.refreshFormularyFromUi();
    this.updateLiveQuote();
    return res;
  }
}
