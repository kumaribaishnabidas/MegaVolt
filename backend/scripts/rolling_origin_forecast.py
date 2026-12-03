"""Run expanding-window rolling-origin load forecast validation.

Input CSV columns: timestamp,load_kw (ISO-8601 timestamps, chronological).
Run from backend/: python scripts/rolling_origin_forecast.py history.csv
This script evaluates supplied history; it does not fetch or invent site data.
"""
from __future__ import annotations

import argparse
import csv
import json
import platform
import sys
from pathlib import Path

import numpy as np

BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from app.forecasting import rolling_origin_backtest


def read_history(path: Path) -> tuple[list[str], list[float]]:
    timestamps: list[str] = []
    values: list[float] = []
    with path.open(newline="", encoding="utf-8-sig") as handle:
        reader = csv.DictReader(handle)
        required = {"timestamp", "load_kw"}
        if not reader.fieldnames or not required.issubset(reader.fieldnames):
            raise ValueError("Input CSV must contain timestamp and load_kw columns.")
        for line_number, row in enumerate(reader, start=2):
            try:
                timestamps.append(row["timestamp"].strip())
                values.append(float(row["load_kw"]))
            except (TypeError, ValueError) as exc:
                raise ValueError(f"Invalid timestamp or load_kw at CSV line {line_number}.") from exc
    return timestamps, values


def write_fold_csv(path: Path, result: dict) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    columns = [
        "fold", "train_start", "train_end", "test_start", "test_end",
        "training_slots", "test_slots",
        "trend_mae_kw", "trend_rmse_kw", "trend_smape_percent",
        "persistence_mae_kw", "persistence_rmse_kw", "persistence_smape_percent",
    ]
    with path.open("w", newline="", encoding="utf-8") as handle:
        writer = csv.DictWriter(handle, fieldnames=columns)
        writer.writeheader()
        for fold in result["folds"]:
            writer.writerow({
                "fold": fold["fold"],
                "train_start": fold["train_start"],
                "train_end": fold["train_end"],
                "test_start": fold["test_start"],
                "test_end": fold["test_end"],
                "training_slots": fold["training_slots"],
                "test_slots": fold["test_slots"],
                "trend_mae_kw": fold["linear_trend"]["mae_kw"],
                "trend_rmse_kw": fold["linear_trend"]["rmse_kw"],
                "trend_smape_percent": fold["linear_trend"]["smape_percent"],
                "persistence_mae_kw": fold["persistence_baseline"]["mae_kw"],
                "persistence_rmse_kw": fold["persistence_baseline"]["rmse_kw"],
                "persistence_smape_percent": fold["persistence_baseline"]["smape_percent"],
            })


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("input_csv", type=Path, help="CSV containing timestamp,load_kw.")
    parser.add_argument("--min-train-size", type=int, default=48,
                        help="Initial chronological training window (default: 48 slots).")
    parser.add_argument("--horizon", type=int, default=4,
                        help="Number of future slots evaluated per fold (default: 4).")
    parser.add_argument("--step-size", type=int, default=None,
                        help="Slots to advance between origins (default: horizon).")
    parser.add_argument("--output-prefix", type=Path, default=Path("benchmark-results/rolling-origin"),
                        help="Output prefix for .json and -folds.csv files.")
    args = parser.parse_args()

    timestamps, values = read_history(args.input_csv)
    result = rolling_origin_backtest(
        timestamps, values, args.min_train_size, args.horizon, args.step_size
    )
    metadata = {
        "artifact": "megavolt.rolling-origin-forecast.v1",
        "input_file": args.input_csv.name,
        "input_observations": len(values),
        "python_version": platform.python_version(),
        "numpy_version": np.__version__,
        "configuration": {
            "min_train_size": args.min_train_size,
            "horizon": args.horizon,
            "step_size": args.step_size or args.horizon,
        },
        "models": ["linear_trend", "last_value_persistence"],
        "random_seed": None,
        "commit_sha": __import__("os").environ.get("MEGAVOLT_COMMIT_SHA"),
        "metrics": {
            "linear_trend": result["linear_trend"],
            "persistence_baseline": result["persistence_baseline"],
        },
        "folds": result["folds"],
        "validation_note": result["validation_note"],
        "data_provenance": "User-supplied timestamped CSV; provenance must be documented by the operator.",
        "limitations": [
            "No data source or site telemetry is bundled; results depend entirely on the supplied CSV.",
            "The linear trend and persistence models are simple baselines, not site-trained ML models.",
            "sMAPE is defined as zero when both actual and predicted load are zero.",
            "Metrics are out-of-sample across chronological folds but do not establish future operational accuracy.",
        ],
    }
    json_path = args.output_prefix.with_suffix(".json")
    csv_path = args.output_prefix.with_name(args.output_prefix.name + "-folds.csv")
    json_path.parent.mkdir(parents=True, exist_ok=True)
    json_path.write_text(json.dumps(metadata, indent=2, allow_nan=False) + "\n", encoding="utf-8")
    write_fold_csv(csv_path, result)
    print(f"Wrote {result['fold_count']} rolling-origin folds to {csv_path}")
    print(f"Wrote aggregate metrics and provenance metadata to {json_path}")


if __name__ == "__main__":
    main()
