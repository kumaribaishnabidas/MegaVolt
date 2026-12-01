"""Read-only energy intelligence endpoints for scenario analysis."""
from fastapi import APIRouter, Body, Depends, HTTPException
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import SimulationRun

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
