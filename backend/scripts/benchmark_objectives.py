"""Repeatable synthetic comparison of MegaVolt scheduling objectives.

Run from the backend directory:
    python scripts/benchmark_objectives.py

The generated CSV is an experiment output, not measured site data.
"""
from __future__ import annotations

import argparse
import csv
import random
import sys
import time
from pathlib import Path
from types import SimpleNamespace

# Support direct execution as: python scripts/benchmark_objectives.py
BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from app.minimax_benchmark import optimize_schedule_minimax_benchmark
from app.optimizer import optimize_schedule


BUILDING_SHAPE_KW = (2.8, 3.4, 4.6, 5.2, 4.7, 3.8, 3.0, 2.6)
DEFAULT_FLEET_SIZES = (2, 5, 10)
DEFAULT_SITE_LIMITS_KW = (6.0, 8.0, 10.0)
SLOT_MINUTES = 30


def build_scenario(fleet_size: int, site_limit_kw: float, seed: int):
    """Create a deterministic, feasible-input synthetic scenario."""
    rng = random.Random(seed)
    building_load_kw = [
        round(value * rng.uniform(0.92, 1.08), 2)
        for value in BUILDING_SHAPE_KW
    ]
    evs = []
    horizon = len(building_load_kw)
    for index in range(fleet_size):
        arrival = rng.randrange(0, horizon - 2)
        departure = rng.randrange(arrival + 2, horizon + 1)
        max_power = rng.choice((3.3, 7.2))
        available_hours = (departure - arrival) * SLOT_MINUTES / 60
        energy_ceiling = max_power * available_hours * 0.75
        requested_energy = round(min(rng.uniform(1.0, 3.0), energy_ceiling), 2)
        evs.append(
            SimpleNamespace(
                id=f"EV-{index + 1:03d}",
                arrival_slot=arrival,
                departure_slot=departure,
                required_energy_kwh=requested_energy,
                max_power_kw=max_power,
                priority=rng.choice((1.0, 1.5, 2.0)),
            )
        )
    return building_load_kw, evs


def run_benchmarks(
    fleet_sizes: tuple[int, ...],
    site_limits_kw: tuple[float, ...],
    repeats: int,
    output_path: Path,
) -> int:
    """Run paired objective comparisons and write one CSV row per trial."""
    output_path.parent.mkdir(parents=True, exist_ok=True)
    columns = [
        "data_class", "trial", "seed", "fleet_size", "site_limit_kw",
        "slot_minutes", "horizon_slots", "production_status",
        "production_runtime_seconds", "production_peak_kw",
        "production_peak_reduction_kw", "production_energy_delivered_kwh",
        "production_energy_unmet_kwh", "minimax_status",
        "minimax_stage_one_status", "minimax_stage_two_status",
        "minimax_runtime_seconds", "minimax_stage_one_runtime_seconds",
        "minimax_stage_two_runtime_seconds", "minimax_peak_kw",
        "minimax_peak_reduction_kw", "minimax_energy_delivered_kwh",
        "minimax_energy_unmet_kwh", "minimax_minus_production_peak_kw",
    ]

    row_count = 0
    with output_path.open("w", newline="", encoding="utf-8") as csv_file:
        writer = csv.DictWriter(csv_file, fieldnames=columns)
        writer.writeheader()

        for fleet_size in fleet_sizes:
            for site_limit_kw in site_limits_kw:
                for trial in range(1, repeats + 1):
                    seed = 20261130 + fleet_size * 1000 + round(site_limit_kw * 10) * 10 + trial
                    building, evs = build_scenario(fleet_size, site_limit_kw, seed)

                    production_started = time.perf_counter()
                    production = optimize_schedule(
                        site_limit_kw, SLOT_MINUTES, building, evs
                    )
                    production_runtime = time.perf_counter() - production_started

                    minimax = optimize_schedule_minimax_benchmark(
                        site_limit_kw, SLOT_MINUTES, building, evs
                    )

                    production_metrics = production["metrics"]
                    baseline_peak = max(production["uncontrolled_total_load_kw"])
                    production_peak = production_metrics["coordinated_peak_kw"]
                    minimax_peak = minimax["coordinated_peak_kw"]

                    writer.writerow(
                        {
                            "data_class": "deterministic_synthetic",
                            "trial": trial,
                            "seed": seed,
                            "fleet_size": fleet_size,
                            "site_limit_kw": site_limit_kw,
                            "slot_minutes": SLOT_MINUTES,
                            "horizon_slots": len(building),
                            "production_status": production["status"],
                            "production_runtime_seconds": round(production_runtime, 6),
                            "production_peak_kw": round(production_peak, 4),
                            "production_peak_reduction_kw": round(baseline_peak - production_peak, 4),
                            "production_energy_delivered_kwh": round(
                                production_metrics["total_energy_delivered_kwh"], 4
                            ),
                            "production_energy_unmet_kwh": round(
                                production_metrics["total_energy_unmet_kwh"], 4
                            ),
                            "minimax_status": minimax["status"],
                            "minimax_stage_one_status": minimax["stage_one_status"],
                            "minimax_stage_two_status": minimax["stage_two_status"],
                            "minimax_runtime_seconds": round(
                                minimax["total_solver_runtime_seconds"], 6
                            ),
                            "minimax_stage_one_runtime_seconds": round(
                                minimax["stage_one_runtime_seconds"], 6
                            ),
                            "minimax_stage_two_runtime_seconds": round(
                                minimax["stage_two_runtime_seconds"], 6
                            ),
                            "minimax_peak_kw": round(minimax_peak, 4),
                            "minimax_peak_reduction_kw": round(baseline_peak - minimax_peak, 4),
                            "minimax_energy_delivered_kwh": round(
                                minimax["total_energy_delivered_kwh"], 4
                            ),
                            "minimax_energy_unmet_kwh": round(
                                minimax["total_energy_unmet_kwh"], 4
                            ),
                            "minimax_minus_production_peak_kw": round(
                                minimax_peak - production_peak, 4
                            ),
                        }
                    )
                    row_count += 1

    return row_count


def parse_args():
    parser = argparse.ArgumentParser(
        description="Compare production and minimax EV charging objectives on synthetic scenarios."
    )
    parser.add_argument("--repeats", type=int, default=2, help="Trials per fleet/capacity pair.")
    parser.add_argument(
        "--fleet-sizes", type=int, nargs="+", default=list(DEFAULT_FLEET_SIZES),
        help="EV fleet sizes to test (default: 2 5 10).",
    )
    parser.add_argument(
        "--site-limits", type=float, nargs="+", default=list(DEFAULT_SITE_LIMITS_KW),
        help="Site scheduling limits in kW (default: 6 8 10).",
    )
    parser.add_argument(
        "--output", type=Path,
        default=Path("benchmark-results/objective-comparison.csv"),
        help="CSV output path, relative to the current working directory by default.",
    )
    args = parser.parse_args()
    if args.repeats < 1:
        parser.error("--repeats must be at least 1.")
    if any(size < 1 for size in args.fleet_sizes):
        parser.error("Fleet sizes must all be positive.")
    if any(limit <= 0 for limit in args.site_limits):
        parser.error("Site limits must all be positive.")
    return args


def main():
    args = parse_args()
    rows = run_benchmarks(
        tuple(args.fleet_sizes),
        tuple(args.site_limits),
        args.repeats,
        args.output,
    )
    print(f"Wrote {rows} synthetic benchmark trials to {args.output}")
    print("Review solver statuses before interpreting objective or runtime comparisons.")
    print("These results are not measured site data or evidence of field performance.")


if __name__ == "__main__":
    main()
