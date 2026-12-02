export default function ThemeToggle({ theme, onToggle }) {
  const nextTheme = theme === "dark" ? "light" : "dark";
  return <button type="button" className="theme-toggle" onClick={onToggle} aria-label={`Switch to ${nextTheme} mode`} aria-pressed={theme === "light"}>
    <span aria-hidden="true" className="theme-toggle-mark">{theme === "dark" ? "DARK" : "LIGHT"}</span>
    <span>{theme === "dark" ? "Light mode" : "Dark mode"}</span>
  </button>;
}

