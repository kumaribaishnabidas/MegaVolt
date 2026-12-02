import csv

from scripts.benchmark_objectives import build_scenario, run_benchmarks


def test_synthetic_benchmark_scenario_is_reproducible_and_valid():
    building_a, evs_a = build_scenario(4, 8.0, 12345, "evening_peak")
    building_b, evs_b = build_scenario(4, 8.0, 12345, "evening_peak")

    assert building_a == building_b
    assert len(evs_a) == len(evs_b) == 4
    flat_building, _ = build_scenario(4, 8.0, 12345, "flat")
    assert flat_building != building_a
    assert max(flat_building) - min(flat_building) < max(building_a) - min(building_a)

    for first, second in zip(evs_a, evs_b):
        assert first.__dict__ == second.__dict__
        assert 0 <= first.arrival_slot < first.departure_slot <= len(building_a)
        assert first.required_energy_kwh > 0
        assert first.max_power_kw > 0
        assert first.priority > 0

    _, flexible = build_scenario(4, 8.0, 12345, "evening_peak", "flexible")
    _, medium = build_scenario(4, 8.0, 12345, "evening_peak", "medium")
    _, narrow = build_scenario(4, 8.0, 12345, "evening_peak", "narrow")
    assert all(ev.departure_slot - ev.arrival_slot == 8 for ev in flexible)
    assert all(4 <= ev.departure_slot - ev.arrival_slot <= 6 for ev in medium)
    assert all(2 <= ev.departure_slot - ev.arrival_slot <= 3 for ev in narrow)
    assert [ev.__dict__ for ev in narrow] == [
        ev.__dict__ for ev in build_scenario(4, 8.0, 12345, "evening_peak", "narrow")[1]
    ]

    _, uniform = build_scenario(6, 8.0, 12345, "evening_peak", "medium", "uniform")
    _, mixed = build_scenario(6, 8.0, 12345, "evening_peak", "medium", "mixed")
    _, high_first = build_scenario(6, 8.0, 12345, "evening_peak", "medium", "high_first")
    assert {ev.priority for ev in uniform} == {1.0}
    assert {ev.priority for ev in mixed}.issubset({1.0, 1.5, 2.0})
    assert [ev.priority for ev in high_first] == [2.0, 2.0, 1.0, 1.0, 1.0, 1.0]
    assert [ev.priority for ev in high_first] == [
        ev.priority for ev in build_scenario(6, 8.0, 12345, "evening_peak", "medium", "high_first")[1]
    ]



def test_benchmark_runner_writes_comparable_csv_trial(tmp_path):
    output = tmp_path / "objective-comparison.csv"

    row_count = run_benchmarks(
        (1,), (8.0,), 1, output, ("evening_peak", "flat"),
        ("flexible", "narrow"), ("uniform", "high_first")
    )

    assert row_count == 8
    with output.open(newline="", encoding="utf-8") as csv_file:
        rows = list(csv.DictReader(csv_file))

    assert len(rows) == 8
    row = rows[0]
    assert row["data_class"] == "deterministic_synthetic"
    assert row["scenario_profile"] in {"evening_peak", "flat"}
    assert row["availability_mode"] in {"flexible", "narrow"}
    assert row["priority_mode"] in {"uniform", "high_first"}
    assert row["fleet_size"] == "1"
    assert row["site_limit_kw"] == "8.0"
    assert row["solver_seed"] == row["seed"]
    assert row["production_status"] in {"OPTIMAL", "FEASIBLE"}
    assert row["minimax_status"] in {"OPTIMAL", "FEASIBLE"}
    assert float(row["production_runtime_seconds"]) >= 0
    assert float(row["minimax_runtime_seconds"]) >= 0
    assert float(row["production_peak_kw"]) >= 0
    assert float(row["minimax_peak_kw"]) >= 0

    summary = output.with_name("objective-comparison-summary.csv")
    with summary.open(newline="", encoding="utf-8") as summary_file:
        summary_rows = list(csv.DictReader(summary_file))

    assert len(summary_rows) == 8
    summary_row = summary_rows[0]
    assert summary_row["trial_count"] == "1"
    assert summary_row["production_optimal_trials"] in ("0", "1")
    assert summary_row["minimax_optimal_trials"] in ("0", "1")
    assert float(summary_row["mean_production_peak_kw"]) >= 0
    assert float(summary_row["mean_minimax_peak_kw"]) >= 0
    assert float(summary_row["production_peak_stddev_kw"]) == 0
