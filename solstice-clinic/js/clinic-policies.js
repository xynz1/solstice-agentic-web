import { ClinicData } from "./clinic-data.js";
import { trustedHtml } from "../runtime/trusted-types.js";

/**
 * Reads policies.html in the browser using DOMParser + trustedHtml so the agent
 * answers directly from the live clinic policies document.
 */
export class ClinicPolicies {
  static PAGE = new URL("../policies.html", import.meta.url).href;

  static async read(pageUrl = ClinicPolicies.PAGE) {
    if (typeof DOMParser === "undefined") {
      throw new Error("Reading the clinic policies page requires a browser DOMParser.");
    }
    const response = await fetch(pageUrl);
    if (!response.ok) {
      throw new Error(`Clinic policies page could not be loaded (HTTP ${response.status}).`);
    }
    const doc = new DOMParser().parseFromString(trustedHtml(await response.text()), "text/html");
    const sections = [];
    for (const section of doc.querySelectorAll("main section")) {
      const heading = section.querySelector("h1, h2");
      const text = [];
      for (const node of section.querySelectorAll("h3, p, li")) {
        text.push(ClinicData.plain(node.textContent));
      }
      const tables = [];
      for (const table of section.querySelectorAll("table")) {
        const rows = [];
        for (const tr of table.querySelectorAll("tr")) {
          const cells = [];
          for (const cell of tr.querySelectorAll("th, td")) {
            cells.push(ClinicData.plain(cell.textContent));
          }
          rows.push(cells);
        }
        tables.push(rows);
      }
      const links = [];
      for (const a of section.querySelectorAll("a[href]")) {
        links.push({
          text: ClinicData.plain(a.textContent),
          href: new URL(a.getAttribute("href"), pageUrl).href,
        });
      }
      sections.push({
        id: section.id || "overview",
        title: heading ? ClinicData.plain(heading.textContent) : "",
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
