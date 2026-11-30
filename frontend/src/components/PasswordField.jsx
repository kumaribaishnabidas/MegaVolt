import { useId, useState } from "react";

function EyeIcon({ crossed }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-4 w-4"
    >
      {crossed ? (
        <>
          <path d="m3 3 18 18" />
          <path d="M10.6 10.6a2 2 0 0 0 2.8 2.8" />
          <path d="M9.9 5.2A10.9 10.9 0 0 1 12 5c7 0 10 7 10 7a17 17 0 0 1-2.2 3.2" />
          <path d="M6.1 6.1C3.5 7.9 2 12 2 12s3 7 10 7a10.9 10.9 0 0 0 5.1-1.2" />
        </>
      ) : (
        <>
          <path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z" />
          <circle cx="12" cy="12" r="3" />
        </>
      )}
    </svg>
  );
}

/**
 * Password input with an accessible, independent show/hide control.
 * The toggle never submits the form and never alters the entered value.
 */
export default function PasswordField({
  label = "Password",
  value,
  onChange,
  name = "password",
  autoComplete = "current-password",
  required = true,
  maxLength = 256,
  disabled = false,
  autoFocus = false,
  describedBy,
}) {
  const id = useId();
  const [visible, setVisible] = useState(false);
  const toggleLabel = visible ? "Hide password" : "Show password";

  return (
    <div className="field-label">
      <label htmlFor={id}>{label}</label>
      <span className="password-control">
        <input
          id={id}
          name={name}
          className="field-input password-input"
          type={visible ? "text" : "password"}
          autoComplete={autoComplete}
          value={value}
          onChange={onChange}
          required={required}
          maxLength={maxLength}
          disabled={disabled}
          autoFocus={autoFocus}
          aria-describedby={describedBy}
        />
        <button
          type="button"
          className="password-toggle"
          aria-label={toggleLabel}
          aria-pressed={visible}
          title={toggleLabel}
          disabled={disabled}
          onClick={() => setVisible((current) => !current)}
        >
          <EyeIcon crossed={visible} />
        </button>
      </span>
    </div>
  );
}
