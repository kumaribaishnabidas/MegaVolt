import { useEffect, useState } from "react";
import { api } from "../services/api";
import MetricCard from "../components/MetricCard";
import Notice from "../components/Notice";
import EnergySensitivity from "../components/EnergySensitivity";
import LoadChart from "../components/LoadChart";
import { compareEveningPeakRuns } from "../utils/eveningPeakComparison";
import { buildEveningPeakComparisonCsv } from "../utils/eveningPeakComparisonReport";
import { buildBenchmarkTrend, BENCHMARK_TREND_METRICS } from "../utils/benchmarkTrends";
import { compareResearchExperiments } from "../utils/researchExperimentComparison";
import { buildResearchComparisonCsv, buildResearchComparisonPrintHtml } from "../utils/researchComparisonReport";

const initial = {
  building: "28, 34, 31, 26",
  ev: "8, 12, 10, 6",
  solar: "0, 8, 14, 4",
  tariff: "6.5, 6.5, 9, 7",
  carbon: "0.72, 0.70, 0.66, 0.71",
  requested: "20, 15, 12",
  delivered: "18, 15, 6",
  baseline: "36, 46, 41, 32",
  candidate: "30, 38, 35, 29",
  siteLimit: "50",
  slotMinutes: "60",
  batteryCapacity: "20",
  initialSoc: "8",
  batteryCharge: "5",
  batteryDischarge: "5",
};

function parseSeries(value, label) {
  const values = value.split(",").map((part) => Number(part.trim()));
  if (!values.length || values.some((number) => !Number.isFinite(number) || number < 0)) {
    throw new Error(label + " must be a comma-separated list of finite, non-negative numbers.");
  }
  return values;
}


function downloadEveningBenchmarkCsv(result) {
  const headers = [
    "slot", "time_label", "unmanaged_total_load_kw", "coordinated_total_load_kw",
    "unmanaged_transformer_loading_percent", "coordinated_transformer_loading_percent",
    "unmanaged_phase_a_kw", "unmanaged_phase_b_kw", "unmanaged_phase_c_kw",
    "coordinated_phase_a_kw", "coordinated_phase_b_kw", "coordinated_phase_c_kw",
    "unmanaged_voltage_drop_percent", "coordinated_voltage_drop_percent",
    "unmanaged_hotspot_c", "coordinated_hotspot_c",
  ];
  const rows = [headers];
  result.unmanaged.slots.forEach((before, index) => {
    const after = result.coordinated.slots[index];
    const phaseSum = (slot) => slot.phase_load_kw.A + slot.phase_load_kw.B + slot.phase_load_kw.C;
    const minutes = index * result.time_window.slot_minutes;
    const time = String(18 + Math.floor(minutes / 60)).padStart(2, "0") + ":" + String(minutes % 60).padStart(2, "0");
    rows.push([
      index, time, phaseSum(before), phaseSum(after),
      before.transformer_loading_percent, after.transformer_loading_percent,
      before.phase_load_kw.A, before.phase_load_kw.B, before.phase_load_kw.C,
      after.phase_load_kw.A, after.phase_load_kw.B, after.phase_load_kw.C,
      before.estimated_feeder_voltage_drop_percent, after.estimated_feeder_voltage_drop_percent,
      before.estimated_winding_hotspot_temperature_c, after.estimated_winding_hotspot_temperature_c,
    ]);
  });
  const csv = rows.map((row) => row.map((value) => {
    const text = String(value ?? "");
    return '"' + text.replace(/"/g, '""') + '"';
  }).join(",")).join("\r\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = "megavolt-evening-peak-benchmark-" + result.scenario + ".csv";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

function downloadEveningPeakComparisonReport(left, right, comparison) {
  const csv = buildEveningPeakComparisonCsv(left, right, comparison);
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = "megavolt-evening-peak-comparison-" + left.id + "-vs-" + right.id + ".csv";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}


function downloadResearchComparisonCsv(left, right, comparison) {
  const csv = buildResearchComparisonCsv(left, right, comparison);
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = "megavolt-research-groups-" + left.id + "-vs-" + right.id + ".csv";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

function printResearchComparisonPdf(left, right, comparison) {
  const printWindow = window.open("", "_blank");
  if (!printWindow) {
    window.alert("Allow pop-ups for this site to print or save the research report as PDF.");
    return;
  }
  printWindow.document.open();
  printWindow.document.write(buildResearchComparisonPrintHtml(left, right, comparison));
  printWindow.document.close();
  printWindow.focus();
  printWindow.print();
}

function Field({ label, value, onChange, hint }) {
  return <label className="field-label block">{label}
    <input className="field-input mt-2 w-full" value={value} onChange={(event) => onChange(event.target.value)} />
    {hint && <span className="mt-1 block text-xs font-normal text-slate-500">{hint}</span>}
  </label>;
}


function BenchmarkExperimentDashboard({ runs }) {
  const [scenario, setScenario] = useState("all");
  const filtered = runs.filter((run) => scenario === "all" || run.scenario === scenario);
  const metrics = BENCHMARK_TREND_METRICS.map((metric) => buildBenchmarkTrend(runs, metric.key, scenario));
  const provenance = [...new Set(filtered.map((run) => run.data_provenance || "unspecified"))];
  const configSignatures = new Set(filtered.map((run) => JSON.stringify([
    run.configuration?.ev_count, run.configuration?.transformer_rating_kva,
    run.configuration?.site_grid_import_ceiling_kw, run.configuration?.time_window?.slot_minutes,
    run.configuration?.time_window?.slot_count, run.solver_seed,
  ])));
  const chartColors = ["#38bdf8", "#a78bfa", "#34d399", "#fbbf24"];
  return <section className="panel p-4 space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><h4 className="font-semibold text-white">Benchmark experiment dashboard</h4><p className="muted mt-1 text-sm">Trend views from saved benchmark summaries, ordered by creation time.</p></div>
      <label className="field-label">Scenario
        <select className="field-input mt-1" value={scenario} onChange={(event) => setScenario(event.target.value)}>
          <option value="all">All scenarios</option><option value="apartment">Residential apartment</option><option value="it_park">IT park campus</option>
        </select>
      </label>
    </div>
    {filtered.length === 0 ? <p className="muted text-sm">No saved runs match this scenario filter.</p> : <>
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-lg border border-slate-700/60 p-3"><p className="muted text-xs">Saved runs</p><p className="mt-1 text-2xl font-semibold">{filtered.length}</p></div>
        <div className="rounded-lg border border-slate-700/60 p-3"><p className="muted text-xs">Scenarios represented</p><p className="mt-1 text-2xl font-semibold">{new Set(filtered.map((run) => run.scenario)).size}</p></div>
        <div className="rounded-lg border border-slate-700/60 p-3"><p className="muted text-xs">Configuration groups</p><p className="mt-1 text-2xl font-semibold">{configSignatures.size}</p></div>
      </div>
      {(configSignatures.size > 1 || provenance.length > 1) && <div className="rounded-lg border border-amber-500/30 p-3 text-sm text-amber-200">These runs use different configurations or data provenance. Treat the charts as exploratory trends, not controlled like-for-like comparisons.</div>}
      <div className="grid gap-4 xl:grid-cols-2">
        {metrics.map((metric, index) => <div className="rounded-lg border border-slate-700/50 p-3" key={metric.key}>
          <div className="mb-2 flex items-baseline justify-between gap-2"><h5 className="text-sm font-medium">{metric.label}</h5><span className="muted text-xs">{metric.availableCount}/{metric.points.length} values</span></div>
          <LoadChart title="" labels={metric.points.map((point) => point.label)} yAxisTitle={metric.unit || "Index"} series={[{ label: metric.label, color: chartColors[index], data: metric.points.map((point) => point.value) }]} />
        </div>)}
      </div>
      <details className="text-sm"><summary className="cursor-pointer text-slate-300">Inspect runs included in these trends</summary>
        <div className="mt-2 overflow-x-auto"><table className="w-full text-left text-xs">
          <thead><tr className="text-slate-500"><th className="py-2 pr-3">Run</th><th className="pr-3">Created</th><th className="pr-3">EVs</th><th className="pr-3">Transformer</th><th className="pr-3">Site ceiling</th><th>Solver / provenance</th></tr></thead>
          <tbody>{metrics[0].points.map((point) => <tr key={point.id} className="border-t border-slate-700/40">
            <td className="py-2 pr-3">{point.label}</td><td className="pr-3">{point.created_at ? new Date(point.created_at).toLocaleString() : "—"}</td><td className="pr-3">{point.ev_count ?? "—"}</td><td className="pr-3">{point.transformer_rating_kva ?? "—"} kVA</td><td className="pr-3">{point.site_limit_kw ?? "—"} kW</td><td>{point.solver_status} · {point.data_provenance}</td>
          </tr>)}</tbody>
        </table></div>
      </details>
    </>}
    <p className="muted text-xs">Only saved summary records are charted; no raw slot traces are inferred. Estimated transformer, phase, feeder and hotspot metrics remain simplified screening outputs.</p>
  </section>;
}

export default function EnergyIntelligence() {
  const [values, setValues] = useState(initial);
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [savedRuns, setSavedRuns] = useState([]);
  const [selectedSavedRun, setSelectedSavedRun] = useState("");
  const [savedSolar, setSavedSolar] = useState("");
  const [savedTariff, setSavedTariff] = useState("");
  const [savedCarbon, setSavedCarbon] = useState("");
  const [savedAnalysis, setSavedAnalysis] = useState(null);
  const [savedBusy, setSavedBusy] = useState(false);
  const [savedError, setSavedError] = useState("");
  const [electricalInputs, setElectricalInputs] = useState({
    phaseA: "24, 30, 35, 38", phaseB: "22, 28, 33, 36", phaseC: "20, 27, 32, 34",
    voltage: "415", powerFactor: "0.95", feederLength: "0.18", resistance: "0.38", reactance: "0.08",
    transformerRating: "250", ambient: "35", oilRise: "55", windingRise: "25",
    oilTau: "180", windingTau: "7",
  });
  const [electricalResult, setElectricalResult] = useState(null);
  const [electricalBusy, setElectricalBusy] = useState(false);
  const [electricalError, setElectricalError] = useState("");
  const [benchmarkType, setBenchmarkType] = useState("apartment");
  const [benchmarkEvCount, setBenchmarkEvCount] = useState("12");
  const [benchmarkTransformer, setBenchmarkTransformer] = useState("160");
  const [benchmarkSiteLimit, setBenchmarkSiteLimit] = useState("118");
  const [benchmarkResult, setBenchmarkResult] = useState(null);
  const [benchmarkBusy, setBenchmarkBusy] = useState(false);
  const [benchmarkError, setBenchmarkError] = useState("");
  const [benchmarkHistory, setBenchmarkHistory] = useState([]);
  const [benchmarkHistoryError, setBenchmarkHistoryError] = useState("");
  const [benchmarkSaveBusy, setBenchmarkSaveBusy] = useState(false);
  const [benchmarkRunName, setBenchmarkRunName] = useState("Evening peak benchmark");
  const [benchmarkCompareLeft, setBenchmarkCompareLeft] = useState("");
  const [benchmarkCompareRight, setBenchmarkCompareRight] = useState("");
  const [benchmarkComparison, setBenchmarkComparison] = useState(null);
  const [researchExperiments, setResearchExperiments] = useState([]);
  const [researchRunIds, setResearchRunIds] = useState([]);
  const [researchExperimentName, setResearchExperimentName] = useState("EV charging coordination study");
  const [researchExperimentBusy, setResearchExperimentBusy] = useState(false);
  const [researchExperimentError, setResearchExperimentError] = useState("");
  const [researchCompareLeft, setResearchCompareLeft] = useState("");
  const [researchCompareRight, setResearchCompareRight] = useState("");



  useEffect(() => {
    api.get("/api/energy/research/experiments?limit=20")
      .then((response) => setResearchExperiments(response.items || []))
      .catch((err) => setResearchExperimentError(err.message || "Research experiments could not be loaded."));
    api.get("/api/energy/benchmarks/evening-peak/runs?limit=10")
      .then((response) => setBenchmarkHistory(response.items || []))
      .catch((err) => setBenchmarkHistoryError(err.message || "Benchmark history could not be loaded."));
    api.get("/api/simulation/history?limit=100")
      .then((records) => {
        setSavedRuns(records);
        if (records.length) setSelectedSavedRun(String(records[0].id));
      })
      .catch((err) => setSavedError(err.message || "Saved simulation history could not be loaded."));
  }, []);

  async function analyzeSavedRun() {
    if (!selectedSavedRun) return;
    setSavedBusy(true);
    setSavedError("");
    setSavedAnalysis(null);
    try {
      const record = await api.get(`/api/simulation/history/${selectedSavedRun}`);
      const slotCount = record.result?.building_load_kw?.length || 0;
      if (!slotCount) throw new Error("This saved run does not contain a complete building-load profile.");
      const payload = {};
      if (savedSolar.trim()) {
        payload.solar_generation_kw = parseSeries(savedSolar, "Solar generation");
        if (payload.solar_generation_kw.length !== slotCount) throw new Error(`Solar generation must contain ${slotCount} values for this saved run.`);
      }
      if (savedTariff.trim() || savedCarbon.trim()) {
        if (!savedTariff.trim() || !savedCarbon.trim()) throw new Error("Provide both tariff and carbon-intensity assumptions, or leave both blank.");
        payload.tariff_per_kwh = parseSeries(savedTariff, "Tariff");
        payload.carbon_intensity_kg_per_kwh = parseSeries(savedCarbon, "Carbon intensity");
        if (payload.tariff_per_kwh.length !== slotCount || payload.carbon_intensity_kg_per_kwh.length !== slotCount) {
          throw new Error(`Tariff and carbon assumptions must each contain ${slotCount} values for this saved run.`);
        }
      }
      const analysis = await api.post(`/api/energy/history/${selectedSavedRun}/analysis`, payload);
      setSavedAnalysis(analysis);
    } catch (err) {
      setSavedError(err.message || "Saved-run analysis could not be completed.");
    } finally {
      setSavedBusy(false);
    }
  }

  function update(key, value) {
    setValues((current) => ({ ...current, [key]: value }));
  }

  function updateElectrical(key, value) {
    setElectricalInputs((current) => ({ ...current, [key]: value }));
  }

  async function runEveningBenchmark() {
    setBenchmarkBusy(true);
    setBenchmarkError("");
    setBenchmarkResult(null);
    try {
      const evCount = Number(benchmarkEvCount);
      const transformer = Number(benchmarkTransformer);
      const siteLimit = Number(benchmarkSiteLimit);
      if (!Number.isInteger(evCount) || evCount < 3 || evCount > 60) throw new Error("EV fleet size must be a whole number from 3 to 60.");
      if (!Number.isFinite(transformer) || transformer < 25 || transformer > 2000) throw new Error("Transformer rating must be between 25 and 2000 kVA.");
      const minimumSiteLimit = benchmarkType === "apartment" ? 96 : 220;
      if (!Number.isFinite(siteLimit) || siteLimit < minimumSiteLimit || siteLimit > 1000) throw new Error("For this preset, site import ceiling must be at least " + minimumSiteLimit + " kW and no more than 1000 kW.");
      const params = new URLSearchParams({ scenario: benchmarkType, ev_count: String(evCount), transformer_rating_kva: String(transformer), site_limit_kw: String(siteLimit) });
      const response = await api.get("/api/energy/benchmarks/evening-peak?" + params.toString());
      setBenchmarkResult(response);
    } catch (err) {
      setBenchmarkError(err.message || "Evening peak benchmark could not be completed.");
    } finally {
      setBenchmarkBusy(false);
    }
  }

  async function saveEveningBenchmark() {
    if (!benchmarkResult) return;
    setBenchmarkSaveBusy(true);
    setBenchmarkHistoryError("");
    try {
      const saved = await api.post("/api/energy/benchmarks/evening-peak/runs", { name: benchmarkRunName, result: benchmarkResult });
      setBenchmarkHistory((current) => [saved, ...current.filter((item) => item.id !== saved.id)].slice(0, 10));
    } catch (err) {
      setBenchmarkHistoryError(err.message || "Benchmark run could not be saved.");
    } finally {
      setBenchmarkSaveBusy(false);
    }
  }


  async function createResearchExperiment() {
    if (researchRunIds.length < 2) {
      setResearchExperimentError("Select at least two saved simulation runs.");
      return;
    }
    setResearchExperimentBusy(true);
    setResearchExperimentError("");
    try {
      const saved = await api.post("/api/energy/research/experiments", {
        name: researchExperimentName,
        description: "Descriptive group analysis of selected saved simulation runs.",
        algorithm_version: "MegaVolt Phase 1",
        run_ids: researchRunIds.map(Number),
      });
      setResearchExperiments((current) => [saved, ...current.filter((item) => item.id !== saved.id)].slice(0, 20));
      setResearchRunIds([]);
    } catch (err) {
      setResearchExperimentError(err.message || "Research experiment could not be created.");
    } finally {
      setResearchExperimentBusy(false);
    }
  }

  async function runElectricalAssessment() {
    setElectricalBusy(true);
    setElectricalError("");
    setElectricalResult(null);
    try {
      const phaseA = parseSeries(electricalInputs.phaseA, "Phase A load");
      const phaseB = parseSeries(electricalInputs.phaseB, "Phase B load");
      const phaseC = parseSeries(electricalInputs.phaseC, "Phase C load");
      if (phaseA.length !== phaseB.length || phaseA.length !== phaseC.length) {
        throw new Error("Phase A, B and C profiles must contain the same number of slots.");
      }
      const number = (key, label) => {
        const value = Number(electricalInputs[key]);
        if (!Number.isFinite(value)) throw new Error(label + " must be a finite number.");
        return value;
      };
      const payload = {
        phase_a_kw: phaseA, phase_b_kw: phaseB, phase_c_kw: phaseC,
        slot_minutes: Number(values.slotMinutes),
        nominal_voltage_ll_v: number("voltage", "Nominal line voltage"),
        power_factor: number("powerFactor", "Power factor"),
        feeder_length_km: number("feederLength", "Feeder length"),
        resistance_ohm_per_km: number("resistance", "Feeder resistance"),
        reactance_ohm_per_km: number("reactance", "Feeder reactance"),
        transformer_rating_kva: number("transformerRating", "Transformer rating"),
        ambient_temperature_c: number("ambient", "Ambient temperature"),
        top_oil_rise_at_rated_c: number("oilRise", "Rated top-oil rise"),
        winding_hotspot_gradient_at_rated_c: number("windingRise", "Rated winding gradient"),
        oil_time_constant_minutes: number("oilTau", "Oil time constant"),
        winding_time_constant_minutes: number("windingTau", "Winding time constant"),
      };
      const assessment = await api.post("/api/energy/electrical-assessment", payload);
      setElectricalResult(assessment);
    } catch (err) {
      setElectricalError(err.message || "Electrical assessment could not be completed.");
    } finally {
      setElectricalBusy(false);
    }
  }

  async function runAnalysis() {
    setBusy(true);
    setError("");
    setResult(null);
    try {
      const building = parseSeries(values.building, "Building load");
      const ev = parseSeries(values.ev, "EV charging");
      const solar = parseSeries(values.solar, "Solar generation");
      const tariff = parseSeries(values.tariff, "Tariff");
      const carbon = parseSeries(values.carbon, "Carbon intensity");
      const requested = parseSeries(values.requested, "Requested energy");
      const delivered = parseSeries(values.delivered, "Delivered energy");
      const baseline = parseSeries(values.baseline, "Baseline load");
      const candidate = parseSeries(values.candidate, "Candidate load");
      const slotMinutes = Number(values.slotMinutes);
      const siteLimit = Number(values.siteLimit);
      if (![building.length, ev.length, solar.length, tariff.length, carbon.length].every((length) => length === building.length)) {
        throw new Error("Building, EV, solar, tariff and carbon series must have matching slot counts.");
      }
      if (requested.length !== delivered.length) throw new Error("Requested and delivered energy lists must have matching EV counts.");
      if (baseline.length !== candidate.length) throw new Error("Research baseline and candidate lists must have matching slot counts.");
      const requestedMap = Object.fromEntries(requested.map((value, index) => ["EV-" + String(index + 1).padStart(2, "0"), value]));
      const deliveredMap = Object.fromEntries(delivered.map((value, index) => ["EV-" + String(index + 1).padStart(2, "0"), value]));
      const shared = { building_load_kw: building, ev_charge_kw: ev, solar_generation_kw: solar, slot_minutes: slotMinutes };
      const [balance, economics, fairness, twin, research] = await Promise.all([
        api.post("/api/energy/site-balance", {
          ...shared,
          battery_capacity_kwh: Number(values.batteryCapacity),
          initial_battery_soc_kwh: Number(values.initialSoc),
          battery_charge_limit_kw: Number(values.batteryCharge),
          battery_discharge_limit_kw: Number(values.batteryDischarge),
        }),
        api.post("/api/energy/economics", {
          charging_power_kw: ev,
          slot_minutes: slotMinutes,
          tariff_per_kwh: tariff,
          carbon_intensity_kg_per_kwh: carbon,
        }),
        api.post("/api/energy/fairness", {
          requested_energy_kwh: requestedMap,
          delivered_energy_kwh: deliveredMap,
        }),
        api.post("/api/energy/digital-twin", {
          site_limit_kw: siteLimit,
          building_load_kw: building,
          ev_charge_kw: ev,
          solar_generation_kw: solar,
        }),
        api.post("/api/energy/research/compare", {
          baseline_load_kw: baseline,
          candidate_load_kw: candidate,
          runtime_seconds: 0.25,
        }),
      ]);
      setResult({ balance, economics, fairness, twin, research });
    } catch (err) {
      setError(err.message || "Energy analysis could not be completed.");
    } finally {
      setBusy(false);
    }
  }

  const fields = [
    ["building", "Building load (kW)"], ["ev", "EV charging power (kW)"], ["solar", "Solar generation (kW)"],
    ["tariff", "Tariff per kWh"], ["carbon", "Carbon intensity (kg CO2e/kWh)"],
    ["requested", "Requested energy per EV (kWh)"], ["delivered", "Delivered energy per EV (kWh)"],
    ["baseline", "Research baseline load (kW)"], ["candidate", "Research candidate load (kW)"],
  ];

  return <div className="space-y-6">
    <header>
      <p className="eyebrow">ENERGY INTELLIGENCE LAB</p>
      <h2 className="section-title">Energy intelligence & site digital twin</h2>
      <p className="muted mt-1">Explore forecasting-ready site scenarios, solar and battery dispatch, estimated energy economics, EV fairness and reproducible research metrics.</p>
    </header>

    <EnergySensitivity />

    <section className="panel space-y-5 p-5 md:p-6">
      <div>
        <p className="eyebrow">TX-ELE-03 · BHUBANESWAR DEMONSTRATION</p>
        <h3 className="font-semibold text-white">18:00–22:00 evening peak stress test</h3>
        <p className="muted mt-1">Run a reproducible synthetic residential or IT park fleet through unmanaged ASAP charging and the CP-SAT coordinator. Adjust fleet size, transformer rating and site import ceiling within bounded demo ranges; each run uses sixteen 15-minute slots.</p>
      </div>
      {benchmarkError && <Notice type="error">{benchmarkError}</Notice>}
      <div className="flex flex-wrap items-end gap-3">
        <label className="field-label min-w-52">Site scenario
          <select className="field-input mt-2 w-full" value={benchmarkType} onChange={(event) => {
            const next = event.target.value;
            setBenchmarkType(next);
            setBenchmarkEvCount(next === "apartment" ? "12" : "30");
            setBenchmarkTransformer(next === "apartment" ? "160" : "315");
            setBenchmarkSiteLimit(next === "apartment" ? "118" : "235");
            setBenchmarkResult(null);
          }}>
            <option value="apartment">Residential apartment preset</option>
            <option value="it_park">IT park campus preset</option>
          </select>
        </label>
        <label className="field-label min-w-32">EV fleet size
          <input className="field-input mt-2 w-full" type="number" min="3" max="60" step="1" value={benchmarkEvCount} onChange={(event) => { setBenchmarkEvCount(event.target.value); setBenchmarkResult(null); }} />
        </label>
        <label className="field-label min-w-36">Transformer (kVA)
          <input className="field-input mt-2 w-full" type="number" min="25" max="2000" step="5" value={benchmarkTransformer} onChange={(event) => { setBenchmarkTransformer(event.target.value); setBenchmarkResult(null); }} />
        </label>
        <label className="field-label min-w-36">Site ceiling (kW)
          <input className="field-input mt-2 w-full" type="number" min={benchmarkType === "apartment" ? 96 : 220} max="1000" step="1" value={benchmarkSiteLimit} onChange={(event) => { setBenchmarkSiteLimit(event.target.value); setBenchmarkResult(null); }} />
        </label>
        <button type="button" className="primary-button" disabled={benchmarkBusy} onClick={runEveningBenchmark}>{benchmarkBusy ? "Running benchmark…" : "Run evening peak stress test"}</button>
      </div>
      {benchmarkResult && <>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <MetricCard label="Unmanaged peak" value={benchmarkResult.unmanaged.peak_total_load_kw.toFixed(1)} unit="kW" />
          <MetricCard label="Coordinated peak" value={benchmarkResult.coordinated.peak_total_load_kw.toFixed(1)} unit="kW" />
          <MetricCard label="Peak reduction" value={benchmarkResult.peak_reduction_kw.toFixed(1)} unit="kW" detail={benchmarkResult.peak_reduction_percent.toFixed(1) + "% relative to unmanaged"} />
          <MetricCard label="Unmet EV energy" value={benchmarkResult.energy_unmet_kwh.toFixed(2)} unit="kWh" detail={benchmarkResult.energy_delivered_kwh.toFixed(2) + " kWh delivered"} />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-end gap-3 rounded-xl border border-slate-700/60 p-3">
          <label className="field-label min-w-52 flex-1">Save this run as
            <input className="field-input mt-2 w-full" maxLength="160" value={benchmarkRunName} onChange={(event) => setBenchmarkRunName(event.target.value)} />
          </label>
          <button type="button" className="secondary-button" disabled={benchmarkSaveBusy || !benchmarkRunName.trim()} onClick={saveEveningBenchmark}>{benchmarkSaveBusy ? "Saving…" : "Save benchmark run"}</button>
        </div>
        {benchmarkHistoryError && <Notice type="error">{benchmarkHistoryError}</Notice>}
        <BenchmarkExperimentDashboard runs={benchmarkHistory} />

        <section className="panel p-4 space-y-4">
          <div>
            <h4 className="font-semibold text-white">Research experiment groups</h4>
            <p className="muted mt-1 text-sm">Group 2–100 existing saved optimizer runs into a reproducible descriptive study. Original runs are read-only.</p>
          </div>
          <Field label="Experiment name" value={researchExperimentName} onChange={setResearchExperimentName} hint="Use a clear label for the study group." />
          <label className="field-label block">Saved simulation runs
            <select multiple size={Math.min(Math.max(savedRuns.length, 3), 7)} className="field-input mt-2 w-full" value={researchRunIds} onChange={(event) => setResearchRunIds(Array.from(event.target.selectedOptions, (option) => option.value))}>
              {savedRuns.map((run) => <option key={run.id} value={String(run.id)}>#{run.id} · {run.created_at ? new Date(run.created_at).toLocaleString() : "Saved run"} · {run.ev_count ?? "?"} EVs · {run.solver_status || "Unknown"}</option>)}
            </select>
            <span className="muted mt-1 block text-xs">{researchRunIds.length} selected · Hold Ctrl (Windows) or Command (Mac) to select multiple runs.</span>
          </label>
          <button type="button" className="primary-button" disabled={researchExperimentBusy || researchRunIds.length < 2 || !researchExperimentName.trim()} onClick={createResearchExperiment}>
            {researchExperimentBusy ? "Creating study…" : "Create research experiment"}
          </button>
          {researchExperimentError && <Notice type="error">{researchExperimentError}</Notice>}
          {researchExperiments.length ? <div className="overflow-x-auto">
            <h5 className="mb-2 text-sm font-medium">Saved research studies</h5>
            <table className="w-full text-left text-sm">
              <thead><tr className="text-slate-400"><th className="py-2 pr-3">Study</th><th className="pr-3">Runs</th><th className="pr-3">Provenance</th><th className="pr-3">Mean peak reduction</th><th>Created</th></tr></thead>
              <tbody>{researchExperiments.map((experiment) => <tr key={experiment.id} className="border-t border-slate-700/50">
                <td className="py-2 pr-3">{experiment.name}<span className="muted block text-xs">v{experiment.algorithm_version}</span></td>
                <td className="pr-3">{experiment.run_count}</td><td className="pr-3">{experiment.data_provenance}</td>
                <td className="pr-3">{experiment.metrics?.distributions?.peak_reduction_kw?.mean == null ? "Unavailable" : Number(experiment.metrics.distributions.peak_reduction_kw.mean).toFixed(2) + " kW"}</td>
                <td>{experiment.created_at ? new Date(experiment.created_at).toLocaleDateString() : "—"}</td>
              </tr>)}</tbody>
            </table>
          </div> : <p className="muted text-sm">No research studies saved yet. Select existing runs and create the first study.</p>}

          {researchExperiments.length >= 2 && <div className="space-y-3 border-t border-slate-700/60 pt-4">
            <h5 className="text-sm font-medium">Compare research groups</h5>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="field-label">First group
                <select className="field-input mt-2 w-full" value={researchCompareLeft} onChange={(event) => setResearchCompareLeft(event.target.value)}>
                  <option value="">Select a study</option>
                  {researchExperiments.map((item) => <option key={item.id} value={String(item.id)}>{item.name} · #{item.id}</option>)}
                </select>
              </label>
              <label className="field-label">Second group
                <select className="field-input mt-2 w-full" value={researchCompareRight} onChange={(event) => setResearchCompareRight(event.target.value)}>
                  <option value="">Select another study</option>
                  {researchExperiments.map((item) => <option key={item.id} value={String(item.id)} disabled={String(item.id) === researchCompareLeft}>{item.name} · #{item.id}</option>)}
                </select>
              </label>
            </div>
            {researchCompareLeft && researchCompareRight && researchCompareLeft !== researchCompareRight && (() => {
              const first = researchExperiments.find((item) => String(item.id) === researchCompareLeft);
              const second = researchExperiments.find((item) => String(item.id) === researchCompareRight);
              const comparison = compareResearchExperiments(first, second);
              return <div className="space-y-3">
                {!comparison.comparable && <Notice type="warning">{comparison.warnings.filter((warning) => !warning.startsWith("Group means") && !warning.startsWith("Differences do not")).join(" ")} Treat the comparison as exploratory.</Notice>}
                <div className="overflow-x-auto"><table className="w-full text-left text-sm">
                  <thead><tr className="text-slate-400"><th className="py-2 pr-3">Metric (group mean)</th><th className="pr-3">First</th><th className="pr-3">Second</th><th>Second − first</th></tr></thead>
                  <tbody>{comparison.metrics.map((metric) => <tr key={metric.key} className="border-t border-slate-700/50">
                    <td className="py-2 pr-3">{metric.label}</td>
                    <td className="pr-3">{metric.left == null ? "—" : metric.left.toFixed(2) + " " + metric.unit}<span className="muted block text-xs">n={metric.leftCount}</span></td>
                    <td className="pr-3">{metric.right == null ? "—" : metric.right.toFixed(2) + " " + metric.unit}<span className="muted block text-xs">n={metric.rightCount}</span></td>
                    <td>{metric.difference == null ? "—" : (metric.difference > 0 ? "+" : "") + metric.difference.toFixed(2) + " " + metric.unit}</td>
                  </tr>)}</tbody>
                </table></div>
                <div className="flex flex-wrap gap-2">
                  <button type="button" className="secondary-button" onClick={() => downloadResearchComparisonCsv(first, second, comparison)}>Export research comparison (CSV)</button>
                  <button type="button" className="secondary-button" onClick={() => printResearchComparisonPdf(first, second, comparison)}>Print / Save comparison as PDF</button>
                </div>
                <ul className="muted list-disc space-y-1 pl-5 text-xs">{comparison.warnings.map((warning) => <li key={warning}>{warning}</li>)}</ul>
              </div>;
            })()}
          </div>}
          <p className="muted text-xs">Study metrics are descriptive distributions, not proof that one algorithm is causally superior. Review individual run provenance, solver status and assumptions before drawing conclusions.</p>
        </section>

        <div className="panel p-4 space-y-3">
          <h4 className="font-semibold text-white">Recent benchmark history</h4>
          {benchmarkHistory.length ? <div className="overflow-x-auto"><table className="w-full text-left text-sm">
            <thead><tr className="text-slate-400"><th className="py-2 pr-3">Run</th><th className="py-2 pr-3">Scenario</th><th className="py-2 pr-3">EVs</th><th className="py-2 pr-3">Peak reduction</th><th className="py-2">Solver</th></tr></thead>
            <tbody>{benchmarkHistory.map((run) => <tr key={run.id} className="border-t border-slate-700/50">
              <td className="py-2 pr-3">{run.name}</td><td className="py-2 pr-3">{run.scenario === "it_park" ? "IT park" : "Apartment"}</td>
              <td className="py-2 pr-3">{run.configuration.ev_count}</td><td className="py-2 pr-3">{Number(run.metrics.peak_reduction_kw).toFixed(1)} kW</td><td className="py-2">{run.solver_status}</td>
            </tr>)}</tbody>
          </table></div> : <p className="muted text-sm">No saved benchmark runs yet. Save a run to build a reproducible history.</p>}
        </div>
        <div className="panel p-4 space-y-3">
          <h4 className="font-semibold text-white">Compare saved benchmark runs</h4>
          <p className="muted text-sm">Choose two saved records. Configuration differences are highlighted; metric deltas remain descriptive even when assumptions differ.</p>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="field-label">First run
              <select className="field-input mt-2 w-full" value={benchmarkCompareLeft} onChange={(event) => { setBenchmarkCompareLeft(event.target.value); setBenchmarkComparison(null); }}>
                <option value="">Select a run</option>
                {benchmarkHistory.map((run) => <option key={run.id} value={String(run.id)}>{run.name} · #{run.id}</option>)}
              </select>
            </label>
            <label className="field-label">Second run
              <select className="field-input mt-2 w-full" value={benchmarkCompareRight} onChange={(event) => { setBenchmarkCompareRight(event.target.value); setBenchmarkComparison(null); }}>
                <option value="">Select a different run</option>
                {benchmarkHistory.map((run) => <option key={run.id} value={String(run.id)} disabled={String(run.id) === benchmarkCompareLeft}>{run.name} · #{run.id}</option>)}
              </select>
            </label>
          </div>
          <button type="button" className="secondary-button" disabled={!benchmarkCompareLeft || !benchmarkCompareRight || benchmarkCompareLeft === benchmarkCompareRight} onClick={() => {
            const left = benchmarkHistory.find((run) => String(run.id) === benchmarkCompareLeft);
            const right = benchmarkHistory.find((run) => String(run.id) === benchmarkCompareRight);
            setBenchmarkComparison(compareEveningPeakRuns(left, right));
          }}>Compare selected runs</button>
          {benchmarkComparison && <>
            <div className="rounded-lg border border-slate-700/60 p-3">
              <p className="font-medium">{benchmarkComparison.comparable ? "Matching benchmark configuration" : "Configuration differences detected"}</p>
              <p className="muted mt-1 text-xs">{benchmarkComparison.interpretation}</p>
              {benchmarkComparison.reasons.length > 0 && <ul className="mt-2 list-disc pl-5 text-sm text-amber-300">{benchmarkComparison.reasons.map((reason) => <li key={reason}>{reason}</li>)}</ul>}
            </div>
            <div className="overflow-x-auto"><table className="w-full text-left text-sm">
              <thead><tr className="text-slate-400"><th className="py-2 pr-3">Metric</th><th className="py-2 pr-3">First</th><th className="py-2 pr-3">Second</th><th className="py-2">Second − first</th></tr></thead>
              <tbody>{benchmarkComparison.metrics.map((metric) => <tr key={metric.key} className="border-t border-slate-700/50">
                <td className="py-2 pr-3">{metric.label}</td>
                <td className="py-2 pr-3">{metric.left === null ? "—" : metric.left.toFixed(2) + " " + metric.unit}</td>
                <td className="py-2 pr-3">{metric.right === null ? "—" : metric.right.toFixed(2) + " " + metric.unit}</td>
                <td className="py-2">{metric.difference === null ? "—" : (metric.difference > 0 ? "+" : "") + metric.difference.toFixed(2) + " " + metric.unit}</td>
              </tr>)}</tbody>
            </table></div>
            <button type="button" className="secondary-button" onClick={() => {
              const left = benchmarkHistory.find((run) => String(run.id) === benchmarkCompareLeft);
              const right = benchmarkHistory.find((run) => String(run.id) === benchmarkCompareRight);
              downloadEveningPeakComparisonReport(left, right, benchmarkComparison);
            }}>Download comparison report (CSV)</button>
            <details className="text-sm">
              <summary className="cursor-pointer text-slate-300">Review configuration match details</summary>
              <div className="mt-2 overflow-x-auto"><table className="w-full text-left text-xs">
                <thead><tr className="text-slate-500"><th className="py-1">Assumption</th><th>First</th><th>Second</th><th>Match</th></tr></thead>
                <tbody>{benchmarkComparison.configuration.map((item) => <tr key={item.label} className="border-t border-slate-700/40">
                  <td className="py-1">{item.label}</td><td>{String(item.left ?? "Missing")}</td><td>{String(item.right ?? "Missing")}</td><td>{item.matches ? "Yes" : "No"}</td>
                </tr>)}</tbody>
              </table></div>
            </details>
          </>}
        </div>
          <p className="text-xs text-slate-500">Slot-by-slot curves use the same synthetic benchmark output as the summary above.</p>
          <button type="button" className="secondary-button" onClick={() => downloadEveningBenchmarkCsv(benchmarkResult)}>Export benchmark CSV</button>
        </div>
        {(() => {
          const labels = benchmarkResult.unmanaged.slots.map((_, index) => {
            const minutes = index * benchmarkResult.time_window.slot_minutes;
            return String(18 + Math.floor(minutes / 60)).padStart(2, "0") + ":" + String(minutes % 60).padStart(2, "0");
          });
          const total = (slot) => slot.phase_load_kw.A + slot.phase_load_kw.B + slot.phase_load_kw.C;
          return <div className="grid gap-5 xl:grid-cols-2">
            <div className="panel p-4"><LoadChart title="Total site load · unmanaged vs coordinated" yAxisTitle="Total load (kW)" labels={labels} series={[
              { label: "Unmanaged", data: benchmarkResult.unmanaged.slots.map(total), color: "#f97316" },
              { label: "Coordinated", data: benchmarkResult.coordinated.slots.map(total), color: "#22c55e" },
            ]} /></div>
            <div className="panel p-4"><LoadChart title="Transformer loading · unmanaged vs coordinated" yAxisTitle="Transformer loading (%)" labels={labels} series={[
              { label: "Unmanaged", data: benchmarkResult.unmanaged.slots.map((slot) => slot.transformer_loading_percent), color: "#f97316" },
              { label: "Coordinated", data: benchmarkResult.coordinated.slots.map((slot) => slot.transformer_loading_percent), color: "#22c55e" },
            ]} /></div>
            <div className="panel p-4 xl:col-span-2"><LoadChart title="Phase A/B/C loading · unmanaged vs coordinated" yAxisTitle="Phase load (kW)" labels={labels} series={[
              { label: "A · unmanaged", data: benchmarkResult.unmanaged.slots.map((slot) => slot.phase_load_kw.A), color: "#38bdf8", dash: [5, 4] },
              { label: "A · coordinated", data: benchmarkResult.coordinated.slots.map((slot) => slot.phase_load_kw.A), color: "#38bdf8" },
              { label: "B · unmanaged", data: benchmarkResult.unmanaged.slots.map((slot) => slot.phase_load_kw.B), color: "#a78bfa", dash: [5, 4] },
              { label: "B · coordinated", data: benchmarkResult.coordinated.slots.map((slot) => slot.phase_load_kw.B), color: "#a78bfa" },
              { label: "C · unmanaged", data: benchmarkResult.unmanaged.slots.map((slot) => slot.phase_load_kw.C), color: "#facc15", dash: [5, 4] },
              { label: "C · coordinated", data: benchmarkResult.coordinated.slots.map((slot) => slot.phase_load_kw.C), color: "#facc15" },
            ]} /></div>
          </div>;
        })()}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead><tr className="border-b border-white/10 text-slate-400"><th className="p-2">Electrical metric</th><th className="p-2">Unmanaged</th><th className="p-2">Coordinated</th></tr></thead>
            <tbody>
              <tr className="border-b border-white/5"><td className="p-2">Peak transformer loading</td><td className="p-2">{benchmarkResult.unmanaged.peak_transformer_loading_percent.toFixed(1)}%</td><td className="p-2">{benchmarkResult.coordinated.peak_transformer_loading_percent.toFixed(1)}%</td></tr>
              <tr className="border-b border-white/5"><td className="p-2">Slots above nameplate</td><td className="p-2">{benchmarkResult.unmanaged.over_nameplate_slots}</td><td className="p-2">{benchmarkResult.coordinated.over_nameplate_slots}</td></tr>
              <tr className="border-b border-white/5"><td className="p-2">Maximum phase imbalance</td><td className="p-2">{benchmarkResult.unmanaged.max_phase_imbalance_percent.toFixed(1)}%</td><td className="p-2">{benchmarkResult.coordinated.max_phase_imbalance_percent.toFixed(1)}%</td></tr>
              <tr className="border-b border-white/5"><td className="p-2">Estimated maximum voltage drop</td><td className="p-2">{benchmarkResult.unmanaged.max_estimated_voltage_drop_percent.toFixed(2)}%</td><td className="p-2">{benchmarkResult.coordinated.max_estimated_voltage_drop_percent.toFixed(2)}%</td></tr>
              <tr className="border-b border-white/5"><td className="p-2">Estimated winding hot-spot</td><td className="p-2">{benchmarkResult.unmanaged.max_estimated_hotspot_temperature_c.toFixed(1)}°C</td><td className="p-2">{benchmarkResult.coordinated.max_estimated_hotspot_temperature_c.toFixed(1)}°C</td></tr>
              <tr><td className="p-2">Over-nameplate duration</td><td className="p-2">{benchmarkResult.unmanaged.over_nameplate_duration_minutes} min</td><td className="p-2">{benchmarkResult.coordinated.over_nameplate_duration_minutes} min</td></tr>
            </tbody>
          </table>
        </div>
        <p className="text-xs text-slate-500">{benchmarkResult.scenario_label} · {benchmarkResult.ev_count} EVs · {benchmarkResult.transformer_rating_kva} kVA transformer · {benchmarkResult.site_grid_import_ceiling_kw} kW site ceiling · {benchmarkResult.solver} ({benchmarkResult.solver_status}). Data provenance: {benchmarkResult.data_provenance}.</p>
        <Notice>{benchmarkResult.note} Transformer, phase and feeder indicators are approximate screening estimates, not measured Bhubaneswar utility data or protection settings.</Notice>
      </>}
    </section>

    {error && <Notice type="error">{error}</Notice>}

    <section className="panel space-y-4 p-5 md:p-6">
      <div>
        <h3 className="font-semibold text-white">Analyse a saved optimizer run</h3>
        <p className="muted mt-1">Reuse an existing PostgreSQL simulation result. The original record remains unchanged; optional scenario assumptions are applied only to this analysis.</p>
      </div>
      {savedError && <Notice type="error">{savedError}</Notice>}
      {savedRuns.length ? <>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="field-label">Saved simulation
            <select className="field-input mt-2 w-full" value={selectedSavedRun} onChange={(event) => { setSelectedSavedRun(event.target.value); setSavedAnalysis(null); }} aria-label="Select saved simulation">
              {savedRuns.map((run) => <option key={run.id} value={String(run.id)}>Run #{run.id} · {run.status} · {run.ev_count} EVs · {new Date(run.created_at).toLocaleString()}</option>)}
            </select>
          </label>
          <Field label="Solar generation per slot (kW, optional)" value={savedSolar} onChange={setSavedSolar} hint="Leave blank to model no solar generation. Match the saved run's slot count." />
          <Field label="Tariff per slot (optional)" value={savedTariff} onChange={setSavedTariff} hint="Provide together with carbon intensity; values are scenario assumptions." />
          <Field label="Carbon intensity per slot (kg CO2e/kWh, optional)" value={savedCarbon} onChange={setSavedCarbon} hint="Must have the same number of slots as the saved run." />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-slate-500">Fairness is derived from saved delivered and unmet energy. Cost and emissions appear only when both assumption series are supplied.</p>
          <button type="button" className="primary-button" disabled={savedBusy || !selectedSavedRun} onClick={analyzeSavedRun}>{savedBusy ? "Analysing saved run…" : "Analyse saved run"}</button>
        </div>
      </> : <p className="muted text-sm">No saved simulation runs are available yet. Run and save an optimizer scenario first.</p>}
      {savedAnalysis && <>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <MetricCard label="EV fairness index" value={savedAnalysis.fairness.jain_fairness_index.toFixed(3)} detail="Derived from saved energy fulfilment" />
          <MetricCard label="Mean fulfilment" value={savedAnalysis.fairness.mean_fulfillment_percent.toFixed(1)} unit="%" />
          <MetricCard label="Estimated grid energy" value={savedAnalysis.energy_balance.total_grid_energy_kwh.toFixed(2)} unit="kWh" />
          <MetricCard label="Estimated peak grid import" value={savedAnalysis.energy_balance.peak_grid_import_kw.toFixed(2)} unit="kW" />
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <MetricCard label="Estimated cost" value={savedAnalysis.economics ? savedAnalysis.economics.estimated_cost.toFixed(2) : "Not calculated"} detail="Requires tariff and carbon assumptions" />
          <MetricCard label="Estimated emissions" value={savedAnalysis.economics ? savedAnalysis.economics.estimated_emissions_kg_co2e.toFixed(2) : "Not calculated"} unit={savedAnalysis.economics ? "kg CO2e" : ""} />
        </div>
        {savedAnalysis.research_comparison && <div className="grid gap-3 sm:grid-cols-2">
          <MetricCard label="Saved-run peak reduction" value={savedAnalysis.research_comparison.peak_reduction_kw.toFixed(2)} unit="kW" detail={`${savedAnalysis.research_comparison.peak_reduction_percent.toFixed(1)}% vs unmanaged baseline`} />
          <MetricCard label="Coordinated average load" value={savedAnalysis.research_comparison.candidate_mean_kw.toFixed(2)} unit="kW" detail="Derived from the saved coordinated profile" />
        </div>}
        <p className="text-xs text-slate-500">Run #{savedAnalysis.run.id} · {savedAnalysis.run.data_provenance} · {savedAnalysis.run.status}. Saved record modified: {String(savedAnalysis.saved_record_modified)}.</p>
        <Notice>{savedAnalysis.assumption_note} These are software estimates, not measured site values.</Notice>
      </>}
    </section>


    <section className="panel space-y-5 p-5 md:p-6">
      <div>
        <p className="eyebrow">ELECTRICAL GRID INTELLIGENCE</p>
        <h3 className="font-semibold text-white">Three-phase feeder and transformer assessment</h3>
        <p className="muted mt-1">Enter per-phase real-power profiles and verified asset assumptions to screen phase imbalance, transformer loading, feeder voltage drop and estimated thermal response.</p>
      </div>
      {electricalError && <Notice type="error">{electricalError}</Notice>}
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Phase A load (kW)" value={electricalInputs.phaseA} onChange={(value) => updateElectrical("phaseA", value)} />
        <Field label="Phase B load (kW)" value={electricalInputs.phaseB} onChange={(value) => updateElectrical("phaseB", value)} />
        <Field label="Phase C load (kW)" value={electricalInputs.phaseC} onChange={(value) => updateElectrical("phaseC", value)} />
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <Field label="Nominal line voltage (V)" value={electricalInputs.voltage} onChange={(value) => updateElectrical("voltage", value)} />
        <Field label="Power factor (0–1)" value={electricalInputs.powerFactor} onChange={(value) => updateElectrical("powerFactor", value)} />
        <Field label="Feeder length (km)" value={electricalInputs.feederLength} onChange={(value) => updateElectrical("feederLength", value)} />
        <Field label="Resistance (ohm/km)" value={electricalInputs.resistance} onChange={(value) => updateElectrical("resistance", value)} />
        <Field label="Reactance (ohm/km)" value={electricalInputs.reactance} onChange={(value) => updateElectrical("reactance", value)} />
        <Field label="Transformer rating (kVA)" value={electricalInputs.transformerRating} onChange={(value) => updateElectrical("transformerRating", value)} />
        <Field label="Ambient temperature (°C)" value={electricalInputs.ambient} onChange={(value) => updateElectrical("ambient", value)} />
        <Field label="Top-oil rise at rated load (°C)" value={electricalInputs.oilRise} onChange={(value) => updateElectrical("oilRise", value)} />
        <Field label="Winding hot-spot gradient (°C)" value={electricalInputs.windingRise} onChange={(value) => updateElectrical("windingRise", value)} />
        <Field label="Oil time constant (minutes)" value={electricalInputs.oilTau} onChange={(value) => updateElectrical("oilTau", value)} />
        <Field label="Winding time constant (minutes)" value={electricalInputs.windingTau} onChange={(value) => updateElectrical("windingTau", value)} />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-slate-500">All phase profiles must align with the selected slot duration. Defaults are illustrative, not measured data.</p>
        <button type="button" className="primary-button" disabled={electricalBusy} onClick={runElectricalAssessment}>{electricalBusy ? "Assessing electrical scenario…" : "Run electrical assessment"}</button>
      </div>
      {electricalResult && <>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <MetricCard label="Maximum transformer loading" value={electricalResult.max_transformer_loading_percent.toFixed(1)} unit="%" />
          <MetricCard label="Maximum phase imbalance" value={electricalResult.max_phase_imbalance_percent.toFixed(1)} unit="%" />
          <MetricCard label="Maximum estimated voltage drop" value={electricalResult.max_estimated_voltage_drop_percent.toFixed(2)} unit="%" />
          <MetricCard label="Maximum estimated hot-spot" value={electricalResult.max_estimated_hotspot_temperature_c.toFixed(1)} unit="°C" />
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead><tr className="border-b border-white/10 text-slate-400"><th className="p-2">Slot</th><th className="p-2">A / B / C (kW)</th><th className="p-2">Transformer (%)</th><th className="p-2">Imbalance (%)</th><th className="p-2">Voltage drop (%)</th><th className="p-2">Hot-spot (°C)</th><th className="p-2">Screening flags</th></tr></thead>
            <tbody>{electricalResult.slots.map((row) => {
              const flags = Object.entries(row.flags).filter(([, active]) => active).map(([name]) => name.replaceAll("_", " "));
              return <tr key={row.slot} className="border-b border-white/5 align-top">
                <td className="p-2">{row.slot + 1}</td>
                <td className="p-2">{row.phase_load_kw.A.toFixed(1)} / {row.phase_load_kw.B.toFixed(1)} / {row.phase_load_kw.C.toFixed(1)}</td>
                <td className="p-2">{row.transformer_loading_percent.toFixed(1)}</td>
                <td className="p-2">{row.phase_imbalance_percent.toFixed(1)}</td>
                <td className="p-2">{row.estimated_feeder_voltage_drop_percent.toFixed(2)}</td>
                <td className="p-2">{row.estimated_winding_hotspot_temperature_c.toFixed(1)}</td>
                <td className="p-2">{flags.length ? flags.join(", ") : "No screening threshold exceeded"}</td>
              </tr>;
            })}</tbody>
          </table>
        </div>
        <Notice>{electricalResult.model_scope} {electricalResult.assumptions.warning_thresholds}</Notice>
      </>}
    </section>

    <section className="panel space-y-5 p-5 md:p-6">
      <div><h3 className="font-semibold text-white">Scenario inputs</h3><p className="muted mt-1">Enter aligned comma-separated time slots. The starter values are illustrative, not measured site data.</p></div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {fields.map(([key, label]) => <Field key={key} label={label} value={values[key]} onChange={(value) => update(key, value)} />)}
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <Field label="Configured site limit (kW)" value={values.siteLimit} onChange={(value) => update("siteLimit", value)} />
        <label className="field-label">Slot duration
          <select className="field-input mt-2 w-full" value={values.slotMinutes} onChange={(event) => update("slotMinutes", event.target.value)}>
            <option value="15">15 minutes</option><option value="20">20 minutes</option><option value="30">30 minutes</option><option value="60">60 minutes</option>
          </select>
        </label>
        <Field label="Battery capacity (kWh)" value={values.batteryCapacity} onChange={(value) => update("batteryCapacity", value)} />
        <Field label="Initial battery state of charge (kWh)" value={values.initialSoc} onChange={(value) => update("initialSoc", value)} />
        <Field label="Battery charge limit (kW)" value={values.batteryCharge} onChange={(value) => update("batteryCharge", value)} />
        <Field label="Battery discharge limit (kW)" value={values.batteryDischarge} onChange={(value) => update("batteryDischarge", value)} />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-slate-500">All calculations are read-only software estimates. No charger, battery or site equipment is controlled.</p>
        <button type="button" className="primary-button" disabled={busy} onClick={runAnalysis}>{busy ? "Analysing scenario…" : "Run energy intelligence analysis"}</button>
      </div>
    </section>

    {result && <>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard label="Estimated grid energy" value={result.balance.total_grid_energy_kwh.toFixed(2)} unit="kWh" />
        <MetricCard label="Estimated charging cost" value={result.economics.estimated_cost.toFixed(2)} detail="Configured tariff assumptions" />
        <MetricCard label="Estimated emissions" value={result.economics.estimated_emissions_kg_co2e.toFixed(2)} unit="kg CO2e" />
        <MetricCard label="EV fairness index" value={result.fairness.jain_fairness_index.toFixed(3)} detail="Jain index; 1.0 indicates equal fulfilment" />
      </div>

      <section className="panel space-y-4 p-5 md:p-6">
        <h3 className="font-semibold text-white">Solar and battery energy balance</h3>
        <div className="grid gap-3 sm:grid-cols-3">
          <MetricCard label="Peak grid import" value={result.balance.peak_grid_import_kw.toFixed(2)} unit="kW" />
          <MetricCard label="Final battery state" value={result.balance.final_battery_soc_kwh.toFixed(2)} unit="kWh" />
          <MetricCard label="Pre-battery limit exceedances" value={result.twin.estimated_over_limit_slots} unit="slots" />
        </div>
        <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr className="border-b border-white/10 text-slate-400"><th className="p-2">Slot</th><th className="p-2">Solar</th><th className="p-2">Battery charge</th><th className="p-2">Battery discharge</th><th className="p-2">Grid import</th><th className="p-2">Battery SOC</th></tr></thead><tbody>{result.balance.slots.map((row) => <tr key={row.slot} className="border-b border-white/5"><td className="p-2">{row.slot + 1}</td><td className="p-2">{row.solar_generation_kw.toFixed(2)} kW</td><td className="p-2">{row.battery_charge_kw.toFixed(2)} kW</td><td className="p-2">{row.battery_discharge_kw.toFixed(2)} kW</td><td className="p-2">{row.grid_import_kw.toFixed(2)} kW</td><td className="p-2">{row.battery_soc_kwh.toFixed(2)} kWh</td></tr>)}</tbody></table></div>
      </section>

      <div className="grid gap-4 xl:grid-cols-2">
        <section className="panel space-y-3 p-5"><h3 className="font-semibold text-white">Charging fairness</h3><p className="muted text-sm">Mean fulfilment: {result.fairness.mean_fulfillment_percent.toFixed(1)}%</p><p className="muted text-sm">Fulfilment gap: {(result.fairness.fulfillment_gap * 100).toFixed(1)} percentage points</p>{Object.entries(result.fairness.fulfillment_by_ev).map(([id, ratio]) => <div key={id} className="flex justify-between text-sm"><span className="text-slate-400">{id}</span><strong>{(ratio * 100).toFixed(1)}%</strong></div>)}</section>
        <section className="panel space-y-3 p-5"><h3 className="font-semibold text-white">Research comparison</h3><p className="muted text-sm">Peak reduction: {result.research.peak_reduction_kw.toFixed(2)} kW ({result.research.peak_reduction_percent.toFixed(1)}%)</p><p className="muted text-sm">Candidate mean load: {result.research.candidate_mean_kw.toFixed(2)} kW</p><p className="muted text-sm">Recorded runtime: {result.research.runtime_seconds.toFixed(3)} seconds (illustrative UI value)</p><p className="text-xs text-slate-500">{result.research.comparison_note}</p></section>
      </div>
      <Notice>These outputs use configurable assumptions and synthetic scenario values. They are not utility bills, verified carbon accounting, a live digital twin, or a validated electrical operating plan.</Notice>
    </>}
  </div>;
}
