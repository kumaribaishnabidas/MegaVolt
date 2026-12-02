"""Repeatable synthetic comparison of MegaVolt scheduling objectives.

Run from the backend directory:
    python scripts/benchmark_objectives.py

The generated CSV is an experiment output, not measured site data.
"""
from __future__ import annotations

import argparse
import csv
import random
import statistics
import sys
from collections import defaultdict
import time
from pathlib import Path
from types import SimpleNamespace

# Support direct execution as: python scripts/benchmark_objectives.py
BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from app.minimax_benchmark import optimize_schedule_minimax_benchmark
from app.optimizer import optimize_schedule


BUILDING_PROFILES_KW = {
    "evening_peak": (2.8, 3.4, 4.6, 5.2, 4.7, 3.8, 3.0, 2.6),
    "morning_peak": (4.8, 4.2, 3.3, 2.8, 2.7, 3.0, 3.5, 3.8),
    "flat": (3.5, 3.6, 3.4, 3.5, 3.6, 3.5, 3.4, 3.5),
}
DEFAULT_PROFILES = ("evening_peak",)
DEFAULT_AVAILABILITY_MODES = ("medium",)
AVAILABILITY_MODES = ("flexible", "medium", "narrow")
PRIORITY_MODES = ("uniform", "mixed", "high_first")
DEFAULT_PRIORITY_MODES = ("mixed",)
DEFAULT_FLEET_SIZES = (2, 5, 10)
DEFAULT_SITE_LIMITS_KW = (6.0, 8.0, 10.0)
SLOT_MINUTES = 30


def build_scenario(
    fleet_size: int, site_limit_kw: float, seed: int,
    profile: str = "evening_peak", availability_mode: str = "medium",
    priority_mode: str = "mixed",
):
    """Create a deterministic synthetic scenario with load, flexibility and priority patterns."""
    if profile not in BUILDING_PROFILES_KW:
        raise ValueError(f"Unknown building profile: {profile}")
    if availability_mode not in AVAILABILITY_MODES:
        raise ValueError(f"Unknown availability mode: {availability_mode}")
    if priority_mode not in PRIORITY_MODES:
        raise ValueError(f"Unknown priority mode: {priority_mode}")
    rng = random.Random(seed)
    building_load_kw = [
        round(value * rng.uniform(0.92, 1.08), 2)
        for value in BUILDING_PROFILES_KW[profile]
    ]
    evs = []
    horizon = len(building_load_kw)
    for index in range(fleet_size):
        if availability_mode == "flexible":
            arrival, departure = 0, horizon
        else:
            min_width, max_width = (4, 6) if availability_mode == "medium" else (2, 3)
            width = rng.randint(min_width, max_width)
            arrival = rng.randint(0, horizon - width)
            departure = arrival + width
        max_power = rng.choice((3.3, 7.2))
        available_hours = (departure - arrival) * SLOT_MINUTES / 60
        energy_ceiling = max_power * available_hours * 0.75
        requested_energy = round(min(rng.uniform(1.0, 3.0), energy_ceiling), 2)
        if priority_mode == "uniform":
            priority = 1.0
        elif priority_mode == "high_first":
            priority = 2.0 if index < max(1, (fleet_size + 2) // 3) else 1.0
        else:
            priority = rng.choice((1.0, 1.5, 2.0))
        evs.append(
            SimpleNamespace(
                id=f"EV-{index + 1:03d}",
                arrival_slot=arrival,
                departure_slot=departure,
                required_energy_kwh=requested_energy,
                max_power_kw=max_power,
                priority=priority,
            )
        )
    return building_load_kw, evs


def run_benchmarks(
    fleet_sizes: tuple[int, ...],
    site_limits_kw: tuple[float, ...],
    repeats: int,
    output_path: Path,
    profiles: tuple[str, ...] = DEFAULT_PROFILES,
    availability_modes: tuple[str, ...] = DEFAULT_AVAILABILITY_MODES,
    priority_modes: tuple[str, ...] = DEFAULT_PRIORITY_MODES,
) -> int:
    """Run paired objective comparisons and write one CSV row per trial."""
    output_path.parent.mkdir(parents=True, exist_ok=True)
    columns = [
        "data_class", "scenario_profile", "availability_mode", "priority_mode", "trial", "seed", "fleet_size", "site_limit_kw",
        "slot_minutes", "horizon_slots", "solver_seed", "production_status",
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

        for profile_index, profile in enumerate(profiles):
            if profile not in BUILDING_PROFILES_KW:
                raise ValueError(f"Unknown building profile: {profile}")
            for mode_index, availability_mode in enumerate(availability_modes):
                if availability_mode not in AVAILABILITY_MODES:
                    raise ValueError(f"Unknown availability mode: {availability_mode}")
                for priority_index, priority_mode in enumerate(priority_modes):
                    if priority_mode not in PRIORITY_MODES:
                        raise ValueError(f"Unknown priority mode: {priority_mode}")
                    for fleet_size in fleet_sizes:
                        for site_limit_kw in site_limits_kw:
                            for trial in range(1, repeats + 1):
                                seed = (20261130 + profile_index * 100000 + mode_index * 10000
                                        + priority_index * 1000 + fleet_size * 100
                                        + round(site_limit_kw * 10) * 10 + trial)
                                building, evs = build_scenario(
                                    fleet_size, site_limit_kw, seed, profile, availability_mode, priority_mode
                                )

                                production_started = time.perf_counter()
                                production = optimize_schedule(
                                    site_limit_kw, SLOT_MINUTES, building, evs,
                                    solver_seed=seed,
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
                                        "scenario_profile": profile,
                                        "availability_mode": availability_mode,
                                        "priority_mode": priority_mode,
                                        "trial": trial,
                                        "seed": seed,
                                        "fleet_size": fleet_size,
                                        "site_limit_kw": site_limit_kw,
                                        "slot_minutes": SLOT_MINUTES,
                                        "horizon_slots": len(building),
                                        "solver_seed": production["solver_seed"],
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

    # Group repeated trials without discarding the raw scenario-level CSV.
    grouped = defaultdict(list)
    with output_path.open(newline="", encoding="utf-8") as csv_file:
        for row in csv.DictReader(csv_file):
            grouped[(row["scenario_profile"], row["availability_mode"], row["priority_mode"], int(row["fleet_size"]), float(row["site_limit_kw"]))].append(row)

    summary_path = output_path.with_name(output_path.stem + "-summary.csv")
    summary_columns = [
        "data_class", "scenario_profile", "availability_mode", "priority_mode", "fleet_size", "site_limit_kw", "trial_count",
        "production_optimal_trials", "minimax_optimal_trials",
        "mean_production_peak_kw", "production_peak_stddev_kw",
        "mean_minimax_peak_kw", "minimax_peak_stddev_kw",
        "mean_minimax_minus_production_peak_kw",
        "mean_production_energy_delivered_kwh", "mean_minimax_energy_delivered_kwh",
        "mean_production_energy_unmet_kwh", "mean_minimax_energy_unmet_kwh",
        "mean_production_runtime_seconds", "production_runtime_stddev_seconds",
        "mean_minimax_runtime_seconds", "minimax_runtime_stddev_seconds",
    ]
    with summary_path.open("w", newline="", encoding="utf-8") as summary_file:
        writer = csv.DictWriter(summary_file, fieldnames=summary_columns)
        writer.writeheader()
        for (profile, availability_mode, priority_mode, fleet_size, site_limit_kw), trials in sorted(grouped.items()):
            def values(field):
                return [float(item[field]) for item in trials]

            def mean(field):
                return statistics.mean(values(field))

            def stddev(field):
                samples = values(field)
                return statistics.stdev(samples) if len(samples) > 1 else 0.0

            writer.writerow({
                "data_class": "deterministic_synthetic",
                "scenario_profile": profile,
                "availability_mode": availability_mode,
                "priority_mode": priority_mode,
                "fleet_size": fleet_size,
                "site_limit_kw": site_limit_kw,
                "trial_count": len(trials),
                "production_optimal_trials": sum(item["production_status"] == "OPTIMAL" for item in trials),
                "minimax_optimal_trials": sum(item["minimax_status"] == "OPTIMAL" for item in trials),
                "mean_production_peak_kw": round(mean("production_peak_kw"), 4),
                "production_peak_stddev_kw": round(stddev("production_peak_kw"), 4),
                "mean_minimax_peak_kw": round(mean("minimax_peak_kw"), 4),
                "minimax_peak_stddev_kw": round(stddev("minimax_peak_kw"), 4),
                "mean_minimax_minus_production_peak_kw": round(mean("minimax_minus_production_peak_kw"), 4),
                "mean_production_energy_delivered_kwh": round(mean("production_energy_delivered_kwh"), 4),
                "mean_minimax_energy_delivered_kwh": round(mean("minimax_energy_delivered_kwh"), 4),
                "mean_production_energy_unmet_kwh": round(mean("production_energy_unmet_kwh"), 4),
                "mean_minimax_energy_unmet_kwh": round(mean("minimax_energy_unmet_kwh"), 4),
                "mean_production_runtime_seconds": round(mean("production_runtime_seconds"), 6),
                "production_runtime_stddev_seconds": round(stddev("production_runtime_seconds"), 6),
                "mean_minimax_runtime_seconds": round(mean("minimax_runtime_seconds"), 6),
                "minimax_runtime_stddev_seconds": round(stddev("minimax_runtime_seconds"), 6),
            })

    return row_count


def parse_args():
    parser = argparse.ArgumentParser(
        description="Compare production and minimax EV charging objectives on synthetic scenarios."
    )
    parser.add_argument("--repeats", type=int, default=2, help="Trials per profile/fleet/capacity combination.")
    parser.add_argument(
        "--profiles", choices=tuple(BUILDING_PROFILES_KW), nargs="+",
        default=list(DEFAULT_PROFILES),
        help="Synthetic building-load shapes to compare (default: evening_peak).",
    )
    parser.add_argument(
        "--availability-modes", choices=AVAILABILITY_MODES, nargs="+",
        default=list(DEFAULT_AVAILABILITY_MODES),
        help="EV availability-window flexibility (default: medium).",
    )
    parser.add_argument(
        "--priority-modes", choices=PRIORITY_MODES, nargs="+",
        default=list(DEFAULT_PRIORITY_MODES),
        help="EV priority distributions to test (default: mixed).",
    )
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
        tuple(args.profiles),
        tuple(args.availability_modes),
        tuple(args.priority_modes),
    )
    summary_path = args.output.with_name(args.output.stem + "-summary.csv")
    print(f"Wrote {rows} synthetic benchmark trials to {args.output}")
    print(f"Wrote grouped summary to {summary_path}")
    print("Review solver statuses before interpreting objective or runtime comparisons.")
    print("These results are not measured site data or evidence of field performance.")


if __name__ == "__main__":
    main()
