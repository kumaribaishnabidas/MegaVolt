export default function EVAnimation() {
  return (
    <div className="ev-background-motion" aria-hidden="true">
      <div className="ev-background-car">
        <svg viewBox="0 0 900 330" role="presentation" focusable="false">
          <defs>
            <linearGradient id="ev-body" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="var(--foam)" />
              <stop offset=".48" stopColor="var(--accent-secondary)" />
              <stop offset="1" stopColor="var(--accent-primary)" />
            </linearGradient>
            <linearGradient id="ev-glass" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="var(--foam)" stopOpacity=".92" />
              <stop offset="1" stopColor="var(--mid-dark)" stopOpacity=".92" />
            </linearGradient>
          </defs>
          <ellipse cx="456" cy="284" rx="355" ry="22" fill="var(--abyss)" opacity=".32" />
          <path d="M92 231 L112 185 Q126 160 164 151 L258 132 L341 69 Q365 49 405 47 L572 47 Q611 48 643 81 L713 151 L780 168 Q811 177 822 207 L829 245 Q830 265 808 271 L765 276 L136 276 L91 263 Q78 253 92 231Z" fill="url(#ev-body)" stroke="var(--foam)" strokeWidth="5" />
          <path d="M285 128 L359 76 Q376 65 405 65 L481 65 L481 137Z" fill="url(#ev-glass)" stroke="var(--foam)" strokeWidth="4" />
          <path d="M500 65 L568 65 Q594 66 615 88 L674 145 L500 137Z" fill="url(#ev-glass)" stroke="var(--foam)" strokeWidth="4" />
          <path d="M494 67 L494 139" stroke="var(--foam)" strokeWidth="5" />
          <path d="M152 177 Q222 157 275 151 L682 158" fill="none" stroke="var(--foam)" strokeOpacity=".55" strokeWidth="5" />
          <path d="M113 218 L163 218" stroke="var(--foam)" strokeWidth="13" strokeLinecap="round" />
          <path d="M759 205 L811 214" stroke="var(--status-error)" strokeWidth="13" strokeLinecap="round" />
          <path d="M710 178 L746 185" stroke="var(--foam)" strokeWidth="5" strokeLinecap="round" />
          <rect x="330" y="179" width="165" height="55" rx="17" fill="var(--deep)" opacity=".75" />
          <path d="M415 186 L393 214 H416 L403 233 L446 202 H421 L435 186Z" fill="var(--shallow)" />
          <circle cx="239" cy="265" r="57" fill="var(--abyss)" stroke="var(--text-muted)" strokeWidth="9" />
          <circle cx="239" cy="265" r="31" fill="var(--shallow)" stroke="var(--foam)" strokeWidth="6" />
          <circle cx="239" cy="265" r="9" fill="var(--mid-dark)" />
          <circle cx="676" cy="265" r="57" fill="var(--abyss)" stroke="var(--text-muted)" strokeWidth="9" />
          <circle cx="676" cy="265" r="31" fill="var(--shallow)" stroke="var(--foam)" strokeWidth="6" />
          <circle cx="676" cy="265" r="9" fill="var(--mid-dark)" />
          <path d="M95 247 Q450 287 827 245" fill="none" stroke="var(--foam)" strokeOpacity=".5" strokeWidth="4" />
        </svg>
      </div>
      <span className="ev-background-road" />
    </div>
  );
}
