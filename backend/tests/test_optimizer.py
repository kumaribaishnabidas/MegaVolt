from types import SimpleNamespace
import pytest
from app.optimizer import optimize_schedule
from app.minimax_benchmark import optimize_schedule_minimax_benchmark

def ev(identifier="EV-1", arrival=0, departure=3, energy=6, power=3, priority=1):
    return SimpleNamespace(id=identifier,arrival_slot=arrival,departure_slot=departure,
        required_energy_kwh=energy,max_power_kw=power,priority=priority)

def test_site_limit_is_respected_and_feasible_energy_is_delivered():
    result=optimize_schedule(5,60,[3,3,3],[ev()])
    assert max(result["coordinated_total_load_kw"]) <= 5.000001
    assert result["metrics"]["total_energy_delivered_kwh"] == pytest.approx(6)
    assert result["metrics"]["total_energy_unmet_kwh"] == pytest.approx(0)

def test_infeasible_energy_is_reported_instead_of_overloading_site():
    result=optimize_schedule(2,60,[0],[ev(departure=1,energy=10,power=2)])
    assert result["metrics"]["total_energy_unmet_kwh"] > 0
    assert max(result["coordinated_total_load_kw"]) <= 2.000001

def test_duplicate_ev_ids_are_rejected():
    with pytest.raises(ValueError,match="unique"):
        optimize_schedule(5,60,[0,0,0],[ev(),ev()])

def test_invalid_availability_window_is_rejected():
    with pytest.raises(ValueError,match="window"):
        optimize_schedule(5,60,[0,0],[ev(arrival=1,departure=1)])

def test_slot_duration_must_be_supported():
    with pytest.raises(ValueError,match="slot_minutes"):
        optimize_schedule(5,10,[0],[ev(departure=1)])

def test_building_overload_is_not_hidden_by_ev_scheduler():
    result=optimize_schedule(5,60,[8],[ev(departure=1,energy=1,power=2)])
    assert result["coordinated_total_load_kw"] == [8]
    assert result["metrics"]["coordinated_overload_slots"] == 1
    assert result["metrics"]["total_energy_unmet_kwh"] == pytest.approx(1)

def test_empty_ev_fleet_is_supported():
    result=optimize_schedule(10,60,[2,3],[])
    assert result["ev_charge_kw"] == {}
    assert result["metrics"]["total_energy_delivered_kwh"] == 0

@pytest.mark.parametrize("energy,power,priority", [
    (float("nan"), 3, 1),
    (6, float("inf"), 1),
    (6, 3, float("nan")),
])
def test_non_finite_ev_parameters_are_rejected(energy, power, priority):
    with pytest.raises(ValueError, match="finite"):
        optimize_schedule(5, 60, [0, 0, 0], [ev(energy=energy, power=power, priority=priority)])


def test_non_finite_building_load_is_rejected():
    with pytest.raises(ValueError, match="finite"):
        optimize_schedule(5, 60, [float("nan")], [ev(departure=1)])


def test_schedule_respects_each_ev_availability_and_charger_rating():
    first = ev(identifier="EV-A", arrival=1, departure=3, energy=4, power=2)
    second = ev(identifier="EV-B", arrival=0, departure=2, energy=2, power=1)
    result = optimize_schedule(5, 60, [1, 1, 1], [first, second])

    for request in (first, second):
        schedule = result["ev_charge_kw"][request.id]
        assert all(
            power == 0
            for slot, power in enumerate(schedule)
            if slot < request.arrival_slot or slot >= request.departure_slot
        )
        assert all(power <= request.max_power_kw + 1e-9 for power in schedule)


def test_higher_priority_ev_receives_energy_first_when_capacity_is_insufficient():
    high_priority = ev(identifier="EV-HIGH", arrival=0, departure=1, energy=1, power=1, priority=2)
    low_priority = ev(identifier="EV-LOW", arrival=0, departure=1, energy=1, power=1, priority=1)

    result = optimize_schedule(1, 60, [0], [low_priority, high_priority])

    assert result["ev_energy_delivered_kwh"]["EV-HIGH"] == pytest.approx(1)
    assert result["ev_energy_unmet_kwh"]["EV-HIGH"] == pytest.approx(0)
    assert result["ev_energy_delivered_kwh"]["EV-LOW"] == pytest.approx(0)
    assert result["ev_energy_unmet_kwh"]["EV-LOW"] == pytest.approx(1)


def test_peak_objective_shaves_and_balances_coincident_demand():
    request = ev(identifier="EV-SHIFT", arrival=0, departure=2, energy=2, power=2)

    result = optimize_schedule(5, 60, [1, 2], [request])

    assert result["ev_charge_kw"]["EV-SHIFT"] == pytest.approx([1.5, 0.5])
    assert result["coordinated_total_load_kw"] == pytest.approx([2.5, 2.5])



def test_minimax_benchmark_preserves_energy_objective_and_site_capacity():
    requests = [
        ev(identifier="EV-A", arrival=0, departure=2, energy=2, power=2, priority=1),
        ev(identifier="EV-B", arrival=1, departure=3, energy=1, power=1, priority=2),
    ]
    building = [1, 2, 1]
    current = optimize_schedule(4, 60, building, requests)
    minimax = optimize_schedule_minimax_benchmark(4, 60, building, requests)

    assert minimax["status"] in ("OPTIMAL", "FEASIBLE")
    assert minimax["total_energy_delivered_kwh"] == pytest.approx(
        current["metrics"]["total_energy_delivered_kwh"]
    )
    assert minimax["total_energy_unmet_kwh"] == pytest.approx(
        current["metrics"]["total_energy_unmet_kwh"]
    )
    assert minimax["coordinated_peak_kw"] <= max(
        minimax["coordinated_total_load_kw"]
    ) + 1e-9
    assert max(minimax["coordinated_total_load_kw"]) <= 4.000001
    for request in requests:
        schedule = minimax["ev_charge_kw"][request.id]
        assert all(
            power == 0
            for slot, power in enumerate(schedule)
            if slot < request.arrival_slot or slot >= request.departure_slot
        )
        assert all(power <= request.max_power_kw + 1e-9 for power in schedule)



@pytest.mark.parametrize(
    "site_limit,building,requests",
    [
        (
            6,
            [1, 4, 1],
            [ev(identifier="EV-FLAT", arrival=0, departure=3, energy=4, power=2)],
        ),
        (
            5,
            [2, 3, 1, 2],
            [
                ev(identifier="EV-M1", arrival=0, departure=4, energy=3, power=2),
                ev(identifier="EV-M2", arrival=1, departure=4, energy=2, power=1),
            ],
        ),
        (
            3,
            [1, 2, 1],
            [
                ev(identifier="EV-N1", arrival=0, departure=2, energy=2, power=2),
                ev(identifier="EV-N2", arrival=1, departure=3, energy=1, power=1),
            ],
        ),
    ],
    ids=["evening-load-peak", "mixed-fleet", "restricted-windows"],
)
def test_minimax_scenarios_do_not_worsen_peak_for_same_energy_outcome(
    site_limit, building, requests
):
    current = optimize_schedule(site_limit, 60, building, requests)
    minimax = optimize_schedule_minimax_benchmark(
        site_limit, 60, building, requests
    )

    assert minimax["status"] == "OPTIMAL"
    assert minimax["stage_one_status"] == "OPTIMAL"
    assert minimax["stage_two_status"] == "OPTIMAL"
    assert minimax["stage_one_runtime_seconds"] >= 0
    assert minimax["stage_two_runtime_seconds"] >= 0
    assert minimax["total_solver_runtime_seconds"] == pytest.approx(
        minimax["stage_one_runtime_seconds"] + minimax["stage_two_runtime_seconds"]
    )
    assert minimax["total_energy_delivered_kwh"] == pytest.approx(
        current["metrics"]["total_energy_delivered_kwh"]
    )
    assert minimax["total_energy_unmet_kwh"] == pytest.approx(
        current["metrics"]["total_energy_unmet_kwh"]
    )
    assert minimax["coordinated_peak_kw"] <= (
        current["metrics"]["coordinated_peak_kw"] + 1e-9
    )
    assert max(minimax["coordinated_total_load_kw"]) <= site_limit + 1e-6

def test_optimizer_returns_per_ev_coordination_allocation_summary():
    request = ev(
        identifier="EV-SUMMARY",
        arrival=1,
        departure=4,
        energy=3,
        power=2,
        priority=2,
    )

    result = optimize_schedule(4, 60, [1, 1, 1, 1], [request])
    summary = result["ev_allocation_summary"]["EV-SUMMARY"]

    assert summary["arrival_slot"] == 1
    assert summary["departure_slot"] == 4
    assert summary["available_slots"] == 3
    assert summary["scheduled_slots"] == 3
    assert summary["first_charge_slot"] == 1
    assert summary["last_charge_slot"] == 3
    assert summary["requested_energy_kwh"] == pytest.approx(3)
    assert summary["delivered_energy_kwh"] == pytest.approx(3)
    assert summary["unmet_energy_kwh"] == pytest.approx(0)
    assert summary["energy_fulfillment_percent"] == pytest.approx(100)
    assert summary["priority"] == pytest.approx(2)


def test_optimizer_allocation_summary_reports_unserved_ev():
    request = ev(
        identifier="EV-WAIT",
        arrival=0,
        departure=1,
        energy=2,
        power=2,
    )

    result = optimize_schedule(1, 60, [1], [request])
    summary = result["ev_allocation_summary"]["EV-WAIT"]

    assert summary["scheduled_slots"] == 0
    assert summary["first_charge_slot"] is None
    assert summary["last_charge_slot"] is None
    assert summary["energy_fulfillment_percent"] == pytest.approx(0)
    assert summary["unmet_energy_kwh"] == pytest.approx(2)



def test_coordination_analysis_identifies_overlapping_capacity_bottleneck():
    requests = [
        ev(identifier="EV-A", arrival=0, departure=2, energy=4, power=2, priority=2),
        ev(identifier="EV-B", arrival=0, departure=2, energy=4, power=2, priority=1),
    ]
    result = optimize_schedule(3, 60, [0, 0], requests)
    analysis = result["coordination_analysis"]
    assert [item["slot"] for item in analysis["bottleneck_slots"]] == [0, 1]
    assert analysis["bottleneck_slots"][0]["available_headroom_kw"] == pytest.approx(3)
    assert analysis["bottleneck_slots"][0]["concurrent_rated_power_kw"] == pytest.approx(4)
    assert set(analysis["bottleneck_slots"][0]["ev_ids"]) == {"EV-A", "EV-B"}
    assert analysis["ev_diagnostics"]["EV-A"]["reason_code"] == "fully_scheduled"
    assert analysis["ev_diagnostics"]["EV-B"]["reason_code"] == "shared_capacity_or_priority_tradeoff"
    assert analysis["ev_diagnostics"]["EV-B"]["unmet_energy_kwh"] == pytest.approx(2)


def test_coordination_analysis_distinguishes_short_charging_window():
    request = ev(identifier="EV-SHORT", arrival=0, departure=1, energy=3, power=2)
    result = optimize_schedule(10, 60, [0], [request])
    diagnostic = result["coordination_analysis"]["ev_diagnostics"]["EV-SHORT"]
    assert diagnostic["reason_code"] == "charger_power_or_window_insufficient"
    assert diagnostic["charger_window_max_energy_kwh"] == pytest.approx(2)


def test_coordination_analysis_reports_site_headroom_limit_without_competitors():
    request = ev(identifier="EV-HEADROOM", arrival=0, departure=2, energy=3, power=2)
    result = optimize_schedule(2, 60, [1.5, 1.5], [request])
    diagnostic = result["coordination_analysis"]["ev_diagnostics"]["EV-HEADROOM"]
    assert diagnostic["reason_code"] == "site_headroom_insufficient"
    assert diagnostic["individual_site_headroom_max_energy_kwh"] == pytest.approx(1)


def test_optimizer_can_reschedule_one_ev_while_freezing_another():
    frozen = ev(identifier="EV-FROZEN", arrival=0, departure=2, energy=2, power=2)
    movable = ev(identifier="EV-MOVE", arrival=0, departure=2, energy=2, power=2)
    original = optimize_schedule(5, 60, [1, 2], [frozen, movable])
    fixed = {"EV-FROZEN": original["ev_charge_kw"]["EV-FROZEN"]}
    candidate = optimize_schedule(5, 60, [1, 2], [frozen, movable], fixed_schedule_kw=fixed)
    assert candidate["ev_charge_kw"]["EV-FROZEN"] == pytest.approx(fixed["EV-FROZEN"])
    assert max(candidate["coordinated_total_load_kw"]) <= 5.000001


def test_optimizer_rejects_invalid_frozen_schedule_shape_and_ids():
    request = ev(identifier="EV-A", arrival=0, departure=2, energy=1, power=1)
    with pytest.raises(ValueError, match="unknown"):
        optimize_schedule(5, 60, [1, 1], [request], fixed_schedule_kw={"EV-X": [0, 0]})
    with pytest.raises(ValueError, match="exactly 2 slots"):
        optimize_schedule(5, 60, [1, 1], [request], fixed_schedule_kw={"EV-A": [0]})
    with pytest.raises(ValueError, match="invalid power"):
        optimize_schedule(5, 60, [1, 1], [request], fixed_schedule_kw={"EV-A": [0, -1]})


def test_solar_generation_reduces_grid_import_and_can_supply_ev_charging():
    request = ev(identifier="EV-SOLAR", arrival=0, departure=2, energy=4, power=2)
    result = optimize_schedule(
        1, 60, [4, 4], [request], solar_generation_kw=[6, 5]
    )

    assert result["ev_energy_delivered_kwh"]["EV-SOLAR"] == pytest.approx(4)
    assert result["coordinated_grid_import_kw"] == pytest.approx([0, 1])
    assert max(result["coordinated_grid_import_kw"]) <= 1.000001
    assert result["coordination_analysis"]["bottleneck_slot_count"] == 0
    assert result["solar_generation_kw"] == [6, 5]


def test_tariff_aware_optimizer_prefers_cheaper_slot_without_worsening_peak():
    request = ev(identifier="EV-TARIFF", arrival=0, departure=4, energy=1, power=1)
    result = optimize_schedule(
        10, 60, [0, 0, 1, 1], [request], tariff_per_kwh=[10, 1, 5, 5]
    )

    assert result["ev_charge_kw"]["EV-TARIFF"] == pytest.approx([0, 1, 0, 0])
    assert result["metrics"]["estimated_ev_charging_cost"] == pytest.approx(1)
    assert result["metrics"]["coordinated_grid_import_peak_kw"] == pytest.approx(1)


def test_optimizer_rejects_misaligned_solar_and_tariff_profiles():
    request = ev(identifier="EV-VALIDATE", arrival=0, departure=2, energy=1, power=1)
    with pytest.raises(ValueError, match="Solar generation"):
        optimize_schedule(5, 60, [0, 0], [request], solar_generation_kw=[1])
    with pytest.raises(ValueError, match="Tariffs"):
        optimize_schedule(5, 60, [0, 0], [request], tariff_per_kwh=[1])


def test_tariff_cost_uses_solar_surplus_before_grid_energy():
    request = ev(identifier="EV-SOLAR-COST", arrival=0, departure=2, energy=2, power=2)
    result = optimize_schedule(
        10, 60, [0, 0], [request],
        solar_generation_kw=[2, 0],
        tariff_per_kwh=[10, 1],
    )

    assert result["ev_charge_kw"]["EV-SOLAR-COST"] == pytest.approx([2, 0])
    assert result["metrics"]["estimated_ev_charging_cost"] == pytest.approx(0)



def test_optimizer_improves_fulfilment_fairness_after_preserving_priority_weighted_energy():
    first = ev(identifier="EV-FAIR-A", arrival=0, departure=1, energy=2, power=2)
    second = ev(identifier="EV-FAIR-B", arrival=0, departure=1, energy=2, power=2)

    result = optimize_schedule(2, 60, [0], [first, second])

    assert result["ev_energy_delivered_kwh"]["EV-FAIR-A"] == pytest.approx(1)
    assert result["ev_energy_delivered_kwh"]["EV-FAIR-B"] == pytest.approx(1)
    assert result["fairness"]["fulfillment_gap"] == pytest.approx(0)
    assert result["fairness"]["jain_fairness_index"] == pytest.approx(1)
    assert result["fairness"]["mean_fulfillment_percent"] == pytest.approx(50)


def test_optimizer_keeps_priority_objective_ahead_of_fairness():
    high_priority = ev(identifier="EV-PRIORITY-HIGH", arrival=0, departure=1, energy=1, power=1, priority=2)
    low_priority = ev(identifier="EV-PRIORITY-LOW", arrival=0, departure=1, energy=1, power=1, priority=1)

    result = optimize_schedule(1, 60, [0], [low_priority, high_priority])

    assert result["ev_energy_delivered_kwh"]["EV-PRIORITY-HIGH"] == pytest.approx(1)
    assert result["ev_energy_delivered_kwh"]["EV-PRIORITY-LOW"] == pytest.approx(0)
    assert result["fairness"]["fulfillment_gap"] == pytest.approx(1)
    assert result["fairness"]["jain_fairness_index"] == pytest.approx(0.5)


def test_optimizer_excludes_zero_energy_requests_from_fairness():
    positive = ev(identifier="EV-POSITIVE", arrival=0, departure=1, energy=1, power=1)
    zero = ev(identifier="EV-ZERO", arrival=0, departure=1, energy=0, power=1)

    result = optimize_schedule(2, 60, [0], [positive, zero])

    assert result["fairness"]["eligible_ev_count"] == 1
    assert result["fairness"]["fulfillment_by_ev"] == {"EV-POSITIVE": pytest.approx(1)}


def test_optimizer_exposes_per_stage_optimality_proof_status():
    request = ev(identifier="EV-STAGE-STATUS", arrival=0, departure=2, energy=1, power=1)
    result = optimize_schedule(
        5, 60, [1, 1], [request], tariff_per_kwh=[8, 6]
    )

    assert result["lexicographic_optimality_proven"] is True
    assert result["objective_stage_statuses"] == {
        "priority_weighted_energy": "OPTIMAL",
        "fulfillment_fairness": "OPTIMAL",
        "grid_import_peak": "OPTIMAL",
        "tariff_cost": "OPTIMAL",
        "load_sensitive_tiebreak": "OPTIMAL",
    }

@pytest.mark.parametrize("seed", [0, 7, 20261202])
def test_optimizer_repeats_same_schedule_for_same_solver_seed(seed):
    requests = [
        ev(identifier="EV-REPEAT-A", arrival=0, departure=3, energy=3, power=2),
        ev(identifier="EV-REPEAT-B", arrival=1, departure=3, energy=2, power=1),
    ]
    first = optimize_schedule(4, 60, [1, 2, 1], requests, solver_seed=seed)
    second = optimize_schedule(4, 60, [1, 2, 1], requests, solver_seed=seed)

    assert first["solver_seed"] == seed
    assert second["solver_seed"] == seed
    assert first["ev_charge_kw"] == second["ev_charge_kw"]
    assert first["objective_stage_statuses"] == second["objective_stage_statuses"]


def test_optimizer_rejects_invalid_solver_seed():
    request = ev(identifier="EV-BAD-SEED", arrival=0, departure=1, energy=1, power=1)
    with pytest.raises(ValueError, match="solver_seed"):
        optimize_schedule(5, 60, [0], [request], solver_seed=-1)
    with pytest.raises(ValueError, match="solver_seed"):
        optimize_schedule(5, 60, [0], [request], solver_seed=1.5)


def test_optimizer_exposes_explicit_solver_configuration_for_research_manifest():
    request = ev(identifier="EV-MANIFEST", arrival=0, departure=2, energy=1, power=1)
    result = optimize_schedule(5, 60, [1, 1], [request], solver_seed=17)
    config = result["solver_configuration"]
    assert config["configuration_schema"] == "megavolt.cpsat-config.v1"
    assert config["engine"] == "OR-Tools CP-SAT"
    assert config["max_time_seconds"] == 8.0
    assert config["num_search_workers"] == 1
    assert config["random_seed"] == 17
    assert config["objective_stages"][-1] == "load_sensitive_tiebreak"


def test_empty_ev_scenario_still_reports_solver_configuration():
    result = optimize_schedule(5, 60, [1], [], solver_seed=9)
    assert result["solver_configuration"]["random_seed"] == 9
    assert result["solver_configuration"]["num_search_workers"] == 1
