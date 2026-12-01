import { useState } from "react";
import BrandLogo from "./BrandLogo";

const features = [
  ["Plan around the whole site", "See how building demand and EV charging requests fit under a chosen site limit.", "Ready to explore"],
  ["Give every vehicle a fair window", "Set arrival time, departure time, charger power and the energy each vehicle needs.", "Ready to explore"],
  ["Compare the before and after", "See an unmanaged baseline beside the coordinated schedule, including any energy that could not be delivered.", "Ready to explore"],
  ["Keep a clear record", "Review saved simulations and compare results from earlier scenarios.", "Ready to explore"],
  ["Understand the numbers", "Use load summaries and forecasts to make each scenario easier to interpret.", "Ready to explore"],
  ["Ask about the project", "Get help understanding the model and saved results when the assistant is available.", "Sign-in required"],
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
  ["Does it control real chargers?", "No. MegaVolt creates and compares schedules. It does not send commands to chargers, trip breakers or provide electrical protection."],
  ["Are the example readings real?", "No. The built-in examples are synthetic. Use verified site data for real planning, and treat results as software simulations."],
  ["What does the site limit mean?", "It is a scheduling setting supplied for a scenario. It is not a transformer rating, sanctioned load or safety certification."],
  ["Who can use the dashboard?", "The dashboard requires an account approved by the project administrator. Google sign-in is being configured for approved accounts."],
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

export default function PublicLanding({ onExplore, onLogin }) {
  const [legalPage, setLegalPage] = useState(null);
  const video = import.meta.env.VITE_PROTOTYPE_VIDEO_URL?.trim();
  if (legalPage) return <LegalPage page={legalPage} onBack={() => setLegalPage(null)} />;

  return (
    <main className="landing-page">
      <header className="landing-nav">
        <nav className="landing-links" aria-label="Main navigation">
          <a href="#home">Home</a>
          <a href="#features">What it does</a>
          <a href="#how">How it works</a>
          <a href="#about">About the project</a>
          <a href="#video">Walkthrough</a>
          <a href="#faq">Questions</a>
        </nav>
        <div className="landing-nav-actions">
          <button type="button" className="landing-link-button" onClick={onLogin}>Sign in</button>
          <button type="button" className="landing-button landing-button-small" onClick={onExplore}>Explore the demo</button>
        </div>
        <details className="landing-mobile-menu">
          <summary aria-label="Open navigation">☰</summary>
          <nav aria-label="Main navigation">
            <a href="#features">What it does</a><a href="#how">How it works</a><a href="#about">About the project</a>
            <a href="#video">Walkthrough</a><a href="#faq">Questions</a>
            <button type="button" onClick={onLogin}>Sign in</button>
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
          <h2>One clearer view of building demand and EV charging requests.</h2>
          <p className="landing-lead">MegaVolt helps you explore what happens when several vehicles need to charge at once. Set the site’s demand and charging limits, then compare a coordinated schedule with an unmanaged baseline.</p>
          <div className="landing-actions">
            <button type="button" className="landing-button" onClick={onExplore}>Explore the demo →</button>
            <a className="landing-outline-button" href="#video">See how it works ↓</a>
          </div>
          <p className="landing-note">A student engineering project from Bhubaneswar, Odisha</p>
        </div>
        <div className="landing-hero-visual">
          <div className="landing-visual-top"><span>ONE SITE. MANY CHARGING REQUESTS.</span><span>SIMULATION</span></div>
          <div className="landing-grid-art">
            <p>Illustrative example — not measured site data</p>
            <svg viewBox="0 0 600 260" role="img" aria-label="Illustration comparing baseline and coordinated site demand">
              <path d="M20 210 C80 195 95 80 150 70 S235 205 290 190 S380 40 430 60 S520 190 580 150" fill="none" stroke="#fb923c" strokeWidth="4" strokeDasharray="8 8" />
              <path d="M20 210 C80 195 95 145 150 135 S235 165 290 150 S380 120 430 125 S520 155 580 145" fill="none" stroke="#22d3ee" strokeWidth="5" />
              <path d="M20 112 H580" stroke="#94a3b8" strokeDasharray="5 7" />
              <text x="24" y="101" fill="#cbd5e1" fontSize="12">Chosen site limit</text>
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
        <div className="landing-feature-grid">{features.map(([title, copy, status]) => (
          <article className="landing-feature" key={title}>
            <div className="landing-feature-top"><span>MEGAVOLT</span><Status>{status}</Status></div>
            <h3>{title}</h3><p>{copy}</p>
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
          <h2>Take a closer look at MegaVolt.</h2>
          <p>See the charging requests, schedule and results in one guided tour.</p>
        </div>
        <div className="landing-video-frame">
          {video ? (
            <video controls playsInline preload="metadata" poster={import.meta.env.VITE_PROTOTYPE_VIDEO_POSTER || undefined} aria-label="MegaVolt project walkthrough">
              <source src={video} />
              {import.meta.env.VITE_PROTOTYPE_VIDEO_CAPTIONS && <track kind="captions" src={import.meta.env.VITE_PROTOTYPE_VIDEO_CAPTIONS} srcLang="en" label="English" default />}
              Your browser does not support embedded video.
            </video>
          ) : (
            <div className="landing-video-placeholder">
              <div className="landing-play-icon" aria-hidden="true">▶</div>
              <h3>The walkthrough is on its way</h3>
              <p>A recording of the actual prototype will appear here. Until then, you can follow the <a href="/prototype-video-storyboard.md" target="_blank" rel="noreferrer">walkthrough outline</a>.</p>
              <a className="landing-outline-button" href="/prototype-video-storyboard.md" target="_blank" rel="noreferrer">Read the walkthrough outline</a>
            </div>
          )}
        </div>
        <p className="landing-video-meta">We’ll label the demo data clearly and show the real prototype workflow.</p>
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
          <a href="/prototype-video-storyboard.md" target="_blank" rel="noreferrer"><span>03</span><strong>Walkthrough outline ↗</strong><small>The planned scenes for the project video.</small></a>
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
          <button type="button" className="landing-outline-button" onClick={onLogin}>Sign in</button>
        </div>
      </section>

      <footer className="landing-footer">
        <div className="landing-footer-brand"><BrandLogo className="landing-logo" /><strong>MegaVolt</strong><p>EV charging schedules made easier to understand.</p></div>
        <div><b>EXPLORE</b><a href="#home">Home</a><a href="#features">What it does</a><a href="#how">How it works</a><button type="button" onClick={onExplore}>Open the demo</button></div>
        <div><b>PROJECT</b><a href="#about">About TX-ELE-03</a><a href="#faq">Questions</a><a href="mailto:megavolt2124@gmail.com">Contact the MegaVolt team</a><button type="button" onClick={onLogin}>Sign in</button></div>
        <div><b>RESOURCES</b><a href="https://github.com/kumaribaishnabidas/MegaVolt/blob/main/documentation.md" target="_blank" rel="noreferrer">Project documentation</a><a href="/prototype-video-storyboard.md" target="_blank" rel="noreferrer">Walkthrough outline</a><a href="https://github.com/kumaribaishnabidas/MegaVolt" target="_blank" rel="noreferrer">GitHub repository</a></div>
        <div><b>POLICIES</b>
          <button type="button" onClick={() => setLegalPage("privacy")}>Privacy overview</button>
          <button type="button" onClick={() => setLegalPage("terms")}>Terms of use</button>
          <button type="button" onClick={() => setLegalPage("security")}>Security notes</button>
        </div>
      </footer>
    </main>
  );
}

function Status({ children }) {
  return <span className="landing-status">{children}</span>;
}
