import { AppointmentBook } from "./appointment-book.js";
import { ClinicData } from "./clinic-data.js";
import { ClinicRules } from "./clinic-rules.js";

/**
 * Interactive controller for Solstice Field Clinic's home page.
 * Both manual UI forms/buttons and registered site actions invoke the exact same methods.
 */
export class ClinicPage {
  constructor(doc = document) {
    this.doc = doc;
    this.book = new AppointmentBook(true);
    this.latestAppointment = null;
    this.managedAppointment = null;
    this.lastSearch = null;
    this.draft = {
      clinicianId: ClinicData.CLINICIANS[0].id,
      date: ClinicData.nextBookableDate(ClinicData.todayIso()),
      time: ClinicData.TIME_SLOTS[0],
      billingMode: "insured",
      addons: [],
    };
  }

  static siteState() {
    const today = ClinicData.todayIso();
    const lastBookable = ClinicData.addDays(today, ClinicData.MAX_DAYS_AHEAD);
    return {
      clinicName: "Solstice Field Clinic",
      today: {
        iso: today,
        formatted: ClinicData.formatDate(today),
      },
      bookingWindow: {
        firstDate: today,
        firstFormatted: ClinicData.formatDate(today),
        lastDate: lastBookable,
        lastFormatted: ClinicData.formatDate(lastBookable),
        closedDays: ["Sunday"],
        timeSlots: ClinicData.TIME_SLOTS.slice(),
      },
      clinicians: ClinicData.CLINICIANS.map((c) => ({
        ...c,
        languages: c.languages.slice(),
        services: c.services.slice(),
        insuredCopay: ClinicData.formatMoney(c.copayCents),
        selfPayRate: ClinicData.formatMoney(c.selfPayCents),
      })),
      addons: ClinicData.VISIT_ADDONS.map((a) => ({
        ...a,
        insuredCopay: ClinicData.formatMoney(a.copayCents),
        selfPayRate: ClinicData.formatMoney(a.selfPayCents),
      })),
      billingModes: ClinicData.BILLING_MODES.slice(),
      cancellationPolicy: {
        freeNotice: "24+ hours (2+ calendar days) before appointment date",
        lateFee: ClinicData.formatMoney(ClinicData.LATE_CANCEL_FEE_CENTS),
        lateFeeCents: ClinicData.LATE_CANCEL_FEE_CENTS,
      },
    };
  }

  static factsIn(doc) {
    const readText = (id) => {
      const el = doc.querySelector(`#${id}`);
      return el ? ClinicData.plain(el.textContent) : "";
    };
    const partnerLink = doc.querySelector("#partner-apothecary-link");
    const policiesLink = doc.querySelector("#policies-nav-link");
    return {
      hours: readText("clinic-hours-fact"),
      address: readText("clinic-address-fact"),
      phone: readText("clinic-phone-fact"),
      emergencyNotice: readText("emergency-disclaimer-fact"),
      paymentNotice: readText("payment-policy-fact"),
      partnerPharmacy: {
        name: "Solstice Apothecary",
        note: readText("partner-apothecary-fact"),
        href: partnerLink ? partnerLink.href : "https://solstice-apothecary.vipexcel2027.workers.dev/",
      },
      policiesHref: policiesLink ? policiesLink.href : "./policies.html",
    };
  }

  init() {
    this.renderClinicians();
    this.populateControls();
    this.bindEvents();
    this.runSlotSearch(this.draft.date, "", "");
    this.syncDraftToForm();
    this.updateLiveQuote();
  }

  renderClinicians(specialtyFilter = "", languageFilter = "") {
    const grid = this.doc.querySelector("#clinician-grid");
    if (!grid) {
      return;
    }
    const spec = specialtyFilter.toLowerCase();
    const lang = languageFilter.toLowerCase();
    const filtered = ClinicData.CLINICIANS.filter((c) => {
      if (spec && !c.specialty.toLowerCase().includes(spec)) {
        return false;
      }
      if (lang && !c.languages.some((l) => l.toLowerCase().includes(lang))) {
        return false;
      }
      return true;
    });

    grid.textContent = "";
    if (!filtered.length) {
      const empty = this.doc.createElement("p");
      empty.className = "empty-note";
      empty.textContent = "No clinicians match that filter. Clear a filter to view all four providers.";
      grid.append(empty);
      return;
    }

    for (const c of filtered) {
      const card = this.doc.createElement("article");
      card.className = "clinician-card";
      card.dataset.clinicianId = c.id;

      const badgeRow = this.doc.createElement("div");
      badgeRow.className = "badge-row";
      const specBadge = this.doc.createElement("span");
      specBadge.className = "badge badge-teal";
      specBadge.textContent = c.specialty;
      const accessBadge = this.doc.createElement("span");
      accessBadge.className = "badge badge-sage";
      accessBadge.textContent = `Step-free · ${c.suite}`;
      badgeRow.append(specBadge, accessBadge);

      const title = this.doc.createElement("h3");
      title.textContent = c.name;

      const summary = this.doc.createElement("p");
      summary.className = "clinician-summary";
      summary.textContent = c.summary;

      const meta = this.doc.createElement("dl");
      meta.className = "clinician-meta";
      const rows = [
        ["Languages", c.languages.join(", ")],
        ["Insured copay", ClinicData.formatMoney(c.copayCents)],
        ["Self-pay rate", ClinicData.formatMoney(c.selfPayCents)],
        ["Services", c.services.join(" · ")],
      ];
      for (const [k, v] of rows) {
        const dt = this.doc.createElement("dt");
        dt.textContent = k;
        const dd = this.doc.createElement("dd");
        dd.textContent = v;
        meta.append(dt, dd);
      }

      const btn = this.doc.createElement("button");
      btn.type = "button";
      btn.className = "btn btn-outline";
      btn.textContent = `Select ${c.name.split(",")[0]}`;
      btn.addEventListener("click", () => {
        this.fillDraft({
          clinicianId: c.id,
          date: this.draft.date,
          time: this.draft.time,
          billingMode: this.draft.billingMode,
          addons: this.draft.addons,
        });
        const section = this.doc.querySelector("#booking-section");
        if (section && typeof section.scrollIntoView === "function") {
          section.scrollIntoView({ behavior: "smooth" });
        }
      });

      card.append(badgeRow, title, summary, meta, btn);
      grid.append(card);
    }
  }

  populateControls() {
    const clinicianSelect = this.doc.querySelector("#booking-clinician");
    if (clinicianSelect) {
      clinicianSelect.textContent = "";
      for (const c of ClinicData.CLINICIANS) {
        const opt = this.doc.createElement("option");
        opt.value = c.id;
        opt.textContent = `${c.name} — ${c.specialty} (${ClinicData.formatMoney(c.copayCents)} copay / ${ClinicData.formatMoney(c.selfPayCents)} self-pay)`;
        clinicianSelect.append(opt);
      }
    }

    const timeSelect = this.doc.querySelector("#booking-time");
    if (timeSelect) {
      timeSelect.textContent = "";
      for (const slot of ClinicData.TIME_SLOTS) {
        const opt = this.doc.createElement("option");
        opt.value = slot;
        opt.textContent = slot;
        timeSelect.append(opt);
      }
    }

    const addonsBox = this.doc.querySelector("#booking-addons");
    if (addonsBox) {
      addonsBox.textContent = "";
      for (const addon of ClinicData.VISIT_ADDONS) {
        const label = this.doc.createElement("label");
        label.className = "addon-option";
        const cb = this.doc.createElement("input");
        cb.type = "checkbox";
        cb.name = "addons";
        cb.value = addon.id;
        cb.addEventListener("change", () => this.onDraftControlChange());
        const textWrap = this.doc.createElement("span");
        const strong = this.doc.createElement("strong");
        strong.textContent = addon.name;
        const sub = this.doc.createElement("small");
        sub.textContent = `+${ClinicData.formatMoney(addon.copayCents)} copay / +${ClinicData.formatMoney(addon.selfPayCents)} self-pay — ${addon.note}`;
        textWrap.append(strong, sub);
        label.append(cb, textWrap);
        addonsBox.append(label);
      }
    }

    const today = ClinicData.todayIso();
    const maxDate = ClinicData.addDays(today, ClinicData.MAX_DAYS_AHEAD);
    for (const id of ["#slot-search-date", "#booking-date"]) {
      const input = this.doc.querySelector(id);
      if (input) {
        input.min = today;
        input.max = maxDate;
        input.value = this.draft.date;
      }
    }
  }

  bindEvents() {
    const dirSpecialty = this.doc.querySelector("#filter-specialty");
    const dirLang = this.doc.querySelector("#filter-language");
    const applyDirFilter = () => {
      this.renderClinicians(dirSpecialty ? dirSpecialty.value : "", dirLang ? dirLang.value : "");
    };
    dirSpecialty?.addEventListener("change", applyDirFilter);
    dirLang?.addEventListener("change", applyDirFilter);

    const searchForm = this.doc.querySelector("#slot-search-form");
    searchForm?.addEventListener("submit", (event) => {
      event.preventDefault();
      const dateVal = this.doc.querySelector("#slot-search-date")?.value || "";
      const specVal = this.doc.querySelector("#slot-search-specialty")?.value || "";
      const langVal = this.doc.querySelector("#slot-search-language")?.value || "";
      this.runSlotSearch(dateVal, specVal, langVal);
    });

    for (const id of ["#booking-clinician", "#booking-date", "#booking-time", "#booking-billing"]) {
      this.doc.querySelector(id)?.addEventListener("change", () => this.onDraftControlChange());
    }

    const bookingForm = this.doc.querySelector("#booking-form");
    bookingForm?.addEventListener("submit", (event) => {
      event.preventDefault();
      const args = this.readBookingFormArgs();
      const res = this.bookAppointment(args);
      if (!res.ok) {
        this.showMessage("#booking-error", res.reason);
      } else {
        this.showMessage("#booking-error", "");
        bookingForm.reset();
        this.syncDraftToForm();
        this.updateLiveQuote();
      }
    });

    const lookupForm = this.doc.querySelector("#lookup-form");
    lookupForm?.addEventListener("submit", (event) => {
      event.preventDefault();
      const code = this.doc.querySelector("#lookup-code")?.value || "";
      const lastName = this.doc.querySelector("#lookup-last-name")?.value || "";
      const res = this.lookUpAppointment(code, lastName);
      if (!res.ok) {
        this.showMessage("#lookup-error", res.reason);
        this.renderManagedPanel(null);
      } else {
        this.showMessage("#lookup-error", "");
        this.managedAppointment = res;
        this.renderManagedPanel(res);
      }
    });
  }

  onDraftControlChange() {
    const clinicianId = this.doc.querySelector("#booking-clinician")?.value || this.draft.clinicianId;
    const date = this.doc.querySelector("#booking-date")?.value || this.draft.date;
    const time = this.doc.querySelector("#booking-time")?.value || this.draft.time;
    const billingMode = this.doc.querySelector("#booking-billing")?.value || this.draft.billingMode;
    const addons = Array.from(this.doc.querySelectorAll('#booking-addons input[type="checkbox"]:checked')).map((el) => el.value);
    this.draft = { clinicianId, date, time, billingMode, addons };
    this.updateLiveQuote();
  }

  syncDraftToForm() {
    const setVal = (sel, val) => {
      const el = this.doc.querySelector(sel);
      if (el) {
        el.value = val;
      }
    };
    setVal("#booking-clinician", this.draft.clinicianId);
    setVal("#booking-date", this.draft.date);
    setVal("#booking-time", this.draft.time);
    setVal("#booking-billing", this.draft.billingMode);
    for (const cb of this.doc.querySelectorAll('#booking-addons input[type="checkbox"]')) {
      cb.checked = this.draft.addons.includes(cb.value);
    }
  }

  updateLiveQuote() {
    const box = this.doc.querySelector("#quote-summary");
    if (!box) {
      return;
    }
    const quote = this.book.quoteVisit(this.draft);
    box.textContent = "";
    if (!quote.ok) {
      const p = this.doc.createElement("p");
      p.className = "quote-warning";
      p.textContent = quote.reason;
      box.append(p);
      return;
    }
    const heading = this.doc.createElement("h3");
    heading.textContent = `Visit Estimate — ${quote.total}`;
    const list = this.doc.createElement("ul");
    list.className = "quote-lines";
    for (const line of quote.lines) {
      const li = this.doc.createElement("li");
      const label = this.doc.createElement("span");
      label.textContent = line.label;
      const amt = this.doc.createElement("strong");
      amt.textContent = line.amount;
      li.append(label, amt);
      list.append(li);
    }
    const note = this.doc.createElement("p");
    note.className = "quote-note";
    note.textContent = `${quote.formattedDate} at ${quote.time} · ${quote.paymentNote} ${quote.cancellation.rule}`;
    box.append(heading, list, note);
  }

  runSlotSearch(date, specialty, language) {
    const result = this.book.availableSlots(date, specialty, language);
    this.lastSearch = result.ok ? result : null;
    const container = this.doc.querySelector("#slot-results");
    if (!container) {
      return result;
    }
    container.textContent = "";
    if (!result.ok) {
      const err = this.doc.createElement("p");
      err.className = "form-error";
      err.textContent = result.reason;
      container.append(err);
      return result;
    }
    const summary = this.doc.createElement("p");
    summary.className = "slot-summary";
    summary.textContent = `${result.formattedDate}: ${result.totalOpenSlots} open appointment slots across ${result.clinicians.length} clinician(s).`;
    container.append(summary);

    const list = this.doc.createElement("div");
    list.className = "slot-grid";
    for (const c of result.clinicians) {
      const row = this.doc.createElement("div");
      row.className = "slot-row";
      const info = this.doc.createElement("div");
      const name = this.doc.createElement("strong");
      name.textContent = `${c.clinicianName} (${c.specialty})`;
      const meta = this.doc.createElement("div");
      meta.className = "slot-meta";
      meta.textContent = `${c.suite} · ${c.languages.join(", ")} · ${c.insuredCopay} copay / ${c.selfPayRate} self-pay`;
      info.append(name, meta);

      const times = this.doc.createElement("div");
      times.className = "slot-pills";
      if (!c.openTimes.length) {
        const none = this.doc.createElement("span");
        none.className = "slot-none";
        none.textContent = "Fully booked";
        times.append(none);
      } else {
        for (const t of c.openTimes) {
          const pill = this.doc.createElement("button");
          pill.type = "button";
          pill.className = "slot-pill";
          pill.textContent = t;
          pill.addEventListener("click", () => {
            this.fillDraft({
              clinicianId: c.clinicianId,
              date: result.date,
              time: t,
              billingMode: this.draft.billingMode,
              addons: this.draft.addons,
            });
          });
          times.append(pill);
        }
      }
      row.append(info, times);
      list.append(row);
    }
    container.append(list);
    return result;
  }

  readBookingFormArgs() {
    this.onDraftControlChange();
    return {
      ...this.draft,
      firstName: this.doc.querySelector("#patient-first-name")?.value || "",
      lastName: this.doc.querySelector("#patient-last-name")?.value || "",
      email: this.doc.querySelector("#patient-email")?.value || "",
      phone: this.doc.querySelector("#patient-phone")?.value || "",
      reasonForVisit: this.doc.querySelector("#patient-reason")?.value || "",
    };
  }

  showMessage(selector, text) {
    const el = this.doc.querySelector(selector);
    if (el) {
      el.textContent = text || "";
      el.hidden = !text;
    }
  }

  renderLatestBooking(res) {
    const panel = this.doc.querySelector("#booking-confirmation");
    if (!panel) {
      return;
    }
    if (!res || !res.ok) {
      panel.hidden = true;
      panel.textContent = "";
      return;
    }
    const a = res.appointment;
    panel.hidden = false;
    panel.textContent = "";
    const h3 = this.doc.createElement("h3");
    h3.textContent = `Appointment Confirmed — ${a.code}`;
    const p1 = this.doc.createElement("p");
    p1.textContent = `${a.clinicianName} (${a.specialty}, ${a.suite}) on ${a.formattedDate} at ${a.time}.`;
    const p2 = this.doc.createElement("p");
    p2.textContent = `Patient: ${a.patientName} · Estimate: ${a.total} (${a.billingMode}, paid at clinic desk).`;
    const p3 = this.doc.createElement("p");
    p3.className = "small-muted";
    p3.textContent = `Save code ${a.code} with last name ${a.patientName.split(" ").slice(-1)[0]} to look up or cancel later.`;
    panel.append(h3, p1, p2, p3);
  }

  renderManagedPanel(res) {
    const panel = this.doc.querySelector("#lookup-result");
    if (!panel) {
      return;
    }
    if (!res || !res.ok) {
      panel.hidden = true;
      panel.textContent = "";
      return;
    }
    const a = res.appointment;
    panel.hidden = false;
    panel.textContent = "";
    const h3 = this.doc.createElement("h3");
    h3.textContent = `${a.code} — ${a.status === "cancelled" ? "Cancelled" : "Confirmed"}`;
    const dl = this.doc.createElement("dl");
    dl.className = "manage-details";
    const items = [
      ["Clinician", `${a.clinicianName} (${a.specialty}, ${a.suite})`],
      ["Date & Time", `${a.formattedDate} at ${a.time}`],
      ["Patient", a.patientName],
      ["Visit Total", `${a.total} (${a.billingMode})`],
      ["Add-ons", a.addons.length ? a.addons.join(", ") : "None"],
      ["Cancellation Policy Today", `${res.cancellation.fee} — ${res.cancellation.rule}`],
    ];
    for (const [k, v] of items) {
      const dt = this.doc.createElement("dt");
      dt.textContent = k;
      const dd = this.doc.createElement("dd");
      dd.textContent = v;
      dl.append(dt, dd);
    }
    panel.append(h3, dl);

    if (a.status === "confirmed") {
      const cancelBtn = this.doc.createElement("button");
      cancelBtn.type = "button";
      cancelBtn.className = "btn btn-danger";
      cancelBtn.textContent = `Cancel Appointment (${res.cancellation.fee} fee)`;
      cancelBtn.addEventListener("click", () => {
        const lastName = a.patientName.split(" ").slice(-1)[0];
        const out = this.cancelAppointment(a.code, lastName, res.cancellation.feeCents);
        if (!out.ok) {
          this.showMessage("#lookup-error", out.reason);
        }
      });
      panel.append(cancelBtn);
    }
  }

  // ---- Site Action Methods (shared by UI and site-actions.js) ----

  readState() {
    const quote = this.book.quoteVisit(this.draft);
    return Object.assign(ClinicPage.siteState(), {
      pageFacts: ClinicPage.factsIn(this.doc),
      bookingFormDraft: {
        ...this.draft,
        addons: this.draft.addons.slice(),
        estimate: quote.ok ? { total: quote.total, totalCents: quote.totalCents } : { error: quote.reason },
      },
      latestAppointmentInTab: this.latestAppointment ? { ...this.latestAppointment.appointment } : null,
      managedAppointmentShown: this.managedAppointment ? { ...this.managedAppointment.appointment } : null,
    });
  }

  searchSlots(args) {
    return this.book.availableSlots(args.date, args.specialty || null, args.language || null, args.clinicianId || null);
  }

  quoteVisit(args) {
    return this.book.quoteVisit(args);
  }

  fillDraft(args) {
    const quote = this.book.quoteVisit(args);
    if (!quote.ok) {
      return quote;
    }
    this.draft = {
      clinicianId: args.clinicianId,
      date: args.date,
      time: args.time,
      billingMode: args.billingMode,
      addons: Array.isArray(args.addons) ? args.addons.slice() : [],
    };
    this.showMessage("#booking-error", "");
    this.syncDraftToForm();
    this.updateLiveQuote();
    return {
      ok: true,
      draft: { ...this.draft, addons: this.draft.addons.slice() },
      quote,
    };
  }

  lookUpAppointment(code, lastName) {
    return this.book.lookUp(code, lastName);
  }

  checkBooking(args) {
    return this.book.checkBooking(args);
  }

  bookAppointment(args) {
    const result = this.book.book(args);
    if (!result.ok) {
      return result;
    }
    this.latestAppointment = result;
    this.showMessage("#booking-error", "");
    this.renderLatestBooking(result);
    if (this.lastSearch && this.lastSearch.date === result.appointment.date) {
      this.runSlotSearch(this.lastSearch.date, "", "");
    }
    this.updateLiveQuote();
    return result;
  }

  checkCancel(code, lastName, expectedFeeCents) {
    return this.book.checkCancel(code, lastName, expectedFeeCents);
  }

  cancelAppointment(code, lastName, expectedFeeCents) {
    const result = this.book.cancel(code, lastName, expectedFeeCents);
    if (!result.ok) {
      return result;
    }
    this.managedAppointment = result;
    this.showMessage("#lookup-error", "");
    this.renderManagedPanel(result);
    if (this.lastSearch && this.lastSearch.date === result.appointment.date) {
      this.runSlotSearch(this.lastSearch.date, "", "");
    }
    this.updateLiveQuote();
    return result;
  }
}
