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


def forecast_load_profile(values, horizon: int = 4) -> dict:
    series = np.asarray(values, dtype=float)
    if series.ndim != 1 or series.size < 12:
        raise ValueError("At least 12 ordered load slots are required for chronological evaluation.")
    if not np.isfinite(series).all() or np.any(series < 0):
        raise ValueError("Load values must be finite and non-negative.")
    if not 1 <= horizon <= 24:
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
