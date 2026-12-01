import BrandLogo from "../components/BrandLogo";
import ThemeToggle from "../components/ThemeToggle";

function AccountShell({ title, subtitle, theme, onToggleTheme, onBack, children }) {
  return <main className="account-page">
    <header className="account-page-header"><button type="button" aria-label="Back to MegaVolt" onClick={onBack}><BrandLogo className="h-12 w-auto" /><span>MegaVolt</span></button><ThemeToggle theme={theme} onToggle={onToggleTheme} /></header>
    <section className="account-card"><p className="landing-kicker">MEGAVOLT ACCOUNT</p><h1>{title}</h1><p className="account-subtitle">{subtitle}</p>{children}</section>
  </main>;
}

export function ProfilePage({ user, theme, onToggleTheme, onBack, onSignOut }) {
  const role = (user?.role || "viewer").replaceAll("_", " ");
  return <AccountShell title="Your profile" subtitle="A quick look at the account and access used for this MegaVolt session." theme={theme} onToggleTheme={onToggleTheme} onBack={onBack}>
    <dl className="account-details">
      <div><dt>Account</dt><dd>{user?.display_name || user?.username || "MegaVolt user"}</dd></div>
      <div><dt>Sign-in name</dt><dd>{user?.username || "Not available"}</dd></div>
      <div><dt>Access role</dt><dd className="account-role">{role}</dd></div>
      <div><dt>Workspace</dt><dd>{user?.demo_mode ? "Judge demo · synthetic data" : "MegaVolt project workspace"}</dd></div>
    </dl>
    {user?.demo_mode && <p className="account-note">This demo profile is one of the seeded identities. Its access remains limited to the isolated demo organization.</p>}
    <div className="account-actions"><button type="button" className="secondary-button" onClick={onBack}>Back to dashboard</button><button type="button" className="primary-button" onClick={onSignOut}>Sign out</button></div>
  </AccountShell>;
}

export function LogoutPage({ theme, onToggleTheme, onCancel, onConfirm }) {
  return <AccountShell title="Sign out of MegaVolt?" subtitle="Your current session will be cleared from this device." theme={theme} onToggleTheme={onToggleTheme} onBack={onCancel}>
    <p className="account-note">You can sign in again or start a fresh demo session whenever you’re ready.</p>
    <div className="account-actions"><button type="button" className="secondary-button" onClick={onCancel}>Stay signed in</button><button type="button" className="primary-button" onClick={onConfirm}>Sign out</button></div>
  </AccountShell>;
}

