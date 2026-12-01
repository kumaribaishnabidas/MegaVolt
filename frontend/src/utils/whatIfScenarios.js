const ALLOWED_FLEET_FACTORS = [1, 1.5, 2, 3];

export function scaleScenarioFleet(scenario, multiplier) {
  const factor = Number(multiplier);
  if (!Number.isFinite(factor) || !ALLOWED_FLEET_FACTORS.includes(factor)) {
    throw new Error("Choose a supported fleet-size scenario.");
  }
  if (!scenario || !Array.isArray(scenario.evs) || scenario.evs.length === 0) {
    throw new Error("A scenario with at least one EV request is required.");
  }
  const targetCount = Math.ceil(scenario.evs.length * factor);
  if (targetCount > 500) {
    throw new Error("Scaled fleet would exceed the optimizer limit of 500 EV requests.");
  }
  const evs = scenario.evs.map((ev) => ({ ...ev }));
  for (let index = evs.length; index < targetCount; index += 1) {
    const template = scenario.evs[index % scenario.evs.length];
    const candidate = `scaled-${index + 1}-${String(template.id).slice(0, 60)}`;
    evs.push({ ...template, id: candidate.length <= 80 ? candidate : `scaled-${index + 1}` });
  }
  return { ...scenario, evs };
}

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
