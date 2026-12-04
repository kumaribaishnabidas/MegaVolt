import { useEffect, useState, lazy, Suspense } from "react";
import BrandLogo from "./BrandLogo";
import ThemeToggle from "./ThemeToggle";
const LoadChart = lazy(() => import("./LoadChart"));
import { api } from "../services/api";

const features = [
  ["EV", "Smart EV charging coordination", "Allocate charging requests around building demand and a selected site ceiling.", "Ready in demo"],
  ["TIME", "Interactive simulated-time engine", "Set arrival and departure windows, then compare schedules across a 24-slot day.", "Ready to explore"],
  ["SITE", "Multi-site infrastructure", "Switch between two synthetic sites with separate limits, fleets, profiles and run histories.", "Demo environment"],
  ["EV", "EV vehicle profiles", "Review car, two-wheeler and three-wheeler battery sizes and charger power limits.", "Ready to explore"],
  ["LOAD", "Electrical load analytics", "Inspect demand, capacity headroom, baseline and coordinated curves.", "Ready in demo"],
  ["DATA", "Dataset-backed assistant", "Ask questions about the selected demo site’s saved optimizer results.", "Demo guide"],
  ["MAP", "EV station discovery", "Verified public locations and live availability are not connected yet.", "Not connected"],
  ["INFO", "Notifications and messaging", "Review synthetic in-app notices. External messages are off in the demo.", "Demo only"],
  ["HIST", "Simulation history", "Review seeded optimizer runs, create new scenarios and compare the outcomes.", "Ready in demo"],
  ["ROLE", "Role-based access", "Explore five seeded demo roles with site-scoped permissions.", "Demo environment"],
];

const steps = [
  ["01", "Describe the site", "Add the building’s expected demand and choose a scheduling limit."],
  ["02", "Add charging requests", "Tell MegaVolt when each vehicle is available and how much energy it needs."],
  ["03", "Build a schedule", "The optimizer finds a feasible charging plan while respecting the inputs."],
  ["04", "Review what happened", "Compare the plan with the baseline and see where requests remain unmet."],
];

const benefits = [
  "See building and vehicle demand together.",
  "Understand which requests fit within the available windows.",
  "Compare a coordinated plan with unmanaged charging.",
  "Spot unmet energy and overloaded intervals.",
  "Save runs so you can revisit a scenario later.",
  "Explore with clearly labelled synthetic examples.",
];

const faq = [
  ["What is MegaVolt?", "MegaVolt is a software prototype for exploring how EV charging requests can be coordinated with a building’s demand."],
  ["What problem does it explore?", "Several vehicles may request charging during the same evening peak. MegaVolt lets you test how their time windows, power limits and energy needs fit with a selected site ceiling."],
  ["How does charging coordination work?", "The optimizer considers each request’s arrival and departure slots, charger power, requested energy and priority, then builds a schedule for the scenario."],
  ["What does OR-Tools CP-SAT do?", "Google OR-Tools CP-SAT solves the project’s constrained scheduling model. Its results are simulations, not commands to charging equipment."],
  ["What is simulated-time operation?", "The demo represents a day as hourly slots. Evening slots from 18:00 to 22:00 make coincident charging demand easier to inspect."],
  ["Does it control real chargers?", "No. MegaVolt creates and compares schedules. It does not send commands to chargers, trip breakers or provide electrical protection."],
  ["Are the example readings real?", "No. The built-in examples are synthetic. Use verified site data for real planning, and treat results as software simulations."],
  ["What does the site limit mean?", "It is a scheduling setting supplied for a scenario. It is not a transformer rating, sanctioned load or safety certification."],
  ["Can apartments and IT parks use the demo?", "The isolated judge demo includes a residential apartment and an IT park campus, each with separate synthetic profiles and simulation histories."],
  ["How can a judge open the demo?", "Choose Explore Demo to start a temporary session in the synthetic demo tenant. It uses site-scoped roles and cannot access production records or operate real equipment."],
];

const legalPages = {
  privacy: {
    eyebrow: "YOUR INFORMATION",
    title: "Privacy overview",
    intro: "Here’s what MegaVolt handles when you use this project prototype.",
    sections: [
      ["Information you enter", "Your chosen sign-in name and a one-way password hash are used to sign you in. EV requests, building-load profiles and simulation results you submit are stored by the project service so the dashboard can show saved work."],
      ["Google sign-in", "When Google sign-in is enabled, MegaVolt receives a verified sign-in credential and the account email needed to check whether access has been approved. MegaVolt does not receive your Google password."],
      ["Remember me", "If you choose Remember me, this browser keeps a sign-in token for up to eight hours. The password itself is not saved by MegaVolt. Sign out to clear the remembered session."],
      ["Example data and analytics", "Built-in charging examples are synthetic. Optional site analytics and error monitoring depend on the project’s deployment settings and browser privacy controls."],
      ["Assistant chat", "Your recent assistant chat is kept in this browser tab so MegaVolt can remember the conversation after a refresh. Clear it in the assistant or close the tab to remove it. The chat is not saved as project history."],
      ["Questions about privacy", "Email the MegaVolt project team at megavolt2124@gmail.com."],
      ["Use care with real information", "This is a project prototype. Don’t enter passwords, personal information or sensitive operational data into the assistant or example scenarios."],
    ],
  },
  terms: {
    eyebrow: "USING THE PROTOTYPE",
    title: "Terms of use",
    intro: "A few practical boundaries help keep the project clear and safe to explore.",
    sections: [
      ["For learning and evaluation", "MegaVolt is an academic software prototype for exploring EV charging schedules. Use it for demonstration, learning and scenario analysis."],
      ["Check inputs and results", "You are responsible for the data you enter and for reviewing the results. Simulated outputs depend on the assumptions and limits supplied to the software."],
      ["No equipment control", "MegaVolt does not operate physical chargers, meters, relays or breakers. It is not a substitute for qualified electrical engineering review or protection systems."],
      ["Access can be limited", "Accounts are approved by the project administrator. Use only an account assigned to you, and sign out on shared devices."],
      ["Prototype availability", "The project may change as it is developed. Features that depend on optional providers or services may not always be available."],
    ],
  },
  security: {
    eyebrow: "ACCOUNT & DATA SAFETY",
    title: "Security notes",
    intro: "MegaVolt uses account roles and server-side checks to protect the prototype’s dashboard.",
    sections: [
      ["Approved access", "When Google sign-in is enabled, the server verifies Google’s signed credential and checks the email against the project’s approved-account list. Roles are assigned by the project administrator."],
      ["Sign-in sessions", "MegaVolt issues a short-lived session token after sign-in. Choosing Remember me keeps that token in this browser for up to eight hours; the password is not stored by MegaVolt."],
      ["Project data", "Saved EV requests, load profiles and simulation results are used by the dashboard and its API. The optimizer does not automatically turn received telemetry into charger commands."],
      ["Use a trusted device", "Sign out when you finish on a shared device. Avoid entering passwords, private details or credentials in the AI assistant."],
      ["Prototype limits", "This software is not certified for electrical operations. Do not rely on it to protect equipment or make live charging decisions without independent engineering review."],
    ],
  },
};

function LegalPage({ page, onBack }) {
  const content = legalPages[page];
  return (
    <main className="landing-page legal-page">
      <header className="landing-nav legal-nav">
        <button type="button" className="legal-back" onClick={onBack}>← Back to MegaVolt</button>
        <a className="landing-nav-brand" href="#home" onClick={(event) => { event.preventDefault(); onBack(); }} aria-label="MegaVolt home">
          <BrandLogo className="landing-logo" />
          <span>MegaVolt</span>
        </a>
      </header>
      <article className="legal-document">
        <p className="landing-kicker">{content.eyebrow}</p>
        <h1>{content.title}</h1>
        <p className="legal-intro">{content.intro}</p>
        {content.sections.map(([title, body]) => (
          <section key={title}>
            <h2>{title}</h2>
            <p>{body}</p>
          </section>
        ))}
        <p className="legal-updated">MegaVolt · TX-ELE-03 project prototype</p>
      </article>
    </main>
  );
}

export default function PublicLanding({ onExplore, onNavigate, demoError = "", theme = "dark", onToggleTheme }) {
  const [legalPage, setLegalPage] = useState(null);
  const [demoPreview, setDemoPreview] = useState(null);
  const [previewSiteId, setPreviewSiteId] = useState("");
  const video = import.meta.env.VITE_PROTOTYPE_VIDEO_URL?.trim() || "/megavolt-walkthrough.mp4";
  const videoPoster = import.meta.env.VITE_PROTOTYPE_VIDEO_POSTER?.trim() || "/megavolt-walkthrough-poster.jpg";
  const videoCaptions = import.meta.env.VITE_PROTOTYPE_VIDEO_CAPTIONS?.trim() || "/megavolt-walkthrough.vtt";
  useEffect(() => {
    api.get("/api/demo/preview").then(setDemoPreview).catch(() => setDemoPreview(null));
  }, []);
  const previewSite = demoPreview?.sites?.find((site) => site.id === previewSiteId) || demoPreview?.sites?.[0];
  const previewLabels = Array.from({ length: previewSite?.baseline_kw?.length || 24 }, (_, index) => `${String(index).padStart(2, "0")}:00`);
  if (legalPage) return <LegalPage page={legalPage} onBack={() => setLegalPage(null)} />;

  return (
    <main className="landing-page">\n      <div className="ev-background-motion" aria-hidden="true"><span className="ev-bg-car ev-bg-car-one"><svg className="ev-bg-car-illustration" viewBox="0 0 360 150" role="presentation" focusable="false"><path d="M44 91 62 58c5-10 14-16 26-18l42-7 34-27c8-6 18-9 29-9h47c15 0 28 7 37 19l27 36 20 8c12 4 20 15 20 28v18H34V99c0-4 4-8 10-8Z" fill="currentColor" opacity=".92"/><path d="m139 43 29-23c7-5 15-8 24-8h45c11 0 20 5 27 14l23 31H127Z" fill="var(--bg-surface)" opacity=".76"/><path d="M35 93h288v24H35z" fill="currentColor"/><circle cx="99" cy="119" r="22" fill="var(--bg-surface)"/><circle cx="99" cy="119" r="10" fill="var(--accent-secondary)"/><circle cx="276" cy="119" r="22" fill="var(--bg-surface)"/><circle cx="276" cy="119" r="10" fill="var(--accent-secondary)"/><path d="M48 91h25m245 0h14" stroke="var(--accent-secondary)" strokeWidth="7" strokeLinecap="round"/></svg></span><span className="ev-bg-road" /></div>
      <header className="landing-nav">
        <nav className="landing-links" aria-label="Main navigation">
          <a href="#home">Home</a>
          <a href="#features">Features</a>
          <a href="#how">How it works</a>
          <a href="#about">About the project</a>
          <a href="#documentation">Documentation</a>
          <a href="#video">Walkthrough</a>
          <a href="#faq">Questions</a>
        </nav>
        <div className="landing-nav-actions">
          <ThemeToggle theme={theme} onToggle={onToggleTheme} />
          <button type="button" className="landing-button landing-button-small" onClick={onExplore}>Explore the demo</button>
        </div>
        <details className="landing-mobile-menu">
          <summary aria-label="MENU">MENU</summary>
          <nav aria-label="Main navigation">
            <a href="#features">Features</a><a href="#how">How it works</a><a href="#about">About the project</a><a href="#documentation">Documentation</a>
            <a href="#video">Walkthrough</a><a href="#faq">Questions</a>
            <ThemeToggle theme={theme} onToggle={onToggleTheme} />
            <button type="button" onClick={onExplore}>Explore the demo</button>
          </nav>
        </details>
        <a className="landing-nav-brand" href="#home" aria-label="MegaVolt home">
          <BrandLogo className="landing-logo" />
          <span>MegaVolt</span>
        </a>
      </header>

      <section className="landing-hero" id="home">
        <div>
          <p className="landing-kicker">TX-ELE-03 · SMART GRID + EV CHARGING</p>
          <h1>Coordinate the charge.<br /><span>Understand the load.</span></h1>
          <h2>EV Charging Load Coordination System for Residential Apartments and IT Park Campuses</h2>
          <p className="landing-lead">During the evening peak, several EVs may ask for power at once. MegaVolt lets you compare those charging requests with building demand and test a coordinated schedule against the same scenario.</p>
          <div className="landing-actions landing-primary-actions">
            <button type="button" className="landing-button landing-get-started" onClick={onExplore}>Get started →</button>
            <a className="landing-outline-button landing-learn-more" href="#features">Learn more ↓</a>
            <a className="landing-outline-button landing-watch-prototype" href="#video">Watch prototype ▶</a>
          </div>
          {demoError && <p className="landing-note text-rose-300" role="alert">{demoError}</p>}
          <p className="landing-note">A student engineering project from Bhubaneswar, Odisha</p>
        </div>
        <div className="landing-hero-visual"><img className="landing-ev-illustration" src="/megavolt-ev-hero.svg" alt="Electric car charging beside a solar canopy and charging station" />
          <div className="landing-visual-top"><span>ONE SITE. MANY CHARGING REQUESTS.</span><span>SIMULATION</span></div>
          <div className="landing-grid-art">
            <p>Illustrative example — not measured site data</p>
            <svg viewBox="0 0 600 260" role="img" aria-label="Illustration comparing baseline and coordinated site demand">
              <path d="M20 210 C80 195 95 80 150 70 S235 205 290 190 S380 40 430 60 S520 190 580 150" fill="none" stroke="var(--status-warning)" strokeWidth="4" strokeDasharray="8 8" />
              <path d="M20 210 C80 195 95 145 150 135 S235 165 290 150 S380 120 430 125 S520 155 580 145" fill="none" stroke="var(--accent-secondary)" strokeWidth="5" />
              <path d="M20 112 H580" stroke="var(--text-muted)" strokeDasharray="5 7" />
              <text x="24" y="101" fill="var(--text-primary)" fontSize="12">Chosen site limit</text>
            </svg>
            <div className="landing-legend"><span>— Coordinated schedule</span><span>┄ Unmanaged example</span></div>
          </div>
          <div className="landing-visual-foot"><span>Google OR-Tools</span><span>EV requests</span><span>Site demand</span></div>
        </div>
      </section>

      <section className="landing-facts" id="about">
        <div><small>PROJECT</small><strong>TX-ELE-03</strong></div>
        <div><small>FOCUS</small><strong>EV charging coordination</strong></div>
        <div><small>BUILT FOR</small><strong>Apartments and IT parks</strong></div>
        <div><small>TEAM</small><strong>Electrical engineering · Software · Data</strong></div>
      </section>

      <section className="landing-section landing-live-preview" id="preview">
        <div className="landing-section-heading">
          <p className="landing-kicker">REAL PROTOTYPE OUTPUT</p>
          <h2>See the demo optimizer’s actual saved curves.</h2>
          <p>This chart is loaded from the isolated synthetic demo runs. It is not a screen capture or live meter data.</p>
        </div>
        {previewSite ? <div className="landing-preview-frame">
          <div className="landing-preview-summary">
            <label>Demo site<select className="field-input" value={previewSite.id} onChange={(event) => setPreviewSiteId(event.target.value)}>{demoPreview.sites.map((site) => <option key={site.id} value={site.id}>{site.name}</option>)}</select></label>
            <span>{previewSite.location}</span><span>{previewSite.status} optimizer run</span>
            <strong>Baseline peak {Number(previewSite.metrics.uncontrolled_peak_kw || 0).toFixed(1)} kW</strong>
            <strong>Coordinated peak {Number(previewSite.metrics.coordinated_peak_kw || 0).toFixed(1)} kW</strong>
            <small className="demo-synthetic-tag">{demoPreview.data_label}</small>
          </div>
          <Suspense fallback={<p className="muted" role="status">Loading chart data…</p>}><LoadChart labels={previewLabels} title={`${previewSite.name} · baseline and coordinated demand`} series={[
            { label: "Uncoordinated baseline", data: previewSite.baseline_kw, color: "var(--status-error)" },
            { label: "Coordinated schedule", data: previewSite.coordinated_kw, color: "var(--status-success)" },
          ]} /></Suspense>
        </div> : <div className="landing-preview-frame"><p className="muted">The demo preview is getting ready. The public illustration above is labelled as an example; use Explore Demo to open the full prototype.</p></div>}
      </section>

      <section className="landing-section" id="how">
        <div className="landing-section-heading">
          <p className="landing-kicker">HOW IT WORKS</p>
          <h2>From a few inputs to a schedule you can inspect.</h2>
          <p>Start with the site, add the vehicles that need a charge, then review the schedule and the trade-offs it makes.</p>
        </div>
        <div className="landing-steps">{steps.map(([number, title, copy]) => (
          <article key={number}><b>{number}</b><h3>{title}</h3><p>{copy}</p></article>
        ))}</div>
      </section>

      <section className="landing-section landing-dark-section" id="features">
        <div className="landing-section-heading">
          <p className="landing-kicker">MADE FOR THIS QUESTION</p>
          <h2>What can fit, and what still needs attention?</h2>
          <p>Explore the parts of the project that are ready today, without confusing a simulation for live equipment control.</p>
        </div>
        <div className="landing-feature-grid">{features.map(([icon, title, copy, status]) => (
          <article className="landing-feature" key={title}>
            <div className="landing-feature-top"><span className="landing-feature-icon" aria-hidden="true">{icon}</span><Status>{status}</Status></div>
            <h3>{title}</h3><p>{copy}</p>
            {status !== "Not connected" && <button type="button" className="landing-feature-link" onClick={onExplore}>Explore in demo →</button>}
          </article>
        ))}</div>
      </section>

      <section className="landing-section landing-benefits">
        <div className="landing-section-heading">
          <p className="landing-kicker">WHY COORDINATE?</p>
          <h2>Make the trade-offs easier to see.</h2>
        </div>
        <div className="landing-benefit-list">{benefits.map((item) => <p key={item}>{item}</p>)}</div>
        <p className="landing-disclaimer">MegaVolt is a scheduling and simulation prototype. It does not control chargers or protect electrical equipment. The site limit is an input for the scenario, not a verified equipment rating.</p>
      </section>

      <section className="landing-video-section" id="video">
        <div className="landing-section-heading">
          <p className="landing-kicker">PROJECT WALKTHROUGH</p>
          <h2>MegaVolt — Smart EV Charging Load Coordination System</h2>
          <p>See the charging requests, schedule and results in one guided tour.</p>
        </div>
        <div className="landing-video-frame">
          {video ? (
            <video controls playsInline preload="metadata" poster={videoPoster} aria-label="MegaVolt project walkthrough">
              <source src={video} type="video/mp4" />
              <track kind="captions" src={videoCaptions} srcLang="en-IN" label="English" default />
              Your browser does not support embedded video.
            </video>
          ) : (
            <div className="landing-video-placeholder">
              <div className="landing-play-icon" aria-hidden="true">▶</div>
              <h3>The walkthrough is on its way</h3>
              <p>The narrated project walkthrough is included with the prototype. You can also follow the <a href="/prototype-video-storyboard.md" target="_blank" rel="noreferrer">scene notes and recording outline</a>.</p>
              <a className="landing-outline-button" href="/prototype-video-storyboard.md" target="_blank" rel="noreferrer">Read the walkthrough outline</a>
            </div>
          )}
        </div>
        <p className="landing-video-meta">10 short chapters · English captions · Optimizer results use clearly labelled synthetic demo data. The video explains the prototype with animated diagrams and charts; it is not a screen recording.</p>
      </section>

      <section className="landing-section landing-stack">
        <div><p className="landing-kicker">BUILT WITH</p><h2>Tools chosen for the scheduling problem.</h2>
          <p>React · FastAPI · PostgreSQL · Google OR-Tools · Pandas · NumPy · Chart.js</p>
        </div>
        <a className="landing-outline-button" href="https://github.com/kumaribaishnabidas/MegaVolt" target="_blank" rel="noreferrer">View the project on GitHub ↗</a>
      </section>

      <section className="landing-section landing-documentation" id="documentation">
        <div className="landing-section-heading">
          <p className="landing-kicker">WANT THE DETAILS?</p>
          <h2>See how the prototype is put together.</h2>
          <p>Read about the model, data sources, constraints and what the current version can—and cannot—do.</p>
        </div>
        <div className="landing-resource-grid">
          <a href="https://github.com/kumaribaishnabidas/MegaVolt/blob/main/documentation.md" target="_blank" rel="noreferrer"><span>01</span><strong>Project documentation ↗</strong><small>Architecture, API, scheduling approach and limits.</small></a>
          <a href="https://github.com/kumaribaishnabidas/MegaVolt/blob/main/README.md" target="_blank" rel="noreferrer"><span>02</span><strong>Get started ↗</strong><small>Run the project on your own computer.</small></a>
          <a href="/prototype-video-storyboard.md" target="_blank" rel="noreferrer"><span>03</span><strong>Walkthrough notes ↗</strong><small>Chapters, narration and demo data notes.</small></a>
        </div>
      </section>

      <section className="landing-section landing-faq" id="faq">
        <div className="landing-section-heading"><p className="landing-kicker">GOOD TO KNOW</p><h2>Questions people often ask.</h2></div>
        <div>{faq.map(([question, answer]) => <details key={question}><summary>{question}</summary><p>{answer}</p></details>)}</div>
      </section>

      <section className="landing-final-cta">
        <p className="landing-kicker">TX-ELE-03 · EV CHARGING COORDINATION</p>
        <h2>Ready to see what the schedule can do?</h2>
        <p>Explore a scenario and inspect the results for yourself.</p>
        <div className="landing-actions">
          <button type="button" className="landing-button" onClick={onExplore}>Explore the demo →</button>
          <a className="landing-outline-button" href="#documentation">View documentation</a>
          <a className="landing-outline-button" href="#video">Watch prototype video</a>
        </div>
      </section>

      <footer className="landing-footer">
        <div className="landing-footer-brand"><BrandLogo className="landing-logo" /><strong>MegaVolt</strong><p>EV charging schedules made easier to understand.</p></div>
        <div><b>PRODUCT</b><a href="#home">Home</a><a href="#features">Features</a><button type="button" onClick={onExplore}>Explore demo</button></div>
        <div><b>RESOURCES</b><a href="#documentation">Documentation</a><a href="https://github.com/kumaribaishnabidas/MegaVolt/blob/main/README.md" target="_blank" rel="noreferrer">User guide</a><a href="#video">Prototype video</a><a href="https://github.com/kumaribaishnabidas/MegaVolt" target="_blank" rel="noreferrer">GitHub repository</a></div>
        <div><b>PROJECT</b><a href="#about">About TX-ELE-03</a><a href="#how">Research approach</a><a href="#documentation">Technology stack</a><a href="mailto:megavolt2124@gmail.com">Contact</a></div>
        <div><b>LEGAL</b>
          <a href="/privacy" onClick={(event) => { event.preventDefault(); onNavigate?.("privacy"); }}>Privacy policy</a>
          <a href="/terms" onClick={(event) => { event.preventDefault(); onNavigate?.("terms"); }}>Terms of service</a>
          <button type="button" onClick={() => setLegalPage("security")}>Security notes</button>
          <button type="button" onClick={() => window.dispatchEvent(new Event("megavolt:open-cookie-settings"))}>Cookie preferences</button>
        </div>
      </footer>
      <div className="landing-footer-bottom"><div className="landing-footer-locale"><span aria-hidden="true">◎</span> English <span aria-hidden="true">⌄</span></div><div className="landing-footer-social"><a href="https://github.com/kumaribaishnabidas/MegaVolt" target="_blank" rel="noreferrer" aria-label="GitHub">GitHub</a><a href="mailto:megavolt2124@gmail.com" aria-label="Email">✉</a><span>TX-ELE-03 · MegaVolt prototype</span></div><p>© 2026 MegaVolt · Educational prototype</p></div>
    </main>
  );
}

function Status({ children }) {
  return <span className="landing-status">{children}</span>;
}

