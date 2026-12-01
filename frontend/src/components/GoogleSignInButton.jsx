import { useEffect, useRef, useState } from "react";

let identityScriptPromise;

function loadGoogleIdentityServices() {
  if (window.google?.accounts?.id) return Promise.resolve();
  if (!identityScriptPromise) {
    identityScriptPromise = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "https://accounts.google.com/gsi/client";
      script.async = true;
      script.defer = true;
      script.onload = resolve;
      script.onerror = () => reject(new Error("Google sign-in couldn’t load. Check your connection and try again."));
      document.head.appendChild(script);
    });
  }
  return identityScriptPromise;
}

export default function GoogleSignInButton({ clientId, onCredential, disabled = false }) {
  const buttonRef = useRef(null);
  const onCredentialRef = useRef(onCredential);
  const [message, setMessage] = useState("Loading Google sign-in…");
  onCredentialRef.current = onCredential;

  useEffect(() => {
    let active = true;
    loadGoogleIdentityServices().then(() => {
      if (!active || !buttonRef.current) return;
      window.google.accounts.id.initialize({
        client_id: clientId,
        callback: ({ credential }) => {
          if (credential) onCredentialRef.current(credential);
        },
      });
      window.google.accounts.id.renderButton(buttonRef.current, {
        theme: "outline",
        size: "large",
        type: "standard",
        text: "continue_with",
        shape: "rectangular",
        logo_alignment: "left",
        width: Math.min(320, Math.max(220, Math.floor(buttonRef.current.getBoundingClientRect().width))),
      });
      setMessage("");
    }).catch((error) => {
      if (active) setMessage(error.message || "Google sign-in is unavailable. Please try again.");
    });
    return () => { active = false; };
  }, [clientId]);

  return (
    <div className={`google-signin-wrap${disabled ? " is-disabled" : ""}`} aria-busy={Boolean(message)} aria-disabled={disabled}>
      <div ref={buttonRef} className="google-signin-button" />
      {message && <p className="google-signin-message" role="status">{message}</p>}
    </div>
  );
}
