import { ApothecaryPage } from "./apothecary-page.js";

/**
 * Single shared page instance for Solstice Apothecary.
 */
export class App {
  static page = null;

  static boot() {
    if (!App.page) {
      App.page = new ApothecaryPage(document);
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
