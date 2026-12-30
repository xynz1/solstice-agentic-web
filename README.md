# Solstice Open Agentic Web — Interconnected Field Clinic & Partner Apothecary

Two live, independent, cross-origin **Open Agentic Websites** built for the **Open Agentic Web Challenge** (Cognizant AI Lab · MIT Media Lab NANDA · Mozilla Otari · AWS), conforming 100% to the [Worldwide Agentic Web Minimum Viable Specification](https://github.com/cognizant-ai-labs/agentic-web/blob/main/docs/worldwide_agentic_web_mvp_spec.md).

## Live Interconnected Sites

| Site | Live HTTPS URL | Agent Network | Front Agent |
| --- | --- | --- | --- |
| **Solstice Field Clinic** (Flagship) | https://solstice-clinic.vipexcel2027.workers.dev/ | `solstice_clinic` | `solstice_desk` |
| **Solstice Apothecary** (Partner Peer) | https://solstice-apothecary.vipexcel2027.workers.dev/ | `solstice_apothecary` | `apothecary_desk` |

## What Makes This Interoperable

1. **True Cross-Origin Multi-Site Federation (`allowed_peers` + HTTPS CORS):**
   - `Solstice Field Clinic` (`solstice-clinic.vipexcel2027.workers.dev`) discovers and invokes `Solstice Apothecary` (`solstice-apothecary.vipexcel2027.workers.dev/solstice_apothecary`) over HTTPS with explicit visitor consent cards before any partner call leaves the browser.
2. **Privacy-by-Design (`sly_data` Private Context + Zero Cross-Site PII):**
   - Patient names, emails, phones, and appointment codes stay local to the Clinic origin.
   - Only non-PII medication queries cross to the Apothecary peer, while `rx_hold_code` passes cleanly through explicit `sly_data` allow-rules (`to_downstream` / `from_downstream` / `to_upstream`).
3. **100% Client-Side Browser Runtime & BYOK:**
   - Zero backend LLM proxy — visitors bring their own key (Mozilla Otari, OpenRouter, OpenAI, Gemini, Anthropic) directly in the browser.
   - Grounded read-only & irreversible site actions (`site-actions.js` + `bridge/action-bridge.html`) enforce human-in-the-loop confirmation dialogs before booking/cancelling appointments or placing/cancelling pharmacy holds.
4. **Verified 100% Conformance PASS:**
   - Both sites pass the official `conformance/check_site.mjs` suite (all file checks `S1–S2`, `M1–M5`, `L1`, `N1–N12`, `F1`, `R1` and headless Chrome CDP checks `P1`, `P3`, `P4`, `P5`, `P6`), `build_network.mjs --check`, and `check_partner.mjs`.

## Screenshots

### Solstice Field Clinic
![Solstice Field Clinic](screenshots/clinic_preview.png)

### Solstice Apothecary (Partner Peer)
![Solstice Apothecary](screenshots/apothecary_preview.png)

## Repository Layout

- `solstice-clinic/` — Flagship Open Agentic Website (`agent-manifest.json`, `solstice_clinic.network.json`, `site-actions.js`, `bridge/`, `runtime/`, UI)
- `solstice-apothecary/` — Partner Open Agentic Website (`agent-manifest.json`, `solstice_apothecary.network.json`, `site-actions.js`, `bridge/`, `runtime/`, UI)
- `screenshots/` — Desktop UI previews

## License

MIT License (runtime derived from MIT-licensed `cognizant-ai-labs/agentic-web` reference runtime).
