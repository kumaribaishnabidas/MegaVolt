function csvCell(value) {
  if (value === null || value === undefined) return "";
  let text = String(value);
  if (/^[\\s\\u0000-\\u001f]*[=+\\-@]/.test(text)) text = "'" + text;
  return '"' + text.replace(/"/g, '""') + '"';
}

const COLUMNS = [
  "record_type", "exported_at", "slot", "building_load_kw", "ev_charge_kw",
  "solar_generation_kw", "tariff_per_kwh", "carbon_intensity_kg_per_kwh",
  "solar_factor", "tariff_factor", "carbon_factor", "total_solar_energy_kwh",
  "total_grid_energy_kwh", "peak_grid_import_kw", "estimated_grid_cost",
  "estimated_grid_emissions_kg_co2e", "final_battery_soc_kwh",
  "slot_minutes", "assumption_note",
];

export function energySensitivityCsv(payload, result, exportedAt = new Date().toISOString()) {
  if (!payload || !result || !Array.isArray(result.combinations)) {
    throw new Error("A completed sensitivity result and its input assumptions are required.");
  }
  const rows = [{
    record_type: "metadata",
    exported_at: exportedAt,
    slot_minutes: payload.slot_minutes,
    assumption_note: result.assumption_note,
  }];
  const slotCount = payload.building_load_kw.length;
  for (let slot = 0; slot < slotCount; slot += 1) {
    rows.push({
      record_type: "input_slot",
      exported_at: exportedAt,
      slot,
      building_load_kw: payload.building_load_kw[slot],
      ev_charge_kw: payload.ev_charge_kw[slot],
      solar_generation_kw: payload.solar_generation_kw[slot],
      tariff_per_kwh: payload.tariff_per_kwh[slot],
      carbon_intensity_kg_per_kwh: payload.carbon_intensity_kg_per_kwh[slot],
      slot_minutes: payload.slot_minutes,
    });
  }
  for (const row of result.combinations) {
    rows.push({ ...row, record_type: "scenario", exported_at: exportedAt, slot_minutes: payload.slot_minutes });
  }
  return [
    COLUMNS.join(","),
    ...rows.map((row) => COLUMNS.map((column) => csvCell(row[column])).join(",")),
  ].join("\\r\\n");
}

export function energySensitivityJson(payload, result, exportedAt = new Date().toISOString()) {
  if (!payload || !result || !Array.isArray(result.combinations)) {
    throw new Error("A completed sensitivity result and its input assumptions are required.");
  }
  return JSON.stringify({
    export_schema: "megavolt.energy-sensitivity.v1",
    exported_at: exportedAt,
    provenance: "user_supplied_scenario_assumptions",
    inputs: payload,
    result,
    interpretation: {
      optimizer_schedule_modified: false,
      measured_site_data: false,
      live_tariff_or_grid_factor_data: false,
      note: result.assumption_note,
    },
  }, null, 2);
}
