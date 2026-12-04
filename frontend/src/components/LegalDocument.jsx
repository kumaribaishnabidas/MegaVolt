import BrandLogo from "./BrandLogo";
import ThemeToggle from "./ThemeToggle";

const documents = {
  privacy: {
    title: "Privacy Policy",
    intro: "This notice explains how the MegaVolt academic software prototype handles information when you browse the public site or use its demonstration workspace.",
    sections: [
      ["Who operates this project", "MegaVolt is an academic software prototype identified as TX-ELE-03. For privacy questions or requests, contact the project team at megavolt2124@gmail.com."],
      ["Information you may provide", "Depending on the features you use, the service may process account identifiers, sign-in details, vehicle charging requests, site configuration inputs, load profiles and simulation results. Do not submit passwords for other services, payment details, personal records or sensitive operational information."],
      ["How information is used", "Information is used to provide the dashboard, authenticate approved users, run charging simulations, save project results, maintain service security and respond to project support requests."],
      ["Browser storage", "MegaVolt uses essential browser storage for application preferences and session functionality, including your selected theme and, when you choose Remember me, a sign-in session token. Your cookie and analytics preferences are also stored in this browser. Clearing browser storage may reset these preferences or sign you out."],
      ["Analytics and diagnostics", "Optional website analytics (Umami, when configured) and error diagnostics (Sentry, when configured) remain off until you give the relevant consent. You can reject optional services or change your choice later using Cookie preferences. MegaVolt also respects browser Do Not Track and Global Privacy Control signals by suppressing these optional services."],
      ["Demo data and AI assistant", "Built-in site, vehicle, meter and charging examples are synthetic. The public demo assistant works with the selected demo dataset and is not intended for private conversations. Do not enter personal or confidential information into it."],
      ["Service providers", "The project is hosted using Render. Google sign-in may be available when enabled by the project administrator. Optional analytics and diagnostics providers are used only when configured and permitted by your preferences."],
      ["Retention and deletion requests", "Project records are retained according to the prototype's hosting and administrator configuration. This project does not promise a fixed retention period. You may contact the project team to ask about access or deletion of information associated with your use."],
      ["Your choices", "You can decline optional analytics and diagnostics, change your browser storage preferences, and avoid entering personal or sensitive information. Essential storage is needed for core application functions."],
      ["Changes to this notice", "This notice may be updated as the prototype changes. The date below identifies the latest revision."],
    ],
  },
  terms: {
    title: "Terms of Service",
    intro: "These terms apply to use of the MegaVolt EV charging coordination and optimization software prototype.",
    sections: [
      ["Academic and demonstration purpose", "MegaVolt is an academic software project intended for learning, evaluation and software-based scenario exploration. It is not offered as a certified commercial energy-management service."],
      ["No physical equipment control", "MegaVolt generates and displays software schedules. It does not control, start, stop or communicate operational commands to physical EV chargers, meters, relays, breakers or electrical protection systems."],
      ["Simulation outputs are advisory", "Results depend on the scenario inputs, synthetic examples, assumptions and optimization model. Outputs are not electrical design advice, a safety assessment, a utility approval or a guarantee that a real installation can operate as shown."],
      ["Your responsibilities", "Use only information you are authorized to provide. Review inputs and results carefully. Do not upload credentials, payment details, personal records or confidential building and infrastructure information."],
      ["Accounts and access", "Where sign-in is enabled, access may be restricted to approved users and assigned roles. Keep account credentials private and sign out when using a shared device. The project administrator may change or revoke access."],
      ["Acceptable use", "Do not attempt to disrupt the service, bypass access controls, probe other users' data, introduce malicious code or use the prototype for unlawful activity."],
      ["Availability and changes", "The prototype may be modified, paused or withdrawn during development. Optional integrations and demonstration features may be unavailable or change without notice."],
      ["No warranty", "The project is provided for demonstration on an as-available basis. To the extent permitted by applicable law, no warranty is made regarding uninterrupted operation, accuracy, fitness for a particular purpose or suitability for real-world electrical operations."],
      ["Qualified review", "Any real charging deployment requires independent review by qualified electrical and safety professionals, along with appropriate site data, equipment validation and regulatory approvals."],
      ["Contact", "Questions about these terms can be sent to megavolt2124@gmail.com."],
    ],
  },
};

export default function LegalDocument({ page, onBack, theme, onToggleTheme }) {
  const document = documents[page] || documents.privacy;
  const updated = "4 December 2026";
  return (
    <main className="legal-page launch-legal-page">
      <header className="launch-legal-header">
        <a href="/" onClick={(event) => { event.preventDefault(); onBack(); }} className="launch-legal-brand" aria-label="MegaVolt home">
          <BrandLogo className="landing-logo" /><span>MegaVolt</span>
        </a>
        <div className="launch-legal-controls">
          <a href="/" onClick={(event) => { event.preventDefault(); onBack(); }}>Back to homepage</a>
          <ThemeToggle theme={theme} onToggle={onToggleTheme} />
        </div>
      </header>
      <article className="legal-document launch-legal-document">
        <p className="landing-kicker">TX-ELE-03 · PROJECT NOTICE</p>
        <h1>{document.title}</h1>
        <p className="legal-intro">{document.intro}</p>
        <p className="legal-updated">Last updated: {updated}</p>
        {document.sections.map(([heading, body]) => (
          <section key={heading}>
            <h2>{heading}</h2>
            <p>{body}</p>
          </section>
        ))}
        <p className="legal-updated">This notice describes the current academic prototype and is not legal advice. A qualified legal review is recommended before any commercial or public production launch.</p>
        <div className="launch-legal-actions">
          <a href="/privacy" onClick={(event) => { event.preventDefault(); window.history.pushState({}, "", "/privacy"); window.dispatchEvent(new PopStateEvent("popstate")); }}>Privacy policy</a>
          <a href="/terms" onClick={(event) => { event.preventDefault(); window.history.pushState({}, "", "/terms"); window.dispatchEvent(new PopStateEvent("popstate")); }}>Terms of service</a>
          <button type="button" onClick={() => window.dispatchEvent(new Event("megavolt:open-cookie-settings"))}>Cookie preferences</button>
        </div>
      </article>
    </main>
  );
}
