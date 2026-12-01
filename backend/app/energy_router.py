"""Read-only energy intelligence endpoints for scenario analysis."""
from fastapi import APIRouter, Body, HTTPException

from app.energy_intelligence import (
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
