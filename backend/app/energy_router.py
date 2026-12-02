"""Energy intelligence calculations and persistent research endpoints."""
from statistics import mean, median, stdev
import hashlib
import json
import math
from math import isfinite

from fastapi import APIRouter, Body, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import ResearchExperiment, SimulationRun, EnergySensitivityExperiment, ForecastValidationRun, EveningPeakBenchmarkRun
from app.energy_sensitivity import evaluate_energy_sensitivity
from app.forecasting import rolling_origin_backtest

from app.energy_intelligence import (
    analyze_saved_simulation,
    build_site_digital_twin_snapshot,
    compare_research_schedules,
    estimate_energy_cost_and_emissions,
    evaluate_charging_fairness,
    simulate_site_energy_balance,
)

router = APIRouter(prefix="/api/energy", tags=["energy intelligence"])


def _run_calculation(function, payload: dict):
    try:
        return function(**payload)
    except (TypeError, ValueError) as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


@router.post("/fairness")
def charging_fairness(payload: dict = Body(...)):
    return _run_calculation(evaluate_charging_fairness, payload)


@router.post("/economics")
def energy_economics(payload: dict = Body(...)):
    return _run_calculation(estimate_energy_cost_and_emissions, payload)


@router.post("/site-balance")
def site_energy_balance(payload: dict = Body(...)):
    return _run_calculation(simulate_site_energy_balance, payload)


@router.post("/digital-twin")
def site_digital_twin(payload: dict = Body(...)):
    return _run_calculation(build_site_digital_twin_snapshot, payload)


@router.post("/research/compare")
def research_comparison(payload: dict = Body(...)):
    return _run_calculation(compare_research_schedules, payload)


@router.post("/scenario-sensitivity")
def energy_scenario_sensitivity(payload: dict = Body(...)):
    """Compare bounded solar, tariff and carbon assumptions without changing a schedule."""
    return _run_calculation(evaluate_energy_sensitivity, payload)



@router.get("/history/{run_id}/reproducibility")
def saved_history_reproducibility(run_id: int, db: Session = Depends(get_db)):
    """Return captured solver inputs and environment metadata without claiming replay equivalence."""
    run = db.get(SimulationRun, run_id)
    if run is None:
        raise HTTPException(404, "Saved simulation run not found.")
    result = run.result_json or {}
    manifest = result.get("reproducibility_manifest")
    if not isinstance(manifest, dict):
        return {
            "run_id": run.id,
            "manifest": None,
            "replay_ready": False,
            "status": "legacy_metadata_unavailable",
            "note": "This saved run predates solver replay manifests; its original inputs and runtime metadata are not reconstructed.",
        }
    return {
        "run_id": run.id,
        "manifest": manifest,
        "replay_ready": False,
        "status": "captured_inputs_environment_incomplete",
        "note": "Inputs and key solver settings are captured, but the dependency lock and deployment image are not verified; this is not a bit-for-bit replay guarantee.",
    }


@router.post("/history/{run_id}/analysis")
def analyze_saved_history(
    run_id: int,
    payload: dict = Body(default={}),
    db: Session = Depends(get_db),
):
    """Analyse a persisted optimizer result without modifying its saved record."""
    if not isinstance(payload, dict):
        raise HTTPException(422, "Analysis payload must be a JSON object.")
    allowed = {
        "solar_generation_kw", "tariff_per_kwh", "carbon_intensity_kg_per_kwh",
        "battery_capacity_kwh", "initial_battery_soc_kwh",
        "battery_charge_limit_kw", "battery_discharge_limit_kw",
        "round_trip_efficiency",
    }
    unexpected = set(payload) - allowed
    if unexpected:
        raise HTTPException(422, f"Unsupported analysis fields: {', '.join(sorted(unexpected))}")
    run = db.get(SimulationRun, run_id)
    if run is None:
        raise HTTPException(404, "Saved simulation run not found.")
    try:
        analysis = analyze_saved_simulation(
            result_json=run.result_json or {},
            site_limit_kw=run.site_limit_kw,
            slot_minutes=run.slot_minutes,
            **payload,
        )
    except (TypeError, ValueError) as exc:
        raise HTTPException(422, detail=str(exc)) from exc
    return {
        "run": {
            "id": run.id,
            "created_at": run.created_at.isoformat(),
            "status": run.solver_status,
            "data_provenance": run.data_provenance,
            "site_limit_kw": run.site_limit_kw,
            "slot_minutes": run.slot_minutes,
            "ev_count": run.ev_count,
        },
        **analysis,
        "saved_record_modified": False,
    }


def _experiment_summary(experiment: ResearchExperiment) -> dict:
    return {
        "id": experiment.id,
        "name": experiment.name,
        "description": experiment.description,
        "algorithm_version": experiment.algorithm_version,
        "data_provenance": experiment.data_provenance,
        "source_run_ids": experiment.source_run_ids_json,
        "run_count": len(experiment.source_run_ids_json),
        "metrics": experiment.metrics_json,
        "created_at": experiment.created_at.isoformat(),
    }


def _canonical_fingerprint(value: dict) -> str:
    """Hash a stable JSON representation of persisted source-run content."""
    canonical = json.dumps(value, sort_keys=True, separators=(",", ":"), ensure_ascii=False, allow_nan=False)
    return hashlib.sha256(canonical.encode("utf-8")).hexdigest()


def _run_reproducibility_snapshot(run: SimulationRun) -> dict:
    """Describe fingerprint scope without implying full solver replay."""
    source = {
        "fingerprint_schema": "megavolt.saved-run.v1",
        "simulation_type": getattr(run, "simulation_type", None),
        "data_provenance": run.data_provenance,
        "solver_status": run.solver_status,
        "site_limit_kw": run.site_limit_kw,
        "slot_minutes": run.slot_minutes,
        "ev_count": run.ev_count,
        "metrics": run.metrics_json or {},
        "result": run.result_json or {},
    }
    try:
        fingerprint = _canonical_fingerprint(source)
    except (TypeError, ValueError) as exc:
        raise HTTPException(422, f"Saved run {run.id} contains data that cannot be fingerprinted: {exc}") from exc
    manifest = (run.result_json or {}).get("reproducibility_manifest")
    has_manifest = isinstance(manifest, dict)
    return {
        "schema": "megavolt.saved-run-fingerprint.v1",
        "algorithm": "SHA-256",
        "fingerprint": fingerprint,
        "scope": "persisted_simulation_record",
        "manifest_status": (
            "captured_inputs_environment_incomplete" if has_manifest
            else "legacy_metadata_unavailable"
        ),
        "manifest": manifest if has_manifest else None,
        "replay_ready": False,
        "limitations": [
            "This fingerprint detects changes to the persisted record; it does not prove the original solver environment can be recreated.",
            "New records capture validated inputs and key CP-SAT settings, but dependency-lock and deployment-image identity remain unverified.",
            "Legacy records do not have reconstructed solver inputs or runtime metadata.",
        ],
    }

def _metric_distribution(values: list[float]) -> dict:
    if not values:
        return {"count": 0, "mean": None, "median": None, "sample_stddev": None, "min": None, "max": None}
    return {
        "count": len(values),
        "mean": mean(values),
        "median": median(values),
        "sample_stddev": stdev(values) if len(values) > 1 else None,
        "min": min(values),
        "max": max(values),
    }


@router.post("/research/experiments")
def create_research_experiment(payload: dict = Body(...), db: Session = Depends(get_db)):
    """Persist a reproducible, read-only summary across existing simulation runs."""
    if not isinstance(payload, dict):
        raise HTTPException(422, "Experiment payload must be a JSON object.")
    allowed = {"name", "description", "algorithm_version", "run_ids"}
    unexpected = set(payload) - allowed
    if unexpected:
        raise HTTPException(422, f"Unsupported experiment fields: {', '.join(sorted(unexpected))}")

    name = payload.get("name")
    description = payload.get("description", "")
    algorithm_version = payload.get("algorithm_version", "unspecified")
    run_ids = payload.get("run_ids")
    if not isinstance(name, str) or not name.strip() or len(name.strip()) > 160:
        raise HTTPException(422, "Experiment name must contain 1 to 160 characters.")
    if not isinstance(description, str) or len(description) > 1000:
        raise HTTPException(422, "Experiment description must be 1000 characters or fewer.")
    if not isinstance(algorithm_version, str) or not algorithm_version.strip() or len(algorithm_version.strip()) > 80:
        raise HTTPException(422, "Algorithm version must contain 1 to 80 characters.")
    if (
        not isinstance(run_ids, list)
        or not 2 <= len(run_ids) <= 100
        or any(not isinstance(run_id, int) or isinstance(run_id, bool) or run_id <= 0 for run_id in run_ids)
        or len(set(run_ids)) != len(run_ids)
    ):
        raise HTTPException(422, "Select 2 to 100 unique positive saved run IDs.")

    runs = []
    for run_id in run_ids:
        run = db.get(SimulationRun, run_id)
        if run is None:
            raise HTTPException(404, f"Saved simulation run {run_id} was not found.")
        runs.append(run)

    per_run = []
    metric_values = {
        "peak_reduction_kw": [],
        "mean_fulfillment_percent": [],
        "peak_grid_import_kw": [],
        "unmet_energy_kwh": [],
    }
    try:
        for run in runs:
            analysis = analyze_saved_simulation(
                result_json=run.result_json or {},
                site_limit_kw=run.site_limit_kw,
                slot_minutes=run.slot_minutes,
            )
            fairness = analysis["fairness"]
            research = analysis["research_comparison"]
            energy = analysis["energy_balance"]
            delivered = (run.result_json or {}).get("ev_energy_delivered_kwh") or {}
            unmet = (run.result_json or {}).get("ev_energy_unmet_kwh") or {}
            values = {
                "peak_reduction_kw": research.get("peak_reduction_kw") if research else None,
                "mean_fulfillment_percent": fairness.get("mean_fulfillment_percent"),
                "peak_grid_import_kw": energy.get("peak_grid_import_kw"),
                "unmet_energy_kwh": sum(float(value) for value in unmet.values()),
            }
            for key, value in values.items():
                if isinstance(value, (int, float)) and not isinstance(value, bool) and isfinite(value):
                    metric_values[key].append(float(value))
            per_run.append({
                "run_id": run.id,
                "created_at": run.created_at.isoformat(),
                "solver_status": run.solver_status,
                "data_provenance": run.data_provenance,
                "site_limit_kw": run.site_limit_kw,
                "slot_minutes": run.slot_minutes,
                "ev_count": run.ev_count,
                "metrics": values,
                "reproducibility": _run_reproducibility_snapshot(run),
            })
    except (TypeError, ValueError, KeyError) as exc:
        raise HTTPException(422, f"Could not analyse one of the saved runs: {exc}") from exc

    provenances = {run.data_provenance for run in runs}
    experiment = ResearchExperiment(
        name=name.strip(),
        description=description.strip(),
        algorithm_version=algorithm_version.strip(),
        data_provenance=next(iter(provenances)) if len(provenances) == 1 else "mixed",
        source_run_ids_json=list(run_ids),
        metrics_json={
            "run_count": len(runs),
            "per_run": per_run,
            "reproducibility": {
                "schema": "megavolt.research-group-fingerprint.v1",
                "algorithm": "SHA-256",
                "source_run_fingerprints": [item["reproducibility"]["fingerprint"] for item in per_run],
                "scope": "ordered_source_run_fingerprints",
                "replay_ready": False,
                "note": "A record-integrity fingerprint, not a complete solver replay manifest.",
            },
            "distributions": {key: _metric_distribution(values) for key, values in metric_values.items()},
            "runtime_seconds": None,
            "runtime_note": "Solver runtime is not persisted consistently in the source simulation records and is not estimated.",
            "comparison_note": "Descriptive statistics across selected saved runs. Interpret results alongside solver status, data provenance, scenario settings and energy completion; this summary does not establish causal superiority.",
        },
    )
    db.add(experiment)
    db.commit()
    db.refresh(experiment)
    return _experiment_summary(experiment)


@router.get("/research/experiments")
def list_research_experiments(
    limit: int = Query(default=50, ge=1, le=100),
    db: Session = Depends(get_db),
):
    experiments = db.query(ResearchExperiment).order_by(
        ResearchExperiment.created_at.desc(), ResearchExperiment.id.desc()
    ).limit(limit).all()
    return {"items": [_experiment_summary(item) for item in experiments], "count": len(experiments)}


@router.get("/research/experiments/{experiment_id}")
def get_research_experiment(experiment_id: int, db: Session = Depends(get_db)):
    experiment = db.get(ResearchExperiment, experiment_id)
    if experiment is None:
        raise HTTPException(404, "Research experiment not found.")
    return _experiment_summary(experiment)


# Persistent energy-sensitivity experiment snapshots. Inputs and result values are
# retained together; these endpoints do not affect simulation schedules.
def _sensitivity_summary(item: EnergySensitivityExperiment) -> dict:
    return {
        "id": item.id, "name": item.name, "description": item.description,
        "provenance": item.provenance, "schema_version": item.schema_version,
        "input": item.input_json, "result": item.result_json,
        "created_at": item.created_at.isoformat(),
    }


@router.post("/sensitivity-experiments")
def save_sensitivity_experiment(payload: dict = Body(...), db: Session = Depends(get_db)):
    if not isinstance(payload, dict):
        raise HTTPException(422, "Experiment payload must be a JSON object.")
    allowed = {"name", "description", "provenance", "input"}
    unexpected = set(payload) - allowed
    if unexpected:
        raise HTTPException(422, f"Unsupported experiment fields: {', '.join(sorted(unexpected))}")
    name, description, provenance, input_payload = (
        payload.get("name"), payload.get("description", ""),
        payload.get("provenance", "caller-supplied assumptions"), payload.get("input")
    )
    if not isinstance(name, str) or not name.strip() or len(name.strip()) > 160:
        raise HTTPException(422, "Experiment name must contain 1 to 160 characters.")
    if not isinstance(description, str) or len(description) > 1000:
        raise HTTPException(422, "Description must be 1000 characters or fewer.")
    if not isinstance(provenance, str) or not provenance.strip() or len(provenance) > 120:
        raise HTTPException(422, "Provenance must contain 1 to 120 characters.")
    if not isinstance(input_payload, dict):
        raise HTTPException(422, "input must be a JSON object.")
    try:
        result = evaluate_energy_sensitivity(**input_payload)
    except (TypeError, ValueError) as exc:
        raise HTTPException(422, detail=str(exc)) from exc
    item = EnergySensitivityExperiment(
        name=name.strip(), description=description.strip(), provenance=provenance.strip(),
        schema_version="megavolt.energy-sensitivity.v1",
        input_json=input_payload, result_json=result,
    )
    db.add(item)
    db.commit()
    db.refresh(item)
    return _sensitivity_summary(item)


@router.get("/sensitivity-experiments")
def list_sensitivity_experiments(limit: int = Query(default=50, ge=1, le=100), db: Session = Depends(get_db)):
    items = db.query(EnergySensitivityExperiment).order_by(
        EnergySensitivityExperiment.created_at.desc(), EnergySensitivityExperiment.id.desc()
    ).limit(limit).all()
    return {"items": [_sensitivity_summary(item) for item in items], "count": len(items)}


@router.get("/sensitivity-experiments/{experiment_id}")
def get_sensitivity_experiment(experiment_id: int, db: Session = Depends(get_db)):
    item = db.get(EnergySensitivityExperiment, experiment_id)
    if item is None:
        raise HTTPException(404, "Sensitivity experiment not found.")
    return _sensitivity_summary(item)


@router.post("/sensitivity-experiments/compare")
def compare_sensitivity_experiments(payload: dict = Body(...), db: Session = Depends(get_db)):
    if not isinstance(payload, dict) or set(payload) != {"experiment_ids"}:
        raise HTTPException(422, "Provide only experiment_ids.")
    ids = payload.get("experiment_ids")
    if (not isinstance(ids, list) or not 2 <= len(ids) <= 50
        or any(not isinstance(i, int) or isinstance(i, bool) or i <= 0 for i in ids)
        or len(set(ids)) != len(ids)):

        raise HTTPException(422, "Select 2 to 50 unique positive experiment IDs.")
    items = [db.get(EnergySensitivityExperiment, i) for i in ids]
    if any(item is None for item in items):
        raise HTTPException(404, "One or more sensitivity experiments were not found.")
    snapshots = [_sensitivity_summary(item) for item in items]
    first = snapshots[0]
    compatibility_checks = {
        "schema_version": all(item["schema_version"] == first["schema_version"] for item in snapshots),
        "slot_minutes": all(item["input"].get("slot_minutes") == first["input"].get("slot_minutes") for item in snapshots),
        "series_length": all(len(item["input"].get("building_load_kw", [])) == len(first["input"].get("building_load_kw", [])) for item in snapshots),
        "base_profiles": all(all(item["input"].get(key) == first["input"].get(key) for key in ("building_load_kw", "ev_charge_kw", "solar_generation_kw", "tariff_per_kwh", "carbon_intensity_kg_per_kwh")) for item in snapshots),
        "battery_assumptions": all(all(item["input"].get(key, default) == first["input"].get(key, default) for key, default in (("battery_capacity_kwh", 0.0), ("initial_battery_soc_kwh", 0.0), ("battery_charge_limit_kw", 0.0), ("battery_discharge_limit_kw", 0.0), ("round_trip_efficiency", 0.90))) for item in snapshots),
    }
    compatible = all(compatibility_checks.values())
    return {
        "items": snapshots, "schema_compatible": compatible,
        "compatibility_checks": compatibility_checks,
        "comparison_note": "Snapshots are returned side by side. A compatible flag means the stored schema, slot duration, series length, base profiles and battery assumptions match; multiplier grids can still differ. This comparison does not establish causality or statistical significance.",
    }


# Rolling-origin forecast validation snapshots retain metrics and fold summaries,
# but never the raw load series. Dataset SHA-256 supports exact-data comparisons.
def _forecast_validation_summary(item: ForecastValidationRun) -> dict:
    return {"id": item.id, "name": item.name, "description": item.description, "schema_version": item.schema_version, "model_version": item.model_version, "data_provenance": item.data_provenance, "dataset_sha256": item.dataset_sha256, "observation_count": item.observation_count, "configuration": item.configuration_json, "metrics": item.metrics_json, "folds": item.folds_json, "commit_sha": item.commit_sha, "created_at": item.created_at.isoformat(), "raw_observations_persisted": False}


@router.post("/forecast-validation-runs")
def save_forecast_validation_run(payload: dict = Body(...), db: Session = Depends(get_db)):
    if not isinstance(payload, dict):
        raise HTTPException(422, "Validation record must be a JSON object.")
    allowed = {"name", "description", "model_version", "data_provenance", "timestamps", "load_kw", "configuration", "commit_sha"}
    unexpected = set(payload) - allowed
    if unexpected:
        raise HTTPException(422, f"Unsupported validation fields: {', '.join(sorted(unexpected))}")
    name, description = payload.get("name"), payload.get("description", "")
    model_version, provenance = payload.get("model_version"), payload.get("data_provenance")
    timestamps, loads = payload.get("timestamps"), payload.get("load_kw")
    configuration = payload.get("configuration")
    commit_sha = payload.get("commit_sha")
    if not isinstance(name, str) or not name.strip() or len(name.strip()) > 160:
        raise HTTPException(422, "Name must contain 1 to 160 characters.")
    if not isinstance(description, str) or len(description) > 1000:
        raise HTTPException(422, "Description must be 1000 characters or fewer.")
    if not isinstance(model_version, str) or not model_version.strip() or len(model_version) > 80:
        raise HTTPException(422, "model_version must contain 1 to 80 characters.")
    if not isinstance(provenance, str) or not provenance.strip() or len(provenance) > 160:
        raise HTTPException(422, "data_provenance must contain 1 to 160 characters.")
    if not isinstance(timestamps, list) or not isinstance(loads, list) or len(timestamps) != len(loads) or len(loads) < 15 or len(loads) > 100000:
        raise HTTPException(422, "Provide 15 to 100000 aligned timestamp and load observations.")
    try:
        canonical = []
        for timestamp, load in zip(timestamps, loads):
            if not isinstance(timestamp, str) or not timestamp.strip():
                raise ValueError("timestamps must be non-empty strings.")
            numeric = float(load)
            if not math.isfinite(numeric) or numeric < 0:
                raise ValueError("load_kw values must be finite and non-negative.")
            canonical.append({"timestamp": timestamp, "load_kw": numeric})
        fingerprint = hashlib.sha256(json.dumps(canonical, sort_keys=True, separators=(",", ":"), ensure_ascii=False, allow_nan=False).encode("utf-8")).hexdigest()
    except (TypeError, ValueError, OverflowError) as exc:
        raise HTTPException(422, f"Invalid dataset fingerprint input: {exc}") from exc
    if not isinstance(configuration, dict) or set(configuration) - {"min_train_size", "horizon", "step_size"}:
        raise HTTPException(422, "configuration must contain only min_train_size, horizon and step_size.")
    try:
        result = rolling_origin_backtest(
            timestamps, loads,
            min_train_size=configuration.get("min_train_size", 12),
            horizon=configuration.get("horizon", 4),
            step_size=configuration.get("step_size"),
        )
    except (TypeError, ValueError) as exc:
        raise HTTPException(422, f"Could not validate supplied forecast history: {exc}") from exc
    if commit_sha is not None and (not isinstance(commit_sha, str) or len(commit_sha) != 40 or any(ch not in "0123456789abcdefABCDEF" for ch in commit_sha)):
        raise HTTPException(422, "commit_sha must be a 40-character hexadecimal Git commit SHA.")
    item = ForecastValidationRun(name=name.strip(), description=description.strip(), schema_version="megavolt.rolling-origin-forecast.v1", model_version=model_version.strip(), data_provenance=provenance.strip(), dataset_sha256=fingerprint, observation_count=len(loads), configuration_json={"min_train_size": result["initial_training_slots"], "horizon": result["forecast_horizon_slots"], "step_size": result["step_size_slots"]}, metrics_json={"linear_trend": result["linear_trend"], "persistence_baseline": result["persistence_baseline"], "fold_count": result["fold_count"], "observations_evaluated": result["observations_evaluated"], "validation_note": result["validation_note"]}, folds_json=result["folds"], commit_sha=commit_sha.lower() if commit_sha else None)
    db.add(item)
    db.commit()
    db.refresh(item)
    return _forecast_validation_summary(item)


@router.get("/forecast-validation-runs")
def list_forecast_validation_runs(limit: int = Query(default=50, ge=1, le=100), dataset_sha256: str | None = Query(default=None, min_length=64, max_length=64), db: Session = Depends(get_db)):
    query = db.query(ForecastValidationRun)
    if dataset_sha256 is not None:
        if any(ch not in "0123456789abcdefABCDEF" for ch in dataset_sha256):
            raise HTTPException(422, "dataset_sha256 must be hexadecimal.")
        query = query.filter(ForecastValidationRun.dataset_sha256 == dataset_sha256.lower())
    items = query.order_by(ForecastValidationRun.created_at.desc(), ForecastValidationRun.id.desc()).limit(limit).all()
    return {"items": [_forecast_validation_summary(item) for item in items], "count": len(items)}


@router.get("/forecast-validation-runs/{run_id}")
def get_forecast_validation_run(run_id: int, db: Session = Depends(get_db)):
    item = db.get(ForecastValidationRun, run_id)
    if item is None:
        raise HTTPException(404, "Forecast validation run not found.")
    return _forecast_validation_summary(item)


@router.post("/electrical-assessment")
def electrical_scenario_assessment(payload: dict = Body(...)):
    """Screen per-phase loads and simplified feeder/transformer assumptions."""
    from app.electrical_model import assess_electrical_scenario

    if not isinstance(payload, dict):
        raise HTTPException(422, "Electrical assessment payload must be a JSON object.")
    try:
        return assess_electrical_scenario(**payload)
    except (TypeError, ValueError) as exc:
        raise HTTPException(422, detail=str(exc)) from exc


@router.get("/benchmarks/evening-peak")
def bhubaneswar_evening_peak_benchmark(
    scenario: str = Query(default="apartment"),
    ev_count: int | None = Query(default=None, ge=3, le=60),
    transformer_rating_kva: float | None = Query(default=None, ge=25, le=2000),
    site_limit_kw: float | None = Query(default=None, ge=20, le=1000),
):
    """Return a deterministic synthetic 18:00–22:00 benchmark with bounded overrides."""
    from app.evening_peak_benchmark import run_evening_peak_benchmark

    try:
        return run_evening_peak_benchmark(scenario, ev_count, transformer_rating_kva, site_limit_kw)
    except ValueError as exc:
        raise HTTPException(422, detail=str(exc)) from exc


def _benchmark_run_summary(item: EveningPeakBenchmarkRun) -> dict:
    return {
        "id": item.id, "name": item.name, "scenario": item.scenario,
        "schema_version": item.schema_version, "configuration": item.configuration_json,
        "metrics": item.metrics_json, "solver_status": item.solver_status,
        "solver_seed": item.solver_seed, "commit_sha": item.commit_sha,
        "created_at": item.created_at.isoformat(),
        "data_provenance": "synthetic_demo",
        "note": "Stored benchmark summary only; raw per-slot traces are not persisted.",
    }


@router.post("/benchmarks/evening-peak/runs")
def save_evening_peak_benchmark_run(payload: dict = Body(...), db: Session = Depends(get_db)):
    """Persist a compact benchmark snapshot, without retaining per-slot traces."""
    if not isinstance(payload, dict) or set(payload) - {"name", "result", "commit_sha"}:
        raise HTTPException(422, "Provide only name, result and optional commit_sha.")
    name, result, commit_sha = payload.get("name"), payload.get("result"), payload.get("commit_sha")
    if not isinstance(name, str) or not name.strip() or len(name.strip()) > 160:
        raise HTTPException(422, "Name must contain 1 to 160 characters.")
    if not isinstance(result, dict):
        raise HTTPException(422, "result must be a benchmark result object.")
    required = {"scenario", "ev_count", "transformer_rating_kva", "site_grid_import_ceiling_kw", "solver_status", "unmanaged", "coordinated", "peak_reduction_kw", "peak_reduction_percent", "energy_delivered_kwh", "energy_unmet_kwh", "fairness"}
    if not required.issubset(result):
        raise HTTPException(422, "Benchmark result is missing required summary fields.")
    if result["scenario"] not in {"apartment", "it_park"}:
        raise HTTPException(422, "Unsupported benchmark scenario.")
    try:
        config = {
            "ev_count": int(result["ev_count"]),
            "transformer_rating_kva": float(result["transformer_rating_kva"]),
            "site_grid_import_ceiling_kw": float(result["site_grid_import_ceiling_kw"]),
            "time_window": {},
        }
        if isinstance(result["ev_count"], bool) or not 3 <= config["ev_count"] <= 60:
            raise ValueError("Invalid EV count.")
        if not math.isfinite(config["transformer_rating_kva"]) or not 25 <= config["transformer_rating_kva"] <= 2000:
            raise ValueError("Invalid transformer rating.")
        if not math.isfinite(config["site_grid_import_ceiling_kw"]) or not 20 <= config["site_grid_import_ceiling_kw"] <= 1000:
            raise ValueError("Invalid site ceiling.")
        window = result.get("time_window", {})
        if not isinstance(window, dict):
            raise ValueError("time_window must be an object.")
        slot_minutes = int(window.get("slot_minutes", 15))
        slot_count = int(window.get("slot_count", 16))
        if not 1 <= slot_minutes <= 1440 or not 1 <= slot_count <= 96:
            raise ValueError("Invalid benchmark time window.")
        config["time_window"] = {"slot_minutes": slot_minutes, "slot_count": slot_count}
        solver_seed = result.get("solver_seed", 20261202)
        if isinstance(solver_seed, bool) or not isinstance(solver_seed, int) or not 0 <= solver_seed <= 2147483647:
            raise ValueError("solver_seed must be a non-negative 32-bit integer.")
        def finite_metric(value, label):
            number = float(value)
            if not math.isfinite(number):
                raise ValueError(f"{label} must be finite.")
            return number
        metrics = {
            "unmanaged": {key: finite_metric(result["unmanaged"][key], f"unmanaged.{key}") for key in ("peak_total_load_kw", "peak_transformer_loading_percent", "over_nameplate_slots", "over_nameplate_duration_minutes", "max_phase_imbalance_percent", "max_estimated_voltage_drop_percent", "max_estimated_hotspot_temperature_c")},
            "coordinated": {key: finite_metric(result["coordinated"][key], f"coordinated.{key}") for key in ("peak_total_load_kw", "peak_transformer_loading_percent", "over_nameplate_slots", "over_nameplate_duration_minutes", "max_phase_imbalance_percent", "max_estimated_voltage_drop_percent", "max_estimated_hotspot_temperature_c")},
            "peak_reduction_kw": finite_metric(result["peak_reduction_kw"], "peak_reduction_kw"),
            "peak_reduction_percent": finite_metric(result["peak_reduction_percent"], "peak_reduction_percent"),
            "energy_delivered_kwh": finite_metric(result["energy_delivered_kwh"], "energy_delivered_kwh"),
            "energy_unmet_kwh": finite_metric(result["energy_unmet_kwh"], "energy_unmet_kwh"),
            "fairness": result["fairness"],
        }
        json.dumps(metrics, allow_nan=False)
    except (KeyError, TypeError, ValueError, OverflowError) as exc:
        raise HTTPException(422, f"Invalid benchmark metrics: {exc}") from exc
    if commit_sha is not None and (not isinstance(commit_sha, str) or len(commit_sha) != 40 or any(ch not in "0123456789abcdefABCDEF" for ch in commit_sha)):
        raise HTTPException(422, "commit_sha must be a 40-character hexadecimal Git commit SHA.")
    item = EveningPeakBenchmarkRun(
        name=name.strip(), scenario=result["scenario"],
        schema_version="megavolt.evening-peak-benchmark.v1",
        configuration_json=config, metrics_json=metrics,
        solver_status=str(result["solver_status"])[:24],
        solver_seed=solver_seed, commit_sha=commit_sha.lower() if commit_sha else None,
    )
    db.add(item)
    db.commit()
    db.refresh(item)
    return _benchmark_run_summary(item)


@router.get("/benchmarks/evening-peak/runs")
def list_evening_peak_benchmark_runs(
    limit: int = Query(default=50, ge=1, le=100),
    scenario: str | None = Query(default=None),
    db: Session = Depends(get_db),
):
    if scenario is not None and scenario not in {"apartment", "it_park"}:
        raise HTTPException(422, "scenario must be apartment or it_park.")
    query = db.query(EveningPeakBenchmarkRun)
    if scenario:
        query = query.filter(EveningPeakBenchmarkRun.scenario == scenario)
    items = query.order_by(EveningPeakBenchmarkRun.created_at.desc(), EveningPeakBenchmarkRun.id.desc()).limit(limit).all()
    return {"items": [_benchmark_run_summary(item) for item in items], "count": len(items)}


@router.get("/benchmarks/evening-peak/runs/{run_id}")
def get_evening_peak_benchmark_run(run_id: int, db: Session = Depends(get_db)):
    item = db.get(EveningPeakBenchmarkRun, run_id)
    if item is None:
        raise HTTPException(404, "Evening-peak benchmark run not found.")
    return _benchmark_run_summary(item)
