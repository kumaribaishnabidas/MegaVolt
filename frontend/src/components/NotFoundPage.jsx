import BrandLogo from "./BrandLogo";
import ThemeToggle from "./ThemeToggle";

export default function NotFoundPage({ onHome, theme, onToggleTheme }) {
  return (
    <main className="legal-page launch-not-found">
      <header className="launch-legal-header">
        <a href="/" onClick={(event) => { event.preventDefault(); onHome(); }} className="launch-legal-brand" aria-label="MegaVolt home">
          <BrandLogo className="landing-logo" /><span>MegaVolt</span>
        </a>
        <ThemeToggle theme={theme} onToggle={onToggleTheme} />
      </header>
      <section className="launch-not-found-content">
        <p className="landing-kicker">MEGAVOLT · TX-ELE-03</p>
        <p className="launch-not-found-code">404</p>
        <h1>This page is unavailable.</h1>
        <p>The address may have changed, or the page may no longer exist.</p>
        <button type="button" className="landing-button" onClick={onHome}>Return to homepage</button>
      </section>
    </main>
  );
}
