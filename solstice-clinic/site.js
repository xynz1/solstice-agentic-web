import { App } from "./js/app.js";
import { ChatFollow } from "./chat-follow.js";

/**
 * Mounts the Open Agentic Web runtime in Solstice Field Clinic's assistant section
 * and shows plain-language confirmation dialogs before irreversible clinic actions.
 */
export class AssistantMount {
  static GREETING = "I can help you explore our clinicians, check open appointment slots, estimate copay or self-pay visit costs, read clinic policies, book or cancel an appointment, or ask our partner Solstice Apothecary about medication stock and generic pricing.";

  static DIALOGS = {
    book_appointment: {
      title: "Book this clinic appointment?",
      sentence: "We will reserve the appointment slot below. No payment is collected online: you pay at the clinic check-in desk.",
      confirm: "Book the appointment",
      decline: "Don't book",
    },
    cancel_appointment: {
      title: "Cancel this clinic appointment?",
      sentence: "We will cancel the appointment below under today's cancellation fee schedule.",
      confirm: "Cancel the appointment",
      decline: "Keep the appointment",
    },
  };

  static async start() {
    const status = document.querySelector("#assistant-status");
    const siteBase = new URL("./", import.meta.url).href;
    try {
      const { boot } = await import("./runtime/index.js");
      const booted = await boot("#agent-app", {
        originUrl: siteBase,
        sandboxWorkerUrl: new URL("runtime/sandbox-worker.js", siteBase).href,
      });
      AssistantMount.engine = booted.engine;
      AssistantMount.defaultReview = booted.engine.onActionConfirm;
      booted.engine.onActionConfirm = AssistantMount.review;
      AssistantMount.defaultConsent = booted.engine.onConsent;
      booted.engine.onConsent = AssistantMount.consent;
      ChatFollow.start(document.querySelector("#agent-app"));
      const needsKey = AssistantMount.needsKey(booted.engine);
      status.textContent = needsKey
        ? "Assistant needs your AI provider key. Add it in AI model settings below."
        : "Assistant connected to this clinic page.";
      if (!needsKey) {
        AssistantMount.greet();
      }
      return booted.engine;
    } catch (error) {
      status.textContent = "The assistant could not load. You can still use the clinic page directly.";
      console.error("Assistant startup failed", error);
      return null;
    }
  }

  static needsKey(engine) {
    return !engine.mockLLM
      && !engine.publisherFundedLLM
      && (!engine.byokKey || engine.byokKey === "demo");
  }

  static greet() {
    const first = document.querySelector("#ns-msgs .ns-msg.bot");
    if (first) {
      first.textContent = AssistantMount.GREETING;
    }
  }

  static async review(items) {
    let confirmed = false;
    const pageOrigin = new URL(document.URL).origin;
    if (items.length > 1) {
      for (const item of items) {
        if (item.origin === pageOrigin && Object.hasOwn(AssistantMount.DIALOGS, item.action)) {
          throw new Error(`Nothing ran. "${AssistantMount.DIALOGS[item.action].confirm}" needs its own confirmation, so ask the assistant to do that on its own.`);
        }
      }
    }
    const own = items.length === 1 && items[0].origin === pageOrigin;
    if (own && Object.hasOwn(AssistantMount.DIALOGS, items[0].action)) {
      const content = AssistantMount.dialogContent(items[0]);
      if (content.refusal) {
        throw new Error(content.refusal);
      }
      confirmed = await new Promise(AssistantMount.openDialog.bind(null, content));
    } else {
      confirmed = await AssistantMount.defaultReview(items);
    }
    AssistantMount.keepFocusInChat();
    return confirmed;
  }

  static async consent(info) {
    const answer = AssistantMount.defaultConsent(info);
    AssistantMount.focusConsentCard();
    const decision = await answer;
    AssistantMount.keepFocusInChat();
    return decision;
  }

  static focusConsentCard() {
    const cards = document.querySelectorAll("#ns-msgs .ns-consent");
    const card = cards[cards.length - 1];
    const title = card ? card.querySelector(".ns-consent-title") : null;
    if (!title) {
      return;
    }
    card.setAttribute("role", "group");
    card.setAttribute("aria-label", title.textContent);
    const active = document.activeElement;
    if (active && active !== document.body && !active.closest("#agent-app")) {
      return;
    }
    title.tabIndex = -1;
    title.focus();
  }

  static dialogContent(item) {
    let details = {};
    try {
      details = AssistantMount.reviewDetails(item.action, item.arguments) || {};
    } catch (error) {
      console.error("Could not add details to the confirmation dialog", error);
    }
    return {
      ...AssistantMount.DIALOGS[item.action],
      details,
      refusal: details.refusal,
      exact: `${item.action} on ${item.origin} (${item.effect})\n${JSON.stringify(item.arguments, null, 2)}`,
    };
  }

  static reviewDetails(action, args) {
    if (action === "book_appointment") {
      return AssistantMount.bookingDetails(args);
    }
    if (action === "cancel_appointment") {
      return AssistantMount.cancelDetails(args);
    }
    return {};
  }

  static bookingDetails(args) {
    const check = App.page.checkBooking(args);
    if (!check.ok) {
      return { refusal: check.reason };
    }
    return {
      Clinician: `${check.visit.clinician.name} (${check.visit.clinician.specialty}, ${check.visit.clinician.suite})`,
      "Date & Time": `${check.visit.formattedDate} at ${check.visit.time}`,
      "Billing Mode": check.visit.billingMode === "insured" ? "Insured copay" : "Self-pay",
      "Visit Add-ons": check.visit.addons.map((a) => a.name).join(", ") || "None",
      "Estimated Total": `${check.visit.total} (paid at clinic desk)`,
      "If Cancelled Today": `${check.visit.cancellation.fee} (${check.visit.cancellation.rule})`,
      Patient: check.patient.name,
      Email: check.patient.email,
      Phone: check.patient.phone,
      "Reason for Visit": check.patient.reasonForVisit,
    };
  }

  static cancelDetails(args) {
    const check = App.page.checkCancel(args.code, args.lastName, args.expectedFeeCents);
    if (!check.ok) {
      return { refusal: check.reason };
    }
    return {
      "Confirmation Code": check.appointment.code,
      Patient: check.appointment.patientName,
      Clinician: `${check.appointment.clinicianName} (${check.appointment.specialty})`,
      "Date & Time": `${check.appointment.formattedDate} at ${check.appointment.time}`,
      "Cancellation Fee": `${check.cancellation.fee} (${check.cancellation.rule})`,
    };
  }

  static openDialog(content, resolve) {
    const dialog = document.createElement("dialog");
    dialog.className = "assistant-review";
    dialog.setAttribute("aria-labelledby", "assistant-review-title");
    const heading = document.createElement("h2");
    heading.id = "assistant-review-title";
    heading.textContent = content.title;
    heading.tabIndex = -1;
    heading.autofocus = true;
    const sentence = document.createElement("p");
    sentence.textContent = content.sentence;
    dialog.append(heading, sentence);

    const exact = document.createElement("details");
    const exactLabel = document.createElement("summary");
    exactLabel.textContent = "Technical details";
    const exactText = document.createElement("pre");
    exactText.textContent = content.exact;
    exact.append(exactLabel, exactText);

    const entries = Object.entries(content.details);
    if (entries.length) {
      const list = document.createElement("dl");
      for (const [label, value] of entries) {
        const term = document.createElement("dt");
        term.textContent = label;
        const description = document.createElement("dd");
        description.textContent = String(value);
        list.append(term, description);
      }
      dialog.append(list);
    } else {
      exact.open = true;
    }

    const confirmButton = document.createElement("button");
    confirmButton.textContent = content.confirm;
    confirmButton.addEventListener("click", dialog.close.bind(dialog, "confirm"));
    const declineButton = document.createElement("button");
    declineButton.className = "assistant-decline";
    declineButton.textContent = content.decline;
    declineButton.addEventListener("click", dialog.close.bind(dialog, "decline"));
    dialog.addEventListener("close", AssistantMount.finishDialog.bind(null, dialog, resolve));
    dialog.append(exact, confirmButton, declineButton);
    document.body.append(dialog);
    dialog.showModal();
  }

  static finishDialog(dialog, resolve) {
    dialog.remove();
    resolve(dialog.returnValue === "confirm");
  }

  static keepFocusInChat() {
    if (document.activeElement === document.body || document.activeElement === null) {
      document.querySelector("#ns-input")?.focus();
    }
  }
}

if (typeof window !== "undefined") {
  await AssistantMount.start();
}
