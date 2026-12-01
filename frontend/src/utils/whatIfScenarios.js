const ALLOWED_MULTIPLIERS = [0.5, 0.75, 1, 1.25, 1.5];

export function applyChargerPowerMultiplier(scenario, multiplier) {
  const factor = Number(multiplier);
  if (!Number.isFinite(factor) || !ALLOWED_MULTIPLIERS.includes(factor)) {
    throw new Error("Choose a supported charger-power scenario.");
  }
  if (!scenario || !Array.isArray(scenario.evs) || scenario.evs.length === 0) {
    throw new Error("A scenario with at least one EV request is required.");
  }
  return {
    ...scenario,
    evs: scenario.evs.map((ev) => ({
      ...ev,
      max_power_kw: Number(Math.min(350, Number(ev.max_power_kw) * factor).toFixed(4)),
    })),
  };
}

export function scenarioCsvCell(value) {
  if (value == null) return "";
  let text = String(value);
  if (/^[\s\u0000-\u001f]*[=+\-@]/.test(text)) text = "'" + text;
  return '"' + text.replace(/"/g, '""') + '"';
}
