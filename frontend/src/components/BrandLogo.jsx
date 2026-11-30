import React from "react";

export default function BrandLogo({ className = "", compact = false }) {
  return (
    <img
      src="/megavolt-logo.svg"
      alt="MegaVolt"
      className={`megavolt-logo ${compact ? "megavolt-logo-compact" : ""} ${className}`.trim()}
      width="192"
      height="135"
      decoding="async"
      fetchPriority="high"
    />
  );
}
