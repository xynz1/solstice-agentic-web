import { ApothecaryData } from "./apothecary-data.js";
import { trustedHtml } from "../runtime/trusted-types.js";

/**
 * Reads policies.html using DOMParser + trustedHtml so the pharmacy assistant
 * answers directly from the live published pharmacy policies document.
 */
export class PharmacyPolicies {
  static PAGE = new URL("../policies.html", import.meta.url).href;

  static async read(pageUrl = PharmacyPolicies.PAGE) {
    if (typeof DOMParser === "undefined") {
      throw new Error("Reading the pharmacy policies page requires a browser DOMParser.");
    }
    const response = await fetch(pageUrl);
    if (!response.ok) {
      throw new Error(`Pharmacy policies page could not be loaded (HTTP ${response.status}).`);
    }
    const doc = new DOMParser().parseFromString(trustedHtml(await response.text()), "text/html");
    const sections = [];
    for (const section of doc.querySelectorAll("main section")) {
      const heading = section.querySelector("h1, h2");
      const text = [];
      for (const node of section.querySelectorAll("h3, p, li")) {
        text.push(ApothecaryData.plain(node.textContent));
      }
      const tables = [];
      for (const table of section.querySelectorAll("table")) {
        const rows = [];
        for (const tr of table.querySelectorAll("tr")) {
          const cells = [];
          for (const cell of tr.querySelectorAll("th, td")) {
            cells.push(ApothecaryData.plain(cell.textContent));
          }
          rows.push(cells);
        }
        tables.push(rows);
      }
      const links = [];
      for (const a of section.querySelectorAll("a[href]")) {
        links.push({
          text: ApothecaryData.plain(a.textContent),
          href: new URL(a.getAttribute("href"), pageUrl).href,
        });
      }
      sections.push({
        id: section.id || "overview",
        title: heading ? ApothecaryData.plain(heading.textContent) : "",
        text,
        tables,
        links,
      });
    }
    return {
      page: pageUrl,
      sections,
    };
  }
}
