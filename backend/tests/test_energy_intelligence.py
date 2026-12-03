import pytest

from app.energy_intelligence import (
    build_site_digital_twin_snapshot,
    compare_research_schedules,
    estimate_energy_cost_and_emissions,
    evaluate_charging_fairness,
    simulate_site_energy_balance,
)


def test_fairness_reports_equal_fulfilment_as_fully_fair():
    result = evaluate_charging_fairness(
        {"EV-A": 10, "EV-B": 5},
        {"EV-A": 8, "EV-B": 4},
    )
    assert result["jain_fairness_index"] == pytest.approx(1.0)
    assert result["mean_fulfillment_percent"] == pytest.approx(80.0)
    assert result["fulfillment_gap"] == pytest.approx(0.0)


def test_fairness_identifies_unequal_fulfilment():
    result = evaluate_charging_fairness(
        {"EV-A": 10, "EV-B": 10},
        {"EV-A": 10, "EV-B": 0},
    )
    assert result["jain_fairness_index"] == pytest.approx(0.5)
    assert result["fulfillment_gap"] == pytest.approx(1.0)


def test_fairness_rejects_delivered_energy_above_request():
    with pytest.raises(ValueError, match="cannot exceed"):
        evaluate_charging_fairness({"EV-A": 2}, {"EV-A": 3})


def test_fairness_requires_matching_ev_ids():
    with pytest.raises(ValueError, match="same EV IDs"):
        evaluate_charging_fairness({"EV-A": 2}, {"EV-B": 2})


def test_fairness_rejects_non_object_energy_maps():
    with pytest.raises(ValueError, match="objects keyed by EV ID"):
        evaluate_charging_fairness("EV-A", "EV-A")


def test_fairness_rejects_blank_ev_ids():
    with pytest.raises(ValueError, match="valid and non-negative"):
        evaluate_charging_fairness({"": 2}, {"": 1})


def test_cost_and_carbon_estimates_use_slot_duration():
    result = estimate_energy_cost_and_emissions(
        charging_power_kw=[2, 4],
        slot_minutes=30,
        tariff_per_kwh=[5, 10],
        carbon_intensity_kg_per_kwh=[0.5, 0.25],
    )
    assert result["total_energy_kwh"] == pytest.approx(3)
    assert result["estimated_cost"] == pytest.approx(25)
    assert result["estimated_emissions_kg_co2e"] == pytest.approx(1.0)


def test_cost_model_rejects_misaligned_series():
    with pytest.raises(ValueError, match="same number"):
        estimate_energy_cost_and_emissions([2, 3], 60, [5], [0.5, 0.5])


def test_solar_first_balance_exports_surplus_into_battery():
    result = simulate_site_energy_balance(
        building_load_kw=[2, 4],
        ev_charge_kw=[1, 0],
        solar_generation_kw=[5, 0],
        slot_minutes=60,
        battery_capacity_kwh=2,
        initial_battery_soc_kwh=0,
        battery_charge_limit_kw=2,
        battery_discharge_limit_kw=2,
        round_trip_efficiency=1.0,
    )
    assert result["slots"][0]["battery_charge_kw"] == pytest.approx(2)
    assert result["slots"][1]["battery_discharge_kw"] == pytest.approx(2)
    assert result["grid_import_kw"] == pytest.approx([0, 2])
    assert result["final_battery_soc_kwh"] == pytest.approx(0)


def test_battery_soc_never_exceeds_capacity_or_becomes_negative():
    result = simulate_site_energy_balance(
        building_load_kw=[0, 20],
        ev_charge_kw=[0, 0],
        solar_generation_kw=[20, 0],
        slot_minutes=60,
        battery_capacity_kwh=3,
        battery_charge_limit_kw=10,
        battery_discharge_limit_kw=10,
        round_trip_efficiency=0.81,
    )
    assert all(0 <= row["battery_soc_kwh"] <= 3 for row in result["slots"])
    assert 0 <= result["final_battery_soc_kwh"] <= 3
    assert result["final_battery_soc_kwh"] == pytest.approx(result["slots"][-1]["battery_soc_kwh"])


def test_battery_model_rejects_initial_soc_above_capacity():
    with pytest.raises(ValueError, match="cannot exceed"):
        simulate_site_energy_balance(
            [1], [0], [0], 60,
            battery_capacity_kwh=2,
            initial_battery_soc_kwh=3,
        )


def test_digital_twin_flags_scenario_limit_exceedance():
    result = build_site_digital_twin_snapshot(
        site_limit_kw=5,
        building_load_kw=[3, 4],
        ev_charge_kw=[1, 2],
        solar_generation_kw=[0, 0],
    )
    assert result["estimated_over_limit_slots"] == 1
    assert result["slots"][0]["estimated_limit_exceeded"] is False
    assert result["slots"][1]["net_before_battery_kw"] == pytest.approx(6)


def test_digital_twin_rejects_misaligned_inputs():
    with pytest.raises(ValueError, match="same number"):
        build_site_digital_twin_snapshot(10, [1, 2], [1], [0, 0])


def test_research_comparison_reports_peak_change_and_runtime():
    result = compare_research_schedules([4, 8, 6], [4, 6, 5], 0.25)
    assert result["peak_reduction_kw"] == pytest.approx(2)
    assert result["peak_reduction_percent"] == pytest.approx(25)
    assert result["runtime_seconds"] == pytest.approx(0.25)


def test_research_comparison_rejects_negative_runtime():
    with pytest.raises(ValueError, match="runtime_seconds"):
        compare_research_schedules([1], [1], -0.1)


def test_saved_simulation_analysis_derives_fairness_and_site_snapshot():
    from app.energy_intelligence import analyze_saved_simulation

    result = analyze_saved_simulation(
        {
            "building_load_kw": [10, 12],
            "total_ev_charge_kw": [4, 2],
            "ev_energy_delivered_kwh": {"EV-A": 8, "EV-B": 4},
            "ev_energy_unmet_kwh": {"EV-A": 2, "EV-B": 1},
            "uncontrolled_total_load_kw": [20, 24],
            "coordinated_total_load_kw": [14, 14],
        },
        site_limit_kw=20,
        slot_minutes=60,
        solar_generation_kw=[2, 3],
    )
    assert result["fairness"]["mean_fulfillment_percent"] == pytest.approx(80.0)
    assert result["energy_balance"]["total_grid_energy_kwh"] >= 0
    assert result["digital_twin"]["slot_count"] == 2
    assert result["economics"] is None
    assert result["economics_available"] is False
    assert result["research_comparison"]["peak_reduction_kw"] == pytest.approx(10)
    assert result["research_comparison"]["runtime_seconds"] is None


def test_saved_simulation_analysis_computes_configured_economics():
    from app.energy_intelligence import analyze_saved_simulation

    result = analyze_saved_simulation(
        {
            "building_load_kw": [10, 12],
            "total_ev_charge_kw": [4, 2],
            "ev_energy_delivered_kwh": {"EV-A": 8},
            "ev_energy_unmet_kwh": {"EV-A": 2},
        },
        site_limit_kw=20,
        slot_minutes=30,
        tariff_per_kwh=[5, 10],
        carbon_intensity_kg_per_kwh=[0.5, 0.25],
    )
    assert result["economics"]["total_energy_kwh"] == pytest.approx(3)
    assert result["economics"]["estimated_cost"] == pytest.approx(20)
    assert result["economics_available"] is True


def test_saved_simulation_analysis_rejects_partial_economic_assumptions():
    from app.energy_intelligence import analyze_saved_simulation

    with pytest.raises(ValueError, match="supplied together"):
        analyze_saved_simulation(
            {
                "building_load_kw": [10],
                "total_ev_charge_kw": [2],
                "ev_energy_delivered_kwh": {"EV-A": 1},
                "ev_energy_unmet_kwh": {"EV-A": 1},
            },
            site_limit_kw=20,
            slot_minutes=60,
            tariff_per_kwh=[5],
        )


def test_saved_simulation_analysis_rejects_inconsistent_profiles():
    from app.energy_intelligence import analyze_saved_simulation

    with pytest.raises(ValueError, match="same number of slots"):
        analyze_saved_simulation(
            {
                "building_load_kw": [10, 12],
                "total_ev_charge_kw": [2],
                "ev_energy_delivered_kwh": {},
                "ev_energy_unmet_kwh": {},
            },
            site_limit_kw=20,
            slot_minutes=60,
        )


def test_energy_series_rejects_boolean_values():
    with pytest.raises(ValueError, match="finite, non-negative"):
        estimate_energy_cost_and_emissions([True], 60, [5], [0.5])


def test_fairness_rejects_boolean_energy_values():
    with pytest.raises(ValueError, match="valid and non-negative"):
        evaluate_charging_fairness({"EV-A": True}, {"EV-A": 1})


def test_saved_analysis_rejects_misaligned_per_ev_fallback_profiles():
    from app.energy_intelligence import analyze_saved_simulation

    with pytest.raises(ValueError, match="same number of slots"):
        analyze_saved_simulation(
            {
                "building_load_kw": [10, 12],
                "ev_charge_kw": {"EV-A": [1, 2], "EV-B": [1]},
                "ev_energy_delivered_kwh": {},
                "ev_energy_unmet_kwh": {},
            },
            site_limit_kw=20,
            slot_minutes=60,
        )
