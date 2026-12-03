"""Chronological baseline load forecasting using the approved NumPy stack.

This is an experimental sequence forecaster, not a trained site-specific ML model.
"""
import numpy as np


def _metrics(actual: np.ndarray, predicted: np.ndarray) -> dict:
    error = actual - predicted
    return {
        "mae_kw": float(np.mean(np.abs(error))),
        "rmse_kw": float(np.sqrt(np.mean(np.square(error)))),
    }



def _smape(actual: np.ndarray, predicted: np.ndarray) -> float:
    denominator = np.abs(actual) + np.abs(predicted)
    terms = np.divide(
        2.0 * np.abs(actual - predicted),
        denominator,
        out=np.zeros_like(denominator, dtype=float),
        where=denominator > 0,
    )
    return float(100.0 * np.mean(terms))

def forecast_load_profile(values, horizon: int = 4) -> dict:
    raw_values = list(values)
    if any(isinstance(value, (bool, np.bool_)) for value in raw_values):
        raise ValueError("Load values must be numeric and cannot be booleans.")
    series = np.asarray(raw_values, dtype=float)
    if series.ndim != 1 or series.size < 12:
        raise ValueError("At least 12 ordered load slots are required for chronological evaluation.")
    if not np.isfinite(series).all() or np.any(series < 0):
        raise ValueError("Load values must be finite and non-negative.")
    if isinstance(horizon, bool) or not isinstance(horizon, int) or not 1 <= horizon <= 24:
        raise ValueError("Forecast horizon must be between 1 and 24 slots.")

    holdout_size = max(2, int(np.ceil(series.size * 0.2)))
    split = series.size - holdout_size
    train = series[:split]
    actual = series[split:]
    # Fit a simple linear trend only on the earlier chronological training segment.
    x_train = np.arange(train.size, dtype=float)
    slope, intercept = np.polyfit(x_train, train, 1)
    x_test = np.arange(split, series.size, dtype=float)
    trend_test = np.maximum(0.0, intercept + slope * x_test)
    # Persistence baseline: last observed training load repeated across the holdout.
    persistence_test = np.full(actual.size, train[-1], dtype=float)

    x_all = np.arange(series.size, dtype=float)
    future_x = np.arange(series.size, series.size + horizon, dtype=float)
    future_trend = np.maximum(0.0, intercept + slope * future_x)
    train_fitted = np.maximum(0.0, intercept + slope * x_train)
    residual_spread = float(np.std(train - train_fitted, ddof=1)) if train.size > 2 else 0.0
    interval_width = 1.28 * residual_spread
    lower_band = np.maximum(0.0, future_trend - interval_width)
    upper_band = future_trend + interval_width
    persistence_future = np.full(horizon, series[-1], dtype=float)

    return {
        "method": "linear_trend",
        "baseline_method": "last_value_persistence",
        "training_slots": int(train.size),
        "holdout_slots": int(actual.size),
        "forecast_horizon_slots": int(horizon),
        "forecast_kw": [float(v) for v in future_trend],
        "forecast_interval": {
            "nominal_coverage_percent": 80,
            "method": "heuristic_linear_fit_residual_band",
            "residual_standard_deviation_kw": residual_spread,
            "lower_kw": [float(v) for v in lower_band],
            "upper_kw": [float(v) for v in upper_band],
            "caveat": "This heuristic band is not a calibrated statistical prediction interval; validate with timestamped multi-day holdouts before operational interpretation.",
        },
        "persistence_baseline_forecast_kw": [float(v) for v in persistence_future],
        "backtest": {
            "chronology": "train_on_earlier_slots_test_on_final_20_percent",
            "actual_kw": [float(v) for v in actual],
            "linear_trend": _metrics(actual, trend_test),
            "persistence_baseline": _metrics(actual, persistence_test),
        },
        "training_summary": {
            "observed_slots": int(series.size),
            "observed_peak_kw": float(np.max(series)),
            "observed_average_kw": float(np.mean(series)),
        },
        "limitations": [
            "Input is one ordered saved load-profile sequence, not multi-day timestamped site history.",
            "No weekday, weather, occupancy, tariff, seasonality or external variables are modelled.",
            "Chronological holdout scores are an in-sample profile backtest and do not establish future site accuracy.",
            "Forecasts are advisory and are not automatically passed to the charging optimizer.",
        ],
    }


def rolling_origin_backtest(
    timestamps,
    values,
    min_train_size: int = 12,
    horizon: int = 4,
    step_size: int | None = None,
) -> dict:
    """Evaluate trend and persistence forecasts on successive future-only windows.

    The training window expands at each origin. Every fold is fitted from its
    own historical prefix; no test observation is used to fit that fold.
    Timestamps must be ISO-8601 strings in strictly increasing order.
    """
    from datetime import datetime

    raw_times = list(timestamps)
    raw_values = list(values)
    if any(isinstance(value, (bool, np.bool_)) for value in raw_values):
        raise ValueError("Load values must be numeric and cannot be booleans.")
    series = np.asarray(raw_values, dtype=float)
    if series.ndim != 1 or len(raw_times) != series.size:
        raise ValueError("timestamps and values must be one-dimensional aligned series.")
    if series.size < 15:
        raise ValueError("At least 15 timestamped observations are required.")
    if not np.isfinite(series).all() or np.any(series < 0):
        raise ValueError("Load values must be finite and non-negative.")
    if isinstance(min_train_size, bool) or not isinstance(min_train_size, int) or min_train_size < 3:
        raise ValueError("min_train_size must be an integer of at least 3.")
    if isinstance(horizon, bool) or not isinstance(horizon, int) or horizon < 1:
        raise ValueError("horizon must be a positive integer.")
    if step_size is None:
        step_size = horizon
    if isinstance(step_size, bool) or not isinstance(step_size, int) or step_size < 1:
        raise ValueError("step_size must be a positive integer.")
    if min_train_size + horizon > series.size:
        raise ValueError("History must contain at least min_train_size plus one forecast horizon.")

    try:
        parsed_times = [datetime.fromisoformat(str(value).replace("Z", "+00:00")) for value in raw_times]
    except (TypeError, ValueError) as exc:
        raise ValueError("timestamps must be valid ISO-8601 date/time strings.") from exc
    awareness = [stamp.utcoffset() is not None for stamp in parsed_times]
    if any(flag != awareness[0] for flag in awareness):
        raise ValueError("timestamps must use a consistent timezone-awareness convention.")
    if any(right <= left for left, right in zip(parsed_times, parsed_times[1:])):
        raise ValueError("timestamps must be strictly increasing with no duplicates.")

    folds = []
    all_actual = []
    all_trend = []
    all_persistence = []
    origin = min_train_size
    fold_number = 1
    while origin + horizon <= series.size:
        train = series[:origin]
        actual = series[origin:origin + horizon]
        x_train = np.arange(origin, dtype=float)
        slope, intercept = np.polyfit(x_train, train, 1)
        x_test = np.arange(origin, origin + horizon, dtype=float)
        trend = np.maximum(0.0, intercept + slope * x_test)
        persistence = np.full(horizon, train[-1], dtype=float)
        folds.append({
            "fold": fold_number,
            "train_start": str(raw_times[0]),
            "train_end": str(raw_times[origin - 1]),
            "test_start": str(raw_times[origin]),
            "test_end": str(raw_times[origin + horizon - 1]),
            "training_slots": int(origin),
            "test_slots": int(horizon),
            "linear_trend": _metrics(actual, trend) | {
                "smape_percent": _smape(actual, trend),
            },
            "persistence_baseline": _metrics(actual, persistence) | {
                "smape_percent": _smape(actual, persistence),
            },
        })
        all_actual.extend(actual.tolist())
        all_trend.extend(trend.tolist())
        all_persistence.extend(persistence.tolist())
        origin += step_size
        fold_number += 1

    actual_array = np.asarray(all_actual, dtype=float)
    trend_array = np.asarray(all_trend, dtype=float)
    persistence_array = np.asarray(all_persistence, dtype=float)
    return {
        "method": "expanding_window_rolling_origin",
        "fold_count": len(folds),
        "initial_training_slots": min_train_size,
        "forecast_horizon_slots": horizon,
        "step_size_slots": step_size,
        "observations_evaluated": int(actual_array.size),
        "linear_trend": _metrics(actual_array, trend_array) | {
            "smape_percent": _smape(actual_array, trend_array),
        },
        "persistence_baseline": _metrics(actual_array, persistence_array) | {
            "smape_percent": _smape(actual_array, persistence_array),
        },
        "folds": folds,
        "validation_note": "Expanding chronological windows; each fold is fitted only on observations preceding that fold's test window. Aggregate metrics pool all out-of-sample predictions.",
    }