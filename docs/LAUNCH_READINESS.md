# MegaVolt launch-readiness checklist

This checklist tracks the 20 launch items requested for the MegaVolt software prototype. The public site is hosted at https://megavolt-web.onrender.com.

| Item | Project implementation |
|---|---|
| Privacy policy | Standalone `/privacy` page. Review provider configuration and data handling before a public production launch. |
| Terms page | Standalone `/terms` page with the software-only prototype scope and limitations. |
| Clear CTA | Existing landing-page Get started / Explore demo actions retained. |
| FAQ | Existing FAQ section retained and available from the landing page. |
| robots.txt | Public crawler rules in `frontend/public/robots.txt`. |
| sitemap.xml | Public landing, privacy and terms URLs in `frontend/public/sitemap.xml`. |
| Custom 404 | Branded React not-found route for unknown paths. |
| Alt text | Existing brand image has descriptive alt text; E2E audit checks all rendered images. |
| Analytics | Existing Umami integration is consent-gated and respects DNT/GPC. |
| Meta titles | Route-specific document titles. |
| Meta description | Route-specific descriptions and static fallback description. |
| Social share | Open Graph and Twitter metadata with the MegaVolt brand image. |
| Favicon | Existing MegaVolt SVG logo retained as favicon and touch icon. |
| Canonical URIs | Canonical URLs set for public pages; private and unknown routes are marked noindex. |
| Cookie consent | Essential storage only by default; separate analytics and diagnostics choices can be saved or changed. |
| Mobile version | Existing responsive landing and workspace layouts retained; mobile navigation tests remain in place. |
| Accessibility | Existing axe tests retained; launch checks cover image alternatives and labelled demo input. |
| Test forms | Demo assistant form is checked for accessible naming and empty-submit prevention. |
| Broken links | E2E audit checks in-page anchors and verifies public legal and crawler resources. |
| Performance | Existing lazy-loaded workspace pages retained; a basic document-load budget is checked in browser E2E. |

## Before a real public launch

- Have the privacy policy and terms reviewed by a qualified legal professional for the jurisdictions and actual data flows involved.
- Confirm the Render database plan, backups, retention and deletion process.
- Confirm the production analytics and diagnostics provider settings, and keep optional services disabled unless consent is recorded.
- Run the full frontend, backend, Docker integration and browser E2E workflows against the final release candidate.
- Check real-device mobile behavior, keyboard navigation, contrast, network performance and all external links.
- Do not enter real building telemetry or personal data into the academic demo unless the required security, authorization, retention and legal controls have been independently reviewed.

This checklist records software controls and tests; it is not a claim of legal certification or production readiness.
