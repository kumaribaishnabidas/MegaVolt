export default function ThemeToggle({ theme, onToggle }) {
  return <button type="button" className="theme-toggle" onClick={onToggle} aria-pressed={theme === "light"}>
    <span aria-hidden="true">{theme === "dark" ? "Light" : "Dark"}</span>
    <span>{theme === "dark" ? "Light mode" : "Dark mode"}</span>
  </button>;
}
