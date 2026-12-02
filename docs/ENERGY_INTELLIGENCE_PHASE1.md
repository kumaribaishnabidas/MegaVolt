# MegaVolt Phase 1 — Energy Intelligence Development

## Scope

This feature branch extends MegaVolt's software-only decision-support capabilities while retaining the approved React, FastAPI, PostgreSQL, NumPy/Pandas and OR-Tools stack.

Implemented in this increment:

- Forecast uncertainty band: the existing chronological linear-trend forecast now returns a heuristic 80% residual band alongside its existing persistence comparison and holdout metrics.
- EV fairness: per-request energy fulfilment ratios, Jain fairness index, mean fulfilment and fulfilment gap.
- Solar and battery scenario: solar-first load offset, bounded battery charging/discharging, state-of-charge accounting and estimated grid import.
- Cost and carbon estimates: per-slot charging energy multiplied by user-configured tariff and carbon-intensity assumptions.
- Site digital-twin snapshot: a read-only, per-slot representation of supplied building, EV and solar scenario values with configured-limit flags.
- Research comparison: paired baseline/candidate peak and mean load metrics plus runtime input.
- Frontend workspace: Energy intelligence navigation page for entering aligned scenario series and viewing the calculations.
- API endpoints under `/api/energy`: `/fairness`, `/economics`, `/site-balance`, `/digital-twin`, and `/research/compare`.

## Saved-run analysis

Use `POST /api/energy/history/{run_id}/analysis` with an optional JSON object containing `solar_generation_kw`, `tariff_per_kwh`, `carbon_intensity_kg_per_kwh`, and battery parameters. The endpoint reads the existing `SimulationRun` snapshot and returns fairness, site-balance and digital-twin summaries. When the saved result contains unmanaged and coordinated aggregate load profiles, it also returns a paired descriptive peak/mean comparison. Solver runtime is returned as unavailable because it is not persisted in the current optimizer record. It does not update the saved record. Tariff and carbon arrays must be supplied together and must match the saved run slot count. If solar is omitted, the analysis assumes zero solar generation. If tariff and carbon assumptions are omitted, cost and emissions are not calculated.

## Persistent research experiment history

- `POST /api/energy/research/experiments` creates a persistent experiment from 2–100 unique saved simulation run IDs.
- `GET /api/energy/research/experiments?limit=50` lists recent experiment snapshots; `GET /api/energy/research/experiments/{id}` retrieves one.
- Each record stores its name, description, caller-supplied algorithm/configuration version, source run IDs, provenance label, per-run metric snapshots and descriptive distributions (count, mean, median, sample standard deviation, minimum and maximum).
- The additive PostgreSQL migration is schema version 11. Experiment snapshots retain their metrics even if an older source simulation is later removed by history retention.
- Solver runtime is intentionally `null` because the source optimizer records do not persist a consistent runtime measure. Mixed source provenance is labelled `mixed`; synthetic records are not presented as measured site data.
- These summaries are descriptive across selected runs. Interpret them alongside solver status, site settings, EV counts, provenance and unmet energy; they do not prove causal algorithm superiority.

Example request:

```json
{
  "name": "Evening coordination repeatability",
  "description": "Repeated saved simulation trials",
  "algorithm_version": "phase1-cp-sat-v1",
  "run_ids": [12, 15, 18]
}
```

### Research report exports

The Benchmark Analysis page can export each persisted experiment snapshot as:
- CSV: one experiment metadata row, one row per recorded run metric, and one row per metric distribution. The CSV includes source IDs, provenance, solver status, site limit, slot duration, EV count, sample count, mean, median, sample standard deviation, minimum and maximum where available.
- JSON: a versioned `megavolt.research-experiment.v1` envelope containing the complete stored experiment snapshot and export timestamp.

Exports are generated locally in the browser from the API response; no additional backend endpoint or third-party reporting service is required. CSV values are quoted and spreadsheet formula-leading cells are prefixed to reduce formula-injection risk. A missing sample standard deviation (for example, one valid observation) remains blank/null rather than being represented as zero. Solver runtime remains unavailable if it was not persisted by the optimizer.

## API input examples

All endpoints accept JSON objects with keys matching the corresponding calculation function in `backend/app/energy_intelligence.py`.

### Fairness

```json
{
  "requested_energy_kwh": {"EV-01": 20, "EV-02": 10},
  "delivered_energy_kwh": {"EV-01": 16, "EV-02": 8}
}
```

### Economics

```json
{
  "charging_power_kw": [4, 6, 3],
  "slot_minutes": 60,
  "tariff_per_kwh": [6.5, 9.0, 7.0],
  "carbon_intensity_kg_per_kwh": [0.72, 0.66, 0.70]
}
```

### Solar and battery balance

```json
{
  "building_load_kw": [30, 35, 28],
  "ev_charge_kw": [8, 10, 6],
  "solar_generation_kw": [4, 16, 10],
  "slot_minutes": 60,
  "battery_capacity_kwh": 20,
  "initial_battery_soc_kwh": 8,
  "battery_charge_limit_kw": 5,
  "battery_discharge_limit_kw": 5,
  "round_trip_efficiency": 0.9
}
```

## Calculation assumptions

- Energy per slot is power in kW multiplied by slot duration in hours.
- Tariffs and carbon intensity are scenario inputs. They are not fetched from a utility, DISCOM or live grid-intensity provider.
- The battery model uses a configurable round-trip efficiency and equal square-root one-way charge/discharge efficiencies.
- Solar generation offsets the combined building and EV load first. Surplus may charge the simulated battery; a deficit may be partially supplied by the battery.
- The fairness index is calculated from EV energy-fulfilment ratios, not from charging time or monetary value. Zero-request EVs are excluded.
- The digital-twin view is a snapshot of supplied arrays, not a live synchronized model of physical assets.
- Research comparisons are descriptive. Claims of algorithm superiority require matched inputs, equal delivered energy, constraint checks, repeated trials and documented statistical analysis.
- The forecast band is a heuristic residual band, not a calibrated confidence or prediction interval. The existing forecaster still uses a single ordered profile; multi-day timestamped data is needed for stronger validation.

## Safety and data integrity

- These endpoints are advisory calculations and do not issue charger, inverter, battery, relay or breaker commands.
- No physical electrical limits are inferred from these scenario values.
- Label synthetic demo data, user-supplied unverified data and future measured telemetry distinctly.
- Do not describe estimated cost or emissions as a bill, verified carbon accounting, or official utility value.
- Keep any future hardware integration receive-only unless a separately reviewed and approved safety architecture is established.

## Validation

Run the backend suite from the backend directory:

```bash
pytest -q
```

The new pure-function tests cover fairness, cost and carbon arithmetic, battery state-of-charge bounds, digital-twin limit flags, research metrics, forecast interval shape and derived analysis of saved simulation snapshots. Full backend, frontend, browser and Docker integration workflows must pass before this branch is considered ready for review.

## Follow-up work

1. Add timestamped multi-day forecast datasets and rolling-origin backtesting.
2. Persist scenario assumptions and analysis outputs as versioned research runs.
3. Add a scenario chart for solar, battery, grid import and site ceiling.
4. Expand benchmark exports with reproducible multi-seed comparison reports and uncertainty summaries across matched configurations.
5. Extend the site representation with verified asset metadata only when authoritative source data is available.


## Phase 1.5 — conservative experiment comparison primitive

The frontend research utilities now include `compareResearchExperiments(left, right)` for comparing two persisted experiment snapshots without overstating what the stored data supports.

- Requires two different experiment IDs and matching algorithm/configuration version and provenance labels.
- Checks that each experiment contains a single consistent site-limit, slot-duration and fleet-size configuration, and that those configurations match between experiments.
- Returns per-metric means and right-minus-left deltas for peak reduction, grid peak, EV fulfilment, unmet energy and Jain fairness when those metrics are available.
- Missing metrics remain unavailable; they are never silently converted to zero.
- Incompatible experiments return explicit reasons and are marked not comparable. Mixed configurations within one experiment are also flagged.
- The result is explicitly descriptive. It does not calculate statistical significance, causal effects or confidence intervals.

The comparison helper is intentionally separate from the saved-experiment API and does not mutate or re-save snapshots. Tests cover matched experiments, configuration mismatch, mixed configurations, missing metrics and self-comparison. The next UI step is to expose this result as a comparison view with the incompatibility reasons visible before users interpret deltas.



### Phase 1.5 — saved experiment comparison UI

Benchmark Analysis now offers a comparison workspace for two persistent experiments. It fetches each full saved snapshot, checks configuration compatibility, and displays metric means with right-minus-left deltas. A mismatch warning and the exact reasons are shown when algorithm version, provenance, site limit, slot duration, fleet size, or required metadata are inconsistent or missing. Users can export the comparison snapshot as CSV or versioned JSON. The comparison is descriptive only and does not claim statistical significance or causality. Browser E2E coverage exercises a site-limit mismatch and both exports.


### Phase 1.5 — multi-experiment trend analysis

Benchmark Analysis supports selecting three or more persisted experiment snapshots and building chronological descriptive trend tables. Experiments are grouped only when algorithm version, provenance, site limit, slot duration and fleet size all match, and each source experiment has internally consistent configuration metadata. Groups with fewer than three experiments are not charted and are listed as excluded; missing configuration or timestamps are also reported explicitly. Metric values that are absent remain unavailable rather than being treated as zero. CSV and versioned JSON exports preserve configuration, experiment IDs, timestamps, sample counts and exclusion reasons. The trend view is descriptive only and does not calculate significance, correlation, confidence intervals or causal effects.


## What-if Simulation Studio

The existing site-limit sensitivity workbench is expanded with a per-EV charger-power assumption. Users can select 50%, 75%, 100%, 125% or 150% of each request's baseline max_power_kw, then run the existing 3/5/7-point site-ceiling sweep. Each case is submitted independently to the existing optimizer API and saved through the existing simulation-history path. The result matrix includes both scenario assumptions and optimizer metrics, and a browser-generated CSV export records each completed run and history ID.

The transform changes only the request's maximum charging power; EV identity, arrival/departure window, requested energy, priority, building profile and slot duration remain unchanged. Values are capped at the API's existing 350 kW per-request validation ceiling. These are software what-if assumptions, not changes to installed charger hardware or measured fleet capability. Saved-site-derived cases remain unverified scenario transformations. The CSV quotes cells and prefixes spreadsheet formula-leading values. No new backend endpoint, database table or optimizer dependency is introduced.


### Fleet-size sensitivity extension

The What-if Simulation Studio adds deterministic fleet scaling at 1×, 1.5×, 2× and 3× the supplied EV request count. Added requests cycle through the existing request templates while receiving distinct synthetic IDs; arrival/departure windows, requested energy, per-request power before the separate charger multiplier, priority and other request attributes are preserved. The optimizer's existing 500-request API limit is enforced before any run. Result rows and CSV exports include the assumed fleet scale and resulting EV count. This is a synthetic replication experiment, not a forecast of real fleet composition or measured future demand; this control does not create or update fleet records. Unit and browser E2E tests cover deterministic scaling, bounds, and combined site-ceiling/charger-power/fleet-size runs.


## Multi-variable What-if Simulation Studio

The What-if Simulation Studio supports both its original single-variable site-ceiling sweep and a bounded multi-variable experiment mode. The latter executes a fixed 3 × 3 × 3 design:

- Three site scheduling ceilings generated around the configured centre.
- Three assumed charger-power factors: 75%, 100% and 125%.
- Three synthetic fleet-size factors: 1×, 1.5× and 2×.

This produces at most 27 independent optimizer calls and 27 saved simulation-history records per matrix. The site-ceiling, charger-power and fleet-size combinations are recorded in the result matrix and CSV export. The run budget is enforced in the pure matrix builder before any API call. Each run is still a separate persisted simulation; partial results remain available if a later run fails.

The matrix is a deterministic sensitivity design, not a statistical factorial study with randomized trials. Fleet-size scaling duplicates the supplied request templates and labels them as synthetic scenario inputs. Charger-power factors transform per-request software inputs within the existing 350 kW API validation ceiling. The feature does not alter physical equipment, create live fleet records, or infer safe electrical limits. The multi-variable matrix does not yet sweep tariff or solar assumptions; however, the main CP-SAT simulation request now accepts aligned solar-generation and tariff profiles for individual runs.


## TX-ELE-03 — solar- and tariff-aware scheduling increment

The registered simulation request and optimizer now accept optional, slot-aligned `solar_generation_kw` and `tariff_per_kwh` arrays.

- Solar is subtracted from building-plus-EV demand when enforcing the configured site grid-import ceiling. Surplus solar can therefore support EV charging in that slot.
- The optimizer preserves its first-stage priority-weighted unmet-energy objective, then minimizes the maximum gap between positive-request EV fulfilment ratios, then minimizes maximum modeled grid import, and then minimizes tariff-weighted modeled grid-import cost when tariffs are supplied. A final deterministic load-sensitive tie-break is applied after those objectives.
- Fairness is an active CP-SAT objective, not only a post-run report. Each EV's delivered/requested energy ratio is represented in basis points; zero-energy requests are excluded. The fairness stage is constrained to the best priority-weighted unmet-energy result, so it cannot take energy away from a higher-priority request to improve equality.
- The optimizer returns the per-EV fulfilment ratios, Jain fairness index, mean fulfilment and max-minus-min fulfilment gap. The simulation report displays these metrics and explains the priority-first interpretation.
- When tariff data is omitted, the optimizer retains its load-sensitive scheduling behavior after the peak-import stage.
- Tariff optimization prices modeled grid import after solar offset, so EV charging that uses otherwise-surplus solar does not incur an assumed grid-energy cost. The reported estimated EV charging cost is the incremental grid-import cost above the building-only baseline, under the supplied tariff assumptions.
- Results include `coordinated_grid_import_kw`, `uncontrolled_grid_import_kw`, `solar_generation_kw`, `tariff_per_kwh`, grid-import peak metrics and `estimated_ev_charging_cost`.
- The existing gross building-plus-EV load profiles remain available for comparison. Grid-import overload counts now account for the supplied solar assumption.
- Both input arrays must be finite, non-negative and contain exactly one value per building-load slot. They are optional, so existing API clients remain compatible.

Example request fields:

```json
{
  "solar_generation_kw": [2, 5, 1],
  "tariff_per_kwh": [8.5, 5.0, 9.0]
}
```

These are scenario assumptions, not live solar telemetry or utility tariffs. The configured site limit is interpreted by this increment as a grid-import ceiling after modeled solar generation; no physical feeder, inverter, battery or protection device is controlled. Cost output is an estimate in the caller's configured tariff currency.

Validation added: optimizer tests cover solar-supported charging, grid-import capacity, tariff slot selection and invalid profile lengths; API tests cover input pass-through and schema rejection of misaligned assumptions.

### Optimizer objective proof status

Each lexicographic CP-SAT solve is bounded by the configured solver time limit. A feasible incumbent is useful, but it is not the same as a proven optimum. Simulation responses therefore expose:

- `objective_stage_statuses`: the CP-SAT status for priority-weighted energy, fulfilment fairness, grid-import peak, tariff cost (or `SKIPPED` when no tariff is supplied), and the final load-sensitive tie-break.
- `lexicographic_optimality_proven`: true only when every applicable stage reports `OPTIMAL`.
- Overall `status` remains `FEASIBLE` if any applicable stage stops with a feasible-but-unproven result.

When an earlier stage returns `FEASIBLE`, later stages preserve that stage's best incumbent value; the API does not claim that the corresponding objective value is globally optimal. Consumers and research exports should retain these status fields when interpreting schedule quality.

## Reproducible seeded optimizer trials

The production CP-SAT optimizer accepts an optional non-negative integer `solver_seed` (default `0`) and returns the seed with its result. It uses one search worker and the explicit seed to make tie-breaking repeatable for identical inputs under the same OR-Tools version and execution environment. This is not a guarantee of bit-for-bit identity across OR-Tools versions, platforms or changed solver parameters.

The synthetic objective benchmark passes each scenario's deterministic seed into the production optimizer and writes `solver_seed` to each CSV trial row. Repeated trials should distinguish two ideas: a fixed seed/input repeatability check, and different seeded synthetic scenarios used to sample scenario variability. A different scenario seed changes generated EV/load assumptions; it does not itself establish statistical significance or algorithm superiority.

Validation includes repeated identical-input runs for multiple seeds and invalid-seed rejection. Record the commit SHA, OR-Tools version, scenario seed, solver seed, input configuration, solver status and objective-stage statuses alongside any research result.


## Rolling-origin forecast validation

The backend forecasting utilities now include an expanding-window rolling-origin backtest, and `backend/scripts/rolling_origin_forecast.py` exports reproducible fold-level and aggregate research artifacts.

### Input format

Supply a chronological CSV with exactly these required columns (additional columns are ignored):

```csv
timestamp,load_kw
2026-01-01T00:00:00+05:30,18.4
2026-01-01T00:30:00+05:30,17.9
2026-01-01T01:00:00+05:30,17.2
```

Run from the `backend/` directory:

```bash
python scripts/rolling_origin_forecast.py path/to/load-history.csv \
  --min-train-size 48 --horizon 4 --step-size 4 \
  --output-prefix benchmark-results/rolling-origin
```

The runner writes a versioned JSON artifact with aggregate metrics, fold metadata, Python/NumPy versions, configuration and provenance notes, plus a CSV with one row per fold. Set `MEGAVOLT_COMMIT_SHA` in the environment when recording a run to include the source revision. The models are deterministic, so no random seed is used.

### Validation protocol

- Timestamps must be valid ISO-8601 strings, strictly increasing, unique, and consistently timezone-aware or consistently timezone-naive.
- The default initial training window is 48 slots; each fold forecasts the next four slots and advances by four slots. Training history expands at each origin.
- Each fold fits its linear trend using only the historical prefix before that fold's test window. A last-observed-value persistence forecast is reported as a baseline.
- Reports include MAE, RMSE and sMAPE for every fold and pooled out-of-sample predictions. sMAPE is defined as zero for a slot where both actual and predicted values are zero.
- The CSV must contain real timestamped history supplied by the operator. The script does not bundle fabricated site measurements or fetch telemetry.
- Results remain research/decision-support evidence, not a guarantee of future site accuracy. Document site, meter, units, sampling interval, missing-data handling and data provenance before interpreting results.

Tests cover fold chronology, expanding training sizes, zero-load sMAPE behavior, invalid timestamp order/alignment, minimum history, and a leakage guard proving that changing observations after the first test window does not alter that fold's result.


## Persistent rolling-origin validation records

Rolling-origin forecast evaluations can now be saved through the energy research API:

- `POST /api/energy/forecast-validation-runs` accepts a name, model version, data provenance, aligned timestamp/load arrays (used only to compute a fingerprint), validation configuration and an optional 40-character commit SHA. The API reruns the rolling-origin evaluator server-side and stores its computed aggregate metrics and fold summaries.
- `GET /api/energy/forecast-validation-runs` lists recent records; use `?dataset_sha256=<hash>` to find runs for an identical canonical dataset.
- `GET /api/energy/forecast-validation-runs/{id}` retrieves one immutable record.

Records use schema `megavolt.rolling-origin-forecast.v1`. The API computes SHA-256 over canonical timestamp/load pairs and stores the digest, observation count, provenance, model/configuration metadata, aggregate metrics and fold summaries. Raw timestamp/load observations are not stored. The fingerprint supports exact-input matching, not proof of data origin or authenticity; operators remain responsible for documenting provenance. The API recomputes validation results from the submitted series before saving, so callers cannot substitute arbitrary metric or fold values. Only the dataset fingerprint, observation count, configuration, computed metrics and fold summaries are retained.


### Forecasting page workflow

The dashboard navigation exposes a Load forecasting workspace. Users can upload a CSV with `timestamp` and `load_kw` headers, label the dataset provenance and model version, configure the expanding-window training size, forecast horizon and origin step, and run validation. The backend recomputes the trend and persistence metrics and saves the validation record. The page lists the latest 30 records and expands each record to show its dataset fingerprint, configuration and fold-level results. The CSV is processed in the browser and sent for fingerprinting/evaluation; raw observations are not persisted in the research record. Users should retain their source CSV to reproduce a run.


### Comparing saved forecast validation runs

The Forecasting page allows selection of two to four saved validation runs. The comparison table shows trend and persistence MAE, RMSE and sMAPE, with metric deltas relative to the first selected run. It explicitly distinguishes (1) like-for-like runs with matching dataset SHA-256, model version and validation configuration, (2) same-dataset runs with different model/configuration settings, and (3) runs with different dataset fingerprints. Lower error metrics are better; cross-dataset comparisons are descriptive and should not be used to attribute performance changes to a model alone.


### Forecast comparison report exports

When two to four saved validation runs are selected, the comparison workspace can export a CSV containing run identifiers, dataset fingerprints, model versions, validation configurations, aggregate trend/persistence MAE, RMSE and sMAPE, metric deltas relative to the first selected run, and fold-level metrics with training/test-window metadata. CSV cells are quoted and formula-like text is prefixed to reduce spreadsheet formula-injection risk. The Print / Save PDF action opens the browser print dialog with a report-focused landscape layout; choose the browser's Save as PDF destination to create a PDF. Reports contain computed validation summaries and fingerprints, not raw source observations.


### Fold-wise forecast accuracy charts

Expanded saved validation runs now include an interactive line chart comparing the linear-trend model with the last-value persistence baseline across chronological future-only folds. Users can switch between MAE (kW), RMSE (kW) and sMAPE (%). The chart complements the fold table: it helps reveal variation between validation windows that can be hidden by pooled averages. Lower error is better. These visualizations remain retrospective research diagnostics and do not establish accuracy on future or unmeasured site conditions.


## Electrical engineering scenario screening — phase 2 foundation

The additive `POST /api/energy/electrical-assessment` endpoint evaluates three aligned per-phase real-power profiles (`phase_a_kw`, `phase_b_kw`, `phase_c_kw`) against user-supplied electrical assumptions. It reports:
- Per-slot phase-load imbalance as maximum absolute phase deviation from the average divided by average phase load.
- Transformer apparent loading as total three-phase real power divided by configured power factor and nameplate kVA.
- Approximate feeder voltage drop using the most-loaded phase current, nominal balanced phase voltage and a two-conductor R/X approximation.
- A first-order top-oil and winding hot-spot temperature screen using user-supplied rated rises and thermal time constants.

The endpoint is advisory and does not control or protect equipment. All asset ratings, impedances, ambient temperature and thermal constants must be sourced from verified equipment/site data or explicitly labelled assumptions. The voltage-drop calculation is an approximation, not an unbalanced multi-phase load-flow solution. The thermal calculation is not an IEC/IEEE loss-of-life model and must not be used to set relay or trip thresholds. The built-in 10%, 5%, 100% and 110 C indicators are screening flags only, not universal regulatory limits.

Example request:

```json
{
  "phase_a_kw": [24, 30, 35],
  "phase_b_kw": [22, 28, 33],
  "phase_c_kw": [20, 27, 32],
  "slot_minutes": 15,
  "nominal_voltage_ll_v": 415,
  "power_factor": 0.95,
  "feeder_length_km": 0.18,
  "resistance_ohm_per_km": 0.38,
  "reactance_ohm_per_km": 0.08,
  "transformer_rating_kva": 250,
  "ambient_temperature_c": 35,
  "top_oil_rise_at_rated_c": 55,
  "winding_hotspot_gradient_at_rated_c": 25,
  "oil_time_constant_minutes": 180,
  "winding_time_constant_minutes": 7
}
```


## Bhubaneswar evening-peak stress benchmark

The additive `GET /api/energy/benchmarks/evening-peak?scenario=apartment` and `?scenario=it_park` endpoint runs deterministic synthetic 18:00–22:00 scenarios in sixteen 15-minute slots. The apartment profile models 12 EVs and a 160 kVA transformer; the IT park profile models 30 EVs and a 315 kVA transformer. These are illustrative scenario parameters, not surveyed Bhubaneswar site measurements.

For each fleet, the benchmark constructs an unmanaged earliest-available charging baseline, then invokes the production OR-Tools CP-SAT scheduler with a configured grid-import ceiling. It compares total-load peak, transformer nameplate loading, time above nameplate, phase imbalance, approximate feeder voltage drop and first-order winding hot-spot estimates. It also reports delivered and unmet energy and the optimizer's fairness summary.

The Energy Intelligence page exposes this as the TX-ELE-03 evening-peak stress test. Select an apartment or IT park scenario and run the comparison. Results are labelled `synthetic_demo`; they must not be represented as observed feeder, transformer or DISCOM data. The unmanaged baseline intentionally charges EVs as soon as they are available and does not enforce the configured site ceiling. The coordinated schedule does enforce the configured optimizer grid-import ceiling, but the electrical screening calculations are post-hoc estimates and do not represent a protection relay or certified power-flow simulation.


### Configurable evening-peak benchmark assumptions

The `GET /api/energy/benchmarks/evening-peak` endpoint accepts optional `ev_count` (3–60), `transformer_rating_kva` (25–2000 kVA) and `site_limit_kw` (20–1000 kW) overrides. Omitted values use the selected residential or IT-park preset. Overrides are applied to a copy of the preset, so one request cannot mutate later runs. The UI validates the same bounds before requesting a benchmark. These are bounded synthetic demonstration parameters, not recommendations for actual equipment sizing or site operating limits.


For feasibility, a custom site import ceiling must also be at least the selected scenario's peak building-only load (96 kW for the apartment preset, 220 kW for the IT-park preset). This prevents asking the optimizer to satisfy a ceiling that the non-EV building load already exceeds.

### Reproducible evening-peak benchmark history

Benchmark summaries can be saved with `POST /api/energy/benchmarks/evening-peak/runs`, listed with `GET /api/energy/benchmarks/evening-peak/runs?limit=10` (optionally filtered by `scenario`), and retrieved by ID. The Energy Intelligence page provides a save action and a recent-history table. Each record stores the scenario, EV count, transformer rating, site import ceiling, solver status/seed, headline unmanaged-versus-coordinated metrics, and optional source commit SHA. The database intentionally stores compact summaries rather than per-slot traces; download the CSV from the live result when detailed slot-level data is required. Records retain the `synthetic_demo` provenance label and are not measured-site evidence.

### Comparing saved evening-peak benchmark runs

The Energy Intelligence benchmark history can compare any two saved summaries. The comparison reports peak reduction, unmanaged/coordinated peak load, transformer loading, phase imbalance, estimated voltage drop, estimated winding hot-spot, and delivered/unmet EV energy. It shows the second run minus the first and preserves unavailable values as unavailable.

A configuration compatibility check compares scenario, EV fleet size, transformer rating, site import ceiling, slot duration/count, benchmark schema version and solver seed. Differences or missing metadata are displayed rather than hidden. Metric deltas remain descriptive when assumptions differ, but such runs are explicitly marked as not like-for-like. This comparison is not a controlled experiment, causal analysis, or statistical significance test; electrical quantities remain screening estimates from synthetic scenarios.

### Downloadable benchmark comparison report

After selecting two saved benchmark runs, the Energy Intelligence page can export a CSV comparison report. The report includes run IDs and names, scenario, solver status and seed, source commit SHA when recorded, timestamps, configuration-match results, all available metric values and second-minus-first deltas. It also embeds synthetic-data provenance and the limitations of the simplified electrical estimates. CSV cells are quoted and spreadsheet formula-like text is neutralized before export. The report is a descriptive engineering comparison, not a certified electrical study or statistical experiment.

### Saved benchmark experiment dashboard

The Energy Intelligence workspace includes a scenario-filtered trend dashboard built from the latest saved benchmark summaries. It plots peak reduction, coordinated transformer loading, Jain fairness index and unmet EV energy in chronological order, and provides a run-inspection table with EV count, transformer rating, site ceiling, solver status and provenance. The dashboard flags mixed configurations or provenance so exploratory trends are not mistaken for controlled comparisons. It uses only persisted summary metrics; per-slot traces are not reconstructed.

### Persistent research experiment groups

The Energy Intelligence workspace now connects saved optimizer simulation records to the existing `/api/energy/research/experiments` endpoints. Users can select 2–100 existing runs, assign a study name and create a persisted descriptive group summary without changing source simulation records. The page lists saved groups with run count, provenance and mean peak reduction, and supports side-by-side comparison of two groups across mean peak reduction, EV fulfilment, peak grid import and unmet EV energy.

Group comparison reports second-minus-first mean deltas, sample counts and available sample standard deviations. Different provenance or algorithm versions trigger a comparability warning. Even when those fields match, the result remains descriptive: run membership, site limits, fleet sizes and other configuration differences may still matter. The group summary does not establish causal superiority or statistical significance.

### Research experiment comparison exports

When two saved research groups are selected, the Energy Intelligence page can export a combined CSV or open a print-ready report that can be saved as PDF through the browser's print dialog. The report includes each group's ID, name, description, algorithm version, provenance, creation time, source run IDs, per-run solver status and available configuration assumptions, distribution count/mean/median/sample standard deviation/minimum/maximum, and second-minus-first group mean differences. Missing metric values remain blank/unavailable rather than being coerced to zero. CSV text cells are quoted and formula-like text is neutralized; printable HTML escapes user-supplied text before rendering. The persisted group record does not contain a source commit SHA or every optimizer setting, so the report explicitly identifies that metadata limitation. These are descriptive summaries, not causal or statistical-significance claims.


### Configuration-aware research comparability

Research group comparison now checks the complete per-group distribution of the persisted EV fleet count, site import limit and slot duration (including how many runs use each configuration). A missing configuration field is treated as unknown, not as a match. The comparison's `comparable` flag requires matching provenance, algorithm version and configuration profile; warnings identify which checks failed. This is a screening check, not proof that every modelling assumption is identical: charger constraints, tariffs, solar inputs, priorities and other settings are not all persisted in the source run summary.

### Persisted-run reproducibility fingerprints

Each newly created research experiment now includes a SHA-256 fingerprint for every selected saved simulation record. The canonical fingerprint covers the persisted simulation type, provenance, solver status, site limit, slot duration, EV count, saved metrics and saved result payload. Research summaries retain the per-run fingerprints and an ordered group fingerprint manifest. Repeated fingerprinting of an unchanged record is deterministic; a change to fingerprinted content changes its digest.

These are record-integrity and traceability fingerprints, not proof of bit-for-bit solver replay. Legacy simulation records do not consistently retain solver parameters, dependency lock state, runtime image digest or source commit. The API explicitly marks these manifests as not replay-ready and does not invent missing execution metadata.

### Solver replay manifests (new simulation runs)

New `/api/simulation/run` records now retain a versioned replay manifest inside the saved result. It includes the exact validated request snapshot (building load, EV requests, solar and tariff assumptions), a SHA-256 input digest, the optimizer's explicit CP-SAT configuration (time limit, worker count, random seed and objective-stage order), Python and OR-Tools versions, the observed versions of key installed distributions, a SHA-256 digest of the backend requirements specification, and a deployment commit SHA when the platform exposes one. A container image digest is included only when supplied by the hosting environment. The read-only endpoint `GET /api/energy/history/{run_id}/reproducibility` returns this manifest. Older runs are reported as `legacy_metadata_unavailable`; no historical inputs are guessed or reconstructed.

The manifest deliberately reports `replay_ready: false`. A complete dependency-lock digest and deployment image digest are not yet captured, and matching solver inputs/settings alone do not guarantee bit-for-bit identical schedules across builds or platforms. The endpoint is an auditability aid, not a replay executor or an engineering certification.


The requirements digest is a fingerprint of the checked-in version-range specification, not a resolved lockfile: transitive dependency versions can still vary. MegaVolt currently does not check in a fully resolved Python lockfile. The manifest records selected installed package versions to improve diagnostics, while leaving replay readiness false until a resolved dependency set and immutable deployment image can be verified.

### Backend image source identification

The backend Dockerfile accepts an optional `SOURCE_COMMIT_SHA` build argument and exposes it as `GIT_COMMIT_SHA` for the replay manifest. Local and CI image builds can pass the checked-out commit with `docker build --build-arg SOURCE_COMMIT_SHA="$(git rev-parse HEAD)" -f backend/Dockerfile backend`. Render's runtime-provided `RENDER_GIT_COMMIT` remains preferred when available. Builds that omit the argument and run outside Render correctly report the source commit as unavailable; the Dockerfile does not guess it. This identifies source, but does not make the image immutable or supply its registry digest.
