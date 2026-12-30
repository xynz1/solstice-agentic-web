import { ClinicPage } from "./clinic-page.js";

/**
 * Single shared page instance for Solstice Field Clinic.
 * Imported by index.html, site.js, and site-actions.js via the same URL.
 */
export class App {
  static page = null;

  static boot() {
    if (!App.page) {
      App.page = new ClinicPage(document);
      App.page.init();
    }
    return App.page;
  }
}

if (typeof document !== "undefined") {
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => App.boot());
  } else {
    App.boot();
  }
}
